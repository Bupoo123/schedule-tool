# Android 本地测试环境搭建手册

## 1. 安装与准备

1. 安装 Android Studio。
2. 打开 SDK Manager，安装：
- Android 13 (API 33) 或 Android 14 (API 34)
- Android SDK Platform-Tools
3. 打开 Device Manager，新建 AVD：
- 机型建议：Pixel 7
- 分辨率目标：1080x2400（或最接近配置）
- 系统镜像：API 33/34 x86_64/arm64

## 2. 启动应用并使用局域网地址

1. 本地启动你的前端项目（示例）：

```bash
npm run dev -- --host 0.0.0.0 --port 4173
```

2. 获取本机局域网 IP：

```bash
npm run qa:lan-ip
```

3. 在 Android Emulator 的 Chrome 访问：

```text
http://<LAN_IP>:4173
```

## 3. HTTPS（语音/权限场景建议）

如果语音或麦克风权限依赖安全上下文：

1. 安装 `mkcert`。
2. 生成本地证书。
3. 本地开发服务器启用 HTTPS。
4. 模拟器 Chrome 访问 `https://<LAN_IP>:<PORT>` 并信任证书。

## 4. 版本记录（写入测试报告）

- Android API Level
- AVD 机型
- 模拟器内 Chrome 版本
- 本地应用版本（commit/构建号）
