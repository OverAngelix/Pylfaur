import type { IconName } from '../ui/icons.ts'
import type { Tool } from './castle-editor.ts'

// Une icône par outil de l'éditeur. Le type `Record<Tool, …>` oblige à en donner une à chaque nouvel outil.
export const TOOL_ICON: Readonly<Record<Tool, IconName>> = {
  room: 'room',
  wall: 'wall',
  barricade: 'barricade',
  treasure: 'chest',
  erase: 'eraser',
  spikes: 'spikes',
  fire: 'flame',
  glue: 'web',
  gate: 'gate',
  'blade-h': 'blade-h',
  'blade-v': 'blade-v',
  mine: 'mine',
  soldier: 'sword',
  bowman: 'bow',
  priest: 'staff',
  shield: 'shield',
  chief: 'crown',
  darkmage: 'flame',
}
