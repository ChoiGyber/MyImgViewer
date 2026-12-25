//! Windows와 Linux 파일 끌어내기. macOS는 tauri-plugin-drag를 쓴다.
//!
//! - Windows: 플러그인은 복사와 이동 중 하나만 허용하므로 셸의 끌기를 직접 불러, 탐색기에서 끌 때처럼
//!   놓는 곳과 Ctrl·Shift 키가 이동·복사를 정하게 한다.
//! - Linux: 플러그인 2.1.1은 받는 쪽이 파일 목록을 요청하기 전에 목록을 지워 아무것도 전달하지 못한다.
//!   고쳐진 2.2.0은 Tauri 2.13이 필요하다.

#[cfg(any(windows, target_os = "linux"))]
fn existing_files(file_paths: &[String]) -> Result<Vec<std::path::PathBuf>, String> {
    let paths = file_paths
        .iter()
        .map(|path| std::path::absolute(path).map_err(|e| e.to_string()))
        .collect::<Result<Vec<_>, _>>()?;
    if paths.is_empty() || !paths.iter().all(|path| path.is_file()) {
        return Err(crate::i18n::tr("파일을 찾을 수 없습니다", "File not found").into());
    }
    Ok(paths)
}

/// 끌기가 끝나면(놓거나 취소하면) 돌아온다. 파일을 옮기는 작업은 놓은 쪽이 하며 그 뒤에 끝날 수 있다.
#[tauri::command]
#[cfg_attr(not(target_os = "linux"), allow(unused_variables))]
pub async fn drag_files(
    window: tauri::WebviewWindow,
    file_paths: Vec<String>,
    icon: Option<String>,
    move_files: Option<bool>,
) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let (done, result) = std::sync::mpsc::channel();
        let target = window.clone();
        window
            .run_on_main_thread(move || {
                let mode = move_files.unwrap_or(false);
                if let Err(e) = gtk_drag::start(&target, &file_paths, icon.as_deref(), mode, done.clone()) {
                    let _ = done.send(Err(e));
                }
            })
            .map_err(|e| e.to_string())?;
        result.recv().map_err(|e| e.to_string())?
    }
    #[cfg(windows)]
    {
        let (done, result) = std::sync::mpsc::channel();
        let target = window.clone();
        window
            .run_on_main_thread(move || {
                let _ = done.send(shell::drag(&target, &file_paths));
            })
            .map_err(|e| e.to_string())?;
        result.recv().map_err(|e| e.to_string())?
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    Err("drag_files is not available on this platform".into())
}

#[cfg(target_os = "linux")]
mod gtk_drag {
    use base64::{engine::general_purpose::STANDARD, Engine};
    use gtk::gdk::DragAction;
    use gtk::gdk_pixbuf::{Pixbuf, PixbufLoader};
    use gtk::glib;
    use gtk::prelude::*;
    use std::{cell::RefCell, rc::Rc, sync::mpsc::Sender};

    fn decode_icon(data_url: &str) -> Option<Pixbuf> {
        let png = STANDARD.decode(data_url.split_once(',')?.1).ok()?;
        let loader = PixbufLoader::new();
        let written = loader.write(&png);
        loader.close().and(written).ok()?;
        loader.pixbuf()
    }

    /// 끌기를 시작하고 바로 돌아온다. 받는 쪽이 파일 목록을 다 받았거나 끌기가 취소되면 `done`으로 알린다.
    pub fn start(
        window: &tauri::WebviewWindow,
        file_paths: &[String],
        icon: Option<&str>,
        move_files: bool,
        done: Sender<Result<(), String>>,
    ) -> Result<(), String> {
        // 인코딩하지 않으면 한글 같은 ASCII 밖의 글자가 든 이름이 하나만 있어도 목록 전체가 비워진다.
        let uris = super::existing_files(file_paths)?
            .iter()
            .map(|path| glib::filename_to_uri(path, None).map(|uri| uri.to_string()))
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let window = window.gtk_window().map_err(|e| e.to_string())?;
        let targets = gtk::TargetList::new(&[]);
        targets.add_uri_targets(0);
        let action = if move_files { DragAction::MOVE } else { DragAction::COPY };
        let drag = window
            .drag_begin_with_coordinates(&targets, action, 1, None, -1, -1)
            .ok_or("could not start the drag")?;
        if let Some(icon) = icon.and_then(decode_icon) {
            drag.drag_set_icon_pixbuf(&icon, 0, 0);
        }

        // 받는 쪽은 버튼을 놓은 뒤에 목록을 요청하므로 처리기를 drag-end까지 둔다.
        let current = drag.clone();
        let on_data_get = window.connect_drag_data_get(move |_, context, data, _, _| {
            if *context == current {
                data.set_uris(&uris.iter().map(String::as_str).collect::<Vec<_>>());
            }
        });
        let handlers = Rc::new(RefCell::new(vec![on_data_get]));
        let own_handlers = handlers.clone();
        let on_end = window.connect_drag_end(move |window, context| {
            if *context == drag {
                for handler in own_handlers.take() {
                    window.disconnect(handler);
                }
                let _ = done.send(Ok(()));
            }
        });
        handlers.borrow_mut().push(on_end);
        Ok(())
    }
}

#[cfg(windows)]
mod shell {
    use std::path::{Path, PathBuf};
    use windows::core::{Result, HSTRING};
    use windows::Win32::System::Com::{CoTaskMemFree, IDataObject};
    use windows::Win32::System::Ole::{
        IDropSource, OleInitialize, OleUninitialize, DROPEFFECT, DROPEFFECT_COPY, DROPEFFECT_LINK,
        DROPEFFECT_MOVE,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON};
    use windows::Win32::UI::Shell::Common::ITEMIDLIST;
    use windows::Win32::UI::Shell::{
        BHID_DataObject, SHCreateShellItemArrayFromIDLists, SHDoDragDrop, SHParseDisplayName,
    };

    /// 탐색기가 파일을 끌 때 허용하는 동작과 같다.
    pub const ALLOWED_EFFECTS: DROPEFFECT =
        DROPEFFECT(DROPEFFECT_COPY.0 | DROPEFFECT_MOVE.0 | DROPEFFECT_LINK.0);

    struct ItemId(*mut ITEMIDLIST);

    impl ItemId {
        fn parse(path: &Path) -> Result<Self> {
            let mut id = std::ptr::null_mut();
            unsafe { SHParseDisplayName(&HSTRING::from(path), None, &mut id, 0, None)? };
            Ok(Self(id))
        }
    }

    impl Drop for ItemId {
        fn drop(&mut self) {
            unsafe { CoTaskMemFree(Some(self.0.cast())) };
        }
    }

    pub fn data_object(paths: &[PathBuf]) -> Result<IDataObject> {
        let ids = paths.iter().map(|p| ItemId::parse(p)).collect::<Result<Vec<_>>>()?;
        let raw: Vec<_> = ids.iter().map(|id| id.0.cast_const()).collect();
        unsafe { SHCreateShellItemArrayFromIDLists(&raw)?.BindToHandler(None, &BHID_DataObject) }
    }

    pub fn drag(
        window: &tauri::WebviewWindow,
        file_paths: &[String],
    ) -> std::result::Result<(), String> {
        let paths = super::existing_files(file_paths)?;
        // 버튼을 이미 놓았으면 시작하자마자 마우스 아래에 파일이 떨어지므로 끌지 않는다.
        let pressed = |key| unsafe { GetAsyncKeyState(key) } < 0;
        if !pressed(VK_LBUTTON.0.into()) && !pressed(VK_RBUTTON.0.into()) {
            return Ok(());
        }

        let hwnd = window.hwnd().map_err(|e| e.to_string())?;
        // SAFETY: 창을 만든 메인 스레드에서 실행되며, OLE 초기화와 해제가 짝을 이룬다.
        unsafe {
            OleInitialize(None).map_err(|e| e.to_string())?;
            let result = data_object(&paths)
                .and_then(|data| SHDoDragDrop(Some(hwnd), &data, None::<&IDropSource>, ALLOWED_EFFECTS));
            OleUninitialize();
            // 놓은 쪽이 "이동"이라고 답해도 원본을 지우지 않는다. 탐색기는 이동을 스스로 끝낸다.
            result.map(|_| ()).map_err(|e| e.message())
        }
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::shell::{data_object, ALLOWED_EFFECTS};
    use std::path::{Path, PathBuf};
    use std::time::{Duration, Instant};
    use windows::core::HSTRING;
    use windows::Win32::Foundation::POINTL;
    use windows::Win32::System::Ole::{
        IDropTarget, OleInitialize, DROPEFFECT, DROPEFFECT_COPY, DROPEFFECT_MOVE,
    };
    use windows::Win32::System::SystemServices::{MK_CONTROL, MK_LBUTTON, MODIFIERKEYS_FLAGS};
    use windows::Win32::UI::Shell::{BHID_SFUIObject, IShellItem, SHCreateItemFromParsingName};
    use windows::Win32::UI::WindowsAndMessaging::{
        DispatchMessageW, PeekMessageW, MSG, PM_REMOVE,
    };

    /// 탐색기 폴더에 놓은 것과 같은 동작을 하고, 폴더가 고른 동작을 돌려준다.
    fn drop_on_folder(files: &[PathBuf], folder: &Path, keys: MODIFIERKEYS_FLAGS) -> DROPEFFECT {
        unsafe {
            OleInitialize(None).unwrap();
            let data = data_object(files).unwrap();
            let item: IShellItem =
                SHCreateItemFromParsingName(&HSTRING::from(folder), None).unwrap();
            let target: IDropTarget = item.BindToHandler(None, &BHID_SFUIObject).unwrap();
            let mut chosen = ALLOWED_EFFECTS;
            target
                .DragEnter(&data, keys, POINTL::default(), &mut chosen)
                .unwrap();
            let mut effect = ALLOWED_EFFECTS;
            target.Drop(&data, keys, POINTL::default(), &mut effect).unwrap();

            let expected: Vec<_> = files.iter().map(|f| folder.join(f.file_name().unwrap())).collect();
            let deadline = Instant::now() + Duration::from_secs(20);
            while !expected.iter().all(|f| f.exists()) && Instant::now() < deadline {
                let mut message = MSG::default();
                while PeekMessageW(&mut message, None, 0, 0, PM_REMOVE).as_bool() {
                    DispatchMessageW(&message);
                }
                std::thread::sleep(Duration::from_millis(20));
            }
            chosen
        }
    }

    #[test]
    fn dropping_selected_files_on_a_folder_moves_or_copies_all_of_them() {
        let root = std::env::temp_dir().join(format!("myimgviewer-drag-{}", std::process::id()));
        let (moved, copied) = (root.join("이동"), root.join("복사"));
        std::fs::create_dir_all(&moved).unwrap();
        std::fs::create_dir_all(&copied).unwrap();
        let files: Vec<_> = ["사진 1.png", "b.png", "c.png"].map(|name| root.join(name)).into();
        for file in &files {
            std::fs::write(file, file.to_string_lossy().as_bytes()).unwrap();
        }
        let content = |dir: &Path| -> Vec<_> {
            files
                .iter()
                .map(|f| std::fs::read(dir.join(f.file_name().unwrap())).ok())
                .collect()
        };
        let original = content(&root);

        assert_eq!(drop_on_folder(&files, &copied, MK_LBUTTON | MK_CONTROL), DROPEFFECT_COPY);
        assert_eq!(content(&copied), original);
        assert_eq!(content(&root), original, "복사는 원본을 남겨야 한다");

        assert_eq!(drop_on_folder(&files, &moved, MK_LBUTTON), DROPEFFECT_MOVE);
        assert_eq!(content(&moved), original);
        assert!(files.iter().all(|f| !f.exists()), "이동은 원본을 남기지 않아야 한다");

        std::fs::remove_dir_all(&root).unwrap();
    }
}
