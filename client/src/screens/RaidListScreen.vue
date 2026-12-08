<script setup lang="ts">
import type { CastleSummary } from '../castles-api.ts'
import { timeAgo } from '../format.ts'

// `castles` vaut null tant que la liste se charge.
defineProps<{ castles: CastleSummary[] | null; error?: string; busy?: boolean; now?: Date }>()
defineEmits<{ select: [id: string]; refresh: []; back: [] }>()
</script>

<template>
  <main class="screen list-screen">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')">← Menu</button>
      <h2 class="panel-title">Piller un château</h2>
      <button type="button" class="list-refresh" data-action="refresh" :disabled="castles === null || busy" @click="$emit('refresh')">Actualiser</button>
    </header>

    <p v-if="error" class="list-error" role="alert">{{ error }}</p>
    <p v-if="castles === null && !error" class="list-note">Chargement…</p>

    <ul v-else-if="castles && castles.length > 0" class="list-items">
      <li v-for="castle in castles" :key="castle.id">
        <button type="button" class="list-item" :data-castle="castle.id" :disabled="busy" @click="$emit('select', castle.id)">
          <span class="list-item-name">Château {{ castle.id }}</span>
          <span class="list-item-info">Défense : {{ castle.cost }} pts · publié {{ timeAgo(castle.updatedAt, now) }}</span>
        </button>
      </li>
    </ul>

    <p v-else-if="castles" class="list-note">
      Aucun château d’un autre joueur pour l’instant. Publie le tien depuis l’éditeur, puis fais-le piller depuis un autre appareil.
    </p>
  </main>
</template>
