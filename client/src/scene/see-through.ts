import { Vector3 } from 'three'
import type { Material } from 'three'

// Les murs qui se trouvent entre la caméra et le héros s'effacent autour de lui : sans cela, un mur au premier plan cache le héros et les
// gardiens qui l'attaquent (la caméra regarde de biais). Seuls les murs sont percés, et seulement près de la ligne de vue du héros :
// le reste du château, derrière les murs, reste caché (il se découvre en avançant).

// Rayon du trou, en cases, autour de la ligne de vue ; en dessous de FULL_RATIO du rayon, le mur disparaît tout à fait.
export const SEE_RADIUS = 1.2
const FULL_RATIO = 0.6
// Hauteur du point visé sur le héros (son torse).
export const SEE_HEIGHT = 0.55

export interface SeeThrough {
  // Position du héros et rayon du trou (0 : murs pleins), partagés par les murs de cette scène.
  readonly hero: { value: Vector3 }
  readonly radius: { value: number }
  // Rend un matériau de mur percé par la ligne de vue du héros (à lui passer une copie, jamais un matériau partagé).
  patch<T extends Material>(material: T): T
  place(x: number, z: number): void
  setEnabled(enabled: boolean): void
}

export function createSeeThrough(radius = SEE_RADIUS): SeeThrough {
  const hero = { value: new Vector3(0, SEE_HEIGHT, 0) }
  const state = { value: radius }
  return {
    hero,
    radius: state,
    patch(material) {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uSeeHero = hero
        shader.uniforms.uSeeRadius = state
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vSeePos;')
          .replace(
            '#include <project_vertex>',
            `#include <project_vertex>
#ifdef USE_INSTANCING
  vSeePos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vSeePos = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`,
          )
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vSeePos;\nuniform vec3 uSeeHero;\nuniform float uSeeRadius;')
          .replace(
            '#include <clipping_planes_fragment>',
            `#include <clipping_planes_fragment>
  if (uSeeRadius > 0.0) {
    vec3 seeRay = uSeeHero - cameraPosition;
    float seeLength = length(seeRay);
    vec3 seeDir = seeRay / seeLength;
    vec3 seeRel = vSeePos - cameraPosition;
    float seeAlong = dot(seeRel, seeDir);
    if (seeAlong < seeLength - 0.1) {
      float seeDist = length(seeRel - seeDir * seeAlong);
      float seeKeep = smoothstep(uSeeRadius * ${FULL_RATIO.toFixed(2)}, uSeeRadius, seeDist);
      float seeNoise = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
      if (seeNoise >= seeKeep) discard;
    }
  }`,
          )
      }
      material.customProgramCacheKey = () => 'see-through'
      material.needsUpdate = true
      return material
    },
    place(x, z) {
      hero.value.set(x, SEE_HEIGHT, z)
    },
    setEnabled(enabled) {
      state.value = enabled ? radius : 0
    },
  }
}
