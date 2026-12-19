import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
} from 'three'
import { buildCitadel } from './citadel.ts'

const noise = `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
  }
`

const castleVertex = `
  attribute vec3 tint;
  attribute float wind;
  uniform float time;
  varying vec3 vColor,world;
  void main() {
    world = position;
    vec3 n = normal;
    float wave = sin(wind*2.15-time*3.1+position.z);
    if(wind>0.) {
      world.y += wind*(wave*.05 + .12*sin(wind-time*1.7));
      world.z += wind*.155*wave;
    }
    float light = .70 + .37*n.x + .48*n.y;
    vColor = tint * max(.4,light);
    vColor += vec3(.23,.082,.043)*max(0.,n.x+.45*n.y);
    vColor += vec3(.052,.06,.12)*max(0.,-n.x);
    if(tint.r>.5) vColor = tint*(.78+.22*wave);
    if(tint.r>.8) vColor = tint;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(world,1.);
  }
`

const castleFragment = `
  uniform float time;
  varying vec3 vColor,world;
  ${noise}
  void main() {
    vec3 p = world;
    vec3 c = vColor;
    float grain = hash(floor(gl_FragCoord.xy));
    vec2 uv = vec2(p.x+p.z*.8,p.y);
    float pulse = .9+.09*sin(time*2.6)+.035*sin(time*8.);
    if(c.r<.5) {
      vec2 brick = vec2(uv.x*1.45+floor(p.y*2.8)*.5,p.y*2.8);
      float joint = step(.93,fract(brick.y))+step(.96,fract(brick.x));
      c *= .92+.16*hash(floor(brick))-.15*joint;
      c += .038*(noise2(uv*vec2(4.,.55))-.5);
    }
    float gate = length(vec3(p.x, (p.y-1.6)*.8, p.z*.9));
    c += vec3(1.,.21,.035)*pulse*(1.15*exp(-gate*.65)+.38*exp(-.25*gate));
    c += vec3(.35,.03,.008)*exp(-length(vec3(p.x,p.y-8.,p.z)) *1.6);
    if(vColor.r>.99 && p.z<.3 && abs(p.x)<1.56 && p.y<6. && p.z>0.) {
      c = vec3(1.,.15,.035)+vec3(0.,.61,.22)*pow(clamp(1.-p.y/6.,0.,1.),2.)*pulse;
    }
    float mist = smoothstep(0.,15.,-p.y+noise2(p.xz*.4+time*.025)*2.5);
    c += vec3(.95,.176,.065)*mist*(1.-smoothstep(4.,28.,p.z));
    c += (grain-.5)*.023;
    gl_FragColor = vec4(c,1.);
  }
`

const moonFragment = `
  varying vec2 coord;
  ${noise}
  void main() {
    float r = length(coord);
    if (r>1.) {
      gl_FragColor = vec4(1.,.47,.24,.8*exp(-5.*(r-1.)));
    } else {
      float crater = noise2(coord*6.)*.42+noise2(coord*16.)*.3+noise2(coord*45.)*.2+noise2(coord*91.)*.08;
      float shade = smoothstep(.49,.65,crater);
      vec3 color = mix(vec3(1.,.86,.64),vec3(1.,.58,.36),shade*.68+r*r*.24);
      gl_FragColor = vec4(color+smoothstep(.97,1.,r)*.12,1.);
    }
  }
`

// Centre de projection décalé pour réserver la colonne de navigation sans incliner les tours.
export function frameCitadel(camera: PerspectiveCamera, width: number, height: number, portrait: boolean, drift = 0): void {
  camera.aspect = width / height
  camera.position.set(portrait ? -4 + drift * 0.35 : 12 + drift, 7, portrait ? 48 : 46.5)
  camera.lookAt(0, 7, 0)
  camera.updateProjectionMatrix()
  camera.projectionMatrix.elements[8] = portrait ? 0 : -0.47
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

export class CitadelView {
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(45, 1, 0.5, 120)
  private readonly time = { value: 0 }
  private readonly aspect = { value: 1 }
  private readonly moonCenter = { value: new Vector2() }
  private readonly resolution = { value: 1 }
  private readonly castle = new Mesh(
    buildCitadel(),
    new ShaderMaterial({
      uniforms: { time: this.time },
      side: DoubleSide,
      vertexShader: castleVertex,
      fragmentShader: castleFragment,
    }),
  )
  private readonly moon = new Mesh(
    new PlaneGeometry(4, 4),
    new ShaderMaterial({
      uniforms: { aspect: this.aspect, center: this.moonCenter },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float aspect;
      uniform vec2 center;
      varying vec2 coord;
      void main() {
        coord = position.xy;
        gl_Position = vec4(center + coord * vec2(.43/aspect,.43),.999,1.);
      }
    `,
      fragmentShader: moonFragment,
    }),
  )
  private readonly sparks = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      uniforms: { time: this.time, resolution: this.resolution },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: `
      uniform float time,resolution;
      varying float strength;
      void main() {
        float t = fract(position.y + time*(.038+.026*position.z));
        strength = smoothstep(0.,.14,t)*(1.-t);
        gl_Position = vec4(position.x+.045*sin(position.z*46.+time+t*8.), t*1.65-1.05,0.,1.);
        gl_PointSize = resolution*(.45+position.z);
      }
    `,
      fragmentShader: `
      varying float strength;
      void main() {
        float r = length(gl_PointCoord-.5);
        gl_FragColor = vec4(1.,.47,.15,strength*(exp(-r*9.)+.8*(1.-smoothstep(.04,.11,r))));
      }
    `,
    }),
  )

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.renderer = new WebGLRenderer({ canvas, context, alpha: true })
    const seeds = Array.from({ length: 120 }, (_, i) => [((i * 0.837) % 1) * 2 - 1, (i * 0.621) % 1, (i * 0.399) % 1])
    this.sparks.geometry.setAttribute('position', new Float32BufferAttribute(seeds.flat(), 3))
    this.moon.frustumCulled = this.sparks.frustumCulled = false
    this.moon.renderOrder = -1
    this.scene.add(this.moon, this.castle, this.sparks)
  }

  resize(width: number, height: number, ratio: number): void {
    const scale = Math.min(ratio, Math.sqrt(2_100_000 / (width * height)))
    this.renderer.setSize(Math.round(width * scale), Math.round(height * scale), false)
    this.aspect.value = width / height
    this.resolution.value = Math.max(9, height * scale * 0.019)
    this.moonCenter.value.set(this.portrait ? 0 : 0.55, 0.46)
  }

  private get portrait(): boolean {
    return window.innerWidth <= window.innerHeight
  }

  draw(time: number): void {
    this.time.value = time
    frameCitadel(this.camera, this.aspect.value, 1, this.portrait, Math.sin(time * 0.23) * 1.25)
    this.renderer.render(this.scene, this.camera)
  }

  dispose(): void {
    for (const mesh of [this.castle, this.moon, this.sparks]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
