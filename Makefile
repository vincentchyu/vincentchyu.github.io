.DEFAULT_GOAL := help
.PHONY: help init start stop restart status logs logs-static logs-admin build static preview admin \
	updatep photos-update photos-assets photos-check \
	synct tracks-sync updatet tracks-update tracks-rename-preview tracks-rename tracks-import \
	tracks-scan tracks-merge tracks-concat tracks-hr-backfill tracks-rename-gpx \
	updaten neodb-update sonic-lens-dev \
	test test-go verify check-js clean

# 自动探测 Go 编译器（优先 PATH，其次 asdf 活跃版本）
GO_BIN := $(shell command -v go 2>/dev/null)
ifeq ($(GO_BIN),)
  ifneq ($(wildcard $(HOME)/.asdf/installs/golang/1.27.1/go/bin/go),)
    GO_BIN := $(HOME)/.asdf/installs/golang/1.27.1/go/bin/go
  else ifneq ($(wildcard $(HOME)/.asdf/shims/go),)
    GO_BIN := $(HOME)/.asdf/shims/go
  else
    GO_BIN := go
  endif
endif

# 将探测到的 Go 目录注入 PATH，确保被 Makefile 调度的脚本（run.sh / python 等）也能找到 go
ifneq ($(findstring /,$(GO_BIN)),)
  export PATH := $(dir $(GO_BIN)):$(PATH)
endif

LOG_STATIC := $(HOME)/Library/Logs/site-preview.log
LOG_ADMIN  := $(HOME)/Library/Logs/photograph-management.log

help:
	@echo ""
	@echo "🌐 vincentchyu.github.io 统一任务调度与工具中枢 (Makefile)"
	@echo "=========================================================================="
	@echo "⚙️  本地服务与后台管理 (launchd / 前台调试):"
	@echo "  make init                   编译后台与预览二进制并安装 LaunchAgent"
	@echo "  make start                  构建摄影资源并启动后台 (:3002) 与预览 (:3000)"
	@echo "  make stop                   停止并卸载 LaunchAgent 服务，清理 shell/bin"
	@echo "  make restart                重建资源、刷新轨迹并重启全部 LaunchAgent 服务"
	@echo "  make status                 查看 launchd 任务与 :3000 / :3002 端口状态"
	@echo "  make logs                   实时追踪静态预览与管理后台日志 (logs-static / logs-admin)"
	@echo "  make build                  仅编译 photograph-management 与 site-preview 到 shell/bin/"
	@echo "  make static                 前台运行本地静态预览服务 (:3000) (alias: preview)"
	@echo "  make admin                  前台运行照片管理后台服务 (:3002)"
	@echo ""
	@echo "📷 摄影站点与资源流水线 (Photography):"
	@echo "  make updatep                扫描 gallery_images/ 提取 EXIF、压缩上传 R2 并更新索引 (alias: photos-update)"
	@echo "  make photos-assets          构建并压缩摄影页 JS Bundle (gallery.bundle.min.js)"
	@echo "  make photos-check           校验摄影页 JS Bundle 是否与源码同步 (--check)"
	@echo ""
	@echo "🧭 山河足迹轨迹工具链 (Footprint & Tracks):"
	@echo "  make synct                  一键增量同步 iPhone Apple Health 数据 (支持 ZIP=... ARGS=\"--dry-run\") (alias: tracks-sync)"
	@echo "  make updatet                扫描正式 GPX、抽稀、提取高程心率并与摄影时空对齐 (alias: tracks-update)"
	@echo "  make tracks-import          导入并标准化未处理 GPX 目录 (DIR=路径 ARGS=\"...\")"
	@echo "  make tracks-rename-preview  预览 pending/ 目录标准化重命名建议"
	@echo "  make tracks-rename          对 pending/ 目录应用标准化重命名 (--suggest-rename --run)"
	@echo "  make tracks-scan            扫描正式包与预备包 GPX 时空冲突 (TYPE=hiking ARGS=\"--self\")"
	@echo "  make tracks-merge           双向点位融合与心率插值合并 (TYPE=hiking NAME=... ID=... ARGS=\"--dry-run\")"
	@echo "  make tracks-concat          多日分段 GPX 首尾串联拼接 (PATTERN=... TITLE=... OUT=... ARGS=\"--dry-run\")"
	@echo "  make tracks-hr-backfill     回填历史 GPX 断层心率 (ARGS=\"--dry-run\")"
	@echo "  make tracks-rename-gpx      批量转换 Apple Watch 旧时间格式 GPX 文件名 (DIR=... ARGS=\"--dry-run\")"
	@echo ""
	@echo "📚 书影音 & 子站 (Media & SonicLens):"
	@echo "  make updaten                同步 NeoDB 书影音记录到 web/media/data/ (alias: neodb-update)"
	@echo "  make sonic-lens-dev         启动 SonicLens Cloudflare Pages 本地调试服务 (wrangler)"
	@echo ""
	@echo "🧪 校验、测试与清理 (Verify / Test / Clean):"
	@echo "  make test                   运行 Go 全量单元测试 (go test ./...)"
	@echo "  make verify                 校验摄影 JS Bundle 并运行 Go 全量测试"
	@echo "  make check-js               校验山河足迹 web/tracks/tracks.js 语法 (node --check)"
	@echo "  make clean                  清理 shell/bin/ 本地编译产物"
	@echo "=========================================================================="
	@echo "💡 提示: 带参数的命令支持透传变量，例如:"
	@echo "   make tracks-scan TYPE=hiking"
	@echo "   make tracks-merge NAME=五台山顺朝台 ARGS=\"--prefer-apple -dry-run\""
	@echo "   make tracks-concat PATTERN=喀拉峻 TITLE=喀拉峻全景大环线 ARGS=\"-dry-run\""
	@echo "   make synct ZIP=~/Downloads/导出.zip"
	@echo ""

# ==============================================================================
# 本地服务与后台管理（代理调度 run.sh / launchd / 前台运行）
# ==============================================================================
init:
	@zsh ./run.sh init

start:
	@zsh ./run.sh start

stop:
	@zsh ./run.sh stop

restart:
	@zsh ./run.sh restart

build:
	@mkdir -p ./shell/bin
	@"$(GO_BIN)" build -o ./shell/bin/photograph-management ./cmd/admin
	@"$(GO_BIN)" build -o ./shell/bin/site-preview ./cmd/static
	@echo "✅ 编译完成: ./shell/bin/photograph-management & ./shell/bin/site-preview"

static:
	@"$(GO_BIN)" run ./cmd/static

preview: static

admin:
	@"$(GO_BIN)" run ./cmd/admin

status:
	@echo "==> launchd 任务状态 (site-preview):"
	@launchctl print gui/$$(id -u)/com.vincent.site-preview.job 2>/dev/null | grep -E "state =|pid =|last exit code =" || echo "未在运行或未注册"
	@echo ""
	@echo "==> launchd 任务状态 (photograph-management):"
	@launchctl print gui/$$(id -u)/com.vincent.photograph-management.job 2>/dev/null | grep -E "state =|pid =|last exit code =" || echo "未在运行或未注册"
	@echo ""
	@echo "==> 端口 3000 / 3002 监听状态:"
	@lsof -nP -iTCP:3000 -iTCP:3002 -sTCP:LISTEN || echo "3000 / 3002 端口均未在监听"

logs:
	@touch "$(LOG_STATIC)" "$(LOG_ADMIN)"
	@tail -f "$(LOG_STATIC)" "$(LOG_ADMIN)"

logs-static:
	@touch "$(LOG_STATIC)"
	@tail -f "$(LOG_STATIC)"

logs-admin:
	@touch "$(LOG_ADMIN)"
	@tail -f "$(LOG_ADMIN)"

# ==============================================================================
# 摄影站点与资源流水线
# ==============================================================================
photos-update:
	@zsh ./run.sh updatep

updatep: photos-update

photos-assets:
	@"$(GO_BIN)" run ./cmd/build-photography-assets

photos-check:
	@"$(GO_BIN)" run ./cmd/build-photography-assets --check

# ==============================================================================
# 山河足迹轨迹工具链
# ==============================================================================
tracks-sync:
	@python3 ./shell/script/sync_tracks_pipeline.py $(if $(ZIP),"$(patsubst ~%,$(HOME)%,$(ZIP))") $(ARGS)

synct: tracks-sync

tracks-update:
	@"$(GO_BIN)" run ./cmd/update-tracks $(ARGS)

updatet: tracks-update

tracks-import:
	@if [ -z "$(DIR)" ]; then \
		echo "❌ 请指定导入目录，例如: make tracks-import DIR=~/.config/gpx/pending"; \
		exit 1; \
	fi
	@"$(GO_BIN)" run ./cmd/update-tracks --import-dir "$(patsubst ~%,$(HOME)%,$(DIR))" $(ARGS)

tracks-rename-preview:
	@"$(GO_BIN)" run ./cmd/update-tracks --suggest-rename $(ARGS)

tracks-rename:
	@"$(GO_BIN)" run ./cmd/update-tracks --suggest-rename --run $(ARGS)

tracks-scan:
	@"$(GO_BIN)" run ./cmd/scan-tracks $(if $(TYPE),-type "$(TYPE)") $(ARGS)

tracks-merge:
	@"$(GO_BIN)" run ./cmd/merge-tracks $(if $(TYPE),-type "$(TYPE)") $(if $(NAME),-name "$(NAME)") $(if $(ID),-id "$(ID)") $(ARGS)

tracks-concat:
	@"$(GO_BIN)" run ./cmd/concat-tracks $(if $(DIR),-dir "$(patsubst ~%,$(HOME)%,$(DIR))") $(if $(PATTERN),-pattern "$(PATTERN)") $(if $(TITLE),-title "$(TITLE)") $(if $(OUT),-out "$(OUT)") $(ARGS)

tracks-hr-backfill:
	@python3 ./shell/script/sync_apple_health_hr.py $(ARGS)

tracks-rename-gpx:
	@bash ./rename_gpx.sh "$(patsubst ~%,$(HOME)%,$(or $(DIR),$(HOME)/.config/gpx))" $(ARGS)

# ==============================================================================
# 书影音与 SonicLens 子站
# ==============================================================================
neodb-update:
	@"$(GO_BIN)" run ./cmd/update-neodb

updaten: neodb-update

sonic-lens-dev:
	@cd web/sonic-lens && wrangler pages dev public --d1 DB=lastfm-scrobbler-db $(ARGS)

# ==============================================================================
# 校验、测试与清理
# ==============================================================================
test-go:
	@"$(GO_BIN)" test ./...

test: test-go

verify:
	@"$(GO_BIN)" run ./cmd/build-photography-assets --check
	@"$(GO_BIN)" test ./...

check-js:
	@node --check web/tracks/tracks.js

clean:
	@echo "🧹 清理本地编译产物..."
	@rm -rf ./shell/bin
	@echo "✨ 清理完成"
