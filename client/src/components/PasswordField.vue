<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ name: string; label: string }>()
const value = defineModel<string>({ required: true })
const visible = ref(false)
</script>

<template>
  <div class="auth-password-field">
    <label :for="'auth-' + name">{{ label }}</label>
    <div class="auth-password-control">
      <input :id="'auth-' + name" v-model="value" :name="name" :type="visible ? 'text' : 'password'"
        autocapitalize="off" spellcheck="false" maxlength="128" required />
      <button type="button" :aria-label="'Afficher en clair — ' + label" :aria-pressed="visible"
        @mousedown.prevent @click="visible = !visible">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path d="M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          <path v-if="visible" d="m3 3 18 18" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.auth-password-field { min-width: 0; display: grid; gap: inherit; }
.auth-password-control { position: relative; }
.auth-password-control input { width: 100%; padding-inline-end: 44px; }
.auth-password-control button {
  position: absolute; inset: 0 0 0 auto; width: 42px; display: grid; place-items: center;
  border: 0; background: transparent; color: var(--ink-soft); cursor: pointer;
}
.auth-password-control button:focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
</style>
