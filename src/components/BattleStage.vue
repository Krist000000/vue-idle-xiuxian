<template>
    <Teleport to="body" :disabled="practice || !controls.cinema">
  <div
    v-if="encounter && encounter.players && encounter.players.length && encounter.enemy"
    class="battle-stage"
    ref="stageRoot"
    :class="[battleView, 'quality-' + playerStore.fxQuality, 'tier-' + encounter.enemy.tier, { 'is-boss': isBossFight, 'is-practice': practice, 'is-playing': playing, 'cinema': !practice && controls.cinema }]"
    :style="{ '--enemy-accent': enemyAccent, '--motion-duration-scale': motionDuration(1) }"
  >

    <!-- 顶部信息条：回合 / 秘境 / 状态 -->
    <div class="stage-header">
      <div class="round-chip">
        <span class="round-chip-label">回合</span>
        <span class="round-chip-num">{{ displayedRound }}</span>
      </div>
      <div class="stage-heading">
        <span class="stage-zone">{{ encounter.zoneName || '秘境' }}</span>
        <span class="stage-dot">·</span>
        <span class="stage-enemy-name">{{ enemyActors.length > 1 ? '杂兵列阵' : encounter.enemy?.name }}</span>
      </div>
      <div class="stage-badges">
        <span v-if="effectBadge" class="effect-badge" :class="effectBadge.cls">{{ effectBadge.text }}</span>
        <span v-if="!encounter.inProgress && !playing && enemiesDefeated" class="result-badge victory">胜利</span>
        <span v-else-if="!encounter.inProgress && !playing" class="result-badge defeat">{{ encounter.players.every(p => p.currentHealth <= 0) ? '败北' : '战斗结束' }}</span>
      </div>
      <!-- 视角切换：俯视演武场 / 圆徽对决 -->
      <div class="view-switch" role="group" aria-label="战斗视角">
        <button
          type="button"
          class="view-switch-btn"
          :class="{ active: battleView === 'arena' }"
          :aria-pressed="battleView === 'arena'"
          @click="setBattleView('arena')"
        >演武场</button>
        <button
          type="button"
          class="view-switch-btn"
          :class="{ active: battleView === 'duel' }"
          :aria-pressed="battleView === 'duel'"
          @click="setBattleView('duel')"
        >对决</button>
      </div>
      <button type="button" class="view-switch-btn sound-switch" :aria-pressed="soundEnabled"
        :aria-label="soundEnabled ? '关闭战斗音效' : '开启战斗音效'" :title="soundEnabled ? '关闭战斗音效' : '开启战斗音效'"
        @click="toggleSound">{{ soundEnabled ? '音效开' : '音效关' }}</button>
    </div>

    <!-- 胜负全屏演出 / 首领登场威压（共用组件，演武场亦可单独预览） -->
    <BattleResultCinematic
      v-if="resultCinematic.show"
      :key="`rc-${resultCinematic.key}`"
      mode="result"
      :type="resultCinematic.type"
      :ultra="isUltraQuality"
    />

    <!-- 战斗舞台：俯视演武场（默认） / 圆徽对决 -->
    <Teleport to="body" :disabled="practice">
      <HeroFinisher v-if="cutIn" :hero-id="cutIn.actor.heroCombat.id" :name="cutIn.actor.name" :portrait="cutIn.actor.castPortrait"
        :skill="cutIn.skill" :ultimate="cutIn.ultimate" :signature="Boolean(cutIn.skill)" :quality="effectiveQuality" :speed="cutIn.speed"
        :remote-target="cutIn.remoteTarget" :target-name="cutIn.targetName" :target-portrait="cutIn.targetPortrait" />
      <UltimatePrelude v-if="ultimatePrelude" :key="ultimatePrelude.key" :hero-id="ultimatePrelude.heroId"
        :name="ultimatePrelude.name" :skill="ultimatePrelude.skill" :speed="ultimatePrelude.speed"
        @playing="ultimatePrelude?.onPlaying()" @done="ultimatePrelude?.onDone()" />
    </Teleport>
    <div class="cast-viewport" :class="{tracking: cameraActor}">
    <div ref="cameraRef" class="cast-camera">
    <div class="battle-field" ref="fieldRef" :class="[beatFrame && `style-${beatFrame.styleId}`, { 'has-pack': enemyActors.length > 1 }]"
      :style="{ '--beat-ms': `${beatFrame?.step || motionDuration(330)}ms` }">
    <BattleResultCinematic
      v-if="entrance && isBossFight"
      :key="`entrance-${sceneKey}`"
      mode="entrance"
      :name="encounter.enemy.name"
      :tier-text="tierText"
    />
    <TopDownStage
      v-if="battleView === 'arena'"
      :encounter="encounter"
      :fx="topDownFx"
      :enemy-actors="enemyActors"
      :enemy-accent="enemyAccent"
      :tier-text="tierText"
      :has-pet-assist="hasPetAssist"
      :frame="beatFrame"
      :quality="effectiveQuality"
      :dynamic-portrait="playerStore.dynamicPortrait"
      :motion-paused="!online"
    />

    <!-- 对决视角：我方三角阵型（底边对敌） vs 敌方大立绘 -->
    <div v-else class="stage-arena">
      <!-- 左侧：三角阵型。尖角朝左后，底边（B/C 连线）朝向敌人 -->
      <div class="team-formation" :class="{ 'is-many': encounter.players.length > 3 }">
        <div class="formation-caption">
          <span class="side-caption-dot"></span>
          <span>我方</span>
          <span class="side-caption-count">{{ encounter.players.length }}</span>
        </div>
        <div
          v-for="(m, mi) in encounter.players"
          :key="m.memberId"
          class="fighter member"
          :data-battle-actor="m.memberId"
          :class="[getMemberClasses(m.memberId), formationClass(mi, encounter.players.length)]"
        >
          <div class="medallion">
            <BattleRing class="medallion-ring" :pct="memberHpPct(m)" :size="104" :stroke="5" gap="right" />
            <div class="avatar-wrap">
               <img v-if="m.portrait || m.avatar" v-show="!duelReady[m.memberId]" :src="m.portrait || m.avatar" class="fighter-avatar" :class="{ 'hero-portrait': m.portrait }" :alt="m.name" decoding="async" />
              <div v-else class="fighter-avatar placeholder">{{ (m.name || '?')[0] }}</div>
              <HeroMotionLayer v-if="duelMotion[m.memberId]" :key="duelMotion[m.memberId].src" :idle-profile="duelMotion[m.memberId]"
                :paused="!online || memberHpPct(m) <= 0" :phase-offset="mi * 1.4" @ready="duelReady[m.memberId] = $event" />
              <!-- 灵宠助战灵光环绕：当前出战队伍有灵宠时显示，2 颗灵光呼吸脉冲 -->
              <div v-if="hasPetAssist" class="pet-aura" aria-hidden="true">
                <span class="pet-aura-orb o1"></span>
                <span class="pet-aura-orb o2"></span>
              </div>
              <div v-if="stunTarget === 'member-' + m.memberId" class="stun-stars">💫</div>
              <div v-if="frozenTarget === 'member-' + m.memberId" class="frozen-overlay"></div>
              <div v-if="burningTargets.includes('member-' + m.memberId)" class="burn-overlay"></div>
              <div v-if="bleedingTargets.includes('member-' + m.memberId)" class="bleed-overlay"></div>
              <div v-if="poisonTargets.includes('member-' + m.memberId)" class="poison-overlay"></div>
              <div v-if="shockedTarget === 'member-' + m.memberId" class="shock-overlay"></div>
               <div v-if="shieldTargets.includes('member-' + m.memberId)" class="shield-overlay"></div>
              <div v-if="healingTargets.includes('member-' + m.memberId)" class="heal-overlay"></div>
              <div v-if="comboShadows.includes(m.memberId)" class="combo-shadow"></div>
            </div>
          </div>
          <div class="fighter-info">
            <div class="fighter-name" :title="m.name">{{ m.name }}</div>
            <div class="hp-text">{{ formatNumber(Math.round(displayMemberHp[m.memberId] !== undefined ? displayMemberHp[m.memberId] : m.currentHealth)) }}/{{ formatNumber(displayMemberMaxHp[m.memberId] > 0 ? displayMemberMaxHp[m.memberId] : m.stats.maxHealth) }}</div>
            <BattleResourceBars :actor-name="m.name" :max-hp="m.stats.maxHealth" :resources="displayResources[m.memberId]" />
          </div>
        </div>
      </div>

      <!-- 中间分隔：战场中轴 -->
      <div class="stage-divider" aria-hidden="true">
        <span class="divider-line"></span>
        <span class="divider-glyph">战</span>
        <span class="divider-line"></span>
      </div>

      <!-- 右侧：敌方大立绘 -->
      <div class="enemy-side" :class="{ 'pack-formation': enemyActors.length > 1 }">
        <div v-for="actor in enemyActors" :key="actor.id" class="fighter enemy" :data-battle-actor="actor.id"
          :class="[getEnemyClasses(actor), actor.entity.packRole]">
          <div class="medallion enemy-medallion">
            <BattleRing
              class="medallion-ring"
              :pct="actor.pct"
              :size="190"
              :stroke="6"
              gap="left"
              :tier="actor.entity.tier || 'normal'"
            />
            <div class="avatar-wrap enemy-avatar-wrap">
              <div
                class="fighter-avatar enemy-avatar"
                :class="{ 'clickable-portrait': isImageUrl(actor.avatar) }"
                @click="openMonsterPortrait(actor)"
              >
                <img
                  v-if="isImageUrl(actor.avatar)"
                  :src="actor.avatar"
                  class="enemy-avatar-img"
                  :alt="actor.entity.name"
                  decoding="async"
                />
                 <span v-else class="enemy-emoji">{{ actor.entity.tier === 'boss' ? '👹' : actor.entity.name[0] }}</span>
              </div>
              <div v-if="stunTarget === actor.id" class="stun-stars">💫</div>
              <div v-if="frozenTarget === actor.id" class="frozen-overlay"></div>
              <div v-if="burningTargets.includes(actor.id)" class="burn-overlay"></div>
              <div v-if="bleedingTargets.includes(actor.id)" class="bleed-overlay"></div>
              <div v-if="poisonTargets.includes(actor.id)" class="poison-overlay"></div>
              <div v-if="shockedTarget === actor.id" class="shock-overlay"></div>
              <div v-if="shieldTargets.includes(actor.id)" class="shield-overlay"></div>
              <div v-if="healingTargets.includes(actor.id)" class="heal-overlay"></div>
              <div v-if="comboShadows.includes(actor.id)" class="combo-shadow"></div>
            </div>
          </div>
          <div class="fighter-info enemy-info">
            <span class="tier-badge" :class="'tier-' + actor.entity.tier">{{ actor.entity.tier === 'elite' ? '精英' : packLabels[actor.entity.packRole] || tierText }}</span>
            <div class="fighter-name enemy-name" :title="actor.entity.name">{{ actor.entity.name }}</div>
            <div class="hp-text enemy-hp-text">{{ formatNumber(Math.round(actor.hp)) }}/{{ formatNumber(actor.max) }}</div>
            <BattleResourceBars :actor-name="actor.entity.name" :max-hp="actor.max" :resources="displayResources[actor.id]" />
          </div>
        </div>
      </div>
    </div>

      <CastSequence v-if="activeCast" :key="activeCast.key" v-bind="activeCast" :sound="soundEnabled"
        :impact-index="beatFrame?.phase==='impact' ? beatFrame.impactIndex : -1" />
      <BattleImpactLayer :frame="beatFrame" :field="fieldRef" :view="battleView" :quality="effectiveQuality" />
      </div>
      </div>
      <div v-if="beatFrame?.beat.ultimate && !beatFrame.cast && beatFrame.phase !== 'rest' && !beatFrame.reduced && effectiveQuality !== 'low'"
        :key="beatFrame.key" class="rage-impact" :class="beatFrame.styleId" aria-hidden="true"
        :style="{ '--ink': beatFrame.style.color, '--duration': `${beatFrame.step}ms` }">
        <i v-for="n in 16" :key="n" :style="{ '--angle': `${n * 22.5}deg` }"></i>
        <b>{{ beatFrame.beat.skillName }}</b>
      </div>
      <strong v-if="encounter.orbDrop && !playing" class="orb-loot">◆ 得珠 · {{ encounter.orbDrop }}</strong>
      <div v-if="chainHud && (beatFrame?.beat.chainIndex || (practice && !playing))" class="chain-readout"
        :class="{ perfect: chainHud.hits === 5 }" :data-step="chainHud.index">
        <div><b :key="chainHud.count">{{ chainHud.hits || chainHud.count }}</b>{{ chainHud.hits ? '连击' : '式' }}<strong>{{ chainHud.name }}</strong></div>
        <div class="chain-line"><i v-for="n in chainHud.size" :key="n" :class="chainHud.slots[n-1]"></i></div>
        <small v-if="chainHud.damage">累计伤害 <em>{{ formatNumber(chainHud.damage) }}</em></small>
      </div>
    </div>
    <div v-if="isBossFight && encounter.inProgress && bossWarning" class="boss-intent" :class="bossWarning.kind">
      <span>首领意图</span><strong>{{ bossWarning.name }}</strong><small>{{ bossWarning.kind === 'strike' ? '下一回合 · 重击' : '下一回合 · 蓄势' }}</small>
    </div>
    <SkillCinematic v-if="!activeCast" :key="sceneKey" :event="spotlight" embedded />
    <RageBar :players="encounter.players" :resources="displayResources" :playing="playing" :online="online"
      :practice="practice" :simple="effectiveQuality === 'low'" @ultimate="emit('ultimate', $event)" />

    <div v-if="!practice && encounter.players.some(player => player.heroCombat)" class="resource-legend">
      <span class="shield-key">盾 · 先吸收伤害</span>
      <span class="spirit-key">普攻回灵 · {{ encounter.players.filter(p=>p.heroCombat).map(p=>`${p.name}+${basicSpirit(p)}`).join(' / ') }}</span>
    </div>

    <!-- 实时日志（最多3条） -->
    <div class="battle-log-zone">
      <div class="battle-action-strip" :style="{ '--action-color': beatFrame?.style.color }">
        <span class="action-seal">{{ beatFrame?.style.seal || '戰' }}</span>
        <span class="action-source">{{ beatFrame?.beat.attacker || '战斗纪要' }}</span>
        <strong>{{ beatFrame?.beat.skillName || (beatFrame?.beat.kind === 'hit' ? '普攻' : beatFrame?.beat.kind === 'shield' ? '结盾' : beatFrame?.beat.kind === 'heal' ? '调息' : '临阵') }}</strong>
        <span v-if="beatFrame?.beat.defender && beatFrame.beat.defenderId !== beatFrame.beat.attackerId" class="action-target">› {{ beatFrame.beat.events.length > 1 ? '多名队友' : beatFrame.beat.defender }}</span>
      </div>
      <nav v-if="!practice" class="field-tools" aria-label="战斗控制">
        <button @click="controls.aim = controls.aim === '自动' ? '残血' : controls.aim === '残血' ? '后排' : '自动'">{{ controls.aim }}集火</button>
        <button @click="controls.speed = controls.speed === 1 ? 1.5 : controls.speed === 1.5 ? 2 : 1">{{ controls.speed }}×</button>
        <button :aria-pressed="controls.simple" @click="controls.simple = !controls.simple">简效</button>
        <button :aria-pressed="statsOpen" @click="statsOpen = !statsOpen">统计</button>
        <button @click="showFullLog = true">战报</button>
        <button @click="controls.cinema = !controls.cinema">{{ controls.cinema ? '退出' : '沉浸' }}</button>
      </nav>
      <div v-if="statsOpen" class="battle-report">
        <details v-for="p in encounter.players" :key="p.memberId">
          <summary>{{ p.name }}　伤 {{ formatNumber(stats(p).playerDamage || 0) }} · 疗 {{ formatNumber(stats(p).playerHeal || 0) }} · 盾 {{ formatNumber(stats(p).shieldAbsorbed || 0) }}</summary>
          峰值 {{ stats(p).peak || 0 }} · 格挡 {{ stats(p).blocks || 0 }} · 防反伤害 {{ stats(p).retaliation || 0 }} · 眩晕 {{ stats(p).stunCount || 0 }} · 追击珠 {{ stats(p).proc || 0 }}
          <div v-for="(value,name) in stats(p).skills" :key="name">{{ name }}　{{ formatNumber(value) }}　{{ Math.round(value * 100 / (stats(p).playerDamage || 1)) }}%</div>
        </details>
      </div>
      <div v-if="!practice" class="battle-log-header">
        <span class="battle-log-title"><i class="log-live-dot"></i>实时战报</span>
        <button v-if="!practice" class="view-full-log-btn" @click="showFullLog = true">完整战斗记录</button>
      </div>
      <div v-if="!practice" class="battle-log-list">
        <TransitionGroup :css="!practice" name="log-fade" tag="div" class="battle-log-list-inner">
          <div
            v-for="(log, idx) in battleLogDisplay"
            :key="log.id"
            class="battle-log-item"
            :class="[log.type, { 'is-fading': idx === 0 && (props.encounter?.combatLog?.length || 0) > 3 }]"
          >
          <img v-if="log.avatar" :src="log.avatar" class="battle-log-avatar" loading="lazy" decoding="async" />
          <span class="battle-log-text">{{ log.text }}</span>
        </div>
        </TransitionGroup>
      </div>
    </div>

    <!-- 实时战斗日志弹窗（旧版 logs 系统，按场次累积；含时间戳/类型彩色/清空按钮） -->
    <teleport to="body">
      <div v-if="showFullLog" class="battle-log-modal" @click.self="showFullLog = false">
        <div class="battle-log-modal-content">
          <div class="modal-header">
            <span class="modal-title">📜 战斗记录</span>
            <div class="modal-actions">
              <button class="btn-clear-log" @click="clearRealtimeLog" title="清空当前日志">清空日志</button>
              <button class="close-btn" @click="showFullLog = false">×</button>
            </div>
          </div>
          <div class="battle-log-modal-body" ref="fullLogBody">
            <div v-if="!realtimeLogEntries.length" class="empty-log-tip">当前没有战斗记录，开始战斗后会逐回合记录实际行动与结算。</div>
            <div
              v-for="log in realtimeLogEntries"
              :key="log.id"
              class="rt-log-item"
              :class="log.type"
            >
              <span class="rt-log-time">{{ log.time }}</span>
              <span v-if="log.avatar" class="rt-log-avatar-wrap">
                <img :src="log.avatar" class="rt-log-avatar" loading="lazy" decoding="async" />
              </span>
              <span v-else class="rt-log-bullet" :class="log.type">•</span>
              <span class="rt-log-text">
                <template v-if="log.text">{{ log.text }}</template>
                <template v-if="log.parts && log.parts.length">
                  <span
                    v-for="(part, pi) in log.parts"
                    :key="pi"
                    class="rt-log-part"
                    :class="{ 'has-icon': !!part.icon }"
                  >
                    <img v-if="part.icon" :src="part.icon" class="rt-log-part-icon" loading="lazy" decoding="async" />
                    <span v-if="part.text">{{ part.text }}</span>
                  </span>
                </template>
                <span v-if="log.detail" class="rt-log-detail"> ({{ log.detail }})</span>
              </span>
            </div>
          </div>
          <button
            v-if="showScrollToBottomBtn"
            class="scroll-to-bottom-btn"
            title="回到最新日志"
            @click="scrollFullLogToBottom"
          >↓</button>
        </div>
      </div>
    </teleport>

    <!-- 怪物立绘弹窗 -->
    <teleport to="body">
      <div v-if="showMonsterPortrait" class="monster-portrait-modal" @click.self="showMonsterPortrait = false">
        <div class="monster-portrait-content">
          <div class="modal-header">
            <span>{{ monsterPortraitName }}</span>
            <button class="close-btn" @click="showMonsterPortrait = false">×</button>
          </div>
          <div class="monster-portrait-body">
            <img :src="monsterPortraitUrl" class="monster-portrait-img" :alt="monsterPortraitName" decoding="async" />
          </div>
        </div>
      </div>
    </teleport>
  </div>
  </Teleport>
</template>

<script setup>
import { ref, reactive, shallowRef, watch, onUnmounted, computed, nextTick } from 'vue'
import { useIdleSystem } from '../composables/useIdleSystem.js'
import { usePlayerStore } from '../stores/player.js'
import { getMonsterAvatarSync, monsterManifestVersion } from '../plugins/monsters'
import { formatNumber } from '../utils/formatNumber.js'
import SkillCinematic from './SkillCinematic.vue'
import BattleRing from './BattleRing.vue'
import BattleResourceBars from './BattleResourceBars.vue'
import TopDownStage from './TopDownStage.vue'
import HeroMotionLayer from './HeroMotionLayer.vue'
import { getHeroMotionProfile } from '../plugins/heroMotion.js'
import CastSequence from './CastSequence.vue'
import { castArt, castConfig, warmCast, hitEffect, SKILL_MOTION_SCALE } from '../plugins/skillCasts.js'
import HeroFinisher from './HeroFinisher.vue'
import UltimatePrelude from './UltimatePrelude.vue'
import { CAST_INTRO_MS, CAST_ZOOM_MS, CAST_RETURN_MS, ULTIMATE_PRELUDE_MS, ULTIMATE_PRELUDE_LOAD_MS, ULTIMATE_HOLD_MS } from '../plugins/battlePresentation.js'
import RageBar from './RageBar.vue'
import BattleImpactLayer from './BattleImpactLayer.vue'
import BattleResultCinematic from './BattleResultCinematic.vue'
import { useBattleView } from '../composables/useBattleView.js'
import { useBattleSound } from '../composables/useBattleSound.js'
import { battleStyles, getBattleStyle, getBattleTiming, makeBattleBeats, chainCadence, schoolEffects } from '../plugins/battlePresentation.js'
import { meleePlan } from '../plugins/meleeChoreo.js'
import { playFxAt, playMeleeChoreo, warmBattleFx } from '../effects/meleeFx.js'
import { SWORD_IMPACT } from '../plugins/swordMotion.js'
import { motionDuration } from '../plugins/motionSpeed.js'
import { isMeleeBeat } from '../plugins/meleeMotion.js'
import { basicSpirit, snapshotBattleResources } from '../plugins/battleResources.js'
import { atLeast, normalizeFxQuality } from '../effects/quality.js'

const emit = defineEmits(['playback-end','ultimate'])
const props = defineProps({
  encounter: { type: Object, default: null },
  practice: { type: Boolean, default: false }
})

const playerStore = usePlayerStore()
import { battleControls as controls } from '../plugins/battleControls.js'
const statsOpen = ref(false)
const stageRoot=ref(null)
defineExpose({stageRoot})
const effectiveQuality=computed(()=>controls.simple && !props.practice?'low':playerStore.fxQuality)
const stats = p => props.encounter.combatStats?.[p.memberId] || {}
// 灵宠助战标识：当前出战队伍有灵宠时，给所有队员头像旁加灵光环绕
// 灵宠非独立队员（属性合并到角色），通过此视觉装饰让玩家感知灵宠助战
const hasPetAssist = computed(() => !!playerStore.activePet)
// BOSS 战判断：仅 BOSS 战触发重特效（胜负演出/暴击刀光/高伤冲击）
// 小怪战保持朴素，避免过分占用系统资源导致卡顿或设备过热
// 判定依据：enemy.tier === 'boss'（手动 BOSS 挑战 / 挂机 BOSS 出现都会标记 tier='boss'）
const isBossFight = computed(() => props.encounter?.enemy?.tier === 'boss')
const isUltraQuality = computed(() => normalizeFxQuality(playerStore.fxQuality) === 'ultra')

// 全文弹窗使用当前回合引擎逐事件写入的记录，不再混入旧版随机战斗叙事。
const { idleCombatLog, clearIdleLogs } = useIdleSystem()

const fieldRef = ref(null)
const cameraRef = ref(null)
const cameraActor = ref(null)
const cutIn = ref(null)
const ultimatePrelude = ref(null)
let cameraFrame
function stopCamera(duration = 0) {
  cancelAnimationFrame(cameraFrame)
  cameraActor.value = null
  if (!cameraRef.value) return
  cameraRef.value.style.transition = duration ? `transform ${duration}ms ease-out` : ''
  cameraRef.value.style.transform = ''
}
function trackActor(id, duration, targets = []) {
  const camera = cameraRef.value
  const locate = actor => {
    const unit = camera?.querySelector(`[data-battle-actor="${CSS.escape(String(actor))}"]`)
    return unit?.querySelector('.unit-art, .medallion') || unit
  }
  const art = locate(id)
  if (!art) return
  cancelAnimationFrame(cameraFrame)
  const group = [...new Set(targets)].filter(key => key !== id).map(locate).filter(Boolean)
  cameraActor.value = id
  camera.style.transition = 'none'
  const start = performance.now()
  let x, y, last = start
  function follow(now) {
    if (!camera.isConnected || cameraActor.value !== id) return
    const bounds = camera.getBoundingClientRect(), rect = art.getBoundingClientRect()
    if (bounds.width && bounds.height) {
      let u = (rect.left + rect.width / 2 - bounds.left) / bounds.width
      let v = (rect.top + rect.height * .45 - bounds.top) / bounds.height
      let limit = 1.62
      if (group.length) {
        // Reserve space around the whole volley, including the final impact.
        const boxes = [rect, ...group.map(el => el.getBoundingClientRect())]
        const left = Math.min(...boxes.map(r => r.left)), right = Math.max(...boxes.map(r => r.right))
        const top = Math.min(...boxes.map(r => r.top)), bottom = Math.max(...boxes.map(r => r.bottom))
        u = ((left + right) / 2 - bounds.left) / bounds.width
        v = ((top + bottom) / 2 - bounds.top) / bounds.height
        limit = Math.max(1, Math.min(1.4, bounds.width * .90 / (right-left), bounds.height * .84 / (bottom-top)))
      }
      const blend = 1 - Math.exp(-(now-last)/80)
      x = x == null ? u : x + (u-x)*blend
      y = y == null ? v : y + (v-y)*blend
      const zoom = 1 + (limit - 1) * (1 - Math.max(0,1-(now-start)/duration)**3)
      const shift = n => Math.min(0,Math.max(1-zoom,.5-n*zoom))*100
      camera.style.transform = `translate(${shift(x)}%,${shift(y)}%) scale(${zoom})`
    }
    last = now
    cameraFrame = requestAnimationFrame(follow)
  }
  follow(start)
}
const { battleView: preferredView, setBattleView: setPreferredView } = useBattleView()
const practiceView = ref('arena')
const battleView = computed(() => props.practice ? practiceView.value : preferredView.value)
const duelReady = reactive({})
const duelMotion = computed(() => playerStore.dynamicPortrait ? Object.fromEntries(
  props.encounter.players.map(m => [m.memberId, getHeroMotionProfile(m.arenaSprite)])
) : {})
function setBattleView(view) {
  if (props.practice) practiceView.value = view
  else setPreferredView(view)
}
const { enabled: soundEnabled, toggle: toggleSound, unlock: unlockSound, play: playSound, score } = useBattleSound()

// 动画状态
const activeAttacker = ref('')
const activeDefender = ref('')
const hurtLevel = ref('')
// 事件序号：俯视演武场用它强制重启攻击弧光 / 飘字动画
const eventSeq = ref(0)
const stunTarget = ref('')
const frozenTarget = ref('')
const burningTargets = reactive([])
const bleedingTargets = reactive([])
const poisonTargets = reactive([])
const shockedTarget = ref('')
const shieldTargets = reactive([])
const healingTargets = reactive([])
const dodgeTarget = ref(null)
const effectBadge = ref(null)
const comboShadows = reactive([])
const beatFrame = ref(null)
const activeCast = shallowRef(null)
const spotlight = ref(null)
const playing = ref(false)
onUnmounted(score(()=>isBossFight.value,()=>playing.value && effectiveQuality.value!=='low'))
const displayedRound = ref(0)
const sceneKey = ref(0)
const entrance = ref(false)
const online = ref(navigator.onLine)
let entranceTimer
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
function warmSkills(players, beats) {
  if (motionPreference.matches || document.hidden || (controls.simple && !props.practice)) return
  const names = []
  for (const player of players || []) {
    const heroId = player.heroCombat?.id
    if (!heroId) continue
    const skills = beats ? beats.filter(b => b.attackerId === player.memberId)
      : player.heroCombat.actives.slice(0, 2).map(s => ({ skillName: s.name, skillId: s.id, element: s.effect?.school, kind: s.category === 'attack' ? 'hit' : s.category }))
    for (const beat of skills) {
      if (beat.skillId && (beat.ultimate || beat.skillId.startsWith(heroId + ':'))) {
        const cast = castConfig(beat.skillId)
        if (cast) { warmCast(cast.art); continue }
      }
      if (effectiveQuality.value === 'low') continue
      if (isMeleeBeat(beat, heroId)) {
        names.push(...meleePlan({ heroId, skillName: beat.skillName }).fx.map(f => f.name))
      } else names.push(...schoolEffects(heroId, beat))
    }
  }
  return warmBattleFx(names.slice(0, 16))
}
const chainHud = ref(null)
function registerChain(beat) {
  if (!beat.chainIndex) return
  let chain = chainHud.value
  if (!chain || chain.id !== beat.attackerId) {
    chain = chainHud.value = { id: beat.attackerId, damage: 0, hits: 0, count: 0, slots: [] }
  }
  if (chain.slots[beat.chainIndex - 1]) return
  chain.count++
  chain.slots[beat.chainIndex - 1] = beat.isDodged ? 'miss' : 'landed'
  if (beat.kind === 'hit') {
    chain.hits = beat.isDodged ? 0 : chain.hits + 1
    chain.damage += Math.max(0, beat.hpLost ?? beat.damage ?? 0)
  }
  chain.name = beat.skillName
  chain.size = beat.chainSize
  chain.index = beat.chainIndex
}

// 正向展示血量：血条绑定这些显示血量，而非实体实时血量
// 回合开始时设为实体当前血量（上回合结束值），showEvent 中按事件快照逐步推进
// 这样血量会随攻击动画逐步扣除，而非一回合瞬间跳到终值
const displayEnemyHp = ref(null)
const displayEnemyMaxHp = ref(0)
const displayMemberHp = reactive({})  // { memberId: hp }
const displayMemberMaxHp = reactive({})  // { memberId: maxHp }
const displayResources = shallowRef({})

// 胜负全屏演出：战斗结束时触发（胜利金光斜射/败北暗化 vignette + 大字砸下）
// resultKey 用作 :key 强制重建 DOM 让 CSS 动画可靠重启（与 BossKillCinematic 同模式）
const resultCinematic = ref({ show: false, type: '', key: 0 })
let resultHideTimer = null
let lastResultScene = -1

// 日志
const showFullLog = ref(false)

// 怪物立绘弹窗
const showMonsterPortrait = ref(false)
const monsterPortraitUrl = ref('')
const monsterPortraitName = ref('')

function openMonsterPortrait(actor) {
  const portrait = actor.portrait || actor.avatar
  if (isImageUrl(portrait)) {
    monsterPortraitUrl.value = portrait
    monsterPortraitName.value = actor.entity.name || '怪物'
    showMonsterPortrait.value = true
  }
}

// 判断字符串是否为图片 URL（支持 http/https、绝对路径 /xxx、相对路径 ./xxx / ../xxx）
// 因 vite.config.js 配置 base: './'，怪物立绘 URL 形如 ./monsters/xxx.jpg
// 旧版仅接受 http 或 / 开头，导致 ./monsters/... 全部被识别为 emoji 而无法显示
function isImageUrl(str) {
  if (!str) return false
  if (str.startsWith('http://') || str.startsWith('https://')) return true
  if (str.startsWith('/')) return true
  if (str.startsWith('./') || str.startsWith('../')) return true
  // 不以路径开头但包含图片扩展名，也认为是 URL
  return /\.(jpg|jpeg|png|webp|gif|svg|ico|avif)$/i.test(str)
}

const packLabels = { front: '前卫', flank: '侧袭', rear: '后阵' }
const enemyActors = computed(() => {
  void monsterManifestVersion.value
  return (props.encounter?.enemies || [props.encounter?.enemy]).filter(Boolean).map(entity => {
    const id = entity.memberId ?? 'enemy'
    const hp = (id === 'enemy' ? displayEnemyHp.value : displayMemberHp[id]) ?? entity.currentHealth
    const max = entity.stats.maxHealth || 1
    const avatar = props.practice ? entity.arena : entity.isCharacterBoss ? entity.avatar || entity.portrait : getMonsterAvatarSync(entity.name, 'thumbnail')
    const portrait = props.practice ? entity.arena : entity.isCharacterBoss ? entity.portrait || entity.avatar : getMonsterAvatarSync(entity.name, 'full')
    return { id, entity, hp, max, pct: Math.min(100, Math.max(0, hp / max * 100)), avatar, portrait }
  })
})
const enemiesDefeated = computed(() => enemyActors.value.every(actor => actor.entity.currentHealth <= 0))
const shownIntent = shallowRef(null)
const bossWarning = computed(() => shownIntent.value?.kind !== 'normal' ? shownIntent.value : null)

// 实时显示：最多3条，来自 encounter.combatLog 字符串数组
function logType(text) {
  if (text.startsWith('——')) return 'separator'
  if (text.startsWith('💚')) return 'vampire'
  if (text.startsWith('⚔️') || text.startsWith('🔥')) return 'combat'
  if (text.startsWith('💨')) return 'dodge'
  if (text.startsWith('✨')) return 'crit'
  if (text.startsWith('🛡️')) return 'shield'
  if (text.startsWith('💥')) return 'counter'
  return 'combat'
}
const battleLogDisplay = computed(() => {
  const log = props.encounter?.combatLog || []
  return log.slice(-3).map((t, i) => ({ id: (props.encounter?.round || 0) + '-' + i, type: logType(t), text: t }))
})

// 全文仅展示回合引擎记录的实际行动，不混入旧版随机叙事、奖励文案或旧角色设定。
// 限制渲染最后 50 条，避免长时间挂机产生过多 DOM 节点。
const realtimeLogEntries = computed(() => {
  const arr = idleCombatLog.value || []
  const MAX_RENDER = 50
  const sliced = arr.length > MAX_RENDER ? arr.slice(-MAX_RENDER) : arr
  // 当前完整战斗记录以字符串形式存储，包装成弹窗统一结构。
  if (sliced.length && typeof sliced[0] === 'string') {
    return sliced.map(t => ({ time: '', text: t, type: logType(t), parts: null, avatar: null, detail: null }))
  }
  return sliced
})

// 清空战斗记录与会话日志。
function clearRealtimeLog() {
  if (typeof clearIdleLogs === 'function') clearIdleLogs()
}

// 实时战斗日志弹窗自动滚动到底部：打开瞬间定位到最新一条。
// 新日志到达时仅当用户已在底部附近（未向上翻看历史）才自动滚动，
// 避免用户回看历史日志时被新日志强制拉回底部。
const fullLogBody = ref(null)
// 悬浮「回到底部」按钮：向上翻看日志时出现，回到最下方时消失
const showScrollToBottomBtn = ref(false)
// 用户是否在底部附近（距底 < 80px 视为贴底）
function isUserNearBottom() {
  const el = fullLogBody.value
  if (!el) return true
  return el.scrollHeight - el.scrollTop - el.clientHeight < 80
}
// 滚动事件：根据距底距离切换悬浮按钮显隐
function handleLogScroll() {
  showScrollToBottomBtn.value = !isUserNearBottom()
}
function scrollFullLogToBottom() {
  nextTick(() => {
    const el = fullLogBody.value
    if (el) el.scrollTop = el.scrollHeight
    showScrollToBottomBtn.value = false
  })
}
// 弹窗开关：打开时挂载滚动监听并定位到底部；关闭时卸载监听并重置按钮
watch(() => showFullLog.value, (v) => {
  const el = fullLogBody.value
  if (v) {
    scrollFullLogToBottom()
    nextTick(() => {
      const el2 = fullLogBody.value
      if (el2) el2.addEventListener('scroll', handleLogScroll, { passive: true })
    })
  } else if (el) {
    el.removeEventListener('scroll', handleLogScroll)
    showScrollToBottomBtn.value = false
  }
})
watch(() => realtimeLogEntries.value.length, () => {
  if (showFullLog.value && isUserNearBottom()) scrollFullLogToBottom()
})
onUnmounted(() => {
  const el = fullLogBody.value
  if (el) el.removeEventListener('scroll', handleLogScroll)
})

const tierText = computed(() => {
  const t = props.encounter?.enemy?.tier
  if (t === 'boss') return 'BOSS'
  if (t === 'elite') return '精英'
  return '普通'
})
// 敌方品阶强调色：BOSS 赤金、精英 紫、普通 青蓝。用于战斗舞台的氛围光与描边
const enemyAccent = computed(() => {
  const t = props.encounter?.enemy?.tier
  if (t === 'boss') return '#e0756b'
  if (t === 'elite') return '#b18cff'
  return '#7fb6e8'
})

let playback = 0
let waitTimer
let releaseWait
let meleeAbort
const waitBeat = ms => new Promise(resolve => {
  releaseWait = resolve
  waitTimer = setTimeout(() => { releaseWait = null; resolve() }, ms)
})

function playPrelude(prelude, name, speed) {
  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(waitTimer)
      releaseWait = null
      ultimatePrelude.value = null
      resolve()
    }
    const onPlaying = () => {
      clearTimeout(waitTimer)
      waitTimer = setTimeout(finish, ULTIMATE_PRELUDE_MS / speed)
    }
    releaseWait = finish
    waitTimer = setTimeout(finish, ULTIMATE_PRELUDE_LOAD_MS)
    ultimatePrelude.value = { ...prelude, name, speed, onPlaying, onDone: finish, key: ++eventSeq.value }
  })
}

function cancelPlayback() {
  activeCast.value = null
  cutIn.value = null
  ultimatePrelude.value = null
  stopCamera()
  playback++
  clearTimeout(waitTimer)
  releaseWait?.()
  releaseWait = null
  meleeAbort?.abort()
  meleeAbort = null
  clearTimeout(hitStopTimer)
  fieldRef.value?.classList.remove('is-hitstop')
  chainHud.value = null
  playing.value = false
  beatFrame.value = null
  spotlight.value = null
  clearTransient()
}

function clearTransient() {
  activeAttacker.value = activeDefender.value = hurtLevel.value = ''
  stunTarget.value = ''
  dodgeTarget.value = null
  poisonTargets.length = burningTargets.length = healingTargets.length = comboShadows.length = shieldTargets.length = 0
  effectBadge.value = null
}

function syncHp(hp) {
  if (!hp) return
  if (Number.isFinite(hp.enemy)) displayEnemyHp.value = Math.max(0, hp.enemy)
  for (const p of props.encounter?.players || []) {
    if (Number.isFinite(hp[p.memberId])) displayMemberHp[p.memberId] = Math.max(0, hp[p.memberId])
  }
  for (const enemy of props.encounter?.enemies || []) {
    if (enemy.memberId && Number.isFinite(hp[enemy.memberId])) displayMemberHp[enemy.memberId] = Math.max(0, hp[enemy.memberId])
  }
}

function syncPacket(hp, resources) {
  syncHp(hp)
  if (resources) displayResources.value = resources
}

function applyImpact(beat) {
  const marks = []
  const mark = (id, lead, value, tone) => marks.push({ id, lead, value, tone })
  const target = id => enemyActors.value.some(actor => actor.id === id) ? id : `member-${id}`
  for (const event of beat.events) {
    syncPacket({ [event.attackerId]: event.attackerHP, [event.defenderId]: event.defenderHP }, event.resources)
    if (event.spiritGain) mark(event.attackerId,'灵力',`+${event.spiritGain}`,'spirit')
    if (event.kind === 'heal') {
      mark(event.defenderId, '回春', `+${formatNumber(event.amount)}`, 'heal')
      healingTargets.push(target(event.defenderId))
    } else if (event.kind === 'shield') {
      mark(event.defenderId, '护盾', `+${formatNumber(event.amount)}`, 'shield')
      shieldTargets.push(target(event.defenderId))
    } else if (event.isDodged) {
      dodgeTarget.value = event.defenderId
      mark(event.defenderId, '', '闪避', 'dodge')
    } else {
      const loss = event.hpLost ?? event.damage
      if (loss > 0) mark(event.defenderId, event.isCrit ? '暴击' : event.kind === 'dot' ? '持续' : beat.isCombo ? '连击' : '', `−${formatNumber(loss)}`, event.isCrit ? 'crit' : event.kind === 'dot' ? 'dot' : beat.isCombo ? 'combo' : 'hit')
      if (event.shieldAbsorbed > 0) {
        mark(event.defenderId, '挡下', formatNumber(event.shieldAbsorbed), 'shield')
        shieldTargets.push(target(event.defenderId))
      }
      if (event.recovered > 0) mark(event.attackerId, '吸血', `+${formatNumber(event.recovered)}`, 'heal')
      if (event.isStun) stunTarget.value = target(event.defenderId)
      if (event.skillName==='毒蚀') poisonTargets.push(target(event.defenderId))
      if (event.kind === 'dot' && event.skillName?.includes('灼烧')) burningTargets.push(target(event.defenderId))
    }
  }
  if (beat.damage > 0 && beat.kind !== 'dot' && beat.kind !== 'followup') {
    activeDefender.value = target(beat.defenderId)
    hurtLevel.value = beat.isCrit || beat.damage / Math.max(1, beat.defenderMaxHP) >= .25 ? 'strong' : 'mild'
  }
  if (beat.isCombo && !beat.isDodged) comboShadows.push(beat.attackerId)
  const status = beat.isDodged ? ['闪避', 'dodge'] : beat.isCrit ? ['暴击', 'crit'] : beat.isStun ? ['眩晕', 'stun'] : beat.shieldAbsorbed > 0 ? ['护盾吸收', 'shield'] : beat.isCombo ? ['连击', 'combo'] : beat.skillName?.includes('反击') ? ['反击', 'counter'] : null
  if (status) effectBadge.value = { text: status[0], cls: `badge-${status[1]}` }
  return marks
}

// ===== 打击层特效（开源 pixelfx 代码特效 + GSAP 震屏，src/effects 懒加载）=====
// high 画质 + 非减弱动画 + 页面可见时触发；普攻 1.1s / 暴击 2s 节流防挂机高频堆叠。
// 技能命中的大演出由 SkillCinematic 负责，这里只补打击瞬间：impacts 命中特效 + 分级震屏 + 顿帧
let hitStopTimer
function playBeatImpactFx(beat, style) {
  if (!atLeast(playerStore.fxQuality, 'high') || motionPreference.matches || document.hidden) return
  const field = fieldRef.value
  if (!field) return
  const token = playback
  // 直连子模块（不走 effects 门面）：未用到的特效库不进构建产物
  import('../effects/impactFx.js').then(({ impactFxAllowed, impactHitStop, impactShakeLevel, playImpactFx }) => {
    const fieldEl = fieldRef.value
    if (!fieldEl || token !== playback || document.hidden) return
    // 顿帧：暴击/重击瞬间冻结场内 CSS 动画（pixelfx 画布走 rAF 不受影响），制造命中停顿
    const stop = impactHitStop(beat)
    if (stop > 0) {
      fieldEl.classList.add('is-hitstop')
      clearTimeout(hitStopTimer)
      hitStopTimer = setTimeout(() => fieldEl.classList.remove('is-hitstop'), stop)
    }
    const allowed = impactFxAllowed(beat)
    if (!allowed) return
    const level = impactShakeLevel(beat)
    if (level) {
      import('../effects/juice.js').then(j => {
        if (fieldRef.value && token === playback) j.shake(fieldRef.value, level).catch(() => {})
      }).catch(() => {})
    }
    if (beat.kind === 'dot' || beat.kind === 'followup') return
    const id = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(beat.defenderId) : beat.defenderId
    const el = fieldEl.querySelector(`[data-battle-actor="${id}"]`)
    if (el) playImpactFx(fieldEl, el, beat, { color: style?.color })
  }).catch(() => {})
}

// 远程招式、治疗与护盾按职业落在实际目标上。
function playSchoolFx(beat, heroId, signal, melee = false) {
  const field = fieldRef.value
  if (!field || beat.isDodged) return
  const override = hitEffect(beat.skillId)
  const sheets = override !== 'auto' ? [override] : melee ? [] : [...schoolEffects(heroId, beat)]
  // 直击给实际连入的属性铺底；回响、飞剑等仍由独立追击事件播放。
  const layered = atLeast(effectiveQuality.value,'high') && beat.kind==='hit' && beat.linkedOrbs?.length
  if (layered) {
    const names = beat.linkedOrbs
    if (names.some(n=>['灼炎','燎原','薪火不灭'].includes(n))) sheets.push('flames')
    if (names.some(n=>['流毒','淬毒','万毒'].includes(n))) sheets.push('cloud')
    if (names.some(n=>n.startsWith('应·'))) sheets.push('hexagram')
    if (names.some(n=>['破甲','锋芒'].includes(n))) sheets.push('groundCrack')
  }
  if (!sheets.length) return
  const targets = new Set(beat.events.map(event => String(event.defenderId)))
  const bounds = field.getBoundingClientRect()
  const scale = bounds.width / field.offsetWidth || 1
  for (const unit of field.querySelectorAll('[data-battle-actor]')) {
    if (!targets.has(unit.dataset.battleActor)) continue
    const rect = unit.querySelector('.unit-art, .medallion')?.getBoundingClientRect()
    if (!rect?.width) continue
    const point = { x: (rect.left - bounds.left + rect.width / 2)/scale, y: (rect.top - bounds.top + rect.height * .46)/scale }
    const size = Math.min(bounds.width * .46, rect.width * 1.55) / scale * (beat.ultimate ? 1.48 : beat.kind === 'dot' || !beat.skillName ? .62 : 1)
    const styles = [...new Set(sheets)].slice(0,4)
    styles.forEach((name, i) => {
      if (i && targets.size > 1 && playerStore.fxQuality === 'medium') return
      const speed = beat.skillId ? (props.encounter.presentation.speed || 1) / SKILL_MOTION_SCALE : 1
      const ground = ['hexagram','groundCrack'].includes(name)
      const high = ['flames','lightning','cloud'].includes(name)
      const pos = {x:point.x + (i && high ? size*.12 : 0), y:point.y + size*(ground ? .23 : high ? -.16 : 0)}
      playFxAt(field, name, pos, { size:size*(ground ? 1.42 : i ? .86 : 1), speed, delay: i * 65 / speed, signal }).catch(() => {})
    })
  }
}

let previousPacket
watch(() => props.encounter?.enemy, enemy => {
  cancelPlayback()
  warmSkills(props.encounter?.players)
  previousPacket = null
  shownIntent.value = null
  sceneKey.value++
  clearTimeout(resultHideTimer)
  clearTimeout(entranceTimer)
  entrance.value = enemy?.tier === 'boss' && props.encounter?.inProgress && !props.encounter?.round && !document.hidden && !motionPreference.matches && atLeast(playerStore.fxQuality, 'medium')
  if (entrance.value) {
    entranceTimer = setTimeout(() => { entrance.value = false }, motionDuration(1300))
    // 首领登场威压：战斗区整体震动（high 档以上）
    if (atLeast(playerStore.fxQuality, 'high') && !motionPreference.matches) {
      import('../effects/juice.js').then(j => {
        if (fieldRef.value) j.shake(fieldRef.value, { intensity: 6, duration: 0.5 }).catch(() => {})
      }).catch(() => {})
    }
  }
  resultCinematic.value.show = false
  displayedRound.value = props.encounter?.round || 0
  const actors = [...(props.encounter?.players || []), ...(props.encounter?.enemies || (enemy ? [enemy] : []))]
  displayResources.value = snapshotBattleResources(actors)
  displayEnemyMaxHp.value = enemy?.stats?.maxHealth || 0
  displayEnemyHp.value = enemy?.currentHealth ?? null
  for (const key in displayMemberHp) delete displayMemberHp[key]
  for (const key in displayMemberMaxHp) delete displayMemberMaxHp[key]
  for (const actor of props.encounter?.players || []) {
    displayMemberHp[actor.memberId] = actor.currentHealth
    displayMemberMaxHp[actor.memberId] = actor.stats.maxHealth
  }
  for (const actor of props.encounter?.enemies || []) {
    if (actor.memberId) displayMemberHp[actor.memberId] = actor.currentHealth
  }
}, { immediate: true, flush: 'sync' })

watch(() => props.encounter?.presentation, async (packet, prior) => {
  if (!packet) { previousPacket = null; return }
  if (playing.value && prior) syncPacket(prior.hp, prior.resources)
  cancelPlayback()
  previousPacket = packet
  displayedRound.value = packet.round
  if ((prior === undefined && performance.now() - packet.createdAt > (packet.idleSpeed ? 500 : 200)) || document.hidden || navigator.onLine === false) {
    syncPacket(packet.hp, packet.resources)
    shownIntent.value = packet.nextBossIntent
    emit('playback-end', packet)
    return
  }
  syncPacket(packet.startHp, packet.startResources)
  const token = playback
  const beats = makeBattleBeats(packet.events)
  const reduced = motionPreference.matches
  const quality = effectiveQuality.value
  const simple = reduced || quality === 'low'
  const speed = packet.speed || (props.practice ? 1 : controls.speed)
  const casts = reduced || (controls.simple && !props.practice) ? {} : packet.casts || {}
  const preludes = reduced || (controls.simple && !props.practice) ? {} : packet.preludes || {}
  const shots = simple ? [] : (packet.shots || []).filter(shot => !casts[shot.start] && !preludes[shot.start])
  for (const cast of Object.values(casts)) warmCast(cast.art)
  const idleSteps = (!simple || Object.keys(casts).length > 0) && packet.idleSteps
  const cadence = idleSteps || chainCadence(beats, props.encounter.enemy.tier, packet.finished, simple)
  if (cadence) entrance.value = false
  const controller = new AbortController()
  meleeAbort = controller
  playing.value = true
  await nextTick()
  if (token !== playback) return
  const loading = !simple && warmSkills(props.encounter.players, beats)
  if (idleSteps && packet.round === 1) await waitBeat(340 / speed)
  if (loading && props.practice && cadence) await Promise.race([loading, new Promise(resolve => setTimeout(resolve, 420))])
  if (token !== playback) return
  const { step, windup } = getBattleTiming(quality, props.encounter.enemy.tier, beats.length, reduced, packet.finished)
  let featured = false
  const start = performance.now()
  let elapsed = 0
  for (const [index, beat] of beats.entries()) {
    clearTransient()
    const actor = props.encounter.players.find(p => p.memberId === beat.attackerId)
    if (actor && preludes[index]) {
      beatFrame.value = null
      spotlight.value = null
      chainHud.value = null
      await playPrelude(preludes[index], actor.name, speed)
      if (token !== playback) return
      elapsed = performance.now() - start
    }
    const shot = shots.find(shot => shot.start === index)
    if (actor && shot) {
      beatFrame.value = null
      chainHud.value = null
      const shotBeats = beats.slice(shot.start, shot.end + 1)
      const targetId = shotBeats.flatMap(item => item.events || [item]).find(item => item.defenderId)?.defenderId
      const targetActor = enemyActors.value.find(enemy => enemy.id === targetId)
      const targetMember = props.encounter.players.find(player => player.memberId === targetId)
      const remoteTarget = Boolean(shot.ultimate && shotBeats.some(item => !isMeleeBeat(item, actor.heroCombat?.id)))
      cutIn.value = {
        actor, skill: shot.skill, ultimate: shot.ultimate, remoteTarget, speed: speed / SKILL_MOTION_SCALE,
        targetName: targetActor?.entity?.name || targetMember?.name || (enemyActors.value.length > 1 ? '敌方列阵' : ''),
        targetPortrait: targetActor?.portrait || targetMember?.portrait || targetMember?.avatar || ''
      }
      await waitBeat(CAST_INTRO_MS / speed)
      if (token !== playback) return
      cutIn.value = null
      const casts = beats.slice(shot.start, shot.end + 1)
      const ranged = casts.filter(b => b.kind === 'hit' && !isMeleeBeat(b, actor.heroCombat.id))
      const targets = ranged.length ? ranged.map(b => b.defenderId) : casts.some(b => isMeleeBeat(b, actor.heroCombat.id)) ? [] : casts.flatMap(b => b.events.map(e => e.defenderId))
      trackActor(actor.memberId, CAST_ZOOM_MS / speed, targets)
      await waitBeat(CAST_ZOOM_MS / speed)
      if (token !== playback) return
      elapsed = performance.now() - start
    }
    const styleId = getBattleStyle(beat.attackerId, actor?.heroCombat?.id, beat.kind, beat.element)
    const style = battleStyles[styleId]
    const key = ++eventSeq.value
    const rageShot = beat.ultimate && shots.find(s => s.ultimate && s.start <= index && index <= s.end)
    const hold = rageShot ? ULTIMATE_HOLD_MS / (rageShot.end - rageShot.start + 1) : 0
    const cast = casts[index]
    const duration = (cast?.duration || 0) / speed
    const beatStep = ((cadence?.[index] ?? step) + hold) / speed + duration
    const melee = !cast && !reduced && atLeast(quality, 'medium') && isMeleeBeat(beat, actor?.heroCombat?.id)
    const prep = cast ? duration * cast.impact / cast.frames : melee ? Math.round(beatStep * SWORD_IMPACT) : cadence && !simple ? Math.round(beatStep * .32) : windup / speed
    const hasWindup = prep > 0 && ['hit', 'cast', 'shield', 'heal','followup'].includes(beat.kind)
    const startedAt = Math.max(start + elapsed, performance.now() - beatStep * .2)
    elapsed += beatStep
    const frame = { key, beat, styleId, style, step: beatStep, startedAt, reduced, melee, prep, cast, heroId: actor?.heroCombat?.id }
    if (cast) {
      spotlight.value = null
      const targets = beat.events.map(e=>({id:e.defenderId, kind:e.kind}))
      if (cast.art==='luoshu') {
        for (const ally of props.encounter.players) {
          if (ally.memberId!==beat.attackerId && displayMemberHp[ally.memberId]>0) targets.push({id:ally.memberId,kind:'cast'})
        }
      }
      activeCast.value = { key, art:cast.art, duration, startedAt, attackerId:beat.attackerId, defenderId:beat.defenderId, targets }
    } else if (!simple && !preludes[index] && !shots.some(shot => shot.start <= index && index <= shot.end) && (!cadence || (idleSteps && !beat.chainIndex)) && !featured && isBossFight.value && actor && beat.skillName && ['hit', 'cast', 'shield', 'heal'].includes(beat.kind)) {
      const targetActor = enemyActors.value.find(enemy => enemy.id === beat.defenderId)
      const targetMember = props.encounter.players.find(player => player.memberId === beat.defenderId)
      spotlight.value = {
        isBoss: true, ts: Date.now(), casterId: actor.memberId, casterName: actor.name, portrait: actor.portrait,
        style, skillName: beat.skillName, skillType: beat.kind === 'hit' ? 'skill_attack' : beat.kind === 'cast' ? (enemyActors.value.some(enemy => enemy.id === beat.defenderId) ? 'debuff' : 'buff') : beat.kind,
        targetName: targetActor?.entity?.name || targetMember?.name || '',
        targetPortrait: targetActor?.portrait || targetMember?.portrait || targetMember?.avatar || '',
        isRemoteUltimate: Boolean(beat.ultimate && !isMeleeBeat(beat, actor.heroCombat?.id))
      }
      featured = true
    }
    const meleeChoreo = melee && !beat.isDodged && hasWindup && !document.hidden && playMeleeChoreo(fieldRef.value, beat, {
      heroId: actor.heroCombat.id, quality, signal: controller.signal,
      speed: beat.skillId ? speed / SKILL_MOTION_SCALE : 1,
      prep: Math.max(0, startedAt + prep - performance.now()),
    })
    if (hasWindup) {
      if (!cast) activeAttacker.value = beat.attackerId
      beatFrame.value = { ...frame, phase: 'windup', marks: [], meleeFx: meleeChoreo }
      await waitBeat(Math.max(0, startedAt + prep - performance.now()))
      if (token !== playback) return
    }
    registerChain(beat)
    const interval = cast && castArt[cast.art].interval
    const impacts = interval ? beat.events.map(e=>({...e,events:[e]})) : [beat]
    for (const [impactIndex, part] of impacts.entries()) {
      if (impactIndex) {
        await waitBeat(Math.max(0, startedAt + prep + impactIndex * interval * duration / cast.frames - performance.now()))
        if (token !== playback) return
      }
      beatFrame.value = { ...frame, key:impactIndex ? ++eventSeq.value : key, beat:part, phase:'impact', impactIndex, marks:applyImpact(part), meleeFx:meleeChoreo }
    }
    // 打击瞬间：近战编排已接管则跳过；其余走 pixelfx impacts 命中特效 + 分级震屏 + 顿帧
    if (!cast && !simple && !meleeChoreo) playBeatImpactFx(beat, style)
    if (!cast && !simple && actor?.heroCombat) playSchoolFx(beat, actor.heroCombat.id, controller.signal, melee)
    if (!cast) playSound(beat, styleId, isBossFight.value)
    await waitBeat(Math.max(0, startedAt + beatStep - performance.now()))
    if (token !== playback) return
    activeCast.value = null
    if (shots.some(shot => shot.end === index)) {
      stopCamera(CAST_RETURN_MS / speed)
      await waitBeat(CAST_RETURN_MS / speed)
      if (token !== playback) return
      elapsed = performance.now() - start
    }
  }
  syncPacket(packet.hp, packet.resources)
  shownIntent.value = packet.nextBossIntent
  if (beatFrame.value) beatFrame.value = { ...beatFrame.value, phase: 'rest', marks: [] }
  clearTransient()
  playing.value = false
  emit('playback-end', packet)
}, { immediate: true })

function handleVisibility() {
  online.value = navigator.onLine
  if (!document.hidden && navigator.onLine !== false) return
  cancelPlayback()
  syncPacket(previousPacket?.hp, previousPacket?.resources)
  emit('playback-end', previousPacket)
  shownIntent.value = previousPacket?.nextBossIntent
  entrance.value = false
}
document.addEventListener('visibilitychange', handleVisibility)
window.addEventListener('offline', handleVisibility)
window.addEventListener('online', handleVisibility)
window.addEventListener('click', unlockSound, { once: true })

watch([() => props.encounter?.inProgress, playing], ([inProgress, busy]) => {
  const encounter = props.encounter
  if (!encounter?.enemy || !encounter.round || inProgress !== false || busy || lastResultScene === sceneKey.value) return
  lastResultScene = sceneKey.value
  const victory = enemiesDefeated.value
  if (!isBossFight.value || document.hidden || motionPreference.matches || effectiveQuality.value === 'low') return
  if (!victory && encounter.players.some(p => p.currentHealth > 0)) return
  resultCinematic.value = { show: true, type: victory ? 'victory' : 'defeat', key: sceneKey.value }
  resultHideTimer = setTimeout(() => { resultCinematic.value.show = false }, motionDuration(1400))
})

function getMemberClasses(memberId) {
  const classes = []
  if (activeAttacker.value === memberId) classes.push('attacking')
  if (dodgeTarget.value === memberId) classes.push('evading')
  if (activeDefender.value === 'member-' + memberId) {
    classes.push('hurt', 'hurt-' + hurtLevel.value)
  }
  const p = props.encounter?.players?.find(x => (x.memberId || x.name) === memberId)
  if (p && (displayMemberHp[memberId] ?? p.currentHealth) <= 0) classes.push('dead')
  return classes.join(' ')
}

function getEnemyClasses(actor) {
  const classes = []
  if (activeAttacker.value === actor.id) classes.push('attacking')
  if (dodgeTarget.value === actor.id) classes.push('evading')
  if (activeDefender.value === actor.id) {
    classes.push('hurt', 'hurt-' + hurtLevel.value)
  }
  if (actor.hp <= 0) classes.push('dead')
  return classes.join(' ')
}

// 俯视演武场：把演出状态打包给呈现组件，避免它直接依赖本组件的内部 ref
const topDownFx = computed(() => ({
  activeAttacker: activeAttacker.value,
  activeDefender: activeDefender.value,
  hurtLevel: hurtLevel.value,
  dodgeTarget: dodgeTarget.value,
  comboShadows: [...comboShadows],
  resources: displayResources.value,
  status: {
    stunTarget: stunTarget.value,
    frozenTarget: frozenTarget.value,
    burningTargets: [...burningTargets],
    bleedingTargets: [...bleedingTargets],
    poisonTargets: [...poisonTargets],
    shockedTarget: shockedTarget.value,
    shieldTargets: [...shieldTargets],
    healingTargets: [...healingTargets]
  },
  hp: {
    members: { ...displayMemberHp },
    memberMax: { ...displayMemberMaxHp },
    enemy: displayEnemyHp.value,
    enemyMax: displayEnemyMaxHp.value
  }
}))

function memberHpPct(m) {
  if (!m || !m.stats) return 0
  // 正向展示：优先用 displayMemberHp（随攻击动画逐步推进），回退实体血量
  const dispHp = displayMemberHp[m.memberId]
  const dispMax = displayMemberMaxHp[m.memberId]
  const hp = (dispHp !== undefined && dispHp !== null) ? dispHp : m.currentHealth
  const max = dispMax > 0 ? dispMax : (m.stats.maxHealth || 1)
  return Math.max(0, Math.min(100, (hp / (max || 1)) * 100))
}

// 三角阵型站位：尖角朝左后（apex），底边两端（base-top / base-bottom）朝向敌人。
// 1 人居中；2 人直接构成底边；>3 人回退为竖排（is-many），避免阵型溢出。
function formationClass(index, count) {
  if (count > 3) return 'pos-many'
  if (count === 1) return 'pos-solo'
  if (count === 2) return index === 0 ? 'pos-base-top' : 'pos-base-bottom'
  if (index === 0) return 'pos-apex'
  return index === 1 ? 'pos-base-top' : 'pos-base-bottom'
}

onUnmounted(() => {
  cancelPlayback()
  clearTimeout(resultHideTimer)
  clearTimeout(entranceTimer)
  document.removeEventListener('visibilitychange', handleVisibility)
  window.removeEventListener('offline', handleVisibility)
  window.removeEventListener('online', handleVisibility)
  window.removeEventListener('click', unlockSound)
})
</script>

<style scoped>
.battle-stage {
  position: relative;
  background: linear-gradient(135deg, rgba(30, 20, 40, 0.9), rgba(15, 10, 25, 0.95));
  border: 1px solid rgba(139, 92, 246, 0.3);
  border-radius: 12px;
  padding: 12px;
  margin-bottom: 12px;
  overflow: hidden;
}

.screen-shake {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 20;
  animation: screenShakeStrong 0.5s ease;
}
@keyframes screenShakeStrong {
  0%, 100% { transform: translate(0, 0); }
  20% { transform: translate(-4px, 4px); }
  40% { transform: translate(4px, -4px); }
  60% { transform: translate(-4px, -4px); }
  80% { transform: translate(4px, 4px); }
}

.stage-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  min-height: 24px;
}

.round-badge {
  background: rgba(99, 102, 241, 0.3);
  color: #a5b4fc;
  padding: 2px 10px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
}

.effect-badge {
  padding: 2px 10px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 700;
  animation: effectPop 0.4s ease;
}
.badge-crit { background: rgba(239, 68, 68, 0.3); color: #fca5a5; }
.badge-combo { background: rgba(251, 146, 60, 0.3); color: #fdba74; }
.badge-stun { background: rgba(168, 85, 247, 0.3); color: #c4b5fd; }
.badge-vampire { background: rgba(34, 197, 94, 0.3); color: #86efac; }
.badge-counter { background: rgba(59, 130, 246, 0.3); color: #93c5fd; }
.badge-dodge { background: rgba(156, 163, 175, 0.3); color: #d1d5db; }
.badge-shield { background: rgba(234, 179, 8, 0.3); color: #fde047; }

.result-badge {
  margin-left: auto;
  padding: 2px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 700;
  animation: resultPop 0.5s ease;
}
.result-badge.victory { background: rgba(34, 197, 94, 0.3); color: #4ade80; }
.result-badge.defeat { background: rgba(239, 68, 68, 0.3); color: #f87171; }

/* ===== 暴击刀光差异化：暴击时全屏斜劈白光 + 局部白闪 ===== */
.crit-slash-layer {
  position: absolute;
  inset: 0;
  z-index: 45;
  pointer-events: none;
  overflow: hidden;
}
/* 斜劈刀光：白色斜线从右上扫到左下，0.2s 完成 */
.crit-slash-line {
  position: absolute;
  top: -10%;
  left: -20%;
  width: 140%;
  height: 30%;
  background: linear-gradient(115deg, transparent 35%, rgba(255, 255, 255, 0.95) 49%, rgba(255, 255, 255, 1) 50%, rgba(255, 255, 255, 0.95) 51%, transparent 65%);
  opacity: 0;
  transform: translateY(-100%) rotate(-15deg);
  filter: blur(2px) drop-shadow(0 0 12px rgba(255, 255, 255, 0.8));
  animation: crit-slash-sweep 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
}
@keyframes crit-slash-sweep {
  0% { opacity: 0; transform: translateY(-100%) rotate(-15deg); }
  30% { opacity: 1; }
  100% { opacity: 0; transform: translateY(140%) rotate(-15deg); }
}
/* 局部白闪：中心径向白光闪一下，模拟"被打中位置爆光" */
.crit-flash-radial {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 60vmin;
  height: 60vmin;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.85) 0%, rgba(255, 220, 200, 0.4) 30%, transparent 60%);
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.4);
  animation: crit-flash-pop 0.25s ease-out forwards;
}
@keyframes crit-flash-pop {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.4); }
  30% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.4); }
}
/* 高伤冲击：舞台短暂放大+亮度提升，模拟"慢镜头"冲击感 */
.battle-stage.impact-punch {
  transform: scale(1.025);
  filter: brightness(1.25) contrast(1.05);
  transition: transform 0.06s ease-out, filter 0.06s ease-out;
}

/* ===== 灵宠助战灵光环绕：当前出战队伍有灵宠时，给所有队员头像旁加 2 颗呼吸灵光 ===== */
.pet-aura {
  position: absolute;
  inset: -4px;
  pointer-events: none;
  z-index: 5;
}
.pet-aura-orb {
  position: absolute;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: radial-gradient(circle, #FFD700 0%, rgba(255, 215, 0, 0.6) 50%, transparent 70%);
  box-shadow: 0 0 8px #FFD700, 0 0 14px rgba(255, 215, 0, 0.6);
  opacity: 0.85;
}
/* 灵光 1：左上→右下环绕（圆形轨迹，3s 一圈） */
.pet-aura-orb.o1 {
  top: 0;
  left: 50%;
  animation: pet-aura-orbit-1 3s linear infinite;
}
/* 灵光 2：右下→左上环绕（与 o1 错相 1.5s） */
.pet-aura-orb.o2 {
  bottom: 0;
  left: 50%;
  animation: pet-aura-orbit-2 3s linear infinite;
  animation-delay: 1.5s;
}
@keyframes pet-aura-orbit-1 {
  0%   { transform: translate(-50%, 0) scale(0.8); opacity: 0.4; top: 0; }
  25%  { transform: translate(40px, 20px) scale(1.1); opacity: 1; top: 20%; }
  50%  { transform: translate(0, 40px) scale(0.9); opacity: 0.7; top: 80%; }
  75%  { transform: translate(-40px, 20px) scale(1.1); opacity: 1; top: 20%; }
  100% { transform: translate(-50%, 0) scale(0.8); opacity: 0.4; top: 0; }
}
@keyframes pet-aura-orbit-2 {
  0%   { transform: translate(-50%, 0) scale(0.8); opacity: 0.4; bottom: 0; }
  25%  { transform: translate(-40px, -20px) scale(1.1); opacity: 1; bottom: 20%; }
  50%  { transform: translate(0, -40px) scale(0.9); opacity: 0.7; bottom: 80%; }
  75%  { transform: translate(40px, -20px) scale(1.1); opacity: 1; bottom: 20%; }
  100% { transform: translate(-50%, 0) scale(0.8); opacity: 0.4; bottom: 0; }
}

.stage-arena {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 150px;
}

.team-side {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  max-width: 46%;
}

.vs-zone {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  opacity: 0.5;
  padding: 0 4px;
}

.enemy-side {
  display: flex;
  justify-content: center;
  flex: 1;
  max-width: 30%;
}

.fighter {
  display: flex;
  align-items: center;
  gap: 8px;
  transition: transform 0.2s ease, opacity 0.3s ease;
  padding: 4px;
  border-radius: 8px;
}

.fighter.member {
  flex-direction: row;
}

.fighter.enemy {
  flex-direction: column;
  align-items: center;
}

.avatar-wrap {
  position: relative;
  width: 48px;
  height: 48px;
  flex-shrink: 0;
}

.fighter-avatar {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  object-fit: cover;
  border: 2px solid rgba(139, 92, 246, 0.4);
  background: rgba(0, 0, 0, 0.3);
}

.fighter-avatar.placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  font-weight: 700;
  color: #a5b4fc;
}

.enemy-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  border-color: rgba(239, 68, 68, 0.4);
  position: relative;
}

.enemy-emoji {
  font-size: 28px;
}

.tier-badge {
  position: absolute;
  top: -6px;
  right: -6px;
  font-size: 9px;
  padding: 1px 5px;
  border-radius: 6px;
  font-weight: 700;
  color: #fff;
}
.tier-badge.tier-boss { background: #ef4444; }
.tier-badge.tier-elite { background: #a855f7; }
.tier-badge.tier-normal { background: #6b7280; }

.fighter-info {
  flex: 1;
  min-width: 0;
}

.fighter-name {
  font-size: 11px;
  color: #e5e7eb;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-bottom: 2px;
}

.hp-bar {
  width: 80px;
  height: 6px;
  background: rgba(0, 0, 0, 0.5);
  border-radius: 3px;
  overflow: hidden;
}

.hp-fill {
  height: 100%;
  transition: width 0.3s ease;
  border-radius: 3px;
  will-change: width;
}

.hp-text {
  font-size: 10px;
  color: #9ca3af;
  margin-top: 1px;
}

/* 攻击动画：队员向右冲 */
.fighter.member.attacking .fighter-avatar {
  animation: attackRight 0.4s ease;
}
.fighter.enemy.attacking .fighter-avatar {
  animation: attackLeft 0.4s ease;
}

@keyframes attackRight {
  0%, 100% { transform: translateX(0); }
  40% { transform: translateX(22px) scale(1.08); }
}
@keyframes attackLeft {
  0%, 100% { transform: translateX(0); }
  40% { transform: translateX(-22px) scale(1.08); }
}

/* 连击残影 */
.combo-shadow {
  position: absolute;
  inset: 0;
  border-radius: 8px;
  background: rgba(251, 146, 60, 0.4);
  animation: comboFlash 0.4s ease;
  pointer-events: none;
}
@keyframes comboFlash {
  0% { opacity: 0.8; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(1.2); }
  100% { opacity: 0; transform: scale(1.4); }
}

/* 受击抖动 */
.hurt.hurt-mild { animation: shakeMild 0.3s ease; }
.hurt.hurt-medium { animation: shakeMedium 0.4s ease; }
.hurt.hurt-strong { animation: shakeStrong 0.5s ease; }

@keyframes shakeMild {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-3px); }
  75% { transform: translateX(3px); }
}
@keyframes shakeMedium {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-6px) rotate(-1deg); }
  40% { transform: translateX(6px) rotate(1deg); }
  60% { transform: translateX(-4px) rotate(-0.5deg); }
  80% { transform: translateX(4px) rotate(0.5deg); }
}
@keyframes shakeStrong {
  0%, 100% { transform: translateX(0) rotate(0); }
  15% { transform: translateX(-10px) rotate(-2deg); }
  30% { transform: translateX(10px) rotate(2deg); }
  45% { transform: translateX(-8px) rotate(-1.5deg); }
  60% { transform: translateX(8px) rotate(1.5deg); }
  75% { transform: translateX(-4px) rotate(-0.5deg); }
}

/* 闪避虚影 */
.dodge-ghost {
  position: absolute;
  width: 48px;
  height: 48px;
  pointer-events: none;
  z-index: 15;
  animation: dodgeGhost 0.4s ease forwards;
}
.ghost-avatar {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  object-fit: cover;
  opacity: 0.7;
  filter: blur(1px);
}
.ghost-avatar.placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(156, 163, 175, 0.3);
  color: #fff;
  font-size: 20px;
  font-weight: 700;
}
@keyframes dodgeGhost {
  0% { opacity: 0.8; transform: translateY(0); }
  100% { opacity: 0; transform: translateY(-20px); }
}

/* 死亡 */
.dead {
  opacity: 0.35;
  filter: grayscale(0.8);
}

/* 眩晕星星 */
.stun-stars {
  position: absolute;
  top: -14px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 16px;
  animation: stunSpin 1s linear infinite;
  z-index: 2;
}
@keyframes stunSpin {
  from { transform: translateX(-50%) rotate(0deg); }
  to { transform: translateX(-50%) rotate(360deg); }
}

/* 冰冻：冰晶边框 + 雪花飘落 */
.frozen-overlay {
  position: absolute;
  inset: -4px;
  border-radius: 10px;
  border: 2px solid rgba(96, 165, 250, 0.8);
  background: rgba(96, 165, 250, 0.12);
  box-shadow: 0 0 10px rgba(96, 165, 250, 0.35), inset 0 0 12px rgba(96, 165, 250, 0.2);
  animation: frostPulse 1.2s ease-in-out infinite;
  pointer-events: none;
  z-index: 4;
}
.frozen-overlay::before,
.frozen-overlay::after {
  content: '❄';
  position: absolute;
  color: rgba(191, 219, 254, 0.9);
  font-size: 12px;
  animation: snowFall 1.6s linear infinite;
}
.frozen-overlay::before { left: 4px; top: 2px; animation-delay: 0s; }
.frozen-overlay::after { right: 4px; top: 6px; animation-delay: 0.8s; }
@keyframes frostPulse {
  0%, 100% { opacity: 0.65; border-color: rgba(96, 165, 250, 0.6); }
  50% { opacity: 1; border-color: rgba(191, 219, 254, 0.95); }
}
@keyframes snowFall {
  0% { transform: translateY(0) rotate(0deg); opacity: 1; }
  100% { transform: translateY(36px) rotate(180deg); opacity: 0; }
}

/* 灼烧：火焰边框 + 火星上飘 */
.burn-overlay {
  position: absolute;
  inset: -3px;
  border-radius: 10px;
  border: 2px solid rgba(249, 115, 22, 0.8);
  background: linear-gradient(180deg, transparent 30%, rgba(249, 115, 22, 0.22));
  box-shadow: 0 0 10px rgba(249, 115, 22, 0.35), inset 0 0 8px rgba(249, 115, 22, 0.15);
  animation: burnFlicker 0.45s ease-in-out infinite alternate;
  pointer-events: none;
  z-index: 4;
}
.burn-overlay::before,
.burn-overlay::after {
  content: '🔥';
  position: absolute;
  font-size: 10px;
  filter: drop-shadow(0 0 2px rgba(249, 115, 22, 0.9));
  animation: emberRise 1s ease-out infinite;
}
.burn-overlay::before { left: 6px; bottom: 2px; animation-delay: 0s; }
.burn-overlay::after { right: 6px; bottom: 4px; animation-delay: 0.5s; }
@keyframes burnFlicker {
  0% { opacity: 0.7; transform: scale(1); }
  100% { opacity: 1; transform: scale(1.04); }
}
@keyframes emberRise {
  0% { transform: translateY(0) scale(0.8); opacity: 1; }
  100% { transform: translateY(-32px) scale(0.4); opacity: 0; }
}

/* 流血：血滴下落 */
.bleed-overlay {
  position: absolute;
  inset: -2px;
  border-radius: 10px;
  pointer-events: none;
  z-index: 4;
  overflow: hidden;
}
.bleed-overlay::before,
.bleed-overlay::after {
  content: '';
  position: absolute;
  width: 5px;
  height: 8px;
  background: radial-gradient(circle at 30% 30%, #ff6b6b, #b91c1c);
  border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%;
  animation: bloodDrop 1s ease-in infinite;
}
.bleed-overlay::before { left: 8px; top: 4px; animation-delay: 0s; }
.bleed-overlay::after { right: 10px; top: 8px; animation-delay: 0.45s; }
@keyframes bloodDrop {
  0% { transform: translateY(0) scale(1); opacity: 0.9; }
  80% { opacity: 0.6; }
  100% { transform: translateY(42px) scale(0.5); opacity: 0; }
}

/* 中毒：毒泡升腾 */
.poison-overlay {
  position: absolute;
  inset: -3px;
  border-radius: 10px;
  border: 2px solid rgba(168, 85, 247, 0.75);
  background: rgba(168, 85, 247, 0.1);
  box-shadow: 0 0 10px rgba(168, 85, 247, 0.3);
  pointer-events: none;
  z-index: 4;
  overflow: hidden;
}
.poison-overlay::before,
.poison-overlay::after {
  content: '';
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(circle at 30% 30%, rgba(192, 132, 252, 0.9), rgba(147, 51, 234, 0.4));
  animation: poisonBubble 1.1s ease-in infinite;
}
.poison-overlay::before { width: 8px; height: 8px; left: 6px; bottom: 2px; animation-delay: 0s; }
.poison-overlay::after { width: 6px; height: 6px; right: 8px; bottom: 4px; animation-delay: 0.55s; }
@keyframes poisonBubble {
  0% { transform: translateY(0) scale(0.7); opacity: 0.8; }
  100% { transform: translateY(-38px) scale(1.1); opacity: 0; }
}

/* 感电：闪电撕裂 */
.shock-overlay {
  position: absolute;
  inset: -4px;
  border-radius: 10px;
  border: 2px solid rgba(250, 204, 21, 0.7);
  background: rgba(250, 204, 21, 0.08);
  box-shadow: 0 0 12px rgba(250, 204, 21, 0.4);
  pointer-events: none;
  z-index: 4;
  animation: shockFlash 0.25s ease-out 3;
}
.shock-overlay::before {
  content: '⚡';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  font-size: 22px;
  filter: drop-shadow(0 0 4px rgba(250, 204, 21, 0.9));
  animation: shockBolt 0.5s ease-in-out infinite;
}
@keyframes shockFlash {
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
}
@keyframes shockBolt {
  0%, 100% { transform: translate(-50%, -50%) scale(1) rotate(-5deg); opacity: 1; }
  50% { transform: translate(-50%, -50%) scale(1.2) rotate(5deg); opacity: 0.7; }
}

/* 护盾：金色六边形旋转屏障 */
.shield-overlay {
  position: absolute;
  inset: -6px;
  border-radius: 50%;
  pointer-events: none;
  z-index: 4;
}
.shield-overlay::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px dashed rgba(250, 204, 21, 0.7);
  background: radial-gradient(circle, rgba(250, 204, 21, 0.12) 0%, transparent 70%);
  animation: shieldSpin 1.5s linear infinite;
}
.shield-overlay::after {
  content: '🛡';
  position: absolute;
  left: 50%;
  top: 0;
  transform: translate(-50%, -40%);
  font-size: 14px;
  filter: drop-shadow(0 0 3px rgba(250, 204, 21, 0.8));
  animation: shieldIcon 1s ease-in-out infinite alternate;
}
@keyframes shieldSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@keyframes shieldIcon {
  from { transform: translate(-50%, -40%) scale(1); }
  to { transform: translate(-50%, -50%) scale(1.15); }
}

/* 治疗：绿光十字与粒子上升 */
.heal-overlay {
  position: absolute;
  inset: -3px;
  border-radius: 10px;
  pointer-events: none;
  z-index: 4;
  overflow: hidden;
}
.heal-overlay::before {
  content: '✚';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  font-size: 18px;
  color: rgba(74, 222, 128, 0.95);
  text-shadow: 0 0 8px rgba(74, 222, 128, 0.8);
  animation: healCross 0.9s ease-out forwards;
}
.heal-overlay::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 10px;
  background: radial-gradient(circle at center, rgba(74, 222, 128, 0.25), transparent 70%);
  animation: healGlow 0.9s ease-out forwards;
}
@keyframes healCross {
  0% { transform: translate(-50%, -50%) scale(0.5); opacity: 0; }
  40% { transform: translate(-50%, -60%) scale(1.2); opacity: 1; }
  100% { transform: translate(-50%, -90%) scale(0.8); opacity: 0; }
}
@keyframes healGlow {
  0% { opacity: 0; transform: scale(0.8); }
  50% { opacity: 1; transform: scale(1.05); }
  100% { opacity: 0; transform: scale(1); }
}

/* 吸血血链 */
.vampire-chain {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 12;
}
.chain-path {
  fill: none;
  stroke: rgba(34, 197, 94, 0.6);
  stroke-width: 2;
  stroke-dasharray: 8, 4;
  animation: chainFlow 0.5s linear forwards;
}
@keyframes chainFlow {
  0% { stroke-dashoffset: 60; opacity: 0; }
  20% { opacity: 1; }
  100% { stroke-dashoffset: 0; opacity: 0; }
}

/* 伤害飘字 */
.float-damage {
  position: absolute;
  top: -8px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 16px;
  font-weight: 900;
  font-family: "SimHei", "黑体", "Microsoft YaHei", "微软雅黑", sans-serif;
  /* 纯黑描边，无 rgba 透明，确保任何背景下都清晰可读 */
  text-shadow: 2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 0 3px 4px #000;
  animation: floatUp 3s ease-out forwards;
  z-index: 3;
  pointer-events: none;
  white-space: nowrap;
  will-change: transform;
}
.float-damage.crit {
  font-size: 22px;
}
.float-damage.normal { color: #fff; }
.float-damage.counter { color: #93c5fd; }
.float-damage.dodge {
  color: #d1d5db;
  font-size: 13px;
  animation: dodgeFloat 0.8s ease-out forwards;
}
.float-damage.vampire { color: #86efac; }
.float-damage.shield-absorb {
  color: #38bdf8;
  font-size: 13px;
  animation: floatUp 1.4s ease-out forwards;
}
/* 数值量级分档：<1万白色基础字号；1万~1亿橙色放大；>=1亿红色最大字号 */
.float-damage.low { color: #fff; font-size: 16px; }
.float-damage.mid {
  color: #f97316;
  font-size: 26px;
  animation: floatUp 3s ease-out forwards;
}
.float-damage.high {
  color: #ef4444;
  font-size: 38px;
  animation: floatUpBig 3.4s ease-out forwards;
}
/* 暴击与量级叠加：字号跟随量级档（高量级暴击 = 极致爽感） */
.float-damage.crit.mid { font-size: 30px; }
.float-damage.crit.high { font-size: 44px; }
/* 护盾吸收飘字定位偏移：避免与主伤害飘字重叠 */
.float-damage.shield-floater {
  top: -22px;
  left: 65%;
  animation-delay: 0.1s;
}

@keyframes floatUp {
  0% { opacity: 1; transform: translateX(-50%) translateY(0); }
  85% { opacity: 1; transform: translateX(-50%) translateY(-35px); }
  100% { opacity: 0; transform: translateX(-50%) translateY(-45px); }
}
/* 高量级（>=1亿）飘字：放大砸下→停留→消失 */
@keyframes floatUpBig {
  0% { opacity: 1; transform: translateX(-50%) translateY(8px) scale(0.6); }
  12% { transform: translateX(-50%) translateY(-6px) scale(1.3); }
  25% { transform: translateX(-50%) translateY(-12px) scale(1); }
  80% { opacity: 1; transform: translateX(-50%) translateY(-30px) scale(1); }
  100% { opacity: 0; transform: translateX(-50%) translateY(-45px) scale(0.95); }
}
@keyframes dodgeFloat {
  0% { opacity: 1; transform: translateX(-50%) translateY(0); }
  100% { opacity: 0; transform: translateX(50%) translateY(-10px); }
}
@keyframes effectPop {
  0% { transform: scale(0.5); opacity: 0; }
  50% { transform: scale(1.15); }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes resultPop {
  0% { transform: scale(0); opacity: 0; }
  60% { transform: scale(1.2); }
  100% { transform: scale(1); opacity: 1; }
}

/* 实时日志 */
.battle-log-zone {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.battle-log-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.battle-log-title {
  font-size: 12px;
  color: #c4b5fd;
  font-weight: 600;
}

.view-full-log-btn {
  font-size: 11px;
  padding: 2px 8px;
  border: 1px solid rgba(139, 92, 246, 0.4);
  background: rgba(99, 102, 241, 0.15);
  color: #a5b4fc;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s ease;
}
.view-full-log-btn:hover {
  background: rgba(99, 102, 241, 0.3);
  color: #fff;
}

.battle-log-list {
  min-height: 60px;
}
.battle-log-list-inner {
  display: flex;
  flex-direction: column;
  gap: 4px;
  position: relative;
}

.battle-log-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #d1d5db;
  padding: 3px 6px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.15);
  transition: opacity 0.5s ease, transform 0.5s ease;
}
.battle-log-item.is-fading {
  opacity: 0.2;
  transform: translateX(-10px);
}
.battle-log-item.crit { color: #fca5a5; background: rgba(239, 68, 68, 0.1); }
.battle-log-item.combo { color: #fdba74; background: rgba(251, 146, 60, 0.1); }
.battle-log-item.stun { color: #c4b5fd; background: rgba(168, 85, 247, 0.1); }
.battle-log-item.vampire { color: #86efac; background: rgba(34, 197, 94, 0.1); }
.battle-log-item.counter { color: #93c5fd; background: rgba(59, 130, 246, 0.1); }
.battle-log-item.dodge { color: #9ca3af; background: rgba(156, 163, 175, 0.1); }
.battle-log-item.shield { color: #fde047; background: rgba(234, 179, 8, 0.1); }
.battle-log-item.victory { color: #4ade80; font-weight: 700; }
.battle-log-item.defeat { color: #f87171; font-weight: 700; }
/* 完整战斗日志中的「场次分隔符」样式，便于按遭遇区分 */
.battle-log-item.separator {
  color: #fbbf24;
  background: rgba(251, 191, 36, 0.08);
  border-left: 3px solid rgba(251, 191, 36, 0.5);
  font-weight: 600;
  letter-spacing: 0.02em;
  margin: 8px 0 4px;
}

/* 日志列表过渡动画 */
.log-fade-enter-active,
.log-fade-leave-active {
  transition: all 0.45s ease;
}
.log-fade-enter-from,
.log-fade-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
.log-fade-leave-active {
  position: absolute;
}

.battle-log-avatar {
  width: 16px;
  height: 16px;
  border-radius: 3px;
  object-fit: cover;
  flex-shrink: 0;
}

.battle-log-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 实时战斗日志弹窗（旧版 logs 系统复刻 LogPanel 风格：时间戳 + 彩色 + 清空按钮） */
.battle-log-modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 20px;
}

.battle-log-modal-content {
  width: min(620px, 96vw);
  max-height: 82vh;
  background: linear-gradient(180deg, rgba(28, 22, 38, 0.98) 0%, rgba(15, 11, 22, 0.99) 100%);
  border: 1px solid rgba(139, 92, 246, 0.35);
  border-radius: 14px;
  box-shadow: 0 16px 48px rgba(76, 29, 149, 0.35), 0 0 0 1px rgba(255, 255, 255, 0.04) inset;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
}

/* 悬浮「回到底部」按钮：向上翻看日志时出现，回到最下方时消失 */
.scroll-to-bottom-btn {
  position: absolute;
  bottom: 18px;
  right: 18px;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: rgba(139, 92, 246, 0.85);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.25);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  line-height: 1;
  font-weight: 700;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
  z-index: 10;
  transition: transform 0.15s ease, background 0.15s ease;
}
.scroll-to-bottom-btn:hover {
  background: rgba(167, 139, 250, 0.95);
  transform: translateY(-2px);
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: linear-gradient(90deg, rgba(139, 92, 246, 0.18) 0%, rgba(139, 92, 246, 0.04) 100%);
  font-size: 15px;
  color: #e5e7eb;
  font-weight: 600;
}
.modal-title {
  color: #c4b5fd;
  letter-spacing: 0.02em;
}
.modal-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.btn-clear-log {
  padding: 4px 12px;
  background: rgba(239, 68, 68, 0.15);
  border: 1px solid rgba(239, 68, 68, 0.4);
  color: #fca5a5;
  border-radius: 12px;
  cursor: pointer;
  font-size: 12px;
  transition: all 0.15s ease;
}
.btn-clear-log:hover {
  background: rgba(239, 68, 68, 0.3);
  color: #fff;
}

.close-btn {
  width: 28px;
  height: 28px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  background: rgba(255, 255, 255, 0.08);
  color: #d1d5db;
  border-radius: 50%;
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
  transition: all 0.15s ease;
}
.close-btn:hover {
  background: rgba(239, 68, 68, 0.35);
  color: #fff;
}

.battle-log-modal-body {
  padding: 12px 14px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  scrollbar-width: thin;
}
.battle-log-modal-body::-webkit-scrollbar {
  width: 6px;
}
.battle-log-modal-body::-webkit-scrollbar-thumb {
  background: rgba(139, 92, 246, 0.4);
  border-radius: 3px;
}

.empty-log-tip {
  padding: 32px 16px;
  text-align: center;
  color: #6b7280;
  font-size: 13px;
  font-style: italic;
}

/* 实时战斗日志条目：时间戳 + 彩色圆点/头像 + 文本 */
.rt-log-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12.5px;
  color: #e5e7eb;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.02);
  border-left: 2px solid transparent;
  line-height: 1.55;
  transition: background 0.15s ease;
}
.rt-log-item:hover {
  background: rgba(255, 255, 255, 0.05);
}
.rt-log-time {
  flex-shrink: 0;
  font-size: 10.5px;
  color: #6b7280;
  padding: 1px 6px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 8px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  margin-top: 1px;
}
.rt-log-avatar-wrap {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  margin-top: 1px;
}
.rt-log-avatar {
  width: 100%;
  height: 100%;
  border-radius: 4px;
  object-fit: cover;
}
.rt-log-bullet {
  flex-shrink: 0;
  font-size: 14px;
  line-height: 1;
  color: #9ca3af;
  width: 14px;
  text-align: center;
  margin-top: 2px;
}
.rt-log-text {
  flex: 1;
  min-width: 0;
  word-break: break-word;
  white-space: normal;
}
.rt-log-detail {
  color: #9ca3af;
  font-size: 11px;
}
.rt-log-part {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.rt-log-part-icon {
  width: 18px;
  height: 18px;
  vertical-align: middle;
  border-radius: 3px;
}

/* 按 log type 上色：左侧色条 + 文本色 */
.rt-log-item.info { color: #93c5fd; border-left-color: rgba(147, 197, 253, 0.5); }
.rt-log-item.info .rt-log-bullet { color: #93c5fd; }

.rt-log-item.warning { color: #fbbf24; border-left-color: rgba(251, 191, 36, 0.5); }
.rt-log-item.warning .rt-log-bullet { color: #fbbf24; }

.rt-log-item.header {
  color: #fbbf24;
  font-weight: 700;
  background: rgba(251, 191, 36, 0.08);
  border-left-color: rgba(251, 191, 36, 0.65);
  margin-top: 6px;
  letter-spacing: 0.02em;
}
.rt-log-item.header .rt-log-bullet { color: #fbbf24; }

.rt-log-item.scene { color: #9ca3af; font-style: italic; border-left-color: rgba(156, 163, 175, 0.4); }
.rt-log-item.scene .rt-log-bullet { color: #9ca3af; }

.rt-log-item.enemy-normal { color: #d1d5db; border-left-color: rgba(209, 213, 219, 0.4); }
.rt-log-item.enemy-normal .rt-log-bullet { color: #d1d5db; }
.rt-log-item.enemy-elite { color: #fdba74; border-left-color: rgba(253, 186, 116, 0.5); }
.rt-log-item.enemy-elite .rt-log-bullet { color: #fdba74; }
.rt-log-item.enemy-boss {
  color: #f87171;
  font-weight: 700;
  background: rgba(248, 113, 113, 0.1);
  border-left-color: rgba(248, 113, 113, 0.7);
}
.rt-log-item.enemy-boss .rt-log-bullet { color: #f87171; }

.rt-log-item.combat { color: #e5e7eb; border-left-color: rgba(229, 231, 235, 0.3); }
.rt-log-item.combat .rt-log-bullet { color: #e5e7eb; }

.rt-log-item.vampire { color: #86efac; border-left-color: rgba(134, 239, 172, 0.5); }
.rt-log-item.vampire .rt-log-bullet { color: #86efac; }

.rt-log-item.dodge { color: #9ca3af; font-style: italic; border-left-color: rgba(156, 163, 175, 0.4); }
.rt-log-item.dodge .rt-log-bullet { color: #9ca3af; }

.rt-log-item.crit { color: #fca5a5; font-weight: 600; border-left-color: rgba(252, 165, 165, 0.6); }
.rt-log-item.crit .rt-log-bullet { color: #fca5a5; }

.rt-log-item.shield { color: #fde047; border-left-color: rgba(253, 224, 71, 0.5); }
.rt-log-item.shield .rt-log-bullet { color: #fde047; }

.rt-log-item.counter { color: #93c5fd; border-left-color: rgba(147, 197, 253, 0.5); }
.rt-log-item.counter .rt-log-bullet { color: #93c5fd; }

.rt-log-item.stun { color: #c4b5fd; border-left-color: rgba(196, 181, 253, 0.5); }
.rt-log-item.stun .rt-log-bullet { color: #c4b5fd; }

.rt-log-item.victory {
  color: #4ade80;
  font-weight: 700;
  background: rgba(74, 222, 128, 0.1);
  border-left-color: rgba(74, 222, 128, 0.7);
}
.rt-log-item.victory .rt-log-bullet { color: #4ade80; }

.rt-log-item.defeat {
  color: #f87171;
  font-weight: 700;
  background: rgba(248, 113, 113, 0.1);
  border-left-color: rgba(248, 113, 113, 0.7);
}
.rt-log-item.defeat .rt-log-bullet { color: #f87171; }

.rt-log-item.drop { color: #fbbf24; border-left-color: rgba(251, 191, 36, 0.5); }
.rt-log-item.drop .rt-log-bullet { color: #fbbf24; }

.rt-log-item.drop-rare {
  color: #f0abfc;
  font-weight: 600;
  background: rgba(240, 171, 252, 0.1);
  border-left-color: rgba(240, 171, 252, 0.65);
}
.rt-log-item.drop-rare .rt-log-bullet { color: #f0abfc; }

/* 高品质装备掉落：epic/legendary/mythic 分级发光 + 文字流光，让玩家一眼看到珍品 */
.rt-log-item.drop-epic {
  color: #c89bff;
  font-weight: bold;
  border-left-color: #aa44ff;
  background: rgba(170, 68, 255, 0.15);
  box-shadow: 0 0 4px rgba(170, 68, 255, 0.3);
  animation: rt-epicGlow 1.4s ease-in-out infinite;
}
.rt-log-item.drop-epic .rt-log-bullet { color: #c89bff; }

.rt-log-item.drop-legendary {
  color: #FFD700;
  font-weight: bold;
  border-left-color: #FFD700;
  background: rgba(255, 215, 0, 0.18);
  border: 1px solid rgba(255, 215, 0, 0.5);
  box-shadow: 0 0 6px rgba(255, 215, 0, 0.4);
  animation: rt-legendaryGlow 1.8s ease-in-out infinite, rt-dropPulse 2.6s ease-in-out infinite;
}
.rt-log-item.drop-legendary .rt-log-bullet { color: #FFD700; }

.rt-log-item.drop-mythic {
  color: #FF4500;
  font-weight: bold;
  border-left-color: #FF4500;
  background: rgba(255, 69, 0, 0.2);
  border: 1px solid rgba(255, 69, 0, 0.6);
  box-shadow: 0 0 10px rgba(255, 69, 0, 0.6);
  animation: rt-mythicGlow 1.5s ease-in-out infinite, rt-dropPulse 2s ease-in-out infinite;
}
.rt-log-item.drop-mythic .rt-log-bullet { color: #FF4500; }

/* 极品及以上：文字流光（渐变扫过） */
.rt-log-item.drop-epic .rt-log-text,
.rt-log-item.drop-legendary .rt-log-text,
.rt-log-item.drop-mythic .rt-log-text,
.rt-log-item.drop-epic .rt-log-part,
.rt-log-item.drop-legendary .rt-log-part,
.rt-log-item.drop-mythic .rt-log-part {
  background: linear-gradient(100deg, currentColor 20%, #ffffff 50%, currentColor 80%);
  background-size: 220% auto;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: rt-dropShimmer 3s linear infinite;
}
@keyframes rt-epicGlow {
  0%, 100% { box-shadow: 0 0 4px rgba(170, 68, 255, 0.3); }
  50% { box-shadow: 0 0 14px rgba(170, 68, 255, 0.7); }
}
@keyframes rt-legendaryGlow {
  0%, 100% { box-shadow: 0 0 6px rgba(255, 215, 0, 0.4); }
  50% { box-shadow: 0 0 20px rgba(255, 215, 0, 0.9); }
}
@keyframes rt-mythicGlow {
  0%, 100% { box-shadow: 0 0 8px rgba(255, 69, 0, 0.5); }
  50% { box-shadow: 0 0 22px rgba(255, 69, 0, 1); }
}
@keyframes rt-dropPulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.018); }
}
@keyframes rt-dropShimmer {
  0% { background-position: 200% center; }
  100% { background-position: 0% center; }
}

.rt-log-item.reward-normal { color: #fde047; border-left-color: rgba(253, 224, 71, 0.5); }
.rt-log-item.reward-normal .rt-log-bullet { color: #fde047; }

.rt-log-item.reward-equipment {
  color: #fbbf24;
  font-weight: 600;
  background: rgba(251, 191, 36, 0.08);
  border-left-color: rgba(251, 191, 36, 0.65);
}
.rt-log-item.reward-equipment .rt-log-bullet { color: #fbbf24; }

.rt-log-item.fortune {
  color: #f0abfc;
  font-weight: 600;
  background: rgba(240, 171, 252, 0.08);
  border-left-color: rgba(240, 171, 252, 0.65);
}
.rt-log-item.fortune .rt-log-bullet { color: #f0abfc; }

.rt-log-item.skit {
  color: #93c5fd;
  font-style: italic;
  background: rgba(147, 197, 253, 0.06);
  border-left-color: rgba(147, 197, 253, 0.5);
}
.rt-log-item.skit .rt-log-bullet { color: #93c5fd; }

/* 日间模式：弹窗配色调整 */
html:not(.dark) .battle-log-modal-content {
  background: linear-gradient(180deg, #fdf4ff 0%, #f5f3ff 100%);
  border-color: rgba(139, 92, 246, 0.5);
  box-shadow: 0 16px 48px rgba(139, 92, 246, 0.25);
}
html:not(.dark) .modal-header {
  background: linear-gradient(90deg, rgba(139, 92, 246, 0.2) 0%, rgba(139, 92, 246, 0.05) 100%);
  border-bottom-color: rgba(139, 92, 246, 0.25);
}
html:not(.dark) .modal-title { color: #6d28d9; }
html:not(.dark) .rt-log-item {
  color: #3f3f5a;
  background: rgba(0, 0, 0, 0.02);
}
html:not(.dark) .rt-log-item:hover {
  background: rgba(139, 92, 246, 0.08);
}
html:not(.dark) .rt-log-time {
  color: #6b7280;
  background: rgba(0, 0, 0, 0.05);
}
html:not(.dark) .rt-log-detail {
  color: #6b7280;
}
html:not(.dark) .empty-log-tip {
  color: #9ca3af;
}
html:not(.dark) .rt-log-item.info { color: #2563eb; border-left-color: rgba(37, 99, 235, 0.5); }
html:not(.dark) .rt-log-item.info .rt-log-bullet { color: #2563eb; }
html:not(.dark) .rt-log-item.warning { color: #d97706; border-left-color: rgba(217, 119, 6, 0.5); }
html:not(.dark) .rt-log-item.warning .rt-log-bullet { color: #d97706; }
html:not(.dark) .rt-log-item.header { color: #d97706; background: rgba(217, 119, 6, 0.08); border-left-color: rgba(217, 119, 6, 0.65); }
html:not(.dark) .rt-log-item.header .rt-log-bullet { color: #d97706; }
html:not(.dark) .rt-log-item.scene { color: #6b7280; border-left-color: rgba(107, 114, 128, 0.4); }
html:not(.dark) .rt-log-item.scene .rt-log-bullet { color: #6b7280; }
html:not(.dark) .rt-log-item.enemy-normal { color: #4b5563; border-left-color: rgba(75, 85, 99, 0.4); }
html:not(.dark) .rt-log-item.enemy-normal .rt-log-bullet { color: #4b5563; }
html:not(.dark) .rt-log-item.enemy-elite { color: #ea580c; border-left-color: rgba(234, 88, 12, 0.5); }
html:not(.dark) .rt-log-item.enemy-elite .rt-log-bullet { color: #ea580c; }
html:not(.dark) .rt-log-item.enemy-boss { color: #dc2626; background: rgba(220, 38, 38, 0.1); border-left-color: rgba(220, 38, 38, 0.7); }
html:not(.dark) .rt-log-item.enemy-boss .rt-log-bullet { color: #dc2626; }
html:not(.dark) .rt-log-item.combat { color: #1f2937; border-left-color: rgba(31, 41, 55, 0.3); }
html:not(.dark) .rt-log-item.combat .rt-log-bullet { color: #1f2937; }
html:not(.dark) .rt-log-item.vampire { color: #16a34a; border-left-color: rgba(22, 163, 74, 0.5); }
html:not(.dark) .rt-log-item.vampire .rt-log-bullet { color: #16a34a; }
html:not(.dark) .rt-log-item.dodge { color: #6b7280; border-left-color: rgba(107, 114, 128, 0.4); }
html:not(.dark) .rt-log-item.dodge .rt-log-bullet { color: #6b7280; }
html:not(.dark) .rt-log-item.crit { color: #b91c1c; border-left-color: rgba(185, 28, 28, 0.6); }
html:not(.dark) .rt-log-item.crit .rt-log-bullet { color: #b91c1c; }
html:not(.dark) .rt-log-item.shield { color: #ca8a04; border-left-color: rgba(202, 138, 4, 0.5); }
html:not(.dark) .rt-log-item.shield .rt-log-bullet { color: #ca8a04; }
html:not(.dark) .rt-log-item.counter { color: #2563eb; border-left-color: rgba(37, 99, 235, 0.5); }
html:not(.dark) .rt-log-item.counter .rt-log-bullet { color: #2563eb; }
html:not(.dark) .rt-log-item.stun { color: #7c3aed; border-left-color: rgba(124, 58, 237, 0.5); }
html:not(.dark) .rt-log-item.stun .rt-log-bullet { color: #7c3aed; }
html:not(.dark) .rt-log-item.victory { color: #16a34a; background: rgba(22, 163, 74, 0.1); border-left-color: rgba(22, 163, 74, 0.7); }
html:not(.dark) .rt-log-item.victory .rt-log-bullet { color: #16a34a; }
html:not(.dark) .rt-log-item.defeat { color: #dc2626; background: rgba(220, 38, 38, 0.1); border-left-color: rgba(220, 38, 38, 0.7); }
html:not(.dark) .rt-log-item.defeat .rt-log-bullet { color: #dc2626; }
html:not(.dark) .rt-log-item.drop { color: #ca8a04; border-left-color: rgba(202, 138, 4, 0.5); }
html:not(.dark) .rt-log-item.drop .rt-log-bullet { color: #ca8a04; }
html:not(.dark) .rt-log-item.drop-rare { color: #c026d3; background: rgba(192, 38, 211, 0.1); border-left-color: rgba(192, 38, 211, 0.65); }
html:not(.dark) .rt-log-item.drop-rare .rt-log-bullet { color: #c026d3; }
html:not(.dark) .rt-log-item.reward-normal { color: #ca8a04; border-left-color: rgba(202, 138, 4, 0.5); }
html:not(.dark) .rt-log-item.reward-normal .rt-log-bullet { color: #ca8a04; }
html:not(.dark) .rt-log-item.reward-equipment { color: #ca8a04; background: rgba(202, 138, 4, 0.08); border-left-color: rgba(202, 138, 4, 0.65); }
html:not(.dark) .rt-log-item.reward-equipment .rt-log-bullet { color: #ca8a04; }
html:not(.dark) .rt-log-item.fortune { color: #c026d3; background: rgba(192, 38, 211, 0.08); border-left-color: rgba(192, 38, 211, 0.65); }
html:not(.dark) .rt-log-item.fortune .rt-log-bullet { color: #c026d3; }
html:not(.dark) .rt-log-item.skit { color: #2563eb; background: rgba(37, 99, 235, 0.06); border-left-color: rgba(37, 99, 235, 0.5); }
html:not(.dark) .rt-log-item.skit .rt-log-bullet { color: #2563eb; }

/* 怪物头像样式 */
.enemy-avatar.clickable-portrait {
  cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s;
}
.enemy-avatar.clickable-portrait:hover {
  transform: scale(1.08);
  box-shadow: 0 0 12px rgba(255, 107, 107, 0.5);
}
.enemy-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 50%;
}

/* 怪物立绘弹窗 */
.monster-portrait-modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: 20px;
}
.monster-portrait-content {
  width: 90%;
  max-width: 700px;
  max-height: 90vh;
  background: linear-gradient(135deg, rgba(30, 20, 40, 0.98), rgba(15, 10, 25, 0.98));
  border: 1px solid rgba(139, 92, 246, 0.3);
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.monster-portrait-content .modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(139, 92, 246, 0.2);
  font-weight: 600;
  font-size: 16px;
  color: #e0e0e0;
}
.monster-portrait-body {
  padding: 16px;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 200px;
}
.monster-portrait-img {
  max-width: 100%;
  max-height: 70vh;
  border-radius: 8px;
  object-fit: contain;
}

/* 掉落光球 */
.drop-orb {
  position: absolute;
  top: 50%;
  left: 60%;
  font-size: 28px;
  animation: dropFly 2s ease-in-out forwards;
  z-index: 10;
  pointer-events: none;
}
.drop-orb.common { filter: drop-shadow(0 0 4px #9ca3af); }
.drop-orb.uncommon { filter: drop-shadow(0 0 6px #4ade80); }
.drop-orb.rare { filter: drop-shadow(0 0 8px #60a5fa); }
.drop-orb.epic { filter: drop-shadow(0 0 10px #c084fc); animation: dropFly 2s ease-in-out forwards, orbPulse 0.6s ease-in-out infinite; }
.drop-orb.legendary { filter: drop-shadow(0 0 12px #fbbf24); animation: dropFly 2s ease-in-out forwards, orbPulse 0.5s ease-in-out infinite; }
.drop-orb.mythic { filter: drop-shadow(0 0 14px #f97316); animation: dropFly 2s ease-in-out forwards, orbPulse 0.4s ease-in-out infinite; }

@keyframes dropFly {
  0% { left: 60%; top: 50%; opacity: 0; transform: scale(0.5); }
  20% { opacity: 1; transform: scale(1.2); }
  100% { left: 85%; top: 80%; opacity: 0; transform: scale(0.8) rotate(360deg); }
}
@keyframes orbPulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.15); }
}

/* 响应式 */
@media (max-width: 480px) {
  .fighter-avatar, .avatar-wrap { width: 40px; height: 40px; }
  .fighter-avatar { width: 40px; height: 40px; }
  .hp-bar { width: 60px; }
  .fighter-name { font-size: 10px; }
  .vs-zone { font-size: 18px; }
  .battle-log-text { white-space: normal; }
}

/* ===== 特效档位（用户可在设置页选择 高/中/低）=====
   high(全特效)：所有粒子/光晕/流光动画正常播放
   medium(平衡)：状态主特效降频，装饰粒子保留但减慢
   low(省电)：关闭所有装饰性动画，仅保留状态边框与数值飘字
   通过 <html> 上的 .fx-low / .fx-medium class 控制，移动端默认 medium。 ===== */

/* 低档：关闭所有装饰性粒子动画 + 持续光晕/流光 + 屏震，仅保留状态识别与数值飘字 */
html.fx-low .frozen-overlay::before, html.fx-low .frozen-overlay::after,
html.fx-low .burn-overlay::before, html.fx-low .burn-overlay::after,
html.fx-low .bleed-overlay::before, html.fx-low .bleed-overlay::after,
html.fx-low .poison-overlay::before, html.fx-low .poison-overlay::after,
html.fx-low .pet-aura-orb,
html.fx-low .shield-overlay::before,
html.fx-low .shield-overlay::after,
html.fx-low .stun-stars,
html.fx-low .drop-orb,
html.fx-low .rt-log-item.drop-epic,
html.fx-low .rt-log-item.drop-legendary,
html.fx-low .rt-log-item.drop-mythic,
html.fx-low .rt-log-item.drop-mythic .rt-log-part,
html.fx-low .rt-log-item .rt-log-part {
  animation: none !important;
}
html.fx-low .frozen-overlay,
html.fx-low .burn-overlay,
html.fx-low .shock-overlay::before,
html.fx-low .screen-shake { animation: none !important; }
/* 低档：禁用日志列表 TransitionGroup 过渡动画，减少高频 DOM 操作 */
html.fx-low .log-fade-enter-active,
html.fx-low .log-fade-leave-active { transition: none !important; }

/* 中档：装饰粒子保留但降频（周期延长 2~3 倍），减少每秒 GPU 合成刷新次数 */
html.fx-medium .frozen-overlay::before, html.fx-medium .frozen-overlay::after,
html.fx-medium .burn-overlay::before, html.fx-medium .burn-overlay::after,
html.fx-medium .bleed-overlay::before, html.fx-medium .bleed-overlay::after,
html.fx-medium .poison-overlay::before, html.fx-medium .poison-overlay::after {
  animation-duration: 3s;
}
html.fx-medium .pet-aura-orb { animation-duration: 6s; }
html.fx-medium .shield-overlay::before { animation-duration: 3s; }
html.fx-medium .rt-log-item.drop-epic,
html.fx-medium .rt-log-item.drop-legendary,
html.fx-medium .rt-log-item.drop-mythic,
html.fx-medium .rt-log-item.drop-mythic .rt-log-part {
  animation-duration: 4s;
}
/* 中档状态主特效降频：原 0.45~1.5s 周期延长至 2~3s */
html.fx-medium .frozen-overlay { animation: frostPulse 3s ease-in-out infinite; }
html.fx-medium .burn-overlay { animation: burnFlicker 2s ease-in-out infinite alternate; }
html.fx-medium .shock-overlay::before { animation: shockBolt 2s ease-in-out infinite; }
html.fx-medium .shield-overlay::after { animation: shieldIcon 2.5s ease-in-out infinite alternate; }
html.fx-medium .crit-slash-line, html.fx-medium .crit-flash-radial { will-change: transform, opacity; }

/* 用户系统开启「降低动态效果」时：与低档等效，仅保留必要的状态/数值反馈 */
@media (prefers-reduced-motion: reduce) {
  .pet-aura-orb,
  .frozen-overlay::before, .frozen-overlay::after,
  .burn-overlay::before, .burn-overlay::after,
  .bleed-overlay::before, .bleed-overlay::after,
  .poison-overlay::before, .poison-overlay::after,
  .shield-overlay::before,
  .rt-log-item.drop-epic,
  .rt-log-item.drop-legendary,
  .rt-log-item.drop-mythic,
  .rt-log-item.drop-mythic .rt-log-part,
  .frozen-overlay,
  .burn-overlay,
  .shock-overlay::before,
  .shield-overlay::after { animation: none !important; }
}

/* =========================================================
   v3 战斗界面重制：暗墨战场 + 金线中轴 + 立绘卡框
   原则：只使用 transform / opacity / box-shadow 的轻量动画，
   不使用整块 filter: brightness()（会触发大面积重绘）
   ========================================================= */

.battle-stage {
  position: relative;
  padding: 12px 14px 12px;
  margin-bottom: 14px;
  border-radius: 18px;
  border: 1px solid rgba(201, 168, 94, 0.16);
  background:
    radial-gradient(120% 90% at 84% 0%, rgba(224, 117, 107, 0.12), transparent 62%),
    radial-gradient(90% 70% at 6% 100%, rgba(64, 96, 132, 0.2), transparent 62%),
    linear-gradient(160deg, #101520 0%, #0a0d14 55%, #070a0f 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.045), 0 22px 50px -34px rgba(0, 0, 0, 0.95);
  overflow: hidden;
  isolation: isolate;
}

.battle-stage::before {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -58%;
  width: 130%;
  height: 90%;
  transform: translateX(-50%);
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(201, 168, 94, 0.1), transparent 62%);
  border-top: 1px solid rgba(201, 168, 94, 0.09);
  pointer-events: none;
  z-index: -1;
}

.battle-stage.is-boss {
  border-color: rgba(224, 117, 107, 0.32);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.05),
    0 0 0 1px rgba(224, 117, 107, 0.08),
    0 26px 60px -34px rgba(0, 0, 0, 0.95),
    0 0 46px -18px rgba(224, 117, 107, 0.28);
}

/* 冲击顿帧：不再对整块使用 filter brightness，改为一次性白光叠层 */
.battle-stage.impact-punch {
  transform: scale(1.004);
  filter: none;
}

.battle-stage.impact-punch::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 30;
  pointer-events: none;
  background: radial-gradient(circle at 72% 46%, rgba(255, 248, 230, 0.18), transparent 58%);
  animation: stageImpactFlash 0.18s ease-out forwards;
}

@keyframes stageImpactFlash {
  0% { opacity: 0; }
  30% { opacity: 1; }
  100% { opacity: 0; }
}

/* ---------- 顶部信息条 ---------- */
.stage-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  min-height: 26px;
}

.round-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(201, 168, 94, 0.08);
  border: 1px solid rgba(201, 168, 94, 0.22);
  color: #d9b56a;
  font-size: 10px;
  letter-spacing: 0.12em;
}

.round-chip-num {
  font-family: 'Ma Shan Zheng', 'KaiTi', serif;
  font-size: 17px;
  line-height: 1;
  color: #fff3d4;
}

.stage-heading {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  font-size: 11px;
  color: #b3aa95;
}

.stage-zone {
  color: #9a927f;
  letter-spacing: 0.08em;
  white-space: nowrap;
}

.stage-dot {
  opacity: 0.45;
}

.stage-enemy-name {
  color: #efe3c8;
  font-weight: 600;
  letter-spacing: 0.06em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 16em;
}

.stage-badges {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
}

.stage-badges .result-badge {
  margin-left: 0;
}

.effect-badge,
.result-badge {
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 11px;
  letter-spacing: 0.06em;
}

/* ---------- 战场布局 ---------- */
.stage-arena {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 54px minmax(190px, 37%);
  gap: 10px;
  align-items: stretch;
  min-height: 196px;
}

.team-side {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  max-width: none;
  min-width: 0;
}

.side-caption {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0 2px 2px;
  font-size: 10px;
  letter-spacing: 0.16em;
  color: #9a927f;
}

.side-caption-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #7cd3a8;
  box-shadow: 0 0 9px rgba(124, 211, 168, 0.85);
}

.side-caption-count {
  margin-left: auto;
  padding: 0 7px;
  border-radius: 999px;
  border: 1px solid rgba(201, 168, 94, 0.18);
  color: #c9b98f;
  font-variant-numeric: tabular-nums;
}

/* 队员卡：头像 + 名字/血量 */
.fighter.member {
  gap: 10px;
  padding: 8px 10px;
  border-radius: 14px;
  background: linear-gradient(120deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.012));
  border: 1px solid rgba(255, 255, 255, 0.06);
  min-height: 60px;
}

.fighter.member .avatar-wrap {
  width: 44px;
  height: 44px;
}

.fighter.member .fighter-avatar {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  border: 1px solid rgba(233, 207, 149, 0.3);
  box-shadow: 0 7px 16px -10px rgba(0, 0, 0, 0.95);
}

.fighter-info {
  flex: 1;
  min-width: 0;
}

.fighter-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 5px;
}

.fighter-name {
  font-size: 12px;
  color: #f0e6d2;
  letter-spacing: 0.04em;
  margin-bottom: 0;
}

.fighter-line .hp-text {
  margin: 0 0 0 auto;
  color: #a9a091;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.fighter-info .hp-bar {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.06);
  overflow: hidden;
}

.fighter-info .hp-fill {
  border-radius: 999px;
  box-shadow: 0 0 10px rgba(255, 255, 255, 0.14);
}

/* 中轴 */
.stage-divider {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.divider-line {
  flex: 1;
  width: 1px;
  background: linear-gradient(180deg, transparent, rgba(201, 168, 94, 0.3), transparent);
}

.divider-glyph {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-family: 'Ma Shan Zheng', 'KaiTi', serif;
  font-size: 15px;
  color: #e9cf95;
  background: radial-gradient(circle at 34% 28%, rgba(246, 231, 193, 0.16), rgba(10, 13, 19, 0.9) 68%);
  border: 1px solid rgba(201, 168, 94, 0.3);
  box-shadow: 0 0 20px rgba(201, 168, 94, 0.2), inset 0 0 12px rgba(201, 168, 94, 0.12);
}

/* 敌方卡 */
.enemy-side {
  display: flex;
  align-items: center;
  justify-content: center;
  max-width: none;
  min-width: 0;
}

.enemy-card {
  width: 100%;
  gap: 10px;
  padding: 12px 12px 14px;
  border-radius: 16px;
  background:
    radial-gradient(120% 90% at 50% 0%, rgba(224, 117, 107, 0.14), transparent 64%),
    linear-gradient(168deg, rgba(31, 24, 27, 0.78), rgba(9, 11, 16, 0.94));
  border: 1px solid rgba(224, 117, 107, 0.24);
  box-shadow: 0 18px 40px -30px rgba(0, 0, 0, 0.95), inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.enemy-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}

.enemy-name {
  font-size: 12px;
  color: #f2e8d4;
  letter-spacing: 0.08em;
}

.enemy-card .tier-badge {
  position: static;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 9px;
  letter-spacing: 0.12em;
  background: rgba(224, 117, 107, 0.2);
  border: 1px solid rgba(224, 117, 107, 0.35);
  color: #ffd9d2;
}

.enemy-card .tier-badge.tier-elite {
  background: rgba(177, 140, 255, 0.16);
  border-color: rgba(177, 140, 255, 0.32);
  color: #e2d4ff;
}

.enemy-card .tier-badge.tier-normal {
  background: rgba(127, 182, 232, 0.14);
  border-color: rgba(127, 182, 232, 0.3);
  color: #d3e7ff;
}

.avatar-wrap.enemy-avatar-wrap {
  width: 116px;
  height: 116px;
  margin: 0 auto;
}

.enemy-card .enemy-avatar {
  width: 116px;
  height: 116px;
  border-radius: 18px;
  border: 1px solid rgba(224, 117, 107, 0.36);
  box-shadow: 0 14px 30px -18px rgba(0, 0, 0, 0.95), inset 0 0 22px rgba(224, 117, 107, 0.08);
  background: rgba(0, 0, 0, 0.35);
}

.enemy-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: inherit;
}

.enemy-card .enemy-emoji {
  font-size: 46px;
}

.enemy-hp {
  width: 100%;
}

.enemy-hp-bar {
  width: 100%;
  height: 9px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.07);
  overflow: hidden;
}

.enemy-hp-text {
  margin-top: 5px;
  text-align: center;
  color: #a9a091;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

/* 受击闪光：头像区域快速白闪，强化打击感（纯 opacity/transform） */
.fighter.hurt .avatar-wrap::after {
  content: '';
  position: absolute;
  inset: -3px;
  border-radius: 16px;
  pointer-events: none;
  z-index: 8;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0) 70%);
  animation: hitFlash 0.22s ease-out forwards;
}

@keyframes hitFlash {
  0% { opacity: 0; transform: scale(0.92); }
  35% { opacity: 0.95; transform: scale(1.04); }
  100% { opacity: 0; transform: scale(1.16); }
}

/* 伤害数字：更清晰的毛笔字 + 颜色光晕 */
.float-damage {
  font-family: 'Ma Shan Zheng', 'STKaiti', 'KaiTi', serif;
  font-weight: 900;
  letter-spacing: 0.02em;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.85), 0 0 16px currentColor;
}

/* ---------- 实时战报 ---------- */
.battle-log-zone {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid rgba(201, 168, 94, 0.1);
}

.battle-log-header {
  margin-bottom: 8px;
}

.battle-log-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.16em;
  color: #b3aa95;
}

.log-live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #7cd3a8;
  box-shadow: 0 0 8px rgba(124, 211, 168, 0.85);
  animation: livePulse 1.8s ease-in-out infinite;
}

@keyframes livePulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

.view-full-log-btn {
  border-radius: 999px;
  border: 1px solid rgba(201, 168, 94, 0.22);
  background: rgba(201, 168, 94, 0.07);
  color: #c9b98f;
  font-size: 10px;
  padding: 3px 10px;
}

.view-full-log-btn:hover {
  background: rgba(201, 168, 94, 0.14);
  color: #f0e2bf;
}

.battle-log-list {
  min-height: 0;
}

.battle-log-list-inner {
  gap: 3px;
}

.battle-log-item {
  padding: 3px 8px;
  font-size: 11px;
  color: #c9c0ad;
  background: transparent;
  border-left: 2px solid rgba(201, 168, 94, 0.16);
  border-radius: 3px;
}

.battle-log-avatar {
  width: 17px;
  height: 17px;
  border-radius: 50%;
}

/* 胜负演出与首领登场样式已抽到 BattleResultCinematic.vue（BattleStage 与演武场共用） */
.battle-stage :where(.result-cinematic-text) {
  font-family: 'Ma Shan Zheng', 'STKaiti', 'KaiTi', serif;
  letter-spacing: 0.2em;
  text-indent: 0.2em;
}

@media (max-width: 560px) {
  .battle-stage {
    padding: 10px;
    border-radius: 16px;
  }

  .stage-arena {
    grid-template-columns: minmax(0, 1fr) 28px minmax(116px, 36%);
    gap: 4px;
    min-height: 168px;
  }

  .stage-heading {
    max-width: 9em;
  }

  .stage-enemy-name {
    max-width: 7em;
  }

  .fighter.member {
    padding: 6px;
    gap: 8px;
    min-height: 50px;
  }

  .fighter.member .avatar-wrap,
  .fighter.member .fighter-avatar {
    width: 36px;
    height: 36px;
  }

  .fighter-name {
    font-size: 11px;
  }

  .fighter-line .hp-text {
    font-size: 9px;
  }

  .divider-glyph {
    width: 26px;
    height: 26px;
    font-size: 12px;
  }

  .enemy-card {
    padding: 9px;
    gap: 7px;
  }

  .avatar-wrap.enemy-avatar-wrap {
    width: 88px;
    height: 88px;
  }

  .enemy-card .enemy-avatar {
    width: 88px;
    height: 88px;
  }

  .enemy-name {
    font-size: 11px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .battle-stage::before,
  .log-live-dot,
  .pet-aura-orb,
  .stun-stars,
  .frozen-overlay,
  .burn-overlay,
  .bleed-overlay::before,
  .bleed-overlay::after,
  .poison-overlay,
  .shock-overlay,
  .shield-overlay {
    animation: none !important;
  }
}

/* ---------- 视角切换 ---------- */
.view-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(255, 255, 255, 0.07);
  flex: none;
}

.view-switch-btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: #8f8879;
  font-size: 10px;
  line-height: 1;
  padding: 4px 8px;
  border-radius: 999px;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
}

.view-switch-btn:hover {
  color: #d8c9a4;
}

.view-switch-btn.active {
  background: rgba(201, 168, 94, 0.2);
  color: #f6e2b5;
  box-shadow: inset 0 0 0 1px rgba(233, 207, 149, 0.22);
}

@media (max-width: 560px) {
  .view-switch-btn {
    font-size: 9px;
    padding: 3px 6px;
  }

  .stage-header {
    flex-wrap: wrap;
    row-gap: 6px;
  }

  .stage-heading {
    order: 4;
    flex-basis: 100%;
  }
}

/* =========================================================
   v4.1 三角阵型 + 环形血条（同心圆徽修正版）
   我方：尖角朝左后、底边对敌的三角；敌方：大立绘环徽
   环与头像共享同一几何容器：SVG 100% 铺满，头像用 inset 内缩
   旧版 .fighter.member .fighter-avatar 的 44px/12px 圆角优先级更高，
   这里全部用 .battle-stage 前缀提高优先级并显式覆盖尺寸
   ========================================================= */

.battle-stage {
  --medal: 132px;
  --medal-gap: 13px;
  --enemy-medal: 224px;
  --enemy-medal-gap: 15px;
}

.battle-stage .stage-arena {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 16px;
  align-items: center;
  max-width: 1000px;
  margin: 0 auto;
  min-height: 430px;
  padding: 30px 4px 6px;
}

.battle-stage .team-formation {
  position: relative;
  width: 300px;
  height: 380px;
}

.formation-caption {
  position: absolute;
  left: 2px;
  top: -26px;
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 10px;
  letter-spacing: 0.16em;
  color: #9a927f;
}

/* 成员节点：绝对定位成三角，不用 transform 定位（避免与受击抖动冲突） */
.battle-stage .fighter.member {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: var(--medal);
  padding: 0;
  min-height: 0;
  background: none;
  border: none;
  border-radius: 0;
}

.battle-stage .fighter.member.pos-apex {
  left: 0;
  top: calc(50% - 89px);
}

.battle-stage .fighter.member.pos-base-top {
  right: 0;
  top: 0;
}

.battle-stage .fighter.member.pos-base-bottom {
  right: 0;
  bottom: 0;
}

.battle-stage .fighter.member.pos-solo {
  left: calc(50% - var(--medal) / 2);
  top: calc(50% - 89px);
}

/* >3 人回退竖排 */
.battle-stage .team-formation.is-many {
  position: static;
  width: auto;
  height: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.battle-stage .team-formation.is-many .fighter.member {
  position: static;
  width: auto;
}

/* 圆徽：环 + 圆形立绘，同一个圆心 */
.battle-stage .medallion {
  position: relative;
  width: var(--medal);
  height: var(--medal);
  flex: none;
  border-radius: 50%;
  filter: drop-shadow(0 12px 22px rgba(0, 0, 0, 0.55));
}

.battle-stage .medallion-ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
}

.battle-stage .medallion .avatar-wrap {
  position: absolute;
  inset: var(--medal-gap);
  width: auto;
  height: auto;
  border-radius: 50%;
  overflow: hidden;
  background: radial-gradient(circle at 50% 35%, rgba(64, 76, 84, 0.9), rgba(10, 13, 18, 0.98));
}

.battle-stage .medallion .fighter-avatar {
  width: 100%;
  height: 100%;
  display: block;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid rgba(233, 207, 149, 0.28);
  box-shadow: inset 0 0 24px rgba(0, 0, 0, 0.35);
}

.battle-stage .medallion .fighter-avatar.placeholder {
  font-size: 34px;
}

.battle-stage .medallion .fighter-avatar.hero-portrait {
  object-fit: contain;
}

/* 状态覆盖层跟随圆形裁切 */
.battle-stage .medallion :is(.frozen-overlay, .burn-overlay, .bleed-overlay, .poison-overlay, .shock-overlay, .shield-overlay, .heal-overlay, .pet-aura) {
  border-radius: 50%;
}

.battle-stage .medallion .combo-shadow {
  border-radius: 50%;
}

.battle-stage .fighter.member .fighter-info {
  flex: none;
  width: 100%;
  text-align: center;
  margin-top: 0;
}

.battle-stage .fighter.member .fighter-name {
  font-size: 12px;
  line-height: 1.2;
  margin-bottom: 3px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.battle-stage .fighter.member .hp-text {
  margin: 0;
  font-size: 10px;
  letter-spacing: 0.02em;
  color: #a9a091;
}

/* 攻击位移改到圆徽整体，方向沿阵型→敌人 */
.battle-stage .fighter.member.attacking .fighter-avatar,
.battle-stage .fighter.enemy.attacking .fighter-avatar {
  animation: none;
}

.battle-stage .fighter.hurt .avatar-wrap::after {
  border-radius: 50%;
}

/* 敌方大圆徽 */
.battle-stage .enemy-side {
  display: flex;
  align-items: center;
  justify-content: center;
}

.battle-stage .fighter.enemy {
  position: static;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 0;
  background: none;
  border: none;
}

.battle-stage .enemy-medallion {
  width: var(--enemy-medal);
  height: var(--enemy-medal);
  filter: drop-shadow(0 20px 40px rgba(0, 0, 0, 0.6));
}

.battle-stage .enemy-medallion::before {
  content: '';
  position: absolute;
  inset: -22px;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--enemy-accent) 22%, transparent), transparent 68%);
  opacity: 0.65;
  pointer-events: none;
  z-index: -1;
}

.battle-stage .enemy-medallion .avatar-wrap {
  position: absolute;
  inset: var(--enemy-medal-gap);
  width: auto;
  height: auto;
  margin: 0;
  border-radius: 50%;
  overflow: hidden;
  background: radial-gradient(circle at 50% 35%, rgba(76, 54, 50, 0.9), rgba(10, 13, 18, 0.98));
}

.battle-stage .enemy-medallion .enemy-avatar {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  border: 1px solid rgba(224, 117, 107, 0.35);
  box-shadow: inset 0 0 34px rgba(224, 117, 107, 0.1);
}

.battle-stage .enemy-medallion .enemy-avatar-img {
  border-radius: 50%;
}

.battle-stage .enemy-medallion .enemy-emoji {
  font-size: 72px;
}

.battle-stage .enemy-info {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.battle-stage .enemy-info .tier-badge {
  position: static;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 9px;
  letter-spacing: 0.12em;
}

.battle-stage .enemy-info .enemy-name {
  font-size: 14px;
  letter-spacing: 0.1em;
}

.battle-stage .enemy-info .enemy-hp-text {
  margin: 0;
  font-size: 10px;
  color: #a9a091;
}

@media (max-width: 760px) {
  .battle-stage {
    --medal: 96px;
    --medal-gap: 10px;
    --enemy-medal: 160px;
    --enemy-medal-gap: 11px;
  }

  .battle-stage .stage-arena {
    gap: 8px;
    min-height: 340px;
    padding-top: 26px;
  }

  .battle-stage .team-formation {
    width: 220px;
    height: 300px;
  }

  .battle-stage .fighter.member {
    gap: 6px;
  }

  .battle-stage .fighter.member.pos-apex,
  .battle-stage .fighter.member.pos-solo {
    top: calc(50% - 67px);
  }

  .battle-stage .fighter.member .fighter-name {
    font-size: 11px;
  }
}

@media (max-width: 560px) {
  .battle-stage {
    --medal: 76px;
    --medal-gap: 8px;
    --enemy-medal: 132px;
    --enemy-medal-gap: 9px;
  }

  .battle-stage .stage-arena {
    gap: 4px;
    min-height: 260px;
    padding-top: 22px;
  }

  .battle-stage .team-formation {
    width: 176px;
    height: 238px;
  }

  .battle-stage .fighter.member.pos-apex,
  .battle-stage .fighter.member.pos-solo {
    top: calc(50% - 55px);
  }

  .battle-stage .fighter.member .fighter-name {
    font-size: 10px;
  }

  .battle-stage .fighter.member .hp-text {
    font-size: 8px;
  }

  .battle-stage .enemy-info .enemy-name {
    font-size: 11px;
  }

  .battle-stage .enemy-medallion .enemy-emoji {
    font-size: 44px;
  }
}
.battle-field { position: relative; isolation: isolate; container-type: inline-size; }
.cast-viewport { position:relative; overflow:hidden; border-radius:14px; isolation:isolate; }
.cast-camera { transform-origin:0 0; }
.rage-impact { position:absolute; inset:0; overflow:hidden; color:var(--ink); pointer-events:none; z-index:17; background:radial-gradient(ellipse,transparent 38%,#04162270); animation:rage-edge var(--duration) both; }
.rage-impact b { position:absolute; bottom:6%; left:50%; translate:-50%; padding:4px 24px; font:700 19px var(--ui-font-serif,serif); letter-spacing:.25em; white-space:nowrap; text-shadow:0 0 8px currentColor; background:linear-gradient(90deg,transparent,#07131dee 30% 70%,transparent); }
.rage-impact i { position:absolute; top:50%; left:50%; width:36%; height:2px; background:linear-gradient(90deg,transparent,currentColor,#fff7df); transform-origin:left center; animation:rage-beam var(--duration) both; }
.rage-impact.medicine i { height:9px; border-radius:100% 0; }
.rage-impact.fire i { height:6px; clip-path:polygon(0 15%,80% 0,100% 50%,60% 100%); }
.rage-impact.guard i { height:4px; box-shadow:0 6px 0 currentColor; }
.rage-impact.array i { height:1px; box-shadow:0 0 6px 1px currentColor; }
@keyframes rage-edge { 0% { opacity:0 } 34%,72% {opacity:1} 100% {opacity:0} }
@keyframes rage-beam { from {transform:rotate(var(--angle)) translateX(155%)} 33% {transform:rotate(var(--angle)) translateX(52%)} to {transform:rotate(var(--angle)) translateX(185%)} }
.tracking .cast-camera { will-change:transform; }
.tracking::after { content:''; position:absolute; inset:0; pointer-events:none; box-shadow:inset 0 0 38px #06101caa; border-block: 2px solid #ffe5a671; }
/* 顿帧：暴击/重击瞬间冻结场内 CSS 动画（pixelfx 画布走 rAF 不受影响） */
.battle-field.is-hitstop *, .battle-field.is-hitstop *::before, .battle-field.is-hitstop *::after { animation-play-state: paused !important; }
@media (prefers-reduced-motion: reduce) { .battle-field.is-hitstop * { animation-play-state: running; } }
.battle-stage { background: linear-gradient(155deg, #1d292c, #10181e 62%, #161d24); border-color: #bdac7952; }
.battle-stage.tier-elite { border-color: #ca9d6595; }
.sound-switch { flex: none; color: #b9cbc7; font-size: 10px; }
.sound-switch[aria-pressed='true'] { color: #f1d8a5; }
@media (max-width: 560px) {
  .stage-header { flex-wrap: wrap; gap: 5px; }
  .sound-switch { padding: 4px 5px; }
}
.battle-stage.is-boss { border-color: #e08c6f9a; box-shadow: inset 0 0 32px #963d2a25; }
.battle-action-strip {
  display: flex; align-items: center; gap: 8px; min-height: 34px; min-width: 0;
  margin-bottom: 6px; padding: 3px 8px; color: #d7cec0;
  border: 1px solid #a595652e; border-radius: 4px;
  background: linear-gradient(90deg, #c7b98917, transparent 82%);
  font-size: 11px;
}
.battle-action-strip strong { color: var(--action-color, #efdbab); flex-shrink: 0; max-width: 49%; }
.action-source, .action-target, .battle-action-strip strong { white-space: nowrap; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.action-target { color: #a6b7b8; }
.action-seal { flex: none; border: 1px solid currentColor; color: var(--action-color, #d8bb82); border-radius: 3px; padding: 1px 3px; }
.battle-stage .battle-field .fighter.attacking .medallion,
.battle-stage .battle-field :deep(.td-unit.attacking .unit-art) {
  animation: none;
  filter: drop-shadow(0 0 9px #e7d5ad42);
}
.battle-stage .battle-field .fighter.evading .medallion,
.battle-stage .battle-field :deep(.td-unit.evading .unit-art) {
  animation: battle-evade min(var(--beat-ms), calc(250ms * var(--motion-duration-scale))) ease-out;
}
@keyframes battle-evade { 25% { translate: 0 -4px; opacity: .48; } 100% { translate: none; } }
.quality-low :deep(.td-dust) { display: none; }
.quality-low .fighter.hurt *, .quality-low :deep(.td-unit.hurt .unit-art), .quality-low :deep(.td-unit.hurt .unit-hitflash),
.battle-stage.quality-low .battle-field .fighter.evading .medallion, .battle-stage.quality-low .battle-field :deep(.td-unit.evading .unit-art) { animation: none; }
@container (max-width: 455px) {
  .battle-stage .stage-arena {
    --medal: clamp(46px, 21cqw, 78px);
    --medal-gap: clamp(5px, 2.3cqw, 8px);
    --enemy-medal: clamp(70px, 36cqw, 132px);
    --enemy-medal-gap: clamp(6px, 2.5cqw, 10px);
    grid-template-columns: minmax(0, 1fr) minmax(0, 22px) minmax(0, 39%);
    gap: 4px;
  }
  .battle-stage .team-formation { width: 100%; }
  .battle-stage .enemy-side, .battle-stage .fighter.enemy { min-width: 0; }
  .battle-stage .enemy-info { max-width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .battle-stage .battle-field .fighter.attacking .medallion, .battle-stage .battle-field .fighter.evading .medallion,
  .battle-stage .battle-field :deep(.td-unit.attacking .unit-art), .battle-stage .battle-field :deep(.td-unit.evading .unit-art) { animation: none; opacity: 1; }
}
.boss-intent { display: flex; flex-wrap: wrap; gap: 5px 10px; align-items: baseline; padding: 6px 10px; font-size: 11px; color: #e5c5aa; background: #4a2e286e; border-left: 2px solid #d7a771; }
.boss-intent.strike { color: #ffdbb7; background: #582d32ba; border-color: #f29178; }
.boss-intent small { color: #ebbc9d; }
.resource-legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 12px; padding: 5px 4px 0; font-size: 10px; }
.shield-key { color: #ffe1a2; }
.spirit-key { color: #bceaff; }
.battle-stage .enemy-side.pack-formation {
  --enemy-medal: clamp(37px, 16cqw, 108px);
  --enemy-medal-gap: clamp(4px, 1.8cqw, 9px);
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(2, 1fr);
  align-self: stretch; justify-items: center; align-items: center; min-width: 0;
}
.pack-formation .fighter.front { grid-area: 1 / 1 / 3 / 2; }
.pack-formation .fighter.rear { grid-area: 1 / 2; }
.pack-formation .fighter.flank { grid-area: 2 / 2; }
.battle-stage .pack-formation .fighter.enemy { gap: 3px; width: 100%; }
.battle-stage .pack-formation .fighter-info { width: 100%; text-align: center; }
.battle-stage .pack-formation .enemy-name { font-size: clamp(8px, 2.7cqw, 14px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.battle-stage .pack-formation .enemy-hp-text { font-size: clamp(7px, 2.35cqw, 12px); white-space: nowrap; }
.battle-stage .pack-formation .tier-badge { font-size: 8px; padding-inline: 3px; }
@container (max-width: 455px) {
  .battle-stage .has-pack .stage-arena { grid-template-columns: minmax(0,1fr) 12px minmax(0,44%); }
  .battle-stage .enemy-side.pack-formation { --enemy-medal: clamp(36px, 16cqw, 72px); }
}

/* =========================================================
   第 6 步：界面框架换皮 —— 墨金卷轴 / 令牌
   全部追加在末尾，只覆盖外观，不改布局与交互
   ========================================================= */

/* 顶栏：墨色卷轴条 + 上下鎏金线 + 两端轴头 */
.battle-stage .stage-header {
  position: relative;
  padding: 6px 12px;
  background: linear-gradient(90deg, transparent 0%, #121a1fe6 5%, #121a1fe6 95%, transparent 100%);
  border-top: 1px solid #c9a85e55;
  border-bottom: 1px solid #c9a85e55;
  box-shadow: inset 0 1px 0 #fff3d412, inset 0 -1px 0 #fff3d412;
}
.battle-stage .stage-header::before,
.battle-stage .stage-header::after {
  content: ''; position: absolute; top: -3px; bottom: -3px; width: 5px; border-radius: 3px;
  background: linear-gradient(180deg, #e9cf95, #8a6a2f 55%, #d8bb82); box-shadow: 0 0 6px #000a;
}
.battle-stage .stage-header::before { left: 0; }
.battle-stage .stage-header::after { right: 0; }

/* 回合牌 → 鎏金令牌（切角 + 内发光） */
.battle-stage .round-chip {
  border-radius: 3px;
  padding: 4px 12px;
  background: linear-gradient(180deg, #2a2118, #17130e);
  border: 1px solid #c9a85e88;
  box-shadow: inset 0 0 0 1px #00000080, inset 0 1px 0 #ffe7a833, 0 0 10px #c9a85e26;
  color: #e6c887;
  clip-path: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px);
}
.battle-stage .round-chip-num { font-size: 19px; color: #fff3d4; text-shadow: 0 0 8px #ffd70066; }

.battle-stage .stage-zone { color: #a79a7c; letter-spacing: 0.16em; }
.battle-stage .stage-dot { color: #c9a85e; opacity: 0.8; }
.battle-stage .stage-enemy-name {
  color: #f6ead0; font-family: 'STKaiti', 'KaiTi', serif; font-size: 13px; text-shadow: 0 1px 4px #000a;
}

/* 状态徽标 → 令牌 */
.battle-stage .effect-badge,
.battle-stage .stage-badges .result-badge {
  border-radius: 3px; padding: 3px 12px; font-weight: 600;
  border: 1px solid currentColor;
  background: linear-gradient(180deg, #1b2328e6, #12181ce6);
  box-shadow: 0 0 10px color-mix(in srgb, currentColor 35%, transparent);
  clip-path: polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px);
}

/* 视角切换 / 音效 → 墨玉按钮组 */
.battle-stage .view-switch { border-radius: 3px; background: #0d1317d9; border: 1px solid #c9a85e4d; }
.battle-stage .view-switch-btn { border-radius: 2px; color: #9a927f; }
.battle-stage .view-switch-btn.active {
  background: linear-gradient(180deg, #c9a85e40, #c9a85e1f);
  color: #fff3d4;
  box-shadow: inset 0 0 0 1px #e9cf9555, 0 0 8px #c9a85e33;
}
.battle-stage .sound-switch { border: 1px solid #c9a85e33; border-radius: 3px; padding: 4px 7px; background: #0d131799; }

/* 行动条 → 卷轴条（左右轴头 + 属性色墨痕 + 朱红方印） */
.battle-stage .battle-action-strip {
  position: relative;
  min-height: 38px; padding: 5px 14px;
  border: 0; border-radius: 0;
  background:
    linear-gradient(90deg, transparent, #141b20f2 5%, #141b20f2 95%, transparent),
    linear-gradient(90deg, color-mix(in srgb, var(--action-color, #c9a85e) 22%, transparent), transparent 70%);
  border-top: 1px solid color-mix(in srgb, var(--action-color, #c9a85e) 45%, transparent);
  border-bottom: 1px solid color-mix(in srgb, var(--action-color, #c9a85e) 45%, transparent);
  box-shadow: inset 0 0 18px color-mix(in srgb, var(--action-color, #c9a85e) 12%, transparent);
}
.battle-stage .battle-action-strip::before,
.battle-stage .battle-action-strip::after {
  content: ''; position: absolute; top: -3px; bottom: -3px; width: 5px; border-radius: 3px;
  background: linear-gradient(180deg, #e9cf95, #8a6a2f 55%, #d8bb82); box-shadow: 0 0 6px #000a;
}
.battle-stage .battle-action-strip::before { left: 0; }
.battle-stage .battle-action-strip::after { right: 0; }
.battle-stage .action-seal {
  display: inline-grid; place-items: center; width: 22px; height: 22px; padding: 0;
  border: 0; border-radius: 3px;
  background: linear-gradient(180deg, #b83a2e, #8a241c);
  color: #fff3e0; font: 700 13px/1 'STKaiti', 'KaiTi', serif;
  box-shadow: inset 0 0 0 1px #ffbfa833, 0 1px 4px #000a, 0 0 10px color-mix(in srgb, var(--action-color, #c9a85e) 30%, transparent);
}
.battle-stage .battle-action-strip strong {
  font-size: 13px; letter-spacing: 0.06em;
  text-shadow: 0 0 10px color-mix(in srgb, var(--action-color, #c9a85e) 55%, transparent);
}
.battle-stage .action-source { color: #b9b09b; }
.battle-stage.is-practice .battle-log-zone { padding: 0; margin: 4px 0; border: 0; }
.battle-stage.is-practice .battle-action-strip { margin: 0; }
.battle-stage.is-practice .stage-heading { display: none; }
.battle-stage.is-practice .stage-badges { margin-inline-end: auto; }
.battle-stage .view-switch-btn { min-height: 32px; font-size: 12px; padding: 5px 9px; }
.battle-stage .stage-heading { min-width: 0; }
.battle-stage .stage-header .stage-enemy-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.battle-stage .battle-field { border-radius: 14px; overflow: hidden; }
@media (max-width: 560px) {
  .battle-stage.arena { padding: 7px; }
  .battle-stage .stage-header { padding: 5px 3px; gap: 4px; }
  .battle-stage .view-switch-btn { padding-inline: 6px; font-size: 11px; }
  .battle-stage .stage-header .stage-heading { justify-content: center; }
  .battle-stage .resource-legend { margin: 4px 0; font-size: 10px; }
  .battle-stage .battle-log-zone .battle-log-list { max-height: 66px; overflow: hidden; }
}
.battle-stage .chain-readout {
  position: absolute; z-index: 20; top: 7px; left: 0; padding: 5px 30px 7px 13px;
  pointer-events: none; color: #f7ddac; font: 700 13px/1.12 'KaiTi', serif;
  text-shadow: 0 2px 3px #051419; background: linear-gradient(102deg,#071b23ef 15%,#0b232acf 77%,transparent 78%);
}
.chain-readout b { display: inline-block; font: italic 900 29px/1 Georgia,serif; margin-right: 4px; color: #fff4cb; }
.chain-readout strong { margin-left: 9px; color: #adf6ed; letter-spacing: .1em; }
.chain-readout small { font: 11px/1.2 system-ui; color: #c1d9d4; }
.chain-readout em { font: 700 14px/1 Georgia; color: #ffdf96; }
.chain-readout.perfect b { color: #ffca69; text-shadow: 0 0 11px #ff8b32; }
.chain-line { display: flex; gap: 4px; margin: 4px 0; transform: skewX(-30deg); }
.chain-line i { flex: 1; height: 4px; background: #e4f6ef38; }
.chain-line i.landed { background: #91eee1; box-shadow: 0 0 7px #76ffe79a; }
.perfect .chain-line i { background: #ffdb89; box-shadow: 0 0 7px #ffd888; }
.chain-line i.miss { background: #cb756d; }
@media (prefers-reduced-motion: no-preference) {
  .battle-stage:not(.quality-low) .chain-readout b { animation: count-hit .19s ease-out; }
  @keyframes count-hit { from { transform: translateX(-4px) scale(1.48); } }
}

/* 实时战报 → 卷轴底 + 金色刻线 */
.battle-stage .battle-log-zone {
  margin-top: 12px; padding: 10px 12px 8px;
  border-top: 1px solid #c9a85e4d;
  background: linear-gradient(180deg, #0e1418b3, #0b1014d9);
  box-shadow: inset 0 1px 0 #fff3d410;
}
.battle-stage .battle-log-title { color: #d8c08c; letter-spacing: 0.22em; }
.battle-stage .battle-log-title::after {
  content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, #c9a85e66, transparent);
}
.battle-stage .view-full-log-btn { border-radius: 3px; border-color: #c9a85e55; background: #c9a85e14; color: #e6c887; }
.battle-stage :where(.battle-log-item) {
  padding: 4px 10px;
  border-left: 2px solid #c9a85e55; border-radius: 0 3px 3px 0;
  background: linear-gradient(90deg, #c9a85e14, transparent 70%);
}
.battle-stage .battle-log-avatar { box-shadow: 0 0 0 1px #c9a85e66; }

/* 首领意图 → 朱红令牌（左侧"警"字印 + 脉动） */
.battle-stage .boss-intent {
  position: relative; align-items: center; gap: 6px 12px;
  margin-top: 8px; padding: 7px 14px 7px 30px;
  border: 0; border-radius: 0;
  background: linear-gradient(90deg, #4a1d1cf2, #2a1414e6 70%, transparent);
  border-top: 1px solid #ef977966; border-bottom: 1px solid #ef977966;
  box-shadow: inset 0 0 22px #b3412e33;
}
.battle-stage .boss-intent.strike { background: linear-gradient(90deg, #5c1f1ff2, #2f1416e6 70%, transparent); }
.battle-stage .boss-intent::before {
  content: '警'; position: absolute; left: 6px; top: 50%; translate: 0 -50%;
  display: grid; place-items: center; width: 18px; height: 18px; border-radius: 3px;
  background: linear-gradient(180deg, #b83a2e, #8a241c); color: #fff3e0;
  font: 700 11px/1 'STKaiti', 'KaiTi', serif;
  animation: boss-intent-pulse 1.6s ease-in-out infinite;
}
.battle-stage .boss-intent span { letter-spacing: 0.18em; }
.battle-stage .boss-intent strong { font-family: 'STKaiti', 'KaiTi', serif; font-size: 14px; letter-spacing: 0.06em; }
@keyframes boss-intent-pulse { 0%, 100% { box-shadow: 0 0 6px #b3412e99; } 50% { box-shadow: 0 0 14px #ff8a6bcc; } }
@media (prefers-reduced-motion: reduce) { .battle-stage .boss-intent::before { animation: none; } }
.orb-loot { position:absolute; z-index:25; top:46%; left:50%; transform:translateX(-50%); color:#ffdf96; padding:10px 20px; white-space:nowrap; background:#051622ef; border-block:1px solid #ecca83; }
.field-tools { display:grid; grid-template-columns:1.55fr repeat(5,1fr); gap:3px; }
.field-tools button { color:#ffe5b4; font:600 12px system-ui; min-height:42px; padding:0; background:linear-gradient(165deg,#23464c,#0e2029); border:1px solid #dcb97050; border-radius:5px; }
.field-tools button[aria-pressed=true] { color:#85ffda; border-color:currentColor; }
.battle-report { font:13px/1.8 system-ui; color:#e0efe7; max-height:26dvh; overflow:auto; }
.battle-report summary { padding:8px 0; color:#f5d497; cursor:pointer; }
.battle-stage.cinema { position:fixed!important; inset:0; background:#07141f; margin:0; z-index:9010; height:100dvh; max-width:none; overflow:auto; padding:max(8px,env(safe-area-inset-top)) 6px max(8px,env(safe-area-inset-bottom)); box-sizing:border-box; }
.battle-stage.cinema :deep(.td-arena) { height:calc(100dvh - 326px); }
.battle-stage.cinema { color:#e8d4ae; }
.battle-stage.cinema :is(.resource-legend,.battle-log-list,.battle-log-header) { display:none; }
@media (orientation:landscape) and (max-width:1366px) {
  .battle-stage.cinema :deep(.td-arena) { height:clamp(200px,calc(100dvh - 192px),74dvh); }
  .battle-stage.cinema { padding-inline:max(8px,env(safe-area-inset-left)) max(8px,env(safe-area-inset-right)); }
  .battle-stage .field-tools { gap:5px; }
  .battle-stage .battle-report { max-height:32dvh; }
  .battle-stage.is-practice { padding:5px; }
}
@media (max-width:700px) and (orientation:portrait) {
 .battle-stage:not(.is-practice) :is(.battle-log-list,.resource-legend,.battle-log-header,.stage-badges) { display:none; }
 .battle-stage .battle-log-zone { margin:0; padding:4px; }
 .battle-stage:not(.is-practice) .stage-header { margin-bottom:4px; }
 .battle-stage .battle-action-strip { margin:0 0 4px; }
 .battle-stage .chain-readout { top:39%; }
 .battle-stage .stage-header { flex-wrap:nowrap; }
 .battle-stage .stage-zone,.battle-stage .stage-dot { display:none; }
}
</style>
