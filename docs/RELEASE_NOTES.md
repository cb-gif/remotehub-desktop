# RemoteHub Desktop 0.1.0-beta.11

本次预发布改进远程文件管理，并修复 Windows 上的连接测试错误。

## 本次更新

- SFTP 和 FTP 支持删除非空文件夹。确认后删除其中的文件及子文件夹；删除失败时保留错误提示。
- 本地和远程文件列表中，名称被省略时，悬停可查看完整文件名或文件夹名。
- SSH 标签内的 SFTP 面板支持让同一标签的终端切到当前浏览目录，也可以右键远程文件夹切到该目录。
- 修复 Windows 路径中盘符大小写或百分号导致「测试连接」被误拦截的问题，继续验证 IPC 来自应用主窗口的主框架。

## 验证

- 本地通过 245 项测试、类型检查、代码检查和生产构建。
- 使用模拟远程目录验证了删除确认、取消、递归删除和错误提示。Windows 打包后的离线启动检查包含临时 SQLite 数据库的「测试连接」。

## 选择下载文件

- Windows 10/11 x64：`win-x64-setup.exe` 为安装版，`win-x64-portable.exe` 为免安装版。
- macOS Intel：`mac-x64.dmg`；Apple Silicon：`mac-arm64.dmg`。
- Linux x64：`linux-x86_64.AppImage`。
- 安装包自带运行时，无需另装 Node.js、npm 或 pnpm。

## 预发布说明

- 发布流水线在各平台通过代码检查、单元测试、生产构建及打包后离线启动检查后，才会创建 GitHub 预发布版。
- 离线检查覆盖 Renderer、preload IPC、临时 SQLite、串口原生模块、本地 PTY 和应用图标；真实 SSH/SFTP/FTP、MySQL/PostgreSQL、在线监控与串口设备仍需目标环境验收。
- 当前 Windows 和 macOS 包尚未使用付费发布证书或 Apple Developer ID 公证，系统可能提示发布者未知或阻止首次打开。
- 请使用 `SHA256SUMS.txt` 核对文件完整性；校验值不等同于代码签名。
- 暂无自动更新，升级需手动下载安装；卸载默认保留用户配置。
