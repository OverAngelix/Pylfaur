import { BoxGeometry, Mesh, ShaderMaterial } from 'three'
import type { Scene } from 'three'
import type { RoomFog } from './room-fog.ts'

// Un volume de brouillard très sombre par salle encore cachée, juste plus haut que les murs. Sa densité dérive lentement (bruit animé) :
// les endroits les plus épais cachent tout, les plus minces laissent deviner un gardien, un piège ou une barricade. Il se dissipe presque
// d'un coup quand le héros entre : un ennemi ou un piège de la salle pourrait déjà agir.
export const FOG_SLAB_HEIGHT = 1.1
export const FOG_FADE_SECONDS = 0.15
// Opacité du brouillard selon l'endroit (0 : transparent, 1 : noir plein) : de la poche la plus mince à la plus épaisse.
export const FOG_DENSITY = { thin: 0.91, thick: 0.99 } as const

const VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform float uThin;
uniform float uThick;
varying vec3 vWorld;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

float fbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    sum += amp * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    amp *= 0.5;
  }
  return sum / 0.875;
}

void main() {
  vec3 p = vWorld * vec3(0.55, 0.9, 0.55);
  vec3 drift = vec3(uTime * 0.10, uTime * 0.03, uTime * 0.07);
  float warp = fbm(p * 0.7 - drift * 0.6);
  float n = fbm(p + drift + warp * 1.2);
  float density = smoothstep(0.30, 0.70, n);
  vec3 color = mix(vec3(0.015, 0.016, 0.025), vec3(0.08, 0.085, 0.115), (1.0 - density) * warp);
  gl_FragColor = vec4(color, mix(uThin, uThick, density) * uOpacity);
  #include <colorspace_fragment>
}`

export interface FogSlab {
  slot: number
  mesh: Mesh<BoxGeometry, ShaderMaterial>
  // 1 : brouillard en place, 0 : dissipé.
  opacity: number
}

export interface FogView {
  slabs: FogSlab[]
  // Temps du bruit, en secondes : il avance avec l'animation et reste figé en pause ou avec « Animations réduites ».
  time: number
}

export function createFogView(scene: Scene, fog: RoomFog): FogView {
  const slabs = fog.zones.map((zone): FogSlab => {
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uThin: { value: FOG_DENSITY.thin }, uThick: { value: FOG_DENSITY.thick } },
      transparent: true,
      // Les gardiens et les pièges restent dessinés dessous : le brouillard ne doit pas les masquer par la profondeur.
      depthWrite: false,
    })
    const mesh = new Mesh(new BoxGeometry(zone.width, FOG_SLAB_HEIGHT, zone.height), material)
    mesh.position.set(zone.x + zone.width / 2, FOG_SLAB_HEIGHT / 2, zone.y + zone.height / 2)
    mesh.renderOrder = 5
    // Les salles déjà découvertes au départ n'ont pas à s'effacer sous les yeux du joueur.
    const revealed = fog.isRevealed(zone.slot, 0)
    mesh.visible = !revealed
    scene.add(mesh)
    return { slot: zone.slot, mesh, opacity: revealed ? 0 : 1 }
  })
  return { slabs, time: 0 }
}

// `seconds` : temps écoulé depuis la dernière image (0 en pause) ; `instant` : ni fondu ni mouvement (« Animations réduites »).
export function updateFogView(view: FogView, fog: RoomFog, tick: number, seconds: number, instant: boolean): void {
  if (!instant) view.time = (view.time + seconds) % 4000
  for (const slab of view.slabs) {
    const { slot, mesh } = slab
    if (!fog.isRevealed(slot, tick)) {
      // Salle cachée (départ du raid, ou replay qui recule) : le brouillard revient d'un coup.
      slab.opacity = 1
    } else if (slab.opacity > 0) {
      slab.opacity = instant ? 0 : Math.max(0, slab.opacity - seconds / FOG_FADE_SECONDS)
    }
    mesh.visible = slab.opacity > 0
    mesh.material.uniforms.uOpacity!.value = slab.opacity
    mesh.material.uniforms.uTime!.value = view.time
  }
}
