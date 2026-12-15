<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { FEEDBACK_CATEGORIES, FEEDBACK_MAX, FEEDBACK_MIN } from '../feedback-api.ts'
import type { FeedbackCategory } from '../feedback-api.ts'
import { buildFeedbackContext, currentDevice, describeContext } from '../feedback-context.ts'
import type { FeedbackContext } from '../feedback-context.ts'
import Banner from './Banner.vue'
import Icon from '../ui/Icon.vue'

// Formulaire de retour : une catégorie, un message, et si le joueur le veut les infos techniques qui aident à reproduire un bug (il voit
// exactement ce qui part). L'envoi est fait par l'appelant ; `busy`, `error` et `done` disent où il en est.
const props = defineProps<{ screen: string; level?: number; hero?: string; busy?: boolean; error?: string; done?: boolean }>()
const emit = defineEmits<{ close: []; submit: [feedback: { category: FeedbackCategory; message: string; context: FeedbackContext | null }] }>()

const category = ref<FeedbackCategory>('bug')
const message = ref('')
const attach = ref(true)
const field = ref<HTMLTextAreaElement | null>(null)

const context = buildFeedbackContext({ screen: props.screen, level: props.level, hero: props.hero, ...currentDevice() })
const preview = describeContext(context)

const length = computed(() => message.value.trim().length)
const tooShort = computed(() => length.value < FEEDBACK_MIN)
const canSend = computed(() => !tooShort.value && length.value <= FEEDBACK_MAX && !props.busy)
const hint = computed(() => (tooShort.value ? `Encore ${FEEDBACK_MIN - length.value} caractère${FEEDBACK_MIN - length.value > 1 ? 's' : ''} au moins.` : ' '))

function send(): void {
  if (!canSend.value) return
  emit('submit', { category: category.value, message: message.value.trim(), context: attach.value ? context : null })
}

function key(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => {
  window.addEventListener('keydown', key)
  void nextTick(() => field.value?.focus())
})
onBeforeUnmount(() => window.removeEventListener('keydown', key))
</script>

<template>
  <div class="feedback themed" role="dialog" aria-modal="true" aria-labelledby="feedback-title">
    <div class="feedback-card card">
      <h2 id="feedback-title" class="feedback-title"><Icon name="chat" />Donner mon avis</h2>

      <template v-if="done">
        <Banner kind="success" data-test="thanks">Merci, c’est transmis !</Banner>
        <p class="feedback-note">Ton retour sera lu. Tu peux en envoyer un autre plus tard.</p>
        <button type="button" class="btn btn-primary" data-action="close" @click="emit('close')">Fermer</button>
      </template>

      <template v-else>
        <div class="feedback-categories" role="radiogroup" aria-label="Catégorie">
          <button
            v-for="c in FEEDBACK_CATEGORIES"
            :key="c.id"
            type="button"
            role="radio"
            class="feedback-category"
            :data-category="c.id"
            :aria-checked="category === c.id"
            :class="{ active: category === c.id }"
            @click="category = c.id"
          >
            {{ c.label }}
          </button>
        </div>

        <label class="feedback-field">
          <span class="feedback-label">Ton message</span>
          <textarea
            ref="field"
            v-model="message"
            class="feedback-text"
            rows="6"
            :maxlength="FEEDBACK_MAX"
            placeholder="Raconte ce qui s’est passé, ou ce que tu aimerais voir dans le jeu."
          ></textarea>
          <span class="feedback-count" data-test="count"><span class="feedback-hint" data-test="hint">{{ hint }}</span><span>{{ message.length }} / {{ FEEDBACK_MAX }}</span></span>
        </label>

        <label class="feedback-attach">
          <input v-model="attach" type="checkbox" data-test="attach" />
          <span>Joindre les infos techniques</span>
        </label>
        <ul v-if="attach" class="feedback-preview" data-test="preview">
          <li v-for="line in preview" :key="line">{{ line }}</li>
        </ul>
        <p v-else class="feedback-note">Rien d’autre que ton message ne sera envoyé.</p>

        <Banner v-if="error" kind="error" data-test="error">{{ error }}</Banner>

        <div class="feedback-actions">
          <button type="button" class="btn" data-action="cancel" @click="emit('close')">Annuler</button>
          <button type="button" class="btn btn-primary" data-action="send" :disabled="!canSend" @click="send">{{ busy ? 'Envoi…' : 'Envoyer' }}</button>
        </div>
      </template>
    </div>
  </div>
</template>
