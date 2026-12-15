import { version } from '../package.json'
import { HERO_INFO } from './hero-info.ts'
import { isHeroId } from '@pylfaur/sim'

// Ce qui est joint à chaque retour : de quoi reproduire un bug, rien de plus. Le joueur le voit avant d'envoyer. Même liste côté serveur (`cleanContext`),
// qui ignore tout le reste.
export interface FeedbackContext {
  input: 'touch' | 'mouse'
  width: number
  height: number
  version: string
  level?: number
  hero?: string
}

export const CLIENT_VERSION: string = version

export interface ContextSource {
  touch: boolean
  width: number
  height: number
  level?: number
  hero?: string
}

export function buildFeedbackContext(source: ContextSource): FeedbackContext {
  const context: FeedbackContext = {
    input: source.touch ? 'touch' : 'mouse',
    width: Math.round(source.width),
    height: Math.round(source.height),
    version: CLIENT_VERSION,
  }
  if (source.level !== undefined) context.level = source.level
  if (source.hero !== undefined) context.hero = source.hero
  return context
}

// L'appareil tel que le navigateur le dit : tactile ou non, taille de la fenêtre.
export function currentDevice(): Pick<ContextSource, 'touch' | 'width' | 'height'> {
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  return { touch, width: window.innerWidth, height: window.innerHeight }
}

// Ce qui sera envoyé (ou ce que l'admin reçoit), en toutes lettres ; seuls les champs présents sont décrits.
export function describeContext(context: Partial<FeedbackContext>): string[] {
  const lines: string[] = []
  if (context.input !== undefined || context.width !== undefined) {
    const device = context.input === undefined ? '' : context.input === 'touch' ? 'tactile' : 'souris et clavier'
    const size = context.width !== undefined && context.height !== undefined ? `fenêtre de ${context.width} × ${context.height}` : ''
    lines.push(`Appareil : ${[device, size].filter(Boolean).join(', ')}`)
  }
  if (context.version !== undefined) lines.push(`Version du jeu : ${context.version}`)
  if (context.level !== undefined) lines.push(`Niveau du château : ${context.level}`)
  if (context.hero !== undefined) lines.push(`Héros : ${isHeroId(context.hero) ? HERO_INFO[context.hero].name : context.hero}`)
  return lines
}
