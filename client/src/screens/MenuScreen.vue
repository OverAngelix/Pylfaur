<script setup lang="ts">
defineEmits<{ playDemo: []; edit: []; raidOthers: [] }>()
defineProps<{ canEdit: boolean; canRaidOthers: boolean }>()
</script>

<template>
  <main class="screen menu">
    <h1 class="menu-title">Castle Raid</h1>
    <p class="menu-subtitle">Construis ton château, pille celui des autres.</p>
    <div class="menu-buttons">
      <button type="button" class="menu-button" @click="$emit('playDemo')">Jouer la démo</button>
      <button type="button" class="menu-button" :disabled="!canEdit" @click="$emit('edit')">Éditer mon château</button>
      <button type="button" class="menu-button" :disabled="!canRaidOthers" @click="$emit('raidOthers')">Piller un château</button>
    </div>
    <p v-if="!canEdit || !canRaidOthers" class="menu-note">Les boutons grisés arrivent bientôt.</p>
  </main>
</template>
