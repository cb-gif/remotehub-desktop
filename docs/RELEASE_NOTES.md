# RemoteHub Desktop 0.1.0-beta.12

本次预发布修复 FTP 上传文件夹时，远端子目录尚未创建就报 550 错误的问题。

## 本次更新

- 上传文件夹时会按层级创建缺失的远端目录，包含空文件夹。
- 目标已有同名文件时仍会在写入前提示确认覆盖。服务器拒绝列出或创建目录时，仍会显示错误原因。

## 验证

- 本地通过 248 项测试、类型检查、代码检查和生产构建。
- 用本机回环 FTP 服务验证了中文目标路径、嵌套目录、空文件夹及上传后的文件内容。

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
