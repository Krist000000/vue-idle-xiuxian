<template>
  <div class="deep-play-page fade-in-up">
    <div class="glass-card dp-header">
      <h2 class="sect-title">演武 · 深度玩法</h2>
      <div class="dp-tabs">
        <button v-for="t in tabs" :key="t.key" class="btn btn-small" :class="activeTab === t.key ? 'btn-primary' : 'btn-outline'" @click="activeTab = t.key">{{ t.label }}</button>
      </div>
    </div>

    <!-- 阵势 -->
    <div v-if="activeTab === 'formation'" class="glass-card">
      <h3 class="section-title">阵势（全队共享，同时仅启用一套）</h3>
      <div class="dp-grid">
        <div v-for="f in formations" :key="f.id" class="dp-card" :class="{ active: playerStore.formation.active === f.id, locked: f.unlockRealm > maxRealm }">
          <div class="dp-card-head"><span class="dp-card-name">{{ f.name }}</span><span class="dp-tag">{{ f.cost }}</span></div>
          <div class="dp-card-desc">{{ f.desc }}</div>
          <div class="dp-mastery">熟练 Lv.{{ masteryOf(f.id).level || 0 }}（{{ masteryOf(f.id).battles || 0 }} 场）· 加成 +{{ (masteryBonus(f.id) * 100).toFixed(1) }}%</div>
          <div v-if="f.unlockRealm > maxRealm" class="dp-hint">需{{ realmName(f.unlockRealm) }}解锁</div>
          <button v-else class="btn btn-small" :class="playerStore.formation.active === f.id ? 'btn-success' : 'btn-primary'" @click="doSetFormation(f.id)">
            {{ playerStore.formation.active === f.id ? '已启用' : '启用' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 合击 -->
    <div v-if="activeTab === 'combo'" class="glass-card">
      <h3 class="section-title">合击（槽位 {{ comboSlots }} · 残页累计 20 张解锁一式）</h3>
      <div class="dp-hint">槽位随最高境界/转数提升（合体1/二转2/三转3）。合击不占个人技能栏，需双方同时在场。</div>
      <div class="dp-grid">
        <div v-for="c in combos" :key="c.id" class="dp-card" :class="{ active: playerStore.comboState.equipped.includes(c.id) }">
          <div class="dp-card-head"><span class="dp-card-name">{{ c.name }}</span><span class="dp-tag">{{ c.heroes.map(heroName).join('·') }}</span></div>
          <div class="dp-card-desc">{{ c.desc }}</div>
          <div class="dp-mastery">残页 {{ pagesOf(c.id) }}/20 · 冷却 {{ c.cd }} 回合 · 每场 {{ c.cap }} 次</div>
          <button v-if="!isUnlocked(c.id)" class="btn btn-small btn-outline" disabled>未解锁</button>
          <button v-else class="btn btn-small" :class="playerStore.comboState.equipped.includes(c.id) ? 'btn-success' : 'btn-primary'" @click="doEquipCombo(c.id)">
            {{ playerStore.comboState.equipped.includes(c.id) ? '已装配' : '装配' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 战意 -->
    <div v-if="activeTab === 'intent'" class="glass-card">
      <h3 class="section-title">战意（技能释放策略）</h3>
      <div class="member-select-row">
        <select v-model="selectedMemberId" class="dp-select">
          <option v-for="m in members" :key="m.id" :value="m.id">{{ m.name }} · {{ m.schoolName || m.school }}</option>
        </select>
        <select v-model="intentMode" class="dp-select">
          <option value="priority">优先级模式</option>
          <option value="rotation">轮转模式</option>
        </select>
      </div>
      <div v-if="selectedLoadout" class="dp-intent-list">
        <div v-for="(sid, idx) in intentOrder" :key="sid" class="dp-intent-row">
          <span class="dp-intent-idx">{{ idx + 1 }}</span>
          <span class="dp-intent-name">{{ skillName(sid) }}</span>
          <select v-model="intentRules[sid]" class="dp-select dp-cond">
            <option value="">无条件</option>
            <option v-for="c in conditions" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
          <button class="btn btn-small btn-outline" :disabled="idx === 0" @click="move(idx, -1)">↑</button>
          <button class="btn btn-small btn-outline" :disabled="idx === intentOrder.length - 1" @click="move(idx, 1)">↓</button>
        </div>
      </div>
      <div class="dp-actions">
        <button class="btn btn-small btn-success" @click="saveIntent">保存战意</button>
        <button class="btn btn-small btn-primary" @click="savePreset">存为预设</button>
      </div>
      <div v-if="playerStore.intentPresets.length" class="dp-presets">
        <span class="dp-hint">预设：</span>
        <span v-for="(p, idx) in playerStore.intentPresets" :key="idx" class="dp-preset">
          {{ p.name }} <button class="btn btn-small btn-outline" @click="applyPreset(idx)">套用</button>
          <button class="btn btn-small btn-outline" @click="delPreset(idx)">删</button>
        </span>
      </div>
    </div>

    <!-- 天命 -->
    <div v-if="activeTab === 'omen'" class="glass-card">
      <h3 class="section-title">天命词缀（天命印 {{ playerStore.omens.marks }} · 周上限 60）</h3>
      <div class="dp-hint">天命同时强化敌方与提升我方奖励，按难度分档投放。当前激活 {{ playerStore.omens.active.length }} 张。</div>
      <div class="dp-actions">
        <select v-model.number="omenDifficulty" class="dp-select">
          <option :value="3">凶险（1张）</option>
          <option :value="4">绝境（2张）</option>
          <option :value="5">灭世（3张）</option>
        </select>
        <button class="btn btn-small btn-primary" @click="rollOmens">抽取天命</button>
        <button class="btn btn-small btn-outline" @click="playerStore.clearOmens()">清空</button>
      </div>
      <div class="dp-grid">
        <div v-for="id in playerStore.omens.active" :key="id" class="dp-card active">
          <div class="dp-card-head"><span class="dp-card-name">{{ omenName(id) }}</span><span class="dp-tag">{{ omenTier(id) }}</span></div>
          <div class="dp-card-desc">敌方：{{ omenEnemyDesc(id) }}</div>
          <div class="dp-mastery">奖励：{{ omenRewardDesc(id) }}</div>
        </div>
      </div>
    </div>

    <!-- 机缘 -->
    <div v-if="activeTab === 'encounter'" class="glass-card">
      <h3 class="section-title">机缘事件（挂机每 10 场自动触发）</h3>
      <div class="member-select-row">
        <select v-model="encStrategy" class="dp-select" @change="playerStore.setEncounterStrategy(encStrategy)">
          <option value="conservative">保守（恒选低风险）</option>
          <option value="aggressive">激进（恒选高收益）</option>
          <option value="random">随缘（随机）</option>
        </select>
        <button class="btn btn-small btn-primary" @click="triggerEncounter">手动触发一次</button>
      </div>
      <div class="dp-hint">最近机缘：</div>
      <div class="enc-log">
        <div v-for="(l, i) in recentEncounters" :key="i" class="enc-log-row">{{ l.name }} · {{ l.option }} → {{ l.log }}</div>
        <div v-if="!recentEncounters.length" class="dp-hint">暂无记录</div>
      </div>
    </div>

    <!-- 构筑（P2） -->
    <div v-if="activeTab === 'build'" class="glass-card">
      <h3 class="section-title">构筑 · 本命分支 / 第二天赋 / 技能参悟</h3>
      <div class="member-select-row">
        <select v-model="buildMemberId" class="dp-select">
          <option v-for="m in allMembers" :key="m.id" :value="m.id">{{ m.name }}（{{ m.heroProgression?.level || 1 }}级 · {{ m.heroProgression?.cycle || 1 }}转）</option>
        </select>
        <span class="dp-tag">参悟残页 {{ playerStore.insightPages || 0 }}</span>
      </div>
      <template v-if="buildMember">
        <div class="dp-sub">本命分支（二转解锁第三分支，首次免费）</div>
        <div class="dp-grid">
          <div v-for="(b, i) in branchOptions" :key="b" class="dp-card" :class="{ active: buildMember.heroProgression.natalBranch === branchKey(i), locked: i === 2 && (buildMember.heroProgression.cycle || 1) < 2 }">
            <div class="dp-card-head"><span class="dp-card-name">{{ b }}</span><span class="dp-tag" v-if="i === 2">二转</span></div>
            <div class="dp-card-desc">{{ finisherDesc(b) }}</div>
            <button class="btn btn-small" :class="buildMember.heroProgression.natalBranch === branchKey(i) ? 'btn-success' : 'btn-primary'" :disabled="i === 2 && (buildMember.heroProgression.cycle || 1) < 2" @click="doSetBranch(branchKey(i))">
              {{ buildMember.heroProgression.natalBranch === branchKey(i) ? '已定' : '选择' }}
            </button>
          </div>
        </div>
        <div class="dp-sub">第二天赋（45级解锁，恒/疾二选一）</div>
        <div class="dp-grid">
          <div v-for="t in talent2Options" :key="t.key" class="dp-card" :class="{ active: buildMember.heroProgression.talent2 === t.key, locked: (buildMember.heroProgression.level || 1) < 45 }">
            <div class="dp-card-head"><span class="dp-card-name">{{ t.name }}</span></div>
            <div class="dp-card-desc">{{ t.desc }}</div>
            <button class="btn btn-small" :class="buildMember.heroProgression.talent2 === t.key ? 'btn-success' : 'btn-primary'" :disabled="(buildMember.heroProgression.level || 1) < 45" @click="doSetTalent2(t.key)">
              {{ buildMember.heroProgression.talent2 === t.key ? '已选' : '选择' }}
            </button>
          </div>
        </div>
        <div class="dp-sub">技能参悟（每技能甲/乙线互斥，每线 5 残页）</div>
        <div class="dp-grid">
          <div v-for="ins in heroInsights" :key="ins.skill" class="dp-card">
            <div class="dp-card-head"><span class="dp-card-name">{{ ins.skill }}</span></div>
            <div class="dp-card-desc">甲·{{ ins.a.name }} ／ 乙·{{ ins.b.name }}</div>
            <div class="dp-row">
              <button class="btn btn-small" :class="insightLine(ins.skill) === 'a' ? 'btn-success' : 'btn-outline'" @click="doSetInsight(ins.skill, 'a')">甲</button>
              <button class="btn btn-small" :class="insightLine(ins.skill) === 'b' ? 'btn-success' : 'btn-outline'" @click="doSetInsight(ins.skill, 'b')">乙</button>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- 道影镜像（P2） -->
    <div v-if="activeTab === 'shadow'" class="glass-card">
      <h3 class="section-title">道影镜像战（道影使用你未选的本命分支 + 两枚随机刻印）</h3>
      <div class="dp-hint">在秘境选择器消耗道影挑战券开战。难度越高面板越强，掉落越丰。</div>
      <div class="dp-grid">
        <div v-for="d in shadowDifficulties" :key="d.key" class="dp-card" :class="{ active: playerStore.daoShadowDifficulty === d.key }">
          <div class="dp-card-head"><span class="dp-card-name">{{ d.name }}</span><span class="dp-tag">面板 ×{{ d.statMult }}</span></div>
          <div class="dp-card-desc">{{ d.desc }}</div>
          <button class="btn btn-small" :class="playerStore.daoShadowDifficulty === d.key ? 'btn-success' : 'btn-primary'" @click="doSetShadow(d.key)">
            {{ playerStore.daoShadowDifficulty === d.key ? '已选' : '选择' }}
          </button>
        </div>
      </div>
      <div class="dp-sub">当前道影券：{{ playerStore.daoShadowTickets || 0 }} 张</div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { usePlayerStore } from '../stores/player'
import { FORMATIONS, formationMasteryBonus } from '../plugins/formations'
import { COMBOS, getComboSlotCount } from '../plugins/combos'
import { INTENT_CONDITIONS, normalizeIntent } from '../plugins/combatIntent'
import { OMEN_MAP } from '../plugins/omens'
import { getHeroCombatLoadout, HERO_REALMS, natalBranches } from '../plugins/heroProgression'
import { INSIGHTS, TALENT2, FINISHERS } from '../plugins/buildDepth.js'
import { SHADOW_DIFFICULTIES } from '../plugins/daoShadow.js'

const playerStore = usePlayerStore()
const message = useMessage()
const tabs = [
  { key: 'formation', label: '阵势' },
  { key: 'combo', label: '合击' },
  { key: 'intent', label: '战意' },
  { key: 'omen', label: '天命' },
  { key: 'encounter', label: '机缘' },
  { key: 'build', label: '构筑' },
  { key: 'shadow', label: '道影' }
]
const activeTab = ref('formation')
// ===== 构筑（P2）=====
const allMembers = computed(() => playerStore.sectMembers || [])
const buildMemberId = ref(allMembers.value[0]?.id || '')
const buildMember = computed(() => allMembers.value.find(m => m.id === buildMemberId.value) || allMembers.value[0])
const branchKey = i => ['left', 'right', 'third'][i]
const branchOptions = computed(() => natalBranches[buildMember.value?.templateId] || [])
const finisherDesc = b => FINISHERS[b] ? `终结被动·${FINISHERS[b].name}` : ''
const talent2Options = [{ key: 'heng', ...TALENT2.heng }, { key: 'ji', ...TALENT2.ji }]
const heroInsights = computed(() => INSIGHTS.filter(i => i.hero === buildMember.value?.templateId))
const insightLine = skill => buildMember.value?.heroProgression?.insights?.[skill] || null
function notify(res) { if (res?.message) message[res.success ? 'success' : 'warning'](res.message) }
function doSetBranch(key) { notify(playerStore.setNatalBranch(buildMemberId.value, key)) }
function doSetTalent2(key) { notify(playerStore.setTalent2(buildMemberId.value, key)) }
function doSetInsight(skill, line) { notify(playerStore.setInsight(buildMemberId.value, skill, line)) }
const shadowDifficulties = Object.entries(SHADOW_DIFFICULTIES).map(([key, v]) => ({ key, ...v }))
function doSetShadow(key) { notify(playerStore.setShadowDifficulty(key)) }
const formations = FORMATIONS
const combos = COMBOS
const conditions = INTENT_CONDITIONS
const members = computed(() => playerStore.getTeamMembersDetail())
const maxRealm = computed(() => Math.max(0, ...members.value.map(m => m.heroProgression?.unlockedRealm || 0)))
const realmName = i => HERO_REALMS[i]?.name || ''
const HERO_NAMES = { 'shen-zhaoxue': '沈照雪', 'zhu-hongling': '祝红绫', 'wen-qingheng': '闻青蘅', 'pei-zhenyue': '裴镇岳', 'xie-guanxing': '谢观星' }
const heroName = id => HERO_NAMES[id] || id
const masteryOf = id => playerStore.formation.mastery[id] || { battles: 0, level: 0 }
const masteryBonus = id => formationMasteryBonus(playerStore.formation, id)
function doSetFormation(id) { const r = playerStore.setFormation(id); message[r.success ? 'success' : 'warning'](r.message) }
const pagesOf = id => playerStore.comboState.pages[id] || 0
const isUnlocked = id => playerStore.comboState.unlocked.includes(id)
const comboSlots = computed(() => {
  const cycle = Math.max(1, ...members.value.map(m => m.heroProgression?.cycle || 1))
  return getComboSlotCount({ cycle, unlockedRealm: maxRealm.value })
})
function doEquipCombo(id) { const r = playerStore.equipCombo(id); message[r.success ? 'success' : 'warning'](r.message) }

const selectedMemberId = ref('')
watch(members, list => { if (!selectedMemberId.value && list.length) selectedMemberId.value = list[0].id }, { immediate: true })
const selectedMember = computed(() => members.value.find(m => m.id === selectedMemberId.value))
const selectedLoadout = computed(() => selectedMember.value ? getHeroCombatLoadout(selectedMember.value) : null)
const intentMode = ref('priority')
const intentOrder = ref([])
const intentRules = ref({})
const skillName = sid => selectedLoadout.value?.actives.find(s => s.id === sid)?.name || sid
function fillFromIntent(intent) {
  const norm = normalizeIntent(intent)
  intentMode.value = norm.mode
  const ids = selectedLoadout.value.actives.map(s => s.id)
  intentOrder.value = norm.order.filter(id => ids.includes(id)).concat(ids.filter(id => !norm.order.includes(id)))
  const rules = {}
  for (const r of norm.rules) rules[r.skillId] = r.cond
  intentRules.value = rules
}
watch(selectedMemberId, () => { if (selectedLoadout.value) fillFromIntent(selectedLoadout.value.intent) }, { immediate: true })
function move(idx, dir) {
  const arr = intentOrder.value, j = idx + dir
  if (j < 0 || j >= arr.length) return
  ;[arr[idx], arr[j]] = [arr[j], arr[idx]]
}
function buildIntent() {
  return { mode: intentMode.value, order: [...intentOrder.value], rules: intentOrder.value.filter(id => intentRules.value[id]).map(id => ({ skillId: id, cond: intentRules.value[id] })) }
}
function saveIntent() { const r = playerStore.setMemberIntent(selectedMemberId.value, buildIntent()); message[r.success ? 'success' : 'warning'](r.message) }
function savePreset() { const r = playerStore.saveIntentPreset(selectedMember.value?.name || '预设', buildIntent()); message[r.success ? 'success' : 'warning'](r.message) }
function applyPreset(idx) { const r = playerStore.applyIntentPreset(selectedMemberId.value, idx); if (r.success) fillFromIntent(playerStore.intentPresets[idx].intent); message[r.success ? 'success' : 'warning'](r.message) }
function delPreset(idx) { playerStore.deleteIntentPreset(idx) }

// 天命 / 机缘
const omenDifficulty = ref(3)
const encStrategy = ref(playerStore.encounters.strategy || 'random')
const omenName = id => OMEN_MAP[id]?.name || id
const omenTier = id => ({ 3: '凶险', 4: '绝境', 5: '灭世' }[OMEN_MAP[id]?.tier] || '')
const REWARD_LABELS = { classEquipDrop: '职业装备掉率', enhanceMat: '强化材料', stone: '灵石', exp: '修为', equipDrop: '装备掉率', crystal: '幻灵结晶', washStone: '洗练石', herb: '丹药材料', petShard: '灵宠碎片', craftCurrency: '工艺货币', daoShadowTicket: '道影券', insightPage: '悟道残章', comboPage: '合击残页', immortalDrop: '仙品掉率', doubleInsight: '残章双倍', allMat: '全部材料', omenMark: '天命印', godDrop: '神品掉率', enhanceSuccess: '强化成功率', bossGuaranteeEquip: 'BOSS必掉装备' }
const ENEMY_LABELS = { defenseMult: '防御', speedMult: '速度', lifesteal: '吸血', openingShieldPct: '开战护盾', lowHpAtkMult: '低血狂暴', regenPct: '每轮回复', reflectPct: '反弹', critBonus: '暴击', spiritDrain: '抽灵', bossHpMult: 'BOSS气血', bossAtkMult: 'BOSS攻击' }
function fmtPct(v) { return v >= 1 ? `×${v}` : `+${Math.round(v * 100)}%` }
const omenEnemyDesc = id => { const e = OMEN_MAP[id]?.enemy || {}; const parts = Object.entries(e).filter(([k]) => ENEMY_LABELS[k]).map(([k, v]) => `${ENEMY_LABELS[k]}${fmtPct(v)}`); return parts.join('、') || '特殊机制' }
const omenRewardDesc = id => { const r = OMEN_MAP[id]?.reward || {}; return Object.entries(r).map(([k, v]) => `${REWARD_LABELS[k] || k}${typeof v === 'boolean' ? '' : fmtPct(v)}`).join('、') }
function rollOmens() { const ids = playerStore.rollOmensForRun(omenDifficulty.value); message.success(`抽得 ${ids.length} 张天命`) }
const recentEncounters = computed(() => [...(playerStore.encounters.log || [])].reverse().slice(0, 12))
function triggerEncounter() { const r = playerStore.runEncounter(omenDifficulty.value); message.success(`${r.event.name} · ${r.result.log}`) }
</script>

<style scoped>
.deep-play-page { padding: 12px; display: flex; flex-direction: column; gap: 12px; }
.dp-header { display: flex; flex-direction: column; gap: 10px; }
.dp-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
.dp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; margin-top: 10px; }
.dp-card { border: 1px solid rgba(255,255,255,.12); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px; background: rgba(255,255,255,.03); }
.dp-card.active { border-color: #ffd700; box-shadow: 0 0 8px rgba(255,215,0,.3); }
.dp-card.locked { opacity: .55; }
.dp-card-head { display: flex; justify-content: space-between; align-items: center; }
.dp-card-name { font-weight: 700; font-size: 15px; }
.dp-tag { font-size: 12px; opacity: .8; }
.dp-card-desc { font-size: 13px; opacity: .85; line-height: 1.5; }
.dp-mastery { font-size: 12px; opacity: .7; }
.dp-hint { font-size: 12px; opacity: .7; margin: 6px 0; }
.member-select-row { display: flex; gap: 8px; flex-wrap: wrap; margin: 8px 0; }
.dp-select { background: rgba(0,0,0,.3); color: inherit; border: 1px solid rgba(255,255,255,.2); border-radius: 6px; padding: 6px 8px; }
.dp-intent-list { display: flex; flex-direction: column; gap: 6px; margin: 10px 0; }
.dp-intent-row { display: flex; align-items: center; gap: 8px; }
.dp-intent-idx { width: 20px; text-align: center; opacity: .6; }
.dp-intent-name { flex: 1; font-weight: 600; }
.dp-cond { max-width: 160px; }
.dp-actions { display: flex; gap: 8px; margin-top: 8px; }
.dp-presets { margin-top: 10px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.dp-preset { display: inline-flex; gap: 4px; align-items: center; font-size: 13px; }
.enc-log { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
.enc-log-row { font-size: 12px; opacity: .8; padding: 4px 6px; border-left: 2px solid rgba(255,215,0,.4); }
</style>