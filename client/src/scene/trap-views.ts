import { DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three'
import type { Object3D } from 'three'
import type { TrapKind } from '@pylfaur/sim'
import type { ModelSet } from './game-models.ts'

// Un piège en jeu : son modèle, posé d'après l'état de la simulation (et non en jouant ses clips à part),
// pour qu'il blesse exactement quand on le voit se déclencher.

export type TrapLook = 'inactive' | 'warning' | 'active' | 'disarmed'

export interface TrapView {
  kind: TrapKind
  root: Group
  model: Object3D
  // Cercle bleu posé sur un piège désarmé.
  marker: Mesh<RingGeometry, MeshBasicMaterial>
  parts: Partial<Record<PartName, Object3D>>
}

const PART_NAMES = ['points', 'pillars', 'flamesSides', 'flamesCorners', 'lamps', 'carriage', 'cap', 'lamp', 'blast', 'bubble0', 'bubble1', 'bubble2'] as const
type PartName = (typeof PART_NAMES)[number]

export const DISARMED_COLOR = 0x5fb4ff

export function createTrapView(models: ModelSet, kind: TrapKind): TrapView {
  const root = new Group()
  const model = models[kind].root.clone(true)
  const marker = new Mesh(new RingGeometry(0.32, 0.44, 24), new MeshBasicMaterial({ color: DISARMED_COLOR, side: DoubleSide }))
  marker.rotation.x = -Math.PI / 2
  marker.position.y = 0.12
  marker.visible = false
  root.add(model, marker)
  const parts: TrapView['parts'] = {}
  for (const name of PART_NAMES) {
    const part = model.getObjectByName(name)
    if (part) parts[name] = part
  }
  return { kind, root, model, marker, parts }
}

export interface TrapMoment {
  look: TrapLook
  tick: number
  // Écart de la lame par rapport à sa case, en cases.
  offset: { x: number; z: number }
  spent: boolean
}

export function poseTrap(view: TrapView, { look, tick, offset, spent }: TrapMoment): void {
  const { parts } = view
  const active = look === 'active'
  const warning = look === 'warning'
  view.marker.visible = look === 'disarmed'
  if (parts.lamps) parts.lamps.scale.y = active || (warning && tick % 6 < 3) ? 1 : 0.3
  if (parts.points) parts.points.scale.y = active ? 1 : warning ? 0.22 : 0.1
  if (parts.pillars) parts.pillars.scale.y = active ? 1 : warning ? 0.2 : 0.09
  for (const [name, shift] of [['flamesSides', 0], ['flamesCorners', Math.PI]] as const) {
    const flames = parts[name]
    if (!flames) continue
    flames.visible = active
    flames.scale.set(1, 1 + 0.16 * Math.sin(tick * 0.9 + shift), 1)
  }
  if (parts.carriage) {
    // La lame verticale est le même modèle tourné d'un quart : sa course le long du rail pointe vers -z.
    parts.carriage.position.x = view.kind === 'blade-v' ? -offset.z : offset.x
    view.marker.position.x = offset.x
    view.marker.position.z = offset.z
  }
  if (parts.lamp) parts.lamp.scale.setScalar(tick % 30 < 10 ? 1.3 : 0.6)
  if (parts.blast) parts.blast.visible = false
  for (const [i, name] of (['bubble0', 'bubble1', 'bubble2'] as const).entries()) parts[name]?.scale.setScalar(0.7 + 0.3 * Math.sin(tick / 8 + i * 2))
  if (view.kind === 'mine') view.root.visible = !spent
}
