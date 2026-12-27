pub mod image_io;
pub mod image_process;
pub mod folder_nav;
pub mod image_batch;
pub mod image_history;
pub mod region_capture;
pub mod screen_capture;
pub mod print;
pub mod drag;

/// 폴더와 이미지를 읽는 명령은 메인 스레드 밖에서 실행한다. macOS의 폴더 접근 허용 창이나
/// 응답하지 않는 디스크를 기다리는 동안 앱 전체가 멈추지 않게 한다.
pub async fn off_main_thread<T: Send + 'static>(
    work: impl FnOnce() -> T + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())
}
