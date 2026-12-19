#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DESKTOP_DIR="$ROOT_DIR/desktop"
DIST_DIR="$ROOT_DIR/dist"
APP_BUNDLE="$DIST_DIR/SubCraft Studio.app"

export PATH="/usr/local/bin:/opt/homebrew/bin:$HOME/.local/bin:$PATH"

echo "=== 构建 SubCraft Studio macOS 原生桌面客户端 ==="

echo "1/4 构建前端生产静态包 (frontend/dist)..."
npm --prefix "$ROOT_DIR/frontend" run build

echo "2/4 编译原生 Swift WKWebView 桌面外壳..."
mkdir -p "$DIST_DIR"
rm -rf "$APP_BUNDLE"
mkdir -p "$APP_BUNDLE/Contents/MacOS"
mkdir -p "$APP_BUNDLE/Contents/Resources"

/usr/bin/swiftc -module-cache-path /tmp/subcraft-swift-cache -O \
  "$DESKTOP_DIR/SubCraftApp.swift" \
  -framework Cocoa -framework WebKit \
  -o "$APP_BUNDLE/Contents/MacOS/SubCraftStudio"

echo "3/4 组装应用图标与桌面包资源..."
cp "$DESKTOP_DIR/Info.plist" "$APP_BUNDLE/Contents/Info.plist"
cp "$DESKTOP_DIR/AppIcon.icns" "$APP_BUNDLE/Contents/Resources/AppIcon.icns"
printf "%s" "$ROOT_DIR" > "$APP_BUNDLE/Contents/Resources/project_path.txt"

echo "4/4 执行免费本地 Ad-hoc 签名（适配 Apple Silicon 原生运行）..."
/usr/bin/codesign --force --deep --sign - "$APP_BUNDLE" 2>/dev/null || true

if [[ "$1" == "--dmg" ]]; then
  DMG_PATH="$DIST_DIR/SubCraft-Studio-macOS.dmg"
  rm -f "$DMG_PATH"
  echo "正在打包 DMG 镜像: $DMG_PATH ..."
  /usr/bin/hdiutil create -volname "SubCraft Studio" -srcfolder "$APP_BUNDLE" -ov -format UDZO "$DMG_PATH"
fi

echo "✅ 构建完成！桌面应用位置: $APP_BUNDLE"
