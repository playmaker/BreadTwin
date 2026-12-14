#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
DIST_DIR="$DIR/dist"
PORT="${BREADTWIN_PORT:-5178}"
URL="http://127.0.0.1:${PORT}"

if [ ! -f "$DIST_DIR/index.html" ]; then
  echo "未找到构建产物 dist/index.html。"
  if command -v pnpm >/dev/null 2>&1; then
    echo "正在执行构建（pnpm build）..."
    (cd "$DIR" && pnpm build)
  else
    echo "请先在项目目录执行 pnpm install && pnpm build 后再运行本脚本。"
    read -r -p "按回车键退出..."
    exit 1
  fi
fi

echo "正在启动 BreadTwin 面包板孪生台（仅监听本机 127.0.0.1:${PORT}，支持完全断网使用）..."
echo "关闭本终端窗口即可停止服务。"

(
  sleep 1
  open "$URL" >/dev/null 2>&1 || true
) &

if command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$DIST_DIR"
elif command -v node >/dev/null 2>&1; then
  exec node -e '
    const http = require("node:http");
    const fs = require("node:fs");
    const path = require("node:path");
    const root = process.argv[1];
    const port = Number(process.argv[2]);
    const mime = {
      ".html": "text/html; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".json": "application/json; charset=utf-8",
    };
    http.createServer((req, res) => {
      const cleanUrl = (req.url || "/").split("?")[0];
      const rel = cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, "");
      const filePath = path.join(root, rel);
      if (!filePath.startsWith(root) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    }).listen(port, "127.0.0.1", () => {
      console.log("Serving BreadTwin at http://127.0.0.1:" + port);
    });
  ' "$DIST_DIR" "$PORT"
else
  echo "未检测到 python3 或 node，请安装其中任意一个后再试。"
  read -r -p "按回车键退出..."
  exit 1
fi
