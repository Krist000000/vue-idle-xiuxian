<template>
  <div v-if="hasSpirit || shield > 0" class="battle-resource-bars">
    <div v-if="shield > 0 || hasSpirit" class="resource-line shield-line"
      :class="{ 'is-empty': shield <= 0 }" :aria-hidden="shield <= 0 ? 'true' : undefined">
      <span aria-hidden="true">盾</span>
      <div class="resource-track" role="meter" :aria-label="`${actorName}护盾`"
        :aria-valuemin="0" :aria-valuemax="shieldMax" :aria-valuenow="shield"
        :title="`护盾 ${formatNumber(shield)} / ${formatNumber(shieldMax)}`">
        <div class="resource-fill" :style="{ transform: `scaleX(${shield / shieldMax})` }"></div>
      </div>
      <span aria-hidden="true">{{ formatNumber(shield) }}</span>
    </div>
    <div v-if="hasSpirit" class="resource-line spirit-line" :class="{ 'is-low': spirit < 20 }">
      <span aria-hidden="true">灵</span>
      <div class="resource-track" role="meter" :aria-label="`${actorName}战斗灵力`"
        :aria-valuemin="0" :aria-valuemax="BATTLE_SPIRIT_MAX" :aria-valuenow="spirit"
        :title="`战斗灵力 ${spirit} / ${BATTLE_SPIRIT_MAX}`">
        <div class="resource-fill" :style="{ transform: `scaleX(${spirit / BATTLE_SPIRIT_MAX})` }"></div>
      </div>
      <span aria-hidden="true">{{ spirit }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { BATTLE_SPIRIT_MAX, HERO_SHIELD_CAP } from '../plugins/battleResources.js'
import { formatNumber } from '../utils/formatNumber.js'

const props = defineProps({
  actorName: { type: String, required: true },
  maxHp: { type: Number, required: true },
  resources: Object
})

const spirit = computed(() => props.resources?.spirit)
const hasSpirit = computed(() => Number.isFinite(spirit.value))
const shield = computed(() => props.resources?.shield ?? 0)
const shieldMax = computed(() => Math.max(1, Math.floor(props.maxHp * HERO_SHIELD_CAP), shield.value))
</script>

<style scoped>
.battle-resource-bars {
  width: var(--resource-width, 100%);
  max-width: 100%;
  min-width: 0;
  margin: 2px auto 0;
  display: grid;
  gap: 2px;
  font-size: 9px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.resource-line {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) minmax(2em, auto);
  align-items: center;
  gap: 3px;
  text-align: right;
  color: var(--resource-label);
}
.shield-line { --resource-label: #ffe1a2; --resource-color: #f5b958; }
.spirit-line { --resource-label: #bceaff; --resource-color: #65c9ef; }
.spirit-line.is-low { --resource-label: #ffd5bf; }
.shield-line.is-empty { visibility: hidden; }
.resource-track {
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: #263341;
}
.resource-fill {
  height: 100%;
  background: var(--resource-color);
  transform-origin: left center;
  transition: transform 120ms ease-out;
}
:global(html.fx-low) .resource-fill { transition: none; }
@media (prefers-reduced-motion: reduce) {
  .resource-fill { transition: none; }
}
</style>
