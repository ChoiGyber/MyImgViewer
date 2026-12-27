mod commands;
mod i18n;
mod image_formats;

use commands::image_history::HistoryState;
use std::sync::Mutex;
use tauri::{Emitter, Manager, State};

#[derive(Default)]
struct FileOpenState {
    frontend_ready: bool,
    pending_path: Option<String>,
}

fn deliver_file_open(app: &tauri::AppHandle, path: String) {
    let state = app.state::<Mutex<FileOpenState>>();
    let mut file_open = state.lock().expect("file-open state lock poisoned");
    if !file_open.frontend_ready {
        file_open.pending_path = Some(path);
        return;
    }

    drop(file_open);
    let _ = app.emit("file:open", path);
}

#[cfg(target_os = "macos")]
fn handle_finder_open(app: &tauri::AppHandle, urls: Vec<tauri::Url>) {
    let path = urls
        .iter()
        .filter_map(|url| url.to_file_path().ok())
        .find(|path| path.is_file() && crate::image_formats::is_image_file(path));

    if let Some(path) = path.and_then(|path| path.into_os_string().into_string().ok()) {
        deliver_file_open(app, path);
    }
}

fn find_image_arg(args: &[String]) -> Option<String> {
    args.iter()
        .skip(1)
        .find(|a| {
            crate::image_formats::is_image_file(std::path::Path::new(a))
                && std::path::Path::new(a).exists()
        })
        .cloned()
}

/// File passed on first launch (file association / command line).
/// The frontend calls this after registering its file:open listener.
#[tauri::command]
fn get_startup_file(state: State<'_, Mutex<FileOpenState>>) -> Option<String> {
    let mut file_open = state.lock().expect("file-open state lock poisoned");
    file_open.frontend_ready = true;
    if let Some(path) = file_open.pending_path.take() {
        return Some(path);
    }
    drop(file_open);

    let args: Vec<String> = std::env::args().collect();
    find_image_arg(&args)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.unminimize();
                let _ = win.set_focus();
            }
            if let Some(file) = find_image_arg(&args) {
                deliver_file_open(app, file);
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_drag::init())
        .manage(Mutex::new(HistoryState::default()))
        .manage(Mutex::new(FileOpenState::default()))
        .manage(commands::region_capture::RegionCapture::default())
        .invoke_handler(tauri::generate_handler![
            get_startup_file,
            i18n::set_language,
            // image_io
            commands::image_io::image_load,
            commands::image_io::preview_load_pdf,
            commands::image_io::folder_get_images,
            // image_process
            commands::image_process::image_convert,
            commands::image_process::image_resize,
            commands::image_process::image_transform,
            commands::image_process::image_copy_to_clipboard,
            commands::image_process::image_delete,
            commands::print::print_page,
            commands::drag::drag_files,
            // folder_nav
            commands::folder_nav::folder_list_dirs,
            commands::folder_nav::folder_list,
            commands::folder_nav::folder_thumbnails,
            commands::folder_nav::shell_open_path,
            commands::folder_nav::get_quick_paths,
            commands::folder_nav::get_screenshots_dir,
            // image_batch
            commands::image_batch::batch_resize,
            commands::image_batch::batch_transform,
            commands::image_batch::batch_convert,
            // image_history
            commands::image_history::history_before_edit,
            commands::image_history::history_undo,
            commands::image_history::history_redo,
            // screen_capture
            commands::screen_capture::capture_get_sources,
            commands::screen_capture::capture_window_and_save,
            commands::screen_capture::capture_full_screen_and_save,
            commands::screen_capture::capture_crop_and_save,
            commands::region_capture::capture_region_start,
            commands::region_capture::capture_region_cursor,
            commands::region_capture::capture_region_screen,
            commands::region_capture::capture_region_overlay,
            commands::region_capture::capture_region_end,
        ])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls, .. } = _event {
                handle_finder_open(_app, urls);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn startup_file_detection_accepts_extended_and_iphone_extensions() {
        let temp = std::env::temp_dir().join(format!(
            "myimgviewer-startup-test-{}.HEIC",
            std::process::id()
        ));
        fs::write(&temp, b"not decoded in this test").unwrap();

        let args = vec![
            "myimgviewer".to_string(),
            temp.to_string_lossy().to_string(),
        ];
        let found = find_image_arg(&args);

        fs::remove_file(&temp).unwrap();
        assert_eq!(found, Some(temp.to_string_lossy().to_string()));
    }
}
