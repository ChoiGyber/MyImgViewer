#!/bin/bash
# Mac에서 실행된다: 유니버설 DMG 빌드 → Developer ID 서명 → 검증 → 공증 → 스테이플.
# scripts/build-macos.mjs 가 소스와 함께 보내고 GUI 세션(LaunchAgent)에서 실행한다.
# SSH 세션에서는 키체인이 잠겨 있어 서명과 공증이 실패한다.
set -euo pipefail
WORK=$1 VERSION=$2 PROFILE=$3
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin" CI=true
# Xcode 27.3의 strip은 Mach-O를 깨뜨려(mis-aligned LINKEDIT string pool) dyld가 로드를 거부한다
export CARGO_PROFILE_RELEASE_STRIP=false
ok= mnt=
finish() {
  rc=$?
  [ -z "$mnt" ] || hdiutil detach -quiet "$mnt" || true
  [ -n "$ok" ] || [ "$rc" -ne 0 ] || rc=1
  echo "$rc" > "$WORK/done"
}
trap finish EXIT
cd "$WORK"

rm -rf src.new && mkdir src.new && tar -xf src.tar -C src.new && mkdir -p src
rsync -a --delete --exclude=target --exclude=node_modules src.new/ src/
rm -rf src.new out && mkdir out

identity=$(security find-identity -v -p codesigning | sed -n 's/.*"\(Developer ID Application: .*\)"/\1/p' | head -1)
[ -n "$identity" ] || { echo "Developer ID Application 인증서를 찾을 수 없습니다."; exit 1; }

cd src/tauri2
bundle=src-tauri/target/universal-apple-darwin/release/bundle
rm -rf "$bundle"
npm ci --no-audit --no-fund
npx --yes @tauri-apps/cli@2.11.4 build --target universal-apple-darwin \
  --config "{\"bundle\":{\"macOS\":{\"signingIdentity\":\"$identity\"}}}" -- --locked

dmg="$WORK/out/MyImgViewer_${VERSION}_universal.dmg"
cp "$bundle/dmg/MyImgViewer_${VERSION}_universal.dmg" "$dmg"
# dmg가 유일한 대상이면 Tauri가 중간 산출물인 .app을 지우므로 DMG 안의 앱을 검사한다
mnt="$WORK/mnt" && mkdir -p "$mnt"
hdiutil attach -quiet -readonly -nobrowse -mountpoint "$mnt" "$dmg"
app="$mnt/MyImgViewer.app"
plist() { /usr/libexec/PlistBuddy -c "Print :$1" "$app/Contents/Info.plist"; }
[ "$(plist CFBundleShortVersionString)" = "$VERSION" ]
exe="$app/Contents/MacOS/$(plist CFBundleExecutable)"
archs=" $(lipo -archs "$exe") "
[[ "$archs" == *" arm64 "* && "$archs" == *" x86_64 "* ]]
codesign --verify --deep --strict "$app"
xcrun dyld_info -validate_only "$exe"
hdiutil detach -quiet "$mnt"; mnt=

xcrun notarytool submit "$dmg" --keychain-profile "$PROFILE" --wait
xcrun stapler staple "$dmg"
xcrun stapler validate "$dmg"
spctl -a -vv -t open --context context:primary-signature "$dmg"

# 자동 업데이트용: 공증된 앱을 꺼내 스테이플한 뒤 묶는다. 서명은 비밀 키가 있는 PC에서 한다
mnt="$WORK/mnt"
hdiutil attach -quiet -readonly -nobrowse -mountpoint "$mnt" "$dmg"
rm -rf "$WORK/app" && mkdir "$WORK/app" && cp -R "$mnt/MyImgViewer.app" "$WORK/app/"
hdiutil detach -quiet "$mnt"; mnt=
xcrun stapler staple "$WORK/app/MyImgViewer.app"
spctl -a -vv "$WORK/app/MyImgViewer.app"
COPYFILE_DISABLE=1 tar -czf "$WORK/out/MyImgViewer_${VERSION}_universal.app.tar.gz" -C "$WORK/app" MyImgViewer.app
rm -rf "$WORK/app"
ok=1
