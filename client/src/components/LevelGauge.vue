<script setup lang="ts">
// Niveau du château en crans : les niveaux atteints sont allumés, le prochain est annoncé, les autres sont éteints.
defineProps<{ level: number; max: number }>()
</script>

<template>
  <div class="level-gauge" role="img" :aria-label="`Niveau ${level} sur ${max}`">
    <span
      v-for="n in max"
      :key="n"
      class="level-cell"
      :data-state="n <= level ? 'done' : n === level + 1 ? 'next' : 'locked'"
      :data-current="n === level"
    ></span>
  </div>
</template>
