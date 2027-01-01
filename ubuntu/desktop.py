#!/usr/bin/python3
"""Install or open this checkout using a per-user systemd service on Ubuntu."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
HOME = Path.home()
UNIT = "personal-growth-workspace.service"
URL = "http://127.0.0.1:3210"
APPS = HOME / ".local/share/applications"
SERVICE = HOME / ".config/systemd/user" / UNIT
DATA = HOME / ".local/share/personal-growth-workspace"
os.umask(0o077)


def run(*args):
    return subprocess.run(args, check=True, text=True, stdout=subprocess.PIPE).stdout.strip()


def systemd(value):
    return json.dumps(str(value).replace("%", "%%"), ensure_ascii=False)


def install():
    node = Path(shutil.which("node") or "/missing").resolve()
    version = run(node, "-p", "process.versions.node").split(".")
    if version[0] != "24" or int(version[1]) < 14 or not (ROOT / "dist/index.html").is_file():
        sys.exit("请使用 Node 24.14+ 的 24 系列，先执行 npm ci 和 npm run build。")
    for path in (DATA, APPS, SERVICE.parent):
        path.mkdir(parents=True, exist_ok=True)
    SERVICE.write_text(f"""[Unit]
Description=Personal Growth Workspace

[Service]
Type=simple
WorkingDirectory={str(ROOT).replace("%", "%%")}
ExecStart={systemd(node)} --env-file-if-exists=.env server/index.ts
Environment={systemd("GROWTH_DATA=" + str(DATA))} PORT=3210
UMask=0077
Restart=on-failure
RestartSec=4
NoNewPrivileges=yes
PrivateTmp=yes
""")
    run("systemctl", "--user", "daemon-reload")
    script = str(Path(__file__).resolve()).replace("%", "%%")
    if any(c in script for c in ('"', '$', '`', '\\', '\n')):
        sys.exit("请使用不含特殊符号的项目目录。")
    command = f'/usr/bin/python3 "{script}"'
    entry = APPS / "personal-growth-workspace.desktop"
    entry.write_text(f"""[Desktop Entry]
Type=Application
Name=成长工作台
Comment=学习记录、个人项目与复盘
Keywords=Growth;ROS;学习;项目;
Exec={command} open
Icon={ROOT}/public/logo.svg
Terminal=false
Categories=Office;ProjectManagement;
StartupNotify=false
Actions=Backups;Stop;

[Desktop Action Backups]
Name=打开备份文件夹
Exec={command} backups

[Desktop Action Stop]
Name=停止工作台服务
Exec={command} stop
""")
    entry.chmod(0o755)
    desk = Path(run("xdg-user-dir", "DESKTOP"))
    if desk.is_dir() and desk != HOME:
        icon = desk / entry.name
        shutil.copy2(entry, icon)
        subprocess.run(["gio", "set", str(icon), "metadata::trusted", "true"])
    print(entry)


def launch():
    run("systemctl", "--user", "start", UNIT)
    http = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(90):
        try:
            with http.open(URL + "/api/health", timeout=0.5) as response:
                result = json.load(response)
            pid = run("systemctl", "--user", "show", UNIT, "-p", "MainPID", "--value")
            if result.get("service") == "growth-workspace" and pid != "0" and str(result.get("pid")) == pid:
                run("xdg-open", URL)
                return
        except (OSError, ValueError):
            pass
        time.sleep(0.2)
    raise RuntimeError("服务未就绪，请检查 3210 端口是否被其他应用占用。")


if __name__ == "__main__":
    action = sys.argv[1] if len(sys.argv) > 1 else "open"
    try:
        if action == "install":
            install()
        elif action == "stop":
            run("systemctl", "--user", "stop", UNIT)
        elif action == "backups":
            run("systemctl", "--user", "start", UNIT)
            node = HOME / ".local/opt/node-v24.24.0-linux-x64/bin/node"
            os.chdir(ROOT)
            script = "import {Store} from './server/store.ts';const db=new Store();console.log(db.dir);db.db.close()"
            folder = run(node if node.exists() else "node", "--env-file-if-exists=.env", "--input-type=module", "-e", script)
            run("xdg-open", Path(folder) / "backups")
        elif action == "open":
            launch()
        else:
            sys.exit("用法：desktop.py [install|open|stop|backups]")
    except (OSError, RuntimeError, subprocess.CalledProcessError) as exc:
        if action != "install" and shutil.which("zenity"):
            subprocess.run(["zenity", "--error", "--title=成长工作台",
                            "--text=操作失败，请检查服务状态。双系统版请确认 Data 盘可读写。\nsystemctl --user status " + UNIT])
        sys.exit(str(exc))
