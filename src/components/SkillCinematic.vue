<template>
  <!-- 技能释放特写演出：嵌入 BattleStage 内，按技能类型分方位（攻击/debuff靠敌方，治疗/buff靠我方） -->
  <!-- pixelfx 开源代码特效 canvas：独立于 .skill-cinematic 的 v-if，定位/尺寸由播放运行时设置 -->
  <canvas ref="pixelCanvasRef" class="pixel-fx-canvas"></canvas>
  <div v-if="show" class="skill-cinematic" :class="[sideClass, { 'in-battle': liveSpotlight, 'is-remote-ultimate': remoteUltimate }]" :style="{ '--skill-color': skillColor }" aria-hidden="true">
      <div v-if="remoteUltimate" class="live-focus-frame">
        <div class="focus-target focus-target-left">
          <div class="focus-target-label">{{ casterName }}</div>
          <div v-if="casterAvatar" class="focus-target-art" :style="{ backgroundImage: `url(${casterAvatar})` }"></div>
        </div>
        <div class="focus-divider"><span>VS</span><i></i></div>
        <div class="focus-target focus-target-right">
          <div v-if="targetPortrait" class="focus-target-art" :style="{ backgroundImage: `url(${targetPortrait})` }"></div>
          <div class="focus-target-label">{{ targetName || '敌方首领' }}</div>
        </div>
      </div>
      <template>
      <!-- 极致档专属：暗场压暗 + 体积光 + 速度线 -->
      <div v-if="isUltra" :key="`dim-${animKey}`" class="cinematic-dim"></div>
      <div v-if="isUltra" :key="`rays-${animKey}`" class="cinematic-rays" :style="{ '--ray-color': skillColor }"></div>
      <div v-if="isUltra" :key="`lines-${animKey}`" class="cinematic-speedlines"></div>
      <!-- 全屏属性色光闪 -->
      <div :key="`flash-${animKey}`" class="skill-flash" :style="{ background: flashBg }"></div>
      <!-- 中心光晕 -->
      <div :key="`glow-${animKey}`" class="skill-glow" :style="{ background: glowBg }"></div>

      <!-- 专属图形特效：按技能属性系渲染不同图形，纯 transform/opacity 走 GPU 合成层 -->
      <!-- 暗系：旋转黑洞漩涡（PixiJS 序列帧优先，回退 CSS） -->
      <div v-if="skillFx === 'vortex' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-vortex">
        <div class="vortex-ring r1" :style="{ borderColor: skillColor, '--c': skillColor }"></div>
        <div class="vortex-ring r2" :style="{ borderColor: skillColor }"></div>
        <div class="vortex-ring r3" :style="{ borderColor: skillColor }"></div>
        <div class="vortex-core" :style="{ background: glowBg }"></div>
      </div>
      <!-- 火系：腾起火焰粒子 -->
      <!-- CSS 图形兜底（pixelfx 加载/播放失败时）：usePixelFxFlag=true 时不渲染此分支 -->
      <!-- CSS fallback：WebGL 不可用或 PixiJS 初始化失败时仍走原 CSS 火焰粒子 -->
      <div v-else-if="skillFx === 'flames' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-flames">
        <div v-for="i in 7" :key="i" class="flame-particle"
          :style="{ '--c': skillColor, left: `${15 + i * 10}%`, animationDelay: `${i * 0.08}s` }"></div>
      </div>
      <!-- 雷系：Z字闪电链 -->
      <div v-else-if="skillFx === 'lightning' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-lightning">
        <svg class="lightning-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline :stroke="skillColor" points="50,0 40,30 60,35 45,65 55,70 50,100" />
          <polyline class="bolt2" :stroke="skillColor" points="30,5 20,35 40,40 25,70 35,75 30,100" />
          <polyline class="bolt3" :stroke="skillColor" points="70,5 60,35 80,40 65,70 75,75 70,100" />
        </svg>
      </div>
      <!-- 冰系：六角冰晶 -->
      <div v-else-if="skillFx === 'crystal' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-crystal">
        <div class="crystal-shape" :style="{ borderColor: skillColor }">
          <div class="crystal-arm a1" :style="{ background: skillColor }"></div>
          <div class="crystal-arm a2" :style="{ background: skillColor }"></div>
          <div class="crystal-arm a3" :style="{ background: skillColor }"></div>
        </div>
        <div class="crystal-shape small" :style="{ borderColor: skillColor }"></div>
      </div>
      <!-- 毒系：冒泡毒气云 -->
      <div v-else-if="skillFx === 'cloud' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-cloud">
        <div v-for="i in 6" :key="i" class="cloud-bubble"
          :style="{ '--c': skillColor, left: `${10 + i * 14}%`, animationDelay: `${i * 0.12}s` }"></div>
      </div>
      <!-- 木系：向上生长的藤蔓 -->
      <div v-else-if="skillFx === 'vines' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-vines">
        <div v-for="i in 5" :key="i" class="vine" :style="{ '--c': skillColor, left: `${15 + i * 16}%`, animationDelay: `${i * 0.1}s` }">
          <div class="vine-leaf" :style="{ background: skillColor }"></div>
        </div>
      </div>
      <!-- 剑系：交叉剑光斜劈 -->
      <div v-else-if="skillFx === 'slash' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-slash">
        <div class="slash-line s1" :style="`--c:${skillColor}`"></div>
        <div class="slash-line s2" :style="`--c:${skillColor}`"></div>
        <div class="slash-line s3" :style="`--c:${skillColor}`"></div>
      </div>
      <!-- 土系：升起岩石尖刺 -->
      <div v-else-if="skillFx === 'spikes' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-spikes">
        <div v-for="i in 7" :key="i" class="spike"
          :style="{ '--c': skillColor, left: `${8 + i * 12}%`, animationDelay: `${i * 0.07}s` }"></div>
      </div>
      <!-- 风系：旋转龙卷风圈 -->
      <div v-else-if="skillFx === 'tornado' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-tornado">
        <div class="tornado-ring r1" :style="{ borderColor: skillColor }"></div>
        <div class="tornado-ring r2" :style="{ borderColor: skillColor }"></div>
        <div class="tornado-ring r3" :style="{ borderColor: skillColor }"></div>
        <div class="tornado-ring r4" :style="{ borderColor: skillColor }"></div>
      </div>
      <!-- 水系：横向波纹 -->
      <div v-else-if="skillFx === 'waves' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-waves">
        <div class="wave-line w1" :style="{ borderColor: skillColor }"></div>
        <div class="wave-line w2" :style="{ borderColor: skillColor }"></div>
        <div class="wave-line w3" :style="{ borderColor: skillColor }"></div>
      </div>
      <!-- 光系：八芒星放射 -->
      <div v-else-if="skillFx === 'star' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-star" :style="{ '--c': skillColor }">
        <div class="star-rays">
          <div v-for="i in 8" :key="i" class="star-ray"
            :style="{ '--rot': `${(i - 1) * 45}deg`, background: `linear-gradient(to top, transparent, ${skillColor})`, animationDelay: `${(i - 1) * 0.05}s` }"></div>
        </div>
        <div class="star-core" :style="{ background: glowBg }"></div>
      </div>
      <!-- 战系：向下冲击拳印 -->
      <div v-else-if="skillFx === 'impact' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-impact">
        <div class="impact-diamond d1" :style="{ borderColor: skillColor }"></div>
        <div class="impact-diamond d2" :style="{ borderColor: skillColor }"></div>
        <div class="impact-diamond d3" :style="{ borderColor: skillColor }"></div>
        <div class="impact-core" :style="{ background: skillColor }"></div>
      </div>
      <!-- 阵法系：符箓六芒星阵（双三角反向旋转 + 外圈符文 + 中心脉冲） -->
      <div v-else-if="skillFx === 'hexagram' && !usePixelFxFlag" :key="`fx-${animKey}`" class="fx-hexagram">
        <div class="hex-outer-ring" :style="{ borderColor: skillColor }"></div>
        <div class="hex-rune-ring" :style="{ borderColor: skillColor }"></div>
        <div class="hex-tri-up" :style="{ '--tri-color': skillColor }"></div>
        <div class="hex-tri-down" :style="{ '--tri-color': skillColor }"></div>
        <div class="hex-core" :style="{ background: skillColor, boxShadow: '0 0 30px ' + skillColor }"></div>
        <div class="hex-spark spark1" :style="{ background: skillColor }"></div>
        <div class="hex-spark spark2" :style="{ background: skillColor }"></div>
        <div class="hex-spark spark3" :style="{ background: skillColor }"></div>
        <div class="hex-spark spark4" :style="{ background: skillColor }"></div>
      </div>

      </template>
      <!-- 施法者立绘横幅：左侧切入的静美立绘 + 属性色技能名 -->
      <div
        :key="`banner-${animKey}`"
        class="skill-banner"
        :class="['type-' + skillType, { 'is-ultra': isUltra }]"
        :style="{ '--skill-color': skillColor }"
      >
        <div
          v-if="casterAvatar"
          class="banner-portrait"
          :style="{ backgroundImage: `url(${casterAvatar})` }"
          aria-hidden="true"
        ></div>
        <div class="banner-veil" aria-hidden="true"></div>
        <div class="banner-wash" aria-hidden="true"></div>
        <div class="banner-body">
          <div class="banner-kicker"><span class="kicker-rule"></span>{{ casterName }}</div>
          <div class="banner-name">{{ skillName }}</div>
          <div class="banner-type">{{ skillTypeLabel }}</div>
        </div>
      </div>
    </div>
</template>

<script setup>
import { ref, computed, watch, onUnmounted } from 'vue'
import { useIdleSystem } from '../composables/useIdleSystem'
import { usePlayerStore } from '../stores/player'
import { getCharacterAvatar } from '../plugins/characters'
import { atLeast, normalizeFxQuality } from '../effects/quality.js'

const { skillCastEvent } = useIdleSystem()
const props = defineProps({ event: Object, embedded: Boolean, lab: Boolean })
const playerStore = usePlayerStore()
const liveSpotlight = ref(false)
const remoteUltimateFlag = ref(false)
// 演出档位：ultra=暗场+体积光+慢镜头；high=全量；medium=去震屏灵光；low=仅横幅
const isUltra = computed(() => normalizeFxQuality(playerStore.fxQuality) === 'ultra')

// pixelfx 开源代码特效 canvas（2D 绘制，无 WebGL 依赖，高/中画质通用）
const pixelCanvasRef = ref(null)
// 当前演出是否走 pixelfx 路径。true=隐藏 CSS 图形分支；false=回退 CSS
const usePixelFxFlag = ref(false)
let currentPixelHandle = null
function stopPixelHandle() {
  if (currentPixelHandle) {
    try { currentPixelHandle.stop() } catch (_) {}
    currentPixelHandle = null
  }
}

const show = ref(false)
const skillName = ref('')
const casterName = ref('')
// 施法者全身立绘：从当前宗门成员中按名字匹配，展示"静美立绘"技能演出
const casterAvatar = ref('')
const targetName = ref('')
const targetPortrait = ref('')
const animKey = ref(0)
const skillColor = ref('#DAA520')
const skillFx = ref('star')
const pixelFxType = ref('star')
const flashBg = ref('rgba(255, 215, 0, 0.4)')
const glowBg = ref('radial-gradient(circle, rgba(255, 215, 0, 0.5) 0%, transparent 70%)')
// 当前技能类型（决定方位）与对应的 CSS class
const skillType = ref('skill_attack')
const fxSide = ref('right')  // 'left'=我方一侧，'right'=敌方一侧
const sideClass = computed(() => fxSide.value === 'left' ? 'fx-side-left' : 'fx-side-right')
// 技能类型中文标签：显示在立绘横幅底部，让玩家一眼看懂这次施放的定位
const SKILL_TYPE_LABEL = {
  skill_attack: '攻 击',
  heal: '治 疗',
  buff: '增 益',
  debuff: '减 益',
  control: '控 制',
  shield: '护 盾',
  shield_team: '团队护盾',
  defend: '防 御'
}
const skillTypeLabel = computed(() => SKILL_TYPE_LABEL[skillType.value] || '技 能')

/**
 * 按技能类型解析特效方位
 * 攻击/减益/控制类作用于敌方 → 靠右（敌方一侧）
 * 治疗/增益/防御/护盾类作用于我方 → 靠左（我方一侧）
 */
function resolveSide(type) {
  if (['skill_attack', 'debuff', 'control'].includes(type)) return 'right'
  return 'left'
}

/**
 * 技能命中强化层（开源库：GSAP 震动 + party.js 灵光）
 * 仅在 pixelfx 核心视觉播放成功后触发；失败静默，不影响原演出
 */
async function playSkillImpact() {
  try {
    const host = pixelCanvasRef.value?.parentElement
    if (!host) return
    const [{ shake }, { sparkles }] = await Promise.all([
      import('../effects/juice.js'),
      import('../effects/party.js'),
    ])
    const pct = fxSide.value === 'left' ? 0.23 : fxSide.value === 'right' ? 0.85 : 0.5
    const heavy = isUltra.value
    shake(host, heavy ? { intensity: 8, duration: 0.45 } : { intensity: 5, duration: 0.35 }).catch(() => {})
    // 锚点灵光：临时 1px 定位元素供 party.js 取坐标，播完即移除
    const anchor = document.createElement('div')
    anchor.style.cssText = `position:absolute;left:${pct * 100}%;top:50%;width:1px;height:1px;pointer-events:none;`
    host.appendChild(anchor)
    sparkles(anchor, { count: heavy ? 22 : 12 }).catch(() => {})
    setTimeout(() => anchor.remove(), 1600)
  } catch (e) { /* 强化层失败不影响主演出 */ }
}

// 技能名拆字数组保留给旧版演出扩展使用
const skillNameChars = computed(() => Array.from(skillName.value || ''))

// ===== 技能属性色映射：按技能名关键词推断属性色 + 专属图形特效 =====
// 修仙主题属性配色，覆盖 13 大属性系，每个系有专属图形特效（fx）
// 排序即优先级：多属性关键词技能按靠前的系匹配（如"光暗交织"归暗系）
const SKILL_COLOR_MAP = [
  // 暗系：暗紫/黑紫，阴冷深邃；fx=vortex 黑洞漩涡
  { keys: ['暗', '影', '夜', '幽', '冥', '煞', '魔', '鬼', '魂', '噬', '阴'], color: '#7E1FA2', flash: 'rgba(126, 31, 162, 0.4)', glow: 'radial-gradient(circle, rgba(126, 31, 162, 0.5) 0%, rgba(48, 12, 64, 0.3) 40%, transparent 70%)', fx: 'vortex' },
  // 火系：烈焰红橙；fx=flames 腾起火焰
  { keys: ['火', '焰', '焚', '炽', '炎', '烛', '爆'], color: '#FF5252', flash: 'rgba(255, 82, 82, 0.4)', glow: 'radial-gradient(circle, rgba(255, 82, 82, 0.5) 0%, rgba(255, 140, 0, 0.2) 40%, transparent 70%)', fx: 'flames' },
  // 雷系：明黄电光；fx=lightning Z字闪电链
  { keys: ['雷', '电', '霆', '霹雳', '震'], color: '#FFEB3B', flash: 'rgba(255, 235, 59, 0.4)', glow: 'radial-gradient(circle, rgba(255, 235, 59, 0.5) 0%, rgba(255, 193, 7, 0.2) 40%, transparent 70%)', fx: 'lightning' },
  // 冰系：寒冰青蓝；fx=crystal 六角冰晶
  { keys: ['冰', '雪', '霜', '寒', '凛'], color: '#4FC3F7', flash: 'rgba(79, 195, 247, 0.4)', glow: 'radial-gradient(circle, rgba(79, 195, 247, 0.5) 0%, rgba(38, 198, 218, 0.2) 40%, transparent 70%)', fx: 'crystal' },
  // 毒系：幽毒紫绿；fx=cloud 冒泡毒气云
  { keys: ['毒', '蛊', '腐', '蚀'], color: '#AB47BC', flash: 'rgba(171, 71, 188, 0.4)', glow: 'radial-gradient(circle, rgba(171, 71, 188, 0.5) 0%, rgba(74, 20, 140, 0.2) 40%, transparent 70%)', fx: 'cloud' },
  // 木系（治疗/自然/生命）：青翠绿；fx=vines 向上生长的藤蔓
  { keys: ['木', '藤', '根', '愈', '养', '治', '疗', '复', '生', '命', '自然'], color: '#26A69A', flash: 'rgba(38, 166, 154, 0.4)', glow: 'radial-gradient(circle, rgba(38, 166, 154, 0.5) 0%, rgba(0, 105, 92, 0.2) 40%, transparent 70%)', fx: 'vines' },
  // 剑系：锋金灿金；fx=slash 交叉剑光斜劈
  { keys: ['剑', '刀', '锋', '斩', '劈', '刃', '刺', '舞'], color: '#FFD700', flash: 'rgba(255, 215, 0, 0.4)', glow: 'radial-gradient(circle, rgba(255, 215, 0, 0.5) 0%, rgba(255, 140, 0, 0.2) 40%, transparent 70%)', fx: 'slash' },
  // 土系：厚土褐黄；fx=spikes 升起的岩石尖刺
  { keys: ['土', '山', '岳', '岩', '石', '泰坦', '铁壁', '盾', '护', '防', '守', '不破', '磐石'], color: '#8D6E63', flash: 'rgba(141, 110, 99, 0.4)', glow: 'radial-gradient(circle, rgba(141, 110, 99, 0.5) 0%, rgba(78, 52, 46, 0.2) 40%, transparent 70%)', fx: 'spikes' },
  // 风系：疾风翠绿；fx=tornado 旋转龙卷风圈
  { keys: ['风', '云', '气', '御', '疾', '动', '灵'], color: '#66BB6A', flash: 'rgba(102, 187, 106, 0.4)', glow: 'radial-gradient(circle, rgba(102, 187, 106, 0.5) 0%, rgba(46, 125, 50, 0.2) 40%, transparent 70%)', fx: 'tornado' },
  // 水/波系：流水青；fx=waves 横向波纹
  { keys: ['水', '波', '潮', '涌', '渊', '海'], color: '#29B6F6', flash: 'rgba(41, 182, 246, 0.4)', glow: 'radial-gradient(circle, rgba(41, 182, 246, 0.5) 0%, rgba(13, 71, 161, 0.2) 40%, transparent 70%)', fx: 'waves' },
  // 光/佛/圣系：圣金光；fx=star 八芒星放射
  { keys: ['佛', '禅', '金光', '圣', '光', '阳', '神'], color: '#FFE082', flash: 'rgba(255, 224, 130, 0.4)', glow: 'radial-gradient(circle, rgba(255, 224, 130, 0.6) 0%, rgba(255, 152, 0, 0.2) 40%, transparent 70%)', fx: 'star' },
  // 战/力/狂系：战神赤红；fx=impact 向下冲击拳印
  { keys: ['战', '狂', '暴', '重击', '处决', '天罚', '主宰', '威慑', '吼'], color: '#E53935', flash: 'rgba(229, 57, 53, 0.4)', glow: 'radial-gradient(circle, rgba(229, 57, 53, 0.5) 0%, rgba(127, 0, 0, 0.2) 40%, transparent 70%)', fx: 'impact' },
  // 阵法系：玄机青灰；fx=hexagram 旋转六芒星阵
  { keys: ['阵', '迷', '迟', '陷阱', '静止', '幸运', '增幅'], color: '#78909C', flash: 'rgba(120, 144, 156, 0.4)', glow: 'radial-gradient(circle, rgba(120, 144, 156, 0.5) 0%, rgba(38, 50, 56, 0.2) 40%, transparent 70%)', fx: 'hexagram' }
]
const DEFAULT_COLOR = { color: '#DAA520', flash: 'rgba(218, 165, 32, 0.4)', glow: 'radial-gradient(circle, rgba(218, 165, 32, 0.5) 0%, transparent 70%)', fx: 'star' }

function resolveSkillColor(name) {
  if (!name) return DEFAULT_COLOR
  for (const entry of SKILL_COLOR_MAP) {
    if (entry.keys.some(k => name.includes(k))) return entry
  }
  return DEFAULT_COLOR
}

// 高阶技能采用独立动作轮廓。属性色仍由基础系决定，避免同色技能看起来完全一样。
const SKILL_FX_OVERRIDES = [
  { keys: ['无垠一剑', '万痕归鞘', '天隙斩'], fx: 'skyRend' },
  { keys: ['万灯照劫', '天炉封印', '百灯焚', '封炉'], fx: 'meteor' },
  { keys: ['太一巡天', '星河倒卷', '百宿朝元'], fx: 'starFall' },
  { keys: ['返照金丹', '万脉同春', '清微渡世'], fx: 'holyPillar' },
  { keys: ['不动金关', '断岭', '山河壁'], fx: 'heavySlam' },
  { keys: ['一线照夜', '照影'], fx: 'swordMark' },
  { keys: ['幽', '冥', '万魂', '黑洞'], fx: 'blackHole' },
  { keys: ['风暴', '龙卷'], fx: 'dashWind' },
  { keys: ['潮', '海', '渊'], fx: 'whirlpool' },
]

function resolvePixelFx(name, base) {
  const override = SKILL_FX_OVERRIDES.find(entry => entry.keys.some(key => name?.includes(key)))
  return override?.fx || base || 'star'
}

const remoteUltimate = computed(() => liveSpotlight.value && remoteUltimateFlag.value)

// ===== 同名去重：避免同一角色同名技能连续重复触发 =====
// 上游 useIdleSystem 已修复：每回合最多触发 1 条事件 + 跨回合清理定时器
// 此处再兜底：用 Map 记录所有 skillKey 的最后播放时间，挡住交替重复（A→B→A 序列）
// 以及全局节流：4 秒内不论 key 只播 1 次，彻底避免演出堆叠
const SAME_SKILL_COOLDOWN_MS = 5000
const GLOBAL_SKILL_THROTTLE_MS = 3000   // 全局节流：3 秒内只接受 1 次事件（横幅 2.8s）
let lastCastTs = 0
let lastSkillKey = ''
let lastGlobalCastTs = 0
const skillCooldownMap = new Map()      // skillKey → lastTs，挡交替重复
let hideTimerId = null

function scheduleAutoHide(duration = 3000) {
  if (hideTimerId) clearTimeout(hideTimerId)
  // 横幅演出 2.8s，留 200ms 缓冲
  hideTimerId = setTimeout(() => {
    show.value = false
    hideTimerId = null
  }, duration)
}

watch(() => props.event || skillCastEvent.value, async (evt) => {
  if (!evt) {
    show.value = false
    clearTimeout(hideTimerId)
    return
  }
  if (!evt.ts || !evt.isBoss || document.hidden) return
  liveSpotlight.value = evt === props.event
  // 全局节流：4 秒内只接受 1 次事件，彻底避免任何形式的演出堆叠（lab 演武场免节流）
  if (!props.lab && evt.ts - lastGlobalCastTs < GLOBAL_SKILL_THROTTLE_MS) return
  // 同技能冷却：5 秒内同名同角色不重复（避免每回合都弹同一个技能）
  const skillKey = `${evt.casterName}-${evt.skillName}`
  const prevTs = skillCooldownMap.get(skillKey) || 0
  if (!props.lab && evt.ts - prevTs < SAME_SKILL_COOLDOWN_MS) return

  lastGlobalCastTs = evt.ts
  lastCastTs = evt.ts
  lastSkillKey = skillKey
  skillCooldownMap.set(skillKey, evt.ts)
  // Map 容量保护：超过 64 条清理过期项（避免无限增长）
  if (skillCooldownMap.size > 64) {
    for (const [k, t] of skillCooldownMap) {
      if (evt.ts - t > SAME_SKILL_COOLDOWN_MS * 2) skillCooldownMap.delete(k)
    }
  }

  // 关键：新事件到来时先停止上一次未播完的 pixelfx 特效
  stopPixelHandle()

  skillName.value = evt.skillName || ''
  casterName.value = evt.casterName || ''
  targetName.value = evt.targetName || ''
  targetPortrait.value = evt.targetPortrait || ''
  remoteUltimateFlag.value = Boolean(evt.isRemoteUltimate)
  // 按名字匹配施法者，取全身立绘用于横幅（找不到则只显示文字，不影响演出）
  try {
    const member = (playerStore.sectMembers || []).find(m => m && (evt.casterId ? m.id === evt.casterId : m.name === casterName.value))
    casterAvatar.value = evt.portrait || (member ? (getCharacterAvatar(member, 'full') || '') : '')
  } catch (e) {
    casterAvatar.value = ''
  }
  const c = evt.style || resolveSkillColor(evt.skillName)
  skillColor.value = c.color
  skillFx.value = c.fx || 'star'
  pixelFxType.value = resolvePixelFx(evt.skillName, skillFx.value)
  flashBg.value = c.flash
  glowBg.value = c.glow
  // 按技能类型决定方位：攻击/debuff/control 靠敌方一侧，其余靠我方一侧
  skillType.value = evt.skillType || 'skill_attack'
  fxSide.value = resolveSide(skillType.value)
  animKey.value++
  show.value = true
  // 极致档延长演出并放慢特效（慢镜头）
  scheduleAutoHide(liveSpotlight.value ? (remoteUltimate.value ? 1650 : 1320) : isUltra.value ? 3400 : 3000)

  // pixelfx 开源代码特效（核心视觉）：13 系映射 + 属性色自动调色板
  // 2D canvas 绘制，无 WebGL 依赖，高/中画质通用；低画质与减弱动画只留横幅
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  usePixelFxFlag.value = false
  if (atLeast(playerStore.fxQuality, 'medium') && !reduced && pixelCanvasRef.value) {
    try {
      const { playSkillPixelFx } = await import('../effects/skillFx.js')
      const stageH = pixelCanvasRef.value.parentElement?.clientHeight || 380
      const pct = remoteUltimate.value ? '58%' : fxSide.value === 'left' ? '23%' : fxSide.value === 'right' ? '85%' : '50%'
      const handle = await playSkillPixelFx(pixelCanvasRef.value, pixelFxType.value, c.color, {
        fitHeight: Math.min(remoteUltimate.value ? 420 : 260, Math.round(stageH * (remoteUltimate.value ? 0.82 : 0.6))),
        x: pct, y: '50%', once: true,
        timeScale: remoteUltimate.value ? 0.78 : isUltra.value ? 0.62 : 1,
      })
      currentPixelHandle = handle
      usePixelFxFlag.value = true
      if (atLeast(playerStore.fxQuality, 'high')) playSkillImpact()
      handle.done.finally(() => {
        if (currentPixelHandle === handle) {
          usePixelFxFlag.value = false
          currentPixelHandle = null
        }
      })
    } catch (e) {
      // pixelfx 加载/播放失败：回退 CSS 图形特效
      usePixelFxFlag.value = false
    }
  }
})
// 浅 watch：事件对象是顶层整体赋值，无需 deep 递归比较，降低 watch 开销

// 兜底隐藏触发时：show 变为 false 后，同步停止 pixelfx 播放
watch(show, (v) => {
  if (!v && usePixelFxFlag.value) {
    usePixelFxFlag.value = false
    stopPixelHandle()
  }
})

onUnmounted(() => {
  if (hideTimerId) { clearTimeout(hideTimerId); hideTimerId = null }
  usePixelFxFlag.value = false
  stopPixelHandle()
})
</script>

<style scoped>
/* pixelfx 开源代码特效 canvas：absolute 覆盖战斗窗口，定位/尺寸由 playPixelFx 运行时设置
   z-index 40 低于 .skill-cinematic(41)，特效在文字/光晕之下 */
.pixel-fx-canvas {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  pointer-events: none;
  z-index: 40;
}

/* 技能演出容器：嵌入 BattleStage，absolute 覆盖战斗窗口
   --fx-x 控制特效横向锚点（左/右），由 .fx-side-left/right 切换 */
.skill-cinematic {
  position: absolute;
  inset: 0;
  z-index: 41;
  pointer-events: none;
  overflow: hidden;
  --fx-x: 50%;
  transform: translateZ(0);
}
/* 攻击/debuff/control 靠敌方一侧（右侧）
   BattleStage 布局：enemy-side max-width 30% 靠右，头像在 enemy-side 内居中，
   实际头像中心约在 85% 处，特效锚点对齐到此位置贴近怪物头像 */
.skill-cinematic.fx-side-right { --fx-x: 85%; }
/* 治疗/buff/防御/shield 靠我方一侧（左侧）
   BattleStage 布局：team-side max-width 46% 靠左，头像在 team-side 内居中，
   实际头像中心约在 23% 处，特效锚点对齐到此位置贴近队员头像 */
.skill-cinematic.fx-side-left { --fx-x: 23%; }

/* ============ 极致档专属层：暗场 + 体积光 + 速度线 ============ */
.cinematic-dim {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at var(--fx-x, 50%) 50%, transparent 0%, rgba(4, 6, 10, 0.55) 36%, rgba(3, 4, 8, 0.9) 100%);
  animation: cinematic-dim-in 3.4s ease-out both;
  will-change: opacity;
}
@keyframes cinematic-dim-in { 0% { opacity: 0; } 8%, 78% { opacity: 1; } 100% { opacity: 0; } }
.cinematic-rays {
  position: absolute;
  left: var(--fx-x, 50%);
  top: 50%;
  width: 130vmax;
  height: 130vmax;
  translate: -50% -50%;
  background: repeating-conic-gradient(from 0deg, transparent 0 5.6deg, color-mix(in srgb, var(--ray-color, #daa520) 30%, transparent) 5.6deg 6.8deg, transparent 6.8deg 13deg);
  -webkit-mask-image: radial-gradient(circle, #000 0%, transparent 60%);
  mask-image: radial-gradient(circle, #000 0%, transparent 60%);
  mix-blend-mode: screen;
  opacity: 0;
  animation: cinematic-rays 3.4s ease-out both;
  will-change: opacity, transform;
}
@keyframes cinematic-rays { 0% { opacity: 0; rotate: 0deg; } 12% { opacity: 0.85; } 80% { opacity: 0.55; } 100% { opacity: 0; rotate: 42deg; } }
.cinematic-speedlines {
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(90deg, transparent 0 3.2%, rgba(255, 255, 255, 0.07) 3.2% 3.5%, transparent 3.5% 7%);
  -webkit-mask-image: radial-gradient(circle at var(--fx-x, 50%) 50%, transparent 28%, #000 78%);
  mask-image: radial-gradient(circle at var(--fx-x, 50%) 50%, transparent 28%, #000 78%);
  opacity: 0;
  animation: cinematic-speed 3.4s ease-out both;
  will-change: opacity, transform;
}
@keyframes cinematic-speed { 0% { opacity: 0; scale: 1.22; } 15% { opacity: 1; scale: 1; } 100% { opacity: 0; scale: 1.08; } }

/* 全屏属性色光闪：0.4s 闪一下 */
.skill-flash {
  position: absolute;
  inset: 0;
  opacity: 0;
  animation: skill-flash-anim 0.5s ease-out forwards;
  will-change: opacity;
}
@keyframes skill-flash-anim {
  0% { opacity: 0; }
  20% { opacity: 0.85; }
  100% { opacity: 0; }
}

/* 中心光晕：聚气时的辐射光，锚点跟随方位 */
.skill-glow {
  position: absolute;
  left: var(--fx-x, 50%);
  top: 50%;
  width: 40vmin;
  height: 40vmin;
  margin-left: -20vmin;
  margin-top: -20vmin;
  border-radius: 50%;
  opacity: 0;
  animation: skill-glow-anim 1.8s ease-out forwards;
  will-change: opacity, transform;
}
@keyframes skill-glow-anim {
  0% { opacity: 0; transform: scale(0.5); }
  20% { opacity: 1; transform: scale(1); }
  60% { opacity: 0.7; transform: scale(1.1); }
  100% { opacity: 0; transform: scale(1.3); }
}

/* ============ 13 种属性系专属图形特效 ============ */
/* 所有 fx 容器统一锚点跟随方位（--fx-x），垂直居中 */
[class^="fx-"] {
  position: absolute;
  left: var(--fx-x, 50%);
  top: 50%;
  transform: translate(-50%, -50%);
  width: 0;
  height: 0;
}

/* 暗系：旋转黑洞漩涡（3 圈反向旋转 + 中心暗核） */
.fx-vortex { width: 60vmin; height: 60vmin; }
.vortex-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 3px dashed;
  opacity: 0;
  animation: vortex-spin 1.6s ease-out forwards;
  will-change: opacity, transform;
}
.vortex-ring.r1 { animation-delay: 0s; }
.vortex-ring.r2 { inset: 12%; animation-delay: 0.15s; }
.vortex-ring.r3 { inset: 24%; animation-delay: 0.3s; }
.vortex-core {
  position: absolute;
  inset: 38%;
  border-radius: 50%;
  opacity: 0;
  animation: vortex-core-in 1s ease-in 0.4s forwards;
  will-change: opacity, transform;
}
@keyframes vortex-spin {
  0% { opacity: 0; transform: rotate(0) scale(0.3); }
  30% { opacity: 1; }
  100% { opacity: 0; transform: rotate(540deg) scale(1.2); }
}
@keyframes vortex-core-in {
  0% { opacity: 0; transform: scale(0); }
  50% { opacity: 1; transform: scale(1.3); }
  100% { opacity: 0; transform: scale(0.8); }
}

/* 火系：腾起火焰粒子（向上抖动 + 缩小消散） */
.fx-flames { width: 80vw; height: 60vh; }
.flame-particle {
  position: absolute;
  bottom: 0;
  width: 18px;
  height: 60px;
  background: var(--c);
  border-radius: 50% 50% 20% 20% / 80% 80% 20% 20%;
  opacity: 0;
  animation: flame-rise 1.4s ease-out forwards;
  will-change: opacity, transform;
}
@keyframes flame-rise {
  0% { opacity: 0; transform: translateY(40px) scale(0.3); }
  20% { opacity: 1; transform: translateY(0) scale(1); }
  60% { opacity: 0.8; transform: translateY(-40vh) scale(0.8); }
  100% { opacity: 0; transform: translateY(-70vh) scale(0.2); }
}

/* 雷系：Z 字闪电链（3 道折线闪现） */
.fx-lightning { width: 80vw; height: 80vh; }
.lightning-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  animation: lightning-flash 1s ease-out forwards;
  will-change: opacity;
}
.lightning-svg polyline {
  fill: none;
  stroke-width: 3;
}
.lightning-svg .bolt2 { animation: bolt-flicker 0.8s ease-out 0.15s forwards; opacity: 0; }
.lightning-svg .bolt3 { animation: bolt-flicker 0.8s ease-out 0.3s forwards; opacity: 0; }
@keyframes lightning-flash {
  0%, 100% { opacity: 0; }
  10%, 25%, 45% { opacity: 1; }
  18%, 35%, 55% { opacity: 0.3; }
  70% { opacity: 0.6; }
}
@keyframes bolt-flicker {
  0%, 100% { opacity: 0; }
  10%, 30% { opacity: 1; }
  20% { opacity: 0.4; }
}

/* 冰系：六角冰晶（中心大晶体 + 小晶体，缓慢旋转） */
.fx-crystal { width: 40vmin; height: 40vmin; }
.crystal-shape {
  position: absolute;
  inset: 0;
  border: 3px solid;
  transform: rotate(45deg);
  opacity: 0;
  animation: crystal-in 1.6s ease-out forwards;
  will-change: opacity, transform;
}
.crystal-shape.small {
  inset: 25%;
  animation-delay: 0.3s;
}
.crystal-arm {
  position: absolute;
  width: 4px;
  height: 140%;
  top: -20%;
  left: 50%;
  margin-left: -2px;
}
.crystal-arm.a1 { transform: rotate(0deg); }
.crystal-arm.a2 { transform: rotate(60deg); }
.crystal-arm.a3 { transform: rotate(-60deg); }
@keyframes crystal-in {
  0% { opacity: 0; transform: rotate(45deg) scale(0); }
  30% { opacity: 1; }
  70% { opacity: 0.9; transform: rotate(225deg) scale(1.1); }
  100% { opacity: 0; transform: rotate(405deg) scale(0.8); }
}

/* 毒系：冒泡毒气云（6 个不规则扩散圆） */
.fx-cloud { width: 80vw; height: 50vh; }
.cloud-bubble {
  position: absolute;
  bottom: 0;
  width: 60px;
  height: 60px;
  background: var(--c);
  border-radius: 50% 40% 55% 45%;
  opacity: 0;
  animation: cloud-bubble 1.8s ease-out forwards;
  will-change: opacity, transform;
}
@keyframes cloud-bubble {
  0% { opacity: 0; transform: translateY(20px) scale(0.2); }
  25% { opacity: 0.9; transform: translateY(0) scale(1); }
  60% { opacity: 0.7; transform: translateY(-30vh) scale(1.4); }
  100% { opacity: 0; transform: translateY(-50vh) scale(1.8); }
}

/* 木系：向上生长的藤蔓（垂直延伸 + 末端叶子绽放） */
.fx-vines { width: 80vw; height: 70vh; }
.vine {
  position: absolute;
  bottom: 0;
  width: 3px;
  height: 55vh;
  background: var(--c);
  opacity: 0;
  transform-origin: bottom;
  transform: scaleY(0);
  animation: vine-grow 1.6s ease-out forwards;
  will-change: opacity, transform;
}
.vine-leaf {
  position: absolute;
  top: -8px;
  left: -8px;
  width: 18px;
  height: 18px;
  border-radius: 50% 0;
  opacity: 0;
  animation: leaf-bloom 0.5s ease-out 1s forwards;
}
@keyframes vine-grow {
  0% { opacity: 0; transform: scaleY(0); }
  20% { opacity: 1; }
  70% { opacity: 1; transform: scaleY(1); }
  100% { opacity: 0; transform: scaleY(1); }
}
@keyframes leaf-bloom {
  0% { opacity: 0; transform: scale(0) rotate(0); }
  100% { opacity: 0.9; transform: scale(1) rotate(45deg); }
}

/* 剑系：交叉剑光斜劈（3 道对角剑气） */
.fx-slash { width: 100vw; height: 100vh; }
.slash-line {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 80vmin;
  height: 4px;
  background: linear-gradient(to right, transparent, var(--c), transparent);
  opacity: 0;
  transform-origin: center;
}
.slash-line.s1 { animation: slash-anim 0.8s ease-out forwards; will-change: opacity, transform; }
.slash-line.s2 { animation: slash-anim 0.8s ease-out 0.2s forwards; will-change: opacity, transform; }
.slash-line.s3 { animation: slash-anim 0.8s ease-out 0.4s forwards; will-change: opacity, transform; }
@keyframes slash-anim {
  0% { opacity: 0; transform: translate(-50%, -50%) rotate(-45deg) scaleX(0); }
  30% { opacity: 1; transform: translate(-50%, -50%) rotate(-45deg) scaleX(1); }
  60% { opacity: 0.8; transform: translate(-50%, -50%) rotate(-45deg) scaleX(1.2); }
  100% { opacity: 0; transform: translate(-50%, -50%) rotate(-45deg) scaleX(1.5); }
}
.slash-line.s2 { animation-name: slash-anim-2; }
.slash-line.s3 { animation-name: slash-anim-3; }
@keyframes slash-anim-2 {
  0% { opacity: 0; transform: translate(-50%, -50%) rotate(45deg) scaleX(0); }
  30% { opacity: 1; transform: translate(-50%, -50%) rotate(45deg) scaleX(1); }
  100% { opacity: 0; transform: translate(-50%, -50%) rotate(45deg) scaleX(1.5); }
}
@keyframes slash-anim-3 {
  0% { opacity: 0; transform: translate(-50%, -50%) rotate(90deg) scaleX(0); }
  30% { opacity: 1; transform: translate(-50%, -50%) rotate(90deg) scaleX(1); }
  100% { opacity: 0; transform: translate(-50%, -50%) rotate(90deg) scaleX(1.5); }
}

/* 土系：升起岩石尖刺（7 个向上突起的三角） */
.fx-spikes { width: 80vw; height: 50vh; }
.spike {
  position: absolute;
  bottom: 0;
  width: 0;
  height: 35vh;
  border-left: 18px solid transparent;
  border-right: 18px solid transparent;
  border-bottom: 35vh solid var(--c);
  opacity: 0;
  transform-origin: bottom;
  transform: scaleY(0);
  animation: spike-rise 1.2s ease-out forwards;
  will-change: opacity, transform;
}
@keyframes spike-rise {
  0% { opacity: 0; transform: scaleY(0) translateY(20px); }
  30% { opacity: 1; }
  60% { opacity: 1; transform: scaleY(1) translateY(0); }
  100% { opacity: 0; transform: scaleY(1) translateY(-10px); }
}

/* 风系：旋转龙卷风圈（4 层椭圆环旋转） */
.fx-tornado { width: 40vmin; height: 60vh; }
.tornado-ring {
  position: absolute;
  left: 50%;
  border: 3px solid;
  border-radius: 50%;
  opacity: 0;
  transform: translateX(-50%) rotate(0deg);
  animation: tornado-spin 1.8s ease-out forwards;
  will-change: opacity, transform;
}
.tornado-ring.r1 { top: 60%; width: 30vmin; height: 8vmin; animation-delay: 0s; }
.tornado-ring.r2 { top: 45%; width: 22vmin; height: 6vmin; animation-delay: 0.15s; }
.tornado-ring.r3 { top: 30%; width: 14vmin; height: 4vmin; animation-delay: 0.3s; }
.tornado-ring.r4 { top: 15%; width: 6vmin; height: 2vmin; animation-delay: 0.45s; }
@keyframes tornado-spin {
  0% { opacity: 0; transform: translateX(-50%) rotate(0deg) scaleY(0.3); }
  30% { opacity: 1; }
  70% { opacity: 0.9; transform: translateX(-50%) rotate(720deg) scaleY(1); }
  100% { opacity: 0; transform: translateX(-50%) rotate(1080deg) scaleY(1.2); }
}

/* 水系：横向波纹（3 条水平扩散的弧线） */
.fx-waves { width: 100vw; height: 40vh; }
.wave-line {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 20vmin;
  border: 3px solid;
  border-radius: 50%;
  opacity: 0;
  transform: translate(-50%, -50%) scaleX(0);
  animation: wave-spread 1.6s ease-out forwards;
  will-change: opacity, transform;
}
.wave-line.w1 { animation-delay: 0s; }
.wave-line.w2 { animation-delay: 0.25s; height: 35vmin; }
.wave-line.w3 { animation-delay: 0.5s; height: 50vmin; }
@keyframes wave-spread {
  0% { opacity: 0; transform: translate(-50%, -50%) scaleX(0); }
  30% { opacity: 1; transform: translate(-50%, -50%) scaleX(1); }
  70% { opacity: 0.6; transform: translate(-50%, -50%) scaleX(1.5); }
  100% { opacity: 0; transform: translate(-50%, -50%) scaleX(2); }
}

/* 光系：八芒星放射（8 道光线 + 中心光球） */
.fx-star { width: 0; height: 0; }
.star-rays {
  position: absolute;
  left: 0;
  top: 0;
}
.star-ray {
  position: absolute;
  top: 0;
  left: 0;
  width: 3px;
  height: 50vmin;
  transform-origin: bottom center;
  transform: translate(-50%, -100%) rotate(var(--rot, 0deg)) scaleY(0);
  opacity: 0;
  animation: star-ray-anim 0.8s ease-out forwards;
  will-change: opacity, transform;
}
@keyframes star-ray-anim {
  0% { opacity: 0; transform: translate(-50%, -100%) rotate(var(--rot, 0deg)) scaleY(0); }
  40% { opacity: 1; transform: translate(-50%, -100%) rotate(var(--rot, 0deg)) scaleY(0.7); }
  100% { opacity: 0; transform: translate(-50%, -100%) rotate(var(--rot, 0deg)) scaleY(1); }
}
.star-core {
  position: absolute;
  left: -10vmin;
  top: -10vmin;
  width: 20vmin;
  height: 20vmin;
  border-radius: 50%;
  opacity: 0;
  animation: star-core-pulse 1.2s ease-out forwards;
  will-change: opacity, transform;
}
@keyframes star-core-pulse {
  0% { opacity: 0; transform: scale(0); }
  30% { opacity: 1; transform: scale(1.2); }
  60% { opacity: 0.8; transform: scale(1); }
  100% { opacity: 0; transform: scale(0.7); }
}

/* 战系：向下冲击拳印（3 圈菱形冲击波 + 中心爆点） */
.fx-impact { width: 50vmin; height: 50vmin; }
.impact-diamond {
  position: absolute;
  inset: 0;
  border: 3px solid;
  opacity: 0;
  transform: rotate(45deg) scale(0);
  animation: impact-punch 1.2s ease-out forwards;
  will-change: opacity, transform;
}
.impact-diamond.d1 { animation-delay: 0s; }
.impact-diamond.d2 { inset: 15%; animation-delay: 0.15s; }
.impact-diamond.d3 { inset: 30%; animation-delay: 0.3s; }
.impact-core {
  position: absolute;
  inset: 40%;
  border-radius: 50%;
  opacity: 0;
  animation: impact-core-flash 0.6s ease-out 0.4s forwards;
  will-change: opacity, transform;
}
@keyframes impact-punch {
  0% { opacity: 0; transform: rotate(45deg) scale(0); }
  30% { opacity: 1; transform: rotate(45deg) scale(1); }
  60% { opacity: 0.7; transform: rotate(45deg) scale(1.3); }
  100% { opacity: 0; transform: rotate(45deg) scale(1.6); }
}
@keyframes impact-core-flash {
  0% { opacity: 0; transform: scale(0); }
  50% { opacity: 1; transform: scale(1.5); }
  100% { opacity: 0; transform: scale(0.5); }
}

/* 阵法系：符箓六芒星阵（双三角反向旋转 + 外圈符文环 + 中心脉冲 + 灵力火花） */
.fx-hexagram {
  width: 50vmin;
  height: 50vmin;
  position: relative;
}
/* 外圆环：缓慢收缩旋转 */
.hex-outer-ring {
  position: absolute;
  inset: 0;
  border: 2px solid;
  border-radius: 50%;
  opacity: 0;
  animation: hex-ring-in 1.8s ease-out forwards;
}
/* 内符文环：虚线反向旋转，模拟符箓流转 */
.hex-rune-ring {
  position: absolute;
  inset: 12%;
  border: 2px dashed;
  border-radius: 50%;
  opacity: 0;
  animation: hex-rune-in 1.8s ease-out 0.2s forwards, hex-rune-spin 3s linear 0.2s infinite;
}
/* 正三角（向上）：顺时针旋转，clip-path 绘制实心+描边感 */
.hex-tri-up {
  position: absolute;
  inset: 18%;
  background: var(--tri-color);
  clip-path: polygon(50% 0%, 100% 100%, 0% 100%);
  opacity: 0;
  animation: hex-tri-up-in 1.6s ease-out 0.3s forwards, hex-tri-cw 4s linear 0.3s infinite;
  mix-blend-mode: screen;
}
/* 倒三角（向下）：逆时针旋转，与正三角交错成六芒星 */
.hex-tri-down {
  position: absolute;
  inset: 18%;
  background: var(--tri-color);
  clip-path: polygon(0% 0%, 100% 0%, 50% 100%);
  opacity: 0;
  animation: hex-tri-down-in 1.6s ease-out 0.4s forwards, hex-tri-ccw 4s linear 0.4s infinite;
  mix-blend-mode: screen;
}
/* 中心阵眼：脉冲发光 */
.hex-core {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 6vmin;
  height: 6vmin;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  opacity: 0;
  animation: hex-core-pulse 1.4s ease-in-out 0.5s infinite;
}
/* 灵力火花：四方向飞溅 */
.hex-spark {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 2vmin;
  height: 2vmin;
  border-radius: 50%;
  opacity: 0;
}
.spark1 { animation: hex-spark-fly 1.2s ease-out 0.6s forwards; --dx: 20vmin; --dy: 0; }
.spark2 { animation: hex-spark-fly 1.2s ease-out 0.6s forwards; --dx: -20vmin; --dy: 0; }
.spark3 { animation: hex-spark-fly 1.2s ease-out 0.6s forwards; --dx: 0; --dy: 20vmin; }
.spark4 { animation: hex-spark-fly 1.2s ease-out 0.6s forwards; --dx: 0; --dy: -20vmin; }

@keyframes hex-ring-in {
  0% { opacity: 0; transform: scale(1.5); }
  30% { opacity: 0.9; }
  100% { opacity: 0; transform: scale(1); }
}
@keyframes hex-rune-in {
  0% { opacity: 0; }
  30% { opacity: 0.7; }
  100% { opacity: 0; }
}
@keyframes hex-rune-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@keyframes hex-tri-up-in {
  0% { opacity: 0; transform: scale(0.2); }
  25% { opacity: 0.85; }
  100% { opacity: 0; transform: scale(1); }
}
@keyframes hex-tri-down-in {
  0% { opacity: 0; transform: scale(0.2); }
  25% { opacity: 0.85; }
  100% { opacity: 0; transform: scale(1); }
}
@keyframes hex-tri-cw {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@keyframes hex-tri-ccw {
  from { transform: rotate(0deg); }
  to { transform: rotate(-360deg); }
}
@keyframes hex-core-pulse {
  0%, 100% { opacity: 0.4; transform: translate(-50%, -50%) scale(0.8); }
  50% { opacity: 1; transform: translate(-50%, -50%) scale(1.4); }
}
@keyframes hex-spark-fly {
  0% { opacity: 0; transform: translate(-50%, -50%); }
  30% { opacity: 1; }
  100% { opacity: 0; transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))); }
}

/* 技能名文字层：负责整体淡出（animation-delay 由 JS 动态计算） */
.skill-text {
  position: relative;
  z-index: 10;
  text-align: center;
  pointer-events: none;
}
/* 整体淡出：所有字一起消失 */
.skill-text.skill-fade-out {
  animation: skill-text-fade-out 0.5s ease-in forwards;
}
@keyframes skill-text-fade-out {
  0% { opacity: 1; transform: translateY(0) scale(1); }
  100% { opacity: 0; transform: translateY(20px) scale(0.92); }
}
.skill-caster {
  font-size: clamp(14px, 2.5vw, 20px);
  color: rgba(255, 255, 255, 0.85);
  letter-spacing: 4px;
  margin-bottom: 8px;
  opacity: 0;
  animation: skill-caster-in 0.4s ease-out 0.1s forwards;
  text-shadow: 0 0 8px rgba(0, 0, 0, 0.8);
}
@keyframes skill-caster-in {
  0% { opacity: 0; transform: translateY(-10px); }
  100% { opacity: 1; transform: translateY(0); }
}
.skill-name {
  display: flex;
  justify-content: center;
  gap: 2px;
}
.skill-name-char {
  display: inline-block;
  /* 坚实有力字体：Ma Shan Zheng 毛笔楷书，回退系统楷体/黑体 */
  font-family: 'Ma Shan Zheng', 'STKaiti', 'KaiTi', 'STHeiti', 'Microsoft YaHei', serif;
  font-size: clamp(44px, 9vw, 88px);
  font-weight: 900;
  letter-spacing: 4px;
  opacity: 0;
  /* 逐字砸入：纯 translateY + opacity，无 scale/blur 避免重绘卡顿
     每字 0.55s 完成，间隔 0.15s（技能名通常 2-4 字，节奏比斩杀文案稍快）
     注意：不再有 out 动画，由外层 .skill-text 统一淡出 */
  animation: skill-char-in 0.55s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
  /* 坚实有力：四方向粗黑描边 + 立体阴影，避免 -webkit-text-stroke 引起栅格化不同步 */
  text-shadow:
    -2px -2px 0 rgba(0, 0, 0, 0.9),
    2px -2px 0 rgba(0, 0, 0, 0.9),
    -2px 2px 0 rgba(0, 0, 0, 0.9),
    2px 2px 0 rgba(0, 0, 0, 0.9),
    4px 4px 0 rgba(0, 0, 0, 0.7);
  will-change: transform, opacity;
}
@keyframes skill-char-in {
  0% {
    opacity: 0;
    /* 纯位移砸入：从上方 60px 砸下，无 scale/blur 避免重绘 */
    transform: translateY(-60px);
  }
  60% {
    /* 砸到位置后小回弹 */
    opacity: 1;
    transform: translateY(8px);
  }
  80% {
    /* 二次小顿挫 */
    transform: translateY(-2px);
  }
  100% {
    /* 定格 */
    opacity: 1;
    transform: translateY(0);
  }
}

/* 尊重无障碍：减弱动画偏好下不播放演出 */
/* ===== 施法者立绘横幅（v3）=====
   左侧滑入：全身立绘 + 属性色技能名 + 类型标签。
   只做 transform/opacity，2.8s 自动退场，不遮挡战斗点击。 */
.skill-banner {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: min(42%, 430px);
  z-index: 12;
  pointer-events: none;
  overflow: hidden;
  opacity: 0;
  animation: skill-banner-life 2.8s cubic-bezier(0.22, 0.7, 0.24, 1) forwards;
  --skill-color: #daa520;
  -webkit-mask-image: linear-gradient(90deg, #000 0%, #000 76%, transparent 100%);
  mask-image: linear-gradient(90deg, #000 0%, #000 76%, transparent 100%);
}

@keyframes skill-banner-life {
  0% { opacity: 0; transform: translateX(-18px); }
  12% { opacity: 1; transform: translateX(0); }
  74% { opacity: 1; transform: translateX(0); }
  100% { opacity: 0; transform: translateX(-10px); }
}

.banner-portrait {
  position: absolute;
  right: -6%;
  bottom: -4%;
  width: 82%;
  height: 108%;
  background-size: contain;
  background-position: right bottom;
  background-repeat: no-repeat;
  opacity: 0;
  transform: translateY(14px) scale(1.01);
  animation: banner-portrait-in 3.1s cubic-bezier(0.2, 0.7, 0.2, 1) forwards;
  -webkit-mask-image: linear-gradient(100deg, transparent 0%, #000 18%, #000 100%);
  mask-image: linear-gradient(100deg, transparent 0%, #000 18%, #000 100%);
}

@keyframes banner-portrait-in {
  0% { opacity: 0; transform: translateY(16px) scale(1.005); }
  14% { opacity: 0.96; }
  72% { opacity: 0.96; transform: translateY(0) scale(1.035); }
  100% { opacity: 0; transform: translateY(-4px) scale(1.04); }
}

.banner-veil {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(6, 8, 12, 0.9) 0%, rgba(6, 8, 12, 0) 26%),
    linear-gradient(90deg, rgba(6, 8, 12, 0.97) 0%, rgba(6, 8, 12, 0.9) 36%, rgba(6, 8, 12, 0.16) 72%, rgba(6, 8, 12, 0.5) 100%),
    linear-gradient(0deg, rgba(6, 8, 12, 0.96) 0%, rgba(6, 8, 12, 0.24) 48%, transparent 78%);
}

.banner-wash {
  position: absolute;
  inset: 0;
  background: radial-gradient(80% 70% at 6% 94%, rgba(201, 168, 94, 0.16), transparent 62%);
  mix-blend-mode: screen;
}

.banner-body {
  position: absolute;
  left: 7%;
  bottom: 12%;
  z-index: 3;
  max-width: 76%;
}

.banner-kicker {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 11px;
  letter-spacing: 0.28em;
  color: rgba(255, 255, 255, 0.72);
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.7);
  opacity: 0;
  animation: banner-kicker-in 0.5s ease-out 0.08s forwards;
}

@keyframes banner-kicker-in {
  from { opacity: 0; transform: translateX(-8px); }
  to { opacity: 1; transform: translateX(0); }
}

.kicker-rule {
  width: 22px;
  height: 1px;
  background: var(--skill-color);
  box-shadow: 0 0 8px var(--skill-color);
}

.banner-name {
  font-family: 'Ma Shan Zheng', 'STKaiti', 'KaiTi', serif;
  font-size: clamp(30px, 3.6vw, 48px);
  line-height: 1.12;
  letter-spacing: 0.08em;
  white-space: nowrap;
  background: linear-gradient(180deg, #fff8e8 8%, var(--skill-color) 94%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 6px 18px rgba(0, 0, 0, 0.65));
  opacity: 0;
  animation: banner-name-in 0.62s cubic-bezier(0.2, 0.8, 0.25, 1) 0.1s forwards;
}

@keyframes banner-name-in {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}

.banner-type {
  display: inline-block;
  margin-top: 10px;
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid var(--skill-color);
  color: var(--skill-color);
  font-size: 10px;
  letter-spacing: 0.18em;
  opacity: 0;
  animation: banner-kicker-in 0.5s ease-out 0.26s forwards;
}

.skill-banner.is-ultra { width: min(54%, 540px); animation-duration: 3.4s; }
.skill-banner.is-ultra .banner-portrait { animation-duration: 3.7s; }
.skill-banner.is-ultra .banner-name { font-size: clamp(34px, 4.2vw, 58px); }

@media (max-width: 640px) {
  .skill-banner {
    width: 58%;
  }

  .banner-portrait {
    width: 88%;
    opacity: 0.9;
  }

  .banner-body {
    left: 8%;
    bottom: 10%;
    max-width: 84%;
  }

  .banner-name {
    font-size: clamp(26px, 8vw, 38px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .skill-cinematic > :not(.skill-banner) { display: none; }
  .skill-cinematic, .skill-cinematic :deep(*) { animation: none !important; transition: none !important; }
  .skill-banner, .banner-portrait, .banner-body { opacity: 1; transform: none; }
}
:global(html.fx-low) .skill-cinematic > :not(.skill-banner) { display: none; }
:global(html.fx-low) .skill-banner { opacity: 1; animation: none; }
.in-battle .skill-banner {
  inset: 47px auto auto 12px;
  width: clamp(145px, 32%, 278px);
  height: 72px;
  border: 1px solid color-mix(in srgb, var(--skill-color) 52%, transparent);
  border-radius: 5px 20px 5px 5px;
  background: #142026ed;
  mask-image: none;
  animation-duration: .92s;
}
.in-battle .banner-portrait { right: 0; bottom: 0; width: 64%; height: 112%; opacity: 1; animation: none; transform: none; }
.in-battle .banner-veil { background: linear-gradient(90deg, #10191e 12%, #10191eb8 48%, transparent 100%); }
.in-battle .banner-body { bottom: 10%; left: 9%; max-width: 92%; }
.in-battle .banner-kicker { font-size: 9px; margin-bottom: 3px; }
.in-battle .banner-name { font-size: clamp(16px, 3.7vw, 25px); white-space: normal; }
.in-battle .banner-type { font-size: 8px; margin-top: 3px; padding: 0 5px; }
.in-battle :is(.banner-kicker, .banner-name, .banner-type) { opacity: 1; animation: none; }
</style>
