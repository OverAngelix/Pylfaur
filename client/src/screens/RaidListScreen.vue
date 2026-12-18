<script setup lang="ts">
import { computed } from 'vue'
import { MAX_RAIDS_PER_CASTLE_PER_WINDOW, QUOTA_WINDOW_HOURS } from '@pylfaur/sim'
import type { CastleSummary } from '../castles-api.ts'
import { formatDuration, timeAgo } from '../format.ts'
import Banner from '../components/Banner.vue'
import ListSkeleton from '../components/ListSkeleton.vue'
import Icon from '../ui/Icon.vue'

// `castles` vaut null tant que la liste se charge.
const props = defineProps<{ castles: CastleSummary[] | null; error?: string; busy?: boolean; now?: Date }>()
defineEmits<{ select: [id: string]; refresh: []; back: [] }>()

// Les châteaux attaquables d'abord, les fermés regroupés en bas (l'ordre du serveur est gardé dans chaque groupe).
const open = computed(() => (props.castles ?? []).filter((c) => c.available))
const locked = computed(() => (props.castles ?? []).filter((c) => !c.available))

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
  <main class="screen list-screen castle-list-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Piller un château</h2>
      <button type="button" class="list-refresh" data-action="refresh" aria-label="Actualiser" :disabled="castles === null || busy" @click="$emit('refresh')"><Icon name="refresh" /><span class="list-refresh-text">Actualiser</span></button>
    </header>

    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>
    <ListSkeleton v-if="castles === null && !error" />

    <template v-else-if="castles && castles.length > 0">
      <ul v-if="open.length > 0" class="list-items castle-grid" data-group="open">
        <li v-for="castle in open" :key="castle.id">
          <button
            type="button"
            class="list-item list-item-open"
            :data-castle="castle.id"
            data-state="open"
            :title="`Défense : ${castle.cost} pts`"
            :disabled="busy"
            @click="$emit('select', castle.id)"
          >
            <span class="list-item-icon" aria-hidden="true"><Icon name="swords" /></span>
            <span class="list-item-username">{{ castle.owner.username }}</span>
            <span class="list-item-stats">
              <span class="list-item-trophies chip chip-trophy"><Icon name="trophy" />{{ castle.owner.trophies }}</span>
              <span class="list-item-level chip" title="Niveau de son château"><Icon name="castle" />Niv. {{ castle.owner.level }}</span>
            </span>
            <span class="list-item-info list-item-figures">
              <span class="list-item-loot" title="Butin estimé"><Icon name="coin" /><span class="figure-label">Butin :</span> ~{{ castle.loot }} or</span>
              <span class="list-item-age"><Icon name="hourglass" />{{ timeAgo(castle.updatedAt, now) }}</span>
            </span>
          </button>
        </li>
      </ul>
      <template v-if="locked.length > 0">
        <h3 v-if="open.length > 0" class="list-group-title">Indisponibles pour l’instant</h3>
        <ul class="list-items castle-grid" data-group="locked">
          <li v-for="castle in locked" :key="castle.id">
            <button type="button" class="list-item list-item-locked" :data-castle="castle.id" data-state="locked" disabled>
              <span class="list-item-icon" aria-hidden="true"><Icon name="shield" /></span>
              <span class="list-item-username">{{ castle.owner.username }}</span>
              <span class="list-item-stats">
                <span class="list-item-trophies chip chip-trophy"><Icon name="trophy" />{{ castle.owner.trophies }}</span>
                <span class="list-item-level chip" title="Niveau de son château"><Icon name="castle" />Niv. {{ castle.owner.level }}</span>
              </span>
              <span class="list-item-info list-item-reason"><Icon name="shield" />{{ lockedText(castle) }}</span>
            </button>
          </li>
        </ul>
      </template>
      <p v-if="castles.every((c) => !c.available)" class="list-note">Aucun château n’est attaquable pour l’instant : reviens dans quelques minutes.</p>
    </template>

    <p v-else-if="castles" class="list-note list-empty">
      <Icon name="castle" />Aucun château d’un autre joueur pour l’instant. Publie le tien depuis l’éditeur, puis fais-le piller depuis un autre appareil.
    </p>
  </main>
</template>
