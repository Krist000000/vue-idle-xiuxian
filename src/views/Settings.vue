<template>
  <div class="settings-page fade-in-up">
    <!-- 基础设置 -->
    <div class="main-card glass-card">
      <div class="card-header">
        <div class="header-icon">
          <SettingOutlined />
        </div>
        <div class="header-info">
          <h2 class="card-title gold-gradient-text">游戏设置</h2>
          <p class="card-subtitle">版本 {{ version }}</p>
        </div>
      </div>
      <div class="card-body">
        <!-- 修改洞天字号 -->
        <div class="setting-row">
          <label class="setting-label">修改洞天字号</label>
          <div class="setting-input-group">
            <input
              v-model="newName"
              class="setting-input"
              placeholder="输入新的洞天字号"
              :maxlength="maxLength"
            />
            <button class="btn btn-primary" :disabled="!newName.trim()" @click="handleChangeName">
              确认修改
            </button>
          </div>
          <p class="setting-hint">
            首次免费，之后每次消耗 {{ nameChangeCost }} 灵石
          </p>
        </div>

        <!-- 主题切换 -->
        <div class="setting-row">
          <label class="setting-label">界面主题</label>
          <div class="setting-input-group">
            <button
              class="btn"
              :class="!playerStore.isDarkMode ? 'btn-success' : 'btn-outline'"
              @click="toggleTheme(false)"
            >
              日间模式
            </button>
            <button
              class="btn"
              :class="playerStore.isDarkMode ? 'btn-success' : 'btn-outline'"
              @click="toggleTheme(true)"
            >
              夜间模式
            </button>
          </div>
        </div>

        <!-- 全屏切换 -->
        <div class="setting-row">
          <label class="setting-label">显示模式</label>
          <div class="setting-input-group">
            <button class="btn btn-primary" @click="toggleFullscreen">
              {{ isFullscreen ? '退出全屏' : '进入全屏' }}
            </button>
          </div>
        </div>

        <!-- 立绘动态效果 -->
        <div class="setting-row">
          <label class="setting-label">立绘动态效果</label>
          <div class="setting-input-group">
            <button
              class="btn"
              :class="playerStore.dynamicPortrait ? 'btn-success' : 'btn-outline'"
              @click="toggleDynamicPortrait"
            >
              {{ playerStore.dynamicPortrait ? '已开启' : '已关闭（静态待机）' }}
            </button>
          </div>
          <p class="setting-hint">
            中、高特效下，五位主角的元婴外观在宗门立绘和演武场中会动态待机。已配置视频的旧立绘仍可点击播放。
          </p>
        </div>

        <!-- 移动端下拉刷新锁定 -->
        <div class="setting-row">
          <label class="setting-label">移动端下拉刷新</label>
          <div class="setting-input-group">
            <button
              class="btn"
              :class="playerStore.disablePullToRefresh ? 'btn-success' : 'btn-outline'"
              @click="togglePullToRefresh"
            >
              {{ playerStore.disablePullToRefresh ? '已锁定（推荐，避免误触刷新丢存档）' : '已开启（恢复浏览器原生下拉刷新）' }}
            </button>
          </div>
          <p class="setting-hint">
            移动端浏览器在页面顶部下拉会触发整页刷新，可能造成未保存进度丢失。默认锁定可避免误触；如需使用浏览器原生下拉刷新可关闭此项。
          </p>
        </div>

        <!-- 击杀BOSS立绘突入动画 -->
        <div class="setting-row">
          <label class="setting-label">击杀BOSS动画</label>
          <div class="setting-input-group">
            <button
              class="btn"
              :class="playerStore.bossKillAnimation ? 'btn-success' : 'btn-outline'"
              @click="toggleBossKillAnimation"
            >
              {{ playerStore.bossKillAnimation ? '已开启（击杀BOSS时立绘突入演出）' : '已关闭' }}
            </button>
          </div>
          <p class="setting-hint">
            击杀BOSS时，最后一击者的立绘从左下突入、中心旋转、右上消失，纯CSS动画对挂机性能无负担。
          </p>
          <p class="setting-hint">
            立绘选择：在「人物」页点击任意角色立绘打开欣赏弹窗，切换到喜欢的皮肤后点「设为击杀动画立绘」即可固定使用该立绘；不设置则默认跟随斩杀者（最后一击者）。
          </p>
        </div>

        <!-- 特效档位：极致/高/中/低四档，控制战斗与仪表盘的动画强度 -->
        <div class="setting-row">
          <label class="setting-label">特效档位</label>
          <div class="setting-input-group fx-quality-group">
            <button
              class="btn"
              :class="playerStore.fxQuality === 'ultra' ? 'btn-success' : 'btn-outline'"
              @click="setFxQuality('ultra')"
            >极致（全开）</button>
            <button
              class="btn"
              :class="playerStore.fxQuality === 'high' ? 'btn-success' : 'btn-outline'"
              @click="setFxQuality('high')"
            >高（全特效）</button>
            <button
              class="btn"
              :class="playerStore.fxQuality === 'medium' ? 'btn-success' : 'btn-outline'"
              @click="setFxQuality('medium')"
            >中（平衡）</button>
            <button
              class="btn"
              :class="playerStore.fxQuality === 'low' ? 'btn-success' : 'btn-outline'"
              @click="setFxQuality('low')"
            >低（省电）</button>
          </div>
          <p class="setting-hint">
            挂机时大量 CSS 动画持续运行会触发 GPU 合成，是移动端卡顿/发热的主因。极致档在高档基础上追加体积光、灵阵动画、慢镜头特写与全屏光效，仅建议桌面端手动开启；高档开启全部粒子与光晕特效；中档降频状态脉冲并保留装饰粒子；低档关闭所有装饰性动画，仅保留状态边框与数值飘字，最大程度省电降温。移动端默认中档，桌面默认高档。
          </p>
        </div>

        <!-- 危险操作 -->
        <div class="setting-row">
          <label class="setting-label">其他操作</label>
          <div class="setting-input-group">
            <button class="btn btn-info" @click="handleExportSave">导出存档</button>
            <label class="btn btn-outline">
              导入存档
              <input
                type="file"
                accept=".json"
                style="display: none"
                @change="handleImportSave"
              />
            </label>
          </div>
        </div>

        <!-- 说明 -->
        <div class="tips-box">
          <InfoCircleOutlined />
          <span>本游戏为开源项目，如果您在任何地方通过付费方式购买了本游戏，请及时退款并投诉举报。</span>
        </div>
      </div>
    </div>

    <!-- 独立存档管理 -->
    <div class="main-card glass-card">
      <div class="card-header">
        <div class="header-icon">
          <SaveOutlined />
        </div>
        <div class="header-info">
          <h2 class="card-title gold-gradient-text">存档管理</h2>
          <p class="card-subtitle">独立存档槽位，可保存多个游戏进度</p>
        </div>
      </div>
      <div class="card-body">
        <div class="slots-list">
          <div
            v-for="slot in saveSlots"
            :key="slot.slot"
            class="slot-card"
            :class="{ empty: !slot.name }"
          >
            <div class="slot-info">
              <div class="slot-number">槽位 {{ slot.slot }}</div>
              <template v-if="slot.name">
                <div class="slot-name">{{ slot.name }}</div>
                <div class="slot-detail">
                  <span v-if="slot.teamPower">战力 {{ formatPower(slot.teamPower) }}</span>
                  <span v-if="slot.saveTime" class="slot-time">
                    {{ formatTime(slot.saveTime) }}
                  </span>
                </div>
              </template>
              <template v-else>
                <div class="slot-name empty-text">空槽位</div>
                <div class="slot-detail">点击"保存"创建存档</div>
              </template>
            </div>
            <div class="slot-actions">
              <button class="btn btn-small btn-primary" @click="handleSaveToSlot(slot.slot)">
                保存
              </button>
              <button
                v-if="slot.name"
                class="btn btn-small btn-success"
                @click="handleLoadFromSlot(slot.slot)"
              >
                读取
              </button>
              <button
                v-if="slot.name"
                class="btn btn-small btn-danger"
                @click="handleDeleteSlot(slot.slot)"
              >
                删除
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 账号 / 云存档 / 礼包 -->
    <div class="main-card glass-card">
      <div class="card-header">
        <div class="header-icon">
          <UserOutlined />
        </div>
        <div class="header-info">
          <h2 class="card-title gold-gradient-text">{{ isPlaytest ? '本地存档' : '账号与云存档' }}</h2>
          <p class="card-subtitle">{{ isPlaytest ? '跨设备续玩请在「其他操作」中导出和导入存档' : '登录后存档自动云同步，支持多端续玩' }}</p>
        </div>
      </div>
      <div class="card-body">
        <!-- 未登录：登录 / 注册 -->
        <template v-if="!isPlaytest && !auth.isLoggedIn">
          <div class="setting-row">
            <label class="setting-label">账号（用户ID）</label>
            <input
              v-model="loginForm.username"
              class="setting-input"
              placeholder="输入账号"
              maxlength="20"
            />
          </div>
          <div class="setting-row">
            <label class="setting-label">密码</label>
            <input
              v-model="loginForm.password"
              type="password"
              class="setting-input"
              placeholder="输入密码"
              maxlength="40"
              @keyup.enter="loginMode === 'login' ? handleLogin() : handleRegister()"
            />
          </div>
          <div class="setting-input-group">
            <button
              class="btn btn-primary"
              :disabled="authBusy || !loginForm.username || !loginForm.password"
              @click="handleLogin"
            >
              登录
            </button>
            <button
              class="btn btn-outline"
              :disabled="authBusy || !loginForm.username || !loginForm.password"
              @click="handleRegister"
            >
              注册新账号
            </button>
          </div>
          <p class="setting-hint">
            登录仅用于云端存档备份与跨设备续玩；密码为明文存储，请勿使用重要密码。
          </p>
        </template>

        <!-- 已登录：信息 + 操作 -->
        <template v-else-if="!isPlaytest">
          <div class="setting-row">
            <label class="setting-label">当前账号</label>
            <div class="setting-input-group">
              <span class="account-name">{{ auth.user?.username }}</span>
              <button class="btn btn-danger" @click="handleLogout">退出登录</button>
            </div>
          </div>
          <div class="setting-row">
            <label class="setting-label">云存档操作</label>
            <div class="setting-input-group">
              <button class="btn btn-success" :disabled="authBusy" @click="handleUploadToCloud">
                上传到云端
              </button>
              <button class="btn btn-primary" :disabled="authBusy" @click="handleDownloadFromCloud">
                从云端下载
              </button>
              <span class="sync-status">{{ playerStore.cloudSyncStatus || '已开启自动云同步' }}</span>
            </div>
          </div>

          <!-- 礼包收件箱 -->
          <div class="setting-row">
            <label class="setting-label">
              我的礼包
              <span v-if="playerStore.gifts.length" class="badge">{{ playerStore.gifts.length }}</span>
            </label>
            <div v-if="playerStore.gifts.length" class="gift-list">
              <div v-for="g in playerStore.gifts" :key="g.id" class="gift-item">
                <div class="gift-info">
                  <div class="gift-msg">{{ g.message || 'GM 赠送的礼包' }}</div>
                  <div class="gift-items">{{ formatGift(g.items_json) }}</div>
                </div>
                <button class="btn btn-small btn-primary" @click="handleClaim(g.id)">领取</button>
              </div>
            </div>
            <p v-else class="setting-hint">暂无礼包，GM 发放的奖励会显示在这里。</p>
          </div>
        </template>

        <!-- 本地备份（无需登录，存于本机） -->
        <div class="setting-row">
          <label class="setting-label">本地备份</label>
          <div class="setting-input-group">
            <button class="btn btn-info" @click="createBackup">创建本地备份</button>
          </div>
          <div v-if="localBackups.length" class="backup-list">
            <div v-for="b in localBackups" :key="b.key" class="backup-item">
              <div class="backup-info">
                <span class="backup-name">{{ b.name }}</span>
                <span class="backup-time">战力 {{ formatPower(b.teamPower) }} · {{ formatTime(b.time) }}</span>
              </div>
              <div class="backup-actions">
                <button class="btn btn-small btn-success" @click="restoreBackup(b)">恢复</button>
                <button class="btn btn-small btn-danger" @click="deleteBackup(b)">删除</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 分支③：云端 / 本地存档冲突对比弹窗 -->
    <div v-if="playerStore.cloudConflicts.length" class="modal-overlay">
      <div class="modal-content conflict-modal glass-card">
        <div class="modal-header">
          <h3>存档冲突</h3>
        </div>
        <div class="modal-body conflict-body">
          <p class="conflict-tip">检测到本地与云端都有存档，请为以下槽位选择保留哪一份：</p>
          <div v-for="c in playerStore.cloudConflicts" :key="c.slot" class="conflict-row">
            <div class="conflict-slot">槽位 {{ c.slot === 0 ? '当前档' : c.slot }}</div>
            <div class="conflict-compare">
              <div class="conflict-card">
                <div class="conflict-side">本地存档</div>
                <div class="conflict-name">{{ c.local.name }}</div>
                <div class="conflict-detail" v-if="c.local.teamPower">战力 {{ formatPower(c.local.teamPower) }}</div>
                <div class="conflict-time">{{ c.localTime ? formatTime(c.localTime) : '未知时间' }}</div>
                <button class="btn btn-small btn-success" @click="resolveConflict(c.slot, false)">用本地</button>
              </div>
              <div class="conflict-card">
                <div class="conflict-side">云端存档</div>
                <div class="conflict-name">{{ c.cloud.name }}</div>
                <div class="conflict-detail" v-if="c.cloud.teamPower">战力 {{ formatPower(c.cloud.teamPower) }}</div>
                <div class="conflict-time">{{ c.cloudTime ? formatTime(c.cloudTime) : '未知时间' }}</div>
                <button class="btn btn-small btn-primary" @click="resolveConflict(c.slot, true)">用云端</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 资源管理：一键下载/清理本地资源 -->
    <div class="main-card glass-card">
      <div class="card-header">
        <div class="header-icon">
          <CloudDownloadOutlined />
        </div>
        <div class="header-info">
          <h2 class="card-title gold-gradient-text">资源管理</h2>
          <p class="card-subtitle">下载游戏素材到本地，加速加载</p>
        </div>
      </div>
      <div class="card-body">
        <!-- 当前缓存状态 -->
        <div class="setting-row">
          <label class="setting-label">本地缓存</label>
          <div class="setting-input-group asset-stats">
            <span class="asset-stat-pill">
              {{ cachedFileCount }} 个文件
            </span>
            <span class="asset-stat-pill">
              {{ cachedMB }} MB
            </span>
            <button class="btn btn-small btn-info" :disabled="isDownloading || isCleaning" @click="refreshCacheStats">
              刷新
            </button>
          </div>
          <p class="setting-hint">
            已缓存的人物头像、怪物立绘、背景图、JS/CSS 等资源会自动从本地读取，无需反复下载。
          </p>
        </div>

        <!-- 一键下载 -->
        <div class="setting-row">
          <label class="setting-label">一键下载</label>
          <div class="setting-input-group">
            <button
              class="btn btn-primary"
              :disabled="isDownloading || isCleaning"
              @click="handleDownloadAll"
            >
              {{ isDownloading ? '下载中…' : (cachedFileCount > 0 ? '更新本地资源' : '下载游戏资源到本地') }}
            </button>
            <button
              v-if="isDownloading"
              class="btn btn-outline"
              @click="() => {}"
              disabled
            >
              {{ progress }}%
            </button>
          </div>
          <p class="setting-hint">
            首次约下载 {{ estimatedTotalMB || '~31' }} MB 资源，下载完成后除手动清理外永久生效，二次访问秒开。
          </p>
        </div>

        <!-- 下载进度面板 -->
        <div v-if="isDownloading || lastDownloadResult" class="download-progress-panel">
          <div class="progress-bar-wrap">
            <div class="progress-bar" :style="{ width: progress + '%' }"></div>
          </div>
          <div class="progress-stats">
            <span>{{ doneCount }} / {{ totalCount }} 文件</span>
            <span>已下载 {{ downloadedMB }} MB</span>
            <span v-if="isDownloading">速度 {{ speedKBps }} KB/s</span>
            <span v-if="isDownloading && etaSec > 0">剩余 ~{{ etaSec }}s</span>
          </div>
          <div v-if="currentFile" class="progress-current-file" :title="currentFile">
            正在下载：{{ currentFile }}
          </div>
          <div v-if="lastDownloadResult && !isDownloading" class="progress-result">
            <template v-if="lastDownloadResult.success">
              <span v-if="lastDownloadResult.upToDate">✓ 本地资源已是最新，无需更新（已缓存 {{ lastDownloadResult.skipped }} 个文件）</span>
              <template v-else>
                ✓ 下载完成：共 {{ lastDownloadResult.total }} 个，
                跳过 {{ lastDownloadResult.skipped }} 个已缓存，
                <span v-if="lastDownloadResult.failed > 0" class="warn-text">失败 {{ lastDownloadResult.failed }} 个</span>
                <span v-else>全部成功</span>，
                用时 {{ lastDownloadResult.elapsedSec }}s
              </template>
            </template>
            <template v-else>
              ✗ 下载失败：{{ lastDownloadResult.error }}
            </template>
          </div>
        </div>

        <!-- 一键清理 -->
        <div class="setting-row">
          <label class="setting-label">清理本地资源</label>
          <div class="setting-input-group">
            <button
              class="btn btn-danger"
              :disabled="isDownloading || isCleaning || cachedFileCount === 0"
              @click="handleClearAssets"
            >
              {{ isCleaning ? '清理中…' : '一键清理本地资源' }}
            </button>
          </div>
          <p class="setting-hint warn-text">
            仅清理本游戏缓存的素材文件（人物立绘/怪物立绘/背景图/图标/立绘清单），
            保留 JS/CSS 代码文件，不会触及你的浏览器数据、系统文件或存档。
            清理后下次访问需重新下载素材，但代码仍从本地读取。
          </p>
        </div>

        <div v-if="assetErrorMessage" class="setting-row">
          <p class="setting-hint warn-text">⚠ {{ assetErrorMessage }}</p>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup>
  import { usePlayerStore } from '../stores/player'
  import { useAuthStore } from '../stores/auth'
  import { GameDB } from '../stores/db'
  import { decryptData } from '../plugins/crypto'
  import { ref, onMounted, computed, onUnmounted } from 'vue'
  import { useDialog, useMessage } from 'naive-ui'
  import { saveAs } from 'file-saver'
  import {
    SettingOutlined,
    SaveOutlined,
    InfoCircleOutlined,
    GithubOutlined,
    UserOutlined,
    CloudDownloadOutlined
  } from '@ant-design/icons-vue'
  import { GAME_VERSION, GAME_VERSION_NAME, GAME_VERSION_DATE } from '../plugins/version'
  import { isPlaytest } from '../stores/auth'
  import {
    useAssetManager,
    downloadAllAssets,
    clearAllAssets,
    refreshCacheStats,
    estimateTotalSize
  } from '../composables/useAssetManager'

  // 资源管理状态
  const {
    isDownloading,
    isCleaning,
    totalCount,
    doneCount,
    downloadedBytes,
    currentFile,
    speed,
    progress,
    downloadedMB,
    speedKBps,
    cachedMB,
    estimatedTotalMB,
    cachedFileCount,
    cachedBytes,
    etaSec,
    lastDownloadResult,
    errorMessage: assetErrorMessage
  } = useAssetManager()

  // 处理一键下载
  async function handleDownloadAll() {
    try {
      const result = await downloadAllAssets()
      if (result?.success) {
        if (result.upToDate) {
          // 预检查通过：本地资源已是最新，无需重复下载
          message.info('本地资源已是最新，无需更新')
        } else if (result.failed > 0) {
          message.warning(`下载完成，但 ${result.failed} 个资源失败（可能网络中断），可重试更新`)
        } else {
          message.success(`下载完成！共 ${result.total} 个资源已缓存到本地`)
        }
      }
    } catch (e) {
      message.error('下载失败：' + (e.message || e))
    }
  }

  // 处理一键清理
  function handleClearAssets() {
    dialog.warning({
      title: '清理本地素材',
      content: '将删除已缓存的人物头像、怪物立绘、背景图、立绘清单等素材文件，保留 JS/CSS 代码文件。下次访问素材需重新下载。存档和游戏进度不受影响。确认继续？',
      positiveText: '确认清理',
      negativeText: '取消',
      onPositiveClick: async () => {
        try {
          const result = await clearAllAssets()
          message.success(`已清理 ${result.deletedFiles} 个素材文件（JS/CSS 代码已保留）`)
        } catch (e) {
          message.error('清理失败：' + (e.message || e))
        }
      }
    })
  }

  const clickCount = ref(0)
  const newName = ref('')
  const message = useMessage()
  const maxLength = 6
  const playerStore = usePlayerStore()
  const dialog = useDialog()
  const version = `${GAME_VERSION} · ${GAME_VERSION_NAME}（${GAME_VERSION_DATE}）`
  const qq = ref(false)
  const isFullscreen = ref(false)

  const handleFullscreenChange = () => {
    isFullscreen.value = !!document.fullscreenElement
  }

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {
        message.error('全屏功能不支持或被浏览器阻止')
      })
    } else {
      document.exitFullscreen().catch(() => {
        message.error('退出全屏失败')
      })
    }
  }

  // 存档槽位数据
  const saveSlots = ref([])

  const nameChangeCost = computed(() => {
    return playerStore.nameChangeCount === 0 ? 0 : Math.pow(2, playerStore.nameChangeCount) * 100
  })

  // 加载存档槽位列表
  const loadSaveSlots = async () => {
    try {
      saveSlots.value = await playerStore.getSaveSlots()
    } catch (error) {
      console.error('加载存档槽位失败:', error)
    }
  }

  // 保存到槽位
  const handleSaveToSlot = (slot) => {
    dialog.warning({
      title: '保存存档',
      content: `确定要将当前进度保存到槽位 ${slot} 吗？${saveSlots.value[slot - 1]?.name ? '该槽位已有存档，将被覆盖！' : ''}`,
      positiveText: '确定保存',
      negativeText: '取消',
      onPositiveClick: async () => {
        try {
          await playerStore.saveToSlot(slot)
          message.success(`已保存到槽位 ${slot}`)
          await loadSaveSlots()
        } catch (error) {
          message.error('保存失败：' + error.message)
        }
      }
    })
  }

  // 从槽位加载
  const handleLoadFromSlot = (slot) => {
    dialog.warning({
      title: '读取存档',
      content: `确定要读取槽位 ${slot} 的存档吗？当前未保存的进度将丢失！`,
      positiveText: '确定读取',
      negativeText: '取消',
      onPositiveClick: async () => {
        try {
          await playerStore.loadFromSlot(slot)
          message.success(`已读取槽位 ${slot} 的存档`)
          await loadSaveSlots()
        } catch (error) {
          message.error('读取失败：' + error.message)
        }
      }
    })
  }

  // 删除槽位
  const handleDeleteSlot = (slot) => {
    dialog.warning({
      title: '删除存档',
      content: `确定要删除槽位 ${slot} 的存档吗？此操作不可恢复！`,
      positiveText: '确定删除',
      negativeText: '取消',
      onPositiveClick: async () => {
        try {
          await playerStore.deleteSlot(slot)
          message.success(`已删除槽位 ${slot}`)
          await loadSaveSlots()
        } catch (error) {
          message.error('删除失败：' + error.message)
        }
      }
    })
  }

  // 格式化时间
  const formatTime = (timestamp) => {
    if (!timestamp) return ''
    const d = new Date(timestamp)
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const hour = String(d.getHours()).padStart(2, '0')
    const minute = String(d.getMinutes()).padStart(2, '0')
    return `${month}/${day} ${hour}:${minute}`
  }

  // 队伍总战力格式化：<1万 显示原值；1万~1亿 显示「X.X万」；≥1亿 显示「X.X亿」
  const formatPower = (power) => {
    if (!power || power <= 0) return '0'
    if (power < 10000) return String(power)
    if (power < 100000000) return (power / 10000).toFixed(1).replace(/\.0$/, '') + '万'
    return (power / 100000000).toFixed(2).replace(/\.?0+$/, '') + '亿'
  }

  // 导出存档
  const handleExportSave = async () => {
    try {
      const saveData = await playerStore.exportData()
      if (!saveData) {
        message.error('没有可导出的存档数据！')
        return
      }
      saveAs(
        new Blob([saveData], { type: 'application/json;charset=utf-8' }),
        `凡人修仙${version}版本存档数据-${new Date().toISOString().slice(0, 10)}-${Date.now()}.json`
      )
      message.success('存档导出成功！')
    } catch (error) {
      message.error('导出失败：' + error.message)
    }
  }

  // 导入存档
  const handleImportSave = (event) => {
    const file = event.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async (e) => {
      try {
        const encryptedData = e.target.result
        await playerStore.importData(encryptedData)
        message.success('存档导入成功！')
      } catch (error) {
        message.error('导入失败：' + error.message)
      }
    }
    reader.readAsText(file)
    // 清空 input 的值，允许重复导入同一文件
    event.target.value = ''
  }

  // 转世重修确认
  const handleReincarnation = () => {
    clickCount.value++
    if (!isPlaytest && clickCount.value >= 10) {
      dialog.warning({
        title: '提示',
        content: 'GM模式已开启！',
        positiveText: '确定',
        negativeText: '取消',
        onPositiveClick: () => {
          playerStore.isGMMode = true
          playerStore.saveData()
        }
      })
      return
    }
    dialog.warning({
      title: '转世重修确认',
      content: '确定要转世重修吗？这将清空所有数据重新开始！',
      positiveText: '确定',
      negativeText: '取消',
      onPositiveClick: () => {
        dialog.warning({
          title: '最终确认',
          content: '这是最后的确认，转世后将无法恢复！确定继续吗？',
          positiveText: '确定转世',
          negativeText: '再想想',
          onPositiveClick: async () => {
            await playerStore.clearData()
            location.href = location.origin
          }
        })
      }
    })
  }

  // 修改洞天字号
  const handleChangeName = () => {
    if (!newName.value.trim()) {
      message.warning('洞天字号不能为空！')
      return
    }
    if (newName.value.trim().length > maxLength) {
      message.warning(`洞天字号长度不能超过${maxLength}个字符！`)
      return
    }
    const cost = playerStore.nameChangeCount === 0 ? 0 : Math.pow(2, playerStore.nameChangeCount) * 100
    if (playerStore.nameChangeCount > 0) {
      if (playerStore.spiritStones < cost) {
        message.error(`灵石不足！修改洞天字号需要${cost}颗灵石`)
        return
      }
      playerStore.spiritStones -= cost
    }
    playerStore.name = newName.value.trim()
    playerStore.nameChangeCount++
    playerStore.saveData()
    message.success(
      playerStore.nameChangeCount === 1 ? '洞天字号修改成功！首次修改免费' : `洞天字号修改成功！消耗${cost}颗灵石`
    )
    newName.value = ''
  }

  // 主题切换
  const toggleTheme = (dark) => {
    playerStore.isDarkMode = dark
    playerStore.updateHtmlDarkMode(dark)
    localStorage.setItem('darkMode', dark)
    playerStore.saveData()
  }

  // 立绘动态效果开关
  const toggleDynamicPortrait = () => {
    playerStore.dynamicPortrait = !playerStore.dynamicPortrait
    localStorage.setItem('dynamicPortrait', playerStore.dynamicPortrait)
    playerStore.saveData()
  }

  const togglePullToRefresh = () => {
    playerStore.disablePullToRefresh = !playerStore.disablePullToRefresh
    localStorage.setItem('disablePullToRefresh', playerStore.disablePullToRefresh)
    playerStore.updateHtmlPullToRefresh(playerStore.disablePullToRefresh)
    playerStore.saveData()
  }

  // 击杀BOSS动画开关
  const toggleBossKillAnimation = () => {
    playerStore.bossKillAnimation = !playerStore.bossKillAnimation
    localStorage.setItem('bossKillAnimation', playerStore.bossKillAnimation)
    playerStore.saveData()
  }

  // 特效档位切换：ultra(极致)/high(全特效)/medium(降频平衡)/low(关闭装饰动画)
  const setFxQuality = (quality) => {
    playerStore.fxQuality = quality
    localStorage.setItem('fxQuality', quality)
    playerStore.updateHtmlFxQuality(quality)
    playerStore.saveData()
  }

  // ===== 账号 / 云存档 / 礼包 / 本地备份 =====
  const auth = useAuthStore()
  const loginForm = ref({ username: '', password: '' })
  const loginMode = ref('login')
  const authBusy = ref(false)

  const handleLogin = async () => {
    authBusy.value = true
    try {
      const data = await auth.login(loginForm.value.username.trim(), loginForm.value.password)
      message.success(`欢迎回来，${data.user.username}`)
      loginForm.value.password = ''
      // 登录后默认拉取最新云存档（分支③弹窗对比，由用户抉择）
      const res = await playerStore.migrate({ interactive: true })
      if (!res.conflicts.length) message.success('已与云端存档同步')
      await loadGifts()
    } catch (e) {
      message.error(e.message || '登录失败')
    } finally {
      authBusy.value = false
    }
  }
  const handleRegister = async () => {
    authBusy.value = true
    try {
      const data = await auth.register(loginForm.value.username.trim(), loginForm.value.password)
      message.success(`注册成功，已登录 ${data.user.username}`)
      loginForm.value.password = ''
      await loadGifts()
    } catch (e) {
      message.error(e.message || '注册失败')
    } finally {
      authBusy.value = false
    }
  }
  const handleLogout = () => {
    auth.logout()
    playerStore.gifts = []
    message.success('已退出登录（本地存档保留）')
  }
  const handleUploadToCloud = async () => {
    dialog.warning({
      title: '上传到云端',
      content: '确定将当前存档上传到云端？云端已有存档将被覆盖！',
      positiveText: '确定上传',
      negativeText: '取消',
      onPositiveClick: async () => {
        authBusy.value = true
        try {
          await playerStore.syncToCloud()
          // syncToCloud 失败时会 throw 带原因的 Error，此处只有真正成功才显示成功
          message.success('已上传到云端')
        } catch (e) {
          // 显示真实失败原因（鉴权过期/体积超限/网络超时/服务端错误等）
          message.error('上传失败：' + (e.message || e))
        } finally {
          authBusy.value = false
        }
      }
    })
  }
  const handleDownloadFromCloud = async () => {
    dialog.warning({
      title: '从云端下载',
      content: '确定从云端下载存档覆盖本地？本地未保存的进度将丢失！',
      positiveText: '确定下载',
      negativeText: '取消',
      onPositiveClick: async () => {
        authBusy.value = true
        try {
          await playerStore.pullFromCloud()
          message.success('已从云端下载')
        } catch (e) {
          message.error(e.message || '下载失败：拉取云端存档失败')
        } finally {
          authBusy.value = false
        }
      }
    })
  }

  // 礼包收件箱：复用 player store 的全局 gifts（与顶部铃铛红点同源）
  const loadGifts = () => playerStore.loadGifts()
  const formatGift = (json) => {
    try {
      const it = JSON.parse(json)
      const parts = []
      if (it.num) for (const [k, v] of Object.entries(it.num)) parts.push(`${k}:${v}`)
      if (it.materials) for (const m of it.materials) parts.push(`${m.name}×${m.count}`)
      return parts.join('，') || '（空）'
    } catch {
      return '（内容解析失败）'
    }
  }
  const handleClaim = async (id) => {
    try {
      await playerStore.claimGift(id)
      message.success('礼包已领取并入存档')
      // 领取后刷新全局收件箱（同步顶部红点与列表）
      await playerStore.loadGifts()
    } catch (e) {
      message.error(e.message || '领取失败')
    }
  }

  // 本地备份（存于本机 IndexedDB）
  const localBackups = ref([])
  const BACKUP_KEY = 'xx_backups'
  const loadBackups = () => {
    try { localBackups.value = JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]') } catch { localBackups.value = [] }
  }
  const createBackup = async () => {
    try {
      const blob = await playerStore.exportData()
      if (!blob) { message.error('当前没有可导出的存档'); return }
      const ts = Date.now()
      const key = `backup_${ts}`
      await GameDB.setData(key, blob)
      const d = decryptData(blob)
      const list = JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]')
      list.unshift({ key, time: ts, name: d?.name || '未知', level: d?.level || 1, realm: d?.realm || '', teamPower: d?._teamPower || 0 })
      localStorage.setItem(BACKUP_KEY, JSON.stringify(list.slice(0, 20)))
      message.success('已创建本地备份')
      loadBackups()
    } catch (e) {
      message.error('备份失败：' + (e.message || e))
    }
  }
  const restoreBackup = (b) => {
    dialog.warning({
      title: '恢复本地备份',
      content: `确定恢复到 ${b.name}（${formatTime(b.time)}）吗？当前未保存的进度将丢失！`,
      positiveText: '恢复',
      negativeText: '取消',
      onPositiveClick: async () => {
        try {
          const blob = await GameDB.getData(b.key)
          if (!blob) { message.error('备份数据缺失'); return }
          await playerStore.importData(blob)
          message.success('已从本地备份恢复')
          await loadBackups()
        } catch (e) {
          message.error('恢复失败：' + (e.message || e))
        }
      }
    })
  }
  const deleteBackup = (b) => {
    dialog.warning({
      title: '删除备份',
      content: `确定删除本地备份 ${b.name} 吗？此操作不可恢复！`,
      positiveText: '删除',
      negativeText: '取消',
      onPositiveClick: async () => {
        await GameDB.setData(b.key, null)
        const list = JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]').filter(x => x.key !== b.key)
        localStorage.setItem(BACKUP_KEY, JSON.stringify(list))
        loadBackups()
        message.success('已删除备份')
      }
    })
  }

  // 分支③：玩家抉择某一槽位用本地还是云端
  const resolveConflict = async (slot, useCloud) => {
    try {
      await playerStore.resolveConflict(slot, useCloud)
      if (!playerStore.cloudConflicts.length) message.success('存档冲突已解决，已重新载入')
    } catch (e) {
      message.error('处理失败：' + (e.message || e))
    }
  }

  onMounted(() => {
    loadSaveSlots()
    loadBackups()
    if (auth.isLoggedIn) loadGifts()
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    isFullscreen.value = !!document.fullscreenElement
    // 初始化：刷新本地资源缓存统计 + 预估总下载量（用于"首次约下载 XX MB"提示）
    refreshCacheStats().catch(() => {})
    estimateTotalSize().catch(() => {})
  })

  onUnmounted(() => {
    document.removeEventListener('fullscreenchange', handleFullscreenChange)
  })
</script>

<style scoped>
  .settings-page {
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 100%;
  }

  .main-card {
    padding: 16px;
  }

  .card-header {
    display: flex;
    align-items: center;
    gap: 16px;
    padding-bottom: 16px;
    border-bottom: 1px solid rgba(139, 69, 19, 0.2);
    margin-bottom: 16px;
  }

  .header-icon {
    width: 48px;
    height: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, rgba(139, 69, 19, 0.3), rgba(218, 165, 32, 0.2));
    border-radius: 12px;
    font-size: 24px;
    color: var(--color-accent-gold);
  }

  .card-title {
    margin: 0;
    font-size: 22px;
    font-family: var(--font-family-heading);
  }

  .card-subtitle {
    margin: 4px 0 0;
    color: #C9C4BA;
    font-size: 13px;
  }

  .setting-row {
    margin-bottom: 18px;
  }

  .setting-label {
    display: block;
    font-size: 14px;
    color: #F5DEB3;
    margin-bottom: 8px;
    font-weight: 600;
  }

  .setting-input-group {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .setting-input {
    flex: 1;
    min-width: 120px;
    padding: 10px 14px;
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(139, 69, 19, 0.3);
    border-radius: 8px;
    color: #F5DEB3;
    font-size: 14px;
    outline: none;
    transition: border-color 0.2s;
  }

  .setting-input:focus {
    border-color: #DAA520;
  }

  .setting-hint {
    margin: 6px 0 0;
    font-size: 12px;
    color: #C9C4BA;
  }

  .tips-box {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 14px;
    background: rgba(255, 193, 7, 0.1);
    border-radius: 8px;
    margin-top: 12px;
    color: #F5DEB3;
    font-size: 13px;
  }

  /* 资源管理：状态徽章 */
  .asset-stats {
    gap: 8px;
    flex-wrap: wrap;
  }
  .asset-stat-pill {
    display: inline-flex;
    align-items: center;
    padding: 6px 12px;
    background: rgba(255, 215, 0, 0.12);
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 16px;
    font-size: 13px;
    color: #FFD700;
    font-weight: 500;
  }

  /* 资源管理：下载进度面板 */
  .download-progress-panel {
    margin: 12px 0;
    padding: 14px;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(255, 215, 0, 0.15);
    border-radius: 10px;
  }
  .progress-bar-wrap {
    width: 100%;
    height: 8px;
    background: rgba(255, 255, 255, 0.08);
    border-radius: 4px;
    overflow: hidden;
    margin-bottom: 10px;
  }
  .progress-bar {
    height: 100%;
    background: linear-gradient(90deg, #FFD700, #FFA500);
    border-radius: 4px;
    transition: width 0.3s ease;
    box-shadow: 0 0 8px rgba(255, 215, 0, 0.4);
  }
  .progress-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    font-size: 12px;
    color: #C9C4BA;
    margin-bottom: 6px;
  }
  .progress-stats span {
    white-space: nowrap;
  }
  .progress-current-file {
    font-size: 11px;
    color: #9CA3AF;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: 'Courier New', monospace;
    opacity: 0.85;
  }
  .progress-result {
    margin-top: 8px;
    font-size: 13px;
    color: #7CFC00;
    padding-top: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.06);
  }
  .warn-text {
    color: #FFB347 !important;
  }

  /* 按钮 */
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 10px 16px;
    border-radius: 8px;
    font-size: 14px;
    cursor: pointer;
    transition: all 0.2s;
    border: none;
    min-height: 42px;
    text-decoration: none;
  }

  .btn-primary {
    background: linear-gradient(135deg, #8B4513, #DAA520);
    color: #fff;
  }

  .btn-success {
    background: linear-gradient(135deg, #2E7D32, #66BB6A);
    color: #fff;
  }

  .btn-warning {
    background: linear-gradient(135deg, #E65100, #FF9800);
    color: #fff;
  }

  .btn-info {
    background: linear-gradient(135deg, #1565C0, #42A5F5);
    color: #fff;
  }

  .btn-danger {
    background: rgba(220, 53, 69, 0.3);
    color: #DC3545;
    border: 1px solid rgba(220, 53, 69, 0.3);
  }

  .btn-outline {
    background: transparent;
    color: #F5DEB3;
    border: 1px solid rgba(139, 69, 19, 0.4);
  }

  .btn-small {
    padding: 6px 12px;
    font-size: 12px;
    min-height: auto;
  }

  .btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  /* 存档槽位 */
  .slots-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .slot-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(139, 69, 19, 0.2);
    border-radius: 10px;
    transition: all 0.2s;
  }

  .slot-card.empty {
    border-style: dashed;
    opacity: 0.7;
  }

  .slot-info {
    flex: 1;
  }

  .slot-number {
    font-size: 12px;
    color: #C9C4BA;
    margin-bottom: 2px;
  }

  .slot-name {
    font-size: 15px;
    font-weight: bold;
    color: #F5DEB3;
  }

  .slot-name.empty-text {
    color: #C9C4BA;
    font-weight: normal;
  }

  .slot-detail {
    display: flex;
    gap: 10px;
    font-size: 12px;
    color: #F5DEB3;
    margin-top: 2px;
  }

  .slot-time {
    color: #C9C4BA;
  }

  .slot-actions {
    display: flex;
    gap: 6px;
  }

  /* 关于 */
  .about-links {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  /* 弹窗 */
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.6);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
  }

  .modal-content {
    padding: 20px;
    border-radius: 12px;
    max-width: 400px;
    width: 100%;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
  }

  .modal-header h3 {
    margin: 0;
    color: #F5DEB3;
  }

  .modal-body {
    display: flex;
    gap: 10px;
  }

  /* 账号与云存档 */
  .account-name {
    font-size: 16px;
    font-weight: bold;
    color: #F5DEB3;
  }

  .sync-status {
    font-size: 12px;
    color: #C9C4BA;
    align-self: center;
  }

  .badge {
    display: inline-block;
    min-width: 18px;
    padding: 0 6px;
    border-radius: 9px;
    background: #DAA520;
    color: #2b1700;
    font-size: 12px;
    font-weight: bold;
    text-align: center;
    margin-left: 6px;
  }

  /* 礼包 */
  .gift-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .gift-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(139, 69, 19, 0.2);
    border-radius: 10px;
  }

  .gift-msg {
    font-size: 14px;
    color: #F5DEB3;
  }

  .gift-items {
    font-size: 12px;
    color: #F5DEB3;
    margin-top: 2px;
  }

  /* 本地备份 */
  .backup-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 8px;
  }

  .backup-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 12px;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(139, 69, 19, 0.2);
    border-radius: 10px;
  }

  .backup-name {
    font-size: 14px;
    color: #F5DEB3;
  }

  .backup-time {
    font-size: 12px;
    color: #C9C4BA;
    margin-left: 8px;
  }

  .backup-actions {
    display: flex;
    gap: 6px;
  }

  /* 分支③冲突对比弹窗 */
  .conflict-modal {
    max-width: 560px;
  }

  .conflict-body {
    flex-direction: column;
    gap: 16px;
  }

  .conflict-tip {
    margin: 0;
    font-size: 13px;
    color: #F5F0E8;
  }

  .conflict-row {
    border: 1px solid rgba(139, 69, 19, 0.3);
    border-radius: 10px;
    padding: 10px;
  }

  .conflict-slot {
    font-size: 13px;
    color: #DAA520;
    font-weight: bold;
    margin-bottom: 8px;
  }

  .conflict-compare {
    display: flex;
    gap: 12px;
  }

  .conflict-card {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px;
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(139, 69, 19, 0.2);
    border-radius: 8px;
  }

  .conflict-side {
    font-size: 12px;
    color: #C9C4BA;
  }

  .conflict-name {
    font-size: 15px;
    font-weight: bold;
    color: #F5DEB3;
  }

  .conflict-detail {
    font-size: 12px;
    color: #F5DEB3;
  }

  .conflict-time {
    font-size: 12px;
    color: #C9C4BA;
    margin-bottom: 4px;
  }

  /* 特效档位三按钮组：移动端紧凑排布 */
  .fx-quality-group .btn {
    flex: 1;
    min-width: 80px;
  }
  @media (max-width: 480px) {
    .fx-quality-group { flex-direction: column; }
    .fx-quality-group .btn { width: 100%; }
  }
</style>
