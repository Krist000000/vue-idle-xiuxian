<template>
  <div class="gm-tools">
    <div class="tools-header">
      <h2>🔧 GM 管理工具</h2>
      <div class="tools-tabs">
        <button v-for="tab in tabs" :key="tab.id" :class="['tab-btn', { active: activeTab === tab.id }]" @click="activeTab = tab.id">
          {{ tab.icon }} {{ tab.name }}
        </button>
      </div>
    </div>

    <div class="tools-content">
      <!-- ===== 存档 / 账号 / 资源 ===== -->
      <div v-if="activeTab === 'save'" class="panel">
        <div class="panel-section gm-perfect-section">
          <h3>⚡ 一键完美存档</h3>
          <p class="hint">五主角满级（60级·金仙）+ 账号满境界 + 毕业装备 + 满培养神品宠 + 海量资源，写入主档并保存到所选槽位。</p>
          <div class="row">
            <label>保存槽位</label>
            <select v-model.number="perfectSlot">
              <option :value="1">槽位 1</option><option :value="2">槽位 2</option><option :value="3">槽位 3</option>
              <option :value="4">槽位 4（推荐）</option><option :value="5">槽位 5</option><option :value="null">仅主档</option>
            </select>
            <button class="btn-primary" :disabled="perfectBusy" @click="runPerfectSave">{{ perfectBusy ? '注入中…' : '⚡ 一键完美存档' }}</button>
          </div>
          <div v-if="perfectMsg" class="msg" :class="{ ok: perfectOk, err: !perfectOk }">{{ perfectMsg }}</div>
        </div>

        <div class="panel-section">
          <h3>账号状态</h3>
          <div class="grid">
            <div class="field"><label>道号</label><input v-model="acct.name" /></div>
            <div class="field"><label>境界等级 (1-{{ maxLevel }})</label><input type="number" v-model.number="acct.level" min="1" :max="maxLevel" /></div>
            <div class="field"><label>修为公共池</label><input type="number" v-model.number="acct.cultivationPool" /></div>
            <div class="field"><label>灵力</label><input type="number" v-model.number="acct.spirit" /></div>
            <div class="field"><label>灵力上限</label><input type="number" v-model.number="acct.maxSpirit" /></div>
            <div class="field"><label>修炼速率</label><input type="number" step="0.1" v-model.number="acct.cultivationRate" /></div>
            <div class="field"><label>灵力倍率</label><input type="number" step="0.1" v-model.number="acct.spiritRate" /></div>
            <div class="field"><label>幸运值</label><input type="number" v-model.number="acct.luck" /></div>
          </div>
          <button class="btn-primary" @click="applyAccount">应用账号状态</button>
        </div>

        <div class="panel-section">
          <h3>资源货币</h3>
          <div class="grid">
            <div class="field" v-for="r in resourceFields" :key="r.key"><label>{{ r.label }}</label><input type="number" v-model.number="acct[r.key]" /></div>
          </div>
          <button class="btn-primary" @click="applyAccount">应用资源</button>
        </div>

        <div class="panel-section">
          <h3>存档槽管理</h3>
          <div class="row">
            <button class="btn-secondary" @click="refreshSlots">刷新列表</button>
            <button class="btn-secondary" @click="saveCurrentToSlot">当前进度存入槽 {{ perfectSlot ?? 4 }}</button>
          </div>
          <div class="slot-list">
            <div v-for="s in slots" :key="s.slot" class="slot-item">
              <span class="slot-name">槽{{ s.slot }} {{ s.isEmpty ? '（空）' : `· ${s.name} · ${s.realm}` }}</span>
              <span class="slot-actions">
                <button class="btn-small" :disabled="s.isEmpty" @click="loadSlot(s.slot)">读取</button>
                <button class="btn-small btn-danger" :disabled="s.isEmpty" @click="removeSlot(s.slot)">删除</button>
              </span>
            </div>
          </div>
          <div v-if="slotMsg" class="msg ok">{{ slotMsg }}</div>
        </div>
      </div>

      <!-- ===== 五主角养成 ===== -->
      <div v-if="activeTab === 'heroes'" class="panel">
        <div class="panel-section">
          <div class="row between">
            <h3>五主角养成（{{ store.sectMembers.length }} 人）</h3>
            <button class="btn-primary" @click="graduateAll">全员一键毕业</button>
          </div>
          <p class="hint">等级上限 60（金仙）。修改等级会按 heroProgression 重算基础属性与技能；天赋/参悟/命纹走真实解锁规则。</p>
        </div>
        <div v-for="(m, mi) in store.sectMembers" :key="m.id" class="hero-card">
          <div class="hero-head">
            <strong>{{ m.name }}</strong>
            <span class="meta">{{ professionName(m) }} · {{ m.heroProgression?.cycle || 1 }}转 · {{ heroRealm(m) }} {{ m.heroProgression?.level || 1 }}级</span>
            <button class="btn-small" @click="graduateOne(m, mi)">一键毕业</button>
          </div>
          <div class="row">
            <label>等级</label>
            <input type="number" class="num-sm" min="1" max="60" v-model.number="heroLevel[m.id]" />
            <button class="btn-small" @click="applyHeroLevel(m)">应用</button>
            <button class="btn-small" @click="setHeroLevel(m, 60)">满级60</button>
            <button class="btn-small" @click="setHeroLevel(m, 1)">重置1</button>
            <button class="btn-small" @click="reincarnate(m)">转生</button>
          </div>
          <div class="grid">
            <div class="field"><label>职业天赋</label>
              <select :value="m.heroProgression?.talent || ''" @change="store.setHeroTalent(m.id, $event.target.value)">
                <option value="">未选</option><option value="origin">本源</option><option value="mastery">精通</option>
              </select>
            </div>
            <div class="field"><label>第二天赋</label>
              <select :value="m.heroProgression?.talent2 || ''" @change="store.setTalent2(m.id, $event.target.value)">
                <option value="">未选</option><option value="heng">恒</option><option value="ji">疾</option>
              </select>
            </div>
            <div class="field"><label>本命分支</label>
              <select :value="m.heroProgression?.natalBranch || ''" @change="store.setNatalBranch(m.id, $event.target.value)">
                <option value="">未定</option><option value="left">左</option><option value="right">右</option><option value="third">第三</option>
              </select>
            </div>
            <div class="field"><label>立绘皮肤</label>
              <input type="number" class="num-sm" min="0" :value="m.heroSkin || 0" @change="store.setHeroSkin(m.id, Number($event.target.value))" />
            </div>
          </div>
          <div class="field">
            <label>命纹（{{ (m.heroProgression?.sigils || []).length }}/{{ sigilSlots(m) }}）</label>
            <div class="chips">
              <label v-for="(s, sid) in heroSigils" :key="sid" class="chip">
                <input type="checkbox" :checked="(m.heroProgression?.sigils || []).includes(sid)" @change="store.toggleHeroSigil(m.id, sid)" />{{ s.name }}
              </label>
            </div>
          </div>
          <div class="field">
            <label>技能参悟</label>
            <div class="grid">
              <div class="field" v-for="ins in insightsOf(m)" :key="ins.skill">
                <label>{{ ins.skill }}</label>
                <select :value="m.heroProgression?.insights?.[ins.skill] || ''" @change="setInsightLine(m, ins.skill, $event.target.value)">
                  <option value="">未参悟</option><option value="a">甲</option><option value="b">乙</option>
                </select>
              </div>
            </div>
          </div>
        </div>
        <div v-if="heroMsg" class="msg ok">{{ heroMsg }}</div>
      </div>

      <!-- ===== 装备生成 ===== -->
      <div v-if="activeTab === 'gear'" class="panel">
        <div class="panel-section">
          <h3>装备生成器</h3>
          <div class="grid">
            <div class="field"><label>部位</label><select v-model="gear.slot"><option v-for="s in slotKeys" :key="s" :value="s">{{ slotName(s) }}</option></select></div>
            <div class="field"><label>品质</label><select v-model="gear.rarity"><option v-for="(r, k) in rarityConfig" :key="k" :value="k">{{ r.name }}</option></select></div>
            <div class="field"><label>装等 ilvl (1-11)</label><input type="number" v-model.number="gear.ilvl" min="1" max="11" /></div>
            <div class="field"><label>强化 (0-15)</label><input type="number" v-model.number="gear.enhance" min="0" max="15" /></div>
            <div class="field"><label>词条档 (1-6)</label><input type="number" v-model.number="gear.qualityTier" min="1" max="6" /></div>
            <div class="field"><label>词条数</label><input type="number" v-model.number="gear.affixCount" min="0" max="5" /></div>
            <div class="field"><label>套装</label>
              <select v-model="gear.setId">
                <option :value="null">无</option>
                <optgroup label="本命套"><option v-for="s in heroGear" :key="s.id" :value="s.id">{{ s.name }}</option></optgroup>
                <optgroup label="通用套"><option v-for="s in genericSets" :key="s.id" :value="s.id">{{ s.name }}</option></optgroup>
              </select>
            </div>
            <div class="field"><label>灵纹元素</label><select v-model="gear.runeElement"><option v-for="(e, k) in runeElements" :key="k" :value="k">{{ e.name }}</option></select></div>
            <div class="field"><label>灵纹数</label><input type="number" v-model.number="gear.runeCount" min="0" max="3" /></div>
            <div class="field"><label>目标</label>
              <select v-model="gear.target">
                <option value="bag">背包</option>
                <option value="account">主角自身</option>
                <option value="hero">指定角色</option>
              </select>
            </div>
            <div class="field" v-if="gear.target === 'hero'"><label>角色</label><select v-model="gear.heroId"><option v-for="m in store.sectMembers" :key="m.id" :value="m.id">{{ m.name }}</option></select></div>
          </div>
          <div class="row">
            <button class="btn-primary" @click="generateGear">生成并装配</button>
            <button class="btn-secondary" @click="gearAllHeroes">五主角穿毕业套</button>
          </div>
          <div v-if="gearMsg" class="msg ok">{{ gearMsg }}</div>
        </div>
      </div>

      <!-- ===== 灵宠生成 ===== -->
      <div v-if="activeTab === 'pets'" class="panel">
        <div class="panel-section">
          <h3>灵宠生成器</h3>
          <div class="grid">
            <div class="field"><label>品质</label><select v-model="pet.rarity"><option v-for="(r, k) in petRarities" :key="k" :value="k">{{ r.name }}</option></select></div>
            <div class="field"><label>等级</label><input type="number" v-model.number="pet.level" min="1" max="200" /></div>
            <div class="field"><label>星级</label><input type="number" v-model.number="pet.star" min="0" max="10" /></div>
            <div class="field"><label>种类</label><select v-model="pet.templateId"><option v-for="(n, i) in petNameParts" :key="i" :value="`pet_kind_${String(i + 1).padStart(2, '0')}`">{{ n }}</option></select></div>
            <div class="field"><label>目标</label>
              <select v-model="pet.target"><option value="bag">背包</option><option value="active">出战</option><option value="hero">指定角色</option></select>
            </div>
            <div class="field" v-if="pet.target === 'hero'"><label>角色</label><select v-model="pet.heroId"><option v-for="m in store.sectMembers" :key="m.id" :value="m.id">{{ m.name }}</option></select></div>
          </div>
          <div class="row">
            <button class="btn-primary" @click="generatePet">生成并装配</button>
            <button class="btn-secondary" @click="maxDivinePet">满培养神品宠</button>
          </div>
          <div v-if="petMsg" class="msg ok">{{ petMsg }}</div>
        </div>
      </div>

      <!-- ===== 素材 / 货币 / 灵纹 ===== -->
      <div v-if="activeTab === 'materials'" class="panel">
        <div class="panel-section">
          <h3>强化石</h3>
          <div class="grid">
            <div class="field" v-for="s in stoneFields" :key="s.id"><label>{{ s.name }}</label><input type="number" v-model.number="mat[s.id]" min="0" /></div>
          </div>
          <button class="btn-primary" @click="grantStones">发放强化石</button>
        </div>
        <div class="panel-section">
          <h3>工艺货币</h3>
          <div class="grid">
            <div class="field" v-for="c in craftCurrencyList" :key="c.id"><label>{{ c.name }}</label><input type="number" v-model.number="mat['cu_' + c.id]" min="0" /></div>
          </div>
          <button class="btn-primary" @click="grantCurrencies">发放工艺货币</button>
        </div>
        <div class="panel-section">
          <h3>BOSS 素材 / 门票</h3>
          <div class="grid">
            <div class="field"><label>BOSS</label><select v-model="mat.bossId"><option v-for="b in bossOptions" :key="b.id" :value="b.id">{{ b.zone }}·{{ b.name }}</option></select></div>
            <div class="field"><label>数量</label><input type="number" v-model.number="mat.bossCount" min="0" /></div>
          </div>
          <button class="btn-primary" @click="grantBoss">发放 BOSS 素材</button>
        </div>
        <div class="panel-section">
          <h3>灵纹库存</h3>
          <div class="grid">
            <div class="field"><label>元素</label><select v-model="mat.runeElement"><option v-for="(e, k) in runeElements" :key="k" :value="k">{{ e.name }}</option></select></div>
            <div class="field"><label>稀有度</label><select v-model="mat.runeRarity"><option value="rare">稀有</option><option value="epic">史诗</option></select></div>
            <div class="field"><label>数量</label><input type="number" v-model.number="mat.runeCount" min="0" /></div>
          </div>
          <button class="btn-primary" @click="grantRunes">发放灵纹</button>
          <div v-if="matMsg" class="msg ok">{{ matMsg }}</div>
        </div>
      </div>

      <!-- ===== 深度玩法 ===== -->
      <div v-if="activeTab === 'deep'" class="panel">
        <div class="panel-section">
          <h3>合击 / 阵势</h3>
          <div class="row">
            <button class="btn-secondary" @click="unlockAllCombos">解锁全部合击</button>
            <button class="btn-secondary" @click="grantComboPages">全合击残页+20</button>
          </div>
          <div class="grid">
            <div class="field"><label>装配合击</label><select v-model="deep.comboId"><option v-for="c in COMBOS" :key="c.id" :value="c.id">{{ c.name }}</option></select></div>
            <div class="field"><label>阵势</label><select v-model="deep.formation"><option value="none">无</option><option v-for="f in FORMATIONS" :key="f.id" :value="f.id">{{ f.name }}</option></select></div>
          </div>
          <button class="btn-primary" @click="applyDeepCombo">应用合击/阵势</button>
        </div>
        <div class="panel-section">
          <h3>天命 / 心魔塔 / 道果 / 赛季</h3>
          <div class="grid">
            <div class="field"><label>天命印</label><input type="number" v-model.number="deep.omenMarks" min="0" /></div>
            <div class="field"><label>心魔塔最高层 (0-100)</label><input type="number" v-model.number="deep.towerFloor" min="0" max="100" /></div>
            <div class="field"><label>道果点</label><input type="number" v-model.number="deep.daoFruitPoints" min="0" /></div>
            <div class="field"><label>赛季</label><input type="number" v-model.number="deep.season" min="1" /></div>
            <div class="field"><label>周</label><input type="number" v-model.number="deep.week" min="1" max="12" /></div>
            <div class="field"><label>轮回露</label><input type="number" v-model.number="deep.fruit" min="0" /></div>
          </div>
          <div class="row">
            <button class="btn-primary" @click="applyDeep">应用深度状态</button>
            <button class="btn-secondary" @click="store.seasonAdvanceWeek()">推进一周</button>
            <label class="chip"><input type="checkbox" v-model="deep.secondCycle" @change="store.secondCycleUnlocked = deep.secondCycle" />二周目解锁</label>
          </div>
          <div v-if="deepMsg" class="msg ok">{{ deepMsg }}</div>
        </div>
      </div>

      <!-- ===== 主题配置（保留） ===== -->
      <div v-if="activeTab === 'theme'" class="panel">
        <div class="panel-section">
          <h3>主题颜色</h3>
          <div class="grid">
            <div class="field" v-for="c in themeColorFields" :key="c.key"><label>{{ c.label }}</label><input type="color" v-model="themeData.colors[c.key]" /></div>
          </div>
        </div>
        <div class="panel-section">
          <h3>开始界面</h3>
          <div class="grid">
            <div class="field"><label>标题</label><input v-model="themeData.startScreen.logo.title" /></div>
            <div class="field"><label>副标题</label><input v-model="themeData.startScreen.logo.subtitle" /></div>
            <div class="field"><label>底部文字</label><input v-model="themeData.startScreen.footerText" /></div>
            <div class="field"><label>背景图URL</label><input v-model="themeData.startScreen.background.image" placeholder="url(...)" /></div>
          </div>
        </div>
        <div class="panel-section">
          <h3>音频</h3>
          <div class="grid">
            <div class="field"><label>开始BGM</label><input v-model="themeData.audio.bgm.startScreen" /></div>
            <div class="field"><label>修炼BGM</label><input v-model="themeData.audio.bgm.cultivation" /></div>
            <div class="field"><label>BGM音量</label><input type="number" step="0.1" min="0" max="1" v-model.number="themeData.audio.volume.bgm" /></div>
            <div class="field"><label>音效音量</label><input type="number" step="0.1" min="0" max="1" v-model.number="themeData.audio.volume.sfx" /></div>
          </div>
        </div>
        <div class="panel-actions">
          <button class="btn-primary" @click="saveTheme">保存主题</button>
          <button class="btn-secondary" @click="exportThemeConfig">导出</button>
          <button class="btn-secondary" @click="importThemeConfig">导入</button>
          <button class="btn-danger" @click="resetThemeConfig">重置</button>
        </div>
      </div>

      <!-- ===== 素材 / 立绘管理（保留） ===== -->
      <div v-if="activeTab === 'assets'" class="panel">
        <div class="panel-section">
          <h3>上传素材</h3>
          <div class="upload-zone" @click="triggerUpload" @dragover.prevent @drop.prevent="handleDrop">
            <p>📁 点击或拖拽上传图片/音频</p>
            <input ref="fileInput" type="file" multiple accept="image/*,audio/*" @change="handleFileSelect" hidden />
          </div>
          <div v-if="pendingImageFiles.length" class="row">
            <span class="hint">待提交立绘 {{ pendingImageFiles.length }} 张</span>
            <button class="btn-primary" :disabled="committingRepo" @click="commitImagesToRepo">{{ committingRepo ? '提交中…' : '提交到仓库' }}</button>
          </div>
          <div v-if="repoCommitResult" class="msg" :class="{ ok: repoCommitResult.ok, err: !repoCommitResult.ok }">{{ repoCommitResult.message }}</div>
        </div>
        <div class="panel-section">
          <h3>批量立绘导入（按文件名匹配角色）</h3>
          <div class="upload-zone" @click="triggerBatchPortrait" @dragover.prevent @drop.prevent="handleBatchPortraitDrop">
            <p>🖼 点击或拖拽立绘图片（文件名含角色名/ID）</p>
            <input ref="batchPortraitInput" type="file" multiple accept="image/*" @change="handleBatchPortraitSelect" hidden />
          </div>
          <div v-if="batchMatches.length" class="slot-list">
            <div v-for="(m, i) in batchMatches" :key="i" class="slot-item">
              <span class="slot-name">{{ m.fileName }}</span>
              <select v-model="m.matchedId"><option value="">不导入</option><option v-for="t in portraitTargets" :key="t.id" :value="t.id">{{ t.name }}</option></select>
            </div>
            <button class="btn-primary" @click="confirmBatchPortrait">确认导入 {{ batchMatchedCount }} 张</button>
          </div>
        </div>
        <div class="panel-section">
          <h3>素材预览</h3>
          <div class="assets-grid">
            <div v-for="a in assetsList" :key="a.name" class="asset-item">
              <img v-if="a.type === 'image'" :src="a.url" class="asset-preview" />
              <audio v-else :src="a.url" controls class="asset-audio"></audio>
              <span class="asset-name">{{ a.name }}</span>
              <button class="btn-small btn-danger" @click="deleteAsset(a.name)">删除</button>
            </div>
          </div>
        </div>
      </div>

      <!-- ===== 礼包发放（保留） ===== -->
      <div v-if="activeTab === 'gift'" class="panel">
        <div class="panel-section">
          <h3>GM 凭证</h3>
          <div v-if="!gmToken" class="grid">
            <div class="field"><label>GM 账号</label><input v-model="gmForm.username" /></div>
            <div class="field"><label>GM 密码</label><input type="password" v-model="gmForm.password" @keyup.enter="gmLogin" /></div>
            <button class="btn-primary" :disabled="gmBusy" @click="gmLogin">登录</button>
          </div>
          <div v-else class="row between">
            <span class="hint">已登录：{{ gmUsername }}</span>
            <button class="btn-small" @click="gmLogout">退出</button>
          </div>
          <div v-if="gmError" class="msg err">{{ gmError }}</div>
        </div>
        <div v-if="gmToken" class="panel-section">
          <h3>发放礼包</h3>
          <div class="grid">
            <div class="field"><label>目标道号</label><input v-model="giftForm.username" /></div>
            <div class="field"><label>留言</label><input v-model="giftForm.message" /></div>
            <div class="field" v-for="r in giftResourceFields" :key="r.key"><label>{{ r.label }}</label><input type="number" v-model.number="giftForm.resources[r.key]" min="0" /></div>
            <div class="field" v-for="m in giftMaterialFields" :key="m.id"><label>{{ m.name }}</label><input type="number" v-model.number="giftForm.materials[m.id]" min="0" /></div>
          </div>
          <button class="btn-primary" :disabled="gmBusy" @click="sendGift">发送礼包</button>
          <div v-if="giftResult" class="msg ok">{{ giftResult }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, reactive } from 'vue'
import { usePlayerStore } from '../stores/player'
import { GameDB } from '../stores/db'
import { importTheme, exportTheme, resetTheme, getCurrentTheme } from '../plugins/theme'
import { rarityConfig, affixPool, setBonuses, getEquipmentDropLevel, getEquipmentRequiredLevel, QUALITY_TIER_CENTER } from '../plugins/buildSystem'
import { runes as runePool, getSocketsByRarity, RUNE_ELEMENTS } from '../plugins/runes'
import { HERO_REALMS, getHeroLevelExperience, syncHeroStats, syncHeroSkills, getHeroSigilSlots, heroSigils } from '../plugins/heroProgression'
import { heroGear } from '../plugins/heroGear'
import { INSIGHTS } from '../plugins/buildDepth'
import { COMBOS } from '../plugins/combos'
import { FORMATIONS } from '../plugins/formations'
import { craftCurrencies } from '../plugins/craftCurrency'
import { zones } from '../plugins/zones'
import { petNameParts, petDescriptions, petRarities, equipmentTypeNames } from '../plugins/gacha'
import { getRealmName, getRealmLength } from '../plugins/realm'
import { characterList, characterDefMap, syncCharacterDefs } from '../plugins/characters'

const store = usePlayerStore()
const activeTab = ref('save')
const tabs = [
  { id: 'save', name: '存档', icon: '💾' },
  { id: 'heroes', name: '五主角', icon: '🧙' },
  { id: 'gear', name: '装备', icon: '🗡️' },
  { id: 'pets', name: '灵宠', icon: '🐉' },
  { id: 'materials', name: '素材', icon: '📦' },
  { id: 'deep', name: '深度玩法', icon: '🌀' },
  { id: 'theme', name: '主题', icon: '🎨' },
  { id: 'assets', name: '立绘素材', icon: '🖼️' },
  { id: 'gift', name: '礼包', icon: '🎁' }
]

const maxLevel = getRealmLength()
const slotKeys = Object.keys(equipmentTypeNames)
const slotName = s => equipmentTypeNames[s] || s
const runeElements = RUNE_ELEMENTS
const craftCurrencyList = Object.values(craftCurrencies)
const genericSets = setBonuses.filter(s => !s.hero)
const professionName = m => ({ vanguard: '剑锋', blade: '炎刃', herb: '医修', shield: '岳卫', tactician: '阵师' }[m.role] || m.role)
const heroRealm = m => HERO_REALMS[m.heroProgression?.unlockedRealm || 0] || HERO_REALMS[0]
const sigilSlots = m => getHeroSigilSlots(m.heroProgression)
const insightsOf = m => INSIGHTS.filter(i => i.hero === m.templateId)

let seq = 0
const uid = p => `${p}_${Date.now().toString(36)}_${(++seq).toString(36)}`
const flash = (r, text) => { r.value = text; setTimeout(() => { r.value = '' }, 5000) }

// ===== 一键完美存档 =====
const perfectSlot = ref(4)
const perfectBusy = ref(false)
const perfectMsg = ref('')
const perfectOk = ref(false)
async function runPerfectSave() {
  perfectBusy.value = true; perfectMsg.value = ''
  try {
    const { injectPerfectSave } = await import('../utils/devPerfectSave')
    const res = await injectPerfectSave({ slot: perfectSlot.value })
    perfectOk.value = true
    flash(perfectMsg, `已注入「${res.name}」：${res.realm}，五主角满级，保存至${res.slot == null ? '仅主档' : '槽位 ' + res.slot}`)
    syncAcct(); refreshSlots(); syncHeroLevels()
  } catch (e) { perfectOk.value = false; flash(perfectMsg, '注入失败：' + (e.message || e)) }
  finally { perfectBusy.value = false }
}

// ===== 账号 / 资源 =====
const resourceFields = [
  { key: 'spiritStones', label: '灵石' }, { key: 'phantomCrystals', label: '幻灵结晶' },
  { key: 'reinforceStones', label: '强化石' }, { key: 'refinementStones', label: '洗练石' },
  { key: 'petEssence', label: '灵宠精华' }, { key: 'petFragments', label: '灵宠碎片' },
  { key: 'insightPages', label: '参悟残页' }, { key: 'daoShadowTickets', label: '道影挑战券' },
  { key: 'reincarnationFruit', label: '轮回露' }
]
const acct = reactive({ name: '', level: 1, cultivationPool: 0, spirit: 0, maxSpirit: 0, cultivationRate: 1, spiritRate: 1, luck: 0 })
resourceFields.forEach(r => { acct[r.key] = 0 })
function syncAcct() {
  acct.name = store.name; acct.level = store.level; acct.cultivationPool = store.cultivationPool
  acct.spirit = store.spirit; acct.maxSpirit = store.maxSpirit; acct.cultivationRate = store.cultivationRate
  acct.spiritRate = store.spiritRate; acct.luck = store.luck
  resourceFields.forEach(r => { acct[r.key] = store[r.key] || 0 })
}
function applyAccount() {
  const lv = Math.max(1, Math.min(maxLevel, Math.floor(acct.level) || 1))
  store.name = acct.name; store.level = lv; store.realm = getRealmName(lv).name
  store.cultivationPool = acct.cultivationPool; store.spirit = acct.spirit; store.maxSpirit = acct.maxSpirit
  store.cultivationRate = acct.cultivationRate; store.spiritRate = acct.spiritRate; store.luck = acct.luck
  resourceFields.forEach(r => { store[r.key] = Math.max(0, Math.floor(acct[r.key]) || 0) })
  store.recomputeAttributes(); store.queueSave()
  flash(slotMsg, '账号状态与资源已应用')
}

// ===== 存档槽 =====
const slots = ref([])
const slotMsg = ref('')
async function refreshSlots() { slots.value = await store.getSaveSlots() }
async function saveCurrentToSlot() { await store.saveToSlot(perfectSlot.value ?? 4); await refreshSlots(); flash(slotMsg, '已存入槽 ' + (perfectSlot.value ?? 4)) }
async function loadSlot(n) { await store.loadFromSlot(n); syncAcct(); syncHeroLevels(); await refreshSlots(); flash(slotMsg, '已读取槽 ' + n) }
async function removeSlot(n) { await store.deleteSlot(n); await refreshSlots(); flash(slotMsg, '已删除槽 ' + n) }

// ===== 五主角 =====
const heroLevel = reactive({})
const heroMsg = ref('')
function syncHeroLevels() { store.sectMembers.forEach(m => { heroLevel[m.id] = m.heroProgression?.level || 1 }) }
function setHeroLevel(m, lv) { heroLevel[m.id] = lv; applyHeroLevel(m) }
function applyHeroLevel(m) {
  const lv = Math.max(1, Math.min(60, Math.floor(heroLevel[m.id]) || 1))
  const p = m.heroProgression
  p.level = lv; p.unlockedRealm = Math.floor((lv - 1) / 6); p.experience = 0
  p.highestSkinRealm = Math.max(p.highestSkinRealm || 0, p.unlockedRealm)
  syncHeroStats(m); syncHeroSkills(m, -1)
  store.queueSave(); flash(heroMsg, `${m.name} 已设为 ${lv} 级`)
}
function setInsightLine(m, skill, line) {
  const p = m.heroProgression
  p.insights = { ...(p.insights || {}) }
  if (line) p.insights[skill] = line; else delete p.insights[skill]
  store.queueSave()
}
async function reincarnate(m) {
  if ((store.reincarnationFruit || 0) < 1) store.reincarnationFruit = 1
  const res = store.reincarnateMember(m.id)
  flash(heroMsg, res.message); syncHeroLevels()
}
async function graduateOne(m, i) {
  const { maxHero } = await import('../utils/devPerfectSave')
  maxHero(m, i); store.queueSave(); syncHeroLevels(); flash(heroMsg, `${m.name} 已毕业`)
}
async function graduateAll() {
  const { maxHero } = await import('../utils/devPerfectSave')
  store.sectMembers.forEach((m, i) => maxHero(m, i))
  store.queueSave(); syncHeroLevels(); flash(heroMsg, '全员已毕业')
}

// ===== 装备生成 =====
const gear = reactive({ slot: 'artifact', rarity: 'mythic', ilvl: 11, enhance: 12, qualityTier: 1, affixCount: 5, setId: null, runeElement: 'fire', runeCount: 3, target: 'bag', heroId: '' })
const gearMsg = ref('')
const RARITY_MULT = { common: 1, uncommon: 1.3, rare: 1.8, epic: 2.5, legendary: 4, mythic: 7 }
function pickAffixes(slot, count, qt) {
  const pool = affixPool.filter(a => a.slots.includes(slot)).sort((a, b) => b.tier - a.tier)
  const center = QUALITY_TIER_CENTER[qt] || 1
  return pool.slice(0, count).map(a => {
    const mid = (a.baseRange[0] + a.baseRange[1]) / 2
    return { id: a.id, name: a.name, stat: a.stat, value: Math.round(mid * center * 1.08 * 1000) / 1000, valueType: a.valueType, tier: a.tier, qualityTier: qt }
  })
}
function makeRune(element) {
  const pool = runePool.filter(r => r.element === element)
  const def = pool.find(r => r.rarity === 'epic') || pool[0]
  return def ? { ...def, uid: uid(def.id) } : null
}
function buildGear(o) {
  const zone = zones[zones.length - 1]
  const mult = RARITY_MULT[o.rarity] || 1
  const em = Math.pow(1.2, o.enhance)
  const set = heroGear.find(s => s.id === o.setId)
  const isLegendary = set && set.legendary.slot === o.slot
  const sockets = getSocketsByRarity(o.rarity)
  return {
    id: uid('eq_gm'), type: 'equipment', slot: o.slot,
    name: `${slotName(o.slot)}·${rarityConfig[o.rarity].name}`,
    quality: o.rarity, rarity: o.rarity, qualityInfo: rarityConfig[o.rarity],
    ilvl: o.ilvl, dropZoneId: zone.id, dropDifficulty: 12,
    requiredLevel: getEquipmentRequiredLevel(zone.id, 12, o.enhance),
    sockets, runes: Array.from({ length: Math.min(o.runeCount, sockets) }, () => makeRune(o.runeElement)).filter(Boolean),
    boundSkillId: null, corrupted: false, isExclusive: false,
    stats: {
      attack: Math.floor(zone.recommendedStats.attack * 0.22 * mult * em),
      health: Math.floor(zone.recommendedStats.health * 0.16 * mult * em),
      defense: Math.floor(zone.recommendedStats.attack * 0.13 * mult * em),
      speed: Math.floor(8 * mult)
    },
    affixes: pickAffixes(o.slot, o.affixCount, o.qualityTier),
    setId: set && set.pieces.includes(o.slot) ? set.id : (isLegendary ? null : o.setId),
    ...(isLegendary && { legendaryEffect: set.legendary.id }),
    enhanceLevel: o.enhance, value: 1000
  }
}
function generateGear() {
  const item = buildGear(gear)
  if (gear.target === 'bag') store.addEquipment(item)
  else if (gear.target === 'account') { const old = store.equippedArtifacts[gear.slot]; if (old) store.items.push(old); store.equippedArtifacts[gear.slot] = item; store.recomputeAttributes() }
  else { const m = store.sectMembers.find(x => x.id === gear.heroId) || store.sectMembers[0]; store.items.push(item); store.equipCharacterArtifact(m.id, item, gear.slot) }
  store.queueSave(); flash(gearMsg, `已生成 ${item.name} +${item.enhanceLevel}`)
}
async function gearAllHeroes() {
  const { perfectEquipment } = await import('../utils/devPerfectSave')
  for (const m of store.sectMembers) {
    const set = heroGear.find(s => s.hero === m.templateId)
    for (const slot of slotKeys) {
      const eq = perfectEquipment(slot, { idPrefix: m.templateId, heroSet: set })
      eq.runes = Array.from({ length: 3 }, () => makeRune('fire')).filter(Boolean)
      m.equippedArtifacts[slot] = eq
    }
  }
  store.queueSave(); flash(gearMsg, '五主角已穿毕业套')
}

// ===== 灵宠生成 =====
const pet = reactive({ rarity: 'divine', level: 80, star: 5, templateId: 'pet_kind_01', target: 'active', heroId: '' })
const petMsg = ref('')
const PET_MULT = { mortal: 1, spiritual: 1.5, mystic: 2, celestial: 3, divine: 5 }
const PET_QM = { mortal: 1.2, spiritual: 1.4, mystic: 1.6, celestial: 1.8, divine: 2 }
function buildPet(o) {
  const zone = zones[zones.length - 1]
  const mult = PET_MULT[o.rarity] || 1
  const qm = PET_QM[o.rarity] || 1
  const lg = 0.02 * qm, sg = 0.01 * qm
  const flatMult = Math.pow(1 + sg, o.star) * Math.pow(1 + lg, Math.max(0, o.level - 1))
  const rateAdd = sg * o.star + lg * Math.max(0, o.level - 1)
  const flat = v => Math.floor(v * flatMult)
  const rate = v => Math.min(1, v + rateAdd)
  const idx = Math.max(0, (parseInt(String(o.templateId).replace('pet_kind_', ''), 10) || 1) - 1)
  const id = uid('pet_gm')
  return {
    id, uid: id, name: `${petNameParts[idx] || '灵宠'}·${petRarities[o.rarity].name}`, type: 'pet',
    description: petDescriptions[0], rarity: o.rarity, level: o.level, star: o.star, templateId: o.templateId, currentSkin: 0,
    combatAttributes: {
      attack: flat(zone.recommendedStats.attack * 0.16 * mult), defense: flat(zone.recommendedStats.attack * 0.09 * mult),
      health: flat(zone.recommendedStats.health * 0.09 * mult), speed: flat(6 * mult),
      critRate: rate(0.25), comboRate: rate(0.25), counterRate: rate(0.2), stunRate: rate(0.2), dodgeRate: rate(0.25), vampireRate: rate(0.2),
      critResist: rate(0.2), comboResist: rate(0.2), counterResist: rate(0.2), stunResist: rate(0.2), dodgeResist: rate(0.2), vampireResist: rate(0.2),
      healBoost: rateAdd, critDamageBoost: rateAdd, critDamageReduce: rateAdd, finalDamageBoost: rateAdd, finalDamageReduce: rateAdd, combatBoost: rateAdd, resistanceBoost: rateAdd
    }
  }
}
function generatePet() {
  const p = buildPet(pet)
  if (pet.target === 'bag') store.gainItem(p)
  else if (pet.target === 'active') store.deployPet(p)
  else { const m = store.sectMembers.find(x => x.id === pet.heroId) || store.sectMembers[0]; store.equipCharacterPet(m.id, p) }
  store.queueSave(); flash(petMsg, `已生成 ${p.name} ${p.level}级${p.star}星`)
}
async function maxDivinePet() {
  const { perfectPet } = await import('../utils/devPerfectSave')
  store.deployPet(perfectPet(0)); store.queueSave(); flash(petMsg, '已部署满培养神品宠')
}

// ===== 素材 =====
const stoneFields = [
  { id: 'common_enhance_stone', name: '普通强化石' }, { id: 'advanced_enhance_stone', name: '高级强化石' }, { id: 'supreme_enhance_stone', name: '至尊强化石' }
]
const mat = reactive({ bossId: '', bossCount: 10, runeElement: 'fire', runeRarity: 'epic', runeCount: 10 })
stoneFields.forEach(s => { mat[s.id] = 0 })
craftCurrencyList.forEach(c => { mat['cu_' + c.id] = 0 })
const matMsg = ref('')
const bossOptions = zones.flatMap(z => z.bosses.map(b => ({ id: b.id, name: b.name, zone: z.name })))
function grantStones() {
  const arr = []
  stoneFields.forEach(s => { const n = Math.floor(mat[s.id]) || 0; for (let i = 0; i < n; i++) arr.push({ kind: 'ore', id: s.id, name: s.name }) })
  store.gainMaterials(arr); flash(matMsg, `发放强化石 ${arr.length} 个`)
}
function grantCurrencies() {
  let n = 0
  craftCurrencyList.forEach(c => { const v = Math.floor(mat['cu_' + c.id]) || 0; if (v > 0) { store.gainCraftCurrency(c.id, v); n += v } })
  flash(matMsg, `发放工艺货币 ${n} 个`)
}
function grantBoss() {
  const b = bossOptions.find(x => x.id === mat.bossId) || bossOptions[0]
  const n = Math.floor(mat.bossCount) || 0
  const arr = Array.from({ length: n }, () => ({ kind: 'boss_material', id: b.id, name: b.name, quality: 'mythic' }))
  store.gainMaterials(arr); flash(matMsg, `发放 ${b.name} ×${n}`)
}
function grantRunes() {
  const n = Math.floor(mat.runeCount) || 0
  for (let i = 0; i < n; i++) {
    const pool = runePool.filter(r => r.element === mat.runeElement && r.rarity === mat.runeRarity)
    const def = pool[i % pool.length]
    if (def) store.gainRune({ ...def, uid: uid(def.id) })
  }
  flash(matMsg, `发放灵纹 ${n} 个`)
}

// ===== 深度玩法 =====
const deep = reactive({ comboId: 'frostfire', formation: 'none', omenMarks: 0, towerFloor: 0, daoFruitPoints: 0, season: 1, week: 1, fruit: 0, secondCycle: false })
const deepMsg = ref('')
function unlockAllCombos() { store.comboState.unlocked = COMBOS.map(c => c.id); store.queueSave(); flash(deepMsg, '已解锁全部合击') }
function grantComboPages() { COMBOS.forEach(c => store.gainComboPages(c.id, 20)); flash(deepMsg, '全合击残页+20') }
function applyDeepCombo() {
  if (!store.comboState.unlocked.includes(deep.comboId)) store.comboState.unlocked.push(deep.comboId)
  store.comboState.equipped = [deep.comboId]
  store.setFormation(deep.formation)
  store.queueSave(); flash(deepMsg, '合击/阵势已应用')
}
function applyDeep() {
  store.gainOmenMarks(Math.floor(deep.omenMarks) || 0)
  store.tower.highestFloor = Math.max(0, Math.min(100, Math.floor(deep.towerFloor) || 0))
  store.daoFruit.points += Math.floor(deep.daoFruitPoints) || 0
  store.season.season = Math.max(1, Math.floor(deep.season) || 1)
  store.season.week = Math.max(1, Math.min(12, Math.floor(deep.week) || 1))
  store.reincarnationFruit = Math.max(0, Math.floor(deep.fruit) || 0)
  store.secondCycleUnlocked = deep.secondCycle
  store.queueSave(); flash(deepMsg, '深度状态已应用')
}

// ===== 主题（保留） =====
const themeData = ref(getCurrentTheme())
const themeColorFields = [
  { key: 'primary', label: '主色' }, { key: 'primaryLight', label: '主色亮' }, { key: 'primaryDark', label: '主色暗' },
  { key: 'bgMain', label: '背景色' }, { key: 'textMain', label: '主文字' }, { key: 'textSecondary', label: '次文字' }
]
function saveTheme() { importTheme(themeData.value); flash(slotMsg, '主题已保存') }
function exportThemeConfig() { download('theme-config.json', exportTheme()) }
function importThemeConfig() { pickJson(d => { const r = importTheme(d); if (r.success) themeData.value = r.theme }) }
function resetThemeConfig() { resetTheme(); themeData.value = getCurrentTheme() }

// ===== 素材 / 立绘（保留） =====
const fileInput = ref(null)
const batchPortraitInput = ref(null)
const assetsList = ref([])
const pendingImageFiles = ref([])
const committingRepo = ref(false)
const repoCommitResult = ref(null)
const batchMatches = ref([])
const GMTOOLS_SERVER = import.meta.env.DEV ? (import.meta.env.VITE_GMTOOLS_SERVER || `http://${location.hostname}:8787`) : (import.meta.env.VITE_GMTOOLS_SERVER || '')
const portraitTargets = computed(() => [
  ...store.sectMembers.map(m => ({ id: m.templateId, name: m.name })),
  ...characterList.map(c => ({ id: c.id, name: c.name }))
])
const batchMatchedCount = computed(() => batchMatches.value.filter(m => m.matchedId).length)
function triggerUpload() { fileInput.value?.click() }
function handleFileSelect(e) { processFiles(e.target.files); e.target.value = '' }
function handleDrop(e) { processFiles(e.dataTransfer.files) }
function processFiles(files) {
  for (const file of files) {
    const reader = new FileReader()
    reader.onload = e => {
      const type = file.type.startsWith('image') ? 'image' : 'audio'
      assetsList.value.push({ name: file.name, type, url: e.target.result })
      if (type === 'image' && !pendingImageFiles.value.find(f => f.name === file.name)) pendingImageFiles.value.push(file)
    }
    reader.readAsDataURL(file)
  }
}
function deleteAsset(name) { assetsList.value = assetsList.value.filter(a => a.name !== name) }
async function commitImagesToRepo() {
  committingRepo.value = true; repoCommitResult.value = null
  let ok = 0, err = 0
  for (const file of pendingImageFiles.value) {
    const form = new FormData(); form.append('file', file); form.append('path', 'public/portraits')
    try {
      const r = await fetch(GMTOOLS_SERVER ? `${GMTOOLS_SERVER}/api/upload` : '/api/upload', { method: 'POST', body: form })
      const j = await r.json().catch(() => ({}))
      if (r.ok && j.ok) ok++; else err++
    } catch { err++ }
  }
  committingRepo.value = false
  repoCommitResult.value = { ok: err === 0, message: err === 0 ? `已提交 ${ok} 张立绘到仓库` : `成功 ${ok}，失败 ${err}` }
  if (err === 0) pendingImageFiles.value = []
}
function triggerBatchPortrait() { batchPortraitInput.value?.click() }
function handleBatchPortraitSelect(e) { processPortraits(e.target.files); e.target.value = '' }
function handleBatchPortraitDrop(e) { processPortraits(e.dataTransfer.files) }
function processPortraits(files) {
  for (const file of Array.from(files || [])) {
    const reader = new FileReader()
    reader.onload = e => {
      const lower = file.name.replace(/\.[^.]+$/, '').trim().toLowerCase()
      const t = portraitTargets.value.find(x => x.id.toLowerCase() === lower || x.name.toLowerCase() === lower)
        || portraitTargets.value.find(x => lower.includes(x.id.toLowerCase()) || lower.includes(x.name.toLowerCase()))
      batchMatches.value.push({ fileName: file.name, base64: e.target.result, matchedId: t ? t.id : '' })
    }
    reader.readAsDataURL(file)
  }
}
function confirmBatchPortrait() {
  let n = 0
  batchMatches.value.forEach(m => {
    if (!m.matchedId) return
    characterDefMap[m.matchedId] = { ...(characterDefMap[m.matchedId] || {}), avatar: m.base64 }
    n++
  })
  syncCharacterDefs(characterList)
  GameDB.setData('gm_portrait_overrides', batchMatches.value.filter(m => m.matchedId).map(m => ({ id: m.matchedId, avatar: m.base64 }))).catch(() => {})
  batchMatches.value = []
  flash(matMsg, `已导入 ${n} 张立绘`)
}

// ===== 礼包（保留） =====
const GM_TOKEN_KEY = 'xx_gm_token'
const gmToken = ref(localStorage.getItem(GM_TOKEN_KEY) || '')
const gmUsername = ref(localStorage.getItem('xx_gm_username') || '')
const gmBusy = ref(false)
const gmError = ref('')
const gmForm = ref({ username: '', password: '' })
const giftResourceFields = [
  { key: 'spiritStones', label: '灵石' }, { key: 'phantomCrystals', label: '幻灵结晶' },
  { key: 'reinforceStones', label: '强化石' }, { key: 'refinementStones', label: '洗练石' }, { key: 'petEssence', label: '灵宠精华' }
]
const giftMaterialFields = stoneFields
const giftForm = ref({ username: '', message: '', resources: {}, materials: {} })
const giftResult = ref('')
async function gmLogin() {
  gmBusy.value = true; gmError.value = ''
  try {
    const r = await fetch('/api/gm/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: gmForm.value.username.trim(), password: gmForm.value.password }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok || !d.ok) throw new Error(d.error || 'GM 登录失败')
    gmToken.value = d.token; gmUsername.value = d.username
    localStorage.setItem(GM_TOKEN_KEY, d.token); localStorage.setItem('xx_gm_username', d.username)
    gmForm.value.password = ''
  } catch (e) { gmError.value = e.message || 'GM 登录失败' }
  finally { gmBusy.value = false }
}
function gmLogout() { gmToken.value = ''; gmUsername.value = ''; localStorage.removeItem(GM_TOKEN_KEY); localStorage.removeItem('xx_gm_username') }
async function sendGift() {
  if (!gmToken.value) { gmError.value = '请先登录 GM 凭证'; return }
  gmBusy.value = true; giftResult.value = ''
  try {
    const resources = {}
    giftResourceFields.forEach(r => { const v = Number(giftForm.value.resources[r.key]) || 0; if (v > 0) resources[r.key] = v })
    const materials = []
    giftMaterialFields.forEach(m => { const v = Math.floor(Number(giftForm.value.materials[m.id]) || 0); if (v > 0) materials.push({ id: m.id, count: v }) })
    if (!Object.keys(resources).length && !materials.length) { giftResult.value = '请至少填写一项大于 0 的内容'; return }
    const r = await fetch('/api/gm/gift', { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${gmToken.value}` }, body: JSON.stringify({ username: giftForm.value.username.trim(), message: giftForm.value.message, items: { resources, materials } }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok || !d.ok) throw new Error(d.error || '发送失败')
    giftResult.value = `已向「${d.to}」发放礼包`
    giftForm.value = { username: '', message: '', resources: {}, materials: {} }
  } catch (e) { giftResult.value = '发送失败：' + (e.message || e) }
  finally { gmBusy.value = false }
}

// ===== 工具 =====
function download(name, text) {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  URL.revokeObjectURL(url)
}
function pickJson(cb) {
  const input = document.createElement('input'); input.type = 'file'; input.accept = '.json'
  input.onchange = e => {
    const reader = new FileReader()
    reader.onload = ev => { try { cb(JSON.parse(ev.target.result)) } catch { alert('无效的JSON文件') } }
    reader.readAsText(e.target.files[0])
  }
  input.click()
}

onMounted(async () => {
  syncAcct(); syncHeroLevels(); await refreshSlots()
  deep.secondCycle = !!store.secondCycleUnlocked
  try {
    const ov = await GameDB.getData('gm_portrait_overrides')
    if (Array.isArray(ov)) ov.forEach(o => { characterDefMap[o.id] = { ...(characterDefMap[o.id] || {}), avatar: o.avatar } })
  } catch { /* ignore */ }
})
</script>

<style scoped>
.gm-tools { padding: 20px; max-width: 900px; margin: 0 auto; }
.tools-header { margin-bottom: 20px; }
.tools-header h2 { font-size: 24px; color: #FFD700; margin-bottom: 15px; }
.tools-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
.tab-btn { padding: 8px 14px; background: rgba(0,0,0,0.3); border: 1px solid rgba(218,165,32,0.3); border-radius: 8px; color: #C9C4BA; cursor: pointer; }
.tab-btn.active { background: rgba(218,165,32,0.2); border-color: #DAA520; color: #FFD700; }
.panel { background: rgba(20,25,30,0.8); border-radius: 12px; padding: 20px; border: 1px solid rgba(218,165,32,0.2); }
.panel-section { margin-bottom: 25px; }
.panel-section h3 { color: #FFD700; font-size: 16px; margin-bottom: 10px; }
.hint { color: #C9C4BA; font-size: 12px; line-height: 1.6; margin: 6px 0 12px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; margin-bottom: 12px; }
.field { display: flex; flex-direction: column; gap: 4px; }
.field label { color: #C9C4BA; font-size: 12px; }
.field input, .field select { padding: 6px 8px; background: rgba(0,0,0,0.4); border: 1px solid rgba(218,165,32,0.3); border-radius: 6px; color: #E8E2D5; }
.row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.row.between { justify-content: space-between; }
.row label { color: #C9C4BA; font-size: 13px; }
.num-sm { width: 80px; }
.btn-primary, .btn-secondary, .btn-danger, .btn-small { padding: 8px 14px; border-radius: 6px; cursor: pointer; border: 1px solid rgba(218,165,32,0.4); }
.btn-primary { background: rgba(218,165,32,0.25); color: #FFD700; }
.btn-secondary { background: rgba(0,0,0,0.3); color: #C9C4BA; }
.btn-danger { background: rgba(180,40,40,0.3); color: #FF9B9B; }
.btn-small { padding: 4px 10px; font-size: 12px; background: rgba(0,0,0,0.3); color: #C9C4BA; }
.btn-primary:disabled, .btn-small:disabled { opacity: 0.5; cursor: not-allowed; }
.msg { margin-top: 10px; padding: 8px 12px; border-radius: 6px; font-size: 13px; }
.msg.ok { background: rgba(40,160,80,0.2); color: #8FE3A8; }
.msg.err { background: rgba(180,40,40,0.2); color: #FF9B9B; }
.gm-perfect-section { border: 1px solid rgba(255,215,0,0.4); border-radius: 10px; padding: 15px; background: rgba(50,40,10,0.3); }
.slot-list { display: flex; flex-direction: column; gap: 8px; }
.slot-item { display: flex; justify-content: space-between; align-items: center; gap: 10px; background: rgba(0,0,0,0.3); padding: 8px 12px; border-radius: 6px; }
.slot-name { color: #E8E2D5; font-size: 13px; }
.slot-actions { display: flex; gap: 6px; }
.hero-card { background: rgba(0,0,0,0.35); border: 1px solid rgba(218,165,32,0.2); border-radius: 8px; padding: 12px; margin-bottom: 14px; }
.hero-head { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; }
.hero-head strong { color: #FFD700; }
.hero-head .meta { color: #C9C4BA; font-size: 12px; flex: 1; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { display: inline-flex; align-items: center; gap: 4px; color: #C9C4BA; font-size: 12px; background: rgba(0,0,0,0.3); padding: 3px 8px; border-radius: 12px; }
.upload-zone { border: 2px dashed rgba(218,165,32,0.4); border-radius: 8px; padding: 20px; text-align: center; color: #C9C4BA; cursor: pointer; margin-bottom: 12px; }
.assets-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 12px; }
.asset-item { background: rgba(0,0,0,0.3); border-radius: 6px; padding: 8px; display: flex; flex-direction: column; gap: 6px; align-items: center; }
.asset-preview { width: 100%; height: 90px; object-fit: cover; border-radius: 4px; }
.asset-audio { width: 100%; }
.asset-name { color: #C9C4BA; font-size: 11px; word-break: break-all; }
.panel-actions { display: flex; gap: 10px; flex-wrap: wrap; }
</style>
