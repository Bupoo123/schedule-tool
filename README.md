# 课程表工具（PWA + 测试修正验收闭环）

本仓库包含：
- 课程表 PWA（手机优先，月历 + CRUD + 本地持久化）
- QA 闭环（`Test -> Fix -> Re-test -> Accept`）
- Cloudflare Pages 部署（含后端 STT 接口）

## 本期验收边界

- 必测：`iPhone Safari(真机)`、`Android Chrome(本地模拟)`
- 不测：微信内置浏览器（iOS/Android）
- 放行门槛：
  - 核心流程通过
  - 关键模块单测覆盖率 >= 80%
  - 无 P0/P1 缺陷

## Android 双层测试

- 第 1 层：Chrome DevTools 设备模拟（快速回归）
- 第 2 层：Android Emulator + Chrome（高保真回归）

## 本地开发

1. 安装依赖

```bash
npm install
npx playwright install chromium
```

2. 启动应用

```bash
npm run dev
```

3. 运行自动化回归（Android Chrome）

```bash
npm run qa:test:android
```

4. 运行覆盖率检查（>=80%）

```bash
npm run test:coverage
```

5. 生成验收证据包（模板）

```bash
npm run qa:bundle
```

会生成 `qa/reports/<timestamp>/`，包含：
- 测试报告模板
- 缺陷清单模板
- 最终验收单模板

## 语音输入策略

- 当前默认开启语音入口（新增课程弹窗中可见“语音填入”）
- 点击一次开始录音，再次点击停止并自动转写回填
- 如需临时关闭前端语音入口：

```bash
VITE_ENABLE_VOICE_INPUT=false npm run dev
```

## QWEN STT 后端配置（Cloudflare）

后端接口：`/api/stt`（Cloudflare Pages Functions）。

所需环境变量（仅服务端）：
- `QWEN_API_KEY`：QWEN/DashScope API Key
- `QWEN_STT_MODEL`：模型名（可选，支持 `qwen-audio-*` 和 `qwen3-omni-*`）
- `QWEN_BASE_URL`：兼容 OpenAI 的基础地址（可选，默认 DashScope）

设置方式（生产环境）：

```bash
npx wrangler pages secret put QWEN_API_KEY --project-name schedule-tool-pwa-bupoo
npx wrangler pages secret put QWEN_STT_MODEL --project-name schedule-tool-pwa-bupoo
npx wrangler pages secret put QWEN_BASE_URL --project-name schedule-tool-pwa-bupoo
```

## Cloudflare 部署

1. 认证检查

```bash
npm run cf:whoami
```

2. 部署（静态资源 + functions）

```bash
npm run cf:deploy
```

## 阿里云部署（推荐你当前场景）

已提供单机部署版（Node API + 静态前端）：
- 部署说明：[deploy/aliyun-deploy.md](/Users/bupoo/Github/课程表工具/deploy/aliyun-deploy.md)
- PM2 配置：[deploy/ecosystem.config.cjs](/Users/bupoo/Github/课程表工具/deploy/ecosystem.config.cjs)
- Nginx 模板：[deploy/nginx.schedule-tool.conf](/Users/bupoo/Github/课程表工具/deploy/nginx.schedule-tool.conf)
- 环境变量示例：[.env.aliyun.example](/Users/bupoo/Github/课程表工具/.env.aliyun.example)

## HTTPS 与权限

若语音功能依赖安全上下文，请启用本地 HTTPS（例如 `mkcert`）。
详见 `qa/checklists/android-test-checklist.md`。

## 选择器约定（自动化前提）

为保证自动化可执行，前端请提供以下 `data-testid`：
- `calendar-month-title`
- `calendar-next-month`
- `calendar-prev-month`
- `day-cell-YYYY-MM-DD`
- `day-overflow-count`
- `event-item`
- `add-event-button`
- `event-form-title`
- `event-form-date`
- `event-form-start`
- `event-form-end`
- `event-form-save`
- `event-form-delete`

如需调整命名，修改 `tests/e2e/calendar.spec.ts` 即可。
