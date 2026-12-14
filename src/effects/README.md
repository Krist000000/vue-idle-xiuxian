# src/effects 特效接入层

六类开源特效库已全部安装并封装完毕，**当前未被任何入口引用，构建产物体积零增长**。
开发时在业务代码里引入即可启用，所有库都是动态 import，首次调用才加载对应 chunk。

```js
import { fx } from '../effects'   // 按实际相对路径引入（项目未配 @ 别名）
```

## 已接入的库与用法

### 1. 庆祝粒子 — tsParticles（MIT，chunk: fx-particles）

```js
// 突破成功 / 稀有掉落：五彩纸屑
await fx.confetti()
await fx.confetti({ particleCount: 150, spread: 100, origin: { x: 0.5, y: 0.4 } })
// 全屏烟花（返回句柄可停止）
const show = await fx.fireworks()
```

### 2. 元素级粒子 — party.js（MIT，chunk: fx-party，<12KB）

```js
// 粒子直接从 DOM 元素位置爆出，自动清理
await fx.sparkles(unlockButtonEl)
await fx.partyConfetti(dropCardEl)
```

### 3. 打击感 / 演出编排 — GSAP（3.13 起全套免费，chunk: fx-gsap）

```js
await fx.shake(battleAreaEl, { intensity: 8, duration: 0.5 })
await fx.popNumber(battleAreaEl, '-1288', { color: '#ff5252', crit: true })
await fx.breakthrough(realmPanelEl)          // 金光脉冲 + 弹性回缩
const gsap = await (await import('./effects/juice.js')).getGsap()  // 自定义 timeline
```

### 4. 轻量 UI 动效 — Motion One（MIT，chunk: fx-motion，~4KB）

```js
await fx.fadeInUp(panelEl)
await fx.pulse(gainEl)
```

### 5. 持续粒子 — Proton（MIT，chunk: fx-proton）

```js
// 自备一个盖在目标区域的 <canvas>（pointer-events:none）
const handle = await fx.aura(canvasEl, { color: '#7ec8ff' })
handle.setPosition(x, y)
handle.stop()   // 离开页面时务必调用
```

### 6. 画面滤镜 — pixi-filters（MIT，chunk: fx-pixi-filters）

与现有 `usePixiFx.js` 的 PIXI.Application / stage 配合使用：

```js
const { shockwave, hitSplit, glow } = await import('./effects/pixiFilters.js')
await shockwave(app, app.stage, { x: 200, y: 120 })   // 冲击波，自动移除
await hitSplit(monsterSprite)                          // 受击红蓝色散 180ms
const g = await glow(petSprite, { color: 0xffd700 })   // 金光描边，自行移除
```

### 7. 3D 粒子舞台 — three.quarks（MIT，chunk: fx-three，体积大，大招演出才用）

```js
const stage = await fx.quarksStage(containerEl)
await stage.loadEffect('/fx-json/tribulation-thunder.json')  // 官方编辑器导出的 JSON
stage.dispose()   // 演出结束销毁
```
编辑器：https://quarks.art/ （可视化调粒子 → 导出 JSON，兼容 Unity Shuriken）

### 8. 场景转场 — gl-transitions（467 个 shader，chunk: fx-transitions）

```js
const names = await fx.transitionNames()   // 'circleopen' / 'glitchdisplace' / 'dreamweaver'...
const { done } = await fx.transition(canvasEl, {
  from: imgA, to: imgB, name: 'circleopen', duration: 0.9,
})
await done
```
from/to 传已加载的 Image 或 canvas（可先把 DOM 截成 canvas）。预览：https://gl-transitions.com/

### 9. 序列帧播放器 — 零依赖（不产生额外 chunk）

素材自行下载放 `public/fx/`（**当前未内置任何素材**）：

```js
await fx.sprite(containerEl, {
  src: '/fx/seamproof-slash.png', cols: 8, rows: 8, frames: 60, fps: 60, scale: 1.5,
})
await fx.spriteFromJson(containerEl, '/fx/pipoya-pillar.png', '/fx/pipoya-pillar.json')
```

### 10. 代码像素特效 — pixelfx（MIT，按特效自动分包，单个 2-8KB）

```js
await fx.pixelfx(canvasEl, 'lightning/lightning-strike')
await fx.pixelfx(canvasEl, 'fire/spirit-flame', {
  palette: ['#0a2a4a', '#1f5f8a', '#3fa9f5', '#bfeaff', '#ffffff'],  // 橙火改蓝灵火
  once: true,   // 循环特效只播一轮
})
// 全部 244 个特效：自行 import 后传模块
const mod = await import('pixelfx/fx/weather/rain-storm')
await fx.pixelfx(canvasEl, mod)
```
已收录约 60 个常用名见 `pixelfx.js` 的 loaders；完整目录在 `node_modules/pixelfx/src/fx/`。

### 11. 战斗演出映射层 — skillFx.js（当前战斗特效的核心入口）

```js
// 技能：13 属性系 → pixelfx 特效，属性主色自动生成调色板
const { playSkillPixelFx } = await import('./effects/skillFx.js')
await playSkillPixelFx(canvasEl, 'lightning', '#FFEB3B', { fitHeight: 220, x: '85%', y: '50%' })
// 普攻/暴击：在战场目标中心生成打击火花 / 金色重击，播完自动移除
const { playHitPixelFx } = await import('./effects/skillFx.js')
playHitPixelFx(fieldEl, targetEl, /* crit */ false)
```

**当前战斗演出分工（2026-12 全面替换后）**：
- 技能（SkillCinematic）：核心视觉 = pixelfx 按属性系播放（高/中画质）；命中层 = GSAP 震动 + party.js 灵光；CSS 图形仅作失败兜底。
- 突破（BreakthroughEffect）：核心视觉 = pixelfx 圣光柱 + 符文法阵（境界色）；庆祝 = tsParticles 纸屑三波 + GSAP 冲入 + party.js 灵光。
- 普攻（BattleStage）：核心视觉 = pixelfx hit-spark / crit-hit（暴击金色 + GSAP 微震），节流 1.1s / 2s。
- 演武场（/fx-lab）：以上全部可单测，另有开源库画廊（pixelfx 全量、纸屑/烟花、Proton 灵气、gl-transitions 转场）。
- 旧 WebGL 序列帧路径（usePixiFx/generateFxFrames）已退出战斗演出，文件保留备用；pixi-fx、fx-pixi-filters chunk 不再进构建。

### 12. 单位特效映射层 — unitFx.js（人物/怪物"单位级"演出）

```js
const { playUnitFx, pickDeathFx, deathColor } = await import('./effects/unitFx.js')
// 在战场容器内、单位立绘盒(.unit-art)中心播一次性特效，播完自动移除 canvas
playUnitFx(fieldEl, unitArtEl, pickDeathFx(tier), { color: deathColor(tier), fitHeight: 160, yFrac: 0.5 })
```

**单位级实装覆盖（2026-12，全部 pixelfx/tsParticles/party.js，直连子模块动态 import）**：
- 怪物死亡（TopDownStage）：杂兵 `spawn/soul-rise` 魂魄升天 → 精英 `explosions/small-explosion` → 首领 `explosions/big-explosion`，按阶级配色放大；我方倒下播魂魄离体。按 hp 跃变(>0→≤0)触发。
- 怪物入场（TopDownStage）：换一场战斗时杂兵 `impacts/ground-slam` 砸地落定、精英/首领 `nature/quake` 震裂地面，错峰（120ms + i×160ms）；不用召唤阵（召唤阵仅留给抽卡）。
- 首领灵气（TopDownStage，仅极致档）：首领立绘常驻 `shadow/soul-drain` 循环魂绕，敌方主色调色板，切换/卸载即清理。
- 持续状态（BattleStatusFx）：眩晕/冰冻/灼烧/中毒/流血 + 新增感电 `lightning/ball-lightning`、护盾 `holy/blessing`（均循环，高/极致档）。
- 首领击杀（BossKillCinematic）：斩杀瞬间 tsParticles 金色纸屑三波 + party.js 灵光，叠加在原 CSS 立绘演出上。
- 抽卡召唤（Gacha）：4/5 星人物、celestial/divine 灵宠揭示时 `spawn/summon-rise` 召唤阵 + 品质色纸屑。
- 演武场（/fx-lab）新增"单位演出"区：死亡三档/入场/召唤/掉落光柱/拾取爆闪/首领灵气循环可单测。
- 分工：impactFx.js 管打击瞬间（命中/暴击/治疗/护盾/闪避），unitFx.js 管单位生死入场召唤，BattleStatusFx 管持续状态，三者互补不重叠。

## 免费素材来源（商用前逐个核对许可）

| 来源 | 说明 |
| --- | --- |
| itch.io/game-assets/free/tag-vfx | 776 个免费特效包 |
| PVFX Foundry（nerijs） | 353 个像素 VFX，CC0 |
| SEAMPROOF Free Sampler | 8 个 60fps 高清非像素特效，免费商用 |
| PIPOYA FREE VFX / ansimuz Magic Pack | 法术序列帧 PNG |
| opengameart.org | 按 CC0 筛选 |

## 体积保障机制

1. 所有库在 `vite.config.js` 有独立 `manualChunks`（fx-*），并从首屏 `modulePreload` 排除。
2. **调用处直连子模块，不走 index.js 门面**：门面动态引用了全部封装，一旦被 import，所有库（含未用到的 fx-three ~830KB、fx-transitions ~2MB）都会进构建产物。业务代码按需 `import('../effects/party.js')` 这样直连，未用到的库完全不打包。门面仅供开发调试时手动取用。
3. 已接入战斗的特效（突破/技能/普攻）：fx-party、fx-gsap、fx-particles + pixelfx 按特效小包（每个 2-8KB），全部首次触发才下载；fx-transitions/fx-proton 仅演武场画廊使用。
4. 注意：`fx-three`（three.js）体积大，只在大招演出场景使用。