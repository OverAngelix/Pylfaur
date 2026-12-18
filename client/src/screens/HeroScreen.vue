<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { HERO_IDS, HEROES, MAX_HERO_LEVEL, TALENTS, UNIT, applyBuild, skillOptions } from '@pylfaur/sim'
import type { HeroId, SlotIndex } from '@pylfaur/sim'
import type { HeroState } from '../profile-api.ts'
import { HERO_INFO, skillInfo, skillSeconds, speedInTiles } from '../hero-info.ts'
import { isTouchPrimary } from '../input/pointer.ts'
import Banner from '../components/Banner.vue'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

// `hero` : héros actuellement choisi. Choisir un autre l'enregistre tout de suite (le parent s'en charge).
const props = defineProps<{ hero: HeroId; progress: Record<HeroId, HeroState>; busy?: boolean; error?: string }>()
const emit = defineEmits<{ select: [hero: HeroId]; talents: [hero: HeroId]; equip: [hero: HeroId, slots: [number, number, number]]; back: [] }>()

const effectiveHeroes = computed(() => ({
  sword: applyBuild(HEROES.sword, props.progress.sword.build),
  archer: applyBuild(HEROES.archer, props.progress.archer.build),
  mage: applyBuild(HEROES.mage, props.progress.mage.build),
}))
const rangeFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 })
function cells(distance: number): string {
  const count = distance / UNIT
  return rangeFormat.format(count) + (count < 2 ? ' case' : ' cases')
}

const touch = isTouchPrimary()
const SLOT_LIST: readonly SlotIndex[] = [0, 1, 2]

// Les compétences équipées de ce héros, une par emplacement.
function equippedList(id: HeroId) {
  return SLOT_LIST.map((slot) => {
    const skill = skillOptions(id, slot)[props.progress[id].build.slots[slot]] ?? skillOptions(id, slot)[0]!
    const info = skillInfo(id, skill.id)
    return { slot, skill, info, seconds: skillSeconds(skill.cooldown) }
  })
}

// Le choix d'une compétence pour un emplacement : la fenêtre liste les trois, équipée, prête à équiper, à débloquer dans l'arbre, ou pas encore là.
const picker = ref<{ hero: HeroId; slot: SlotIndex } | null>(null)
// Échap ferme la fenêtre de choix.
function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape' && picker.value) {
    event.preventDefault()
    picker.value = null
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
type ChoiceState = 'equipped' | 'ready' | 'locked' | 'soon'
interface Choice {
  option: number
  name: string
  description: string
  icon: IconName
  state: ChoiceState
}

function choices(id: HeroId, slot: SlotIndex): Choice[] {
  const build = props.progress[id].build
  return [0, 1, 2].map((option): Choice => {
    const skill = skillOptions(id, slot)[option]
    const unlock = TALENTS[id].find((node) => node.unlock?.slot === slot && node.unlock.option === option)
    const info = skill ? skillInfo(id, skill.id) : undefined
    const name = info?.name ?? unlock?.name ?? '—'
    const description = info?.description ?? unlock?.text ?? ''
    if (!skill) return { option, name, description, icon: 'lock', state: 'soon' }
    const icon = info?.icon ?? 'sparkle'
    if (build.slots[slot] === option) return { option, name, description, icon, state: 'equipped' }
    const owned = option === 0 || (!!unlock && build.talents.includes(unlock.id))
    return { option, name, description, icon, state: owned ? 'ready' : 'locked' }
  })
}

function choose(option: number): void {
  const open = picker.value
  if (!open) return
  const slots = [...props.progress[open.hero].build.slots] as [number, number, number]
  slots[open.slot] = option
  emit('equip', open.hero, slots)
  picker.value = null
}

function unlockInTree(): void {
  const open = picker.value
  picker.value = null
  if (open) emit('talents', open.hero)
}

// La barre d'expérience d'un héros : avancée dans son niveau, et pourquoi il ne monte plus quand le château le retient.
const percent = (p: HeroState): number => (p.xpForNext > 0 ? Math.round((p.xpInLevel / p.xpForNext) * 100) : 100)
const barText = (p: HeroState): string => (p.level >= MAX_HERO_LEVEL ? 'Niveau maximum' : `${p.xpInLevel} / ${p.xpForNext} XP`)
const held = (p: HeroState): boolean => p.level >= p.cap && p.cap < MAX_HERO_LEVEL
// Points d'arbre pas encore dépensés.
const free = (p: HeroState): number => p.points.total - p.points.spent
</script>

<template>
  <main class="screen list-screen hero-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Mon héros</h2>
      <span></span>
    </header>

    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>

    <ul class="hero-cards">
      <li v-for="id in HERO_IDS" :key="id" class="hero-card" :class="{ 'hero-card-chosen': id === hero }" :data-hero="id" :data-chosen="id === hero">
        <button type="button" class="hero-select" :disabled="busy" :aria-label="`Choisir ${HERO_INFO[id].name}`" @click="$emit('select', id)">
          <span class="hero-figure" aria-hidden="true">
            <img class="hero-portrait" :src="`/portraits/${id}.webp`" alt="" width="560" height="720" loading="lazy" decoding="async" />
          </span>
          <span v-if="id === hero" class="hero-chosen-mark"><Icon name="check" />choisi</span>
          <span v-else class="hero-choose-mark">Choisir</span>
          <span class="hero-head">
            <span class="hero-card-title">
              <span class="hero-name">{{ HERO_INFO[id].name }}</span>
              <span class="hero-role">{{ HERO_INFO[id].role }}</span>
            </span>
            <span class="hero-stats">
              <span class="chip chip-hp"><Icon name="heart" />{{ effectiveHeroes[id].maxHp }} PV</span>
              <span class="chip chip-speed"><Icon name="bolt" />{{ speedInTiles(effectiveHeroes[id].speed) }} cases/s</span>
              <span v-if="id !== 'sword'" class="chip chip-range"><Icon name="fit" />Portée {{ cells(effectiveHeroes[id].attack.range) }}</span>
              <span v-if="effectiveHeroes[id].attack.splash" class="chip chip-range chip-impact"><Icon name="sparkle" />Rayon d’impact {{ cells(effectiveHeroes[id].attack.splash) }}</span>
            </span>
            <span class="hero-xp" :data-blocked="progress[id].blocked" data-test="xp">
              <span class="hero-level" data-test="level">Niveau {{ progress[id].level }}</span>
              <span
                class="hero-xp-bar"
                role="progressbar"
                :aria-label="`Expérience de ${HERO_INFO[id].name}`"
                :aria-valuenow="progress[id].xpInLevel"
                aria-valuemin="0"
                :aria-valuemax="progress[id].xpForNext"
              >
                <i :style="{ width: `${percent(progress[id])}%` }"></i>
              </span>
              <span class="hero-xp-text" data-test="xp-text">{{ barText(progress[id]) }}</span>
            </span>
          </span>
        </button>

        <div class="hero-body">
          <p v-if="held(progress[id])" class="hero-xp-note" data-test="held">Niveau maximal du château ({{ progress[id].cap }}) : améliore-le à l’Atelier pour monter.</p>
          <p class="hero-attack">
            <Icon name="swords" />
            <span>{{ HERO_INFO[id].attack }}</span>
          </p>
          <p class="hero-triangle">Fort contre : {{ HERO_INFO[HERO_INFO[id].strongAgainst].name }}</p>
        </div>

        <div class="hero-slots" role="group" :aria-label="`Compétences de ${HERO_INFO[id].name}`">
          <p class="hero-section" aria-hidden="true">Compétences <span>{{ touch ? 'Touche' : 'Clique' }} pour changer</span></p>
          <button
            v-for="e in equippedList(id)"
            :key="e.slot"
            type="button"
            class="hero-slot"
            :data-hero="id"
            :data-slot="e.slot + 1"
            :disabled="busy"
            :title="e.info?.description"
            :aria-label="`Changer la compétence ${e.slot + 1} : ${e.info?.name}. ${e.info?.description ?? ''}`"
            @click="picker = { hero: id, slot: e.slot }"
          >
            <span class="hero-skill-icon" aria-hidden="true"><Icon :name="e.info?.icon ?? 'sparkle'" /></span>
            <strong class="hero-slot-name">{{ e.info?.name }}</strong>
            <span class="hero-slot-cooldown">{{ e.seconds }} s</span>
          </button>
        </div>

        <button type="button" class="btn hero-talents" :data-hero="id" data-action="talents" @click="$emit('talents', id)">
          <Icon name="sparkle" />Arbre de talents
          <span v-if="free(progress[id]) > 0" class="hero-points" data-test="free-points">{{ free(progress[id]) }} point{{ free(progress[id]) > 1 ? 's' : '' }} à dépenser</span>
        </button>
      </li>
    </ul>

    <div v-if="picker" class="hero-picker" role="dialog" aria-modal="true" aria-labelledby="hero-picker-title" data-test="picker" @click.self="picker = null">
      <div class="hero-picker-card card" :data-hero="picker.hero">
        <h3 id="hero-picker-title">{{ HERO_INFO[picker.hero].name }} · compétence {{ picker.slot + 1 }}</h3>
        <ul class="hero-picker-list">
          <li v-for="c in choices(picker.hero, picker.slot)" :key="c.option" class="hero-choice" :data-state="c.state" :data-option="c.option">
            <span class="hero-skill-icon" aria-hidden="true"><Icon :name="c.icon" /></span>
            <span class="hero-choice-text"><strong>{{ c.name }}</strong><span>{{ c.description }}</span></span>
            <span class="hero-choice-action">
              <span v-if="c.state === 'equipped'" class="hero-choice-mark" data-test="equipped"><Icon name="check" />Équipée</span>
              <button v-else-if="c.state === 'ready'" type="button" class="btn btn-small" data-action="equip" @click="choose(c.option)">Équiper</button>
              <button v-else-if="c.state === 'locked'" type="button" class="btn btn-small" data-action="unlock" @click="unlockInTree">À débloquer dans l’arbre</button>
              <span v-else class="hero-choice-soon" data-test="soon">Bientôt</span>
            </span>
          </li>
        </ul>
        <button type="button" class="btn" data-action="close" @click="picker = null">Fermer</button>
      </div>
    </div>
  </main>
</template>
