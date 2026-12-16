<template>
  <div class="inventory-page">
    <div class="inventory-tabs">
      <div class="tab-header">
        <div
          v-for="tab in tabs"
          :key="tab.name"
          class="tab-item"
          :class="{ active: activeTab === tab.name }"
          @click="activeTab = tab.name"
        >
          {{ tab.label }}
        </div>
      </div>
      <div class="tab-content">
        <!-- 装备 -->
        <div v-if="activeTab === 'equipment'" class="tab-pane">
          <div class="pet-actions">
            <select v-model="equipmentFilterCategory" class="simple-select">
              <option value="">全部分类</option>
              <option value="artifact">法宝</option>
              <option value="armor">防具</option>
              <option value="accessory">饰品</option>
            </select>
            <select v-model="equipmentFilterQuality" class="simple-select">
              <option value="">全部品质</option>
              <option value="mythic">仙品</option>
              <option value="legendary">极品</option>
              <option value="epic">上品</option>
              <option value="rare">中品</option>
              <option value="uncommon">下品</option>
              <option value="common">凡品</option>
            </select>
            <button
              class="btn-small btn-success"
              :disabled="displayEquipmentList.length === 0"
              @click="sortEquipmentByScore"
            >
              🔼 按评分排序
            </button>
            <template v-if="!isEquipmentSelectMode">
              <button
                class="btn-small btn-info"
                :disabled="displayEquipmentAll.length === 0"
                @click="enterEquipmentSelectMode"
              >
                ☑ 多选卖出
              </button>
              <button
                class="btn-small btn-warning"
                :disabled="displayEquipmentAll.length === 0"
                @click="batchSellFilteredEquipments"
              >
                一键出售当前筛选
              </button>
            </template>
            <template v-else>
              <button
                class="btn-small btn-info"
                @click="toggleSelectAllEquipmentOnPage"
              >
                {{ isAllEquipmentOnPageSelected ? '取消本页全选' : '本页全选' }}
              </button>
              <button
                class="btn-small btn-warning"
                :disabled="selectedEquipmentIds.length === 0"
                @click="confirmSellSelectedEquipments"
              >
                出售选中 ({{ selectedEquipmentIds.length }})
              </button>
              <button class="btn-small" @click="exitEquipmentSelectMode">取消</button>
            </template>
          </div>
          <div v-if="displayEquipmentAll.length > equipmentPageSize" class="pagination-info">
            共 {{ displayEquipmentAll.length }} 件装备，当前第 {{ currentEquipmentPage }} 页
            <button class="btn-small" :disabled="currentEquipmentPage <= 1" @click="currentEquipmentPage--">上一页</button>
            <button class="btn-small" :disabled="currentEquipmentPage * equipmentPageSize >= displayEquipmentAll.length" @click="currentEquipmentPage++">下一页</button>
          </div>
          <div v-if="displayEquipmentList.length" class="simple-grid" :class="{ mobile: isMobile }">
            <div
              v-for="item in displayEquipmentList"
              :key="item.id || item.name"
              class="simple-card"
              :class="[
                `equip-border-${item.quality || 'common'}`,
                `equip-bg-${item.quality || 'common'}`,
                { selected: isEquipmentSelectMode && isEquipmentSelected(item.id) }
              ]"
              @click="onEquipmentCardClick(item)"
            >
              <input
                v-if="isEquipmentSelectMode"
                type="checkbox"
                class="card-checkbox"
                :checked="isEquipmentSelected(item.id)"
                @click.stop="toggleEquipmentSelect(item.id)"
              />
              <div class="card-header">
                <span :style="{ color: qualityInfoOf(item).color }" :class="'text-glow-' + (item.quality || 'common')">
                  <WorkshopIcon :gear="item" />{{ item.name }}<span v-if="item.enhanceLevel > 0" class="eq-enhance">+{{ item.enhanceLevel }}</span>
                  <span class="equip-category-tag">{{ getEquipCategoryName(item.slot) }}</span>
                </span>
              </div>
              <div class="card-body">
                <div class="equip-meta">
                  <span class="simple-tag" :style="{ color: qualityInfoOf(item).color }">
                    {{ qualityInfoOf(item).name }}
                  </span>
                  <span class="equip-score-badge">评分 {{ formatEquipmentScore(item) }}</span>
                  <span v-if="bestAffixTier(item.affixes)" class="qtier-badge qtier-card" :class="qualityTierClass(bestAffixTier(item.affixes))">{{ qualityTierLabel(bestAffixTier(item.affixes)) }}{{ bestAffixTierTag(bestAffixTier(item.affixes)) ? '·' + bestAffixTierTag(bestAffixTier(item.affixes)) : '' }}</span>
                </div>
                <p>{{ equipmentTypes[item.slot] || item.slot }}</p>
                <div class="equip-stats">
                  <span v-if="item.stats?.attack">攻击: {{ item.stats.attack }}</span>
                  <span v-if="item.stats?.health">生命: {{ item.stats.health }}</span>
                  <span v-if="item.stats?.defense">防御: {{ item.stats.defense }}</span>
                </div>
                <p class="equip-affix-preview">词条：{{ formatAffixNames(item.affixes) }}</p>
              </div>
            </div>
          </div>
          <div v-else class="empty-state">暂无装备</div>
        </div>
        <!-- 素材 -->
        <div v-if="activeTab === 'materials'" class="tab-pane">
          <div class="material-categories">
            <button
              v-for="cat in materialCategories"
              :key="cat.key"
              class="btn-small"
              :class="{ active: selectedMaterialCategory === cat.key }"
              @click="selectedMaterialCategory = cat.key"
            >
              {{ cat.label }}
            </button>
          </div>
          <div class="material-toolbar">
            <button
              class="btn-small"
              :class="{ active: isMaterialSelectMode }"
              @click="toggleMaterialSelectMode"
              :disabled="sellableMaterialsCount === 0"
            >
              {{ isMaterialSelectMode ? '取消多选' : '多选卖出' }}
            </button>
            <button
              v-if="isMaterialSelectMode"
              class="btn-small btn-danger"
              :disabled="selectedMaterials.length === 0"
              @click="showMaterialSellModal = true"
            >
              批量卖出 ({{ selectedMaterials.length }})
            </button>
          </div>
          <div v-if="filteredMaterials.length > materialPageSize" class="pagination-info">
            共 {{ filteredMaterials.length }} 个素材，当前第 {{ currentMaterialPage }} 页
            <button class="btn-small" :disabled="currentMaterialPage <= 1" @click="currentMaterialPage--">上一页</button>
            <button class="btn-small" :disabled="currentMaterialPage * materialPageSize >= filteredMaterials.length" @click="currentMaterialPage++">下一页</button>
          </div>
          <div v-if="displayMaterials.length" class="simple-grid" :class="{ mobile: isMobile }">
            <div
              v-for="mat in displayMaterials"
              :key="mat.id"
              class="simple-card material-card"
              :class="{ selected: isMaterialSelected(mat) }"
              @click="handleMaterialClick(mat)"
            >
              <div class="card-header">
                <span>
                  <input
                    v-if="isMaterialSelectMode"
                    type="checkbox"
                    :checked="isMaterialSelected(mat)"
                    @click.stop="toggleMaterialSelect(mat)"
                    class="material-checkbox"
                  />
                  <WorkshopIcon :slot-key="`material/${mat.id}`" />{{ mat.name }}({{ mat.count }})
                </span>
                <span class="simple-tag" :style="{ color: getMaterialColor(mat) }">
                  {{ getMaterialQualityName(mat) }}
                </span>
              </div>
              <div class="card-body">
                <p>{{ mat.description }}</p>
                <div class="material-meta">
                  <span class="material-kind">
                    {{ getMaterialKindName(mat.kind) }}
                  </span>
                  <span class="material-price" v-if="!mat.virtual || mat.sellable">
                    单价 {{ getMaterialUnitPrice(mat) }} 灵石
                    <span class="material-total">总价 {{ getMaterialTotalPrice(mat) }} 灵石</span>
                  </span>
                  <span class="material-price" v-else>
                    不可出售 · {{ mat.usage }}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div v-else class="empty-state">暂无素材</div>
        </div>
        <!-- 丹药 -->
        <div v-if="activeTab === 'pills'" class="tab-pane">
          <div v-if="groupedPills.length > pillPageSize" class="pagination-info">
            共 {{ groupedPills.length }} 颗丹药，当前第 {{ currentPillPage }} 页
            <button class="btn-small" :disabled="currentPillPage <= 1" @click="currentPillPage--">上一页</button>
            <button class="btn-small" :disabled="currentPillPage * pillPageSize >= groupedPills.length" @click="currentPillPage++">下一页</button>
          </div>
          <div v-if="displayPills.length" class="simple-grid" :class="{ mobile: isMobile }">
            <div
              v-for="pill in displayPills"
              :key="pill.id"
              class="simple-card pill-card"
              @click="openPillConsumeModal(pill)"
            >
              <div class="card-header">
                <span :style="{ color: getPillGradeColor(pill.grade) }">
                  <WorkshopIcon :slot-key="`pill/${pill.id}`" />{{ pill.name }}
                  <span class="pill-grade-tag">{{ pillGrades[pill.grade]?.name }}</span>
                </span>
                <span class="pill-count">×{{ pill.count }}</span>
              </div>
              <div class="card-body">
                <p class="pill-effect">{{ pill.effectText }}</p>
                <p class="pill-desc">{{ pill.description }}</p>
              </div>
            </div>
          </div>
          <div v-else class="empty-state">暂无丹药</div>
        </div>

        <!-- 灵宠 -->
        <div v-if="activeTab === 'pets'" class="tab-pane">
          <div class="pet-actions">
            <select v-model="selectedRarityToRelease" class="simple-select">
              <option v-for="opt in options" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
            <button
              class="btn-small btn-success"
              @click="sortPetsByScore"
              :disabled="!playerStore.items.filter(item => item.type === 'pet').length"
            >
              🔼 按评分排序
            </button>
            <button
              class="btn-small"
              @click="showBatchReleaseConfirm = true"
              :disabled="!playerStore.items.filter(item => item.type === 'pet').length"
            >
              一键放生
            </button>
          </div>
          <div v-if="filteredPets.length > pageSize" class="pagination-info">
            共 {{ filteredPets.length }} 只灵宠，当前第 {{ currentPage }} 页
            <button class="btn-small" :disabled="currentPage <= 1" @click="currentPage--">上一页</button>
            <button class="btn-small" :disabled="currentPage * pageSize >= filteredPets.length" @click="currentPage++">下一页</button>
          </div>
          <div v-if="displayPets.length" class="simple-grid" :class="{ mobile: isMobile }">
            <div
              v-for="pet in displayPets"
              :key="pet.id"
              class="simple-card pet-card"
              :class="{ 'pet-equipped': equippedPetOwners.has(pet.uid || pet.id) }"
              @click="showPetDetails(pet)"
            >
              <!-- 已装备角标：顶置显示的装备中灵宠标注归属，方便玩家识别并直接强化 -->
              <div
                v-if="equippedPetOwners.has(pet.uid || pet.id)"
                class="equipped-badge"
              >
                已装备 · {{ equippedPetOwners.get(pet.uid || pet.id) }}
              </div>
              <div class="card-header">
                <span class="pet-card-title">
                  <img
                    v-if="getPetThumbnail(pet)"
                    :src="getPetThumbnail(pet)"
                    class="pet-thumb"
                    :alt="pet.name"
                    decoding="async"
                    @error="$event.target.style.display='none'"
                    @click.stop="openPetPortrait(pet)"
                  />
                  {{ pet.name }}
                </span>
              </div>
              <div class="card-body">
                <p>{{ pet.description }}</p>
                <div class="pet-info">
                  <span class="simple-tag" :style="{ color: petRarities[pet.rarity].color }">
                    {{ petRarities[pet.rarity].name }}
                  </span>
                  <span>等级: {{ pet.level || 1 }}</span>
                  <span>星级: {{ pet.star || 0 }}</span>
                  <span class="pet-score">评分: {{ calculatePetScore(pet) }}</span>
                </div>
              </div>
            </div>
          </div>
          <div v-else class="empty-state">暂无灵宠</div>
        </div>

      </div>
    </div>
  </div>

  <!-- 灵宠详情弹窗 -->
  <div v-if="showPetModal" class="simple-modal" @click.self="showPetModal = false">
    <div class="simple-modal-content">
      <div class="modal-header">
        <h3>灵宠详情</h3>
        <button class="btn-small" @click="showPetModal = false">关闭</button>
      </div>
      <div v-if="selectedPet" class="modal-body">
        <div class="detail-row">
          <span>名称</span><span>{{ selectedPet.name }}</span>
        </div>
        <div class="detail-row">
          <span>品质</span>
          <span class="simple-tag" :style="{ color: petRarities[selectedPet.rarity].color }">
            {{ petRarities[selectedPet.rarity].name }}
          </span>
        </div>
        <div class="detail-row">
          <span>等级</span><span>{{ selectedPet.level || 1 }}</span>
        </div>
        <div class="detail-row">
          <span>星级</span><span>{{ selectedPet.star || 0 }}</span>
        </div>
        <div class="detail-row">
          <span>境界</span><span>{{ Math.floor((selectedPet.star || 0) / 5) }}阶</span>
        </div>
        <div class="simple-divider">属性加成</div>
        <div class="detail-row">
          <span>攻击加成</span><span>+{{ (getPetBonus(selectedPet).attack * 100).toFixed(1) }}%</span>
        </div>
        <div class="detail-row">
          <span>防御加成</span><span>+{{ (getPetBonus(selectedPet).defense * 100).toFixed(1) }}%</span>
        </div>
        <div class="detail-row">
          <span>生命加成</span><span>+{{ (getPetBonus(selectedPet).health * 100).toFixed(1) }}%</span>
        </div>
        <div class="modal-actions">
          <button
            class="btn-small"
            @click="openPetPortrait(selectedPet)"
            title="查看灵宠立绘（可在立绘中切换皮肤）"
          >
            🖼️ 立绘
          </button>
          <button
            class="btn-small btn-primary"
            @click="upgradePet(selectedPet)"
            :disabled="!canUpgrade(selectedPet)"
          >
            升级({{ getUpgradeCost(selectedPet) }}精华)
          </button>
          <button
            class="btn-small btn-warning"
            @click="evolvePet(selectedPet)"
            :disabled="!canEvolve(selectedPet)"
            :title="`需要 ${getEvolveCost(selectedPet)} 升星碎片`"
          >
            升星({{ getEvolveCost(selectedPet) }}碎片)
          </button>
          <button
            class="btn-small btn-danger"
            @click="confirmReleasePet(selectedPet)"
            :disabled="equippedPetIds.has(selectedPet.uid || selectedPet.id)"
            :title="equippedPetIds.has(selectedPet.uid || selectedPet.id) ? '出战或装备中的灵宠无法放生' : ''"
          >
            {{ equippedPetIds.has(selectedPet.uid || selectedPet.id) ? '装备中' : '放生' }}
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- 灵宠立绘弹窗 -->
  <PetPortraitModal
    v-if="showPetPortrait"
    :pet="portraitPet"
    @close="showPetPortrait = false"
    @update-skin="onPetSkinChange"
  />

  <!-- 批量放生确认弹窗 -->
  <div v-if="showBatchReleaseConfirm" class="simple-modal" @click.self="showBatchReleaseConfirm = false">
    <div class="simple-modal-content">
      <div class="modal-header"><h3>批量放生确认</h3></div>
      <p>
        确定要放生{{ selectedRarityToRelease === 'all' ? '所有' : petRarities[selectedRarityToRelease].name }}品阶的未出战灵宠吗？此操作不可撤销。
      </p>
      <div class="modal-actions">
        <button class="btn-small" @click="showBatchReleaseConfirm = false">取消</button>
        <button class="btn-small btn-danger" @click="batchReleasePets">确认放生</button>
      </div>
    </div>
  </div>

  <!-- 灵宠放生确认弹窗 -->
  <div v-if="showReleaseConfirm" class="simple-modal" @click.self="cancelReleasePet">
    <div class="simple-modal-content">
      <div class="modal-header"><h3>灵宠放生</h3></div>
      <p v-if="petToRelease">确定要放生 {{ petToRelease.name }} 吗？此操作不可撤销，且不会返还已消耗的道具。</p>
      <div class="modal-actions">
        <button class="btn-small" @click="cancelReleasePet">取消</button>
        <button class="btn-small btn-danger" @click="releasePet">确认放生</button>
      </div>
    </div>
  </div>

  <!-- 装备列表弹窗 -->
  <div v-if="showEquipmentModal" class="simple-modal" @click.self="showEquipmentModal = false">
    <div class="simple-modal-content wide">
      <div class="modal-header">
        <h3>{{ equipmentModalTitle }}</h3>
        <button class="btn-small" @click="showEquipmentModal = false">关闭</button>
      </div>
      <div class="modal-toolbar">
        <select v-model="selectedQuality" class="simple-select">
          <option v-for="opt in qualityOptions" :key="opt.value" :value="opt.value" :disabled="opt.disabled">
            {{ opt.label }}
          </option>
        </select>
        <button class="btn-small btn-success" :disabled="equipmentList.length === 0" @click="sortEquipmentByScore">
          🔼 按评分排序
        </button>
        <button class="btn-small btn-warning" :disabled="equipmentList.length === 0" @click="batchSellEquipments">
          一键出售
        </button>
      </div>
      <div v-if="equipmentList.length > 0" class="pagination-info">
        共 {{ filteredEquipmentList.length }} 件，当前第 {{ currentEquipmentPage }} 页
        <button class="btn-small" :disabled="currentEquipmentPage <= 1" @click="currentEquipmentPage--">上一页</button>
        <button class="btn-small" :disabled="currentEquipmentPage * equipmentPageSize >= filteredEquipmentList.length" @click="currentEquipmentPage++">下一页</button>
      </div>
      <div v-if="equipmentList.length" class="simple-grid" :class="{ mobile: isMobile }">
        <div
          v-for="equipment in equipmentList"
          :key="equipment.id"
          class="simple-card"
          @click="showEquipmentDetails(equipment)"
        >
          <div class="card-header">
            <span class="equip-name">{{ equipment.name }}<span v-if="equipment.enhanceLevel > 0" class="eq-enhance">+{{ equipment.enhanceLevel }}</span></span>
          </div>
          <div class="card-body">
            <div class="equip-meta">
              <span class="simple-tag" :style="{ color: qualityInfoOf(equipment).color }">
                {{ qualityInfoOf(equipment).name }}
              </span>
              <span class="equip-score-badge">评分 {{ formatEquipmentScore(equipment) }}</span>
              <span v-if="bestAffixTier(equipment.affixes)" class="qtier-badge qtier-card" :class="qualityTierClass(bestAffixTier(equipment.affixes))">{{ qualityTierLabel(bestAffixTier(equipment.affixes)) }}{{ bestAffixTierTag(bestAffixTier(equipment.affixes)) ? '·' + bestAffixTierTag(bestAffixTier(equipment.affixes)) : '' }}</span>
            </div>
            <p class="equip-affix-preview">词条：{{ formatAffixNames(equipment.affixes) }}</p>
            <p>境界要求：{{ getRealmName(equipment.requiredRealm || 1).name }}</p>
          </div>
        </div>
      </div>
      <div v-else class="empty-state">没有任何装备</div>
    </div>
  </div>

  <!-- 装备详情弹窗 -->
  <div v-if="showEquipmentDetailModal" class="simple-modal equipment-detail-modal" @click.self="showEquipmentDetailModal = false">
    <div class="simple-modal-content equipment-detail-content">
      <div class="modal-header">
        <h3><WorkshopIcon :gear="selectedEquipment" />{{ selectedEquipment?.name || '装备详情' }}<span v-if="selectedEquipment && selectedEquipment.enhanceLevel > 0" class="eq-enhance">+{{ selectedEquipment.enhanceLevel }}</span></h3>
        <button class="btn-small" @click="showEquipmentDetailModal = false">关闭</button>
      </div>
      <div v-if="selectedEquipment" class="modal-body">
        <div class="detail-row">
          <span>品质</span>
          <span class="simple-tag" :style="{ color: qualityInfoOf(selectedEquipment).color }">
            {{ qualityInfoOf(selectedEquipment).name }}
          </span>
        </div>
        <div class="detail-row">
          <span>类型</span><span>{{ equipmentTypes[selectedEquipment.slot || selectedEquipment.type] }}</span>
        </div>
        <div class="detail-row">
          <span>强化等级</span><span>+{{ selectedEquipment.enhanceLevel || 0 }}</span>
        </div>
        <div class="detail-row">
          <span>装备评分</span><span class="equipment-score">{{ formatEquipmentScore(selectedEquipment) }}</span>
        </div>
        <div v-if="selectedEquipment.setId" class="detail-row">
          <span>套装</span>
          <span class="set-tag" :style="{ color: getSetInfo(selectedEquipment.setId)?.color }">
            {{ getSetInfo(selectedEquipment.setId)?.name }}
          </span>
        </div>
        <div class="simple-divider">基础属性</div>
        <div class="detail-row stat-header">
          <span class="stat-name">属性</span>
          <span class="stat-base">基础</span>
          <span class="stat-final">最终</span>
        </div>
        <div v-for="(value, stat) in filteredEquipmentStats" :key="stat" class="detail-row stat-row">
          <span class="stat-name">{{ getStatName(stat) }}</span>
          <span class="stat-base">{{ formatStatValue(stat, value) }}</span>
          <span class="stat-final">{{ formatStatValue(stat, equipmentFinalStats[stat] ?? value) }}</span>
        </div>
        <div v-if="selectedEquipment.affixes && selectedEquipment.affixes.length > 0" class="affixes-section">
          <div class="simple-divider">词条</div>
          <div v-for="affix in selectedEquipment.affixes" :key="affix.id" class="affix-row">
            <span class="affix-left">
              <span v-if="affix.qualityTier" class="qtier-badge" :class="qualityTierClass(affix.qualityTier)">{{ qualityTierLabel(affix.qualityTier) }}</span>
              <span class="affix-name" :class="'affix-tier-' + affix.tier">{{ affix.name }}</span>
            </span>
            <span>{{ getStatName(affix.stat) }} {{ affix.valueType === 'percent' ? '+' + (affix.value * 100).toFixed(1) + '%' : '+' + affix.value }}</span>
          </div>
        </div>
        <div v-if="selectedEquipment.setId" class="set-bonus-section">
          <div class="simple-divider">套装效果</div>
          <div v-for="bonus in getSetBonuses(selectedEquipment.setId)" :key="bonus.stat" class="set-bonus-row">
            <span>{{ bonus.label }}</span>
          </div>
        </div>
        <!-- 工艺面板（M0-B）：定向打造词缀 -->
        <div class="craft-section">
          <div class="simple-divider">工艺 · 定向打造</div>
          <div v-if="selectedEquipment.corrupted" class="craft-corrupted-hint">⚠ 该装备已腐化，仅可使用「血祭符」</div>
          <div class="craft-currency-list">
            <button
              v-for="cur in craftCurrencyList"
              :key="cur.id"
              class="craft-currency-btn"
              :class="{ active: selectedCraftCurrency === cur.id, 'is-empty': cur.count === 0 }"
              :disabled="cur.count === 0 || (selectedEquipment.corrupted && cur.id !== 'blood_sigil')"
              :title="cur.desc"
              @click="selectCraftCurrency(cur.id)"
            >
              {{ cur.name }}<em class="cur-count">×{{ cur.count }}</em>
            </button>
          </div>
          <div v-if="currentCraftCurrency" class="craft-detail">
            <p class="craft-desc">{{ currentCraftCurrency.desc }}</p>
            <div v-if="currentCraftCurrency.needTarget" class="craft-target-list">
              <span
                v-for="affix in (selectedEquipment.affixes || [])"
                :key="affix.id"
                class="craft-target-affix"
                :class="{ active: selectedTargetAffix === affix.id, locked: affix.locked }"
                @click="selectedTargetAffix = affix.id"
              >
                {{ affix.name }}<em v-if="affix.qualityTier" class="cur-count">·T{{ affix.qualityTier }}</em><em v-if="affix.locked">🔒</em>
              </span>
            </div>
            <button class="btn-small craft-apply-btn" :disabled="!canApplyCraft" @click="applyCraft">
              使用{{ currentCraftCurrency.name }}
            </button>
            <p v-if="craftMessage" class="craft-message" :class="{ error: craftMessageError }">{{ craftMessage }}</p>
          </div>
          <p v-else class="craft-hint">选择一种工艺货币开始打造；货币由挂机掉落与分解装备获得。</p>
        </div>
        <!-- 灵纹槽（M1） -->
        <div v-if="(selectedEquipment.runes && selectedEquipment.runes.length > 0)" class="rune-section">
          <div class="simple-divider">灵纹槽（{{ selectedEquipment.runes.filter(r=>r).length }}/{{ selectedEquipment.runes.length }}）</div>
          <div class="rune-slots">
            <div
              v-for="(r, idx) in selectedEquipment.runes"
              :key="idx"
              class="rune-slot"
              :class="{ filled: !!r, ['re-' + (r ? r.element : '')]: !!r }"
              @click="onRuneSlotClick(idx)"
            >
              <template v-if="r">
                <span class="rune-name">{{ r.name }}</span>
                <span class="rune-desc">{{ runeStatDesc(r) }}</span>
                <span class="rune-remove" title="卸下" @click.stop="unsocketRune(idx)">×</span>
              </template>
              <span v-else class="rune-empty">空槽 ＋</span>
            </div>
          </div>
          <div v-if="runeSynergyList.length" class="rune-synergy">
            <span v-for="(s, i) in runeSynergyList" :key="i" class="synergy-tag">共鸣·{{ elementName(s.element) }} {{ synergyDesc(s) }}</span>
          </div>
          <div v-if="socketingSlot !== null" class="rune-picker">
            <div class="simple-divider">选择灵纹 → 槽位 {{ socketingSlot + 1 }}</div>
            <div v-if="playerRunes.length === 0" class="rune-hint">暂无灵纹，可通过 Boss / 高难挂机获得</div>
            <div class="rune-picker-list">
              <span
                v-for="r in playerRunes"
                :key="r.id || r.name"
                class="rune-chip"
                :class="['re-' + r.element, { 'rune-chip-disabled': r.count <= 0 }]"
                @click="r.count > 0 && doSocketRune(r)"
              >
                {{ r.name }}<em>{{ runeStatDesc(r) }}</em>
                <span class="rune-count">×{{ r.count }}</span>
              </span>
            </div>
            <button class="btn-small" @click="socketingSlot = null">取消</button>
          </div>
        </div>
        <div class="enhance-preview-section">
          <div class="simple-divider">强化预览 (+1 ~ +12)</div>
          <div class="enhance-preview-grid">
            <div class="enhance-preview-header">
              <span>等级</span>
              <span>倍率</span>
              <span>评分</span>
            </div>
            <div v-for="p in enhancePreview" :key="p.level" class="enhance-preview-row">
              <span>+{{ p.level }}</span>
              <span>×{{ Math.round(p.multiplier * 100) / 100 }}</span>
              <span>{{ formatEquipmentScore(p.score) }}</span>
            </div>
          </div>
        </div>
        <div class="modal-actions four-grid">
          <button
            class="btn-small"
            @click="showEquipTargetModal = true"
            :disabled="playerStore.level < (selectedEquipment?.requiredRealm || 1) || equipTargetMembers.length === 0"
          >
            装备
          </button>
          <button
            class="btn-small btn-danger"
            @click="showSellDisassemble = true"
          >
            出售/分解
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- 选择出战角色弹窗 -->
  <div v-if="showEquipTargetModal" class="simple-modal" @click.self="showEquipTargetModal = false">
    <div class="simple-modal-content">
      <div class="modal-header">
        <h3>选择装备对象</h3>
        <button class="btn-small" @click="showEquipTargetModal = false">关闭</button>
      </div>
      <div class="modal-body">
        <p>将「{{ selectedEquipment?.name }}」装备给：</p>
        <div v-if="equipTargetMembers.length === 0" class="empty-state">
          当前没有出战角色
        </div>
        <div v-else class="equip-target-list">
          <div
            v-for="member in equipTargetMembers"
            :key="member.id"
            class="equip-target-item"
            @click="equipToMember(member)"
          >
            <img v-if="getCharacterAvatar(member)" :src="getCharacterThumbnail(member)" class="target-avatar" loading="lazy" decoding="async" />
            <span class="target-name">{{ member.name }}</span>
            <span class="target-level">Lv.{{ member.level }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- 出售 / 分解选择弹窗 -->
  <div v-if="showSellDisassemble" class="simple-modal" @click.self="showSellDisassemble = false">
    <div class="simple-modal-content">
      <div class="modal-header"><h3>出售 / 分解</h3></div>
      <p>请选择对「{{ selectedEquipment?.name }}」的处理方式：</p>
      <div class="modal-actions sell-disassemble-actions">
        <button class="btn-small btn-warning" @click="sellCurrentEquipment">
          出售（获得 {{ sellPreview }} 灵石）
        </button>
        <button class="btn-small btn-info" @click="disassembleCurrentEquipment">
          分解（获得强化石 / 高级洗炼石）
        </button>
        <button class="btn-small" @click="showSellDisassemble = false">返回</button>
      </div>
    </div>
  </div>

  <!-- 素材批量卖出弹窗 -->
  <div v-if="showMaterialSellModal" class="simple-modal" @click.self="showMaterialSellModal = false">
    <div class="simple-modal-content">
      <div class="modal-header">
        <h3>批量卖出素材</h3>
        <button class="btn-small" @click="showMaterialSellModal = false">关闭</button>
      </div>
      <div class="modal-body">
        <p>已选择 {{ selectedMaterials.length }} 种素材</p>
        <div class="material-sell-list">
          <div v-for="mat in selectedMaterials" :key="mat.id" class="material-sell-row">
            <span>{{ mat.name }}</span>
            <span class="material-sell-count">
              <button class="btn-mini" @click="decreaseSellCount(mat)" :disabled="materialSellCounts[mat.id] <= 1">-</button>
              <input
                type="number"
                v-model.number="materialSellCounts[mat.id]"
                :min="1"
                :max="mat.count"
                class="count-input"
              />
              <button class="btn-mini" @click="increaseSellCount(mat)" :disabled="materialSellCounts[mat.id] >= mat.count">+</button>
              <span class="sell-max-btn" @click="setMaxSellCount(mat)">全部</span>
            </span>
            <span>× {{ getMaterialPrice(mat) }} = {{ getMaterialPrice(mat) * (materialSellCounts[mat.id] || 1) }} 灵石</span>
          </div>
        </div>
        <div class="sell-total">
          总计: <strong>{{ totalSellPrice }} 灵石</strong>
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn-small" @click="showMaterialSellModal = false">取消</button>
        <button class="btn-small btn-danger" @click="confirmSellMaterials">确认卖出</button>
      </div>
    </div>
  </div>

  <!-- 素材快速卖出弹窗 -->
  <div v-if="showQuickSellModal" class="simple-modal" @click.self="showQuickSellModal = false">
    <div class="simple-modal-content">
      <div class="modal-header">
        <h3>快速卖出</h3>
        <button class="btn-small" @click="showQuickSellModal = false">关闭</button>
      </div>
      <div class="modal-body">
        <p v-if="quickSellMaterial">
          {{ quickSellMaterial.name }}（持有 {{ quickSellMaterial.count }} 个）
        </p>
        <div class="quick-sell-count">
          <span>卖出数量：</span>
          <button class="btn-mini" @click="quickSellCount = Math.max(1, quickSellCount - 1)">-</button>
          <input
            type="number"
            v-model.number="quickSellCount"
            :min="1"
            :max="quickSellMaterial?.count || 1"
            class="count-input"
          />
          <button class="btn-mini" @click="quickSellCount = Math.min(quickSellMaterial?.count || 1, quickSellCount + 1)">+</button>
          <span class="sell-max-btn" @click="quickSellCount = quickSellMaterial?.count || 1">全部</span>
        </div>
        <p v-if="quickSellMaterial">
          预计获得：{{ getMaterialPrice(quickSellMaterial) * quickSellCount }} 灵石
        </p>
      </div>
      <div class="modal-actions">
        <button class="btn-small" @click="showQuickSellModal = false">取消</button>
        <button class="btn-small btn-danger" @click="confirmQuickSell">确认卖出</button>
      </div>
    </div>
  </div>

  <!-- 丹药服用弹窗 -->
  <div v-if="showPillConsumeModal" class="simple-modal" @click.self="showPillConsumeModal = false">
    <div class="simple-modal-content">
      <div class="modal-header">
        <h3>
          服用
          <span v-if="selectedPill" :style="{ color: getPillGradeColor(selectedPill.grade) }">
            <WorkshopIcon :slot-key="`pill/${selectedPill.id}`" />{{ selectedPill.name }}
          </span>
        </h3>
        <button class="btn-small" @click="showPillConsumeModal = false">关闭</button>
      </div>
      <div class="modal-body">
        <template v-if="selectedPill">
          <div class="detail-row">
            <span>效果</span>
            <span class="pill-effect-value">{{ selectedPill.effectText }}</span>
          </div>
          <div class="detail-row">
            <span>持有</span>
            <span>×{{ selectedPill.count }}</span>
          </div>
          <div class="detail-row">
            <span>服用数量</span>
            <n-input-number
              v-model:value="pillConsumeCount"
              :min="1"
              :max="selectedPill?.count || 1"
              size="small"
              style="width: 140px;"
            />
            <button class="btn-small btn-outline" @click="pillConsumeCount = selectedPill?.count || 1">一键拉满</button>
          </div>
          <div class="detail-row">
            <span>说明</span>
            <span>{{ selectedPill.description }}</span>
          </div>
          <div class="simple-divider">选择服用角色</div>
          <p v-if="isTeamBuffPill(selectedPill.effect?.type)" class="team-buff-hint">
            该丹药为全队增益，选择任意出战角色即可全队生效
          </p>
          <div v-if="pillConsumeMembers.length === 0" class="empty-state">
            当前没有出战角色
          </div>
          <div v-else class="equip-target-list">
            <div
              v-for="member in pillConsumeMembers"
              :key="member.id"
              class="equip-target-item"
              @click="consumePillForMember(member)"
            >
              <img v-if="getCharacterAvatar(member)" :src="getCharacterThumbnail(member)" class="target-avatar" loading="lazy" decoding="async" />
              <span class="target-name">{{ member.name }}</span>
              <span class="target-level">Lv.{{ member.level }}</span>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>

</template>

<script setup>
  import WorkshopIcon from '../components/WorkshopIcon.vue'
// 显式组件名，供 App.vue 的 keep-alive include 精确匹配
defineOptions({ name: 'Inventory' })
  import { usePlayerStore, computePetMultiplier } from '../stores/player'
  import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
  import { useMessage, useDialog } from 'naive-ui'
  import { getStatName, formatStatValue } from '../plugins/stats'
  import { getRealmName } from '../plugins/realm'
  import { getCharacterAvatar, getCharacterThumbnail } from '../plugins/characters'
  import { pillRecipes, pillGrades, pillTypes, calculatePillEffect } from '../plugins/pills'
  import { enhanceEquipment, reforgeEquipment, calculateEquipmentScore, formatEquipmentScore, rarityConfig, setBonuses } from '../plugins/equipment'
  import { qualityTierLabel, qualityTierClass, bestAffixTier, bestAffixTierTag } from '../utils/affixQuality'
  import { craftCurrencies } from '../plugins/craftCurrency'
  import { getRuneSynergy, RUNE_ELEMENTS, getRuneStats } from '../plugins/runes'
  import { getPetThumbnail } from '../plugins/pets'
  import { getBossMaterialBaseValue } from '../plugins/cultivationSystem'
  import PetPortraitModal from '../components/PetPortraitModal.vue'

  // 移动端适配
  const isMobile = ref(window.innerWidth <= 768)
  const updateIsMobile = () => {
    isMobile.value = window.innerWidth <= 768
  }
  onMounted(() => window.addEventListener('resize', updateIsMobile))
  onUnmounted(() => window.removeEventListener('resize', updateIsMobile))

  // 分页相关
  const currentPage = ref(1)
  const pageSize = ref(12)

  // 排序标志
  const petsSortedByScore = ref(false)
  const equipmentSortedByScore = ref(false)

  // 已装备灵宠 -> 装备者名称映射（用于卡片"已装备"角标显示归属）
  // 含玩家出战 + 各宗门成员装备中的灵宠
  const equippedPetOwners = computed(() => {
    const map = new Map()
    if (playerStore.activePet) {
      map.set(playerStore.activePet.uid || playerStore.activePet.id, '玩家出战')
    }
    playerStore.sectMembers.forEach(m => {
      if (m.equippedPet) {
        map.set(m.equippedPet.uid || m.equippedPet.id, m.name)
      }
    })
    return map
  })

  // 过滤后的灵宠列表：已装备灵宠顶置显示，便于玩家直接强化
  const filteredPets = computed(() => {
    // 1) 已装备灵宠（从 activePet + sectMembers.equippedPet 收集实际引用，保持响应式）
    const equipped = []
    if (playerStore.activePet) equipped.push(playerStore.activePet)
    playerStore.sectMembers.forEach(m => {
      if (m.equippedPet) equipped.push(m.equippedPet)
    })
    const equippedFiltered = selectedRarityToRelease.value === 'all'
      ? equipped
      : equipped.filter(pet => pet.rarity === selectedRarityToRelease.value)
    // 2) 背包内未装备灵宠
    const pets = playerStore.items.filter(item => item.type === 'pet')
    let result = selectedRarityToRelease.value === 'all' ? pets : pets.filter(pet => pet.rarity === selectedRarityToRelease.value)
    if (petsSortedByScore.value) {
      // 排序时已装备的仍顶置，仅在各自分组内排序
      equippedFiltered.sort((a, b) => calculatePetScore(b) - calculatePetScore(a))
      result = [...result].sort((a, b) => calculatePetScore(b) - calculatePetScore(a))
    }
    // 3) 已装备在前，未装备在后
    return [...equippedFiltered, ...result]
  })

  // 当前页显示的灵宠
  const displayPets = computed(() => {
    const start = (currentPage.value - 1) * pageSize.value
    const end = start + pageSize.value
    return filteredPets.value.slice(start, end)
  })

  // 灵宠按评分排序
  const sortPetsByScore = () => {
    petsSortedByScore.value = !petsSortedByScore.value
    currentPage.value = 1
    if (petsSortedByScore.value) {
      message.success('灵宠已按评分从高到低排序')
    } else {
      message.success('灵宠已恢复默认排序')
    }
  }

  const playerStore = usePlayerStore()
  const message = useMessage()
  const dialog = useDialog()

  // 素材分类
  const materialCategories = [
    { key: 'all', label: '全部' },
    { key: 'herb', label: '灵草' },
    { key: 'ore', label: '矿料' },
    { key: 'liquid', label: '灵液' },
    { key: 'core', label: '妖核' },
    { key: 'special', label: '奇遇' },
    { key: 'boss_material', label: 'BOSS素材' },
    { key: 'boss_ticket', label: '挑战券' },
    { key: 'pet', label: '灵宠素材' },
    { key: 'other', label: '其他资源' }
  ]
  const selectedMaterialCategory = ref('all')

  const groupedMaterials = computed(() => {
    const map = {}
    const materials = playerStore.materials || []
    materials.forEach(mat => {
      const key = mat.id || mat.name + mat.kind
      if (!map[key]) {
        map[key] = { ...mat, count: 0 }
      }
      map[key].count++
    })
    return Object.values(map)
  })

  // 其他资源：存于独立计数器的资源（高级洗炼石/工艺货币/灵纹/幻灵结晶/灵宠碎片）。
  // 背包"素材"原本只读 playerStore.materials，导致这些资源在背包里完全看不见——
  // 玩家分解装备看到"获得强化石+高级洗炼石"，却只能在背包找到强化石，高级洗炼石凭空消失。
  // 这里把它们作为只读虚拟条目并入素材视图，让玩家在一处看到全部拥有物。
  const virtualResources = computed(() => {
    const list = []
    const ps = playerStore
    if (ps.refinementStones > 0) {
      list.push({
        id: 'virt_reforge_stone', name: '高级洗炼石', kind: 'refinement',
        quality: 'legendary', description: '八卦炉大洗练消耗（可改变词条种类并冲击高数值）；获得难度介于高级强化石与至尊强化石之间',
        count: ps.refinementStones, virtual: true, sellable: true, usage: '八卦炉 → 大洗练'
      })
    }
    if (ps.craftCurrencies) {
      for (const [cid, n] of Object.entries(ps.craftCurrencies)) {
        if (n > 0) {
          const def = craftCurrencies[cid]
          list.push({
            id: 'virt_' + cid, name: def?.name || cid, kind: 'craft_currency',
            quality: 'rare', description: def?.desc || '工艺货币，用于装备打造/点化',
            count: n, virtual: true, sellable: true, usage: '炼器 → 点化/打造'
          })
        }
      }
    }
    // 灵纹按 r.id 聚合堆叠，避免出现「焚天纹」「焚天纹（rune）」「焚天纹（rune）（1）」等多个同名条目
    const runeAggMap = {}
    for (const r of (ps.runes || [])) {
      const rid = r.id || r.name
      if (!runeAggMap[rid]) {
        const el = RUNE_ELEMENTS[r.element]
        runeAggMap[rid] = {
          id: 'virt_' + rid, name: r.name || r.id, kind: 'rune',
          quality: r.rarity || 'rare',
          description: `五行·${el?.name || '?'}　灵纹，用于装备镶嵌`,
          count: 0, virtual: true, sellable: true, usage: '炼器 → 镶嵌'
        }
      }
      runeAggMap[rid].count++
    }
    Object.values(runeAggMap).forEach(r => list.push(r))
    if (ps.phantomCrystals > 0) {
      list.push({
        id: 'virt_phantom_crystal', name: '幻灵结晶', kind: 'phantom',
        quality: 'epic', description: '用于抽取幻灵（抽卡）',
        count: ps.phantomCrystals, virtual: true, usage: '幻灵阁 → 抽取'
      })
    }
    if (ps.petFragments > 0) {
      list.push({
        id: 'virt_pet_fragment', name: '灵宠碎片', kind: 'pet_fragment',
        quality: 'rare', description: '用于灵宠升星',
        count: ps.petFragments, virtual: true, usage: '灵宠 → 升星'
      })
    }
    if (ps.petEssence > 0) {
      list.push({
        id: 'virt_pet_essence', name: '灵宠精华', kind: 'pet_essence',
        quality: 'rare', description: '用于灵宠升级',
        count: ps.petEssence, virtual: true, usage: '灵宠 → 升级'
      })
    }
    // 同名去重逻辑已删除：灵纹改为按 id 聚合 count，不再产生重名虚拟条目；
    // 工艺货币的 cid 各不相同、虚拟条目 id 唯一，也不存在重名问题。
    return list
  })

  const allMaterialEntries = computed(() => [...groupedMaterials.value, ...virtualResources.value])

  // 「灵宠素材」分类：灵宠精华（升级）+ 灵宠碎片（升星）
  const PET_MATERIAL_KINDS = ['pet_essence', 'pet_fragment']
  const isPetMaterial = (m) => PET_MATERIAL_KINDS.includes(m.kind)

  const filteredMaterials = computed(() => {
    const cat = selectedMaterialCategory.value
    if (cat === 'all') return allMaterialEntries.value
    if (cat === 'other') return virtualResources.value.filter(m => !isPetMaterial(m))
    if (cat === 'pet') return virtualResources.value.filter(m => isPetMaterial(m))
    return allMaterialEntries.value.filter(m => m.kind === cat)
  })

  // 可出售数量：真实素材 + 标记为 sellable 的虚拟条目（洗炼石/工艺货币/灵纹）
  const sellableMaterialsCount = computed(() => filteredMaterials.value.filter(m => m.sellable || !m.virtual).length)

  const currentMaterialPage = ref(1)
  const materialPageSize = ref(12)

  // 切换素材分类时重置页码到第 1 页，避免之前翻到第 N 页后切到分类页数不足导致显示空
  watch(selectedMaterialCategory, () => { currentMaterialPage.value = 1 })

  const displayMaterials = computed(() => {
    const start = (currentMaterialPage.value - 1) * materialPageSize.value
    const end = start + materialPageSize.value
    return filteredMaterials.value.slice(start, end)
  })

  const materialQualityNames = {
    common: '普通',
    uncommon: '优良',
    rare: '稀有',
    epic: '珍贵',
    legendary: '极品',
    mythic: '神品'
  }

  const materialQualityColors = {
    common: '#9e9e9e',
    uncommon: '#4caf50',
    rare: '#2196f3',
    epic: '#9c27b0',
    legendary: '#ff9800',
    mythic: '#f44336'
  }

  const materialKindNames = {
    herb: '灵草',
    ore: '矿料',
    liquid: '灵液',
    core: '妖核',
    special: '奇遇素材',
    boss_material: 'BOSS素材',
    boss_ticket: '挑战券',
    refinement: '高级洗炼石',
    craft_currency: '工艺货币',
    rune: '灵纹',
    phantom: '幻灵结晶',
    pet_fragment: '灵宠碎片',
    pet_essence: '灵宠精华'
  }

  const MATERIAL_PRICE_MAP = {
    common: 5,
    uncommon: 10,
    rare: 25,
    epic: 60,
    legendary: 150,
    mythic: 400
  }

  const getMaterialQualityName = (mat) => materialQualityNames[mat.quality] || '普通'
  const getMaterialColor = (mat) => materialQualityColors[mat.quality] || '#9e9e9e'
  const getMaterialKindName = (kind) => materialKindNames[kind] || '素材'
  const getMaterialUnitPrice = (mat) => MATERIAL_PRICE_MAP[mat.quality] || 5
  const getMaterialTotalPrice = (mat) => getMaterialUnitPrice(mat) * (mat.count || 1)

  // 素材多选模式
  const isMaterialSelectMode = ref(false)
  const selectedMaterialIds = ref([])
  const materialSellCounts = ref({})
  const showMaterialSellModal = ref(false)
  const showQuickSellModal = ref(false)
  const quickSellMaterial = ref(null)
  const quickSellCount = ref(1)

  const openQuickSell = (mat) => {
    quickSellMaterial.value = mat
    quickSellCount.value = 1
    showQuickSellModal.value = true
  }

  const confirmQuickSell = () => {
    if (!quickSellMaterial.value) return
    const mat = quickSellMaterial.value
    const result = mat.virtual
      ? playerStore.sellVirtualMaterial(mat.kind, mat.id, quickSellCount.value)
      : playerStore.sellMaterial(mat.kind, mat.id, quickSellCount.value)
    if (result.success) {
      message.success(`卖出 ${result.sellCount} 个${mat.name}，获得 ${result.totalPrice} 灵石`)
      showQuickSellModal.value = false
    } else {
      message.error(result.message || '卖出失败')
    }
  }

  const toggleMaterialSelectMode = () => {
    isMaterialSelectMode.value = !isMaterialSelectMode.value
    selectedMaterialIds.value = []
    materialSellCounts.value = {}
  }

  const isMaterialSelected = (mat) => selectedMaterialIds.value.includes(mat.id)

  const toggleMaterialSelect = (mat) => {
    if (mat.virtual && !mat.sellable) return
    const idx = selectedMaterialIds.value.indexOf(mat.id)
    if (idx >= 0) {
      selectedMaterialIds.value.splice(idx, 1)
      delete materialSellCounts.value[mat.id]
    } else {
      selectedMaterialIds.value.push(mat.id)
      materialSellCounts.value[mat.id] = mat.count
    }
  }

  const handleMaterialClick = (mat) => {
    if (mat.virtual && !mat.sellable) {
      message.info(`${mat.name}：${mat.usage || '该资源不可在背包出售'}`)
      return
    }
    if (isMaterialSelectMode.value) {
      toggleMaterialSelect(mat)
    } else {
      openQuickSell(mat)
    }
  }

  const selectedMaterials = computed(() => {
    return filteredMaterials.value.filter(m => selectedMaterialIds.value.includes(m.id))
  })

  const materialPriceMap = { common: 5, uncommon: 10, rare: 25, epic: 60, legendary: 150, mythic: 400 }
  // BOSS 素材按对应 BOSS 强度定价（hpMult+atkMult 派生），其余素材沿用品质折价表
  const getMaterialPrice = (mat) => {
    if (mat.kind === 'boss_material') return getBossMaterialBaseValue(mat.id) || materialPriceMap.mythic
    return materialPriceMap[mat.quality] || 5
  }

  const increaseSellCount = (mat) => {
    const cur = materialSellCounts.value[mat.id] || 1
    if (cur < mat.count) materialSellCounts.value[mat.id] = cur + 1
  }
  const decreaseSellCount = (mat) => {
    const cur = materialSellCounts.value[mat.id] || 1
    if (cur > 1) materialSellCounts.value[mat.id] = cur - 1
  }
  const setMaxSellCount = (mat) => {
    materialSellCounts.value[mat.id] = mat.count
  }

  const totalSellPrice = computed(() => {
    let total = 0
    selectedMaterials.value.forEach(mat => {
      const cnt = materialSellCounts.value[mat.id] || 1
      total += getMaterialPrice(mat) * cnt
    })
    return total
  })

  const confirmSellMaterials = () => {
    let totalGot = 0
    selectedMaterials.value.forEach(mat => {
      const cnt = materialSellCounts.value[mat.id] || 1
      const result = mat.virtual
        ? playerStore.sellVirtualMaterial(mat.kind, mat.id, cnt)
        : playerStore.sellMaterial(mat.kind, mat.id, cnt)
      if (result.success) totalGot += result.totalPrice
    })
    message.success(`卖出完成，共获得 ${totalGot} 灵石`)
    showMaterialSellModal.value = false
    isMaterialSelectMode.value = false
    selectedMaterialIds.value = []
    materialSellCounts.value = {}
  }

  // 丹药品阶颜色
  const pillGradeColors = {
    grade1: '#9e9e9e',
    grade2: '#4caf50',
    grade3: '#2196f3',
    grade4: '#9c27b0',
    grade5: '#ff9800',
    grade6: '#f44336',
    grade7: '#FFD700',
    grade8: '#00BFFF',
    grade9: '#FF00FF'
  }
  const getPillGradeColor = grade => pillGradeColors[grade] || '#DAA520'

  // 丹药效果描述（复用 Alchemy.vue 逻辑）
  const getEffectDescription = effect => {
    if (!effect) return '-'
    const statNames = { attack: '攻击', defense: '防御', health: '生命', speed: '速度' }
    switch (effect.type) {
      case 'permanentStat':
        return `永久${statNames[effect.stat] || effect.stat} +${Math.round(effect.value)}`
      case 'breakthroughRate':
        return `突破成功率 +${(effect.value * 100).toFixed(0)}%`
      case 'enhanceRate':
        return `强化成功率 +${(effect.value * 100).toFixed(0)}%`
      case 'reforgeSafe':
        return `大洗练保底 ${Math.max(1, Math.round(effect.value))} 次`
      case 'healBattle':
        return `战斗回血 ${(effect.value * 100).toFixed(0)}% 最大生命`
      case 'cleanse':
        return '战斗中解控'
      case 'expGain':
        return `修为获取 +${(effect.value * 100).toFixed(0)}%`
      case 'dropRate':
        return `掉落加成 +${(effect.value * 100).toFixed(0)}%`
      case 'spiritStoneRate':
        return `灵石获取 +${(effect.value * 100).toFixed(0)}%`
      case 'cultivationRate':
        return `修炼速度 +${(effect.value * 100).toFixed(0)}%`
      case 'cultivationEfficiency':
        return `修炼效率 +${(effect.value * 100).toFixed(0)}%`
      case 'combatBoost':
        return `战斗属性 +${(effect.value * 100).toFixed(0)}%`
      case 'allAttributes':
        return `全属性 +${(effect.value * 100).toFixed(0)}%`
      case 'comprehension':
        return `悟性提升 +${(effect.value * 100).toFixed(0)}%`
      case 'autoHeal':
        return `每秒恢复 ${(effect.value * 100).toFixed(0)}% 最大生命`
      case 'effortGain': {
        let text = `努力值 +${Math.round(effect.value)} 点`
        if (effect.extraStatsPercent) {
          const extras = Object.entries(effect.extraStatsPercent)
            .map(([stat, val]) => `${statNames[stat] || stat} +${(val * 100).toFixed(0)}%`)
            .join('，')
          text += `，${extras}`
        }
        return text
      }
      default:
        return `效果 +${effect.value}`
    }
  }

  // 基于 ownedPills 的丹药列表
  const groupedPills = computed(() => {
    return Object.entries(playerStore.ownedPills || {})
      .map(([pillId, data]) => {
        const recipe = pillRecipes.find(r => r.id === pillId)
        if (!recipe) return null
        const effect = calculatePillEffect(recipe, playerStore.level)
        return {
          id: pillId,
          name: recipe.name,
          description: recipe.description,
          grade: recipe.grade,
          type: recipe.type,
          count: data.count || 0,
          effect,
          effectText: getEffectDescription(effect)
        }
      })
      .filter(Boolean)
  })

  const currentPillPage = ref(1)
  const pillPageSize = ref(12)

  const displayPills = computed(() => {
    const start = (currentPillPage.value - 1) * pillPageSize.value
    const end = start + pillPageSize.value
    return groupedPills.value.slice(start, end)
  })

  // 丹药服用弹窗
  const showPillConsumeModal = ref(false)
  const selectedPill = ref(null)
  const pillConsumeCount = ref(1)
  const pillConsumeMembers = computed(() => playerStore.getTeamMembersDetail().filter(m => m))

  const openPillConsumeModal = pill => {
    selectedPill.value = pill
    pillConsumeCount.value = 1
    showPillConsumeModal.value = true
  }

  // 全队 buff 类型（选择任意角色后全队生效）
  const isTeamBuffPill = effectType => {
    return ['spiritStoneRate', 'cultivationRate', 'cultivationEfficiency', 'expGain', 'dropRate', 'combatBoost', 'allAttributes', 'comprehension', 'autoHeal'].includes(effectType)
  }

  const consumePillForMember = member => {
    if (!selectedPill.value) return
    const count = pillConsumeCount.value || 1
    let allSuccess = true
    let failureMsg = ''
    const allChanges = []
    for (let i = 0; i < count; i++) {
      const result = playerStore.consumePill(selectedPill.value.id, member.id)
      if (!result.success) {
        allSuccess = false
        failureMsg = result.message || '服用失败'
        break
      }
      if (result.changes) allChanges.push(...result.changes)
    }
    if (!allSuccess) {
      message.warning(failureMsg)
      return
    }
    if (allChanges.length > 0) {
      const deltaMap = {}
      allChanges.forEach(c => {
        if (!deltaMap[c.stat]) deltaMap[c.stat] = 0
        deltaMap[c.stat] += c.delta
      })
      const summary = Object.entries(deltaMap)
        .map(([stat, delta]) => `${stat} +${delta}`)
        .join('，')
      message.success(`${member.name} 服用 ${selectedPill.value.name} ×${count}：${summary}`)
    } else {
      message.success(`${member.name} 服用 ${selectedPill.value.name} ×${count}`)
    }
    showPillConsumeModal.value = false
    selectedPill.value = null
  }

  // 标签页
  const activeTab = ref('materials')
  const tabs = [
    { name: 'materials', label: '素材' },
    { name: 'equipment', label: '装备' },
    { name: 'pills', label: '丹药' },
    { name: 'pets', label: '灵宠' }
  ]

  // 灵宠品质配置
  const petRarities = {
    divine: { name: '神品', color: '#FF0000', probability: 0.02, essenceBonus: 50 },
    celestial: { name: '仙品', color: '#FFD700', probability: 0.08, essenceBonus: 30 },
    mystic: { name: '玄品', color: '#9932CC', probability: 0.15, essenceBonus: 20 },
    spiritual: { name: '灵品', color: '#1E90FF', probability: 0.25, essenceBonus: 10 },
    mortal: { name: '凡品', color: '#32CD32', probability: 0.5, essenceBonus: 5 }
  }

  // 灵宠详情相关
  const showPetModal = ref(false)
  const selectedPet = ref(null)

  // 放生确认弹窗
  const showReleaseConfirm = ref(false)
  const showBatchReleaseConfirm = ref(false)
  const petToRelease = ref(null)

  // 显示放生确认弹窗
  const confirmReleasePet = pet => {
    petToRelease.value = pet
    showReleaseConfirm.value = true
  }

  // 取消放生
  const cancelReleasePet = () => {
    petToRelease.value = null
    showReleaseConfirm.value = false
  }

  // 执行放生
  const releasePet = () => {
    if (petToRelease.value) {
      const result = playerStore.releasePet(petToRelease.value.uid || petToRelease.value.id)
      if (result.success) {
        message.success(result.message)
      } else {
        message.error(result.message)
      }
      // 关闭所有相关弹窗
      showReleaseConfirm.value = false
      showPetModal.value = false
      petToRelease.value = null
    }
  }

  // 选中的放生品阶
  const selectedRarityToRelease = ref('all')

  // 收集被宗门成员装备的灵宠ID
  const equippedPetIds = computed(() => {
    const ids = new Set()
    if (playerStore.activePet) {
      ids.add(playerStore.activePet.uid || playerStore.activePet.id)
    }
    playerStore.sectMembers.forEach(m => {
      if (m.equippedPet) {
        ids.add(m.equippedPet.uid || m.equippedPet.id)
      }
    })
    return ids
  })

  // 批量放生函数
  const batchReleasePets = () => {
    const toRelease = playerStore.items.filter(
      item =>
        item.type === 'pet' &&
        !equippedPetIds.value.has(item.uid || item.id) &&
        (selectedRarityToRelease.value === 'all' || item.rarity === selectedRarityToRelease.value)
    )
    let totalEssence = 0
    let totalFragments = 0
    let count = 0
    toRelease.forEach(pet => {
      const result = playerStore.releasePet(pet.uid || pet.id)
      if (result.success) {
        count++
        totalEssence += result.returnAmount || 0
        const fragmentReturn = (pet.star || 0) * 2 + Math.floor(({ divine: 100, celestial: 60, mystic: 35, spiritual: 20, mortal: 10 }[pet.rarity] || 5) / 10)
        totalFragments += fragmentReturn
      }
    })
    showBatchReleaseConfirm.value = false
    if (count > 0) {
      message.success(
        `已放生 ${count} 只${
          selectedRarityToRelease.value === 'all' ? '' : petRarities[selectedRarityToRelease.value].name + '品阶'
        }未出战灵宠，获得 ${totalEssence} 灵宠精华、${totalFragments} 升星碎片`
      )
    } else {
      message.warning('没有可放生的灵宠')
    }
  }

  // 显示灵宠详情
  const showPetDetails = pet => {
    selectedPet.value = pet
    showPetModal.value = true
  }

  // 灵宠立绘弹窗：点击灵宠卡片右上角「🖼️」或详情弹窗「查看立绘」按钮触发
  const showPetPortrait = ref(false)
  const portraitPet = ref(null)
  const openPetPortrait = (pet) => {
    if (!pet) return
    portraitPet.value = pet
    showPetPortrait.value = true
  }
  // 立绘切换皮肤 → 持久化到灵宠 item
  const onPetSkinChange = ({ pet, skin }) => {
    if (!pet) return
    playerStore.setPetCurrentSkin(pet.id, skin)
  }

  // 计算灵宠属性加成（使用 store 共享函数 computePetMultiplier，确保面板显示 = 实际生效）
  // 公式：petMult = 1 + qualityBaseBonus + compoundGrowth
  //   qualityBaseBonus  品质基础（lvl1★0 也生效，divine +15%）
  //   compoundGrowth    复利成长（随升星/升级增长）
  const getPetBonus = pet => {
    if (!pet) return { attack: 0, defense: 0, health: 0 }
    const petMult = computePetMultiplier(pet)
    const totalGrowth = petMult - 1
    return {
      attack: totalGrowth,
      defense: totalGrowth,
      health: totalGrowth
    }
  }

  // 计算灵宠评分
  const calculatePetScore = pet => {
    if (!pet) return 0
    const rarityScoreMap = {
      divine: 1000,
      celestial: 600,
      mystic: 350,
      spiritual: 200,
      mortal: 100
    }
    const baseScore = rarityScoreMap[pet.rarity] || 100
    const levelScore = (pet.level || 1) * 20
    const starScore = (pet.star || 0) * 50
    return baseScore + levelScore + starScore
  }

  // 获取升级所需精华数量
  const getUpgradeCost = pet => {
    return (pet.level || 1) * 10
  }

  // 检查是否可以升级
  const canUpgrade = pet => {
    const cost = getUpgradeCost(pet)
    return playerStore.petEssence >= cost
  }

  // 获取升星所需碎片数量
  const getEvolveCost = pet => {
    if (!pet) return 0
    return playerStore.getEvolveCost(pet)
  }

  // 检查是否可以升星
  const canEvolve = pet => {
    if (!pet) return false
    return playerStore.petFragments >= getEvolveCost(pet)
  }

  // 升级灵宠
  const upgradePet = pet => {
    const result = playerStore.upgradePet(pet, getUpgradeCost(pet))
    if (result.success) {
      message.success(result.message)
    } else {
      message.error(result.message)
    }
  }

  // 升星灵宠（升星后保持详情弹窗打开，便于连续升星 / 查看属性变化）
  const evolvePet = pet => {
    const result = playerStore.evolvePet(pet)
    if (result.success) {
      message.success(result.message)
      // 重新从 store 拉取最新灵宠对象，确保 selectedPet 引用同步（响应式属性刷新）
      // 已装备灵宠不在 items 中，需统一查找：items / activePet / sectMembers.equippedPet
      const petKey = pet.uid || pet.id
      const freshPet = playerStore.items.find(item => (item.uid || item.id) === petKey && item.type === 'pet')
        || (playerStore.activePet && (playerStore.activePet.uid || playerStore.activePet.id) === petKey ? playerStore.activePet : null)
        || playerStore.sectMembers.reduce((acc, m) => acc || (m.equippedPet && (m.equippedPet.uid || m.equippedPet.id) === petKey ? m.equippedPet : null), null)
      if (freshPet) selectedPet.value = freshPet
    } else {
      message.error(result.message)
    }
  }

  // 装备类型配置
  const equipmentTypes = {
    head: '头部',
    body: '衣服',
    legs: '裤子',
    feet: '鞋子',
    shoulder: '肩甲',
    hands: '手套',
    wrist: '护腕',
    necklace: '项链',
    ring1: '戒指1',
    ring2: '戒指2',
    belt: '腰带',
    artifact: '法宝'
  }

  // 所有装备槽位（用于识别装备类物品，兼容 gacha 与挂机两种生成形态）
  const EQUIPMENT_SLOTS = ['head', 'body', 'legs', 'feet', 'shoulder', 'hands', 'wrist', 'necklace', 'ring1', 'ring2', 'belt', 'artifact']
  const isEquipmentItem = item => !!item && item.type !== 'pet' && item.type !== 'material' && (item.type === 'equipment' || (item.slot && EQUIPMENT_SLOTS.includes(item.slot)))

  // 是否有可装备物品（用于禁用一键按钮）
  const hasEquipableItems = computed(() => {
    return playerStore.items.some(item => {
      if (!isEquipmentItem(item)) return false
      const req = item.requiredRealm || 1
      return playerStore.level >= req
    })
  })

  // 一键装备最强装备
  const handleAutoEquipBest = () => {
    const result = playerStore.autoEquipBest()
    if (result.success) {
      message.success(result.message + (result.equipped ? '\n' + result.equipped.join('\n') : ''))
    } else {
      message.warning(result.message)
    }
  }

  // 当前选中的装备类型
  const selectedType = ref('')

  // 显示装备类型弹窗
  const showEquipmentList = type => {
    selectedType.value = type
    selectedEquipmentType.value = type
    showEquipmentModal.value = true
  }

  // 卸下装备
  const unequipItem = slot => {
    const result = playerStore.unequipArtifact(slot)
    if (result) {
      showEquipmentDetailModal.value = false
      message.success('当前装备已卸下')
    } else {
      message.error('卸下装备失败')
    }
  }

  // 装备列表相关
  const showEquipmentModal = ref(false)
  const selectedEquipmentType = ref('')
  const selectedQuality = ref('all')

  // 装备标签页筛选变量
  const equipmentFilterCategory = ref('')
  const equipmentFilterQuality = ref('')

  // 装备列表弹窗标题（含“全部”）
  const equipmentModalTitle = computed(() => {
    if (!selectedEquipmentType.value || selectedEquipmentType.value === 'all') return '全部装备'
    return equipmentTypes[selectedEquipmentType.value] + '列表'
  })
  const currentEquipmentPage = ref(1)
  const equipmentPageSize = ref(8)

  // 装备分类映射
  const equipmentCategoryMap = {
    artifact: ['artifact'],
    armor: ['head', 'body', 'legs', 'feet', 'shoulder', 'hands', 'wrist', 'belt'],
    accessory: ['necklace', 'ring1', 'ring2']
  }

  const getEquipCategoryName = (slot) => {
    if (equipmentCategoryMap.artifact.includes(slot)) return '法宝'
    if (equipmentCategoryMap.armor.includes(slot)) return '防具'
    if (equipmentCategoryMap.accessory.includes(slot)) return '饰品'
    return slot
  }

  // 装备标签页过滤后的完整列表（未分页）
  // 使用 Schwartzian transform：预计算评分后再排序，避免每次比较都调用 calculateEquipmentScore，
  // 将排序时评分计算次数从 O(n log n) 降到 O(n)，对大量装备显著加速。
  const displayEquipmentAll = computed(() => {
    const filtered = playerStore.items.filter(item => {
      if (!isEquipmentItem(item)) return false
      if (equipmentFilterCategory.value) {
        const slots = equipmentCategoryMap[equipmentFilterCategory.value]
        if (slots && !slots.includes(item.slot)) return false
      }
      if (equipmentFilterQuality.value && item.quality !== equipmentFilterQuality.value) return false
      return true
    })
    if (equipmentSortedByScore.value) {
      return filtered
        .map(item => ({ item, score: calculateEquipmentScore(item) }))
        .sort((a, b) => b.score - a.score)
        .map(s => s.item)
    }
    return filtered
  })

  // 装备标签页当前页（与弹窗 equipmentList 共用 currentEquipmentPage，但统一使用 equipmentPageSize）
  const displayEquipmentList = computed(() => {
    const start = (currentEquipmentPage.value - 1) * equipmentPageSize.value
    const end = start + equipmentPageSize.value
    return displayEquipmentAll.value.slice(start, end)
  })

  // 装备品质选项
  const qualityOptions = computed(() => {
    const equipmentsByQuality = {}
    playerStore.items
      .filter(item => isEquipmentItem(item) && (!selectedEquipmentType.value || selectedEquipmentType.value === 'all' || item.slot === selectedEquipmentType.value))
      .forEach(item => {
        equipmentsByQuality[item.quality] = (equipmentsByQuality[item.quality] || 0) + 1
      })
    return [
      { label: '全部品质', value: 'all' },
      { label: '仙品', value: 'mythic', disabled: !equipmentsByQuality['mythic'] },
      { label: '极品', value: 'legendary', disabled: !equipmentsByQuality['legendary'] },
      { label: '上品', value: 'epic', disabled: !equipmentsByQuality['epic'] },
      { label: '中品', value: 'rare', disabled: !equipmentsByQuality['rare'] },
      { label: '下品', value: 'uncommon', disabled: !equipmentsByQuality['uncommon'] },
      { label: '凡品', value: 'common', disabled: !equipmentsByQuality['common'] }
    ]
  })

  // 过滤后的装备列表（弹窗用）
  // 同样使用 Schwartzian transform 优化排序
  const filteredEquipmentList = computed(() => {
    const list = playerStore.items.filter(item => {
      if (!isEquipmentItem(item)) return false
      if (selectedEquipmentType.value && selectedEquipmentType.value !== 'all' && item.slot !== selectedEquipmentType.value) return false
      if (selectedQuality.value !== 'all' && item.quality !== selectedQuality.value) return false
      return true
    })
    if (equipmentSortedByScore.value) {
      return list
        .map(item => ({ item, score: calculateEquipmentScore(item) }))
        .sort((a, b) => b.score - a.score)
        .map(s => s.item)
    }
    return list
  })

  // 当前页显示的装备
  const equipmentList = computed(() => {
    const start = (currentEquipmentPage.value - 1) * equipmentPageSize.value
    const end = start + equipmentPageSize.value
    return filteredEquipmentList.value.slice(start, end)
  })

  // 批量卖出装备（先弹确认，防止误触）
  const batchSellEquipments = async () => {
    const count = filteredEquipmentList.value.length
    if (count === 0) {
      message.warning('当前筛选下没有可出售的装备')
      return
    }
    const qualityText =
      selectedQuality.value === 'all' || !selectedQuality.value
        ? '全部品质'
        : selectedQuality.value
    const typeText = !selectedEquipmentType.value
      ? '全部类别'
      : selectedEquipmentType.value === 'artifact'
        ? '法宝'
        : selectedEquipmentType.value === 'armor'
          ? '防具'
          : selectedEquipmentType.value === 'accessory'
            ? '饰品'
            : selectedEquipmentType.value
    dialog.warning({
      title: '确认一键出售',
      content: `将按当前筛选（品质：${qualityText} / 类别：${typeText}）一次性出售 ${count} 件装备并折算为灵石。此操作不可撤销，确定继续吗？`,
      positiveText: '确认出售',
      negativeText: '取消',
      onPositiveClick: async () => {
        const result = await playerStore.batchSellEquipments(
          selectedQuality.value === 'all' ? null : selectedQuality.value,
          selectedEquipmentType.value
        )
        if (result.success) {
          message.success(result.message)
        } else {
          message.error(result.message || '批量卖出失败')
        }
      }
    })
  }

  // 装备标签页专用：基于当前 Tab 筛选条件（分类+品质）一键出售
  // 修复旧 bug：原实现误用弹窗的 selectedQuality/selectedEquipmentType，导致筛选后仍出售全部
  const batchSellFilteredEquipments = async () => {
    const list = displayEquipmentAll.value
    if (!list || list.length === 0) {
      message.warning('当前筛选下没有可出售的装备')
      return
    }
    const qualityText = equipmentFilterQuality.value || '全部品质'
    const categoryText = !equipmentFilterCategory.value
      ? '全部类别'
      : equipmentFilterCategory.value === 'artifact'
        ? '法宝'
        : equipmentFilterCategory.value === 'armor'
          ? '防具'
          : equipmentFilterCategory.value === 'accessory'
            ? '饰品'
            : equipmentFilterCategory.value
    dialog.warning({
      title: '确认一键出售',
      content: `将按当前筛选（品质：${qualityText} / 类别：${categoryText}）一次性出售 ${list.length} 件装备并折算为灵石。此操作不可撤销，确定继续吗？`,
      positiveText: '确认出售',
      negativeText: '取消',
      onPositiveClick: async () => {
        const ids = list.map(i => i.id).filter(Boolean)
        const result = await playerStore.sellEquipmentsByIds(ids)
        if (result.success) {
          message.success(result.message)
          if (isEquipmentSelectMode.value) exitEquipmentSelectMode()
        } else {
          message.error(result.message || '批量卖出失败')
        }
      }
    })
  }

  // ===== 装备多选卖出模式 =====
  const isEquipmentSelectMode = ref(false)
  const selectedEquipmentIds = ref([])

  const isEquipmentSelected = (id) => selectedEquipmentIds.value.includes(id)
  const toggleEquipmentSelect = (id) => {
    const idx = selectedEquipmentIds.value.indexOf(id)
    if (idx >= 0) {
      selectedEquipmentIds.value.splice(idx, 1)
    } else {
      selectedEquipmentIds.value.push(id)
    }
  }
  // 多选模式下点击卡片切换选中；非多选模式打开详情
  const onEquipmentCardClick = (item) => {
    if (isEquipmentSelectMode.value && item.id) {
      toggleEquipmentSelect(item.id)
    } else {
      showEquipmentDetails(item)
    }
  }
  const isAllEquipmentOnPageSelected = computed(() => {
    const pageItems = displayEquipmentList.value
    if (!pageItems.length) return false
    return pageItems.every(i => i.id && selectedEquipmentIds.value.includes(i.id))
  })
  const toggleSelectAllEquipmentOnPage = () => {
    const pageItems = displayEquipmentList.value
    if (isAllEquipmentOnPageSelected.value) {
      const pageIds = new Set(pageItems.map(i => i.id).filter(Boolean))
      selectedEquipmentIds.value = selectedEquipmentIds.value.filter(id => !pageIds.has(id))
    } else {
      const set = new Set(selectedEquipmentIds.value)
      pageItems.forEach(i => { if (i.id) set.add(i.id) })
      selectedEquipmentIds.value = Array.from(set)
    }
  }
  const enterEquipmentSelectMode = () => {
    isEquipmentSelectMode.value = true
    selectedEquipmentIds.value = []
  }
  const exitEquipmentSelectMode = () => {
    isEquipmentSelectMode.value = false
    selectedEquipmentIds.value = []
  }
  // 多选确认卖出：仅出售选中的装备
  const confirmSellSelectedEquipments = async () => {
    const ids = [...selectedEquipmentIds.value]
    if (ids.length === 0) {
      message.warning('请先勾选要出售的装备')
      return
    }
    dialog.warning({
      title: '确认出售选中装备',
      content: `将出售选中的 ${ids.length} 件装备并折算为灵石。此操作不可撤销，确定继续吗？`,
      positiveText: '确认出售',
      negativeText: '取消',
      onPositiveClick: async () => {
        const result = await playerStore.sellEquipmentsByIds(ids)
        if (result.success) {
          message.success(result.message)
          exitEquipmentSelectMode()
        } else {
          message.error(result.message || '批量卖出失败')
        }
      }
    })
  }

  // 装备按评分排序
  const sortEquipmentByScore = () => {
    equipmentSortedByScore.value = !equipmentSortedByScore.value
    currentEquipmentPage.value = 1
    if (equipmentSortedByScore.value) {
      message.success('装备已按评分从高到低排序')
    } else {
      message.success('装备已恢复默认排序')
    }
  }

  // ===== 工艺面板（M0-B）=====
  const selectedCraftCurrency = ref(null)
  const selectedTargetAffix = ref(null)
  const craftMessage = ref('')
  const craftMessageError = ref(false)
  // 展示全部货币（含 0，便于发现系统），附实时数量
  const craftCurrencyList = computed(() => {
    return Object.values(craftCurrencies).map(c => ({ ...c, count: playerStore.getCraftCurrencyCount(c.id) }))
  })
  const currentCraftCurrency = computed(() => (selectedCraftCurrency.value ? craftCurrencies[selectedCraftCurrency.value] : null))
  const canApplyCraft = computed(() => {
    const c = currentCraftCurrency.value
    if (!c || !selectedEquipment.value) return false
    if (playerStore.getCraftCurrencyCount(c.id) < 1) return false
    if (selectedEquipment.value.corrupted && c.id !== 'blood_sigil') return false
    if (c.needTarget && !selectedTargetAffix.value) return false
    return true
  })
  const selectCraftCurrency = id => {
    selectedCraftCurrency.value = id
    selectedTargetAffix.value = null
    craftMessage.value = ''
  }
  const applyCraft = () => {
    const c = currentCraftCurrency.value
    if (!c || !selectedEquipment.value) return
    const result = playerStore.craftEquipmentWithCurrency(selectedEquipment.value.id, c.id, selectedTargetAffix.value)
    craftMessage.value = result.message || ''
    craftMessageError.value = !result.success
    if (result.success) {
      selectedTargetAffix.value = null
      // 血祭碎裂：装备已消失，关闭详情
      if (result.shattered) showEquipmentDetailModal.value = false
    }
  }

  // ===== 灵纹镶嵌（M1）=====
  const socketingSlot = ref(null)
  // 灵纹选择列表：按种类（id）聚合，同种类只显示一次并附带持有数量
  // 避免持有大量同名灵纹时选择弹窗过长、混乱
  const playerRunes = computed(() => {
    const all = playerStore.runes || []
    const aggMap = {}
    for (const r of all) {
      // 辅助纹（M2-P0）只作用于主角绑定技能，玩家自身装备不可镶嵌
      if (r.kind === 'support') continue
      const rid = r.id || r.name
      if (!aggMap[rid]) {
        aggMap[rid] = { ...r, count: 0, _uids: [] }
      }
      aggMap[rid].count++
      aggMap[rid]._uids.push(r.uid)
    }
    return Object.values(aggMap).filter(r => r.count > 0)
  })
  const runeSynergyList = computed(() => (selectedEquipment.value ? getRuneSynergy(selectedEquipment.value) : []))
  const onRuneSlotClick = idx => {
    const r = selectedEquipment.value?.runes?.[idx]
    if (!r) socketingSlot.value = idx   // 空槽 → 打开灵纹选择
  }
  const unsocketRune = idx => {
    const res = playerStore.unsocketRune(selectedEquipment.value.id, idx)
    if (res.success) message.success(res.message); else message.error(res.message)
  }
  // 镶嵌：传入聚合后的符文对象，从中取一个可用 uid 进行镶嵌
  const doSocketRune = runeAgg => {
    const uid = runeAgg && Array.isArray(runeAgg._uids) && runeAgg._uids[0]
    if (!uid) { message.error('该灵纹已用完'); return }
    const res = playerStore.socketRune(selectedEquipment.value.id, socketingSlot.value, uid)
    if (res.success) { message.success(res.message); socketingSlot.value = null } else message.error(res.message)
  }
  const runeStatDesc = r => `${getStatName(r.stat)} ${r.valueType === 'percent' ? '+' + (r.value * 100).toFixed(1) + '%' : '+' + r.value}`
  const elementName = el => RUNE_ELEMENTS[el]?.name || el
  const synergyDesc = s => `${getStatName(s.stat)} ${s.valueType === 'percent' ? '+' + (s.value * 100).toFixed(0) + '%' : '+' + s.value}`

  // 卖出单件装备
  // 出售当前装备（获得灵石，按评分折价）
  const sellCurrentEquipment = async () => {
    if (!selectedEquipment.value) return
    const result = await playerStore.sellEquipment(selectedEquipment.value)
    showSellDisassemble.value = false
    if (result.success) {
      message.success(result.message)
      showEquipmentDetailModal.value = false
    } else {
      message.error(result.message || '出售失败')
    }
  }

  // 分解当前装备（获得强化石 / 洗练石）
  const disassembleCurrentEquipment = async () => {
    if (!selectedEquipment.value) return
    const result = await playerStore.disassembleEquipment(selectedEquipment.value)
    showSellDisassemble.value = false
    if (result.success) {
      message.success(result.message)
      showEquipmentDetailModal.value = false
    } else {
      message.error(result.message || '分解失败')
    }
  }

  // 显示装备详情
  const showEquipmentDetails = equipment => {
    selectedEquipment.value = equipment
    showEquipmentDetailModal.value = true
  }

  // 装备详情相关
  const showEquipmentDetailModal = ref(false)
  const selectedEquipment = ref(null)

  // 过滤掉值为0/NaN/null的无意义词条，基础属性始终显示
  const filteredEquipmentStats = computed(() => {
    if (!selectedEquipment.value || !selectedEquipment.value.stats) return {}
    const result = {}
    Object.entries(selectedEquipment.value.stats).forEach(([stat, value]) => {
      if (['attack', 'health', 'defense', 'speed'].includes(stat) || (value && value !== 0 && !Number.isNaN(value))) {
        result[stat] = value
      }
    })
    return result
  })
  // 基础属性经强化、词条、打造、灵纹后的最终数值
  const equipmentFinalStats = computed(() => {
    if (!selectedEquipment.value || !selectedEquipment.value.stats) return {}
    const base = { ...selectedEquipment.value.stats }
    const final = { ...base }
    const apply = (stat, value, valueType) => {
      if (final[stat] === undefined) final[stat] = 0
      if (valueType === 'percent') final[stat] = final[stat] * (1 + value)
      else final[stat] = final[stat] + value
    }
    // 词条（含打造后的结果）
    ;(selectedEquipment.value.affixes || []).forEach(a => apply(a.stat, a.value, a.valueType))
    // 灵纹 + 共鸣
    getRuneStats(selectedEquipment.value).forEach(rs => apply(rs.stat, rs.value, rs.valueType))
    return final
  })

  // 出售预览灵石（按评分折价）
  const sellPreview = computed(() => {
    if (!selectedEquipment.value) return 0
    return Math.max(1, Math.round((calculateEquipmentScore(selectedEquipment.value) || 0) * 0.1))
  })

  // 出售 / 分解选择弹窗
  const showSellDisassemble = ref(false)

  // 装备给出战角色弹窗
  const showEquipTargetModal = ref(false)
  const equipTargetMembers = computed(() => {
    return playerStore.getTeamMembersDetail().filter(m => m)
  })
  const equipToMember = (member) => {
    if (!selectedEquipment.value) return
    const slot = selectedEquipment.value.slot || selectedEquipment.value.type
    const result = playerStore.equipCharacterArtifact(member.id, selectedEquipment.value, slot)
    if (result.success) {
      message.success(result.message)
      showEquipTargetModal.value = false
      showEquipmentDetailModal.value = false
    } else {
      message.error(result.message || '装备失败')
    }
  }

  // 强化预览：计算 +1 到 +12 的属性
  const enhancePreview = computed(() => {
    if (!selectedEquipment.value) return []
    const base = selectedEquipment.value
    const previews = []
    for (let lv = 1; lv <= 12; lv++) {
      const multiplier = Math.pow(1.2, lv)
      const stats = {}
      for (const [stat, value] of Object.entries(base.stats || {})) {
        stats[stat] = typeof value === 'number' ? Math.round(value * multiplier * 10) / 10 : value
      }
      previews.push({ level: lv, multiplier, stats, score: Math.round(calculateEquipmentScore({ ...base, enhanceLevel: lv })) })
    }
    return previews
  })

  // 使用装备（兼容 gacha 的 type=槽位 与 挂机生成的 type='equipment'，统一取 slot）
  const equipItem = equipment => {
    const slot = equipment.slot || equipment.type
    const result = playerStore.equipArtifact(equipment, slot)
    if (result.success) {
      message.success(result.message)
      showEquipmentModal.value = false
      showEquipmentDetailModal.value = false
    } else {
      message.error(result.message || '装备失败')
    }
  }

  // 判断某件装备是否已装备
  const isEquipped = equipment => {
    const slot = equipment.slot || equipment.type
    return playerStore.equippedArtifacts[slot]?.id === equipment.id
  }

  // 兼容 qualityInfo 缺失的装备（如挂机生成），回退到 rarityConfig
  const qualityInfoOf = item => {
    if (item && item.qualityInfo && item.qualityInfo.name) return item.qualityInfo
    const cfg = rarityConfig[item?.quality]
    if (cfg) return { name: cfg.name, color: cfg.color }
    return { name: item?.quality || '未知', color: '#999' }
  }

  const getItemColor = (item) => item?.color || item?.qualityInfo?.color || '#DAA520'

  // 将词条压缩为紧凑展示文本
  const formatAffixNames = affixes => {
    if (!affixes || affixes.length === 0) return '无'
    return affixes.map(a => a.name).join('、')
  }

  const getSetInfo = setId => {
    return setBonuses.find(s => s.id === setId)
  }

  const getSetBonuses = setId => {
    const setData = setBonuses.find(s => s.id === setId)
    if (!setData) return []
    const bonuses = []
    if (setData.bonus2) bonuses.push(setData.bonus2)
    if (setData.bonus3) bonuses.push(setData.bonus3)
    if (setData.bonus4) bonuses.push(setData.bonus4)
    if (setData.bonus5) bonuses.push(setData.bonus5)
    return bonuses
  }

  // 计算灵草分组
  const groupedHerbs = computed(() => {
    const groups = {}
    playerStore.herbs.forEach(herb => {
      if (!groups[herb.name]) {
        groups[herb.name] = {
          ...herb,
          count: 1
        }
      } else {
        groups[herb.name].count++
      }
    })
    return Object.values(groups)
  })



  // 使用物品
  const useItem = item => {
    // 灵宠已改由详情弹窗操作，不再从此处出战/召回
  }

  // 装备属性对比计算
  const equipmentComparison = computed(() => {
    if (!selectedEquipment.value) return null
    const slot = selectedEquipment.value.slot || selectedEquipment.value.type
    const currentEquipment = playerStore.equippedArtifacts[slot]
    if (!currentEquipment) return null
    const comparison = {}
    const allStats = new Set([...Object.keys(selectedEquipment.value.stats), ...Object.keys(currentEquipment.stats)])
    allStats.forEach(stat => {
      const selectedValue = selectedEquipment.value.stats[stat] || 0
      const currentValue = currentEquipment.stats[stat] || 0
      const diff = selectedValue - currentValue
      comparison[stat] = {
        current: currentValue,
        selected: selectedValue,
        diff: diff,
        isPositive: diff > 0
      }
    })
    return comparison
  })

  const options = [
    { label: '全部品阶', value: 'all' },
    { label: '神品', value: 'divine' },
    { label: '仙品', value: 'celestial' },
    { label: '玄品', value: 'mystic' },
    { label: '灵品', value: 'spiritual' },
    { label: '凡品', value: 'mortal' }
  ]
</script>

<style scoped>
  .inventory-page {
    padding: 0;
    min-height: 100%;
  }

  .inventory-tabs {
    display: flex;
    flex-direction: column;
  }

  .tab-header {
    display: flex;
    overflow-x: auto;
    border-bottom: 1px solid rgba(139, 69, 19, 0.3);
    margin-bottom: 12px;
    gap: 4px;
  }

  .tab-item {
    padding: 10px 14px;
    white-space: nowrap;
    cursor: pointer;
    color: #C9C4BA;
    border-bottom: 2px solid transparent;
    transition: all 0.2s;
  }

  .tab-item.active {
    color: #DAA520;
    border-bottom-color: #DAA520;
  }

  .tab-content {
    flex: 1;
  }

  .tab-pane {
    animation: fadeIn 0.2s ease;
  }

  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  /* 装备操作栏 */
  .equip-toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }

  .auto-equip-btn {
    padding: 8px 16px !important;
    font-size: 13px !important;
    background: linear-gradient(135deg, rgba(218, 165, 32, 0.7), rgba(255, 215, 0, 0.5)) !important;
    color: #1a1a2e !important;
    border: 1px solid rgba(255, 215, 0, 0.6) !important;
    border-radius: 8px !important;
    cursor: pointer;
    transition: all 0.25s ease;
    font-weight: bold;
    letter-spacing: 0.5px;
  }

  .auto-equip-btn:hover:not(:disabled) {
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.85), rgba(218, 165, 32, 0.7)) !important;
    box-shadow: 0 0 12px rgba(255, 215, 0, 0.4);
    transform: translateY(-1px);
  }

  .auto-equip-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .simple-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }

  .simple-grid.mobile {
    grid-template-columns: 1fr;
  }

  .simple-card {
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(139, 69, 19, 0.25);
    border-radius: 8px;
    padding: 10px;
    cursor: pointer;
    transition: all 0.2s;
    position: relative;
  }

  .simple-card:hover {
    border-color: rgba(218, 165, 32, 0.5);
  }

  /* 已装备灵宠卡片：金色边框高亮，区别于普通灵宠 */
  .simple-card.pet-equipped {
    border-color: rgba(218, 165, 32, 0.65);
    background: linear-gradient(135deg, rgba(218, 165, 32, 0.1), rgba(0, 0, 0, 0.25));
    box-shadow: 0 0 0 1px rgba(218, 165, 32, 0.35), 0 0 10px rgba(218, 165, 32, 0.18);
  }
  /* 已装备角标：卡片右上角金色标签，标注装备归属 */
  .equipped-badge {
    position: absolute;
    top: 6px;
    right: 6px;
    padding: 2px 8px;
    background: linear-gradient(135deg, #daa520, #f0c040);
    color: #1a1a2e;
    font-size: 11px;
    font-weight: bold;
    border-radius: 10px;
    z-index: 3;
    letter-spacing: 0.3px;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
    max-width: 60%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* 装备多选模式：选中态 + checkbox 定位 */
  .simple-card.selected {
    border-color: #DAA520;
    background: rgba(218, 165, 32, 0.12);
    box-shadow: 0 0 0 1px rgba(218, 165, 32, 0.6);
  }
  .simple-card .card-checkbox {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 18px;
    height: 18px;
    cursor: pointer;
    accent-color: #DAA520;
    z-index: 2;
  }

  .simple-card .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    font-weight: bold;
    color: #F5DEB3;
  }

  .card-actions {
    display: flex;
    gap: 4px;
    flex-shrink: 0;
  }

  .simple-card .card-body {
    font-size: 13px;
    color: #F5DEB3;
  }

  .simple-card .card-body p {
    margin: 0 0 6px;
    line-height: 1.4;
  }

  .btn-small {
    padding: 4px 10px;
    border: none;
    border-radius: 4px;
    font-size: 12px;
    cursor: pointer;
    background: rgba(139, 69, 19, 0.4);
    color: #F5DEB3;
    transition: all 0.2s;
  }

  .btn-small:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-small.btn-primary {
    background: rgba(34, 139, 34, 0.6);
    color: #fff;
  }

  .btn-small.btn-danger {
    background: rgba(220, 53, 69, 0.5);
    color: #fff;
  }

  .btn-small.btn-warning {
    background: rgba(218, 165, 32, 0.6);
    color: #0D0D12;
  }

  .btn-small.btn-info {
    background: rgba(30, 144, 255, 0.6);
    color: #fff;
  }

  .simple-tag {
    display: inline-block;
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 11px;
    background: rgba(0, 0, 0, 0.3);
  }

  .simple-tag.success {
    background: rgba(34, 139, 34, 0.3);
    color: #4CAF50;
  }

  .simple-tag.warning {
    background: rgba(218, 165, 32, 0.2);
    color: #DAA520;
  }

  .simple-tag.info {
    background: rgba(30, 144, 255, 0.2);
    color: #1E90FF;
  }

  .tag-group {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
  }

  .empty-state {
    text-align: center;
    padding: 40px 20px;
    color: #C9C4BA;
  }

  .progress-line {
    height: 6px;
    background: rgba(0, 0, 0, 0.4);
    border-radius: 3px;
    overflow: hidden;
    margin: 8px 0 4px;
  }

  .progress-line .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, #8B4513, #DAA520);
    transition: width 0.3s;
  }

  .progress-text {
    font-size: 11px;
    color: #DAA520;
  }

  .pet-actions,
  .modal-toolbar {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }

  .simple-select {
    padding: 6px 10px;
    border-radius: 4px;
    border: 1px solid rgba(139, 69, 19, 0.4);
    background: rgba(0, 0, 0, 0.3);
    color: #F5DEB3;
    font-size: 13px;
  }

  .pagination-info {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
    font-size: 12px;
    color: #C9C4BA;
    flex-wrap: wrap;
  }

  .pet-info {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 6px;
  }

  .pet-card-title {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .pet-thumb {
    width: 22px;
    height: 22px;
    object-fit: cover;
    border-radius: 4px;
    border: 1px solid rgba(218, 165, 32, 0.4);
    cursor: pointer;
    flex-shrink: 0;
    transition: transform 0.15s ease;
  }
  .pet-thumb:hover {
    transform: scale(1.1);
    border-color: rgba(218, 165, 32, 0.8);
  }

  .pet-score {
    color: #DAA520;
    font-weight: bold;
    font-size: 13px;
  }

  /* 弹窗 */
  .simple-modal {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.8);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
    /* 移动端留足安全区 */
    box-sizing: border-box;
  }

  .simple-modal-content {
    background: #1A1A2E;
    border: 1px solid rgba(139, 69, 19, 0.4);
    border-radius: 14px;
    width: 100%;
    max-width: 480px;
    max-height: calc(100vh - 60px);
    overflow-y: auto;
    padding: 18px 20px 24px;
    /* 确保弹窗内容不超出可视区域 */
    -webkit-overflow-scrolling: touch;
    box-shadow: 0 8px 40px rgba(0, 0, 0, 0.5);
  }

  .simple-modal-content.wide {
    max-width: 90vw;
    max-height: calc(100vh - 50px);
  }

  /* 装备详情弹窗：移动端铺满屏幕，桌面端居中缩小 */
  .simple-modal.equipment-detail-modal {
    padding: 0;
    align-items: flex-start;
  }

  .equipment-detail-modal .equipment-detail-content {
    width: 100%;
    max-width: 100%;
    height: calc(100vh - 80px);
    max-height: calc(100vh - 80px);
    border-radius: 0;
    padding: 16px 16px 24px;
  }

  @media (min-width: 769px) {
    .simple-modal.equipment-detail-modal {
      padding: 20px;
      align-items: center;
      justify-content: center;
    }

    .equipment-detail-modal .equipment-detail-content {
      width: 45vw;
      max-width: 480px;
      height: 75vh;
      max-height: 75vh;
      border-radius: 14px;
      padding: 18px 20px 24px;
    }
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 14px;
    padding-bottom: 12px;
    border-bottom: 1px solid rgba(139, 69, 19, 0.3);
  }

  .modal-header h3 {
    margin: 0;
    font-size: 18px;
    color: #F5DEB3;
  }

  /* 关闭按钮增大点击区域 */
  .modal-header .btn-small {
    min-width: 56px;
    min-height: 36px;
    padding: 8px 16px;
    font-size: 14px;
    flex-shrink: 0;
  }

  .modal-body {
    font-size: 13px;
  }

  .detail-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
    color: #F5DEB3;
  }

  .detail-row span:first-child {
    color: #C9C4BA;
  }

  /* 基础属性三列：属性 | 基础 | 最终 */
  .stat-row,
  .stat-header {
    display: grid;
    grid-template-columns: 1fr 90px 90px;
    gap: 8px;
    align-items: center;
  }
  .stat-header {
    font-size: 11px;
    opacity: 0.65;
    padding: 4px 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  }
  .stat-header .stat-name,
  .stat-header .stat-base,
  .stat-header .stat-final {
    color: #C9C4BA;
  }
  .stat-base,
  .stat-final {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .stat-final {
    color: #FFD86B;
    font-weight: 600;
  }

  .modal-actions {
    display: flex;
    gap: 8px;
    margin-top: 16px;
    margin-bottom: 4px;
    flex-wrap: wrap;
  }

  /* 装备详情四宫格（强化 / 洗练 / 装备 / 出售分解） */
  .modal-actions.four-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .modal-actions.four-grid .btn-small {
    width: 100%;
    padding: 10px 0;
    font-size: 14px;
    font-weight: bold;
  }

  /* 工具栏“全部装备”按钮 */
  .all-equip-btn {
    padding: 8px 16px !important;
    font-size: 13px !important;
    background: rgba(139, 69, 19, 0.6) !important;
    color: #F5DEB3 !important;
    border: 1px solid rgba(218, 165, 32, 0.5) !important;
    border-radius: 8px !important;
    cursor: pointer;
    transition: all 0.25s ease;
    font-weight: bold;
    letter-spacing: 0.5px;
  }

  .all-equip-btn:hover {
    background: rgba(139, 69, 19, 0.85) !important;
    box-shadow: 0 0 12px rgba(218, 165, 32, 0.35);
    transform: translateY(-1px);
  }

  /* 列表卡片：装备名、评分、词条 */
  .equip-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 70%;
  }

  /* 强化等级标记（+1 及以上显示，+0 不显示） */
  .eq-enhance {
    display: inline-block;
    margin-left: 4px;
    padding: 0 5px;
    border-radius: 3px;
    font-size: 11px;
    font-weight: 700;
    color: #FFE082;
    background: rgba(255, 160, 0, 0.2);
    border: 1px solid rgba(255, 160, 0, 0.5);
    vertical-align: middle;
  }

  .equip-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 4px;
    flex-wrap: wrap;
  }

  .equip-score-badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 10px;
    font-size: 11px;
    font-weight: bold;
    color: #FFD700;
    background: rgba(255, 215, 0, 0.12);
    border: 1px solid rgba(255, 215, 0, 0.3);
  }

  .equip-affix-preview {
    margin: 0 0 6px;
    font-size: 12px;
    color: #9FD8A0;
    line-height: 1.4;
  }

  /* 列表“装备”按钮 */
  .btn-small.btn-equip {
    background: rgba(34, 139, 34, 0.6);
    color: #fff;
  }

  /* 出售/分解选择弹窗按钮纵向排布 */
  .sell-disassemble-actions {
    flex-direction: column;
  }

  .sell-disassemble-actions .btn-small {
    width: 100%;
    padding: 10px 0;
    font-size: 14px;
  }

  .simple-divider {
    text-align: center;
    margin: 12px 0;
    color: #DAA520;
    font-size: 13px;
    position: relative;
  }

  .simple-divider::before,
  .simple-divider::after {
    content: '';
    position: absolute;
    top: 50%;
    width: 30%;
    height: 1px;
    background: rgba(139, 69, 19, 0.3);
  }

  .simple-divider::before { left: 0; }
  .simple-divider::after { right: 0; }

  .simple-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
    margin-top: 8px;
  }

  .simple-table th,
  .simple-table td {
    padding: 6px;
    border: 1px solid rgba(139, 69, 19, 0.2);
    text-align: center;
  }

  .simple-table th {
    background: rgba(139, 69, 19, 0.2);
    color: #F5DEB3;
  }

  .positive {
    color: #4CAF50;
  }

  .negative {
    color: #DC3545;
  }

  .reforge-compare {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    margin: 12px 0;
  }

  .old-stats,
  .new-stats {
    flex: 1;
    padding: 12px;
    border-radius: 8px;
    background: rgba(0, 0, 0, 0.2);
  }

  .old-stats h4,
  .new-stats h4 {
    margin-top: 0;
    margin-bottom: 8px;
    font-size: 14px;
    color: #F5DEB3;
  }

  .equipment-score {
    font-size: 18px;
    font-weight: bold;
    color: #FFD700;
    text-shadow: 0 0 10px rgba(255, 215, 0, 0.5);
  }

  .set-tag {
    font-weight: bold;
    font-size: 14px;
  }

  .affixes-section {
    margin-top: 8px;
  }

  .affix-row {
    display: flex;
    justify-content: space-between;
    padding: 4px 0;
    font-size: 13px;
    border-bottom: 1px solid rgba(139, 69, 19, 0.2);
  }

  .affix-name {
    font-weight: bold;
  }

  .affix-tier-1 {
    color: #32CD32;
  }

  .affix-tier-2 {
    color: #1E90FF;
  }

  .affix-tier-3 {
    color: #FFD700;
    text-shadow: 0 0 5px rgba(255, 215, 0, 0.5);
  }

  /* ===== 词缀 roll 品质档徽章（T1 极品 → T6 最差）===== */
  .qtier-badge {
    display: inline-block;
    padding: 0 5px;
    margin-right: 6px;
    border-radius: 3px;
    font-size: 11px;
    font-weight: bold;
    line-height: 1.5;
    border: 1px solid currentColor;
    vertical-align: middle;
  }
  .affix-left { display: inline-flex; align-items: center; }
  .qtier-1 { color: #FFD700; text-shadow: 0 0 6px rgba(255, 215, 0, 0.6); background: rgba(255, 215, 0, 0.12); }
  .qtier-2 { color: #FF8C00; background: rgba(255, 140, 0, 0.10); }
  .qtier-3 { color: #1E90FF; background: rgba(30, 144, 255, 0.10); }
  .qtier-4 { color: #32CD32; background: rgba(50, 205, 50, 0.10); }
  .qtier-5 { color: #9E9E9E; background: rgba(158, 158, 158, 0.10); }
  .qtier-6 { color: #6B6B6B; background: rgba(107, 107, 107, 0.10); }
  .qtier-card { margin-left: 6px; margin-right: 0; }

  /* ===== 工艺面板（M0-B）===== */
  .craft-section { margin-top: 8px; }
  .craft-corrupted-hint { font-size: 12px; color: #FF8A8A; margin: 4px 0; }
  .craft-currency-list { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
  .craft-currency-btn {
    padding: 4px 8px; font-size: 12px; border-radius: 4px; cursor: pointer;
    background: rgba(255, 255, 255, 0.06); color: #E8E0D0;
    border: 1px solid rgba(255, 255, 255, 0.15); transition: all 0.15s;
  }
  .craft-currency-btn:hover:not(:disabled) { border-color: #FFD700; }
  .craft-currency-btn.active { background: rgba(255, 215, 0, 0.15); border-color: #FFD700; color: #FFD700; }
  .craft-currency-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .craft-currency-btn .cur-count { font-style: normal; opacity: 0.75; margin-left: 2px; }
  .craft-desc { font-size: 12px; opacity: 0.8; margin: 4px 0; }
  .craft-target-list { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
  .craft-target-affix {
    padding: 3px 8px; font-size: 12px; border-radius: 4px; cursor: pointer;
    background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.15); transition: all 0.15s;
  }
  .craft-target-affix:hover { border-color: #1E90FF; }
  .craft-target-affix.active { background: rgba(30, 144, 255, 0.18); border-color: #1E90FF; color: #7FB8FF; }
  .craft-target-affix.locked { border-color: #FFD700; }
  .craft-apply-btn { margin-top: 6px; }
  .craft-message { font-size: 12px; margin-top: 6px; color: #66BB6A; }
  .craft-message.error { color: #FF8A8A; }
  .craft-hint { font-size: 12px; opacity: 0.6; margin: 4px 0; }

  /* ===== 灵纹槽（M1）===== */
  .rune-section { margin-top: 8px; }
  .rune-slots { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
  .rune-slot {
    position: relative; min-width: 88px; padding: 6px 8px; border-radius: 5px; cursor: pointer;
    background: rgba(255, 255, 255, 0.05); border: 1px dashed rgba(255, 255, 255, 0.2);
    display: flex; flex-direction: column; align-items: center; font-size: 12px; transition: all 0.15s;
  }
  .rune-slot.filled { border-style: solid; }
  .rune-slot:hover { border-color: #FFD700; }
  .rune-name { font-weight: bold; }
  .rune-desc { font-size: 11px; opacity: 0.8; }
  .rune-empty { opacity: 0.5; }
  .rune-remove { position: absolute; top: 2px; right: 5px; font-size: 14px; color: #FF8A8A; cursor: pointer; line-height: 1; }
  .rune-remove:hover { color: #FF4444; }
  .rune-slot.re-fire, .rune-chip.re-fire { border-color: #FF4500; color: #FF7A50; }
  .rune-slot.re-water, .rune-chip.re-water { border-color: #1E90FF; color: #6FB6FF; }
  .rune-slot.re-metal, .rune-chip.re-metal { border-color: #C9C9C9; color: #E0E0E0; }
  .rune-slot.re-wood, .rune-chip.re-wood { border-color: #3CB371; color: #6FD6A0; }
  .rune-slot.re-earth, .rune-chip.re-earth { border-color: #D2691E; color: #E89B5A; }
  .rune-synergy { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0; }
  .synergy-tag { font-size: 11px; padding: 2px 8px; border-radius: 4px; background: rgba(255, 215, 0, 0.12); border: 1px solid #FFD700; color: #FFD700; }
  .rune-picker { margin-top: 6px; }
  .rune-picker-list { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
  .rune-chip {
    padding: 4px 8px; font-size: 12px; border-radius: 4px; cursor: pointer;
    background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.15); transition: all 0.15s;
  }
  .rune-chip:hover { transform: translateY(-1px); }
  .rune-chip em { font-style: normal; opacity: 0.75; margin-left: 4px; font-size: 11px; }
  .rune-chip .rune-count { margin-left: 6px; font-weight: bold; color: #FFD700; font-size: 11px; }
  .rune-chip-disabled { opacity: 0.4; cursor: not-allowed; }
  .rune-chip-disabled:hover { transform: none; }
  .rune-hint { font-size: 12px; opacity: 0.6; margin: 4px 0; }

  .set-bonus-section {
    margin-top: 8px;
  }

  .set-bonus-row {
    padding: 4px 8px;
    background: rgba(139, 69, 19, 0.1);
    border-radius: 4px;
    margin-bottom: 4px;
    font-size: 13px;
    color: #F5DEB3;
  }

  /* 素材多选 */
  .material-toolbar {
    display: flex;
    gap: 8px;
    margin-bottom: 10px;
    align-items: center;
  }

  .material-card.selected {
    border-color: #DAA520;
    background: rgba(218, 165, 32, 0.1);
  }

  .material-checkbox {
    margin-right: 6px;
    cursor: pointer;
  }

  .material-kind {
    display: inline-block;
    margin-top: 4px;
    font-size: 11px;
    color: #C9C4BA;
  }

  .material-virtual-tag {
    display: inline-block;
    margin-left: 4px;
    padding: 0 5px;
    border-radius: 6px;
    font-size: 10px;
    line-height: 15px;
    color: #fff;
    background: #6b7cff;
    vertical-align: middle;
  }

  .material-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    margin-top: 4px;
  }

  .material-price {
    font-size: 11px;
    color: #F5DEB3;
  }

  .material-total {
    margin-left: 6px;
    color: #FFD700;
    font-weight: bold;
  }

  /* 素材卖出弹窗 */
  .material-sell-list {
    max-height: 300px;
    overflow-y: auto;
    margin: 10px 0;
  }

  .material-sell-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 4px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
    gap: 8px;
  }

  .material-sell-count {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .btn-mini {
    padding: 2px 8px;
    border: 1px solid rgba(139, 69, 19, 0.4);
    background: rgba(0, 0, 0, 0.3);
    color: #F5DEB3;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12px;
  }

  .btn-mini:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .count-input {
    width: 50px;
    text-align: center;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(139, 69, 19, 0.3);
    color: #F5DEB3;
    border-radius: 4px;
    padding: 2px 4px;
    font-size: 12px;
  }

  .sell-max-btn {
    font-size: 11px;
    color: #DAA520;
    cursor: pointer;
    padding: 2px 6px;
    border: 1px solid rgba(218, 165, 32, 0.4);
    border-radius: 4px;
  }

  .sell-total {
    margin-top: 12px;
    padding: 10px;
    background: rgba(0, 0, 0, 0.3);
    border-radius: 8px;
    text-align: right;
    font-size: 14px;
  }

  .sell-total strong {
    color: #DAA520;
    font-size: 16px;
  }

  /* 装备分类标签 */
  .equip-category-tag {
    font-size: 11px;
    padding: 1px 6px;
    background: rgba(30, 144, 255, 0.2);
    color: #64B5F6;
    border-radius: 4px;
    margin-left: 6px;
    font-weight: normal;
  }

  /* 强化预览 */
  .enhance-preview-section {
    margin-top: 8px;
  }
  .enhance-preview-grid {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 12px;
    max-height: 200px;
    overflow-y: auto;
  }
  .enhance-preview-header,
  .enhance-preview-row {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 8px;
    padding: 4px 8px;
    text-align: center;
  }
  .enhance-preview-header {
    background: rgba(139, 69, 19, 0.2);
    color: #F5DEB3;
    font-weight: bold;
    position: sticky;
    top: 0;
  }
  .enhance-preview-row:nth-child(even) {
    background: rgba(255, 255, 255, 0.03);
  }

  /* 装备目标选择 */
  .equip-target-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 10px;
  }
  .equip-target-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    background: rgba(0, 0, 0, 0.2);
    border: 1px solid rgba(139, 69, 19, 0.2);
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.2s;
  }
  .equip-target-item:hover {
    background: rgba(218, 165, 32, 0.1);
    border-color: rgba(218, 165, 32, 0.4);
  }
  .target-avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    object-fit: cover;
    border: 2px solid rgba(218, 165, 32, 0.4);
  }
  .target-name {
    font-weight: bold;
    color: #F5DEB3;
    flex: 1;
  }
  .target-level {
    font-size: 12px;
    color: #F5DEB3;
  }

  /* 快速卖出 */
  .quick-sell-count {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 12px 0;
  }

  /* 丹药卡片 */
  .pill-card {
    position: relative;
  }

  .pill-card .card-header {
    align-items: flex-start;
  }

  .pill-grade-tag {
    font-size: 11px;
    padding: 1px 6px;
    background: rgba(0, 0, 0, 0.3);
    border-radius: 4px;
    margin-left: 6px;
    font-weight: normal;
    color: #F5DEB3;
  }

  .pill-count {
    font-size: 13px;
    color: #DAA520;
    font-weight: bold;
    white-space: nowrap;
  }

  .pill-effect {
    color: #9FD8A0;
    margin: 0 0 6px;
  }

  .pill-desc {
    font-size: 12px;
    color: #C9C4BA;
    margin: 0;
  }

  /* 丹药服用弹窗 */
  .pill-effect-value {
    color: #9FD8A0;
    font-weight: bold;
  }

  .team-buff-hint {
    font-size: 12px;
    color: #DAA520;
    margin: 0 0 10px;
    padding: 8px 10px;
    background: rgba(218, 165, 32, 0.1);
    border-radius: 6px;
  }

  /* 日间模式：统一为宗门页式深色卡片 + 亮色字体 */
  html:not(.dark) .inventory-page {
    color: #F5F0E8;
  }
  html:not(.dark) .inventory-page .glass-card {
    background: rgba(45, 44, 42, 0.92);
    border-color: rgba(255, 255, 255, 0.08);
    color: #F5F0E8;
  }
  html:not(.dark) .inventory-page .simple-card {
    background: rgba(60, 59, 57, 0.85);
    border-color: rgba(255, 255, 255, 0.08);
  }
  html:not(.dark) .inventory-page .card-header {
    color: #FFD86B;
  }
  html:not(.dark) .inventory-page .card-body,
  html:not(.dark) .inventory-page .card-body p {
    color: #C9C4BA;
  }
  html:not(.dark) .inventory-page .tab-item {
    color: #C9C4BA;
  }
  html:not(.dark) .inventory-page .tab-item.active {
    color: #FFD86B;
    border-bottom-color: #DAA520;
  }
  html:not(.dark) .inventory-page .simple-modal-content,
  html:not(.dark) .inventory-page .modal-body,
  html:not(.dark) .inventory-page .detail-row,
  html:not(.dark) .inventory-page .affix-row,
  html:not(.dark) .inventory-page .equip-meta {
    color: #C9C4BA;
  }
  html:not(.dark) .inventory-page .equip-name {
    color: #F5F0E8;
  }
  html:not(.dark) .inventory-page .pill-desc,
  html:not(.dark) .inventory-page .material-meta,
  html:not(.dark) .inventory-page .material-price,
  html:not(.dark) .inventory-page .material-total {
    color: #C9C4BA;
  }
  html:not(.dark) .inventory-page .target-name,
  html:not(.dark) .inventory-page .target-level {
    color: #F5F0E8;
  }
  html:not(.dark) .inventory-page .empty-state,
  html:not(.dark) .inventory-page .pagination-info,
  html:not(.dark) .inventory-page .pagination-info span,
  html:not(.dark) .inventory-page .simple-modal-content p,
  html:not(.dark) .inventory-page .modal-body p {
    color: #F5F0E8;
  }

  /* 日间模式补充：强化预览 / 词条效果 / 素材快速卖出 等子面板显式亮色
     根因：.inventory-page 在日间模式下强制深色卡片+亮色字体，但上述子元素
     未在日间覆盖块中声明颜色，部分沿用深色主题下的暗色（如 qtier-5/6 灰阶）
     或继承链在弹窗内断裂，导致在深色卡片上对比度不足、文字看不清。
     此处统一显式提亮，且保持档位色相区分（仅提亮不抹平）。 */
  html:not(.dark) .inventory-page .enhance-preview-header {
    color: #F5DEB3;
  }
  html:not(.dark) .inventory-page .enhance-preview-row {
    color: #E8E0D0;
  }
  html:not(.dark) .inventory-page .equip-affix-preview,
  html:not(.dark) .inventory-page .pill-effect,
  html:not(.dark) .inventory-page .pill-effect-value {
    color: #B6E3B8;
  }
  html:not(.dark) .inventory-page .affix-row,
  html:not(.dark) .inventory-page .affix-name {
    color: #E8E0D0;
  }
  html:not(.dark) .inventory-page .material-sell-row {
    color: #E8E0D0;
    border-bottom-color: rgba(255, 255, 255, 0.12);
  }
  html:not(.dark) .inventory-page .material-sell-count {
    color: #E8E0D0;
  }
  html:not(.dark) .inventory-page .btn-mini {
    color: #F5F0E8;
    border-color: rgba(255, 255, 255, 0.25);
    background: rgba(0, 0, 0, 0.35);
  }
  html:not(.dark) .inventory-page .craft-desc {
    color: #C9C4BA;
  }
  html:not(.dark) .inventory-page .craft-currency-btn {
    color: #E8E0D0;
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(255, 255, 255, 0.18);
  }
  /* 低对比度档位标签提亮：深色卡片上可读且保持色相区分 */
  html:not(.dark) .inventory-page .qtier-5 { color: #C9C9C9; }
  html:not(.dark) .inventory-page .qtier-6 { color: #B6AFA4; }
  html:not(.dark) .inventory-page .affix-tier-1 { color: #5BE05B; }
  html:not(.dark) .inventory-page .affix-tier-2 { color: #5AB0FF; }
  html:not(.dark) .inventory-page .affix-tier-3 { color: #FFE066; }
  html:not(.dark) .inventory-page .stat-header .stat-name,
  html:not(.dark) .inventory-page .stat-header .stat-base,
  html:not(.dark) .inventory-page .stat-header .stat-final {
    color: #C9C4BA;
  }
  html:not(.dark) .inventory-page .stat-final {
    color: #FFE066;
  }
</style>
