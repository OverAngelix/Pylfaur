<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue'
import { HERO_IDS, TALENTS, canUpgrade, talentStatus } from '@pylfaur/sim'
import { formatDuration } from '../format.ts'
import { HERO_INFO } from '../hero-info.ts'
import type { Profile } from '../profile-api.ts'
import Icon from '../ui/Icon.vue'

const props = defineProps<{ canEdit: boolean; canRaidOthers: boolean; username?: string; profile?: Profile | null; now?: Date }>()
const emit = defineEmits(['achievements', 'edit', 'raidOthers', 'workshop', 'journal', 'hero', 'settings', 'help', 'feedback', 'admin', 'logout'])

const clock = ref(new Date())
const timer = window.setInterval(() => { clock.value = new Date() }, 10000)
onScopeDispose(() => window.clearInterval(timer))
const formatNumber = (value: number) => value.toLocaleString('fr-FR')

// État de mon château : pas publié, protégé (avec le temps restant) ou exposé.
const castleStatus = computed(() => {
  const castle = props.profile?.castle
  if (props.profile === undefined || props.profile === null) return null
  if (!castle) return { kind: 'none', icon: 'castle', tag: 'Aucun', text: 'Tu n’as pas encore publié de château.', fill: 0 } as const
  const left = castle.shieldUntil === null ? 0 : Date.parse(castle.shieldUntil) - (props.now ?? clock.value).getTime()
  const fill = castle.treasureCap > 0 ? Math.min(1, castle.treasure / castle.treasureCap) : 0
  const treasure = `trésor du château : ${castle.treasure} / ${castle.treasureCap} or`
  if (left > 0) return { kind: 'shielded', icon: 'shield', tag: 'Protégé', remaining: formatDuration(left), text: `Ton château est protégé encore ${formatDuration(left)} · ${treasure}`, fill } as const
  return { kind: 'exposed', icon: 'swords', tag: 'Exposé', text: `Ton château est exposé · ${treasure}`, fill } as const
})

const newRaids = computed(() => props.profile?.newRaids ?? 0)
const newRaidsText = computed(() => (newRaids.value === 1 ? 'Un nouveau raid contre ton château !' : `${newRaids.value} nouveaux raids contre ton château !`))

const upgradable = computed(() => !!props.profile && canUpgrade(props.profile.level, props.profile.gold, props.profile.wood, props.profile.stone))
const workshopText = computed(() => {
  if (!props.profile) return 'Améliore ton château.'
  return upgradable.value ? `Ton château peut passer au niveau ${props.profile.level + 1} !` : `Niveau ${props.profile.level} : améliore ton château.`
})

const hero = computed(() => (props.profile ? HERO_INFO[props.profile.hero] : null))
const pending = computed(() => props.profile?.pendingFeedback ?? 0)
// Au moins un héros peut acheter un talent : un point isolé qui ne suffit à rien ne compte pas. La règle est celle de la simulation.
const canSpend = computed(() => {
  const heroes = props.profile?.heroes
  if (!heroes) return false
  return HERO_IDS.some((id) => TALENTS[id].some((node) => talentStatus(id, heroes[id].build, heroes[id].level, node.id) === 'available'))
})
const adminHint = computed(() => pending.value ? (pending.value === 1 ? 'Un retour à traiter.' : `${pending.value} retours à traiter.`) : 'Rien à traiter.')

const actions = computed(() => [
  { id: 'edit', label: 'Éditer mon château', icon: 'castle', hint: 'Pose murs et pièges.', disabled: !props.canEdit },
  { id: 'workshop', label: 'Atelier', icon: 'anvil', hint: workshopText.value, disabled: !props.profile },
  { id: 'hero', label: 'Mes héros', icon: 'hero', hint: hero.value ? (canSpend.value ? `${hero.value.name} · des points à dépenser` : hero.value.name) : 'Statistiques et compétences.', disabled: !props.profile },
  { id: 'journal', label: 'Journal des raids', icon: 'scroll', hint: newRaids.value ? newRaidsText.value : 'Raids subis et lancés.', disabled: false },
  { id: 'achievements', label: 'Succès', icon: 'trophy', hint: 'Progression et récompenses en or.', disabled: false },
] as const)
</script>

<template>
  <main class="screen menu themed">
    <header class="menu-bar">
      <button v-if="username || profile" type="button" class="menu-player" :disabled="!profile" title="Mes héros" @click="emit('hero')">
        <span class="menu-avatar" :data-hero="profile?.hero" aria-hidden="true">
          <img v-if="profile" :src="`/tokens/hero-${profile.hero}.webp`" alt="" />
          <Icon v-else name="user" />
        </span>
        <span v-if="username" class="menu-account">
          <strong class="menu-username">{{ username }}</strong>
          <small v-if="hero && profile" :title="hero.role">{{ hero.name }} · Niv. {{ profile.heroes[profile.hero].level }}</small>
        </span>
      </button>
      <div v-if="profile" class="menu-profile">
        <span class="menu-trophies" title="Tes trophées"><Icon name="trophy" />{{ formatNumber(profile.trophies) }}</span>
        <span class="menu-gold" title="Or en bourse"><Icon name="coin" />{{ formatNumber(profile.gold) }}<span class="visually-hidden"> or</span></span>
        <span class="menu-wood" title="Bois"><Icon name="wood" />{{ formatNumber(profile.wood) }}</span>
        <span class="menu-stone" title="Pierre"><Icon name="stone" />{{ formatNumber(profile.stone) }}</span>
      </div>
      <div class="menu-tools">
        <button v-if="profile?.isAdmin" type="button" data-action="admin" :title="'Retours des joueurs · ' + adminHint" @click="emit('admin')">
          <Icon name="scroll" /><span class="visually-hidden">Retours des joueurs · {{ adminHint }}</span>
          <span v-if="pending" class="menu-badge" data-test="admin-badge" aria-hidden="true">{{ pending > 9 ? '9+' : pending }}</span>
        </button>
        <button type="button" data-action="help" aria-label="Comment jouer" title="Comment jouer" @click="emit('help')"><Icon name="help" /></button>
        <button v-if="username" type="button" data-action="feedback" aria-label="Donner mon avis" title="Donner mon avis" @click="emit('feedback')"><Icon name="chat" /></button>
        <button type="button" data-action="settings" aria-label="Réglages" title="Réglages" @click="emit('settings')"><Icon name="gear" /></button>
        <button v-if="username" type="button" class="menu-logout" aria-label="Se déconnecter" title="Se déconnecter" @click="emit('logout')"><Icon name="logout" /></button>
      </div>
    </header>

    <div class="menu-body">
      <div class="menu-column">
        <div class="menu-brand">
          <svg class="menu-ornament" viewBox="0 0 220 50" aria-hidden="true">
            <path fill="var(--gold)" d="M0 13L85 17L100 32L78 25L86 24ZM220 13L135 17L120 32L142 25L134 24ZM58 25L92 32L104 41ZM162 25L128 32L116 41Z"/>
            <path fill-rule="evenodd" d="M110 0L129 20L110 48L91 20ZM110 7L97 20L110 38L123 20Z"/>
            <path d="M110 13L116 20L110 30L104 20Z"/>
          </svg>
          <h1 class="menu-title">Pylfaur</h1>
          <div class="menu-subtitle">Bâtis · Piège · Pille</div>
        </div>
        <nav class="menu-buttons" aria-label="Menu principal">
          <button type="button" class="menu-button menu-button-main" data-action="raid" :disabled="!canRaidOthers" @click="emit('raidOthers')">
            <Icon name="swords" /><span class="menu-button-label">Piller un château</span>
          </button>
          <button v-for="action in actions" :key="action.id" type="button" class="menu-button menu-row" :data-action="action.id"
            :disabled="action.disabled" :title="action.hint" @click="emit(action.id)">
            <Icon :name="action.icon" /><span class="menu-button-label">{{ action.label }}</span>
            <span class="visually-hidden menu-button-desc">{{ action.hint }}</span>
            <span v-if="action.id === 'workshop' && upgradable" class="menu-badge menu-star" aria-hidden="true"><Icon name="arrowUp" /></span>
            <span v-if="action.id === 'hero' && canSpend" class="menu-badge menu-star" data-test="talent-badge" aria-hidden="true"><Icon name="sparkle" /></span>
            <span v-if="action.id === 'journal' && newRaids" class="menu-badge" aria-hidden="true">{{ newRaids > 9 ? '9+' : newRaids }}</span>
          </button>
        </nav>
      </div>

      <button v-if="castleStatus && profile" type="button" class="menu-castle" :data-kind="castleStatus.kind" :disabled="!canEdit"
        :title="castleStatus.text + ' · Éditer mon château'" @click="emit('edit')">
        <svg viewBox="0 0 60 74" class="menu-shield" aria-hidden="true">
          <path fill="currentColor" d="M30 0L58 10V39L52 54L30 73L8 54L2 39V10Z"/>
          <path fill="#16151e" d="M30 5L54 13V38L48 52L30 67L12 52L6 38V13Z"/>
          <path fill="#802527" d="M30 9L51 15V37L46 49L30 63L14 49L9 37V15Z"/>
          <path fill="#481619" d="M30 9L51 15V37L46 49L30 63Z"/>
          <path fill="currentColor" d="M16 45V20H21V25H25V20H28V31H32V20H35V25H39V20H44V45H34V39L30 35L26 39V45Z"/>
        </svg>
        <strong>Mon château</strong><span class="menu-level">Niv. {{ profile.level }}</span>
        <span class="menu-state" aria-hidden="true">
          <Icon :name="castleStatus.icon" /><span class="menu-castle-tag">{{ castleStatus.tag }}</span>
          <span v-if="castleStatus.kind === 'shielded'">· {{ castleStatus.remaining }}</span>
        </span>
        <span class="visually-hidden">{{ castleStatus.text }}</span>
        <span v-if="profile.castle" class="menu-treasure" aria-hidden="true">
          Trésor <b><Icon name="coin" />{{ formatNumber(profile.castle.treasure) }} / {{ formatNumber(profile.castle.treasureCap) }}</b>
        </span>
        <span v-else class="menu-treasure">Construis ton premier château</span>
        <span class="menu-castle-meter" aria-hidden="true"><i :style="{ width: Math.round(castleStatus.fill * 100) + '%' }"></i></span>
      </button>
    </div>
  </main>
</template>
