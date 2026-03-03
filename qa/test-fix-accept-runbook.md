# Test-Fix-Accept 执行手册

## Step 1: Test

1. 自动化：
```bash
BASE_URL=http://<LAN_IP>:4173 npm run qa:test:android
```
2. 手工：按 `qa/checklists/android-test-checklist.md` 执行。
3. 记录：在测试报告与缺陷清单中同步更新结果。

## Step 2: Fix

1. 按严重级别处理：P0/P1 优先。
2. 每修复一个缺陷，至少执行一次相关链路回归。

## Step 3: Re-test

1. 重跑失败自动化用例。
2. 重跑对应手工用例。
3. 关键链路冒烟（切月、CRUD、溢出提示、持久化）必须全绿。

## Step 4: Accept

1. 生成证据包：
```bash
npm run qa:bundle
```
2. 填写并归档：
- `test-report.md`
- `defect-log.md`
- `acceptance-signoff.md`
3. 检查放行门槛：覆盖率 >= 80%，且无 P0/P1。
