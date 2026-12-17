<script setup lang="ts">
import { onScopeDispose, ref, watch } from 'vue'
import { ACHIEVEMENTS, type Achievement, type AchievementBook } from '@pylfaur/sim'
import AchievementEmblem from './AchievementEmblem.vue'
const props = defineProps<{ username: string; book?: AchievementBook; enabled: boolean; ready: boolean }>()
const active = ref<Achievement | null>(null)
const key = 'pylfaur:annonces-succes:' + props.username
let seen = new Set<string>()
try {
  const saved = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (Array.isArray(saved)) seen = new Set(saved)
} catch { /* Stockage privé ou illisible. */ }
let timer: ReturnType<typeof setTimeout>
function mark(id: string) {
  seen.add(id)
  try { localStorage.setItem(key, JSON.stringify([...seen])) } catch { /* Disponible en mémoire. */ }
}
function next() {
  clearTimeout(timer)
  active.value = null
  if (!props.ready) return
  const unlocked = ACHIEVEMENTS.filter(a => props.book?.[a.id]?.value === a.target && !seen.has(a.id))
  if (!props.enabled) { unlocked.forEach(a => mark(a.id)); return }
  const first = unlocked[0]
  if (!first) return
  active.value = first
  mark(first.id)
  timer = setTimeout(next, 2600)
}
watch(() => [props.book, props.ready, props.enabled], () => {
  if (!active.value || !props.enabled || !props.ready) next()
}, { immediate: true })
onScopeDispose(() => clearTimeout(timer))
</script>
<template>
  <aside v-if="active" class="achievement-notice themed" role="status"><AchievementEmblem :icon="active.icon" lit />{{ active.name }}</aside>
</template>
<style scoped>
.achievement-notice { position:fixed; z-index:100; right:max(14px,env(safe-area-inset-right)); bottom:max(14px,env(safe-area-inset-bottom)); display:flex; align-items:center; gap:10px; padding:12px 18px; background:#201e22; color:#fff; border-left:3px solid var(--amber); pointer-events:none; }
.achievement-emblem { width:38px; }
</style>
