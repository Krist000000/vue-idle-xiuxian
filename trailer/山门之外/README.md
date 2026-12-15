# 《修仙问道》3.0 · 山门之外

原案 75 秒。剪辑版 82 秒，给第二支队伍的两次五式和立绘留出完整时间。片头、结伴和回望用游戏山水与五人原始 v10 帧序列合成；地图、掉落、装珠、装备来自实机界面截图。战场使用游戏结算和演出，采用测试角色，隐藏战斗区外控件，以文字解说系统与战斗。音轨仅含原创配乐及命中音效，不含人声。

| 时间 | 段落 |
| --- | --- |
| 00:00–00:18 | 山门、八境地图、五位同门和三人小队；解说地图与队伍选择 |
| 00:18–00:26 | 青萝林初战；解说自动战斗、护队与近战输出 |
| 00:26–00:38 | 最近收获、选孔连入回响、金仙四件套；解说珠孔和套装追击 |
| 00:38–00:42 | 龙渊、冰雪宫、仙墟、混沌界 |
| 00:42–00:58.5 | 沈照雪与祝红绫接连施放五式，回响、飞剑、应击和引燃穿插；文字解说宝珠协同 |
| 00:58.5–01:11.5 | 混沌主宰战，回锋接续穿霜追击，盾卫和药师接手；解说普攻回灵与独立怒气 |
| 01:11.5–01:16.5 | 下一回合释放「霜天一线」；解说四档大招策略 |
| 01:16.5–01:22 | 回到山门，扫码进入独立试玩 |

## 数据口径

伤害按 `rounds.json` 中对应事件的 `hpLost` 累加，按实机飘字出现帧更新。双人段含引燃；主队五式段仅统计沈照雪的五式和追击；怒技排除先跳出的灼烧。`peakLayers` 是同时播放的图集实例数，不是技能数。`framesWithFourDistinctEffects` 对每帧的图集名去重后计数。战斗画面以 540×960 采集，剪辑合成后导出 1080×1920、60 fps；角色按原图集帧率等比播放。

## 重建

Windows，安装项目依赖、Playwright Core、Edge、Python Pillow、numpy、av、imageio-ffmpeg、qrcode。需要楷体、微软雅黑和 Bahnschrift。`PLAYWRIGHT_CORE` 可指向现有模块。先在单独终端启动 `node node_modules/vite/bin/vite.js --mode playtest --host 127.0.0.1 --port 2063 --strictPort`。

```sh
node scripts/capture-breakthrough.cjs gear
node scripts/journey-ui.cjs
node scripts/capture-breakthrough.cjs journey first0 first1 final0 final1 fusion0
python scripts/journey.py
```

复用现有 `.tools/journey` 和 `.tools/breakthrough/gear.jpg` 时，仅执行缺少的步骤。若改了结算或演出时间，先按新战报调整剪点和伤害区间。`python scripts/journey.py --verify` 只解码校验。工程不提交中间帧或临时音轨。

成片文件：`修仙问道-山门之外-竖屏60fps.mp4`。纯配乐文件：`山门之外-配乐.wav`。无旁白字幕轨；系统和战斗讲解已直接写入画面。
