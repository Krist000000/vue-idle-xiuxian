<template>
  <div class="long-term-page fade-in-up">
    <div class="glass-card lt-header">
      <h2 class="sect-title">长生 · 道果树 / 九转 / 赛季</h2>
      <div class="lt-tabs">
        <button v-for="t in tabs" :key="t.key" class="btn btn-small" :class="activeTab === t.key ? 'btn-primary' : 'btn-outline'" @click="activeTab = t.key">{{ t.label }}</button>
      </div>
    </div>

    <!-- 道果树 -->
    <div v-if="activeTab === 'fruit'" class="glass-card">
      <h3 class="section-title">道果树（账号级永久加点 · 全队生效）</h3>
      <div class="lt-hint">道果点 {{ playerStore.daoFruit.points }} · 轮回道果 {{ playerStore.reincarnationFruit }} 枚。每系两基础+两进阶互斥+一终结（需本系≥3点）。</div>
      <div v-for="school in schools" :key="school" class="lt-school">
        <div class="lt-school-title">{{ school }}系（已投 {{ invested(school) }} 点）</div>
        <div class="lt-grid">
          <div v-for="n in nodesOf(school)" :key="n.id" class="lt-card" :class="{ active: lit(n.id), locked: !canLit(n.id).ok && !lit(n.id) }">
            <div class="lt-card-head"><span class="lt-card-name">{{ n.name }}</span><span class="lt-tag">{{ n.cost }}点</span></div>
            <div class="lt-card-desc">{{ n.desc }}</div>
            <div class="lt-hint" v-if="n.exclusive">与「{{ nameOf(n.exclusive) }}」互斥</div>
            <button class="btn btn-small" :class="lit(n.id) ? 'btn-success' : 'btn-primary'" :disabled="lit(n.id) || !canLit(n.id).ok" @click="doAllocate(n.id)">
              {{ lit(n.id) ? '已点亮' : '点亮' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 九转 -->
    <div v-if="activeTab === 'cycle'" class="glass-card">
      <h3 class="section-title">九转轮回（金仙六十级满经验 + 轮回道果一枚）</h3>
      <div class="lt-hint">转生重置等级/境界/天赋，保留参悟/刻印/合击/专属装备。每转+3道果点、刻印槽+1（四转封顶5槽）。三转起解锁轮回·N转修饰档。</div>
      <div class="lt-grid">
        <div v-for="m in members" :key="m.id" class="lt-card">
          <div class="lt-card-head"><span class="lt-card-name">{{ m.name }}</span><span class="lt-tag">{{ m.heroProgression?.cycle || 1 }}转</span></div>
          <div class="lt-card-desc">{{ m.heroProgression?.level || 1 }}级 · {{ realmName(m.heroProgression?.unlockedRealm) }}</div>
          <div class="lt-hint" v-if="cycleTitle(m)">{{ cycleTitle(m) }}</div>
          <button class="btn btn-small btn-primary" :disabled="!canRe(m)" @click="doReincarnate(m.id)">
            {{ (m.heroProgression?.cycle || 1) >= 9 ? '已圆满' : '转生' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 赛季 -->
    <div v-if="activeTab === 'season'" class="glass-card">
      <h3 class="section-title">赛季（第{{ playerStore.season.season }}季 · 第{{ playerStore.season.week }}/8周）</h3>
      <div class="lt-hint">天命印 {{ playerStore.season.omenMarks }} 枚 · 本周已获 {{ playerStore.season.weeklyGained }}/60 · 心魔塔最佳 {{ playerStore.season.bestTowerFloor }} 层</div>
      <div class="lt-sub">周常任务</div>
      <div class="lt-grid">
        <div v-for="t in weeklyTasks" :key="t.id" class="lt-card" :class="{ active: claimed(t.id) }">
          <div class="lt-card-head"><span class="lt-card-name">{{ t.name }}</span><span class="lt-tag">+{{ t.reward }}印</span></div>
          <div class="lt-card-desc">进度 {{ progressOf(t.track) }}/{{ t.target }}</div>
          <button class="btn btn-small" :class="claimed(t.id) ? 'btn-success' : 'btn-primary'" :disabled="claimed(t.id) || progressOf(t.track) < t.target" @click="doClaimTask(t.id)">
            {{ claimed(t.id) ? '已领' : '领取' }}
          </button>
        </div>
      </div>
      <div class="lt-sub">天命印商店</div>
      <div class="lt-grid">
        <div v-for="item in shop" :key="item.id" class="lt-card">
          <div class="lt-card-head"><span class="lt-card-name">{{ item.name }}</span><span class="lt-tag">{{ item.price }}印</span></div>
          <div class="lt-card-desc">{{ item.weeklyLimit ? '周限购' + item.weeklyLimit : '季限购' + item.seasonLimit }} · 已购 {{ bought(item.id) }}</div>
          <button class="btn btn-small btn-primary" :disabled="playerStore.season.omenMarks < item.price" @click="doBuy(item.id)">兑换</button>
        </div>
      </div>
      <div class="lt-row">
        <button class="btn btn-small btn-outline" @click="doAdvanceWeek">进入下一周</button>
        <button class="btn btn-small btn-outline" @click="doClaimMilestones">领取塔里程碑</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useMessage } from 'naive-ui'
import { usePlayerStore } from '../stores/player'
import { DAO_FRUIT_TREE, DAO_FRUIT_MAP, DAO_FRUIT_SCHOOLS, canAllocate, schoolInvested } from '../plugins/daoFruit.js'
import { canReincarnate, CYCLE_TITLES, CYCLE_MAX } from '../plugins/reincarnation.js'
import { WEEKLY_TASKS, SEASON_SHOP } from '../plugins/season.js'
import { HERO_REALMS } from '../plugins/heroProgression'

const playerStore = usePlayerStore()
const message = useMessage()
const tabs = [{ key: 'fruit', label: '道果树' }, { key: 'cycle', label: '九转' }, { key: 'season', label: '赛季' }]
const activeTab = ref('fruit')
const schools = DAO_FRUIT_SCHOOLS
const nodesOf = s => DAO_FRUIT_TREE.filter(n => n.school === s)
const nameOf = id => DAO_FRUIT_MAP[id]?.name || id
const lit = id => playerStore.daoFruit.nodes.includes(id)
const invested = s => schoolInvested(playerStore.daoFruit.nodes, s)
const canLit = id => canAllocate(playerStore.daoFruit, id)
const members = computed(() => playerStore.sectMembers || [])
const realmName = i => HERO_REALMS[i]?.name || ''
const cycleTitle = m => CYCLE_TITLES[m.heroProgression?.cycle] || ''
const canRe = m => canReincarnate(m.heroProgression, playerStore.reincarnationFruit).ok
const weeklyTasks = WEEKLY_TASKS
const shop = SEASON_SHOP
const claimed = id => playerStore.season.claimed.includes(id)
const progressOf = track => playerStore.season.progress[track] || 0
const bought = id => playerStore.season.purchases[id] || 0
function notify(res) { if (res?.message) message[res.success ? 'success' : 'warning'](res.message) }
function doAllocate(id) { notify(playerStore.allocateDaoFruitNode(id)) }
function doReincarnate(id) { notify(playerStore.reincarnateMember(id)) }
function doClaimTask(id) { notify(playerStore.seasonClaimTask(id)) }
function doBuy(id) { notify(playerStore.seasonBuy(id)) }
function doAdvanceWeek() { notify(playerStore.seasonAdvanceWeek()) }
function doClaimMilestones() { notify(playerStore.seasonClaimMilestones(playerStore.tower?.highestFloor || 0)) }
</script>

<style scoped>
.long-term-page { padding: 16px; display: flex; flex-direction: column; gap: 16px; }
.lt-header { display: flex; flex-direction: column; gap: 12px; }
.lt-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
.lt-hint { font-size: 12px; opacity: 0.7; margin: 4px 0; }
.lt-sub { font-size: 14px; font-weight: 600; margin: 12px 0 6px; }
.lt-school { margin-bottom: 14px; }
.lt-school-title { font-size: 14px; font-weight: 600; margin-bottom: 6px; }
.lt-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; }
.lt-card { border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 6px; }
.lt-card.active { border-color: var(--primary-color, #63e2b7); }
.lt-card.locked { opacity: 0.55; }
.lt-card-head { display: flex; justify-content: space-between; align-items: center; }
.lt-card-name { font-weight: 600; }
.lt-tag { font-size: 11px; opacity: 0.7; }
.lt-card-desc { font-size: 12px; opacity: 0.85; }
.lt-row { display: flex; gap: 8px; margin-top: 12px; }
</style>