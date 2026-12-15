<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { FEEDBACK_CATEGORIES, categoryLabel } from '../feedback-api.ts'
import type { FeedbackCategory, FeedbackItem, FeedbackStatus } from '../feedback-api.ts'
import { describeContext } from '../feedback-context.ts'
import { timeAgo } from '../format.ts'
import Banner from '../components/Banner.vue'
import ListSkeleton from '../components/ListSkeleton.vue'
import Icon from '../ui/Icon.vue'

// Page de l'administrateur : les retours des joueurs, à lire, valider (« lu et pris en compte ») ou supprimer. `items` vaut null tant qu'ils se
// chargent. Les messages sont toujours affichés comme du texte, jamais comme du HTML.
const props = defineProps<{ items: FeedbackItem[] | null; total: number; pending: number; error?: string; now?: Date; busy?: boolean }>()
const emit = defineEmits<{
  back: []
  refresh: []
  filter: [filter: { status?: FeedbackStatus; category?: FeedbackCategory }]
  validate: [id: string]
  delete: [id: string]
}>()

// Délai pendant lequel une suppression peut encore être annulée : la carte disparaît tout de suite, le serveur n'est appelé qu'ensuite.
const UNDO_MS = 3000

const TABS = [
  { id: 'new', label: 'Nouveaux' },
  { id: 'validated', label: 'Validés' },
  { id: 'all', label: 'Tous' },
] as const
type Tab = (typeof TABS)[number]['id']

const tab = ref<Tab>('new')
const category = ref<FeedbackCategory | null>(null)

function applyFilter(): void {
  emit('filter', { ...(tab.value === 'all' ? {} : { status: tab.value }), ...(category.value ? { category: category.value } : {}) })
}
function showTab(next: Tab): void {
  tab.value = next
  applyFilter()
}
function showCategory(next: FeedbackCategory | null): void {
  category.value = next
  applyFilter()
}

// Suppressions en attente : id → minuteur. Quitter l'écran pendant le délai envoie tout de suite ce qui reste.
const pendingDeletes = ref(new Map<string, { item: FeedbackItem; timer: ReturnType<typeof setTimeout> }>())

function remove(item: FeedbackItem): void {
  const timer = setTimeout(() => {
    pendingDeletes.value.delete(item.id)
    pendingDeletes.value = new Map(pendingDeletes.value)
    emit('delete', item.id)
  }, UNDO_MS)
  pendingDeletes.value = new Map(pendingDeletes.value).set(item.id, { item, timer })
}
function undo(id: string): void {
  const entry = pendingDeletes.value.get(id)
  if (!entry) return
  clearTimeout(entry.timer)
  const next = new Map(pendingDeletes.value)
  next.delete(id)
  pendingDeletes.value = next
}
onBeforeUnmount(() => {
  for (const [id, { timer }] of pendingDeletes.value) {
    clearTimeout(timer)
    emit('delete', id)
  }
})

const visible = computed(() => props.items?.filter((item) => !pendingDeletes.value.has(item.id)) ?? null)
const undoBars = computed(() => [...pendingDeletes.value.values()].map((entry) => entry.item))
const emptyText = computed(() => (tab.value === 'new' ? 'Aucun retour à traiter.' : tab.value === 'validated' ? 'Aucun retour validé.' : 'Aucun retour pour le moment.'))
</script>

<template>
  <main class="screen list-screen admin-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Retours des joueurs</h2>
      <button type="button" class="list-refresh" data-action="refresh" aria-label="Actualiser" :disabled="items === null" @click="$emit('refresh')"><Icon name="refresh" /><span class="list-refresh-text">Actualiser</span></button>
    </header>

    <div class="auth-tabs" role="tablist">
      <button v-for="t in TABS" :key="t.id" type="button" role="tab" :data-tab="t.id" :aria-selected="tab === t.id" :class="{ active: tab === t.id }" @click="showTab(t.id)">
        {{ t.label }}<span v-if="t.id === 'new' && pending > 0" class="admin-count" data-test="pending">{{ pending }}</span>
      </button>
    </div>

    <div class="admin-categories" role="group" aria-label="Catégorie">
      <button type="button" class="admin-category" data-category="all" :aria-pressed="category === null" :class="{ active: category === null }" @click="showCategory(null)">Toutes</button>
      <button
        v-for="c in FEEDBACK_CATEGORIES"
        :key="c.id"
        type="button"
        class="admin-category"
        :data-category="c.id"
        :aria-pressed="category === c.id"
        :class="{ active: category === c.id }"
        @click="showCategory(c.id)"
      >
        {{ c.label }}
      </button>
    </div>

    <Banner v-if="error" kind="error" class="list-error" data-test="error">{{ error }}</Banner>

    <ListSkeleton v-if="visible === null && !error" />
    <ul v-else-if="visible && visible.length > 0" class="admin-list" data-test="list">
      <li v-for="item in visible" :key="item.id" class="admin-item card" :data-category="item.category" :data-status="item.status">
        <header class="admin-item-head">
          <span class="admin-pill" :data-category="item.category">{{ categoryLabel(item.category) }}</span>
          <strong class="admin-author">{{ item.username }}</strong>
          <span v-if="item.status === 'validated'" class="admin-done"><Icon name="check" />Validé</span>
          <time class="admin-time" :datetime="item.createdAt">{{ timeAgo(item.createdAt, now) }}</time>
        </header>
        <p class="admin-message" data-test="message">{{ item.message }}</p>
        <details v-if="item.context && describeContext(item.context).length > 0" class="admin-context">
          <summary>Contexte</summary>
          <ul>
            <li v-for="line in describeContext(item.context)" :key="line">{{ line }}</li>
          </ul>
        </details>
        <footer class="admin-actions">
          <button v-if="item.status === 'new'" type="button" class="btn btn-small btn-primary" data-action="validate" :disabled="busy" @click="$emit('validate', item.id)">
            <Icon name="check" />Valider
          </button>
          <button type="button" class="btn btn-small" data-action="delete" @click="remove(item)"><Icon name="cross" />Supprimer</button>
        </footer>
      </li>
    </ul>
    <p v-else-if="visible && undoBars.length === 0" class="list-note list-empty" data-test="empty"><Icon name="scroll" />{{ emptyText }}</p>

    <p v-if="items && total > items.length" class="list-note" data-test="more">{{ items.length }} retours affichés sur {{ total }}.</p>

    <div v-if="undoBars.length > 0" class="admin-undo" role="status">
      <p v-for="item in undoBars" :key="item.id" class="admin-undo-bar" data-test="undo">
        <span>Supprimé · {{ item.username }}</span>
        <button type="button" class="btn btn-small" data-action="undo" @click="undo(item.id)">Annuler</button>
      </p>
    </div>
  </main>
</template>
