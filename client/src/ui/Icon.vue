<script setup lang="ts">
import { computed } from 'vue'
import { ICONS } from './icons.ts'
import type { IconName, IconShape } from './icons.ts'

const props = defineProps<{ name: IconName }>()
const shape = computed<IconShape>(() => ICONS[props.name])
</script>

<template>
  <svg class="icon" :data-icon="name" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path v-for="d in shape.fill" :key="`f-${d}`" :d="d" fill="currentColor" fill-rule="evenodd" />
    <circle v-for="([cx, cy, r], i) in shape.discs" :key="`d-${i}`" :cx="cx" :cy="cy" :r="r" fill="currentColor" />
    <path
      v-for="d in shape.stroke"
      :key="`s-${d}`"
      :d="d"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</template>
