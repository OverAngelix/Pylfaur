import { CircleGeometry, RingGeometry, SRGBColorSpace, TextureLoader } from 'three'
import type { BufferGeometry, Texture } from 'three'
import { ICONS } from '../ui/icons.ts'
import type { IconName } from '../ui/icons.ts'

// Jetons de l'éditeur : la tête d'un gardien ou d'un héros (images de client/public/tokens/, fabriquées par
// npm run tokens), ou l'icône d'un piège, sur un disque posé au sol. Vu de dessus, un modèle se lirait mal.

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
  const shape = ICONS[name] as { fill?: readonly string[]; stroke?: readonly string[]; discs?: readonly (readonly number[])[] }
  const parts = [
    ...(shape.fill ?? []).map((d) => `<path d="${d}" fill="${color}" fill-rule="evenodd"/>`),
    ...(shape.discs ?? []).map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`),
    ...(shape.stroke ?? []).map((d) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`),
  ]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="-5 -5 34 34">${parts.join('')}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export const iconTexture = (name: IconName): Texture => tokenTexture(`icon:${name}`, iconUrl(name))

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

export const TOKEN_RADIUS = 0.4
export const TOKEN_BACK = 0x1c1d22

// Formes du jeton, couchées à plat au-dessus du sol : fond, image, liseré (dans cet ordre, l'un au-dessus de l'autre).
export function tokenGeometries(): { back: BufferGeometry; image: BufferGeometry; border: BufferGeometry } {
  const flat = (geometry: BufferGeometry, y: number) => geometry.rotateX(-Math.PI / 2).translate(0, y, 0)
  return {
    back: flat(new CircleGeometry(TOKEN_RADIUS + 0.02, 32), 0.06),
    image: flat(new CircleGeometry(TOKEN_RADIUS, 32), 0.065),
    border: flat(new RingGeometry(TOKEN_RADIUS, TOKEN_RADIUS + 0.06, 32), 0.07),
  }
}
