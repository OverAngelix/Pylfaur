<script setup lang="ts">
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

// Bandeau coloré avec icône pour les messages (erreur, information, succès, avertissement).
withDefaults(defineProps<{ kind?: 'error' | 'info' | 'success' | 'warning' }>(), { kind: 'info' })

const ICON: Record<'error' | 'info' | 'success' | 'warning', IconName> = { error: 'alert', info: 'sparkle', success: 'check', warning: 'alert' }
</script>

<template>
  <div class="banner" :data-kind="kind" :role="kind === 'error' ? 'alert' : 'status'">
    <span class="banner-icon" aria-hidden="true"><Icon :name="ICON[kind]" /></span>
    <span class="banner-text"><slot /></span>
  </div>
</template>
