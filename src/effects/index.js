/**
 * 特效统一入口（懒加载门面）
 *
 * 约定（与 usePixiFx.js 同一套思路）：
 * 1. 所有库一律动态 import，首次调用才加载对应 chunk，未调用 = 0 网络开销。
 * 2. 本目录当前未被任何入口/组件引用 —— 构建产物体积零增长。
 *    开发时在业务代码里 `import { fx } from '../effects'`（按实际相对路径）即可启用。
 * 3. vite.config.js 已为各库配好独立 manualChunks（fx-*），并从首屏 modulePreload 排除。
 *
 * 用法示例见 ./README.md
 */
export const fx = {
  // 庆祝粒子（tsParticles）：突破成功 / 稀有掉落 / 抽卡出货
  confetti: (...a) => import('./celebration.js').then(m => m.confetti(...a)),
  fireworks: (...a) => import('./celebration.js').then(m => m.fireworks(...a)),
  // 元素级粒子（party.js）：按钮点击闪光 / 解锁提示
  sparkles: (...a) => import('./party.js').then(m => m.sparkles(...a)),
  partyConfetti: (...a) => import('./party.js').then(m => m.partyConfetti(...a)),
  // 打击感（GSAP）：屏幕震动 / 伤害数字 / 突破演出
  shake: (...a) => import('./juice.js').then(m => m.shake(...a)),
  popNumber: (...a) => import('./juice.js').then(m => m.popNumber(...a)),
  breakthrough: (...a) => import('./juice.js').then(m => m.breakthrough(...a)),
  // 轻量 UI 动效（Motion One，~4KB）
  fadeInUp: (...a) => import('./motion.js').then(m => m.fadeInUp(...a)),
  pulse: (...a) => import('./motion.js').then(m => m.pulse(...a)),
  // 持续粒子（Proton）：丹炉火焰 / 灵气上升
  aura: (...a) => import('./proton.js').then(m => m.aura(...a)),
  // 画面滤镜（pixi-filters，配合现有 usePixiFx 的 app/stage 使用）
  shockwave: (...a) => import('./pixiFilters.js').then(m => m.shockwave(...a)),
  hitSplit: (...a) => import('./pixiFilters.js').then(m => m.hitSplit(...a)),
  glow: (...a) => import('./pixiFilters.js').then(m => m.glow(...a)),
  // 3D 粒子舞台（three.quarks）：大招演出，支持加载可视化编辑器导出的 JSON
  quarksStage: (...a) => import('./quarks.js').then(m => m.createQuarksStage(...a)),
  // 场景转场（gl-transitions，467 个 shader）
  transition: (...a) => import('./transitions.js').then(m => m.runTransition(...a)),
  transitionNames: () => import('./transitions.js').then(m => m.listTransitions()),
  // 序列帧播放器（零依赖）：播放 SEAMPROOF / PIPOYA 等免费特效素材
  sprite: (...a) => import('./spriteFx.js').then(m => m.playSpriteSheet(...a)),
  spriteFromJson: (...a) => import('./spriteFx.js').then(m => m.playFromJson(...a)),
  // 代码像素特效（pixelfx，244 个可改色特效）
  pixelfx: (...a) => import('./pixelfx.js').then(m => m.playPixelFx(...a)),
}

export default fx