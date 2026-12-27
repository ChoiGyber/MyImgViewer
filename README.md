# MyImgViewer

[English](README.en.md)

폴더 속 사진을 빠르게 넘겨 보고, 크기 조절·회전·형식 변환을 한꺼번에 처리하는 이미지 뷰어입니다. Windows, macOS, Linux에서 쓸 수 있습니다.

**[최신 버전 내려받기](https://github.com/ChoiGyber/MyImgViewer/releases/latest)** · [가이버스튜디오](https://gyberstudio.com)

![사진 보기 화면](docs/images/viewer-ko.jpg)

## 할 수 있는 일

- **보기**: JPG, PNG, WebP, AVIF, TIFF, GIF, BMP, SVG, HEIC 등 여러 형식을 엽니다. 배율이나 표시 영역을 고정한 채 다음 사진으로 넘길 수 있습니다.
- **편집**: 크기 조절, 회전, 반전을 하고 JPEG, PNG, WebP, AVIF, TIFF로 저장합니다.
- **일괄 처리**: 여러 장을 골라 크기 조절, 회전, 형식 변환을 한 번에 처리합니다.
- **화면 캡처**: 전체 화면, 창, 사각형 영역을 캡처합니다. 모니터가 여러 대면 마우스 커서가 있는 모니터를 캡처합니다.
- **인쇄**: 용지와 배치를 미리 보며 인쇄합니다.
- **한국어·영어 화면**: 시스템 언어에 맞춰 시작하고, 툴바의 `EN`/`한` 버튼으로 바꿀 수 있습니다.

| 폴더 보기 | 인쇄 미리보기 |
|---|---|
| ![폴더 보기 화면](docs/images/folder-ko.jpg) | ![인쇄 화면](docs/images/print-ko.jpg) |

## 설치

| 운영체제 | 파일 | 필요한 환경 |
|---|---|---|
| Windows | `..._x64-setup.exe` | Windows 10 이상 |
| macOS | `..._universal.dmg` | macOS 13.3 이상 (Apple Silicon·Intel) |
| Linux | `..._amd64.deb` 또는 `..._amd64.AppImage` | Ubuntu 24.04 이상 또는 비슷한 시기 이후의 배포판 |

Linux의 Wayland 환경에서는 화면 캡처가 동작하지 않을 수 있습니다.

## 단축키

macOS에서는 `Ctrl` 대신 `⌘`를 쓸 수 있습니다.

| 키 | 동작 |
|---|---|
| `←` `→` · `PageUp` `PageDown` | 이전·다음 사진 |
| `+` `-` `0` | 확대·축소·배율 초기화 |
| `Ctrl+O` | 파일 열기 |
| `Ctrl+P` | 인쇄 |
| `Ctrl+Z` · `Ctrl+Y` | 실행 취소·다시 실행 |
| `Delete` | 휴지통으로 이동 |
| `F5` | 새로고침 |

## 문제 신고

툴바의 **문제 신고** 버튼을 누르면 앱 버전과 운영체제가 채워진 [이슈](https://github.com/ChoiGyber/MyImgViewer/issues) 작성 화면이 열립니다. 보안 취약점은 [비공개로 알려 주세요](SECURITY.md).

## 개발

[Tauri 2](https://tauri.app)와 React로 만들었습니다. Node.js와 Rust가 필요합니다.

```bash
cd tauri2
npm install
npx tauri dev
```
