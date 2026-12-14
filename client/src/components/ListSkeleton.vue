<script setup lang="ts">
// Chargement d'une liste : une note qui tourne et trois squelettes à la place des cartes.
</script>

<template>
  <p class="list-note"><span class="spinner" aria-hidden="true"></span>Chargement…</p>
  <ul class="skeleton-list" aria-hidden="true">
    <li v-for="n in 3" :key="n" class="skeleton-card">
      <span class="skeleton skeleton-icon"></span>
      <span class="skeleton-lines"><span class="skeleton skeleton-line"></span><span class="skeleton skeleton-line skeleton-short"></span></span>
    </li>
  </ul>
</template>
