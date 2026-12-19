<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { HEROES, TALENTS, TALENT_HUB, TALENT_ROOTS, refundCostOf, refundTalent, talentNode, talentStatus } from '@pylfaur/sim'
import type { HeroId, TalentStatus } from '@pylfaur/sim'
import { HERO_INFO } from '../hero-info.ts'
import { isTouchPrimary } from '../input/pointer.ts'
import type { HeroState } from '../profile-api.ts'
import { talentLayout, talentLinks, treeBounds } from '../talent-layout.ts'
import type { Point } from '../talent-layout.ts'
import { describe, HERO_EMBLEM, isDormant, skillName, STATUS_LABEL } from '../talent-text.ts'
import { DRAG_THRESHOLD, LABEL_PX, fitView, keepInside as keepInsideView, labelVisible, panBy, pinch, zoomAt } from '../talent-view.ts'
import type { View } from '../talent-view.ts'
import Banner from '../components/Banner.vue'
import Icon from '../ui/Icon.vue'

// L'arbre de talents d'un héros, en sphérier : un réseau de nœuds reliés par des chemins qui s'allument à mesure qu'on les parcourt. On
// touche un nœud pour le voir, on l'achète s'il touche un nœud déjà acquis. Se déplace au doigt ou à la souris, se zoome (molette, pincement).
// L'état vient du serveur (`state`) ; chaque action est une demande dont le parent s'occupe (`buy`, `equip`, `reset`).
const props = defineProps<{ hero: HeroId; state: HeroState; gold: number; busy?: boolean; error?: string }>()
const emit = defineEmits<{ back: []; buy: [id: string]; refund: [id: string]; equip: [slots: [number, number, number]]; reset: [] }>()

type Status = TalentStatus | 'root'

const touch = isTouchPrimary()
const layout = computed(() => talentLayout(props.hero))
const links = computed(() => talentLinks(props.hero))
const info = computed(() => HERO_INFO[props.hero])
const available = computed(() => props.state.points.total - props.state.points.spent)
const owned = computed(() => new Set([...TALENT_ROOTS, ...props.state.build.talents]))

const statusOf = (id: string): Status =>
  TALENT_ROOTS.includes(id) ? 'root' : (talentStatus(props.hero, props.state.build, props.state.level, id) as TalentStatus)

const nodes = computed(() =>
  [...layout.value.points].map(([id, at]) => ({ id, at, status: statusOf(id), kind: kindOf(id) })),
)
type Kind = 'hub' | 'base' | 'skill' | 'key' | 'notable' | 'small'
// Nature du dessin d'un nœud : le moyeu, les compétences de base, puis les quatre types de nœuds.
function kindOf(id: string): Kind {
  if (id === TALENT_HUB) return 'hub'
  if (TALENT_ROOTS.includes(id)) return 'base'
  return (talentNode(props.hero, id) as { kind: Kind }).kind
}
// Les compétences sont les plus grosses ; un petit bonus est le plus petit.
const RADIUS: Record<Kind, number> = { hub: 52, base: 48, skill: 42, key: 29, notable: 22, small: 13 }

const octagon = (r: number): string => {
  const k = Math.round(r * 41.4) / 100
  return `M${-k} ${-r}H${k}L${r} ${-k}V${k}L${k} ${r}H${-k}L${-r} ${k}V${-k}Z`
}
const hexagon = (r: number): string =>
  `M${[0, 1, 2, 3, 4, 5].map((i) => `${Math.round(Math.cos(((i * 60 - 30) * Math.PI) / 180) * r * 10) / 10} ${Math.round(Math.sin(((i * 60 - 30) * Math.PI) / 180) * r * 10) / 10}`).join('L')}Z`
const star = (r: number): string =>
  `M${Array.from({ length: 8 }, (_, i) => {
    const rr = i % 2 ? r * 0.7 : r
    return `${Math.round(Math.cos(((i * 45 - 90) * Math.PI) / 180) * rr * 10) / 10} ${Math.round(Math.sin(((i * 45 - 90) * Math.PI) / 180) * rr * 10) / 10}`
  }).join('L')}Z`
// Forme selon la nature : octogone (bonus, bases, moyeu), hexagone (notables, compétences), étoile (clés de voûte).
const shape = (kind: Kind, r: number): string => (kind === 'notable' || kind === 'skill' ? hexagon(r) : kind === 'key' ? star(r) : octagon(r))
const RINGS = [260, 540, 820, 1100, 1380].map(octagon)
const SPOKES = Array.from({ length: 12 }, (_, i) => ({ x: Math.cos((i * 30 * Math.PI) / 180) * 1500, y: Math.sin((i * 30 * Math.PI) / 180) * 1500 }))

// Un chemin est allumé quand ses deux bouts sont acquis ; pointillé quand il mène à un nœud qu'on peut acheter.
function linkClass(a: string, b: string): string {
  if (owned.value.has(a) && owned.value.has(b)) return 'lit'
  const reachable = (owned.value.has(a) && statusOf(b) === 'available') || (owned.value.has(b) && statusOf(a) === 'available')
  return reachable ? 'reach' : ''
}

// --- Filtre : n'allumer qu'une compétence ----------------------------------------------------------------------------------------
// Un arbre de 117 nœuds se lit mal d'un bloc : un bouton par compétence (et un pour les bonus généraux) éteint tout le reste.
const filter = ref<string | null>(null)
const filters = computed(() => {
  const arms = [0, 1, 2].flatMap((arm) => {
    const unlocks = TALENTS[props.hero].filter((node) => node.unlock?.slot === arm).sort((a, b) => (a.unlock?.option ?? 0) - (b.unlock?.option ?? 0))
    const base = HEROES[props.hero].skills[arm]!.id
    return [base, ...unlocks.map((node) => node.skill)].map((id) => ({ id, name: skillName(props.hero, id), arm }))
  })
  return [...arms, { id: 'gen', name: 'Bonus généraux', arm: -1 }]
})
// À quelle compétence appartient ce nœud : sa propre compétence, ou celle de base du bras pour une racine.
function skillOf(id: string): string | null {
  if (id === TALENT_HUB) return null
  const root = /^s([1-3])$/.exec(id)
  if (root) return HEROES[props.hero].skills[Number(root[1]) - 1]!.id
  return talentNode(props.hero, id)?.skill ?? null
}
const dimmed = (id: string): boolean => !!filter.value && skillOf(id) !== null && skillOf(id) !== filter.value
const toggleFilter = (id: string): void => {
  filter.value = filter.value === id ? null : id
}

// --- Sélection et panneau -------------------------------------------------------------------------------------------------------
const selected = ref<string | null>(null)
const select = (id: string) => {
  if (!moved.value) selected.value = id
}
const detail = computed(() => (selected.value ? describe(props.hero, selected.value) : undefined))
const selectedNode = computed(() => (selected.value ? talentNode(props.hero, selected.value) : undefined))
const selectedStatus = computed<Status | undefined>(() => (selected.value ? statusOf(selected.value) : undefined))
const cost = computed(() => selectedNode.value?.cost ?? 0)
const missing = computed(() => Math.max(0, cost.value - available.value))

// Pourquoi on ne peut pas (encore) acheter ce nœud, dit simplement.
const reason = computed(() => {
  switch (selectedStatus.value) {
    case 'poor': return `Il te manque ${missing.value} point${missing.value > 1 ? 's' : ''} : monte ton héros de niveau.`
    case 'locked': return 'Relie-le d’abord à un nœud que tu as déjà.'
    case 'sealed': return 'Cette compétence arrive bientôt.'
    default: return null
  }
})

// Équiper : la compétence d'un emplacement est celle du nœud choisi (la base ou une compétence débloquée).
const equippable = computed<{ slot: number; option: number } | null>(() => {
  const id = selected.value
  if (!id) return null
  if (/^s[1-3]$/.test(id)) return { slot: Number(id.slice(1)) - 1, option: 0 }
  const unlock = selectedNode.value?.unlock
  return unlock && selectedStatus.value === 'owned' ? { slot: unlock.slot, option: unlock.option } : null
})
// Un bonus de compétence dort tant qu'une autre compétence occupe son emplacement.
const dormant = computed(() => !!selectedNode.value && isDormant(props.hero, props.state.build, selectedNode.value))
const equipped = computed(() => !!equippable.value && props.state.build.slots[equippable.value.slot] === equippable.value.option)
function equip(): void {
  const target = equippable.value
  if (!target) return
  const slots = [...props.state.build.slots] as [number, number, number]
  slots[target.slot] = target.option
  emit('equip', slots)
}

// Rembourser un nœud acquis : permis tant qu'aucun autre nœud acquis n'en dépend, contre un peu d'or.
const refund = computed(() => {
  const id = selected.value
  if (!id || !selectedNode.value || selectedStatus.value !== 'owned') return null
  const result = refundTalent(props.hero, props.state.build, id)
  const cost = refundCostOf(props.hero, id)
  if (!result.ok) return { cost, blocked: 'Rembourse d’abord les talents qui en dépendent.' }
  if (props.gold < cost) return { cost, blocked: `Il te manque ${cost - props.gold} or.` }
  return { cost, blocked: null }
})

// --- Remise à zéro ---------------------------------------------------------------------------------------------------------------
const confirming = ref(false)
const poorForReset = computed(() => props.gold < props.state.respecCost)
function askReset(): void {
  confirming.value = true
}
function confirmReset(): void {
  confirming.value = false
  emit('reset')
}

// --- Déplacement et zoom ---------------------------------------------------------------------------------------------------------
const stage = ref<HTMLElement | null>(null)
const view = ref<View>({ x: 400, y: 330, k: 0.7 })
const moved = ref(false)
const pointers = new Map<number, Point>()
let dragStart: Point | null = null
let size = { width: 800, height: 660 }

function measure(): void {
  size = { width: stage.value?.clientWidth || 800, height: stage.value?.clientHeight || 660 }
}
// On ouvre sur le centre de l'arbre (le reste se découvre en se déplaçant) ; « Tout voir » montre l'arbre entier.
const FOCUS_RADIUS = 620
function recenter(all = false): void {
  measure()
  view.value = fitView(size.width, size.height, all ? layout.value.radius : Math.min(FOCUS_RADIUS, layout.value.radius))
}
const onResize = (): void => recenter()
const keepInside = (v: View, width: number, height: number): View => keepInsideView(v, width, height, treeBounds(layout.value))
const local = (e: PointerEvent | WheelEvent): Point => {
  const rect = stage.value?.getBoundingClientRect()
  return { x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) }
}

function down(e: PointerEvent): void {
  pointers.set(e.pointerId, local(e))
  if (pointers.size === 1) {
    dragStart = local(e)
    moved.value = false
  }
}
function move(e: PointerEvent): void {
  const before = pointers.get(e.pointerId)
  if (!before) return
  const now = local(e)
  if (pointers.size === 1) {
    if (!moved.value && dragStart && Math.hypot(now.x - dragStart.x, now.y - dragStart.y) < DRAG_THRESHOLD) return
    if (!moved.value) {
      moved.value = true
      stage.value?.setPointerCapture?.(e.pointerId)
    }
    view.value = keepInside(panBy(view.value, now.x - before.x, now.y - before.y), size.width, size.height)
  } else if (pointers.size === 2) {
    moved.value = true
    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1] as Point
    view.value = keepInside(pinch([before, other], [now, other], view.value), size.width, size.height)
  }
  pointers.set(e.pointerId, now)
}
function up(e: PointerEvent): void {
  pointers.delete(e.pointerId)
  // Le clic qui suit un glissement ne doit pas sélectionner : on le laisse passer avant de rendre la main.
  if (pointers.size === 0) setTimeout(() => (moved.value = false), 0)
}
function wheel(e: WheelEvent): void {
  e.preventDefault()
  const at = local(e)
  view.value = keepInside(zoomAt(view.value, e.deltaY < 0 ? 1.12 : 1 / 1.12, at.x, at.y), size.width, size.height)
}
const zoomButton = (factor: number) => (view.value = keepInside(zoomAt(view.value, factor, size.width / 2, size.height / 2), size.width, size.height))

// Échap ferme la confirmation de remise à zéro (sinon, il revient à « Mon héros », voir App.vue).
function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape' && confirming.value) {
    event.preventDefault()
    confirming.value = false
  }
}

onMounted(() => {
  recenter()
  stage.value?.addEventListener('wheel', wheel, { passive: false })
  window.addEventListener('resize', onResize)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  stage.value?.removeEventListener('wheel', wheel)
  window.removeEventListener('resize', onResize)
})
// Après un achat ou une remise à zéro, le nœud choisi reste choisi : le panneau montre son nouvel état.
watch(() => props.hero, () => {
  selected.value = null
  filter.value = null
  recenter()
})
</script>

<template>
  <main class="screen talent-screen themed" :data-hero="hero">
    <header class="talent-bar">
      <button type="button" class="panel-back" data-action="back" @click="emit('back')"><Icon name="back" />Héros</button>
      <h2 class="talent-title">Talents · {{ info.name }}</h2>
      <p class="talent-chips">
        <span class="chip" data-test="level">Niveau <b>{{ state.level }}</b></span>
        <span class="chip" data-test="points" title="Points à dépenser / points gagnés (2 par niveau)">Points <b>{{ available }}</b> / {{ state.points.total }}</span>
        <button
          type="button"
          class="btn btn-small"
          data-action="reset"
          :disabled="busy || state.respecCost === 0"
          :title="state.respecCost === 0 ? 'Rien à remettre à zéro' : `Rendre tous tes points : ${state.respecCost} or`"
          @click="askReset"
        >
          <Icon name="undo" />Réinitialiser
        </button>
      </p>
    </header>

    <Banner v-if="error" kind="error" class="talent-banner" data-test="error">{{ error }}</Banner>

    <div class="talent-filters" role="group" aria-label="Allumer une compétence" data-test="filters">
      <span class="talent-filters-label">Allumer :</span>
      <button
        v-for="f in filters"
        :key="f.id"
        type="button"
        class="talent-filter"
        :data-skill="f.id"
        :data-arm="f.arm"
        :aria-pressed="filter === f.id"
        @click="toggleFilter(f.id)"
      >
        {{ f.name }}
      </button>
    </div>

    <div class="talent-main">
      <section ref="stage" class="talent-stage" data-test="stage" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
        <svg class="talent-tree" role="group" :aria-label="`Arbre de talents : ${info.name}`">
          <g :transform="`translate(${view.x} ${view.y}) scale(${view.k})`">
            <path v-for="ring in RINGS" :key="ring" :d="ring" class="talent-ring" />
            <line v-for="(spoke, i) in SPOKES" :key="i" x1="0" y1="0" :x2="spoke.x" :y2="spoke.y" class="talent-spoke" />
            <g class="talent-links">
              <template v-for="link in links" :key="`${link.a}-${link.b}`">
                <path :d="link.d" class="talent-link" :class="[linkClass(link.a, link.b), { dim: dimmed(link.a) && dimmed(link.b) }]" data-test="link" />
                <path v-if="linkClass(link.a, link.b) === 'lit'" :d="link.d" class="talent-link talent-flow" />
              </template>
            </g>
            <g
              v-for="n in nodes"
              :key="n.id"
              class="talent-node"
              :class="[`kind-${n.kind}`, { selected: n.id === selected, dim: dimmed(n.id) }]"
              :data-id="n.id"
              :data-status="n.status"
              :transform="`translate(${n.at.x} ${n.at.y})`"
              role="button"
              tabindex="0"
              :aria-label="`${describe(hero, n.id)?.title} : ${STATUS_LABEL[n.status]}`"
              @click="select(n.id)"
              @keydown.enter.prevent="select(n.id)"
              @keydown.space.prevent="select(n.id)"
            >
              <path :d="octagon(RADIUS[n.kind] + 16)" class="talent-hit" />
              <path :d="shape(n.kind, RADIUS[n.kind] + 7)" class="talent-select" />
              <path :d="shape(n.kind, RADIUS[n.kind])" class="talent-body" />
              <path v-if="n.kind !== 'hub'" :d="shape(n.kind, RADIUS[n.kind] * 0.62)" class="talent-inner" />
              <g v-if="n.kind === 'hub'" :transform="`translate(${-RADIUS.hub * 0.7} ${-RADIUS.hub * 0.7})`" data-test="emblem" :data-icon="HERO_EMBLEM[hero]">
                <Icon :name="HERO_EMBLEM[hero]" class="talent-icon" :width="RADIUS.hub * 1.4" :height="RADIUS.hub * 1.4" />
              </g>
              <g v-else-if="describe(hero, n.id)" :transform="`translate(${-RADIUS[n.kind] * 0.55} ${-RADIUS[n.kind] * 0.55})`">
                <Icon :name="describe(hero, n.id)!.icon" class="talent-icon" :width="RADIUS[n.kind] * 1.1" :height="RADIUS[n.kind] * 1.1" />
              </g>
              <g v-if="labelVisible(n.kind, view.k, n.id === selected)" :transform="`translate(0 ${RADIUS[n.kind]})`">
                <text class="talent-label" :transform="`scale(${1 / view.k})`" :y="LABEL_PX[n.kind] + 6" :style="{ fontSize: `${LABEL_PX[n.kind]}px` }">{{ describe(hero, n.id)?.title }}</text>
              </g>
            </g>
          </g>
        </svg>

        <div class="talent-zoom" role="group" aria-label="Zoom">
          <button type="button" class="btn btn-small" data-action="zoom-in" aria-label="Zoom avant" @click="zoomButton(1.25)">+</button>
          <button type="button" class="btn btn-small" data-action="zoom-out" aria-label="Zoom arrière" @click="zoomButton(1 / 1.25)">−</button>
          <button type="button" class="btn btn-small" data-action="fit" aria-label="Tout voir" @click="recenter(true)"><Icon name="fit" /></button>
        </div>
        <ul class="talent-legend" aria-label="Légende">
          <li><i data-status="owned"></i>Acquis</li>
          <li><i data-status="available"></i>Achetable</li>
          <li><i data-status="locked"></i>Verrouillé</li>
          <li><i data-status="sealed"></i>À venir</li>
        </ul>
      </section>

      <aside class="talent-panel" data-test="panel" aria-live="polite">
        <template v-if="detail && selectedStatus">
          <p class="talent-tag">{{ detail.tag }} · <span data-test="status">{{ STATUS_LABEL[selectedStatus] }}</span></p>
          <h3 class="talent-name"><Icon :name="detail.icon" />{{ detail.title }}</h3>
          <p class="talent-text">{{ detail.text }}</p>
          <p v-if="detail.effect" class="talent-effect" data-test="effect">{{ detail.effect }}</p>
          <p v-if="selectedNode" class="talent-cost">
            <span class="chip" :class="{ 'chip-short': selectedStatus === 'poor' }" data-test="cost">Coût <b>{{ cost }}</b> point{{ cost > 1 ? 's' : '' }}</span>
          </p>
          <p v-if="reason" class="talent-reason" data-test="reason">{{ reason }}</p>
          <p v-if="dormant" class="talent-dormant" data-test="dormant">Ce bonus dort : une autre compétence est équipée à cet emplacement.</p>
          <button
            v-if="selectedNode && selectedStatus !== 'owned'"
            type="button"
            class="btn btn-primary talent-buy"
            data-action="buy"
            :disabled="busy || selectedStatus !== 'available'"
            @click="emit('buy', selected as string)"
          >
            {{ busy ? 'Achat…' : selectedStatus === 'available' ? `Acheter · ${cost} point${cost > 1 ? 's' : ''}` : selectedStatus === 'sealed' ? 'Arrive bientôt' : 'Indisponible' }}
          </button>
          <p v-else-if="selectedNode" class="talent-owned" data-test="owned"><Icon name="check" />Acquis</p>
          <template v-if="refund">
            <p v-if="refund.blocked" class="talent-reason" data-test="refund-reason">{{ refund.blocked }}</p>
            <button type="button" class="btn talent-refund" data-action="refund" :disabled="busy || !!refund.blocked" @click="emit('refund', selected as string)">
              <Icon name="undo" />Rembourser · {{ refund.cost }} or
            </button>
          </template>
          <template v-if="equippable">
            <p v-if="equipped" class="talent-owned" data-test="equipped"><Icon name="check" />Équipée à l’emplacement {{ equippable.slot + 1 }}</p>
            <button v-else type="button" class="btn talent-equip" data-action="equip" :disabled="busy" @click="equip">Équiper à l’emplacement {{ equippable.slot + 1 }}</button>
          </template>
        </template>
        <p v-else class="talent-hint" data-test="hint">{{ touch ? 'Touche un nœud pour voir ce qu’il apporte. Glisse pour te déplacer, pince pour zoomer.' : 'Clique sur un nœud pour voir ce qu’il apporte. Glisse pour te déplacer, molette pour zoomer.' }}</p>
      </aside>
    </div>

    <div v-if="confirming" class="talent-confirm" role="dialog" aria-modal="true" aria-labelledby="talent-confirm-title" data-test="confirm">
      <div class="talent-confirm-card card">
        <h3 id="talent-confirm-title">Remettre l’arbre à zéro ?</h3>
        <p>Tu retrouves tes <strong>{{ state.points.spent }} points</strong> et tu choisis un autre chemin. Ça coûte <strong>{{ state.respecCost }} or</strong> (tu en as {{ gold }}).</p>
        <p v-if="poorForReset" class="talent-reason" data-test="confirm-poor">Il te manque {{ state.respecCost - gold }} or.</p>
        <div class="talent-confirm-actions">
          <button type="button" class="btn" data-action="cancel" @click="confirming = false">Annuler</button>
          <button type="button" class="btn btn-primary" data-action="confirm" :disabled="poorForReset" @click="confirmReset">Remettre à zéro</button>
        </div>
      </div>
    </div>
  </main>
</template>
