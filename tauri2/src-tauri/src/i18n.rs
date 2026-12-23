use std::sync::atomic::{AtomicBool, Ordering};

static ENGLISH: AtomicBool = AtomicBool::new(false);

/// 화면 언어가 정해지거나 바뀔 때 프론트엔드가 호출한다.
#[tauri::command]
pub fn set_language(language: String) {
    ENGLISH.store(language == "en", Ordering::Relaxed);
}

/// 사용자에게 보이는 메시지를 현재 언어로 고른다.
pub fn tr(ko: &'static str, en: &'static str) -> &'static str {
    if ENGLISH.load(Ordering::Relaxed) {
        en
    } else {
        ko
    }
}
