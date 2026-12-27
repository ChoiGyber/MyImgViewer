# MyImgViewer

[한국어](README.md)

An image viewer for flipping through photo folders and resizing, rotating and converting images in batches. It runs on Windows, macOS and Linux.

**[Download the latest version](https://github.com/ChoiGyber/MyImgViewer/releases/latest)** · [Gyber Studio](https://gyberstudio.com/en/)

![Viewing a photo](docs/images/viewer-en.jpg)

## Features

- **View**: open JPG, PNG, WebP, AVIF, TIFF, GIF, BMP, SVG, HEIC and more. Keep the zoom level or the display area locked while you move between photos.
- **Edit**: resize, rotate and flip, then save as JPEG, PNG, WebP, AVIF or TIFF.
- **Batch**: resize, rotate or convert many images at once.
- **Capture**: the full screen, a window or a rectangular area. With several monitors, the one under the mouse cursor is captured.
- **Print**: preview the paper and layout before printing.
- **English and Korean**: starts in your system language. Switch with the `EN`/`한` button in the toolbar.

| Folder view | Print preview |
|---|---|
| ![Folder view](docs/images/folder-en.jpg) | ![Print preview](docs/images/print-en.jpg) |

## Install

| System | File | Requires |
|---|---|---|
| Windows | `..._x64-setup.exe` | Windows 10 or later |
| macOS | `..._universal.dmg` | macOS 13.3 or later (Apple Silicon and Intel) |
| Linux | `..._amd64.deb` or `..._amd64.AppImage` | Ubuntu 24.04 or later, or a distribution of similar age |

Screen capture may not work on Linux under Wayland.

## Shortcuts

On macOS you can use `⌘` instead of `Ctrl`.

| Key | Action |
|---|---|
| `←` `→` · `PageUp` `PageDown` | Previous / next photo |
| `+` `-` `0` | Zoom in / zoom out / reset zoom |
| `Ctrl+O` | Open a file |
| `Ctrl+P` | Print |
| `Ctrl+Z` · `Ctrl+Y` | Undo / redo |
| `Delete` | Move to trash |
| `F5` | Reload |

## Report a problem

The **Report a problem** button in the toolbar opens a new [issue](https://github.com/ChoiGyber/MyImgViewer/issues) with the app version and operating system filled in. Please report security vulnerabilities [privately](SECURITY.md).

## Development

Built with [Tauri 2](https://tauri.app) and React. You need Node.js and Rust.

```bash
cd tauri2
npm install
npx tauri dev
```
