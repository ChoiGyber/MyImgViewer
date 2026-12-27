//! 마우스 커서가 있는 모니터를 캡처하고, 영역 선택 화면을 그 모니터에 띄운다.
//!
//! 좌표 단위는 운영체제마다 다르다. Windows와 Linux(X11)는 화면 픽셀, macOS는 포인트를 쓴다.
//! 이 파일의 `Bounds`와 커서 위치는 모두 그 단위로 맞춘다.

use super::off_main_thread;
use super::screen_capture::ScreenCaptureData;
use crate::i18n::tr;
use base64::{engine::general_purpose::STANDARD, Engine};
use image::RgbaImage;
use std::io::Cursor;
use std::sync::{Arc, Mutex};
use tauri::{PhysicalPosition, State, WebviewWindow};

type Point = (f64, f64);

#[derive(Clone, Copy, Debug, PartialEq)]
struct Bounds {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl Bounds {
    fn contains(&self, (x, y): Point) -> bool {
        x >= self.x && x < self.x + self.width && y >= self.y && y < self.y + self.height
    }

    fn distance(&self, (x, y): Point) -> f64 {
        let dx = (self.x - x).max(x - (self.x + self.width)).max(0.0);
        let dy = (self.y - y).max(y - (self.y + self.height)).max(0.0);
        dx.hypot(dy)
    }

    #[cfg_attr(windows, allow(dead_code))]
    fn center(&self) -> Point {
        (self.x + self.width / 2.0, self.y + self.height / 2.0)
    }

    /// 배율을 곱하고 나누면서 생기는 1픽셀 안팎의 차이는 같은 모니터로 본다.
    fn is_same_monitor(&self, other: &Bounds) -> bool {
        (self.x - other.x).abs() < 2.0 && (self.y - other.y).abs() < 2.0
    }
}

/// 점이 있는 모니터를 찾는다. 모니터 사이의 빈 곳이나 가장자리에 있으면 가장 가까운 모니터를 고른다.
fn monitor_at(monitors: &[Bounds], point: Point) -> Option<usize> {
    monitors.iter().position(|b| b.contains(point)).or_else(|| {
        (0..monitors.len()).min_by(|&a, &b| {
            monitors[a].distance(point).total_cmp(&monitors[b].distance(point))
        })
    })
}

fn all_monitors() -> Result<Vec<(xcap::Monitor, Bounds)>, String> {
    let monitors = xcap::Monitor::all().map_err(|e| e.to_string())?;
    Ok(monitors
        .into_iter()
        .filter_map(|monitor| bounds_of(&monitor).ok().map(|bounds| (monitor, bounds)))
        .collect())
}

fn bounds_of(monitor: &xcap::Monitor) -> xcap::XCapResult<Bounds> {
    // Linux의 xcap은 좌표를 글꼴 배율로 나누어 돌려주므로 화면 픽셀로 되돌린다.
    let scale = if cfg!(target_os = "linux") { f64::from(monitor.scale_factor()?) } else { 1.0 };
    Ok(Bounds {
        x: f64::from(monitor.x()?) * scale,
        y: f64::from(monitor.y()?) * scale,
        width: f64::from(monitor.width()?) * scale,
        height: f64::from(monitor.height()?) * scale,
    })
}

/// Wayland는 앱에 커서 위치를 알려주지 않으므로 `None`을 돌려준다.
fn cursor_point(window: &WebviewWindow) -> Option<Point> {
    #[cfg(target_os = "linux")]
    {
        use gtk::prelude::*;
        if gtk::gdk::Display::default()?.backend().is_wayland() {
            return None;
        }
    }
    let point = window.cursor_position().ok()?;
    // macOS에서는 주 모니터의 배율이 곱해진 값이 온다.
    let scale = if cfg!(target_os = "macos") {
        window.primary_monitor().ok()??.scale_factor()
    } else {
        1.0
    };
    Some((point.x / scale, point.y / scale))
}

fn window_monitor(window: &WebviewWindow) -> Option<Bounds> {
    let monitor = window.current_monitor().ok()??;
    let scale = if cfg!(target_os = "macos") { monitor.scale_factor() } else { 1.0 };
    Some(Bounds {
        x: f64::from(monitor.position().x) / scale,
        y: f64::from(monitor.position().y) / scale,
        width: f64::from(monitor.size().width) / scale,
        height: f64::from(monitor.size().height) / scale,
    })
}

/// 커서 위치를 알 수 없으면 방금 단추를 누른 앱 창의 모니터를 쓴다.
fn monitor_under_cursor(window: &WebviewWindow, monitors: &[Bounds]) -> Result<usize, String> {
    cursor_point(window)
        .or_else(|| window_monitor(window).map(|bounds| bounds.center()))
        .map_or_else(|| (!monitors.is_empty()).then_some(0), |point| monitor_at(monitors, point))
        .ok_or_else(|| tr("화면을 찾을 수 없습니다", "Screen not found").to_string())
}

pub fn capture_monitor_under_cursor(window: &WebviewWindow) -> Result<RgbaImage, String> {
    let (monitors, bounds): (Vec<_>, Vec<_>) = all_monitors()?.into_iter().unzip();
    let index = monitor_under_cursor(window, &bounds)?;
    monitors[index].capture_image().map_err(|e| e.to_string())
}

struct Shot {
    bounds: Bounds,
    image: Arc<RgbaImage>,
}

#[derive(Default)]
struct Session {
    shots: Vec<Shot>,
    follows_cursor: bool,
    overlay: Option<Overlay>,
}

/// 영역을 고르는 동안에만 화면 사진을 메모리에 둔다.
#[derive(Default)]
pub struct RegionCapture(Mutex<Session>);

fn encode(screen_index: usize, image: &RgbaImage) -> Result<ScreenCaptureData, String> {
    let mut buf = Cursor::new(Vec::new());
    image
        .write_to(&mut buf, image::ImageFormat::Png)
        .map_err(|e| e.to_string())?;
    Ok(ScreenCaptureData {
        screen_index,
        data_url: format!("data:image/png;base64,{}", STANDARD.encode(buf.into_inner())),
        image_width: image.width(),
        image_height: image.height(),
    })
}

/// 모든 모니터를 한꺼번에 찍어 두고 커서가 있는 모니터를 돌려준다. 나중에 다시 찍으면
/// 선택 화면이 떠 있는 상태가 찍힐 수 있다.
#[tauri::command]
pub fn capture_region_start(
    window: WebviewWindow,
    state: State<'_, RegionCapture>,
) -> Result<ScreenCaptureData, String> {
    let monitors = all_monitors()?;
    let bounds: Vec<_> = monitors.iter().map(|(_, bounds)| *bounds).collect();
    let target = monitor_under_cursor(&window, &bounds)?;
    let follows_cursor = cursor_point(&window).is_some() && !overlay::is_fixed(&window);

    let mut shots = Vec::new();
    let mut screen_index = 0;
    for (index, (monitor, bounds)) in monitors.iter().enumerate() {
        if index != target && !follows_cursor {
            continue;
        }
        match monitor.capture_image() {
            Ok(image) => {
                if index == target {
                    screen_index = shots.len();
                }
                shots.push(Shot { bounds: *bounds, image: Arc::new(image) });
            }
            Err(e) if index == target => return Err(e.to_string()),
            Err(e) => log::warn!("could not capture another monitor: {e}"),
        }
    }

    let data = encode(screen_index, &shots[screen_index].image)?;
    let mut session = state.0.lock().map_err(|e| e.to_string())?;
    session.shots = shots;
    session.follows_cursor = follows_cursor;
    Ok(data)
}

/// 커서가 있는 모니터의 순번. 선택 화면이 커서를 따라갈 수 없는 환경에서는 `None`이다.
#[tauri::command]
pub fn capture_region_cursor(
    window: WebviewWindow,
    state: State<'_, RegionCapture>,
) -> Result<Option<usize>, String> {
    let bounds: Vec<_> = {
        let session = state.0.lock().map_err(|e| e.to_string())?;
        if !session.follows_cursor {
            return Ok(None);
        }
        session.shots.iter().map(|shot| shot.bounds).collect()
    };
    Ok(cursor_point(&window).and_then(|point| monitor_at(&bounds, point)))
}

#[tauri::command]
pub async fn capture_region_screen(
    screen_index: usize,
    state: State<'_, RegionCapture>,
) -> Result<ScreenCaptureData, String> {
    let image = {
        let session = state.0.lock().map_err(|e| e.to_string())?;
        session.shots.get(screen_index).map(|shot| shot.image.clone())
    }
    .ok_or(tr("화면을 찾을 수 없습니다", "Screen not found"))?;
    off_main_thread(move || encode(screen_index, &image)).await?
}

/// 앱 창을 테두리 없는 선택 화면으로 바꾸어 해당 모니터를 덮는다. 다시 부르면 그 모니터로 옮긴다.
#[tauri::command]
pub fn capture_region_overlay(
    window: WebviewWindow,
    screen_index: usize,
    state: State<'_, RegionCapture>,
) -> Result<(), String> {
    // 창을 옮기는 동안 다른 명령이 실행될 수 있으므로 잠금을 쥔 채로 옮기지 않는다.
    let (target, overlay) = {
        let mut session = state.0.lock().map_err(|e| e.to_string())?;
        let target = session.shots.get(screen_index).map(|shot| shot.bounds);
        (target.ok_or(tr("화면을 찾을 수 없습니다", "Screen not found"))?, session.overlay.take())
    };
    let mut overlay = match overlay {
        Some(overlay) => overlay,
        None => Overlay::open(&window)?,
    };
    let moved = overlay.move_to(&window, target);
    state.0.lock().map_err(|e| e.to_string())?.overlay = Some(overlay);
    moved
}

#[tauri::command]
pub fn capture_region_end(
    window: WebviewWindow,
    state: State<'_, RegionCapture>,
) -> Result<(), String> {
    let session = std::mem::take(&mut *state.0.lock().map_err(|e| e.to_string())?);
    session.overlay.map_or(Ok(()), |overlay| overlay.close(&window))
}

struct Overlay {
    home: Option<Bounds>,
    position: Option<PhysicalPosition<i32>>,
    at: Option<Bounds>,
    moved: bool,
}

impl Overlay {
    fn open(window: &WebviewWindow) -> Result<Self, String> {
        let home = window_monitor(window);
        let position = window.outer_position().ok();
        overlay::set_fullscreen(window, true)?;
        Ok(Self { home, position, at: home, moved: false })
    }

    fn move_to(&mut self, window: &WebviewWindow, target: Bounds) -> Result<(), String> {
        if !self.at.is_some_and(|at| at.is_same_monitor(&target)) {
            overlay::place(window, target)?;
            self.at = Some(target);
            self.moved = true;
        }
        Ok(())
    }

    /// 원래 모니터로 돌아온 뒤에 전체 화면을 끝낸다. 배율이 다른 모니터에서 끝내면
    /// Windows가 되돌린 창 크기를 배율만큼 다시 바꾼다.
    fn close(mut self, window: &WebviewWindow) -> Result<(), String> {
        let returned = self.home.map_or(Ok(()), |home| self.move_to(window, home));
        overlay::set_fullscreen(window, false)?;
        // Linux에서는 모니터를 옮길 때 창의 원래 위치도 바뀐다.
        if cfg!(target_os = "linux") && self.moved {
            if let Some(position) = self.position {
                window.set_position(position).map_err(|e| e.to_string())?;
            }
        }
        returned
    }
}

#[cfg(windows)]
mod overlay {
    use super::Bounds;
    use tauri::WebviewWindow;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_STYLE, SWP_NOACTIVATE,
        SWP_NOZORDER, WS_MAXIMIZE,
    };

    pub fn is_fixed(_window: &WebviewWindow) -> bool {
        false
    }

    pub fn set_fullscreen(window: &WebviewWindow, on: bool) -> Result<(), String> {
        window.set_fullscreen(on).map_err(|e| e.to_string())
    }

    pub fn place(window: &WebviewWindow, bounds: Bounds) -> Result<(), String> {
        let hwnd = window.hwnd().map_err(|e| e.to_string())?;
        // 최대화 표시가 남아 있으면 Windows가 원래 모니터의 크기를 유지한다. 전체 화면을 끝낼 때
        // 저장해 둔 위치와 함께 최대화 상태도 돌아온다.
        // SAFETY: Tauri가 돌려준 유효한 창이며 창을 만든 메인 스레드에서 실행된다.
        unsafe {
            let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
            SetWindowLongPtrW(hwnd, GWL_STYLE, style & !(WS_MAXIMIZE.0 as isize));
        }
        // 배율이 다른 모니터로 들어가면 Windows가 크기를 한 번 바꾸므로 같은 값으로 다시 맞춘다.
        for _ in 0..2 {
            // SAFETY: Tauri가 돌려준 유효한 창이며 창을 만든 메인 스레드에서 실행된다.
            unsafe {
                SetWindowPos(
                    hwnd,
                    None,
                    bounds.x as i32,
                    bounds.y as i32,
                    bounds.width as i32,
                    bounds.height as i32,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                )
            }
            .map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

#[cfg(target_os = "macos")]
mod overlay {
    use super::Bounds;
    use objc2_app_kit::NSWindow;
    use objc2_foundation::{NSPoint, NSRect, NSSize};
    use tauri::WebviewWindow;

    /// 초록색 단추로 만든 전체 화면은 별도 공간에 있어서 다른 모니터로 옮길 수 없다.
    pub fn is_fixed(window: &WebviewWindow) -> bool {
        window.is_fullscreen().unwrap_or(false)
    }

    /// 전환 효과가 있는 기본 전체 화면은 별도 공간을 만들므로 쓰지 않는다.
    pub fn set_fullscreen(window: &WebviewWindow, on: bool) -> Result<(), String> {
        window.set_simple_fullscreen(on).map_err(|e| e.to_string())
    }

    pub fn place(window: &WebviewWindow, bounds: Bounds) -> Result<(), String> {
        if is_fixed(window) {
            return Ok(());
        }
        let primary = window
            .primary_monitor()
            .map_err(|e| e.to_string())?
            .ok_or("no primary monitor")?;
        // AppKit 좌표는 주 모니터의 왼쪽 아래에서 시작한다.
        let primary_height = f64::from(primary.size().height) / primary.scale_factor();
        let frame = NSRect::new(
            NSPoint::new(bounds.x, primary_height - bounds.y - bounds.height),
            NSSize::new(bounds.width, bounds.height),
        );
        let ns_window = window.ns_window().map_err(|e| e.to_string())?;
        // SAFETY: Tauri가 돌려준 유효한 NSWindow이며 메인 스레드에서만 쓴다.
        let ns_window: &NSWindow = unsafe { &*ns_window.cast() };
        ns_window.setFrame_display(frame, true);
        Ok(())
    }
}

#[cfg(target_os = "linux")]
mod overlay {
    use super::Bounds;
    use gtk::prelude::*;
    use tauri::WebviewWindow;

    pub fn is_fixed(_window: &WebviewWindow) -> bool {
        false
    }

    pub fn set_fullscreen(window: &WebviewWindow, on: bool) -> Result<(), String> {
        window.set_fullscreen(on).map_err(|e| e.to_string())
    }

    pub fn place(window: &WebviewWindow, bounds: Bounds) -> Result<(), String> {
        let window = window.gtk_window().map_err(|e| e.to_string())?;
        let display = window.display();
        let scale = f64::from(window.scale_factor());
        let (x, y) = bounds.center();
        let target = display.monitor_at_point((x / scale) as i32, (y / scale) as i32);
        let index = (0..display.n_monitors())
            .find(|&index| target.is_some() && display.monitor(index) == target)
            .ok_or("monitor not found")?;
        // 창 관리자는 이미 전체 화면인 창을 다른 모니터로 옮기지 않는다.
        window.unfullscreen();
        window.fullscreen_on_monitor(&display.default_screen(), index);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn bounds(x: f64, y: f64, width: f64, height: f64) -> Bounds {
        Bounds { x, y, width, height }
    }

    // 왼쪽에 작은 모니터, 가운데에 주 모니터, 위쪽에 또 하나가 있는 배치
    const MONITORS: [Bounds; 3] = [
        bounds(0.0, 0.0, 2560.0, 1600.0),
        bounds(-1920.0, 200.0, 1920.0, 1080.0),
        bounds(300.0, -1080.0, 1920.0, 1080.0),
    ];

    #[test]
    fn finds_the_monitor_under_the_cursor() {
        assert_eq!(monitor_at(&MONITORS, (100.0, 100.0)), Some(0));
        assert_eq!(monitor_at(&MONITORS, (-1.0, 300.0)), Some(1));
        assert_eq!(monitor_at(&MONITORS, (400.0, -1.0)), Some(2));
    }

    #[test]
    fn a_shared_edge_belongs_to_the_monitor_that_starts_there() {
        assert_eq!(monitor_at(&MONITORS, (0.0, 300.0)), Some(0));
        assert_eq!(monitor_at(&MONITORS, (400.0, 0.0)), Some(0));
        assert_eq!(monitor_at(&MONITORS, (-1920.0, 200.0)), Some(1));
    }

    #[test]
    fn outside_every_monitor_picks_the_nearest_one() {
        assert_eq!(monitor_at(&MONITORS, (2560.0, 1600.0)), Some(0));
        assert_eq!(monitor_at(&MONITORS, (-1000.0, 100.0)), Some(1));
        assert_eq!(monitor_at(&MONITORS, (250.0, -900.0)), Some(2));
        assert_eq!(monitor_at(&[], (0.0, 0.0)), None);
    }

    #[test]
    fn rounding_does_not_make_a_different_monitor() {
        assert!(MONITORS[1].is_same_monitor(&bounds(-1919.0, 199.0, 1918.0, 1079.0)));
        assert!(!MONITORS[0].is_same_monitor(&MONITORS[1]));
    }
}
