#!/usr/bin/env bash
# Ubuntu x86_64, user-level install. Does not require root or edit shell profiles.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")/.."
if [[ $(uname -m) != x86_64 || $EUID == 0 ]]; then
  echo "请使用 x86_64 Ubuntu 桌面普通用户安装。" >&2
  exit 1
fi
version=node-v24.24.0-linux-x64
opt="$HOME/.local/opt"
data="$HOME/.local/share/personal-growth-workspace"
if [[ -e .env ]] && ! grep -q "^GROWTH_SHARED_ID=" .env && ! grep -Fxq "GROWTH_DATA=\"$data\"" .env; then
  echo "检测到已有 .env。请先确认项目的数据路径与桌面服务一致，再按说明安装。" >&2
  exit 1
fi
if [[ ! -x "$opt/$version/bin/node" ]]; then
  mkdir -p "$opt"
  tmpdir=$(mktemp -d)
  trap 'rm -rf -- "$tmpdir"' EXIT
  curl --fail --location --retry 3 "https://nodejs.org/dist/v24.24.0/$version.tar.xz" -o "$tmpdir/node.tar.xz"
  echo "e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17  $tmpdir/node.tar.xz" | sha256sum --check
  tar -xJf "$tmpdir/node.tar.xz" -C "$opt"
fi
export PATH="$opt/$version/bin:$PATH"
if [[ ! -e .env ]]; then printf 'GROWTH_DATA="%s"\n' "$data" > .env; fi
npm ci --no-audit --no-fund
npm run check
npm run build
/usr/bin/python3 ubuntu/desktop.py install
systemctl --user restart personal-growth-workspace.service
echo '安装完成。请从应用菜单打开「成长工作台」。'
