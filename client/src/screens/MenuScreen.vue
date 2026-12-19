<script setup lang="ts">
import { computed } from 'vue'
import { HERO_IDS, TALENTS, canUpgrade, talentStatus } from '@pylfaur/sim'
import { formatDuration } from '../format.ts'
import { HERO_INFO } from '../hero-info.ts'
import type { Profile } from '../profile-api.ts'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

const props = defineProps<{ canEdit: boolean; canRaidOthers: boolean; username?: string; profile?: Profile | null; now?: Date }>()
defineEmits<{ achievements: []; edit: []; raidOthers: []; workshop: []; journal: []; hero: []; settings: []; help: []; feedback: []; admin: []; logout: [] }>()

const HERO_ICON = { sword: 'sword', archer: 'bow', mage: 'staff' } as const satisfies Record<string, IconName>

// État de mon château : pas publié, protégé (avec le temps restant) ou exposé.
const castleStatus = computed(() => {
  const castle = props.profile?.castle
  if (props.profile === undefined || props.profile === null) return null
  if (!castle) return { kind: 'none', icon: 'castle', tag: 'Aucun', text: 'Tu n’as pas encore publié de château.', fill: 0 } as const
  const left = castle.shieldUntil === null ? 0 : Date.parse(castle.shieldUntil) - (props.now ?? new Date()).getTime()
  const fill = castle.treasureCap > 0 ? Math.min(1, castle.treasure / castle.treasureCap) : 0
  const treasure = `trésor du château : ${castle.treasure} / ${castle.treasureCap} or`
  if (left > 0) return { kind: 'shielded', icon: 'shield', tag: 'Protégé', text: `Ton château est protégé encore ${formatDuration(left)} · ${treasure}`, fill } as const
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
</script>

<template>
  <main class="screen menu themed">
    <header class="menu-bar">
      <section v-if="username || profile" class="menu-player plate">
        <span class="menu-avatar" :data-hero="profile?.hero" aria-hidden="true">
          <Icon :name="profile ? HERO_ICON[profile.hero] : 'user'" />
        </span>
        <div v-if="username" class="menu-account">
          <strong class="menu-username">{{ username }}</strong>
          <span v-if="hero" class="menu-hero-name">{{ hero.name }} · {{ hero.role }}</span>
        </div>
        <p v-if="profile" class="menu-stats menu-profile">
          <span class="menu-trophies chip chip-trophy" title="Tes trophées"><Icon name="trophy" />{{ profile.trophies }}</span>
          <span class="menu-level chip" title="Le niveau de ton château : plus de salles, plus de défense, plus de trésor"><Icon name="castle" />Niv. {{ profile.level }}</span>
          <span class="menu-gold chip chip-gold" title="Ta bourse : l’or volé aux autres châteaux, à toi seul"><Icon name="coin" />{{ profile.gold }} or</span>
          <span class="menu-wood chip chip-wood" title="Bois : tes bûcherons en coupent, les raids gagnés en rapportent un peu"><Icon name="wood" />{{ profile.wood }}</span>
          <span class="menu-stone chip chip-stone" title="Pierre : tes mineurs en creusent, les raids gagnés en rapportent un peu"><Icon name="stone" />{{ profile.stone }}</span>
        </p>
      </section>
      <div class="menu-tools">
        <button type="button" class="menu-help btn btn-small btn-ghost" data-action="help" title="Comment jouer" aria-label="Comment jouer" @click="$emit('help')">
          <Icon name="help" />
        </button>
        <button v-if="username" type="button" class="menu-feedback btn btn-small btn-ghost" data-action="feedback" title="Donner mon avis" aria-label="Donner mon avis" @click="$emit('feedback')">
          <Icon name="chat" />
        </button>
        <button type="button" class="menu-settings btn btn-small btn-ghost" data-action="settings" title="Réglages" aria-label="Réglages" @click="$emit('settings')">
          <Icon name="gear" />
        </button>
        <button v-if="username" type="button" class="menu-logout btn btn-small btn-ghost" title="Se déconnecter" aria-label="Se déconnecter" @click="$emit('logout')">
          <Icon name="logout" />
        </button>
      </div>
    </header>

    <div class="menu-column">
      <div class="menu-header">
        <h1 class="menu-title">Pylfaur</h1>
        <p class="menu-subtitle">Bâtis · Piège · Pille</p>
      </div>

      <nav class="menu-buttons" aria-label="Menu principal">
        <button type="button" class="menu-button menu-button-main" data-action="raid" :disabled="!canRaidOthers" @click="$emit('raidOthers')">
          <span class="menu-button-icon"><Icon name="swords" /></span>
          <span class="menu-button-text">
            <span class="menu-button-label">Piller un château</span>
            <span class="menu-button-desc">Attaque le château d’un autre joueur et rapporte son or.</span>
          </span>
          <span class="menu-button-go" aria-hidden="true"><Icon name="chevron" /></span>
        </button>
        <button type="button" class="menu-button" data-action="edit" data-tone="acid" :disabled="!canEdit" @click="$emit('edit')">
          <span class="menu-button-icon"><Icon name="castle" /></span>
          <span class="menu-button-text">
            <span class="menu-button-label">Éditer mon château</span>
            <span class="menu-button-desc">Pose murs et pièges.</span>
          </span>
          <span class="menu-button-go" aria-hidden="true"><Icon name="chevron" /></span>
        </button>
        <button type="button" class="menu-button" data-action="workshop" data-tone="amber" :disabled="!profile" @click="$emit('workshop')">
          <span class="menu-button-icon"><Icon name="anvil" /></span>
          <span class="menu-button-text">
            <span class="menu-button-label">Atelier</span>
            <span class="menu-button-desc">{{ workshopText }}</span>
          </span>
          <span class="menu-button-go" aria-hidden="true"><Icon name="chevron" /></span>
          <span v-if="upgradable" class="menu-badge menu-badge-upgrade" aria-hidden="true"><Icon name="arrowUp" /></span>
        </button>
        <button type="button" class="menu-button" data-action="hero" data-tone="cyan" :disabled="!profile" @click="$emit('hero')">
          <span class="menu-button-icon"><Icon name="hero" /></span>
          <span class="menu-button-text">
            <span class="menu-button-label">Mes héros</span>
            <span class="menu-button-desc">{{ hero ? (canSpend ? `${hero.name} · des points à dépenser` : hero.name) : 'Statistiques et compétences.' }}</span>
          </span>
          <span class="menu-button-go" aria-hidden="true"><Icon name="chevron" /></span>
          <span v-if="canSpend" class="menu-badge menu-badge-talent" data-test="talent-badge" aria-hidden="true"><Icon name="sparkle" /></span>
        </button>
        <button type="button" class="menu-button" data-action="journal" data-tone="violet" @click="$emit('journal')">
          <span class="menu-button-icon"><Icon name="scroll" /></span>
          <span class="menu-button-text">
            <span class="menu-button-label">Journal des raids</span>
            <span class="menu-button-desc">{{ newRaids > 0 ? newRaidsText : 'Raids subis et lancés.' }}</span>
          </span>
          <span class="menu-button-go" aria-hidden="true"><Icon name="chevron" /></span>
          <span v-if="newRaids > 0" class="menu-badge" aria-hidden="true">{{ newRaids > 9 ? '9+' : newRaids }}</span>
        </button>
        <button type="button" class="menu-button" data-action="achievements" @click="$emit('achievements')">
          <span class="menu-button-icon"><Icon name="trophy" /></span>
          <span class="menu-button-text"><span class="menu-button-label">Succès</span><span class="menu-button-desc">Progression et récompenses en or.</span></span>
          <span class="menu-button-go"><Icon name="chevron" /></span>
        </button>
        <button v-if="profile?.isAdmin" type="button" class="menu-button" data-action="admin" data-tone="red" @click="$emit('admin')">
          <span class="menu-button-icon"><Icon name="chat" /></span>
          <span class="menu-button-text">
            <span class="menu-button-label">Retours des joueurs</span>
            <span class="menu-button-desc">{{ pending > 0 ? (pending === 1 ? 'Un retour à traiter.' : `${pending} retours à traiter.`) : 'Rien à traiter.' }}</span>
          </span>
          <span class="menu-button-go" aria-hidden="true"><Icon name="chevron" /></span>
          <span v-if="pending > 0" class="menu-badge" data-test="admin-badge" aria-hidden="true">{{ pending > 9 ? '9+' : pending }}</span>
        </button>
      </nav>

      <p
        v-if="castleStatus"
        class="menu-castle plate"
        :data-kind="castleStatus.kind"
        title="Le trésor du château est l’or que les autres peuvent te voler : il se reconstitue chaque heure"
      >
        <Icon :name="castleStatus.icon" />
        <span class="menu-castle-tag" aria-hidden="true">{{ castleStatus.tag }}</span>
        <span class="menu-castle-text">{{ castleStatus.text }}</span>
        <span class="menu-castle-meter" aria-hidden="true"><i :style="{ width: `${Math.round(castleStatus.fill * 100)}%` }"></i></span>
      </p>
    </div>
  </main>
</template>
