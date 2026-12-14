<script setup lang="ts">
import { computed } from 'vue'
import { canUpgrade } from '@pylfaur/sim'
import { formatDuration } from '../format.ts'
import { HERO_INFO } from '../hero-info.ts'
import type { Profile } from '../profile-api.ts'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

const props = defineProps<{ canEdit: boolean; canRaidOthers: boolean; username?: string; profile?: Profile | null; now?: Date }>()
defineEmits<{ edit: []; raidOthers: []; workshop: []; journal: []; hero: []; settings: []; help: []; logout: [] }>()

const HERO_ICON = { sword: 'sword', archer: 'bow', mage: 'staff' } as const satisfies Record<string, IconName>

// État de mon château : pas publié, protégé (avec le temps restant) ou exposé.
const castleStatus = computed(() => {
  const castle = props.profile?.castle
  if (props.profile === undefined || props.profile === null) return null
  if (!castle) return { kind: 'none', icon: 'castle', text: 'Tu n’as pas encore publié de château.' } as const
  const left = castle.shieldUntil === null ? 0 : Date.parse(castle.shieldUntil) - (props.now ?? new Date()).getTime()
  if (left > 0) return { kind: 'shielded', icon: 'shield', text: `Ton château est protégé encore ${formatDuration(left)} · trésor du château : ${castle.treasure} / ${castle.treasureCap} or` } as const
  return { kind: 'exposed', icon: 'swords', text: `Ton château est exposé · trésor du château : ${castle.treasure} / ${castle.treasureCap} or` } as const
})

const newRaids = computed(() => props.profile?.newRaids ?? 0)
const newRaidsText = computed(() => (newRaids.value === 1 ? 'Un nouveau raid contre ton château !' : `${newRaids.value} nouveaux raids contre ton château !`))

const upgradable = computed(() => !!props.profile && canUpgrade(props.profile.level, props.profile.gold, props.profile.materials))
const workshopText = computed(() => {
  if (!props.profile) return 'Améliore ton château.'
  return upgradable.value ? `Ton château peut passer au niveau ${props.profile.level + 1} !` : `Niveau ${props.profile.level} : améliore ton château.`
})

const hero = computed(() => (props.profile ? HERO_INFO[props.profile.hero] : null))
</script>

<template>
  <main class="screen menu themed">
    <div class="menu-shell">
      <header class="menu-header">
        <span class="menu-crest" aria-hidden="true"><Icon name="castle" /></span>
        <h1 class="menu-title">Pylfaur</h1>
        <p class="menu-subtitle">Construis ton château, pille celui des autres.</p>
      </header>

      <div class="menu-panel">
        <section v-if="username || profile" class="menu-player card">
          <div class="menu-who">
            <span class="menu-avatar" :data-hero="profile?.hero" aria-hidden="true">
              <Icon :name="profile ? HERO_ICON[profile.hero] : 'user'" />
            </span>
            <div v-if="username" class="menu-account">
              <strong class="menu-username">{{ username }}</strong>
              <span v-if="hero" class="menu-hero-name">{{ hero.name }} · {{ hero.role }}</span>
            </div>
            <div class="menu-tools">
              <button type="button" class="menu-help btn btn-small btn-ghost" data-action="help" title="Comment jouer" aria-label="Comment jouer" @click="$emit('help')">
                <Icon name="help" />
              </button>
              <button type="button" class="menu-settings btn btn-small btn-ghost" data-action="settings" title="Réglages" aria-label="Réglages" @click="$emit('settings')">
                <Icon name="gear" />
              </button>
              <button v-if="username" type="button" class="menu-logout btn btn-small btn-ghost" title="Se déconnecter" @click="$emit('logout')">
                <Icon name="logout" /><span class="menu-logout-text">Se déconnecter</span>
              </button>
            </div>
          </div>
          <div v-if="profile" class="menu-profile">
            <p class="menu-stats">
              <span class="menu-trophies chip chip-trophy" title="Tes trophées"><Icon name="trophy" />{{ profile.trophies }}</span>
              <span class="menu-level chip" title="Le niveau de ton château : plus de salles, plus de défense, plus de trésor"><Icon name="castle" />Niv. {{ profile.level }}</span>
              <span class="menu-gold chip chip-gold" title="Ta bourse : l’or volé aux autres châteaux, à toi seul"><Icon name="coin" />{{ profile.gold }} or</span>
              <span class="menu-materials chip chip-materials" title="Matériaux : ton château en produit chaque heure, les raids gagnés en rapportent"><Icon name="materials" />{{ profile.materials }}</span>
            </p>
            <p v-if="castleStatus" class="menu-castle" :data-kind="castleStatus.kind" title="Le trésor du château est l’or que les autres peuvent te voler : il se reconstitue chaque heure">
              <Icon :name="castleStatus.icon" /><span>{{ castleStatus.text }}</span>
            </p>
          </div>
        </section>

        <nav class="menu-buttons" aria-label="Menu principal">
          <button type="button" class="menu-button menu-button-main" data-action="raid" :disabled="!canRaidOthers" @click="$emit('raidOthers')">
            <span class="menu-button-icon"><Icon name="swords" /></span>
            <span class="menu-button-text">
              <span class="menu-button-label">Piller un château</span>
              <span class="menu-button-desc">Attaque le château d’un autre joueur et rapporte son or.</span>
            </span>
          </button>
          <button type="button" class="menu-button" data-action="edit" data-tone="green" :disabled="!canEdit" @click="$emit('edit')">
            <span class="menu-button-icon"><Icon name="castle" /></span>
            <span class="menu-button-text">
              <span class="menu-button-label">Éditer mon château</span>
              <span class="menu-button-desc">Pose murs et pièges.</span>
            </span>
          </button>
          <button type="button" class="menu-button" data-action="workshop" data-tone="green" :disabled="!profile" @click="$emit('workshop')">
            <span class="menu-button-icon"><Icon name="anvil" /></span>
            <span class="menu-button-text">
              <span class="menu-button-label">Atelier</span>
              <span class="menu-button-desc">{{ workshopText }}</span>
            </span>
            <span v-if="upgradable" class="menu-badge menu-badge-upgrade" aria-hidden="true"><Icon name="arrowUp" /></span>
          </button>
          <button type="button" class="menu-button" data-action="hero" data-tone="blue" :disabled="!profile" @click="$emit('hero')">
            <span class="menu-button-icon"><Icon name="hero" /></span>
            <span class="menu-button-text">
              <span class="menu-button-label">Mon héros</span>
              <span class="menu-button-desc">{{ hero ? hero.name : 'Choisis ta classe.' }}</span>
            </span>
          </button>
          <button type="button" class="menu-button" data-action="journal" data-tone="violet" @click="$emit('journal')">
            <span class="menu-button-icon"><Icon name="scroll" /></span>
            <span class="menu-button-text">
              <span class="menu-button-label">Journal des raids</span>
              <span class="menu-button-desc">{{ newRaids > 0 ? newRaidsText : 'Raids subis et lancés.' }}</span>
            </span>
            <span v-if="newRaids > 0" class="menu-badge" aria-hidden="true">{{ newRaids > 9 ? '9+' : newRaids }}</span>
          </button>
        </nav>
      </div>
    </div>
  </main>
</template>
