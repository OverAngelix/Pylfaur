import { CircleGeometry, PlaneGeometry, RingGeometry, SRGBColorSpace, TextureLoader } from 'three'
import type { BufferGeometry, Texture } from 'three'
import { ICONS, ICON_SOFT_OPACITY, ICON_STROKE } from '../ui/icons.ts'
import type { IconName, IconShape } from '../ui/icons.ts'

// Jetons de l'éditeur, sur un disque posé au sol : l'icône d'un piège (rouge) ou d'un gardien (violet), comme dans le panneau, et la
// tête du héros sur le départ (images de client/public/tokens/, fabriquées par npm run tokens). Vu de dessus, un modèle se lirait mal.

export const tokenUrl = (id: string): string => `/tokens/${id}.webp`

const textures = new Map<string, Texture>()
const listeners = new Set<() => void>()

// Une scène dessinée à la demande (l'éditeur) se redessine quand une image arrive.
export function onTokenLoaded(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

// Icône du panneau de l'éditeur, dessinée en SVG (même tracé que `Icon.vue`), avec une marge pour tenir dans le disque.
export function iconUrl(name: IconName, color = '#f4efe6'): string {
  const shape: IconShape = ICONS[name]
  const parts = [
    ...(shape.fill ?? []).map((d) => `<path d="${d}" fill="${color}" fill-rule="evenodd"/>`),
    ...(shape.soft ?? []).map((d) => `<path d="${d}" fill="${color}" fill-rule="evenodd" opacity="${ICON_SOFT_OPACITY}"/>`),
    ...(shape.stroke ?? []).map((d) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${ICON_STROKE.width}" stroke-linecap="${ICON_STROKE.linecap}" stroke-linejoin="${ICON_STROKE.linejoin}"/>`),
  ]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="-1.500 -1.500 27 27">${parts.join('')}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

// Une couleur par famille, celles du panneau : l'icône et le liseré du jeton la prennent.
export const TOKEN_TONE = { trap: '#ff3b2a', guardian: '#b98fff', treasure: '#ffc83a', build: '#ff9a3c' } as const

// Hachures ambre en diagonale, qui se raccordent d'une case à l'autre : le marquage d'un mur ajouté par le joueur.
export function hatchUrl(color: string): string {
  const lines = ['M-4 4L4 -4', 'M0 16L16 0', 'M0 32L32 0', 'M16 32L32 16', 'M28 36L36 28'].map((d) => `<path d="${d}" stroke="${color}" stroke-width="4.500"/>`)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 32 32">${lines.join('')}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export const hatchTexture = (color: string): Texture => tokenTexture(`hatch:${color}`, hatchUrl(color))

export const iconTexture = (name: IconName, color: string): Texture => tokenTexture(`icon:${name}:${color}`, iconUrl(name, color))

// Chargée une fois, partagée : le disque reste sombre tant que l'image n'est pas arrivée.
export function tokenTexture(id: string, url = tokenUrl(id)): Texture {
  let texture = textures.get(id)
  if (!texture) {
    texture = new TextureLoader().load(url, () => {
      for (const listener of listeners) listener()
    })
    texture.colorSpace = SRGBColorSpace
    textures.set(id, texture)
  }
  return texture
}

export const TOKEN_RADIUS = 0.42
export const TOKEN_BACK = 0x1c1d22
// Fond sombre teinté par famille, pour qu'on la reconnaisse avant même d'avoir lu l'icône.
export const TOKEN_BACK_TONE = { trap: 0x2e1210, guardian: 0x1f1538, treasure: 0x33270a, build: 0x3a1f0a } as const

// Un piège est un disque, un gardien un hexagone, le trésor un carré, une barricade un octogone : la forme dit la famille même quand l'icône est petite.
export type TokenShape = 'disc' | 'hex' | 'square' | 'oct'

// Formes du jeton, couchées à plat au-dessus du sol : fond, image, liseré (dans cet ordre, l'un au-dessus de l'autre).
export function tokenGeometries(shape: TokenShape = 'disc'): { back: BufferGeometry; image: BufferGeometry; border: BufferGeometry } {
  const sides = shape === 'hex' ? 6 : shape === 'oct' ? 8 : 32
  // Hexagone et octogone se posent sur un côté plat, vers le haut de l'écran.
  const turn = shape === 'hex' ? Math.PI / 6 : shape === 'oct' ? Math.PI / 8 : 0
  const flat = (geometry: BufferGeometry, y: number) => geometry.rotateX(-Math.PI / 2).translate(0, y, 0)
  if (shape === 'square') {
    // Côté du carré = diamètre du disque ; le liseré est un anneau à quatre côtés (rayon = demi-côté × √2).
    const corner = Math.SQRT2
    return {
      back: flat(new PlaneGeometry((TOKEN_RADIUS + 0.02) * 2, (TOKEN_RADIUS + 0.02) * 2), 0.06),
      image: flat(new PlaneGeometry(TOKEN_RADIUS * 2, TOKEN_RADIUS * 2), 0.065),
      border: flat(new RingGeometry(TOKEN_RADIUS * corner, (TOKEN_RADIUS + 0.06) * corner, 4, 1, Math.PI / 4), 0.07),
    }
  }
  return {
    back: flat(new CircleGeometry(TOKEN_RADIUS + 0.02, sides, turn), 0.06),
    image: flat(new CircleGeometry(TOKEN_RADIUS, sides, turn), 0.065),
    border: flat(new RingGeometry(TOKEN_RADIUS, TOKEN_RADIUS + 0.06, sides, 1, turn), 0.07),
  }
}
