<script setup lang="ts">
defineEmits<{ playDemo: []; edit: []; raidOthers: []; logout: [] }>()
defineProps<{ canEdit: boolean; canRaidOthers: boolean; username?: string }>()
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
    <p v-if="username" class="menu-account">
      Connecté : <strong class="menu-username">{{ username }}</strong>
      <button type="button" class="menu-logout" @click="$emit('logout')">Se déconnecter</button>
    </p>
  </main>
</template>
