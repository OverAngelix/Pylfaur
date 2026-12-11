<script setup lang="ts">
import { computed } from 'vue'
import { formatDuration } from '../format.ts'
import { HERO_INFO } from '../hero-info.ts'
import type { Profile } from '../profile-api.ts'

const props = defineProps<{ canEdit: boolean; canRaidOthers: boolean; username?: string; profile?: Profile | null; now?: Date }>()
defineEmits<{ playDemo: []; edit: []; raidOthers: []; journal: []; hero: []; logout: [] }>()

// État de mon château : pas publié, protégé (avec le temps restant) ou exposé.
const castleStatus = computed(() => {
  const castle = props.profile?.castle
  if (props.profile === undefined || props.profile === null) return null
  if (!castle) return { kind: 'none', text: 'Tu n’as pas encore publié de château.' }
  const left = castle.shieldUntil === null ? 0 : Date.parse(castle.shieldUntil) - (props.now ?? new Date()).getTime()
  if (left > 0) return { kind: 'shielded', text: `🛡️ Ton château est protégé encore ${formatDuration(left)} · trésor du château : ${castle.treasure} or` }
  return { kind: 'exposed', text: `⚔️ Ton château est exposé · trésor du château : ${castle.treasure} or` }
})
</script>

<template>
  <main class="screen menu">
    <h1 class="menu-title">Castle Raid</h1>
    <p class="menu-subtitle">Construis ton château, pille celui des autres.</p>
    <div v-if="profile" class="menu-profile">
      <p class="menu-stats"><span class="menu-trophies">🏆 {{ profile.trophies }}</span> · <span class="menu-gold" title="Ta bourse : l’or volé aux autres châteaux, à toi seul">💰 {{ profile.gold }} or</span></p>
      <p v-if="castleStatus" class="menu-castle" :data-kind="castleStatus.kind" title="Le trésor du château est l’or que les autres peuvent te voler : il se reconstitue de 100 or par heure">{{ castleStatus.text }}</p>
    </div>
    <div class="menu-buttons">
      <button type="button" class="menu-button" @click="$emit('playDemo')">Jouer la démo</button>
      <button type="button" class="menu-button" :disabled="!canEdit" @click="$emit('edit')">Éditer mon château</button>
      <button type="button" class="menu-button" :disabled="!canRaidOthers" @click="$emit('raidOthers')">Piller un château</button>
      <button type="button" class="menu-button" data-action="hero" :disabled="!profile" @click="$emit('hero')">Mon héros{{ profile ? ` : ${HERO_INFO[profile.hero].name}` : '' }}</button>
      <button type="button" class="menu-button" data-action="journal" @click="$emit('journal')">Journal des raids</button>
    </div>
    <p v-if="username" class="menu-account">
      Connecté : <strong class="menu-username">{{ username }}</strong>
      <button type="button" class="menu-logout" @click="$emit('logout')">Se déconnecter</button>
    </p>
  </main>
</template>
