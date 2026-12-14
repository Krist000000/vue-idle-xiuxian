<template>
  <div class="fx-lab">
    <header class="lab-header">
      <h1>特效演武场</h1>
      <p class="lab-sub">核心视觉全部由开源库驱动：pixelfx · tsParticles · GSAP · party.js · Proton · gl-transitions</p>
      <div class="quality-switch">
        <span>画质档位</span>
        <button v-for="q in ['ultra', 'high', 'medium', 'low']" :key="q"
          :class="{ active: playerStore.fxQuality === q }" @click="setQuality(q)">
          {{ q === 'ultra' ? '极致' : q === 'high' ? '高' : q === 'medium' ? '中' : '低 · 极简' }}
        </button>
      </div>
    </header>

    <!-- 一、突破演出 -->
    <section class="lab-section">
      <h2>突破演出 <small>pixelfx 圣光柱 + 符文法阵（境界色）· tsParticles 纸屑三波 · GSAP 冲入</small></h2>
      <div class="realm-grid">
        <button v-for="r in majorRealms" :key="r.level" class="realm-btn"
          :style="{ '--c': r.color }" :disabled="btVisible" @click="playBreakthrough(r)">
          <i class="dot"></i>{{ r.name }}
        </button>
        <button class="realm-btn random" :disabled="btVisible" @click="playRandomBreakthrough">
          <i class="dot"></i>随机境界
        </button>
      </div>
    </section>

    <!-- 二、技能演出 -->
    <section class="lab-section">
      <h2>技能演出 <small>pixelfx 13 系映射 + 属性色自动调色 · GSAP 震动 · party.js 灵光</small></h2>
      <div class="skill-controls">
        <button class="ctl" :class="{ on: cycling }" @click="toggleCycle">
          {{ cycling ? '⏹ 停止连播' : '▶ 13 系连播' }}
        </button>
        <button class="ctl" :class="{ on: sideLeft }" @click="sideLeft = !sideLeft">
          特效方位：{{ sideLeft ? '我方（左）' : '敌方（右）' }}
        </button>
        <span class="hint">{{ lastCast || '点击属性按钮施放' }}</span>
      </div>
      <div class="lab-stage">
        <SkillCinematic lab />
        <div class="stage-mark left">我方</div>
        <div class="stage-mark right">敌方</div>
      </div>
      <div class="skill-grid">
        <button v-for="s in skillFxList" :key="s.fx" class="skill-btn"
          :style="{ '--c': s.color }" @click="castSkill(s)">
          <i class="dot"></i><b>{{ s.label }}</b><small>{{ s.name }} · {{ s.pixel }}</small>
        </button>
      </div>
    </section>

    <!-- 三、普攻 / 暴击 -->
    <section class="lab-section">
      <h2>普攻特效 <small>pixelfx 打击火花 / 重击 · 实战节流：普攻 ≥1.1s、暴击 ≥2s</small></h2>
      <div class="hit-row">
        <div class="lab-stage small">
          <div class="dummy" ref="dummyRef">敌</div>
        </div>
        <div class="hit-btns">
          <button class="ctl" @click="playHit(false)">普通命中 · hit-spark</button>
          <button class="ctl crit" @click="playHit(true)">暴击 · crit-hit + 微震</button>
          <span class="hint">{{ hitHint }}</span>
        </div>
      </div>
    </section>

    <!-- 四、单位演出（人物/怪物） -->
    <section class="lab-section">
      <h2>单位演出 <small>死亡 / 入场 / 召唤 / 拾取 / 首领灵气 · 已实装于战斗与抽卡</small></h2>
      <div class="hit-row">
        <div class="lab-stage small">
          <div class="dummy" ref="unitDummyRef">妖</div>
        </div>
        <div class="unit-btns">
          <button class="ctl" @click="playUnit('death-normal')">杂兵死亡 · 魂魄升天</button>
          <button class="ctl" @click="playUnit('death-elite')">精英死亡 · 爆裂</button>
          <button class="ctl crit" @click="playUnit('death-boss')">首领死亡 · 大爆裂</button>
          <button class="ctl" @click="playUnit('entrance')">怪物入场 · 砸地</button>
          <button class="ctl" @click="playUnit('entrance-quake')">精英/首领入场 · 震地</button>
          <button class="ctl" @click="playUnit('summon')">抽卡召唤 · 降临</button>
          <button class="ctl" @click="playUnit('loot')">掉落光柱</button>
          <button class="ctl" @click="playUnit('collect')">拾取爆闪</button>
          <button class="ctl" :class="{ on: unitAuraOn }" @click="toggleUnitAura">{{ unitAuraOn ? '停止首领灵气' : '首领灵气（循环）' }}</button>
        </div>
      </div>
    </section>

    <!-- 五、开源特效库画廊 -->
    <section class="lab-section">
      <h2>开源特效库画廊 <small>直连各库原始能力，自由把玩</small></h2>

      <div class="gallery-row">
        <div class="gallery-card">
          <h3>pixelfx 代码特效（{{ pixelNames.length }} 个）</h3>
          <div class="gallery-controls">
            <select v-model="pixelName" class="sel">
              <option v-for="n in pixelNames" :key="n" :value="n">{{ n }}</option>
            </select>
            <button class="ctl" @click="playGallery">播放</button>
          </div>
          <div class="lab-stage small"><canvas ref="galleryCanvas"></canvas></div>
        </div>

        <div class="gallery-card">
          <h3>tsParticles 庆祝</h3>
          <div class="gallery-controls">
            <button class="ctl" @click="playConfetti">纸屑爆发</button>
            <button class="ctl" :class="{ on: fwOn }" @click="toggleFireworks">{{ fwOn ? '停止烟花' : '全屏烟花' }}</button>
          </div>
          <h3 class="mt">Proton 灵气粒子</h3>
          <div class="gallery-controls">
            <button class="ctl" :class="{ on: auraOn }" @click="toggleAura">{{ auraOn ? '停止灵气' : '灵气上升' }}</button>
          </div>
          <div class="lab-stage small aura-stage"><canvas ref="auraCanvas" width="260" height="180"></canvas></div>
        </div>

        <div class="gallery-card">
          <h3>gl-transitions 转场（467 个 shader）</h3>
          <div class="gallery-controls">
            <select v-model="transName" class="sel">
              <option v-for="n in transNames" :key="n" :value="n">{{ n }}</option>
            </select>
            <button class="ctl" @click="playTransition">播放转场</button>
          </div>
          <div class="lab-stage small trans-stage"><canvas ref="transCanvas" width="480" height="240"></canvas></div>
        </div>
      </div>
    </section>

    <!-- 五、战斗样板（场景层） -->
    <section class="lab-section">
      <h2>战斗样板 · 场景层 <small>纯代码绘制：SVG 三层水墨远山 + 光轮 + 体积光柱 + 石台八卦阵纹 + Canvas 灵尘（零图片素材）</small></h2>
      <div class="sample-controls">
        <button class="ctl" :class="{ on: sampleBoss }" @click="sampleBoss = !sampleBoss">
          首领战场景：{{ sampleBoss ? '开（天色转暗 · 台面崩裂 · 威压）' : '关' }}
        </button>
        <button class="ctl" @click="replayIgnite">重播法阵点亮</button>
        <span class="hint">画质档位见页首；低档仅保留台面底色</span>
      </div>
      <div class="arena-preview">
        <BattleScene
          :quality="playerStore.fxQuality"
          :boss="sampleBoss"
          :accent="sampleBoss ? '#e0756b' : '#7fb6e8'"
          :ignite-key="igniteKey"
        />
        <div class="preview-unit ally a1"></div>
        <div class="preview-unit ally a2"></div>
        <div class="preview-unit ally a3"></div>
        <div class="preview-unit foe" :class="{ boss: sampleBoss }"></div>
      </div>
    </section>

    <!-- 六、战斗样板（单位层 + 打击层） -->
    <section class="lab-section">
      <h2>战斗样板 · 单位层与打击层 <small>真实 TopDownStage + BattleImpactLayer：脚下灵阵 / 轮廓光 / 呼吸浮动 / 三级受击 / 攻击残影 / pixelfx 状态特效 / 卷轴名牌 / 墨迹拖尾 / impacts 命中 / 飘字分级 / 连击角标 / 顿帧 + 分级震屏</small></h2>
      <div class="sample-controls">
        <button class="ctl" @click="mockAttack({})">普攻（我方→敌）</button>
        <button class="ctl crit" @click="mockAttack({ crit: true })">暴击</button>
        <button class="ctl" @click="mockAttack({ fromEnemy: true })">敌方重击</button>
        <button class="ctl" @click="mockDodge()">闪避</button>
        <button v-for="s in mockStatusList" :key="s.key" class="ctl" :class="{ on: mockStatusOn(s.key) }" @click="toggleMockStatus(s.key)">
          {{ s.label }}
        </button>
        <span class="hint">状态特效在「高 / 极致」档才出现；攻击残影仅极致档</span>
      </div>
      <div class="sample-controls">
        <span class="group-label">打击层</span>
        <button v-for="k in impactKinds" :key="k.key" class="ctl" :class="{ crit: k.key === 'crit' }" @click="mockImpact(k.key)">
          {{ k.label }}
        </button>
        <span class="hint">{{ impactHint }}</span>
      </div>
      <div class="sample-controls">
        <button v-for="s in meleeLabSkills" :key="s.label" class="ctl" @click="mockMelee(s, false)">{{ s.label }}</button>
        <button class="ctl crit" @click="mockMelee(meleeLabSkills[1], true)">回锋·暴击</button>
        <span class="hint">近战编排：突进破风 → 出手刀光 → 命中（顿帧/闪白/击退/震屏/推镜）→ 余势（需高画质档）</span>
      </div>
      <div class="sample-field" ref="mockFieldRef">
        <TopDownStage
          :encounter="mockEncounter"
          :fx="mockFx"
          :enemy-actors="mockEnemyActors"
          :frame="mockFrame"
          :quality="playerStore.fxQuality"
          :enemy-accent="sampleBoss ? '#e0756b' : '#7fb6e8'"
          :tier-text="sampleBoss ? 'BOSS' : '普通'"
        />
        <BattleImpactLayer :frame="mockImpactFrame" :field="mockFieldRef" view="arena" :quality="playerStore.fxQuality" />
      </div>
    </section>

    <!-- 七、战斗样板（胜负与首领登场） -->
    <section class="lab-section">
      <h2>战斗样板 · 胜负与首领登场 <small>冲击环 / 卷轴底 / 金粉上飘 / 墨染 / 灰烬 / 威压三重环（与 BattleStage 共用同一组件）</small></h2>
      <div class="sample-controls">
        <button class="ctl" @click="playResult('victory')">胜利</button>
        <button class="ctl" @click="playResult('defeat')">败北</button>
        <button class="ctl" @click="playEntrance">首领登场</button>
        <span class="hint">极致档大字更大；低档与减弱动画只留静态大字</span>
      </div>
      <div class="result-preview">
        <div class="preview-unit ally a1"></div>
        <div class="preview-unit ally a2"></div>
        <div class="preview-unit foe boss"></div>
        <BattleResultCinematic
          v-if="previewMode"
          :key="previewKey"
          :mode="previewMode === 'entrance' ? 'entrance' : 'result'"
          :type="previewType"
          name="演武首领"
          tier-text="BOSS"
          :ultra="playerStore.fxQuality === 'ultra'"
        />
      </div>
    </section>

    <BreakthroughEffect :visible="btVisible" :realm-name="btName" :realm-color="btColor" @complete="btVisible = false" />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { usePlayerStore } from '../stores/player'
import { useIdleSystem } from '../composables/useIdleSystem'
import { getRealmName, getRealmColor } from '../plugins/realm'
import { getCharacterAvatar } from '../plugins/characters'
import { getMonsterAvatarSync } from '../plugins/monsters'
import { SKILL_PIXEL_MAP } from '../effects/skillFx.js'
import BreakthroughEffect from '../components/BreakthroughEffect.vue'
import SkillCinematic from '../components/SkillCinematic.vue'
import BattleScene from '../components/BattleScene.vue'
import TopDownStage from '../components/TopDownStage.vue'
import BattleImpactLayer from '../components/BattleImpactLayer.vue'
import BattleResultCinematic from '../components/BattleResultCinematic.vue'
import { battleStyles } from '../plugins/battlePresentation.js'

// ===== 五、战斗样板：场景层预览 =====
const sampleBoss = ref(false)
const igniteKey = ref(0)
function replayIgnite() {
  igniteKey.value++
}

// ===== 六、战斗样板：单位层（mock 数据驱动真实 TopDownStage）=====
const mockPlayers = computed(() => {
  const team = playerStore.getTeamMembersDetail?.() || []
  const list = team.slice(0, 3)
  const base = list.length ? list : [{ id: 'mock-1', name: '沈照雪' }, { id: 'mock-2', name: '闻青蘅' }, { id: 'mock-3', name: '裴镇岳' }]
  return base.map((m, i) => ({
    memberId: m.id || m.memberId || `mock-${i + 1}`,
    name: m.name || `修士${i + 1}`,
    avatar: getCharacterAvatar(m, 'full'),
    currentHealth: 860,
    stats: { maxHealth: 1000 }
  }))
})
const mockHp = ref(2400)
const mockEnemy = computed(() => ({
  name: sampleBoss.value ? '演武首领' : '演武木人',
  tier: sampleBoss.value ? 'boss' : 'normal',
  currentHealth: mockHp.value,
  stats: { maxHealth: 3000 }
}))
const mockEncounter = computed(() => ({
  players: mockPlayers.value,
  enemy: mockEnemy.value,
  enemies: [mockEnemy.value],
  zoneName: '演武场',
  inProgress: true
}))
const mockEnemyActors = computed(() => {
  const e = mockEnemy.value
  return [{
    id: 'enemy',
    entity: e,
    hp: mockHp.value,
    max: 3000,
    pct: Math.min(100, Math.max(0, mockHp.value / 3000 * 100)),
    avatar: getMonsterAvatarSync('野猪精', 'thumbnail'),
    portrait: getMonsterAvatarSync('野猪精', 'full')
  }]
})
const mockFx = reactive({
  activeAttacker: '',
  activeDefender: '',
  hurtLevel: '',
  dodgeTarget: null,
  comboShadows: [],
  resources: {},
  status: {
    stunTarget: '', frozenTarget: '', shockedTarget: '',
    burningTargets: [], bleedingTargets: [], poisonTargets: [], shieldTargets: [], healingTargets: []
  },
  hp: { members: {}, memberMax: {}, enemy: 2400, enemyMax: 3000 }
})
const mockFrame = ref(null)
let mockTimer = null

function clearMockTransient() {
  mockFx.activeAttacker = ''
  mockFx.activeDefender = ''
  mockFx.hurtLevel = ''
  mockFx.dodgeTarget = null
  mockFx.comboShadows = []
  mockFrame.value = null
}

function flashMock(patch, ms = 560) {
  Object.assign(mockFx, patch)
  clearTimeout(mockTimer)
  mockTimer = setTimeout(clearMockTransient, ms)
}

function mockAttack({ crit = false, fromEnemy = false } = {}) {
  const m = mockPlayers.value[0]
  if (fromEnemy) {
    mockFrame.value = { key: Date.now(), beat: { attackerId: 'enemy', defenderId: `member-${m.memberId}`, isCrit: crit }, phase: 'impact', reduced: false }
    flashMock({ activeAttacker: 'enemy', activeDefender: `member-${m.memberId}`, hurtLevel: 'strong' })
    return
  }
  mockHp.value = Math.max(0, mockHp.value - (crit ? 460 : 170))
  mockFrame.value = { key: Date.now(), beat: { attackerId: m.memberId, defenderId: 'enemy', isCrit: crit }, phase: 'impact', reduced: false }
  flashMock({ activeAttacker: m.memberId, activeDefender: 'enemy', hurtLevel: crit ? 'strong' : 'mild' })
}

function mockDodge() {
  const m = mockPlayers.value[0]
  flashMock({ activeAttacker: 'enemy', dodgeTarget: m.memberId })
}

const mockStatusList = [
  { key: 'burn', label: '灼烧' },
  { key: 'frozen', label: '冰冻' },
  { key: 'poison', label: '中毒' },
  { key: 'stun', label: '眩晕' },
  { key: 'bleed', label: '流血' },
  { key: 'shield', label: '护盾' },
  { key: 'heal', label: '治疗' }
]

function mockStatusOn(key) {
  const st = mockFx.status
  if (key === 'stun') return st.stunTarget === 'enemy'
  if (key === 'frozen') return st.frozenTarget === 'enemy'
  return st[`${key}ingTargets`]?.includes('enemy') || st[`${key}Targets`]?.includes('enemy') || false
}

function toggleMockStatus(key) {
  const st = mockFx.status
  const on = mockStatusOn(key)
  if (key === 'stun') st.stunTarget = on ? '' : 'enemy'
  else if (key === 'frozen') st.frozenTarget = on ? '' : 'enemy'
  else if (key === 'burn') st.burningTargets = on ? [] : ['enemy']
  else if (key === 'poison') st.poisonTargets = on ? [] : ['enemy']
  else if (key === 'bleed') st.bleedingTargets = on ? [] : ['enemy']
  else if (key === 'shield') st.shieldTargets = on ? [] : ['enemy']
  else if (key === 'heal') st.healingTargets = on ? [] : ['enemy']
}

// ===== 打击层：mock beat 驱动真实 BattleImpactLayer + 真实打击管线 =====
const mockFieldRef = ref(null)
const mockImpactFrame = ref(null)
const impactHint = ref('点按钮看墨迹拖尾 → 命中特效 → 飘字分级')
const impactKinds = [
  { key: 'hit', label: '普攻' },
  { key: 'crit', label: '暴击' },
  { key: 'heavy', label: '重击' },
  { key: 'combo', label: '连击' },
  { key: 'heal', label: '治疗' },
  { key: 'shield', label: '护盾' },
  { key: 'dodge', label: '闪避' },
  { key: 'dot', label: '持续' }
]
let impactTimer = null

function mockImpact(kind) {
  const m = mockPlayers.value[0]
  const isCrit = kind === 'crit'
  const styleId = kind === 'heal' ? 'medicine' : kind === 'shield' ? 'guard' : 'sword'
  const style = battleStyles[styleId]
  const damage = isCrit ? 460 : kind === 'heavy' ? 380 : 170
  const beat = {
    kind: ['heal', 'shield'].includes(kind) ? kind : kind === 'dot' ? 'dot' : 'hit',
    attackerId: m.memberId,
    defenderId: 'enemy',
    attacker: m.name,
    defender: mockEnemy.value.name,
    skillName: '',
    damage,
    isCrit,
    isDodged: kind === 'dodge',
    isCombo: kind === 'combo',
    emphasis: kind === 'heavy' ? 'heavy' : undefined,
    shieldAbsorbed: kind === 'shield' ? 120 : 0,
    defenderHP: mockHp.value,
    events: [{ attackerId: m.memberId, defenderId: 'enemy' }]
  }
  const marks = []
  if (kind === 'heal') marks.push({ id: `member-${m.memberId}`, lead: '回春', value: '+320', tone: 'heal' })
  else if (kind === 'shield') marks.push({ id: `member-${m.memberId}`, lead: '护盾', value: '+120', tone: 'shield' })
  else if (kind === 'dodge') marks.push({ id: 'enemy', lead: '', value: '闪避', tone: 'dodge' })
  else if (kind === 'dot') marks.push({ id: 'enemy', lead: '持续', value: '−86', tone: 'dot' })
  else marks.push({ id: 'enemy', lead: isCrit ? '暴击' : kind === 'combo' ? '连击' : '', value: `−${damage}`, tone: isCrit ? 'crit' : kind === 'combo' ? 'combo' : 'hit' })

  const key = Date.now()
  const base = { key, beat, styleId, style, reduced: false, move: null, sword: null }
  // 先播前摇（墨迹拖尾），再播命中（glyph + 飘字 + impacts 特效）
  mockImpactFrame.value = { ...base, phase: 'windup', marks: [] }
  clearTimeout(impactTimer)
  impactTimer = setTimeout(() => {
    mockImpactFrame.value = { ...base, phase: 'impact', marks }
    runImpactPipeline(beat, style)
  }, 170)
  impactHint.value = `${style.name} · ${kind}`
}

function runImpactPipeline(beat, style) {
  const field = mockFieldRef.value
  if (!field) return
  import('../effects/impactFx.js').then(({ playImpactFx, impactShakeLevel, impactHitStop }) => {
    const el = field.querySelector('[data-battle-actor="enemy"]')
    if (el) playImpactFx(field, el, beat, { color: style.color })
    const level = impactShakeLevel(beat)
    if (level) import('../effects/juice.js').then(j => j.shake(field, level)).catch(() => {})
    const stop = impactHitStop(beat)
    if (stop > 0) {
      field.classList.add('is-hitstop')
      setTimeout(() => field.classList.remove('is-hitstop'), stop)
    }
  }).catch(() => {})
}

// ===== 近战编排：与 BattleStage 共用 playMeleeChoreo（突进/出手/命中/余势 + 打击反馈）=====
const meleeLabSkills = [
  { hero: 'shen-zhaoxue', label: '沈·点寒', skill: '点寒' },
  { hero: 'shen-zhaoxue', label: '沈·照影', skill: '照影' },
  { hero: 'shen-zhaoxue', label: '沈·回锋', skill: '回锋' },
  { hero: 'shen-zhaoxue', label: '沈·截锋', skill: '截锋' },
  { hero: 'shen-zhaoxue', label: '沈·穿霜', skill: '穿霜' },
  { hero: 'shen-zhaoxue', label: '沈·折雪', skill: '折雪' },
  { hero: 'shen-zhaoxue', label: '沈·横霜', skill: '横霜' },
  { hero: 'shen-zhaoxue', label: '沈·天隙斩', skill: '天隙斩' },
  { hero: 'shen-zhaoxue', label: '沈·一线照夜', skill: '一线照夜' },
  { hero: 'shen-zhaoxue', label: '沈·万痕归鞘', skill: '万痕归鞘' },
  { hero: 'shen-zhaoxue', label: '沈·无垠一剑', skill: '无垠一剑' },
  { hero: 'pei-zhenyue', label: '裴·叩关', skill: '叩关' },
  { hero: 'pei-zhenyue', label: '裴·回岩', skill: '回岩' },
  { hero: 'pei-zhenyue', label: '裴·镇崖', skill: '镇崖' },
  { hero: 'pei-zhenyue', label: '裴·断岭', skill: '断岭' },
]
let meleeLabTimer = null
function mockMelee({ hero, skill }, crit = false) {
  const field = mockFieldRef.value
  if (!field) return
  const m = mockPlayers.value[0]
  const damage = crit ? 460 : 220
  mockHp.value = Math.max(0, mockHp.value - damage)
  const beat = {
    kind: 'hit', attackerId: m.memberId, defenderId: 'enemy',
    attacker: m.name, defender: mockEnemy.value.name, skillName: skill,
    damage, isCrit: crit, isDodged: false, isCombo: false,
    emphasis: hero === 'pei-zhenyue' ? 'heavy' : undefined,
    defenderHP: mockHp.value,
    events: [{ attackerId: m.memberId, defenderId: 'enemy' }],
  }
  const style = battleStyles.sword
  const marks = [{ id: 'enemy', lead: crit ? '暴击' : '', value: `−${damage}`, tone: crit ? 'crit' : 'hit' }]
  const key = Date.now()
  const prep = 250
  const step = 640
  const base = { key, beat, styleId: 'sword', style, reduced: false, move: null, sword: null, melee: true, meleeFx: true, step, startedAt: performance.now() }
  clearTimeout(meleeLabTimer)
  mockFrame.value = { ...base, phase: 'windup', marks: [] }
  mockImpactFrame.value = { ...base, phase: 'windup', marks: [] }
  flashMock({ activeAttacker: m.memberId }, step)
  import('../effects/meleeFx.js').then(({ playMeleeChoreo }) => {
    playMeleeChoreo(field, beat, {
      heroId: hero, prep, quality: playerStore.fxQuality, reduced: false,
      onImpact: feel => {
        field.classList.add('is-hitstop')
        setTimeout(() => field.classList.remove('is-hitstop'), feel.hitstop)
      },
    })
  }).catch(() => {})
  meleeLabTimer = setTimeout(() => {
    mockImpactFrame.value = { ...base, phase: 'impact', marks }
    mockFrame.value = { ...base, phase: 'impact', marks }
    flashMock({ activeAttacker: m.memberId, activeDefender: 'enemy', hurtLevel: crit ? 'strong' : 'mild' }, 420)
  }, prep)
  impactHint.value = `近战 · ${skill}${crit ? ' · 暴击' : ''}`
}

// ===== 胜负 / 首领登场预览 =====
const previewMode = ref('')
const previewType = ref('victory')
const previewKey = ref(0)
let previewTimer = null
function playResult(type) {
  previewType.value = type
  previewMode.value = 'result'
  previewKey.value++
  clearTimeout(previewTimer)
  previewTimer = setTimeout(() => { previewMode.value = '' }, 1900)
}
function playEntrance() {
  previewMode.value = 'entrance'
  previewKey.value++
  clearTimeout(previewTimer)
  previewTimer = setTimeout(() => { previewMode.value = '' }, 1400)
}
onUnmounted(() => { clearTimeout(previewTimer); clearTimeout(impactTimer) })

const playerStore = usePlayerStore()
const { skillCastEvent } = useIdleSystem()
// ===== 画质档位 =====
function setQuality(q) {
  playerStore.fxQuality = q
  playerStore.updateHtmlFxQuality?.(q)
  try { localStorage.setItem('fxQuality', q) } catch (_) {}
}

// ===== 一、突破：14 大境界 + 随机 =====
const majorRealms = Array.from({ length: 14 }, (_, i) => {
  const level = i * 9 + 1
  return { level, name: getRealmName(level).name.slice(0, 2), color: getRealmColor(level) }
})
const btVisible = ref(false)
const btName = ref('')
const btColor = ref('#DAA520')
function playBreakthrough(r) {
  if (btVisible.value) return
  btName.value = getRealmName(r.level).name
  btColor.value = r.color
  btVisible.value = true
}
function playRandomBreakthrough() {
  const level = 1 + Math.floor(Math.random() * 126)
  playBreakthrough({ level, color: getRealmColor(level) })
}

// ===== 二、技能：13 系（style 显式传入，pixelfx 映射见 SKILL_PIXEL_MAP）=====
const skillFxList = [
  { label: '暗系', name: '幽冥噬魂诀', fx: 'vortex', color: '#7E1FA2', flash: 'rgba(126, 31, 162, 0.4)', glow: 'radial-gradient(circle, rgba(126, 31, 162, 0.5) 0%, rgba(48, 12, 64, 0.3) 40%, transparent 70%)' },
  { label: '火系', name: '焚天烈焰', fx: 'flames', color: '#FF5252', flash: 'rgba(255, 82, 82, 0.4)', glow: 'radial-gradient(circle, rgba(255, 82, 82, 0.5) 0%, rgba(255, 140, 0, 0.2) 40%, transparent 70%)' },
  { label: '雷系', name: '九霄神雷', fx: 'lightning', color: '#FFEB3B', flash: 'rgba(255, 235, 59, 0.4)', glow: 'radial-gradient(circle, rgba(255, 235, 59, 0.5) 0%, rgba(255, 193, 7, 0.2) 40%, transparent 70%)' },
  { label: '冰系', name: '万里冰封', fx: 'crystal', color: '#4FC3F7', flash: 'rgba(79, 195, 247, 0.4)', glow: 'radial-gradient(circle, rgba(79, 195, 247, 0.5) 0%, rgba(38, 198, 218, 0.2) 40%, transparent 70%)' },
  { label: '毒系', name: '蛊毒蚀心', fx: 'cloud', color: '#AB47BC', flash: 'rgba(171, 71, 188, 0.4)', glow: 'radial-gradient(circle, rgba(171, 71, 188, 0.5) 0%, rgba(74, 20, 140, 0.2) 40%, transparent 70%)' },
  { label: '木系', name: '回春愈生诀', fx: 'vines', color: '#26A69A', flash: 'rgba(38, 166, 154, 0.4)', glow: 'radial-gradient(circle, rgba(38, 166, 154, 0.5) 0%, rgba(0, 105, 92, 0.2) 40%, transparent 70%)' },
  { label: '剑系', name: '万剑归宗', fx: 'slash', color: '#FFD700', flash: 'rgba(255, 215, 0, 0.4)', glow: 'radial-gradient(circle, rgba(255, 215, 0, 0.5) 0%, rgba(255, 140, 0, 0.2) 40%, transparent 70%)' },
  { label: '土系', name: '磐石铁壁', fx: 'spikes', color: '#8D6E63', flash: 'rgba(141, 110, 99, 0.4)', glow: 'radial-gradient(circle, rgba(141, 110, 99, 0.5) 0%, rgba(78, 52, 46, 0.2) 40%, transparent 70%)' },
  { label: '风系', name: '御风疾行', fx: 'tornado', color: '#66BB6A', flash: 'rgba(102, 187, 106, 0.4)', glow: 'radial-gradient(circle, rgba(102, 187, 106, 0.5) 0%, rgba(46, 125, 50, 0.2) 40%, transparent 70%)' },
  { label: '水系', name: '碧波潮涌', fx: 'waves', color: '#29B6F6', flash: 'rgba(41, 182, 246, 0.4)', glow: 'radial-gradient(circle, rgba(41, 182, 246, 0.5) 0%, rgba(13, 71, 161, 0.2) 40%, transparent 70%)' },
  { label: '光系', name: '佛光普照', fx: 'star', color: '#FFE082', flash: 'rgba(255, 224, 130, 0.4)', glow: 'radial-gradient(circle, rgba(255, 224, 130, 0.6) 0%, rgba(255, 152, 0, 0.2) 40%, transparent 70%)' },
  { label: '战系', name: '狂战处决', fx: 'impact', color: '#E53935', flash: 'rgba(229, 57, 53, 0.4)', glow: 'radial-gradient(circle, rgba(229, 57, 53, 0.5) 0%, rgba(127, 0, 0, 0.2) 40%, transparent 70%)' },
  { label: '阵法', name: '迷阵困锁', fx: 'hexagram', color: '#78909C', flash: 'rgba(120, 144, 156, 0.4)', glow: 'radial-gradient(circle, rgba(120, 144, 156, 0.5) 0%, rgba(38, 50, 56, 0.2) 40%, transparent 70%)' },
].map(s => ({ ...s, pixel: SKILL_PIXEL_MAP[s.fx] }))
const sideLeft = ref(false)
const lastCast = ref('')
function castSkill(s) {
  skillCastEvent.value = {
    skillName: s.name, casterName: '演武场', isBoss: true, ts: Date.now(),
    skillType: sideLeft.value ? 'heal' : 'skill_attack',
    style: { color: s.color, flash: s.flash, glow: s.glow, fx: s.fx },
  }
  lastCast.value = `已施放：${s.label} · ${s.name}（pixelfx ${s.pixel}）`
}
const cycling = ref(false)
let cycleTimer = null
let cycleIdx = 0
function toggleCycle() {
  if (cycling.value) { stopCycle(); return }
  cycling.value = true
  cycleIdx = 0
  const step = () => {
    if (!cycling.value) return
    castSkill(skillFxList[cycleIdx % skillFxList.length])
    cycleIdx++
    cycleTimer = setTimeout(step, 3200)
  }
  step()
}
function stopCycle() {
  cycling.value = false
  clearTimeout(cycleTimer)
}

// ===== 三、普攻 / 暴击（pixelfx，与实战同款节流）=====
const dummyRef = ref(null)
const hitHint = ref('')
let lastNormalTs = 0
let lastCritTs = 0
function playHit(crit) {
  const now = performance.now()
  if (crit ? now - lastCritTs < 2000 : now - lastNormalTs < 1100) {
    hitHint.value = '节流中，稍候再点（与实战一致）'
    return
  }
  if (crit) lastCritTs = now; else lastNormalTs = now
  hitHint.value = crit ? '暴击：pixelfx crit-hit + 微震' : '普通命中：pixelfx hit-spark'
  const stage = dummyRef.value?.closest('.lab-stage')
  import('../effects/skillFx.js').then(({ playHitPixelFx }) => {
    playHitPixelFx(stage, dummyRef.value, crit)
  }).catch(() => {})
  if (crit && stage) {
    import('../effects/juice.js').then(j => j.shake(stage, { intensity: 4, duration: 0.28 }).catch(() => {})).catch(() => {})
  }
}

// ===== 四、单位演出（人物/怪物）=====
const unitDummyRef = ref(null)
const UNIT_FX = {
  'death-normal': ['spawn/soul-rise', '#8FB8C9', 1.3, 0.45],
  'death-elite': ['explosions/small-explosion', '#B06AE0', 1.5, 0.5],
  'death-boss': ['explosions/big-explosion', '#FF6A3D', 1.8, 0.5],
  'entrance': ['impacts/ground-slam', '#c9a85e', 1.25, 0.92],
  'entrance-quake': ['nature/quake', '#B06AE0', 1.4, 0.92],
  'summon': ['spawn/summon-rise', '#FFD700', 1.7, 0.6],
  'loot': ['pickups/loot-beam', '#FFD700', 1.9, 0.5],
  'collect': ['pickups/collect-burst', '#7ec8ff', 1.3, 0.5],
}
function playUnit(kind) {
  const el = unitDummyRef.value
  const stage = el?.closest('.lab-stage')
  if (!el || !stage) return
  const [name, color, mul, yFrac] = UNIT_FX[kind]
  import('../effects/unitFx.js').then(({ playUnitFx }) => {
    const h = el.getBoundingClientRect().height || 84
    playUnitFx(stage, el, name, { color, fitHeight: Math.round(h * mul), yFrac, once: true })
  }).catch(() => {})
}
const unitAuraOn = ref(false)
let unitAuraHandle = null
let unitAuraCanvas = null
async function toggleUnitAura() {
  if (unitAuraOn.value) {
    try { unitAuraHandle?.stop() } catch (_) {}
    try { unitAuraCanvas?.remove() } catch (_) {}
    unitAuraHandle = null; unitAuraCanvas = null; unitAuraOn.value = false
    return
  }
  const el = unitDummyRef.value
  const stage = el?.closest('.lab-stage')
  if (!el || !stage) return
  try {
    const { playPixelFx } = await import('../effects/pixelfx.js')
    const { buildPalette } = await import('../effects/skillFx.js')
    const fr = stage.getBoundingClientRect(), tr = el.getBoundingClientRect()
    const canvas = document.createElement('canvas')
    stage.appendChild(canvas)
    unitAuraCanvas = canvas
    unitAuraHandle = await playPixelFx(canvas, 'shadow/soul-drain', {
      x: `${tr.left - fr.left + tr.width / 2}px`, y: `${tr.top - fr.top + tr.height / 2}px`,
      fitHeight: 110, palette: buildPalette('#e0756b'),
    })
    unitAuraOn.value = true
  } catch (_) { try { unitAuraCanvas?.remove() } catch (e) {} unitAuraCanvas = null }
}

// ===== 五、开源库画廊 =====
// pixelfx 全量
const pixelNames = ref([])
const pixelName = ref('lightning/lightning-strike')
const galleryCanvas = ref(null)
onMounted(async () => {
  try {
    const { listPixelFx } = await import('../effects/pixelfx.js')
    pixelNames.value = listPixelFx()
  } catch (_) {}
})
async function playGallery() {
  try {
    const { playPixelFx } = await import('../effects/pixelfx.js')
    if (galleryCanvas.value) await playPixelFx(galleryCanvas.value, pixelName.value, { fitHeight: 160, once: true })
  } catch (_) {}
}
// tsParticles
function playConfetti() {
  import('../effects/celebration.js').then(({ confetti }) => confetti({ particleCount: 120, spread: 100 })).catch(() => {})
}
const fwOn = ref(false)
let fwHandle = null
async function toggleFireworks() {
  if (fwOn.value) {
    try { fwHandle?.stop?.() ?? fwHandle?.destroy?.() } catch (_) {}
    fwHandle = null
    fwOn.value = false
    return
  }
  try {
    const { fireworks } = await import('../effects/celebration.js')
    fwHandle = await fireworks()
    fwOn.value = true
  } catch (_) {}
}
// Proton
const auraCanvas = ref(null)
const auraOn = ref(false)
let auraHandle = null
async function toggleAura() {
  if (auraOn.value) {
    try { auraHandle?.stop() } catch (_) {}
    auraHandle = null
    auraOn.value = false
    return
  }
  try {
    const { aura } = await import('../effects/proton.js')
    if (!auraCanvas.value) return
    auraHandle = await aura(auraCanvas.value, { color: '#7ec8ff' })
    auraOn.value = true
  } catch (_) {}
}
// gl-transitions
const transNames = ['circleopen', 'directionalwipe', 'glitchdisplace', 'dreamweaver', 'pixelize', 'swirl', 'waterdrop', 'cube']
const transName = ref('circleopen')
const transCanvas = ref(null)
function gradientCanvas(colors) {
  const cv = document.createElement('canvas')
  cv.width = 480; cv.height = 240
  const ctx = cv.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 480, 240)
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 480, 240)
  return cv
}
async function playTransition() {
  try {
    const { runTransition } = await import('../effects/transitions.js')
    const c = transCanvas.value
    if (!c) return
    const from = gradientCanvas(['#daa520', '#7a4a00', '#1a1408'])
    const to = gradientCanvas(['#4fc3f7', '#1a3a6a', '#0a0a14'])
    // 注意：同一 canvas 不能先取 2d 再取 webgl 上下文；起始画面由转场 progress=0 绘制
    const { done } = await runTransition(c, { from, to, name: transName.value, duration: 1.0 })
    await done
  } catch (_) {}
}

onUnmounted(() => {
  stopCycle()
  clearTimeout(mockTimer)
  try { auraHandle?.stop() } catch (_) {}
  try { unitAuraHandle?.stop() } catch (_) {}
  try { unitAuraCanvas?.remove() } catch (_) {}
  try { fwHandle?.stop?.() ?? fwHandle?.destroy?.() } catch (_) {}
  skillCastEvent.value = null
})
</script>

<style scoped>
.fx-lab {
  max-width: 1080px;
  margin: 0 auto;
  padding: 20px 16px 60px;
  color: #e8e2d0;
}
.lab-header h1 {
  font-family: 'Ma Shan Zheng', 'STKaiti', 'KaiTi', serif;
  font-size: 34px;
  color: #daa520;
  margin: 0 0 4px;
}
.lab-sub { color: #9a937f; font-size: 13px; margin: 0 0 12px; }
.quality-switch { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.quality-switch button {
  padding: 4px 12px; border-radius: 6px; border: 1px solid #4a4436;
  background: #1c1a14; color: #cfc8b4; cursor: pointer; font-size: 12px;
}
.quality-switch button.active { border-color: #daa520; color: #daa520; }
.lab-section { margin-top: 28px; }
.lab-section h2 { font-size: 18px; color: #f0e8d2; margin: 0 0 10px; }
.lab-section h2 small { font-size: 12px; color: #8a8371; font-weight: normal; margin-left: 8px; }
.realm-grid, .skill-grid { display: flex; flex-wrap: wrap; gap: 8px; }
.realm-btn, .skill-btn {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 7px 12px; border-radius: 8px; cursor: pointer;
  border: 1px solid color-mix(in srgb, var(--c, #daa520) 55%, #3a352a);
  background: #16140f; color: #e8e2d0; font-size: 13px;
  transition: transform .12s ease, box-shadow .12s ease;
}
.realm-btn:hover:not(:disabled), .skill-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 0 12px color-mix(in srgb, var(--c, #daa520) 45%, transparent);
}
.realm-btn:disabled { opacity: .45; cursor: not-allowed; }
.realm-btn .dot, .skill-btn .dot {
  width: 9px; height: 9px; border-radius: 50%;
  background: var(--c, #daa520); box-shadow: 0 0 6px var(--c, #daa520);
}
.skill-btn { position: relative; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 150px; padding-left: 24px; }
.skill-btn b { font-size: 13px; }
.skill-btn small { color: #9a937f; font-size: 10px; }
.skill-btn .dot { position: absolute; left: 9px; top: 11px; }
.skill-controls { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; }
.ctl {
  padding: 7px 14px; border-radius: 8px; border: 1px solid #4a4436;
  background: #1c1a14; color: #e8e2d0; cursor: pointer; font-size: 13px;
}
.ctl.on, .ctl:hover { border-color: #daa520; color: #daa520; }
.ctl.crit { border-color: #7a3a3a; }
.ctl.crit:hover { border-color: #ff5252; color: #ff5252; }
.hint { font-size: 12px; color: #8a8371; }
.lab-stage {
  position: relative; height: 380px; overflow: hidden;
  border-radius: 12px; border: 1px solid #3a352a;
  background: radial-gradient(120% 100% at 50% 0%, #1a2026 0%, #0d1114 70%);
}
.lab-stage.small { height: 180px; width: 100%; flex: none; display: flex; align-items: center; justify-content: center; }
.stage-mark {
  position: absolute; bottom: 8px; font-size: 11px; color: #5a5446;
  letter-spacing: .2em; pointer-events: none; z-index: 1;
}
.stage-mark.left { left: 20%; }
.stage-mark.right { right: 12%; }
.dummy {
  width: 84px; height: 84px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-family: 'Ma Shan Zheng', 'STKaiti', serif; font-size: 34px; color: #e8e2d0;
  background: radial-gradient(circle at 35% 30%, #3a2f2f, #1a1414);
  border: 2px solid #7a3a3a; box-shadow: 0 0 18px rgba(229, 57, 53, .25);
}
.hit-row { display: flex; gap: 18px; align-items: center; flex-wrap: wrap; }
.hit-row .lab-stage.small { width: 260px; }
.hit-btns { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.unit-btns { display: flex; flex-wrap: wrap; gap: 8px; align-content: flex-start; max-width: 460px; }
.gallery-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px; }
.gallery-card {
  border: 1px solid #3a352a; border-radius: 12px; padding: 12px;
  background: #12100c;
}
.gallery-card h3 { font-size: 13px; color: #cfc8b4; margin: 0 0 8px; }
.gallery-card h3.mt { margin-top: 14px; }
.gallery-controls { display: flex; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
.sel {
  flex: 1; min-width: 0; padding: 6px 8px; border-radius: 8px;
  border: 1px solid #4a4436; background: #1c1a14; color: #e8e2d0; font-size: 12px;
}
.aura-stage canvas { width: 260px; height: 180px; }
/* 战斗样板：复用演武场舞台盒（与 TopDownStage 的 .td-arena 同规格） */
.arena-preview {
  position: relative;
  height: clamp(350px, 58vw, 420px);
  max-width: 1000px;
  margin: 0 auto;
  container-type: inline-size;
  overflow: hidden;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  background:
    radial-gradient(90% 70% at 50% 108%, rgba(201, 168, 94, 0.09), transparent 66%),
    radial-gradient(120% 100% at 50% -10%, rgba(56, 76, 92, 0.42), transparent 58%),
    linear-gradient(180deg, #080c12 0%, #0b1118 46%, #070a0f 100%);
  box-shadow: inset 0 0 80px rgba(0, 0, 0, 0.65);
}
.sample-controls { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; }
.preview-unit {
  position: absolute;
  z-index: 3;
  width: clamp(40px, 9cqw, 96px);
  height: clamp(56px, 13cqw, 132px);
  transform: translate(-50%, -100%);
  border-radius: 46% 46% 12% 12%;
  background: linear-gradient(180deg, #4a5560 0%, #1b222a 100%);
  box-shadow: 0 10px 18px -8px rgba(0, 0, 0, 0.9);
  opacity: 0.9;
}
.preview-unit.ally { background: linear-gradient(180deg, #6d8f86 0%, #1c2a28 100%); }
.preview-unit.a1 { left: 17%; top: 64%; }
.preview-unit.a2 { left: 35%; top: 48%; }
.preview-unit.a3 { left: 37%; top: 81%; }
.preview-unit.foe { left: 75%; top: 64%; width: clamp(60px, 14cqw, 150px); height: clamp(78px, 19cqw, 200px); background: linear-gradient(180deg, #7a4a46 0%, #241414 100%); }
.preview-unit.foe.boss { width: clamp(70px, 17cqw, 190px); height: clamp(92px, 23cqw, 240px); }
/* 打击层：TopDownStage + BattleImpactLayer 共用同一相对定位容器 */
.sample-field { position: relative; isolation: isolate; }
.sample-field.is-hitstop *, .sample-field.is-hitstop *::before, .sample-field.is-hitstop *::after { animation-play-state: paused !important; }
.group-label { font-size: 11px; letter-spacing: 0.14em; color: #a79a7c; }
/* 胜负 / 首领登场预览盒 */
.result-preview {
  position: relative;
  height: clamp(240px, 42vw, 320px);
  max-width: 1000px;
  margin: 0 auto;
  container-type: inline-size;
  overflow: hidden;
  border-radius: 18px;
  border: 1px solid rgba(201, 168, 94, 0.25);
  background: linear-gradient(155deg, #1d292c, #10181e 62%, #161d24);
  box-shadow: inset 0 0 80px rgba(0, 0, 0, 0.65);
  --motion-duration-scale: 1;
}
.trans-stage canvas { width: 100%; max-width: 480px; height: auto; border-radius: 8px; }
@media (max-width: 640px) {
  .lab-stage { height: 300px; }
}
</style>