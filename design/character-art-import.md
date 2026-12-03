# 五主角前三境素材

- 原交付包（45 张 RGBA PNG，含两种演武场分辨率）：`archive/hero-art-source/xiuxian-five-heroes.zip`。
- 游戏资源：`public/heroes/s1/<角色 ID>/<序号>-<用途>.webp`。序号 1／2／3 对应元婴／出窍／化神；`portrait` 为宗门大图和演出，`card` 为宗门预览和对决，`arena` 为按足底对齐的演武场抠图。
- 转换命令：`python scripts/import-hero-art.py archive/hero-art-source/xiuxian-five-heroes.zip`（需要 Pillow）。
- 旧人物素材：`archive/legacy-character-art/`，其中 `sha256.json` 按原 `public/` 相对路径登记 547 个旧文件；发布目录中不再包含这些旧图。怪物和灵宠资源没有迁移。
- 返虚及以后暂用已交付的最高境立绘，玩家可手动选择已解锁的任一套。转生不会锁回已解锁的皮肤。
