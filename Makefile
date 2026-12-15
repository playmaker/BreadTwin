SHELL := /usr/bin/env bash
.DEFAULT_GOAL := help

PORT ?= 5178
DEV_PORT ?= 5173
OPEN_BROWSER ?= 1
PID_FILE := .breadtwin-$(PORT).pid
LOG_FILE := .breadtwin-$(PORT).log
URL := http://127.0.0.1:$(PORT)

.PHONY: help install dev build start stop restart status logs test typecheck check verify docs docs-check examples clean

help: ## 显示所有常用维护命令
	@echo "BreadTwin 面包板孪生台 — 日常维护命令"
	@echo ""
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "  make %-11s %s\n", $$1, $$2}' $(MAKEFILE_LIST)
	@echo ""
	@echo "可选变量：PORT=$(PORT) DEV_PORT=$(DEV_PORT) OPEN_BROWSER=$(OPEN_BROWSER)"

install: ## 安装项目依赖（pnpm install）
	pnpm install

dev: ## 启动前端开发服务器（热更新，监听 127.0.0.1）
	pnpm dev -- --host 127.0.0.1 --port $(DEV_PORT)

build: ## 构建纯离线静态产物到 dist/
	pnpm build

start: ## 后台启动离线本地服务并打开浏览器（默认端口 5178）
	@if [ -f "$(PID_FILE)" ] && kill -0 "$$(cat "$(PID_FILE)")" 2>/dev/null; then \
		echo "BreadTwin 已在运行（PID $$(cat "$(PID_FILE)")）：$(URL)"; \
		exit 0; \
	fi; \
	if lsof -nP -iTCP:"$(PORT)" -sTCP:LISTEN >/dev/null 2>&1; then \
		echo "端口 $(PORT) 已被其他进程占用，请换一个端口，例如 make start PORT=<其他端口>"; \
		exit 1; \
	fi; \
	rm -f "$(PID_FILE)"; \
	if [ ! -f dist/index.html ]; then \
		echo "未找到 dist/index.html，先执行构建..."; \
		pnpm build; \
	fi; \
	if command -v python3 >/dev/null 2>&1; then \
		nohup python3 -m http.server "$(PORT)" --bind 127.0.0.1 --directory dist >"$(LOG_FILE)" 2>&1 & \
		echo $$! >"$(PID_FILE)"; \
	elif command -v node >/dev/null 2>&1; then \
		nohup node -e ' \
			const http = require("node:http"), fs = require("node:fs"), path = require("node:path"); \
			const root = path.resolve("dist"), port = Number(process.argv[1]); \
			const mime = {".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".json":"application/json; charset=utf-8"}; \
			http.createServer((req, res) => { \
				const u = (req.url || "/").split("?")[0]; \
				const p = path.join(root, u === "/" ? "index.html" : u.replace(/^\/+/, "")); \
				if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); res.end("Not found"); return; } \
				res.writeHead(200, {"Content-Type": mime[path.extname(p)] || "application/octet-stream"}); \
				fs.createReadStream(p).pipe(res); \
			}).listen(port, "127.0.0.1"); \
		' "$(PORT)" >"$(LOG_FILE)" 2>&1 & \
		echo $$! >"$(PID_FILE)"; \
	else \
		echo "未找到 python3 或 node，无法启动本地静态服务。"; \
		exit 1; \
	fi; \
	for i in 1 2 3 4 5 6 7 8 9 10; do \
		if curl -fsS "$(URL)/" >/dev/null 2>&1; then break; fi; \
		sleep 0.2; \
	done; \
	if ! kill -0 "$$(cat "$(PID_FILE)")" 2>/dev/null; then \
		echo "启动失败，请查看 $(LOG_FILE)："; \
		cat "$(LOG_FILE)"; \
		rm -f "$(PID_FILE)"; \
		exit 1; \
	fi; \
	echo "BreadTwin 已启动（PID $$(cat "$(PID_FILE)")）：$(URL)"; \
	if [ "$(OPEN_BROWSER)" = "1" ] && command -v open >/dev/null 2>&1; then \
		open "$(URL)" >/dev/null 2>&1 || true; \
	fi

stop: ## 停止后台运行的本地服务
	@if [ -f "$(PID_FILE)" ]; then \
		PID="$$(cat "$(PID_FILE)")"; \
		if kill -0 "$$PID" 2>/dev/null; then \
			kill "$$PID" 2>/dev/null || true; \
			sleep 0.2; \
			kill -9 "$$PID" 2>/dev/null || true; \
			echo "已停止 BreadTwin（PID $$PID）。"; \
		else \
			echo "BreadTwin 未在运行（清理过期 PID 文件）。"; \
		fi; \
		rm -f "$(PID_FILE)"; \
	else \
		echo "BreadTwin 当前未运行。"; \
	fi

restart: stop start ## 重启本地离线服务

status: ## 查看本地服务运行状态
	@if [ -f "$(PID_FILE)" ] && kill -0 "$$(cat "$(PID_FILE)")" 2>/dev/null; then \
		echo "运行中（PID $$(cat "$(PID_FILE)")）：$(URL)"; \
	else \
		echo "未运行。"; \
	fi

logs: ## 查看后台服务日志
	@if [ -f "$(LOG_FILE)" ]; then \
		tail -n 50 "$(LOG_FILE)"; \
	else \
		echo "暂无日志文件 $(LOG_FILE)。"; \
	fi

test: ## 运行全部自动化单元测试（含 TC01-TC22）
	pnpm test

typecheck: ## 运行 TypeScript 严格类型检查
	pnpm typecheck

check: typecheck test build ## 一次执行类型检查、测试与离线构建

verify: ## 通过 ego-browser 端到端验证全部已映射功能（证据在 artifacts/）
	node scripts/verify/verify.mjs all --port 5188

docs: ## 从源码重新生成 docs/RULES.md
	node scripts/gen-rules-doc.mjs

docs-check: ## 校验 README 与 docs/ 引用的路径、命令、计数是否仍然成立
	node scripts/check-docs.mjs

examples: ## 重新生成并校验示例工程文件（examples/）
	pnpm run export-examples

clean: stop ## 停止服务并清理 dist/ 与运行临时文件
	rm -rf dist .breadtwin-*.pid .breadtwin-*.log
	@echo "已清理 dist/ 与本地运行临时文件。"
