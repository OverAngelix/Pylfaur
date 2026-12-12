<script setup lang="ts">
import { ref } from 'vue'
import { timeAgo } from '../format.ts'
import { describeReceived, describeSent } from '../journal.ts'
import type { ReceivedRaid, SentRaid } from '../journal-api.ts'
import Banner from '../components/Banner.vue'
import Icon from '../ui/Icon.vue'

// `received` et `sent` valent null tant qu'ils se chargent.
defineProps<{ received: ReceivedRaid[] | null; sent: SentRaid[] | null; error?: string; now?: Date }>()
defineEmits<{ refresh: []; back: [] }>()

const TONE_ICON = { good: 'check', bad: 'alert', neutral: 'hourglass' } as const

type Tab = 'received' | 'sent'
const tab = ref<Tab>('received')
</script>

<template>
  <main class="screen list-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Journal</h2>
      <button type="button" class="list-refresh" data-action="refresh" :disabled="received === null || sent === null" @click="$emit('refresh')"><Icon name="refresh" /><span class="list-refresh-text">Actualiser</span></button>
    </header>

    <div class="auth-tabs" role="tablist">
      <button type="button" role="tab" data-tab="received" :aria-selected="tab === 'received'" :class="{ active: tab === 'received' }" @click="tab = 'received'">
        Subis
      </button>
      <button type="button" role="tab" data-tab="sent" :aria-selected="tab === 'sent'" :class="{ active: tab === 'sent' }" @click="tab = 'sent'">
        Lancés
      </button>
    </div>

    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>

    <template v-if="tab === 'received'">
      <template v-if="received === null && !error">
        <p class="list-note"><span class="spinner" aria-hidden="true"></span>Chargement…</p>
        <ul class="skeleton-list" aria-hidden="true">
          <li v-for="n in 3" :key="n" class="skeleton-card"><span class="skeleton skeleton-icon"></span><span class="skeleton-lines"><span class="skeleton skeleton-line"></span><span class="skeleton skeleton-line skeleton-short"></span></span></li>
        </ul>
      </template>
      <ul v-else-if="received && received.length > 0" class="list-items">
        <li v-for="raid in received" :key="raid.id" class="journal-line" :data-tone="describeReceived(raid).tone">
          <span class="journal-icon" aria-hidden="true"><Icon :name="TONE_ICON[describeReceived(raid).tone]" /></span>
          <span class="journal-text">{{ describeReceived(raid).text }}</span>
          <span class="journal-time">{{ timeAgo(raid.at, now) }}</span>
        </li>
      </ul>
      <p v-else-if="received" class="list-note">Personne n’a encore attaqué ton château.</p>
    </template>

    <template v-else>
      <template v-if="sent === null && !error">
        <p class="list-note"><span class="spinner" aria-hidden="true"></span>Chargement…</p>
        <ul class="skeleton-list" aria-hidden="true">
          <li v-for="n in 3" :key="n" class="skeleton-card"><span class="skeleton skeleton-icon"></span><span class="skeleton-lines"><span class="skeleton skeleton-line"></span><span class="skeleton skeleton-line skeleton-short"></span></span></li>
        </ul>
      </template>
      <ul v-else-if="sent && sent.length > 0" class="list-items">
        <li v-for="raid in sent" :key="raid.id" class="journal-line" :data-tone="describeSent(raid).tone">
          <span class="journal-icon" aria-hidden="true"><Icon :name="TONE_ICON[describeSent(raid).tone]" /></span>
          <span class="journal-text">{{ describeSent(raid).text }}</span>
          <span class="journal-time">{{ timeAgo(raid.at, now) }}</span>
        </li>
      </ul>
      <p v-else-if="sent" class="list-note">Tu n’as pas encore lancé de raid.</p>
    </template>
  </main>
</template>
