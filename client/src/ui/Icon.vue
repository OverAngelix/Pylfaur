<script setup lang="ts">
import { computed } from 'vue'
import { ICONS, ICON_SOFT_OPACITY, ICON_STROKE } from './icons.ts'
import type { IconName, IconShape } from './icons.ts'

const props = defineProps<{ name: IconName }>()
const shape = computed<IconShape>(() => ICONS[props.name])
</script>

<template>
  <svg class="icon" :data-icon="name" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path v-for="d in shape.fill" :key="`f-${d}`" :d="d" fill="currentColor" fill-rule="evenodd" />
    <path v-for="d in shape.soft" :key="`o-${d}`" :d="d" fill="currentColor" fill-rule="evenodd" :opacity="ICON_SOFT_OPACITY" />
    <path
      v-for="d in shape.stroke"
      :key="`s-${d}`"
      :d="d"
      fill="none"
      stroke="currentColor"
      :stroke-width="ICON_STROKE.width"
      :stroke-linecap="ICON_STROKE.linecap"
      :stroke-linejoin="ICON_STROKE.linejoin"
    />
  </svg>
</template>
