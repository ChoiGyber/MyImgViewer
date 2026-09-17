# Wails Auto Update 검토

현재 저장소에는 Wails 프로젝트를 식별하는 `wails.json`이 없습니다. 그래서 Electron/Tauri처럼 앱 코드에 자동 업데이트를 직접 연결할 대상은 없습니다.

Wails v2는 Tauri updater나 Electron updater처럼 공식 내장 자동 업데이트 플러그인을 제공하지 않습니다. Wails로 MyImgViewer를 별도 구현할 경우 지원 가능한 방식은 다음 구조입니다.

1. Go 백엔드가 GitHub Releases 또는 별도 업데이트 엔드포인트에서 최신 버전 메타데이터를 확인합니다.
2. 현재 앱 버전과 최신 버전을 semver로 비교합니다.
3. 업데이트가 있으면 프론트엔드에 릴리즈 노트와 설치 버튼을 표시합니다.
4. 설치 버튼에서 새 설치 파일을 다운로드합니다.
5. SHA-256 체크섬이나 서명 검증 후 설치 파일을 실행하고 앱을 종료합니다.

Wails 프로젝트가 추가되면 `wails.json`과 Go 진입점 기준으로 위 흐름을 연결하면 됩니다. 현재 전역 Wails CLI는 `C:\Users\racji\go\bin\wails.exe`에 설치되어 있고, `wails version` 기준 v2.15.0입니다.
