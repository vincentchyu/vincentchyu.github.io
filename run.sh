#!/bin/zsh

# Check if exiftool is installed
if ! command -v exiftool &> /dev/null; then
    echo "exiftool could not be found"
    echo "Installing exiftool using Homebrew..."
    if command -v brew &> /dev/null; then
        brew install exiftool
    else
        echo "Homebrew is not installed. Please install Homebrew or install exiftool manually."
        exit 1
    fi
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)/shell/script"

case "$1" in
  init)
    sh "$SCRIPT_DIR/build_photograph-management_launchctl.sh"
    ;;
  start)
    go run ./cmd/build-photography-assets
    sh "$SCRIPT_DIR/start_photograph-management.sh"
    ;;
  stop)
    sh "$SCRIPT_DIR/stop_photograph-management.sh"
    ;;
  updatep)
    go run cmd/update-photos/main.go
    ;;
  updatet)
    go run cmd/update-tracks/main.go
    ;;
  synct)
    python3 "$SCRIPT_DIR/sync_tracks_pipeline.py" "$2"
    ;;
  updaten)
    go run cmd/update-neodb/main.go
    ;;
  verify)
    go run ./cmd/build-photography-assets --check
    go test ./...
    ;;
  restart)
    go run ./cmd/build-photography-assets
    go run cmd/update-tracks/main.go
    # go run ./cmd/update-neodb/main.go
    sh "$SCRIPT_DIR/stop_photograph-management.sh"
    sh "$SCRIPT_DIR/build_photograph-management_launchctl.sh"
    sh "$SCRIPT_DIR/start_photograph-management.sh"
    ;;
  *)
    echo "用法: $0 {init|start|stop|updatep|updatet|synct|updaten|verify|restart}"
    echo "  init    初始化并安装 admin + 静态预览的 LaunchAgent"
    echo "  start   同时启动照片管理后台(:3002)和本地博客预览(:3000)"
    echo "  stop    停止上述两个本地服务"
    echo "  updatep 运行照片更新"
    echo "  updatet 运行山河足迹轨迹更新与摄影时空对齐"
    echo "  synct   一键自动同步 iPhone 苹果健康增量数据到山河足迹 (支持 ./run.sh synct [zip路径])"
    echo "  updaten 运行 NeoDB 书影音数据更新"
    echo "  verify  校验摄影 bundle 是否最新，并运行 Go 测试"
    exit 1
    ;;
esac
