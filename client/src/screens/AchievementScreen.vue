<script setup lang="ts">
import { ACHIEVEMENTS, type AchievementBook } from '@pylfaur/sim'
import AchievementEmblem from '../components/AchievementEmblem.vue'
import Icon from '../ui/Icon.vue'
defineProps<{ book?: AchievementBook; busy: boolean; error?: string }>()
defineEmits<{ back: []; claim: [id: string]; retry: [] }>()
const groups = [...new Set(ACHIEVEMENTS.map(a => a.group))].map(name => ({ name, entries: ACHIEVEMENTS.filter(a => a.group === name) }))
</script>
<template>
  <main class="screen list-screen themed achievements-screen">
    <header class="list-header">
      <button class="panel-back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Succès</h2><span></span>
    </header>
    <p v-if="error" role="alert">{{ error }}</p>
    <button v-if="!book" class="btn" @click="$emit('retry')">Actualiser la progression</button>
    <section v-for="group in groups" :key="group.name" class="settings-group">
      <h3 class="settings-group-title">{{ group.name }}</h3>
      <ul class="list-items">
        <li v-for="a in group.entries" :key="a.id" class="achievement-row">
          <AchievementEmblem :icon="a.icon" :lit="book?.[a.id]?.value === a.target && !book?.[a.id]?.claimed" />
          <div class="setting-text"><strong>{{ a.name }}</strong><span class="setting-desc">{{ a.description }}</span>
            <small>{{ a.gold }} or</small></div>
          <span v-if="book?.[a.id]?.claimed">✓ Acquis</span>
          <button v-else-if="book?.[a.id]?.value === a.target" class="btn btn-small" :disabled="busy" @click="$emit('claim', a.id)">Récupérer</button>
          <span v-else>{{ book?.[a.id]?.value ?? '—' }}/{{ a.target }}</span>
        </li>
      </ul>
    </section>
  </main>
</template>
<style scoped>
.achievements-screen { overflow-y:auto; }
.list-items { gap:0; border:1px solid #353d46; background:#1b2129; }
.achievement-row { display:grid; grid-template-columns:66px minmax(0,1fr) auto; align-items:center; gap:16px; padding:13px 18px; color:#f0ede8; }
.achievement-row + .achievement-row { border-top:1px solid #343b44; }
.achievement-row strong { font:700 clamp(16px,2vw,21px)/1.2 var(--font-display); }
.setting-desc { color:#c3c6c8; font-size:15px; line-height:1.35; }
.setting-text { gap:4px; }
small { color:#d9b786; }
@media (max-width:560px) {
  .achievement-row { grid-template-columns:48px minmax(0,1fr); gap:6px 12px; padding:12px; }
  .achievement-emblem { grid-row:span 2; align-self:start; }
  .achievement-row > :last-child { grid-column:2; justify-self:start; }
}
</style>
