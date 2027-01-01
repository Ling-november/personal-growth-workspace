# Ubuntu 桌面版

已启用双系统共享的电脑请优先参阅[双系统使用说明](双系统共享.md)，以下数据路径仅适用于独立版。

在 Ubuntu 22.04 x86_64 桌面、已登录的普通用户会话里，将源码放到准备长期使用的目录。需要 Python 3、curl、xz、systemd 用户会话、xdg-utils 和浏览器。安装时联网，在项目根目录运行一次。

```bash
bash ubuntu/install.sh
```

安装脚本在用户目录准备独立 Node.js、安装锁定依赖、检查并构建界面，注册桌面图标与应用菜单。重复安装会重新构建、重启服务并将应用入口指向当前目录。已有安装请先备份。源码包没有个人数据，首次安装为空库。请勿在正在使用的服务实例上同时启动第二个后端。

- 平时双击桌面「成长工作台」，或按 Super 键搜索应用名。桌面只显示文件时，右键选择「允许运行」。如果服务正在运行，可以直接打开 http://127.0.0.1:3210 。
- 服务按需启动，浏览器关闭后仍会运行。停止可用 `systemctl --user stop personal-growth-workspace`，检查可用 `systemctl --user status personal-growth-workspace`。
- 数据目录为 `~/.local/share/personal-growth-workspace/`。设置中的「立即备份」会生成 backups/*.backup。完整备份含私人内容。本机服务固定使用端口 3210 和上述目录，优先于 .env。用户切换系统后不会自动同步。
- 迁移备份前请先备份目标端，保留两端原件。将可信的 .backup 原名放进目标的 backups/ 后，在设置中恢复。恢复会替换目标端的库，无法合并两个系统的新增记录。
- 「项目中心」支持「未开始」，此状态在原 V2 的 Windows 界面显示为「暂停」。用蓝色笔记图标从任务新建关联学习记录，保存后可在项目中回看。日期和星标仍独立生效。
- 若要本地修改源码，先执行 `export PATH="$HOME/.local/opt/node-v24.24.0-linux-x64/bin:$PATH"`，再使用 npm 命令。浏览器测试可使用 `node node_modules/playwright-core/cli.js install chromium --no-shell` 和 `CHROME_CHANNEL=chromium npm run test:browser`。
