<script lang="ts">
type Tab = 'received' | 'sent'
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { timeAgo } from '../format.ts'
import { describeReceived, describeSent, groupByDay, splitTrophies } from '../journal.ts'
import type { JournalLine } from '../journal.ts'
import type { ReceivedRaid, SentRaid } from '../journal-api.ts'
import Banner from '../components/Banner.vue'
import ListSkeleton from '../components/ListSkeleton.vue'
import Icon from '../ui/Icon.vue'

// `received` et `sent` valent null tant qu'ils se chargent. `busy` : un replay est en cours de chargement.
const props = defineProps<{ received: ReceivedRaid[] | null; sent: SentRaid[] | null; error?: string; now?: Date; initialTab?: Tab; busy?: boolean }>()
const emit = defineEmits<{ refresh: []; back: []; replay: [raidId: string]; tab: [tab: Tab] }>()

const TONE_ICON = { good: 'check', bad: 'alert', neutral: 'hourglass' } as const

// On retrouve l'onglet quitté en revenant d'un replay.
const tab = ref<Tab>(props.initialTab ?? 'received')
function show(next: Tab): void {
  tab.value = next
  emit('tab', next)
}

interface Row {
  id: string
  at: string
  line: JournalLine
  unread: boolean
  replayable: boolean
}

// Les deux onglets ont la même forme : une ligne par raid, rangée par jour.
const rows = computed<Row[] | null>(() => {
  if (tab.value === 'received') {
    return props.received?.map((raid) => ({ id: raid.id, at: raid.at, line: describeReceived(raid), unread: raid.unread, replayable: raid.replayable })) ?? null
  }
  return props.sent?.map((raid) => ({ id: raid.id, at: raid.at, line: describeSent(raid), unread: false, replayable: raid.replayable })) ?? null
})
const groups = computed(() => groupByDay(rows.value ?? [], props.now ?? new Date()))
const emptyText = computed(() => (tab.value === 'received' ? 'Personne n’a encore attaqué ton château.' : 'Tu n’as pas encore lancé de raid.'))
</script>

<template>
  <main class="screen list-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Journal</h2>
      <button type="button" class="list-refresh" data-action="refresh" aria-label="Actualiser" :disabled="received === null || sent === null" @click="$emit('refresh')"><Icon name="refresh" /><span class="list-refresh-text">Actualiser</span></button>
    </header>

    <div class="auth-tabs" role="tablist">
      <button type="button" role="tab" data-tab="received" :aria-selected="tab === 'received'" :class="{ active: tab === 'received' }" @click="show('received')">
        Subis
      </button>
      <button type="button" role="tab" data-tab="sent" :aria-selected="tab === 'sent'" :class="{ active: tab === 'sent' }" @click="show('sent')">
        Lancés
      </button>
    </div>

    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>

    <ListSkeleton v-if="rows === null && !error" />
    <template v-else-if="rows && rows.length > 0">
      <section v-for="group in groups" :key="group.label" class="journal-day">
        <h3 class="journal-day-title">{{ group.label }}</h3>
        <ul class="list-items">
          <li v-for="row in group.items" :key="row.id" class="journal-line" :data-tone="row.line.tone" :data-unread="row.unread">
            <span class="journal-icon" aria-hidden="true"><Icon :name="TONE_ICON[row.line.tone]" /></span>
            <span class="journal-text">{{ splitTrophies(row.line.text).text }}</span>
            <span v-if="splitTrophies(row.line.text).trophies" class="journal-trophies chip chip-trophy"><Icon name="trophy" />{{ splitTrophies(row.line.text).trophies }}</span>
            <span class="journal-time"><span v-if="row.unread" class="journal-new">Nouveau</span>{{ timeAgo(row.at, now) }}</span>
            <button v-if="row.replayable" type="button" class="journal-replay btn btn-small" data-action="replay" :disabled="busy" @click="$emit('replay', row.id)"><Icon name="play" />Revoir</button>
          </li>
        </ul>
      </section>
    </template>
    <p v-else-if="rows" class="list-note list-empty"><Icon name="scroll" />{{ emptyText }}</p>
  </main>
</template>
