<template>
  <!-- 斜侧视演武场：我方三角阵型对列阵杂兵或单独首领
       仅呈现层：战斗结算仍由 BattleStage / useIdleSystem 驱动 -->
  <div
    class="td-arena"
    ref="arena"
    :class="{ 'is-boss': encounter.enemy?.tier === 'boss', 'is-finished': encounter.inProgress === false, 'has-pack': enemyActors.length > 1, 'has-outline': outlineOn, 'is-dummy': encounter.isDummyPractice }"
    :style="{ '--enemy-accent': enemyAccent }"
  >
    <!-- 场景层：水墨远山 + 体积光 + 石台阵纹 + 灵尘（纯代码绘制，按画质分档） -->
    <BattleScene
      :quality="quality"
      :boss="encounter.enemy?.tier === 'boss'"
      :accent="enemyAccent"
      :ignite-key="sceneKey"
    />
    <div v-show="!frame?.beat.chainIndex" class="formation-label" aria-hidden="true">
      <span class="formation-seal">陣</span>
      <span class="formation-heading">
        <span class="formation-kicker">我方 · {{ encounter.players.length }} 人出战</span>
        <span class="formation-title">宗门阵列</span>
      </span>
    </div>
    <svg v-if="encounter.players.length === 3" class="formation-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="M 17 64 L 35 48 L 37 81 Z" />
      <path v-if="enemyActors.length > 1" class="enemy-formation-line" d="M 64 65 L 82 48 L 85 81 Z" />
    </svg>

    <!-- 我方三角阵型 -->
    <div
      v-for="(m, mi) in encounter.players"
      :key="m.memberId"
      class="td-unit member"
      :data-battle-actor="m.memberId"
      :class="[unitPos(mi, encounter.players.length), unitState(m)]"
      :style="memberStyle(mi, encounter.players.length)"
    >
      <div class="unit-scale">
        <div class="unit-inner">
          <div class="ally-nameplate" :class="{ 'in-strike': meleeFrame?.beat.attackerId === m.memberId }">
            <span class="unit-name" :title="m.name">{{ m.name }}</span>
            <span class="unit-hpbar"><i :style="{ transform: `scaleX(${hpPct(m) / 100})` }"></i></span>
            <span class="unit-hp">{{ formatNumber(Math.round(displayHp(m))) }}/{{ formatNumber(maxHp(m)) }}</span>
            <BattleResourceBars :actor-name="m.name" :max-hp="maxHp(m)" :resources="fx.resources?.[m.memberId]" />
            <span v-if="statusesOf(m).length" class="ally-status">
              <span v-for="s in statusesOf(m)" :key="s.key" class="status-chip" :class="s.key">{{ s.icon }}</span>
            </span>
          </div>

          <div class="unit-art" :class="{ 'has-hero-motion': motionReady[m.memberId] === allySprites[m.memberId] }">
            <span v-if="frame?.phase === 'windup' && frame.beat.attackerId === m.memberId && !frame.cast && !frame.melee && frame.heroId" :key="frame.key" class="cast-seal" :style="{ color: frame.style.color, animationDuration: `${frame.prep}ms` }">{{ frame.style.seal }}</span>
            <template v-if="ghostOn(m)">
              <img class="unit-ghost g2" :src="allySprites[m.memberId]" alt="" aria-hidden="true" />
              <img class="unit-ghost g1" :src="allySprites[m.memberId]" alt="" aria-hidden="true" />
            </template>
            <img
              v-if="allySprites[m.memberId] && !failed[allySprites[m.memberId]]"
              :key="allySprites[m.memberId]"
              :src="allySprites[m.memberId]"
               class="unit-cutout ally-cutout"
              alt=""
               decoding="async"
               @error="failed[$event.currentTarget.getAttribute('src')] = true"
             />
            <div v-else class="unit-portrait ally-portrait">
              <img v-if="m.avatar && !failed[m.avatar]" :src="m.avatar" alt="" decoding="async" @error="failed[m.avatar] = true" />
               <span v-else>{{ (m.name || '?')[0] }}</span>
             </div>
             <HeroMotionLayer v-if="canAnimate(m)" :key="`idle-${allySprites[m.memberId]}`"
                :idle-profile="dynamicPortrait ? motionProfiles[m.memberId] : undefined" :action-src="swordAtlas(allySprites[m.memberId])"
               :paused="motionPaused || displayHp(m) <= 0" :phase-offset="mi * 1.4" bottom
                :action="swordAction(m)"
               @ready="motionReady[m.memberId] = $event ? allySprites[m.memberId] : null" />
            <BattleStatusFx v-if="statusFxOn" :statuses="statusKeys(m)" :quality="quality" />
            <div class="unit-hitflash"></div>
            <div v-if="fx.comboShadows.includes(m.memberId)" class="unit-combo-ghost" aria-hidden="true"></div>
          </div>

          <div class="unit-shadow" aria-hidden="true"></div>
          <div v-if="auraOn" class="unit-aura-slot">
            <BattleUnitAura
              tone="ally"
              :charging="isAttacking(m.memberId)"
              :hurt="isHurt('member-' + m.memberId)"
              :anim="ultra && !reducedMotion"
              :dead="displayHp(m) <= 0"
            />
          </div>
          <div class="unit-ring">
            <BattleGroundRing
              :pct="hpPct(m)"
              :stroke="3.4"
              :flow="flowOn"
            />
          </div>

        </div>
      </div>
    </div>

    <!-- 敌方巨影 -->
    <div v-for="(actor, ai) in enemyActors" :key="actor.id" class="td-unit enemy" :data-battle-actor="actor.id"
      :class="[enemyState(actor), actor.entity.packRole, { 'is-boss': actor.entity.tier === 'boss' }]"
      :style="enemyStyle(ai)">
      <div class="unit-scale">
        <div class="unit-inner">
          <div class="unit-nameplate enemy-plate">
            <span class="enemy-tier" :class="'tier-' + actor.entity.tier">{{ actor.entity.tier === 'elite' ? '精英' : packLabels[actor.entity.packRole] || tierText }}</span>
            <span class="unit-name" :title="actor.entity.name">{{ actor.entity.name }}</span>
            <span class="unit-hpbar enemy"><i :style="{ transform: `scaleX(${Math.max(0, Math.min(1, (actor.pct || 0) / 100))})` }"></i></span>
            <span v-if="encounter.isDummyPractice" class="unit-hp">已受伤害 {{ formatNumber(Math.round(actor.max - actor.hp)) }}</span>
            <span v-else class="unit-hp">{{ formatNumber(Math.round(actor.hp)) }}/{{ formatNumber(actor.max) }}</span>
            <BattleResourceBars :actor-name="actor.entity.name" :max-hp="actor.max" :resources="fx.resources?.[actor.id]" />
          </div>

          <div class="unit-art enemy-art">
            <template v-if="ghostOnEnemy(actor)">
              <img class="unit-ghost g2" :src="enemyCutouts[actor.id]" alt="" aria-hidden="true" />
              <img class="unit-ghost g1" :src="enemyCutouts[actor.id]" alt="" aria-hidden="true" />
            </template>
            <img
              v-if="enemyCutouts[actor.id] && !failed[enemyCutouts[actor.id]]"
              :key="enemyCutouts[actor.id]"
              :src="enemyCutouts[actor.id]"
              class="unit-cutout"
              :alt="actor.entity.name"
              decoding="async"
              @error="failed[enemyCutouts[actor.id]] = true"
            />
            <div v-else class="unit-portrait">
              <img v-if="isImage(actor.avatar)" :src="actor.avatar" :alt="actor.entity.name" decoding="async" />
              <span v-else class="enemy-emoji">{{ actor.entity.name[0] }}</span>
            </div>
            <BattleStatusFx v-if="statusFxOn" :statuses="statusKeysOfEnemy(actor)" :quality="quality" />
            <div class="unit-hitflash"></div>
            <div v-if="fx.comboShadows.includes(actor.id)" class="unit-combo-ghost" aria-hidden="true"></div>
            <div v-if="statusList(actor.id).length" class="unit-status enemy-status">
              <span v-for="s in statusList(actor.id)" :key="s.key" class="status-chip" :class="s.key">{{ s.icon }}</span>
            </div>
          </div>

          <div class="unit-shadow" aria-hidden="true"></div>
          <div v-if="auraOn" class="unit-aura-slot">
            <BattleUnitAura
              :tone="actor.entity.tier === 'boss' ? 'boss' : 'enemy'"
              :accent="enemyAccent"
              :charging="isAttacking(actor.id)"
              :hurt="isHurt(actor.id)"
              :anim="ultra && !reducedMotion"
              :dead="actor.hp <= 0"
            />
          </div>
          <div class="unit-ring">
            <BattleGroundRing
              :pct="actor.pct"
              :stroke="4"
              :tier="actor.entity.tier || 'normal'"
              :flow="flowOn"
            />
          </div>

        </div>
      </div>
    </div>

    <!-- 灵宠助战：我方阵脚一层很淡的金色灵光 -->
    <div v-if="hasPetAssist" class="pet-assist-glow" aria-hidden="true"></div>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import BattleGroundRing from './BattleGroundRing.vue'
import BattleScene from './BattleScene.vue'
import BattleStatusFx from './BattleStatusFx.vue'
import BattleUnitAura from './BattleUnitAura.vue'
import BattleResourceBars from './BattleResourceBars.vue'
import HeroMotionLayer from './HeroMotionLayer.vue'
import { getHeroMotionProfile } from '../plugins/heroMotion.js'
import { measureMeleeStop, meleeKeyframesHold, meleeKeyframesRetreat } from '../plugins/meleeMotion.js'
import { isSwordMotionArt, swordAtlas } from '../plugins/swordMotion.js'
import { formatNumber } from '../utils/formatNumber.js'
import { atLeast } from '../effects/quality.js'
import cutouts from '../data/battle-cutouts.json'

const props = defineProps({
  encounter: { type: Object, default: null },
  fx: { type: Object, required: true },
  enemyActors: { type: Array, required: true },
  frame: { type: Object, default: null },
  quality: { type: String, default: 'medium' },
  dynamicPortrait: Boolean,
  motionPaused: Boolean,
  enemyAccent: { type: String, default: '#e0756b' },
  tierText: { type: String, default: '普通' },
  hasPetAssist: { type: Boolean, default: false }
})

const failed = reactive({})
const motionReady = reactive({})
const arena = ref(null)
// 场景法阵点亮：换一场战斗（或换敌人）重播一次
const sceneKey = computed(() => {
  const enemy = props.encounter?.enemy
  return [enemy?.id ?? '', enemy?.name ?? '', props.encounter?.zoneName ?? '', props.encounter?.players?.length ?? 0].join('|')
})
const packLabels = { front: '前卫', flank: '侧袭', rear: '后阵' }

// ===== 画质分档：单位层能力开关 =====
const reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const ultra = computed(() => props.quality === 'ultra')
const auraOn = computed(() => atLeast(props.quality, 'high'))
const statusFxOn = computed(() => atLeast(props.quality, 'high'))
const outlineOn = computed(() => atLeast(props.quality, 'high'))
const flowOn = computed(() => atLeast(props.quality, 'high') && !reducedMotion)

function isAttacking(id) {
  return props.fx?.activeAttacker === id || (props.frame?.phase === 'windup' && props.frame?.beat?.attackerId === id)
}

function isHurt(key) {
  return props.fx?.activeDefender === key
}

// 受击三档：轻 / 重 / 暴击（暴击由当前 beat 判定，不必改上游）
function hurtLevelOf(key) {
  if (props.fx?.activeDefender !== key) return ''
  if (props.frame?.beat?.isCrit) return 'crit'
  return props.fx?.hurtLevel || 'mild'
}

function statusKeys(m) {
  return statusesOf(m).map(s => s.key)
}

function statusKeysOfEnemy(actor) {
  return statusList(actor.id).map(s => s.key)
}

// 攻击残影：仅极致档，且立绘没有动作层（否则静态残影会与动作帧对不上）
function ghostOn(m) {
  return ultra.value && !reducedMotion && isAttacking(m.memberId) && !!allySprites.value[m.memberId] && !failed[allySprites.value[m.memberId]] && !canAnimate(m)
}

function ghostOnEnemy(actor) {
  const src = enemyCutouts.value[actor.id]
  return ultra.value && !reducedMotion && isAttacking(actor.id) && !!src && !failed[src]
}

const meleeFrame = computed(() => {
  const frame = props.frame
  return frame?.melee && frame.phase !== 'rest' && !props.motionPaused && atLeast(props.quality, 'medium') ? frame : null
})

// 连招驻留：上前的角色停在敌人身前连续出招，整段连招（本轮）结束才统一退回站位
const heldHits = new Map()
let retreatTimer = 0

// 连招的拍与拍之间会有一个极短的 rest，不能一见到 rest 就退位；
// 停顿超过这个窗口才认为整段连招收势。
const RETREAT_GRACE = 80

function retreatHeld(animate = true) {
  clearTimeout(retreatTimer)
  for (const [, held] of heldHits) {
    const el = held.sprite
    if (el) el.style.transform = ''
    if (el?.animate && animate) {
      const back = el.animate(meleeKeyframesRetreat(held.dx, held.dy), 190)
      back.onfinish = () => { try { back.cancel() } catch { /* 已结束 */ } }
    }
  }
  heldHits.clear()
}

watch([arena, () => meleeFrame.value?.key, () => props.frame?.phase === 'rest', () => props.frame?.beat.attackerId, () => !!props.frame], ([stage, key], _, cleanup) => {
  if (!stage || !props.frame || props.motionPaused) return retreatHeld(false)
  if (key == null) {
    // 只有整轮打完（rest）或战斗切换才收势；协击/受击等非近战拍不动已在身前的角色
    if (props.frame.phase === 'rest' || !heldHits.has(String(props.frame.beat.attackerId))) {
      clearTimeout(retreatTimer)
      retreatTimer = setTimeout(() => retreatHeld(), RETREAT_GRACE)
    }
    return
  }
  clearTimeout(retreatTimer)
  const frame = meleeFrame.value
  if (!heldHits.has(String(frame.beat.attackerId))) retreatHeld()
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  let animation
  function play() {
    animation?.cancel()
    if (preference.matches) return
    const move = measureMeleeStop(stage, frame.beat)
    if (!move) return
    const sprite = move.attacker.querySelector('.unit-scale')
    if (!sprite?.animate) return
    const id = String(frame.beat.attackerId)
    const prior = heldHits.get(id)
    // 同一拍内的重放沿用本拍起点；进入下一拍才以驻留点作为新的起点
    const sameBeat = Boolean(prior) && prior.key === frame.key
    const fromX = prior ? (sameBeat ? prior.fromX : prior.dx) : 0
    const fromY = prior ? (sameBeat ? prior.fromY : prior.dy) : 0
    // 多角色依次上前时错开层位，避免叠成一团；同一角色续招沿用已占的层位，不来回跳
    const slot = prior ? heldHits.size - 1 : heldHits.size
    const spread = slot === 0 ? 0 : (slot % 2 ? -1 : 1) * 12 * Math.ceil(slot / 2)
    const dx = move.dx * (slot === 0 ? 1 : 1 - .05 * slot)
    const dy = move.dy + spread
    heldHits.set(id, { key: frame.key, dx, dy, fromX, fromY, sprite })
    // WAAPI 取消时回落到驻留点，而非原站位，协击和下一击间不再闪回。
    sprite.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
    const elapsed = performance.now() - frame.startedAt
    if (elapsed >= frame.step) return
    const ms = frame.step
    animation = sprite.animate(meleeKeyframesHold(fromX, fromY, dx, dy), { duration: ms, fill: 'both', easing: 'linear' })
    // 重放（resize / 偏好变化）时按已过时间续播，避免瞬间快进到敌人身前
    if (elapsed > 24) animation.currentTime = Math.min(ms, elapsed)
  }
  play()
  const resize = new ResizeObserver(play)
  resize.observe(stage)
  preference.addEventListener('change', play)
  cleanup(() => {
    resize.disconnect()
    preference.removeEventListener('change', play)
    animation?.cancel()
  })
}, { flush: 'post' })

onBeforeUnmount(() => retreatHeld(false))
watch(() => props.encounter?.enemy, () => retreatHeld(false), { flush: 'sync' })

function swordAction(member) {
  const frame = props.frame
  if (!frame?.melee || frame.phase === 'rest' || frame.reduced || frame.beat.attackerId !== member.memberId) return null
  if (!isSwordMotionArt(member.arenaSprite)) return null
  return { startedAt: frame.startedAt, step: frame.step }
}

function isImage(str) {
  if (!str) return false
  return /^(https?:|\/|\.\/|\.\.\/)/.test(str) || /\.(jpg|jpeg|png|webp|gif|svg|avif)$/i.test(str)
}

/** 三角阵型：尖角朝左后，底边（后两名）朝向敌人 */
function unitPos(index, count) {
  if (count > 3) return 'pos-many'
  if (count <= 1) return 'pos-solo'
  if (count === 2) return index === 0 ? 'pos-base-top' : 'pos-base-bottom'
  if (index === 0) return 'pos-apex'
  return index === 1 ? 'pos-base-top' : 'pos-base-bottom'
}

function unitPosition(index, count) {
  return count > 3 ? {
    '--formation-x': index < Math.ceil(count / 2) ? '16%' : '39%',
    '--formation-y': `${49 + (index % Math.ceil(count / 2)) * 33 / (Math.ceil(count / 2) - 1)}%`
  } : undefined
}

function memberStyle(index, count) {
  return { ...unitPosition(index, count), '--col': `${(index+.5)*100/count}%` }
}

function enemyStyle(index) {
  return { '--col': `${(index+.5)*100/props.enemyActors.length}%` }
}

function displayHp(m) {
  const v = props.fx?.hp?.members?.[m.memberId]
  return v !== undefined && v !== null ? v : m.currentHealth
}

function maxHp(m) {
  const v = props.fx?.hp?.memberMax?.[m.memberId]
  return v > 0 ? v : (m.stats?.maxHealth || 1)
}

function hpPct(m) {
  const max = maxHp(m)
  return Math.max(0, Math.min(100, (displayHp(m) / (max || 1)) * 100))
}

function cutoutUrl(key) {
  return Object.hasOwn(cutouts, key) ? `${import.meta.env.BASE_URL}battle/cutouts/${cutouts[key]}` : ''
}

function characterCutout(src) {
  const id = /\b(char_\d+)(?:_(skin\d+))?/.exec(src || '')
  if (!id) return ''
  return (id[2] && cutoutUrl(`${id[1]}_${id[2]}`)) || cutoutUrl(id[1])
}

const allySprites = computed(() => Object.fromEntries(
  props.encounter.players.map(member => [member.memberId, member.arenaSprite || characterCutout(member.avatar)])
))
const motionProfiles = computed(() => Object.fromEntries(Object.entries(allySprites.value)
  .map(([id, src]) => [id, getHeroMotionProfile(src)])))

function canAnimate(member) {
  const id = member.memberId
  const src = allySprites.value[id]
  // Keep Shen's action sprites ready even when idle motion is turned off.
  return (props.dynamicPortrait || (atLeast(props.quality, 'medium') && isSwordMotionArt(src))) && motionProfiles.value[id] &&
    !failed[src]
}

function enemyCutout(actor) {
  if (actor.entity.arena) return actor.entity.arena
  if (actor.entity.isCharacterBoss) return characterCutout(actor.portrait || actor.avatar)
  const match = /(?:^|\/)monsters\/([^/]+)\.(?:jpg|jpeg|png|webp)(?:\?|$)/i.exec(actor.portrait || '')
  return match ? cutoutUrl(`monsters/${match[1].replace(/_thumb$/, '')}`) : ''
}
const enemyCutouts = computed(() => Object.fromEntries(props.enemyActors.map(actor => [actor.id, enemyCutout(actor)])))

function statusList(id) {
  const st = props.fx?.status || {}
  const list = []
  if (st.stunTarget === id) list.push({ key: 'stun', icon: '💫' })
  if (st.frozenTarget === id) list.push({ key: 'frozen', icon: '❄' })
  if (st.burningTargets?.includes(id)) list.push({ key: 'burn', icon: '🔥' })
  if (st.bleedingTargets?.includes(id)) list.push({ key: 'bleed', icon: '🩸' })
  if (st.poisonTargets?.includes(id)) list.push({ key: 'poison', icon: '☠' })
  if (st.shockedTarget === id) list.push({ key: 'shock', icon: '⚡' })
  if (st.shieldTargets?.includes(id)) list.push({ key: 'shield', icon: '🛡' })
  if (st.healingTargets?.includes(id)) list.push({ key: 'heal', icon: '✚' })
  return list.slice(0, 3)
}

function statusesOf(m) {
  return statusList('member-' + m.memberId)
}

function unitState(m) {
  const st = []
  if (meleeFrame.value?.beat.attackerId === m.memberId) st.push('is-melee')
  if (props.fx?.activeAttacker === m.memberId && !props.frame?.cast) st.push('attacking')
  if (props.fx?.dodgeTarget === m.memberId) st.push('evading')
  const level = hurtLevelOf('member-' + m.memberId)
  if (level) st.push('hurt', 'hurt-' + level)
  if (displayHp(m) <= 0) st.push('is-dead')
  return st
}

function enemyState(actor) {
  const st = []
  if (props.fx?.activeAttacker === actor.id) st.push('attacking')
  if (props.fx?.dodgeTarget === actor.id) st.push('evading')
  const level = hurtLevelOf(actor.id)
  if (level && !props.frame?.meleeFx) st.push('hurt', 'hurt-' + level)
  if (actor.hp <= 0) st.push('is-dead')
  return st
}

// ===== 单位级开源特效：死亡 / 入场 / 首领灵气（pixelfx，直连子模块动态 import）=====
// 仅在高档及以上、非减弱动画、页面可见时触发；死亡/入场为一次性演出，首领灵气为极致档常驻循环。
const fxOn = computed(() => atLeast(props.quality, 'high') && !reducedMotion)
function escapeId(id) {
  return typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : String(id).replace(/["\\]/g, '\\$&')
}
function unitArtEl(id) {
  return arena.value?.querySelector(`[data-battle-actor="${escapeId(id)}"] .unit-art`) || null
}
function artHeight(el) {
  return el?.getBoundingClientRect().height || 90
}

// —— 死亡：怪物魂魄升天/爆裂，我方倒下魂魄离体 ——
const lastEnemyHp = new Map()
const lastMemberHp = new Map()
function onEnemyDeath(actor) {
  if (!fxOn.value || document.hidden) return
  const el = unitArtEl(actor.id)
  if (!el) return
  const tier = actor.entity?.tier
  import('../effects/unitFx.js').then(({ playUnitFx, pickDeathFx, deathColor }) => {
    const h = artHeight(el)
    playUnitFx(arena.value, el, pickDeathFx(tier), {
      color: deathColor(tier),
      fitHeight: tier === 'boss' ? Math.round(h * 1.5) : tier === 'elite' ? Math.round(h * 1.3) : Math.round(h * 1.25),
      yFrac: tier === 'normal' || !tier ? 0.45 : 0.5,
    })
  }).catch(() => {})
}
function onMemberDown(m) {
  if (!fxOn.value || document.hidden) return
  const el = unitArtEl(m.memberId)
  if (!el) return
  import('../effects/unitFx.js').then(({ playUnitFx }) => {
    playUnitFx(arena.value, el, 'spawn/soul-rise', { color: '#9FB6C4', fitHeight: Math.round(artHeight(el) * 1.2), yFrac: 0.45 })
  }).catch(() => {})
}
watch(() => props.enemyActors.map(a => [a.id, a.hp]), rows => {
  for (const [id, hp] of rows) {
    const prev = lastEnemyHp.get(id)
    lastEnemyHp.set(id, hp)
    if (prev !== undefined && prev > 0 && hp <= 0) {
      const actor = props.enemyActors.find(a => a.id === id)
      if (actor) onEnemyDeath(actor)
    }
  }
})
watch(() => props.encounter?.players.map(m => [m.memberId, displayHp(m)]) || [], rows => {
  for (const [id, hp] of rows) {
    const prev = lastMemberHp.get(id)
    lastMemberHp.set(id, hp)
    if (prev !== undefined && prev > 0 && hp <= 0) {
      const m = props.encounter.players.find(x => x.memberId === id)
      if (m) onMemberDown(m)
    }
  }
})

// —— 入场：换一场战斗时野兽砸地落定、精英/首领震裂地面（错峰，避免齐刷刷）——
let entranceTimers = []
function clearEntrance() {
  while (entranceTimers.length) clearTimeout(entranceTimers.pop())
}
function playEntrance() {
  clearEntrance()
  if (!fxOn.value || document.hidden) return
  const actors = props.enemyActors
  if (!actors?.length) return
  import('../effects/unitFx.js').then(({ playUnitFx, pickEntranceFx, entranceColor }) => {
    actors.forEach((actor, i) => {
      entranceTimers.push(setTimeout(() => {
        if (!fxOn.value || document.hidden || actor.hp <= 0) return
        const el = unitArtEl(actor.id)
        if (!el) return
        const tier = actor.entity?.tier
        playUnitFx(arena.value, el, pickEntranceFx(tier), {
          color: entranceColor(tier), fitHeight: Math.round(artHeight(el) * (tier === 'boss' ? 1.5 : 1.25)), yFrac: 0.92,
        })
      }, 120 + i * 160))
    })
  }).catch(() => {})
}
watch(sceneKey, () => {
  lastEnemyHp.clear()
  nextTick(playEntrance)
})
onMounted(() => nextTick(playEntrance))

// —— 首领灵气：极致档常驻循环法阵/魂绕，强化首领压迫感 ——
let bossAura = null
function stopBossAura() {
  try { bossAura?.handle?.stop?.() } catch (_) {}
  try { bossAura?.canvas?.remove() } catch (_) {}
  bossAura = null
}
const bossActor = computed(() => props.enemyActors.find(a => a.entity?.tier === 'boss') || null)
watch([ultra, () => bossActor.value?.id, () => (bossActor.value?.hp ?? 0) > 0, () => props.enemyAccent], async () => {
  stopBossAura()
  const boss = bossActor.value
  if (!ultra.value || reducedMotion || document.hidden || !boss || boss.hp <= 0) return
  await nextTick()
  const el = unitArtEl(boss.id)
  if (!el || !arena.value) return
  try {
    const { playPixelFx } = await import('../effects/pixelfx.js')
    const { buildPalette } = await import('../effects/skillFx.js')
    if (!ultra.value || bossActor.value?.id !== boss.id) return
    const canvas = document.createElement('canvas')
    canvas.className = 'boss-aura-canvas'
    el.appendChild(canvas)
    const handle = await playPixelFx(canvas, 'shadow/soul-drain', {
      fitHeight: Math.round(artHeight(el) * 0.9), x: '50%', y: '55%',
      palette: buildPalette(props.enemyAccent),
    })
    bossAura = { handle, canvas }
  } catch (_) { stopBossAura() }
})

onBeforeUnmount(() => {
  clearEntrance()
  stopBossAura()
})
</script>

<style scoped>
/* ============ 舞台 ============ */
.td-arena {
  position: relative;
  /* Leave room below the front row for the nameplate and both resource lines. */
  height: clamp(350px, 58vw, 420px);
  margin: 0 auto;
  max-width: 1000px;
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

.formation-label {
  position: absolute;
  top: 6%;
  left: 5%;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  pointer-events: none;
}

.formation-seal {
  display: grid;
  place-items: center;
  width: 36px;
  aspect-ratio: 1;
  border: 1px solid #426555;
  border-radius: 8px;
  background: #172c2a;
  color: #b2d5ad;
  font: 22px/1 'Ma Shan Zheng', 'KaiTi', serif;
}

.formation-heading { display: grid; gap: 2px; }
.formation-kicker { color: #91ab9e; font-size: 10px; letter-spacing: .08em; }
.formation-title { color: #e1ebd4; font: 18px/1.25 'STKaiti', 'KaiTi', serif; letter-spacing: .12em; }

.formation-lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.formation-lines path {
  fill: #74c9ad08;
  stroke: #91d3b73d;
  stroke-width: 1px;
  stroke-dasharray: 3 5;
  vector-effect: non-scaling-stroke;
}

/* ============ 单位通用 ============ */
.td-unit {
  position: absolute;
  width: 0;
  height: 0;
  z-index: 3;
  --art-w: clamp(49px, 23cqw, 155px);
  --art-h: clamp(66px, 19cqw, 122px);
  --pedestal-w: clamp(38px, 15cqw, 98px);
}

.td-unit.member {
  --art-w: clamp(52px, 24cqw, 145px);
  --art-h: clamp(65px, 22cqw, 132px);
  --pedestal-w: clamp(38px, 17cqw, 96px);
}

.unit-scale {
  position: absolute;
  left: 0;
  bottom: 0;
}

.unit-inner {
  position: absolute;
  inset: 0;
}

/* 站位：尖角左后，底边（B/C）对敌 */
.td-unit.member.pos-apex {
  left: 17%;
  top: 64%;
  z-index: 4;
}

.td-unit.member.pos-base-top {
  left: 35%;
  top: 48%;
  z-index: 2;
  --art-h: clamp(59px, 19cqw, 115px);
}

.td-unit.member.pos-base-bottom {
  left: 37%;
  top: 81%;
  z-index: 5;
  --art-h: clamp(71px, 23cqw, 144px);
}

.td-unit.member.pos-solo {
  left: 29%;
  top: 64%;
  z-index: 4;
}

.td-unit.member.pos-many {
  left: var(--formation-x);
  top: var(--formation-y);
  --art-h: clamp(48px, 15cqw, 92px);
}

.td-unit.member.is-melee { z-index: 7; }
.td-unit.member .ally-nameplate.in-strike { visibility: hidden; }

/* 敌方巨影 */
.td-unit.enemy {
  left: 75%;
  top: 64%;
  --art-w: clamp(68px, 36cqw, 240px);
  --art-h: clamp(83px, 24cqw, 160px);
  --pedestal-w: clamp(48px, 24cqw, 146px);
  z-index: 4;
}

.td-unit.enemy.is-boss {
  --art-w: clamp(76px, 39cqw, 280px);
  --art-h: clamp(97px, 28cqw, 204px);
  --pedestal-w: clamp(55px, 27cqw, 168px);
}
.is-dummy .td-unit.enemy { left: 72%; --art-h: clamp(98px, 28cqw, 165px); }
.is-dummy .td-unit.member.pos-solo { --art-w: clamp(98px, 35cqw, 184px); --art-h: clamp(98px, 35cqw, 184px); }
.is-dummy .td-unit.enemy .enemy-plate { border-radius: 8px; }
.is-dummy .td-unit.enemy .unit-hp { color: #ffd993; font-size: 12px; }
.is-dummy .td-unit.enemy .unit-hpbar { display: none; }

.has-pack .td-unit.enemy {
  --art-w: clamp(43px, 22cqw, 155px);
  --art-h: clamp(56px, 19cqw, 125px);
  --pedestal-w: clamp(35px, 15cqw, 93px);
}
.has-pack .td-unit.enemy.front { left: 64%; top: 65%; }
.has-pack .td-unit.enemy.rear { left: 82%; top: 48%; z-index: 2; }
.has-pack .td-unit.enemy.flank { left: 85%; top: 81%; z-index: 5; --art-h: clamp(62px, 22cqw, 141px); }
.has-pack .enemy-plate { max-width: clamp(58px, 22cqw, 136px); }
.has-pack .enemy-plate .unit-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.enemy-formation-line { stroke: #d98e7160; }

/* 单位原点就是脚下落点。环与阴影居中，立绘在该点朝上伸展。 */
.unit-art {
  position: absolute;
  left: 50%;
  bottom: 0;
  width: var(--art-w);
  height: var(--art-h);
  display: grid;
  justify-items: center;
  align-items: end;
  transform: translateX(-50%);
  transform-origin: 50% 100%;
  z-index: 1;
}

.unit-cutout {
  min-height:0; min-width:0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center bottom;
}

/* 首领灵气 canvas（极致档）：叠在立绘上，screen 混合提亮，不挡交互 */
.boss-aura-canvas {
  pointer-events: none;
  opacity: 0.85;
  mix-blend-mode: screen;
}

.member .unit-cutout {
  min-width: 0;
  min-height: 0;
}

.has-hero-motion > .ally-cutout { visibility: hidden; }
@media (prefers-reduced-motion: reduce) {
  .has-hero-motion > .ally-cutout { visibility: visible; }
}

.member .unit-shadow {
  background: radial-gradient(ellipse, #010509e6 18%, #02050840 58%, transparent 73%);
}

.ally-nameplate {
  position: absolute;
  left: 0;
  top: calc(var(--pedestal-w) * 0.22 + 4px);
  z-index: 2;
  display: grid;
  justify-items: center;
  gap: 2px;
  width: max-content;
  transform: translateX(-50%);
  white-space: nowrap;
  pointer-events: none;
  text-shadow: 0 1px 4px #010607, 0 1px 6px #010607;
}

.ally-nameplate .unit-name { color: #eef2df; }
.ally-nameplate .unit-hp { color: #a4c1b8; }
.ally-nameplate, .unit-nameplate { --resource-width: clamp(52px, 21cqw, 104px); }
.ally-nameplate :deep(.battle-resource-bars), .unit-nameplate :deep(.battle-resource-bars) { max-width: none; }

.ally-status {
  position: absolute;
  bottom: calc(100% + 4px);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 2px;
}

/* 没有透明资源时保持相同落点，用完整缩略图兜底。 */
.unit-portrait {
  height: min(100%, var(--art-w));
  aspect-ratio: 1;
  border-radius: 50%;
  overflow: hidden;
  border: 1px solid rgba(233, 207, 149, 0.28);
  background: radial-gradient(circle at 50% 35%, #3a4650, #0b0f15);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'Ma Shan Zheng', serif;
  font-size: 40px;
  color: #e9cf95;
  box-shadow: 0 12px 24px -12px #000;
}

.unit-portrait img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ally-portrait {
  height: min(100%, var(--pedestal-w));
  border-color: #75a79877;
  font-size: 22px;
}

/* 地面阴影 */
.unit-shadow {
  position: absolute;
  left: 50%;
  top: 0;
  width: var(--pedestal-w);
  height: calc(var(--pedestal-w) * 0.25);
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(0, 0, 0, 0.72), transparent 68%);
  pointer-events: none;
}

/* 地面血环 */
.unit-ring {
  position: absolute;
  left: 50%;
  top: 0;
  width: var(--pedestal-w);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

/* 名字牌 */
.unit-nameplate {
  position: absolute;
  left: 50%;
  top: calc(var(--pedestal-w) * 0.23 + 2px);
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 3px 9px 4px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: linear-gradient(180deg, rgba(10, 14, 20, 0.9), rgba(10, 14, 20, 0.62));
  box-shadow: 0 6px 16px -10px rgba(0, 0, 0, 0.9);
  white-space: nowrap;
  pointer-events: none;
  z-index: 2;
}

.unit-name {
  font-size: 11px;
  line-height: 1.2;
  letter-spacing: 0.06em;
  color: #f0e6d2;
  max-width: 8.5em;
  overflow: hidden;
  text-overflow: ellipsis;
}

.unit-hp {
  font-size: 9px;
  line-height: 1.1;
  color: #9f9788;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}

/* 敌方名牌 */
.enemy-plate {
  gap: 2px;
  padding: 4px 12px 5px;
  border-radius: 999px;
  border-color: color-mix(in srgb, var(--enemy-accent) 38%, transparent);
  background: linear-gradient(180deg, rgba(18, 13, 13, 0.92), rgba(12, 10, 12, 0.7));
}

.enemy-plate .unit-name {
  font-size: 13px;
  letter-spacing: 0.1em;
  color: #ffe7d6;
}

.enemy-tier {
  font-size: 8px;
  line-height: 1;
  padding: 2px 6px;
  border-radius: 999px;
  border: 1px solid rgba(224, 117, 107, 0.35);
  background: rgba(224, 117, 107, 0.16);
  color: #ffd9d2;
  letter-spacing: 0.1em;
}

.enemy-tier.tier-elite {
  border-color: rgba(177, 140, 255, 0.35);
  background: rgba(177, 140, 255, 0.14);
  color: #e2d4ff;
}

.enemy-tier.tier-normal {
  border-color: rgba(127, 182, 232, 0.32);
  background: rgba(127, 182, 232, 0.12);
  color: #d3e7ff;
}

/* 敌方光晕 */
.td-unit.enemy::before {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -18px;
  width: var(--art-w);
  height: calc(var(--art-h) * 1.1);
  transform: translateX(-50%);
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--enemy-accent) 20%, transparent), transparent 66%);
  opacity: 0.7;
  pointer-events: none;
  z-index: -1;
}

/* ============ 状态 / 打击反馈 ============ */
.unit-hitflash {
  position: absolute;
  inset: -6% -10%;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.85), transparent 66%);
  opacity: 0;
  pointer-events: none;
  mix-blend-mode: screen;
}

.td-unit.hurt .unit-hitflash {
  animation: hitFlash calc(.34s * var(--motion-duration-scale, 1)) ease-out;
}

.td-unit.hurt .unit-art {
  animation: unitHurt calc(.34s * var(--motion-duration-scale, 1)) ease-out;
}

.td-unit.attacking:not(.is-melee) .unit-art {
  animation: lungeRight var(--beat-ms, 540ms) cubic-bezier(0.2, 0.9, 0.2, 1);
}
.cast-seal { position:absolute; left:65%; bottom:35%; z-index:3; display:grid; place-items:center; width:32px; aspect-ratio:1; font:700 20px 'KaiTi',serif; background:#102025ce; border:1px solid; outline:1px solid; outline-offset:3px; box-shadow:0 0 14px currentColor; animation: seal-up ease-out both; }
@keyframes seal-up { from {opacity:0;transform:scale(.45) rotate(-32deg)} 72% { opacity:1;transform:scale(1.1) rotate(7deg) } to {opacity:.45;transform:translateX(10px) scale(.76)} }

.td-unit.enemy.attacking .unit-art {
  animation: lungeLeft calc(.44s * var(--motion-duration-scale, 1)) cubic-bezier(0.2, 0.9, 0.2, 1);
}

.td-unit.is-dead .unit-art {
  opacity: 0.3;
  translate: 0 10px;
  rotate: -7deg;
  transition: opacity 0.5s ease, translate 0.5s ease, rotate 0.5s ease;
}

.td-unit.is-dead .unit-nameplate,
.td-unit.is-dead .ally-nameplate,
.td-unit.is-dead .unit-ring {
  opacity: 0.4;
}

/* 连击残影 */
.unit-combo-ghost {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 214, 140, 0.45);
  box-shadow: 0 0 24px rgba(255, 214, 140, 0.18);
  opacity: 0.5;
  animation: comboGhost 0.5s ease-out forwards;
  pointer-events: none;
}

/* 状态小徽 */
.unit-status {
  position: absolute;
  top: 2px;
  right: -8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  pointer-events: none;
}

.status-chip {
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  font-size: 10px;
  border-radius: 50%;
  background: rgba(8, 12, 18, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.6);
}

.status-chip.burn { border-color: rgba(255, 140, 90, 0.5); }
.status-chip.frozen { border-color: rgba(140, 210, 255, 0.5); }
.status-chip.poison { border-color: rgba(150, 230, 140, 0.5); }
.status-chip.shield { border-color: rgba(140, 190, 255, 0.55); }
.status-chip.heal { border-color: rgba(140, 255, 190, 0.55); }

/* ============ 伤害飘字 ============ */
.td-float {
  position: absolute;
  left: 50%;
  bottom: calc(var(--art-h) - 10px);
  transform: translateX(-50%);
  font-family: 'Ma Shan Zheng', 'STKaiti', 'KaiTi', serif;
  font-size: 20px;
  line-height: 1;
  letter-spacing: 0.04em;
  color: #fff3d6;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.9), 0 0 14px rgba(255, 236, 190, 0.35);
  animation: floatUp 0.9s ease-out forwards;
  pointer-events: none;
  white-space: nowrap;
  z-index: 9;
}

.td-float.crit {
  color: #ffd166;
  font-size: 26px;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.95), 0 0 18px rgba(255, 196, 80, 0.55);
}

.td-float.counter { color: #9fd8ff; }
.td-float.dodge { color: #c3cfda; font-size: 16px; }
.td-float.vampire { color: #7cd3a8; }
.td-float.shield { color: #8fc7ff; font-size: 15px; bottom: calc(var(--art-h) - 24px); }

.td-float.mid { font-size: 24px; }
.td-float.high { font-size: 30px; color: #ff9b8f; }

.enemy-float {
  font-size: 24px;
}

.enemy-float.crit {
  font-size: 32px;
}

/* ============ 攻击弧光 ============ */
.td-slash {
  position: absolute;
  width: 150px;
  height: 150px;
  border-radius: 50%;
  border-top: 2px solid rgba(255, 246, 220, 0.85);
  border-right: 2px solid rgba(255, 246, 220, 0.12);
  filter: drop-shadow(0 0 8px rgba(255, 236, 180, 0.55));
  opacity: 0;
  pointer-events: none;
  z-index: 8;
}

.td-slash.from-team {
  left: 52%;
  top: 38%;
  transform: rotate(38deg) scale(0.7);
  animation: slashSweep calc(.34s * var(--motion-duration-scale, 1)) ease-out forwards;
}

.td-slash.from-enemy {
  left: 30%;
  top: 42%;
  transform: rotate(200deg) scale(0.7);
  border-top-color: rgba(255, 190, 180, 0.85);
  animation: slashSweep calc(.34s * var(--motion-duration-scale, 1)) ease-out forwards;
}

/* 灵宠助战灵光 */
.pet-assist-glow {
  position: absolute;
  left: 12%;
  top: 44%;
  width: 32%;
  height: 38%;
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(233, 207, 149, 0.1), transparent 68%);
  filter: blur(8px);
  pointer-events: none;
  animation: petGlow 4.6s ease-in-out infinite;
}

/* ============ 动画 ============ */
@keyframes lungeRight {
  0% { translate: 0 0; }
  38% { translate: 34px -5px; }
  58% { translate: 28px -3px; }
  100% { translate: 0 0; }
}

@keyframes lungeLeft {
  0% { translate: 0 0; }
  38% { translate: -44px 4px; }
  58% { translate: -36px 2px; }
  100% { translate: 0 0; }
}

@keyframes unitHurt {
  0%, 100% { translate: 0 0; }
  25% { translate: -7px 2px; }
  50% { translate: 5px -2px; }
  75% { translate: -3px 1px; }
}

@keyframes hitFlash {
  0% { opacity: 0.85; }
  100% { opacity: 0; }
}

@keyframes comboGhost {
  0% { opacity: 0.55; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.18); }
}

@keyframes floatUp {
  0% { opacity: 0; translate: 0 8px; scale: 0.8; }
  18% { opacity: 1; translate: 0 0; scale: 1.08; }
  55% { opacity: 1; translate: 0 -22px; scale: 1; }
  100% { opacity: 0; translate: 0 -46px; scale: 0.96; }
}

@keyframes slashSweep {
  0% { opacity: 0; scale: 0.6; rotate: -18deg; }
  22% { opacity: 0.95; }
  100% { opacity: 0; scale: 1.25; rotate: 12deg; }
}

@keyframes mistDrift {
  0% { translate: -3% 0; opacity: 0.55; }
  100% { translate: 4% -2%; opacity: 0.9; }
}

@keyframes dustFloat {
  0% { opacity: 0; translate: 0 0; }
  12% { opacity: 0.55; }
  70% { opacity: 0.35; }
  100% { opacity: 0; translate: 18px -120px; }
}

@keyframes petGlow {
  0%, 100% { opacity: 0.55; scale: 1; }
  50% { opacity: 0.9; scale: 1.04; }
}

@keyframes ghostTrail {
  0% { opacity: 0.44; translate: 0 0; }
  55% { opacity: 0.24; translate: calc(var(--ghost-x) * var(--ghost-dir, -1)) 0; }
  100% { opacity: 0; translate: calc(var(--ghost-x) * var(--ghost-dir, -1)) 0; }
}

@keyframes unitHurtStrong {
  0%, 100% { translate: 0 0; rotate: 0deg; }
  20% { translate: -12px 3px; rotate: -1.5deg; }
  45% { translate: 8px -2px; rotate: 1deg; }
  70% { translate: -4px 1px; rotate: 0deg; }
}

@keyframes unitHurtCrit {
  0% { translate: 0 0; rotate: 0deg; scale: 1; }
  16% { translate: -20px 4px; rotate: -3deg; scale: 0.96; }
  40% { translate: 12px -3px; rotate: 2deg; scale: 1.02; }
  64% { translate: -6px 2px; rotate: -1deg; scale: 1; }
  100% { translate: 0 0; rotate: 0deg; scale: 1; }
}

@keyframes hitFlashStrong {
  0% { opacity: 0.95; }
  100% { opacity: 0; }
}

@keyframes hitFlashCrit {
  0% { opacity: 1; scale: 1.12; }
  100% { opacity: 0; scale: 1; }
}

/* ============ 单位层：灵阵 / 残影 / 呼吸 / 轮廓光 / 三级受击 / 卷轴名牌 ============ */
.unit-aura-slot {
  position: absolute;
  left: 50%;
  top: 0;
  width: calc(var(--pedestal-w) * 1.28);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

/* 攻击残影（极致档） */
.td-unit.member { --ghost-dir: -1; }
.td-unit.enemy { --ghost-dir: 1; }

.unit-ghost {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center bottom;
  pointer-events: none;
  opacity: 0;
  filter: blur(1.6px);
}

.td-unit.attacking .unit-ghost.g1 { animation: ghostTrail 0.42s ease-out; --ghost-x: -14px; }
.td-unit.attacking .unit-ghost.g2 { animation: ghostTrail 0.42s ease-out 0.05s; --ghost-x: -28px; }

.td-unit.is-dead .unit-art { animation: none; }

/* 轮廓光（高档起） */
.has-outline .unit-cutout {
  filter: drop-shadow(0 0 9px rgba(233, 207, 149, 0.24)) drop-shadow(0 6px 10px rgba(0, 0, 0, 0.5));
}

.has-outline .td-unit.enemy .unit-cutout {
  filter: drop-shadow(0 0 10px color-mix(in srgb, var(--enemy-accent) 40%, transparent)) drop-shadow(0 6px 10px rgba(0, 0, 0, 0.55));
}

/* 受击三级：轻 / 重 / 暴击 */
.td-unit.hurt-strong .unit-art {
  animation: unitHurtStrong calc(.38s * var(--motion-duration-scale, 1)) ease-out;
}

.td-unit.hurt-crit .unit-art {
  animation: unitHurtCrit calc(.46s * var(--motion-duration-scale, 1)) ease-out;
}

.td-unit.hurt-strong .unit-hitflash {
  animation: hitFlashStrong calc(.36s * var(--motion-duration-scale, 1)) ease-out;
}

.td-unit.hurt-crit .unit-hitflash {
  animation: hitFlashCrit calc(.46s * var(--motion-duration-scale, 1)) ease-out;
  inset: -12% -18%;
}

/* 名牌：墨色卷轴 + 血条 */
.ally-nameplate {
  padding: 3px 10px 4px;
  border-radius: 4px;
  border: 1px solid rgba(233, 207, 149, 0.2);
  background: linear-gradient(180deg, rgba(13, 17, 22, 0.9), rgba(10, 13, 17, 0.68));
  box-shadow: 0 6px 16px -10px rgba(0, 0, 0, 0.9), inset 0 1px 0 rgba(255, 236, 190, 0.07);
}

.unit-nameplate {
  border-radius: 4px;
  border-color: rgba(233, 207, 149, 0.24);
  background: linear-gradient(180deg, rgba(14, 14, 16, 0.92), rgba(10, 10, 12, 0.72));
}

.enemy-plate {
  border-radius: 4px;
  border-color: color-mix(in srgb, var(--enemy-accent) 46%, transparent);
}

.ally-nameplate::before,
.ally-nameplate::after,
.unit-nameplate::before,
.unit-nameplate::after {
  content: '';
  position: absolute;
  top: -2px;
  bottom: -2px;
  width: 3px;
  border-radius: 2px;
  background: linear-gradient(180deg, rgba(233, 207, 149, 0.6), rgba(233, 207, 149, 0.18));
  pointer-events: none;
}

.ally-nameplate::before,
.unit-nameplate::before { left: -2px; }

.ally-nameplate::after,
.unit-nameplate::after { right: -2px; }

.enemy-plate::before,
.enemy-plate::after {
  background: linear-gradient(180deg, color-mix(in srgb, var(--enemy-accent) 72%, transparent), color-mix(in srgb, var(--enemy-accent) 22%, transparent));
}

.unit-hpbar {
  display: block;
  width: var(--resource-width, clamp(52px, 21cqw, 104px));
  max-width: 100%;
  height: 3px;
  margin: 1px auto 0;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.09);
  overflow: hidden;
}

.unit-hpbar i {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: linear-gradient(90deg, #5fbf95, #a8ecc8);
  transform-origin: left center;
  transition: transform 0.35s ease;
}

.unit-hpbar.enemy i { background: linear-gradient(90deg, #c9524a, #ffb199); }

/* ============ 响应式 ============ */
@container (max-width: 520px) {
  .formation-seal { width: 26px; font-size: 16px; }
  .formation-label { gap: 7px; }
  .formation-title { font-size: 14px; }
  .unit-nameplate { padding: 2px 6px 3px; }
  .unit-name { font-size: 10px; }
  .unit-hp { font-size: 8px; }
  .enemy-plate .unit-name { font-size: 11px; }
  .enemy-tier { font-size: 7px; padding: 1px 4px; }
  .td-slash { width: 72px; height: 72px; }
  .td-float { font-size: 17px; }
  .td-float.crit { font-size: 21px; }
  .td-float.high { font-size: 24px; }
  .enemy-float { font-size: 19px; }
  .enemy-float.crit { font-size: 24px; }
  .status-chip { width: 15px; height: 15px; font-size: 8px; }
}

/* 特效降级：保留攻击与飘字 */
html.fx-low .pet-assist-glow {
  display: none;
}

html.fx-low .unit-hitflash,
html.fx-low .unit-combo-ghost {
  animation: none !important;
}

@media (prefers-reduced-motion: reduce) {
  .pet-assist-glow,
  .td-slash,
  .td-unit:is(.attacking, .hurt) .unit-art {
    animation: none !important;
  }
}
@media (orientation:landscape) and (max-width:1366px) {
  .td-arena, .td-arena.is-dummy { container-type:size; height:clamp(215px, min(48vw, 59dvh), 590px); min-height:0; }
  .td-arena .td-unit.member, .td-arena.has-pack .td-unit.enemy { --art-h:min(17cqw,30cqh); --art-w:min(20cqw,35cqh); }
  .td-arena .td-unit.member.pos-solo { --art-h:min(26cqw,44cqh); --art-w:min(29cqw,48cqh); }
  .td-arena .td-unit.member.pos-many { --art-h:min(14cqw,23cqh); }
  .td-arena:not(.has-pack) .td-unit.enemy { --art-h:min(26cqw,42cqh); --art-w:min(31cqw,50cqh); }
  .td-arena:not(.has-pack) .td-unit.enemy.is-boss { --art-h:min(30cqw,48cqh); }
  .td-arena .unit-art { grid-template:100% / 100%; }
  .td-arena .enemy-art .unit-cutout { grid-area:1 / 1; }
}
@media(max-width:700px) and (orientation:portrait) {
 .td-arena { height:clamp(290px,calc(100dvh - 430px),610px); container-type:size; }
 .td-arena .unit-art { grid-template:100% / 100%; }
 .td-arena .enemy-art .unit-cutout { grid-area:1 / 1; }
 .td-arena .td-unit.member { z-index:5; }
 .td-arena .td-unit.member.is-melee {z-index:8}
 .td-arena.is-dummy { height:clamp(300px,43dvh,470px); }
 .td-arena :is(.formation-label,.formation-lines) { display:none; }
 .td-arena .td-unit.member { left:var(--col); top:79%; --art-h:min(32cqw,24cqh); --art-w:34cqw; --pedestal-w:20cqw; }
 .td-arena .td-unit.member.pos-apex { top:72%; left:50%; }
 .td-arena .td-unit.member.pos-base-top:where(:not(:first-child)) { top:79%; }
 .td-arena:has(.pos-apex) .member.pos-base-top { left:17%; }
 .td-arena .member.pos-many { --art-w:22cqw; --art-h:18cqh; }
 .td-arena .member.pos-many .ally-nameplate { --resource-width:15cqw; padding-inline:1px; max-width:19cqw; overflow:hidden; }
 .td-arena .td-unit.member.pos-solo { left:41%; top:77%; --art-w:49cqw; --art-h:29cqh; }
 .td-arena:not(.has-pack) .td-unit.enemy { left:50%; top:44%; --art-w:60cqw; --art-h:28cqh; --pedestal-w:37cqw; }
 .td-arena:not(.has-pack) .td-unit.enemy.is-boss { --art-h:31cqh; --art-w:70cqw; }
 .td-arena.has-pack .td-unit.enemy { left:var(--col); top:39%; --art-w:31cqw; --art-h:20cqh; }
 .td-arena .enemy-plate { top:auto; bottom:calc(var(--art-h) + 1cqh); border-radius:4px; gap:1px; background:linear-gradient(90deg,#190e16aa,#381d21ee,#190e16aa); }
 .td-arena:not(.has-pack) .enemy-plate { flex-direction:row; flex-wrap:wrap; width:77cqw; justify-content:center; column-gap:9px; }
 .td-arena:not(.has-pack) .enemy-plate .unit-hpbar { width:100%; height:5px; order:4; }
 .td-arena .enemy-plate .unit-hp { color:#ffdfb5; font-size:11px; }
 .td-arena.has-pack .enemy-plate { max-width:29cqw; }
 .td-arena .ally-nameplate { top:12px; width:25cqw; }
 .td-arena.is-dummy .ally-nameplate { top:3px; }
}
</style>
