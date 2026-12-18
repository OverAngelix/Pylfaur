import { AlwaysStencilFunc, GreaterDepth, KeepStencilOp, MeshBasicMaterial, NotEqualStencilFunc, ReplaceStencilOp } from 'three'
import type { Camera, Object3D, Scene, WebGLRenderer } from 'three'

// Silhouette du héros et des gardiens proches quand un mur les cache : les murs restent pleins et visibles, mais on ne perd plus de vue
// celui qu'on joue, ni ce qui l'attaque. Les gardiens loin du héros ne sont jamais montrés à travers les murs : le château se découvre
// toujours en avançant.

export const HERO_LAYER = 1
export const GUARDIAN_LAYER = 2
// Un gardien à cette distance (en cases) ou moins du héros est montré en silhouette s'il est derrière un mur.
export const GUARDIAN_NEAR = 3.5

const HERO_COLOR = 0x9fe6ff
const GUARDIAN_COLOR = 0xff6a55
const OPACITY = 0.6

export function setLayer(root: Object3D, layer: number, on: boolean): void {
  root.traverse((object) => (on ? object.layers.enable(layer) : object.layers.disable(layer)))
}

// Deux passes par couche. La première note, dans le pochoir, les pixels où le personnage est visible (devant les murs) : sans cela, ses
// membres cachés derrière son propre torse seraient eux aussi peints. La seconde peint à plat ce qui est derrière un mur, hors du pochoir.
function paint(color: number): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color,
    transparent: true,
    opacity: OPACITY,
    depthWrite: false,
    depthFunc: GreaterDepth,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: NotEqualStencilFunc,
    stencilFail: KeepStencilOp,
    stencilZFail: KeepStencilOp,
    stencilZPass: KeepStencilOp,
  })
}

export class Silhouettes {
  private readonly mark = new MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: AlwaysStencilFunc,
    stencilZPass: ReplaceStencilOp,
  })
  private readonly layers: readonly [layer: number, material: MeshBasicMaterial][] = [
    [HERO_LAYER, paint(HERO_COLOR)],
    [GUARDIAN_LAYER, paint(GUARDIAN_COLOR)],
  ]

  // À appeler juste après le rendu de la scène : la profondeur des murs est encore là, c'est elle qui décide de ce qui est caché.
  render(renderer: WebGLRenderer, scene: Scene, camera: Camera): void {
    const { background, overrideMaterial } = scene
    const mask = camera.layers.mask
    const autoClear = renderer.autoClear
    // Un fond uni effacerait la profondeur à chaque rendu, même sans effacement automatique.
    scene.background = null
    renderer.autoClear = false
    for (const [layer, material] of this.layers) {
      camera.layers.set(layer)
      renderer.clear(false, false, true)
      scene.overrideMaterial = this.mark
      renderer.render(scene, camera)
      scene.overrideMaterial = material
      renderer.render(scene, camera)
    }
    scene.background = background
    scene.overrideMaterial = overrideMaterial
    camera.layers.mask = mask
    renderer.autoClear = autoClear
  }

  dispose(): void {
    this.mark.dispose()
    for (const [, material] of this.layers) material.dispose()
  }
}
