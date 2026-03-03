# 阿里云单机部署步骤

## 1. 服务器准备

- Ubuntu/CentOS 任一，已安装 `node >= 20`、`npm`、`nginx`
- 安装 PM2：

```bash
npm i -g pm2
```

## 2. 上传项目

```bash
mkdir -p /var/www/schedule-tool
cd /var/www/schedule-tool
# 拉取或上传本项目代码
```

## 3. 安装与构建

```bash
npm install
npm run build:aliyun
```

## 4. 配置环境变量

```bash
cp .env.aliyun.example .env
```

编辑 `.env`，至少填写：
- `QWEN_API_KEY`
- `BASE_PATH=/schedule-tool`

## 5. 启动 Node 服务（PM2）

```bash
set -a
source .env
set +a
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup
```

## 6. 配置 Nginx

```bash
cp deploy/nginx.schedule-tool.conf /etc/nginx/conf.d/schedule-tool.conf
nginx -t && systemctl reload nginx
```

## 7. 验证

```bash
curl -I http://127.0.0.1:8787/schedule-tool/
curl -s -X POST http://127.0.0.1:8787/schedule-tool/api/stt
```

若 `api/stt` 返回 `Missing "audioBase64"` 或 `Empty audio payload`，说明接口已工作。
