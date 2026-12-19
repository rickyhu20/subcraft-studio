#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
export PATH="/usr/local/bin:/opt/homebrew/bin:$HOME/.local/bin:$PATH"

echo "=== SubCraft Studio 本地双语视频翻译工作台 ==="
echo "1. 启动本地 FastAPI 音视频引擎 (http://127.0.0.1:8765) ..."
cd "$ROOT_DIR/backend"
uv run uvicorn main:app --host 127.0.0.1 --port 8765 &
BACKEND_PID=$!

trap "kill $BACKEND_PID 2>/dev/null || true" EXIT

echo "2. 启动前端工作台界面 (http://localhost:5173) ..."
cd "$ROOT_DIR/frontend"
npm run dev
