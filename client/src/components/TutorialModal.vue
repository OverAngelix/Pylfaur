<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  GUARDIANS, GUARDIAN_KINDS, HERO_AFFINITY, HERO_IDS, HEROES, MAX_LEVEL, RAID_MAX_SECONDS, levelDef, matchup, scaleDamage,
} from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import { HERO_INFO } from '../hero-info.ts'
import { GUARDIAN_LABEL } from '../scene/guardian-style.ts'
import { useSettings } from '../use-settings.ts'
import { keyLabel, SKILLS } from '../input/bindings.ts'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

// Tutoriel d'accueil : quelques pages à faire défiler. Les chiffres et les forces sont lus dans les règles du jeu.
const emit = defineEmits<{ close: [] }>()

const HERO_ICON: Record<HeroId, IconName> = { sword: 'sword', archer: 'bow', mage: 'staff' }
const PAGES = ['Bienvenue à Pylfaur', 'Les trois héros', 'Forces et faiblesses', 'Construis ton château', 'Publie et améliore'] as const

const page = ref(0)
const last = PAGES.length - 1
const go = (to: number) => {
  page.value = Math.max(0, Math.min(last, to))
}

const { settings } = useSettings()
const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
const minutes = `${Math.floor(RAID_MAX_SECONDS / 60)} min ${RAID_MAX_SECONDS % 60 || ''}`.trim()
const first = levelDef(1)
const top = levelDef(MAX_LEVEL)

const percent = (advantage: -1 | 1) => Math.abs(scaleDamage(100, advantage) - 100)
const bonus = percent(1)
const malus = percent(-1)

// Les gardiens que chaque héros domine, et ceux qui le dominent.
const matchups = computed(() =>
  HERO_IDS.map((id) => {
    const against = (wanted: -1 | 1) =>
      GUARDIAN_KINDS.filter((kind) => matchup(HERO_AFFINITY[id], GUARDIANS[kind].affinity) === wanted)
        .map((kind) => GUARDIAN_LABEL[kind].label)
        .join(', ')
    return { id, name: HERO_INFO[id].name, strong: against(1), weak: against(-1) }
  }),
)

// Glisser le doigt d'une page à l'autre ; un geste surtout vertical fait défiler le texte, pas les pages.
let startX = 0
let startY = 0
function down(event: PointerEvent): void {
  startX = event.clientX
  startY = event.clientY
}
function up(event: PointerEvent): void {
  const dx = event.clientX - startX
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(event.clientY - startY) * 1.5) go(page.value + (dx < 0 ? 1 : -1))
}

function key(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
  else if (event.key === 'ArrowRight') go(page.value + 1)
  else if (event.key === 'ArrowLeft') go(page.value - 1)
}
onMounted(() => window.addEventListener('keydown', key))
onBeforeUnmount(() => window.removeEventListener('keydown', key))
</script>

<template>
  <div class="tutorial themed" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
    <div class="tutorial-card card">
      <header class="tutorial-header">
        <span class="tutorial-count">{{ page + 1 }} / {{ PAGES.length }}</span>
        <button v-if="page < last" type="button" class="tutorial-skip" data-action="skip" @click="emit('close')">Passer</button>
      </header>
      <h2 id="tutorial-title" class="tutorial-title">{{ PAGES[page] }}</h2>

      <div :key="page" class="tutorial-page" :data-page="page" @pointerdown="down" @pointerup="up">
        <template v-if="page === 0">
          <span class="tutorial-emblem" aria-hidden="true"><Icon name="castle" /></span>
          <ul class="tutorial-list">
            <li><Icon name="castle" /><span><strong>Construis</strong> ton château piégé.</span></li>
            <li><Icon name="swords" /><span><strong>Pille</strong> ceux des autres : {{ minutes }} pour atteindre le trésor.</span></li>
            <li><Icon name="shield" /><span><strong>Défends</strong> : les autres t’attaquent même quand tu n’es pas là.</span></li>
            <li><Icon name="scroll" /><span>Le <strong>journal des raids</strong> te permet de les revoir.</span></li>
          </ul>
        </template>

        <template v-else-if="page === 1">
          <ul class="tutorial-heroes">
            <li v-for="id in HERO_IDS" :key="id" :data-hero="id">
              <span class="tutorial-hero-icon" aria-hidden="true"><img :src="`/portraits/${id}.webp`" alt="" width="56" height="72" loading="lazy" decoding="async" /></span>
              <span>
                <strong>{{ HERO_INFO[id].name }}</strong> · {{ HERO_INFO[id].role }} · {{ HEROES[id].maxHp }} PV
                <span class="tutorial-sub">{{ HERO_INFO[id].skills.map((s) => s.name).join(', ') }}</span>
              </span>
            </li>
          </ul>
          <p class="tutorial-note">
            <template v-if="touch">Joystick pour bouger, bouton rouge pour frapper, trois boutons pour les pouvoirs.</template>
            <template v-else>ZQSD ou les flèches pour bouger, {{ keyLabel(settings.bindings, 'attack') }} pour frapper, {{ SKILLS.map(action => keyLabel(settings.bindings, action)).join(' / ') }} pour les pouvoirs.</template>
            Tu choisis ton héros avant de lancer un raid. Dans « Mes héros », tu peux équiper ses compétences et définir ton héros par défaut.
          </p>
        </template>

        <template v-else-if="page === 2">
          <ul class="tutorial-matchups">
            <li v-for="m in matchups" :key="m.id" :data-hero="m.id">
              <strong><Icon :name="HERO_ICON[m.id]" />{{ m.name }}</strong>
              <span class="tutorial-strong">Fort contre : {{ m.strong }}</span>
              <span class="tutorial-weak">Faible contre : {{ m.weak }}</span>
            </li>
          </ul>
          <p class="tutorial-note">
            Fort : +{{ bonus }}&nbsp;% de dégâts (chiffres dorés). Faible : −{{ malus }}&nbsp;% (chiffres gris). Les gardiens frappent avec la même règle.
          </p>
        </template>

        <template v-else-if="page === 3">
          <ol class="tutorial-steps">
            <li><strong>Place tes salles</strong><span>{{ first.rooms }} au début, jusqu’à {{ top.rooms }}.</span></li>
            <li><strong>Ajoute pièges et gardiens</strong><span>Chacun coûte des points : {{ first.budget }} au début.</span></li>
            <li><strong>Pose le trésor</strong><span>Loin du départ, et garde le chemin qui y mène.</span></li>
          </ol>
          <p class="tutorial-note">Aucun gardien ne peut être posé juste à côté du départ.</p>
        </template>

        <template v-else>
          <ol class="tutorial-steps">
            <li><strong>Teste ton château</strong><span>Tu dois le gagner toi-même : pas de piège impossible.</span></li>
            <li><strong>Publie-le</strong><span>Les autres peuvent alors le piller, et toi gagner des trophées en résistant.</span></li>
            <li><strong>Monte de niveau à l’Atelier</strong><span>Avec l’or et les matériaux : plus de salles, plus de points, de nouveaux pièges.</span></li>
          </ol>
        </template>
      </div>

      <div class="tutorial-dots">
        <button
          v-for="(title, i) in PAGES"
          :key="title"
          type="button"
          class="tutorial-dot"
          :aria-label="`Page ${i + 1} : ${title}`"
          :aria-current="i === page ? 'step' : undefined"
          @click="go(i)"
        ></button>
      </div>
      <footer class="tutorial-actions">
        <button type="button" class="btn btn-ghost" data-action="previous" :disabled="page === 0" @click="go(page - 1)">Précédent</button>
        <button v-if="page < last" type="button" class="btn btn-primary" data-action="next" @click="go(page + 1)">Suivant</button>
        <button v-else type="button" class="btn btn-primary" data-action="done" @click="emit('close')">C’est parti !</button>
      </footer>
    </div>
  </div>
</template>
