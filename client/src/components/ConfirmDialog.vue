<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

// Fenêtre de confirmation : le choix sûr (annuler) a le focus, Échap ou un clic à côté annule.
defineProps<{ title: string; message?: string; note?: string; confirmLabel: string; cancelLabel: string }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const cancelButton = ref<HTMLButtonElement | null>(null)

function onKey(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  event.preventDefault()
  emit('cancel')
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  cancelButton.value?.focus()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="confirm" role="dialog" aria-modal="true" aria-labelledby="confirm-title" data-test="confirm" @click.self="emit('cancel')">
    <div class="confirm-card card">
      <h3 id="confirm-title">{{ title }}</h3>
      <p v-if="message" class="confirm-message">{{ message }}</p>
      <p v-if="note" class="confirm-note" data-test="confirm-note">{{ note }}</p>
      <div class="confirm-actions">
        <button ref="cancelButton" type="button" class="btn btn-primary" data-action="cancel" @click="emit('cancel')">{{ cancelLabel }}</button>
        <button type="button" class="btn" data-action="confirm" @click="emit('confirm')">{{ confirmLabel }}</button>
      </div>
    </div>
  </div>
</template>
