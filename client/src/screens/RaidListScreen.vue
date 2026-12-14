<script setup lang="ts">
import { MAX_RAIDS_PER_CASTLE_PER_WINDOW, QUOTA_WINDOW_HOURS } from '@pylfaur/sim'
import type { CastleSummary } from '../castles-api.ts'
import { formatDuration, timeAgo } from '../format.ts'
import Banner from '../components/Banner.vue'
import ListSkeleton from '../components/ListSkeleton.vue'
import Icon from '../ui/Icon.vue'

// `castles` vaut null tant que la liste se charge.
defineProps<{ castles: CastleSummary[] | null; error?: string; busy?: boolean; now?: Date }>()
defineEmits<{ select: [id: string]; refresh: []; back: [] }>()

// Pourquoi un château n'est pas attaquable pour l'instant.
function lockedText(castle: CastleSummary): string {
  switch (castle.reason) {
    case 'shielded':
      return `Protégé encore ${formatDuration(castle.retryAfterMs ?? 0)}`
    case 'castle-quota':
      return `Déjà pillé ${MAX_RAIDS_PER_CASTLE_PER_WINDOW} fois ces dernières ${QUOTA_WINDOW_HOURS} h`
    case 'daily-quota':
      return `Limite de raids atteinte (${QUOTA_WINDOW_HOURS} h)`
    default:
      return 'Indisponible'
  }
}
</script>

<template>
  <main class="screen list-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Piller un château</h2>
      <button type="button" class="list-refresh" data-action="refresh" aria-label="Actualiser" :disabled="castles === null || busy" @click="$emit('refresh')"><Icon name="refresh" /><span class="list-refresh-text">Actualiser</span></button>
    </header>

    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>
    <ListSkeleton v-if="castles === null && !error" />

    <template v-else-if="castles && castles.length > 0">
      <ul class="list-items">
        <li v-for="castle in castles" :key="castle.id">
          <button
            type="button"
            class="list-item"
            :class="castle.available ? 'list-item-open' : 'list-item-locked'"
            :data-castle="castle.id"
            :data-state="castle.available ? 'open' : 'locked'"
            :disabled="busy || !castle.available"
            @click="$emit('select', castle.id)"
          >
            <span class="list-item-icon" aria-hidden="true"><Icon :name="castle.available ? 'swords' : 'shield'" /></span>
            <span class="list-item-username">{{ castle.owner.username }}</span>
            <span class="list-item-stats">
              <span class="list-item-trophies chip chip-trophy"><Icon name="trophy" />{{ castle.owner.trophies }}</span>
              <span class="list-item-level chip" title="Niveau de son château"><Icon name="castle" />Niv. {{ castle.owner.level }}</span>
            </span>
            <span v-if="castle.available" class="list-item-info list-item-figures">
              <span class="list-item-loot" title="Butin estimé"><Icon name="coin" /><span class="figure-label">Butin :</span> ~{{ castle.loot }} or</span>
              <span class="list-item-cost" title="Points de défense"><Icon name="shield" /><span class="figure-label">Défense :</span> {{ castle.cost }} pts</span>
              <span class="list-item-age"><Icon name="hourglass" />{{ timeAgo(castle.updatedAt, now) }}</span>
            </span>
            <span v-else class="list-item-info list-item-reason"><Icon name="shield" />{{ lockedText(castle) }}</span>
          </button>
        </li>
      </ul>
      <p v-if="castles.every((c) => !c.available)" class="list-note">Aucun château n’est attaquable pour l’instant : reviens dans quelques minutes.</p>
    </template>

    <p v-else-if="castles" class="list-note list-empty">
      <Icon name="castle" />Aucun château d’un autre joueur pour l’instant. Publie le tien depuis l’éditeur, puis fais-le piller depuis un autre appareil.
    </p>
  </main>
</template>
