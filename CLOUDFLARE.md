# Cloudflare Pages 部署说明

线上地址：https://vue-idle-xiuxian-dl9.pages.dev/

同一套代码双线上：

- GitHub Pages：https://krist000000.github.io/vue-idle-xiuxian/ （纯静态，无账号/云存档）
- Cloudflare Pages：https://vue-idle-xiuxian-dl9.pages.dev/ （静态 + Pages Functions + D1，账号、云存档、GM 礼包可用）

## 组成

| 组件 | 说明 |
| --- | --- |
| 静态产物 | `pnpm build` 输出到 `docs/`，由 Pages 托管 |
| Pages Functions | `functions/` 目录，自动挂到 `/api/*` |
| D1 | 库名 `xiuxian`，binding `DB`，`wrangler.toml` 内 `database_id` |
| Secret | `JWT_SECRET` 只以 Secret 形式存在，不在 `wrangler.toml` 写 `[vars]` 同名变量（会报 Binding name already in use） |
| 数据表 | `migrations.sql`，全部 `CREATE TABLE IF NOT EXISTS`，可重复执行 |

## 手工部署

```bash
npx wrangler login
npx wrangler d1 execute xiuxian --remote --file=./migrations.sql --yes   # 首次
npx wrangler pages secret put JWT_SECRET --project-name=vue-idle-xiuxian # 首次
pnpm build
npx wrangler pages deploy docs --project-name=vue-idle-xiuxian --branch main
```

本地调试用 `.dev.vars`（已在 `.gitignore`），不要提交真实密钥。

## 让 push 自动部署

`deploy/cloudflare-pages.yml` 是现成的 GitHub Actions 工作流模板，复制到 `.github/workflows/cloudflare-pages.yml` 即可启用（当前推送用的 PAT 没有 `workflow` 权限，所以模板暂放在 `deploy/`，网页端提交或换带 `workflow` 权限的 Token 即可）。

启用前在仓库 Settings → Secrets and variables → Actions 添加：

- `CLOUDFLARE_API_TOKEN`：Cloudflare 后台 My Profile → API Tokens → 使用模板 “Edit Cloudflare Workers”
- `CLOUDFLARE_ACCOUNT_ID`：`c7da8447e24ff3b50ca347382766e8b0`

未配置这两个 Secret 时，工作流会给出警告并跳过，不会报红。

另一种更省事的方式：Cloudflare 后台 Workers & Pages → vue-idle-xiuxian → Settings → Build → 连接 Git 仓库，之后 push 即自动构建部署，无需 API Token。

## 体积注意

`public/heroes/s1/*/rig/` 是创作中间产物（骨骼素材，约 90MB），无代码引用，已在 `.gitignore` 排除，不进仓库也不进产物。
