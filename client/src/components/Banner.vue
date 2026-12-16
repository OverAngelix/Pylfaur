<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

// Bandeau coloré avec icône pour les messages (erreur, information, succès, avertissement). Il flotte au-dessus de la page, pour que rien ne bouge
// quand il apparaît ; `inline` le laisse dans la page, pour un message qui en fait partie (résumé de visite, erreur fatale).
// Une fois flottant, un succès ou une information s'efface seul ; une erreur reste jusqu'à ce qu'on la touche.
const props = withDefaults(defineProps<{ kind?: 'error' | 'info' | 'success' | 'warning'; inline?: boolean }>(), { kind: 'info', inline: false })

const ICON: Record<'error' | 'info' | 'success' | 'warning', IconName> = { error: 'alert', info: 'sparkle', success: 'check', warning: 'alert' }
const VISIBLE_MS = 3500

const closed = ref(false)
let timer: number | undefined

onMounted(() => {
  if (!props.inline && props.kind !== 'error') timer = window.setTimeout(() => (closed.value = true), VISIBLE_MS)
})
onBeforeUnmount(() => window.clearTimeout(timer))

function close(): void {
  if (!props.inline) closed.value = true
}
</script>

<template>
  <div v-if="!closed" class="banner" :class="{ 'banner-toast': !inline }" :data-kind="kind" :role="kind === 'error' ? 'alert' : 'status'" @click="close">
    <span class="banner-icon" aria-hidden="true"><Icon :name="ICON[kind]" /></span>
    <span class="banner-text"><slot /></span>
  </div>
</template>
