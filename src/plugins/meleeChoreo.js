/**
 * 近战打击感编排（纯数据 + 纯函数，不碰 DOM）
 *
 * 每个近战技能一套「拍点 + 特效 + 打击反馈」。拍点以命中瞬间为 0，单位毫秒：
 *   负值 = 命中前（突进、出手），0 = 命中，正值 = 余势（收刀、归鞘）
 * 与 swordMotion 的 SWORD_IMPACT=.47 对齐：BattleStage 在 beat 的 47% 处切到 impact 阶段。
 *
 * 特效名对应 public/fx/<name>.webp（由 scripts/gen-fx-sprites.mjs 生成，元数据见 fx-manifest.json）。
 * 锚点：attacker 攻击者中心 / strike 出手点到目标之间 / target 目标受击点 / ground 目标脚下
 */

/** 命中拍点（beat 归一化进度），与 swordMotion.SWORD_IMPACT 保持一致 */
export const MELEE_IMPACT = .47

const feel = (o = {}) => ({
  hitstop: 60,        // 顿帧毫秒：命中瞬间全场动画冻结
  shake: 5,           // 震屏幅度 px
  shakeMs: 260,
  shakeAxis: 'both',  // 'x' 沿斩击方向 / 'y' 砸地 / 'both'
  knock: 10,          // 目标击退 px
  flash: 1.45,        // 受击闪白亮度
  zoom: 1.03,         // 镜头推近倍率
  ...o,
})

export const MELEE_CHOREO = {
  'shen-zhaoxue': {
    '霜天一线': {
      dash: 'dashSurge', strike: 'skyRend', hit: 'frostShatter', after: 'sheathDraw',
      strikeLead: 145, strikeSize: 2.45, hitSize: 1.85, afterAt: 275,
      feel: feel({ hitstop: 115, shake: 10, shakeAxis: 'y', knock: 20, zoom: 1.07 }),
    },
    default: { strike: 'slash', hit: 'hit', feel: feel() },
    // 点寒：贴身直刺，攒剑痕 —— 快进快出，顿帧短
    '点寒': {
      dash: 'dashStep', dashSize: 1.4, strike: 'thrust', hit: 'swordMark',
      strikeLead: 110, strikeSize: 2.0, hitSize: 1.0,
      feel: feel({ hitstop: 55, shake: 4, shakeMs: 220, shakeAxis: 'x', knock: 8, zoom: 1.02 }),
    },
    // 回锋：拔剑横斩 + 归鞘 —— 全套最重的一击，顿帧最长，收刀有余势
    '回锋': {
      dash: 'dashSurge', dashSize: 1.8, strike: 'slashHeavy', hit: 'frostShatter', after: 'sheath',
      strikeLead: 120, strikeSize: 2.0, hitSize: 1.25, afterAt: 300, afterSize: 1.5,
      feel: feel({ hitstop: 115, shake: 9, shakeMs: 380, shakeAxis: 'x', knock: 22, flash: 1.7, zoom: 1.06 }),
    },
    // 照影：镜影叠痕 —— 轻突进错位 + 三重错位弧 + 镜面炸裂 + 烙印，命中叠 2 痕
    '照影': {
      dash: 'dashStep', dashSize: 1.15, strike: 'arcEcho', hit: 'mirrorBurst', after: 'markEcho',
      strikeLead: 95, strikeSize: 1.9, hitSize: 1.35, afterAt: 120, afterSize: 1.05,
      feel: feel({ hitstop: 85, shake: 7, shakeMs: 300, knock: 11, zoom: 1.045, flash: 1.5 }),
    },
    // 一线照夜：一线破防 —— 极细横贯光丝 + 破防断线，绕盾 55%
    '一线照夜': {
      strike: 'lineNight', hit: 'breakLine',
      strikeLead: 105, strikeSize: 2.2, hitSize: 1.3,
      feel: feel({ hitstop: 85, shake: 6, shakeMs: 300, shakeAxis: 'x', knock: 13, flash: 1.6, zoom: 1.04 }),
    },
    // 万痕归鞘：归鞘重斩 —— 双弧收势 + 万痕密刻，命中叠 3 痕
    '万痕归鞘': {
      dash: 'dashSurge', dashSize: 1.9, strike: 'sheathDraw', hit: 'myriadMark', after: 'sheath',
      strikeLead: 150, strikeSize: 2.5, hitSize: 1.5, afterAt: 300, afterSize: 1.4,
      feel: feel({ hitstop: 125, shake: 11, shakeMs: 430, shakeAxis: 'both', knock: 22, flash: 1.85, zoom: 1.07 }),
    },
    // 截锋：近身短斩叠痕 —— 快短双连斩 + 双重剑痕
    '截锋': {
      dash: 'dashStep', dashSize: 1.3, strike: 'slashQuick', hit: 'markDouble',
      strikeLead: 90, strikeSize: 1.8, hitSize: 1.0,
      feel: feel({ hitstop: 65, shake: 5, shakeMs: 240, shakeAxis: 'x', knock: 10, zoom: 1.03 }),
    },
    // 穿霜：贯穿破盾 —— 贯穿冰枪 + 六边盾廓碎裂
    '穿霜': {
      dash: 'dashWind', strike: 'pierceFrost', hit: 'shieldBreak',
      strikeLead: 110, strikeSize: 2.0, hitSize: 1.2,
      feel: feel({ hitstop: 95, shake: 8, shakeMs: 340, shakeAxis: 'x', knock: 18, flash: 1.7, zoom: 1.05 }),
    },
    // 折雪：回身反手斩 —— 反向弧 + 雪晶柔爆
    '折雪': {
      strike: 'slashBack', hit: 'snowBurst',
      strikeLead: 100, strikeSize: 2.0, hitSize: 1.3,
      feel: feel({ hitstop: 80, shake: 6, shakeMs: 300, knock: 14, zoom: 1.04 }),
    },
    // 横霜：横扫一片 —— 宽幅横扫 + 横向霜爆
    '横霜': {
      strike: 'sweepWide', hit: 'sweepBurst',
      strikeLead: 120, strikeSize: 2.4, hitSize: 1.2,
      feel: feel({ hitstop: 90, shake: 8, shakeMs: 320, shakeAxis: 'x', knock: 16, zoom: 1.05 }),
    },
    // 天隙斩：竖直巨刃 —— 砸地，震屏走纵向
    '天隙斩': {
      dash: 'dashWind', strike: 'skyRend', hit: 'crit',
      strikeLead: 160, strikeSize: 2.3, hitSize: 1.45,
      feel: feel({ hitstop: 140, shake: 12, shakeMs: 460, shakeAxis: 'y', knock: 26, flash: 1.9, zoom: 1.08 }),
    },
    // 无垠一剑：开天大招 —— 横浪+光柱出手，开天爆裂命中，全套最重
    '无垠一剑': {
      dash: 'dashSurge', dashSize: 2.1, strike: 'boundlessSword', hit: 'boundlessBurst', after: 'sheath',
      strikeLead: 180, strikeSize: 2.6, hitSize: 1.6, afterAt: 340, afterSize: 1.5,
      feel: feel({ hitstop: 150, shake: 14, shakeMs: 500, shakeAxis: 'both', knock: 28, flash: 2.0, zoom: 1.1 }),
    },
  },
  'pei-zhenyue': {
    '镇岳天门': {
      dash: 'dashStep', strike: 'mountainBreak', hit: 'quakeStomp', after: 'groundCrack',
      strikeLead: 155, strikeSize: 2.2, hitSize: 1.9, afterAt: 145, afterSize: 2.2,
      feel: feel({ hitstop: 125, shake: 11, shakeAxis: 'y', knock: 22, zoom: 1.07 }),
    },
    default: { strike: 'heavySlam', hit: 'hit', feel: feel({ shakeAxis: 'y', knock: 12 }) },
    // 叩关：举盾撞击 —— 金属火星
    '叩关': {
      strike: 'guardClang', hit: 'hit', strikeLead: 100, strikeSize: 1.9, hitSize: 1.2,
      feel: feel({ hitstop: 85, shake: 8, shakeMs: 320, knock: 18, flash: 1.6, zoom: 1.04 }),
    },
    // 回岩：砸地裂岩
    '回岩': {
      strike: 'heavySlam', hit: 'groundCrack', strikeLead: 130, strikeSize: 2.0, hitSize: 1.6,
      feel: feel({ hitstop: 110, shake: 11, shakeMs: 420, shakeAxis: 'y', knock: 14, flash: 1.6, zoom: 1.06 }),
    },
    // 镇崖：架盾 + 震地 —— 盾面金环震波 + 金属火星命中
    '镇崖': {
      strike: 'quakeStomp', hit: 'guardClang', strikeLead: 110, strikeSize: 2.0, hitSize: 1.45,
      feel: feel({ hitstop: 100, shake: 10, shakeMs: 400, shakeAxis: 'y', knock: 16, flash: 1.6, zoom: 1.05 }),
    },
    // 断岭：全力重砸 —— 斜向崩山光刃 + 暴击爆裂
    '断岭': {
      strike: 'mountainBreak', hit: 'crit', strikeLead: 150, strikeSize: 2.3, hitSize: 1.5,
      feel: feel({ hitstop: 135, shake: 13, shakeMs: 480, shakeAxis: 'y', knock: 24, flash: 1.8, zoom: 1.08 }),
    },
    '不动金关': {
      strike: 'mountainBreak', hit: 'quakeStomp', after: 'guardClang',
      strikeLead: 165, strikeSize: 2.35, hitSize: 1.85, afterAt: 195,
      feel: feel({ hitstop: 110, shake: 10, shakeAxis: 'y', knock: 19, flash: 1.7, zoom: 1.06 }),
    },
  },
}

/** 取某英雄某技能的编排；未登记的技能回落到该英雄的 default，再回落到通用近战 */
export function meleeChoreo(heroId, skillName) {
  const hero = MELEE_CHOREO[heroId]
  if (!hero) return { strike: 'slash', hit: 'hit', feel: feel() }
  return hero[skillName] || hero.default
}

/**
 * 生成一次近战出手的执行计划
 * @returns {null | { fx: Array<{name,anchor,at,size}>, feel: object }}
 *          低画质 / 减弱动态时返回 null（调用方直接跳过）
 */
export function meleePlan({ heroId, skillName, crit = false, heavy = false, quality = 'high', reduced = false } = {}) {
  if (reduced || quality === 'low') return null
  const p = meleeChoreo(heroId, skillName)
  const f = { ...p.feel }
  if (crit) {
    f.hitstop += 40
    f.shake = Math.round(f.shake * 1.4)
    f.knock = Math.round(f.knock * 1.5)
    f.zoom = Math.min(1.12, f.zoom * 1.2)
    f.flash = Math.min(2.2, f.flash + .3)
  }
  if (heavy) {
    f.hitstop += 25
    f.shake = Math.round(f.shake * 1.2)
  }
  const fx = []
  if (p.dash) fx.push({ name: p.dash, anchor: 'attacker', at: -(p.strikeLead ?? 100) - 90, size: p.dashSize ?? 1.6 })
  if (p.strike) fx.push({ name: p.strike, anchor: 'strike', at: -(p.strikeLead ?? 100), size: p.strikeSize ?? 2 })
  // 命中层始终用技能自己的贴图，暴击只额外叠一层爆环——否则所有技能暴击时长得一样
  fx.push({ name: p.hit, anchor: 'target', at: 0, size: p.hitSize ?? 1.2 })
  if (crit) fx.push({ name: 'crit', anchor: 'target', at: 40, size: Math.max(1.6, (p.hitSize ?? 1.2) * 1.2) })
  if (p.after) fx.push({ name: p.after, anchor: 'attacker', at: p.afterAt ?? 300, size: p.afterSize ?? 1.4 })
  return { fx, feel: f }
}

/** 计划总时长（毫秒）：用于调用方决定 beat 收尾要留多久 */
export function meleePlanDuration(plan) {
  if (!plan) return 0
  return plan.fx.reduce((max, item) => Math.max(max, item.at), 0) + 480
}
