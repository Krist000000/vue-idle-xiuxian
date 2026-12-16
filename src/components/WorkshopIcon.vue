<template>
  <img v-if="url" :src="url" alt="" loading="lazy" class="item-art" />
</template>
<script setup>
import {computed} from 'vue'
import {mediaUrl,equipmentIcon} from '../plugins/workshopMedia.js'
const props=defineProps({gear:Object,slotKey:String})
const url=computed(()=>props.gear ? equipmentIcon(props.gear) : mediaUrl(props.slotKey))
</script>
<style scoped>
.item-art{display:inline-block;vertical-align:middle;width:1.8em;height:1.8em;object-fit:contain;margin-right:.4em}
</style>
