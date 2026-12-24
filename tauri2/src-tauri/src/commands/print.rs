//! macOS 인쇄. WKWebView는 iframe의 print()를 무시하고 창 전체 인쇄에서도 용지 크기를 지정할 수 없어,
//! 프론트엔드가 그린 용지 한 장을 AppKit 인쇄 창으로 직접 넘긴다. 다른 플랫폼은 웹뷰 인쇄를 쓴다.
use serde::Deserialize;

/// print-layout.ts의 PrintPaperSize와 같은 값을 쓴다.
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Paper {
    A3,
    A4,
    A5,
    Letter,
    Legal,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct PrintPage {
    pub png_base64: String,
    pub title: String,
    pub paper: Paper,
    pub landscape: bool,
    pub copies: u32,
}

#[tauri::command]
#[cfg_attr(not(target_os = "macos"), allow(unused_variables))]
pub fn print_page(window: tauri::WebviewWindow, page: PrintPage) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return macos::show_print_sheet(&window, &page);
    #[cfg(not(target_os = "macos"))]
    Err("print_page is only available on macOS".into())
}

#[cfg(target_os = "macos")]
pub mod macos {
    use super::{Paper, PrintPage};
    use crate::i18n::tr;
    use base64::{engine::general_purpose::STANDARD, Engine};
    use objc2::rc::Retained;
    use objc2::runtime::ProtocolObject;
    use objc2::{define_class, msg_send, AnyThread, MainThreadMarker, MainThreadOnly};
    use objc2_app_kit::{
        NSImage, NSImageScaling, NSImageView, NSPaperOrientation, NSPrintCopies, NSPrintInfo,
        NSPrintOperation, NSWindow,
    };
    use objc2_foundation::{
        NSCopying, NSData, NSInteger, NSNumber, NSPoint, NSRange, NSRangePointer, NSRect, NSString,
    };

    define_class!(
        // SAFETY: NSImageView에는 하위 클래스가 지켜야 할 추가 조건이 없고, Drop도 구현하지 않는다.
        #[unsafe(super(NSImageView))]
        #[thread_kind = MainThreadOnly]
        struct PageView;

        // 자동 페이지 나누기는 프린터의 인쇄 불가 여백만큼 그림을 밀어 반대쪽을 자르므로
        // 뷰 전체가 용지 원점에서 시작하는 한 쪽이라고 직접 알린다.
        impl PageView {
            #[unsafe(method(knowsPageRange:))]
            fn knows_page_range(&self, range: NSRangePointer) -> bool {
                // SAFETY: AppKit이 쓰기 가능한 NSRange를 넘긴다.
                unsafe { *range = NSRange::new(1, 1) };
                true
            }

            #[unsafe(method(rectForPage:))]
            fn rect_for_page(&self, _page: NSInteger) -> NSRect {
                self.bounds()
            }

            #[unsafe(method(locationOfPrintRect:))]
            fn location_of_print_rect(&self, _rect: NSRect) -> NSPoint {
                NSPoint::new(0.0, 0.0)
            }
        }
    );

    const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";

    fn paper_name(paper: Paper) -> &'static str {
        match paper {
            Paper::A3 => "iso-a3",
            Paper::A4 => "iso-a4",
            Paper::A5 => "iso-a5",
            Paper::Letter => "na-letter",
            Paper::Legal => "na-legal",
        }
    }

    pub fn print_operation(
        mtm: MainThreadMarker,
        page: &PrintPage,
    ) -> Result<Retained<NSPrintOperation>, String> {
        if !(1..=99).contains(&page.copies) {
            return Err(tr("인쇄 설정이 올바르지 않습니다", "Invalid print settings").into());
        }
        let image = STANDARD
            .decode(&page.png_base64)
            .ok()
            .filter(|bytes| bytes.starts_with(PNG_SIGNATURE))
            .and_then(|bytes| {
                NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(&bytes))
            })
            .ok_or(tr(
                "인쇄할 이미지를 읽을 수 없습니다",
                "Could not read the image to print",
            ))?;

        // 다음 인쇄에 설정이 남지 않도록 공용 설정은 복사해서 쓴다
        let info: Retained<NSPrintInfo> = NSPrintInfo::sharedPrintInfo().copy();
        // setPaperSize는 프린터에 따라 무시되므로 이름으로 고른다
        info.setPaperName(Some(&NSString::from_str(paper_name(page.paper))));
        info.setOrientation(if page.landscape {
            NSPaperOrientation::Landscape
        } else {
            NSPaperOrientation::Portrait
        });
        unsafe {
            info.dictionary().setObject_forKey(
                &NSNumber::new_u32(page.copies),
                ProtocolObject::from_ref(NSPrintCopies),
            );
        }

        // 프린터에 없는 용지라면 실제 용지에 비율을 지켜 맞춘다
        let frame = NSRect::new(NSPoint::new(0.0, 0.0), info.paperSize());
        let view: Retained<PageView> =
            unsafe { msg_send![PageView::alloc(mtm), initWithFrame: frame] };
        view.setImageScaling(NSImageScaling::ScaleProportionallyUpOrDown);
        view.setImage(Some(&image));

        let operation = NSPrintOperation::printOperationWithView_printInfo(&view, &info);
        operation.setJobTitle(Some(&NSString::from_str(&page.title)));
        Ok(operation)
    }

    pub fn show_print_sheet(window: &tauri::WebviewWindow, page: &PrintPage) -> Result<(), String> {
        let mtm = MainThreadMarker::new().ok_or("print_page must run on the main thread")?;
        let operation = print_operation(mtm, page)?;
        let ns_window = window.ns_window().map_err(|e| e.to_string())?;
        // SAFETY: Tauri가 돌려준 유효한 NSWindow이며 메인 스레드에서만 쓴다.
        // 완료 알림을 받지 않으므로 delegate와 selector는 비워 둔다.
        unsafe {
            let ns_window: &NSWindow = &*ns_window.cast();
            operation.runOperationModalForWindow_delegate_didRunSelector_contextInfo(
                ns_window,
                None,
                None,
                std::ptr::null_mut(),
            );
        }
        Ok(())
    }
}
