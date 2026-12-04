# 独立手机试玩站

`pnpm build:playtest` 构建到 `.deploy/playtest/`，`pnpm preview:playtest` 可在本机 2039 端口预览。试玩版免登录，进度保存在浏览器，使用「设置 → 其他操作」导入和导出存档。

## Cloudflare Pages 直接上传

在有 Pages 权限的账号中创建独立项目，例如 `vue-idle-xiuxian-playtest`。以 CLI 部署时，在仓库根目录运行：

```sh
pnpm build:playtest
pnpm exec wrangler whoami
pnpm exec wrangler pages project create vue-idle-xiuxian-playtest --production-branch main
pnpm exec wrangler pages deploy --cwd .deploy/playtest . --project-name vue-idle-xiuxian-playtest --branch main
```

仅首次创建项目；后续部署沿用同一项目的主域名。也可在 Cloudflare 控制台直接上传 `.deploy/playtest/`。只上传构建目录，不使用仓库根目录的 Pages Functions、D1 和正式域名配置。以 Cloudflare 返回的项目地址为准。

发布前确认链接是持链可访问，还是需要访问限制。试玩版标记 `noindex`，这只是不建议搜索引擎索引；需要限制访问时应在托管层开启访问控制。

发布后从不同网络使用新浏览器档，验收「本地试玩 → 探索 → 青萝林 → 开始挂机」，确认三只杂兵、视角切换、新版动作贴图和存档文件可用。旧试玩域名的存档不会自动出现在新域名上。
