/**
 * The 3D bench: one three.js scene holding the bus, its mount-slot markers,
 * and the mounted part models, with orbital PBR lighting, procedural space IBL
 * environment reflections, subtle deep-space reference framing, an orbiting
 * camera, pointer picking, and the mount, explode, and marker animations. The
 * bench draws what its owner passes to {@link Bench.show}; it holds no build
 * state of its own.
 */

import {
  AmbientLight, BackSide, BoxGeometry, BufferGeometry, CircleGeometry, Color, DirectionalLight, DoubleSide,
  Float32BufferAttribute, Group, HemisphereLight, LineBasicMaterial, LineLoop, LineSegments, Mesh,
  MeshBasicMaterial, PMREMGenerator, PerspectiveCamera, Points, PointsMaterial, Quaternion, Raycaster,
  RingGeometry, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
  type Object3D, type WebGLRenderTarget,
} from 'three'
import type { Mount, Slot } from './assembly.ts'
import type { Bus, MountKind } from './catalog.ts'
import { TAU, UP } from './geometry.ts'
import {
  buildBus, buildPart, createFinishes, disposeFinishes, disposeModel, pulseFinishes, setBusXray,
  type Finishes,
} from './models.ts'

/** The drawing surface the bench renders through; `WebGLRenderer` satisfies it. */
export interface BenchRenderer {
  setSize(width: number, height: number, updateStyle: boolean): void
  setPixelRatio(ratio: number): void
  render(scene: Scene, camera: PerspectiveCamera): void
  dispose(): void
}

/** What the bench draws. */
export interface BenchView {
  readonly bus: Bus
  /** Every mount slot of the bus. */
  readonly slots: readonly Slot[]
  readonly mounts: readonly Mount[]
  /** Mount kind of the part in hand; its fitting slots are highlighted. */
  readonly heldKind: MountKind | null
  /** Slot under the keyboard cursor. */
  readonly focus: string | null
  readonly exploded: boolean
}

/** Marker colours, read from the theme by the owner. */
export interface BenchPalette {
  /** Slots the held part fits. */
  readonly accent: string
  /** The slot under the keyboard cursor. */
  readonly focus: string
}

/** Camera polar angle limits in radians from the zenith axis. */
const POLAR_RANGE = [0.15, Math.PI - 0.15] as const
/** Zoom limits relative to the fitted distance. */
const ZOOM_RANGE = [0.35, 3] as const
/** Camera distance as a multiple of the build's bounding radius. */
const FIT_DISTANCE = 2.7
/** Seconds a part takes to travel onto its slot. */
const MOUNT_SECONDS = 0.55
/** Seconds between successive parts when a whole build assembles. */
const STAGGER_SECONDS = 0.07
/** Seconds the exploded view takes to open or close. */
const EXPLODE_SECONDS = 0.5
/** Outward travel of a part in the exploded view, relative to the bus's longest edge. */
const EXPLODE_TRAVEL = 0.55
/** Distance a part starts from its slot, relative to the bus's longest edge. */
const MOUNT_TRAVEL = 1.6
/** Bus opacity while its bays are shown through it. */
const XRAY_OPACITY = 0.22
/** Starting camera angles: azimuth, then polar. */
const HOME_ANGLES = [0.75, 1.15] as const

interface SlotMarker {
  readonly slot: Slot
  readonly mesh: Mesh<RingGeometry | BoxGeometry, MeshBasicMaterial>
  readonly position: Vector3
  readonly normal: Vector3
}

interface MountedModel {
  readonly mount: Mount
  readonly model: Group
  readonly position: Vector3
  readonly normal: Vector3
  /** Seconds since the part started travelling; negative while it waits its turn. */
  age: number
}

interface BackdropResources {
  readonly group: Group
  readonly reticle: Group
  dispose(): void
}

function easeOut(u: number): number {
  return 1 - (1 - u) ** 3
}

function clamp(value: number, [low, high]: readonly [number, number]): number {
  return Math.min(high, Math.max(low, value))
}

/** Deterministic PRNG for starfield placement without touching global randomness. */
function seeded(index: number): number {
  let x = Math.imul(index + 1, 1664525) + 1013904223
  x = Math.imul(x ^ (x >>> 15), 2246822519)
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296
}

/**
 * Synthesize a lightweight orbital studio environment map (warm solar key,
 * cool blue Earthshine below, and faint cyan/violet rim cards) so high-metalness
 * MLI foil, machined aluminium, and coated lenses reflect rich highlights.
 */
function createSpaceEnvironment(renderer: BenchRenderer): WebGLRenderTarget | undefined {
  if (!(renderer instanceof WebGLRenderer)) return undefined
  try {
    const envScene = new Scene()
    envScene.background = new Color(0x0b1222)
    const disposables: { dispose(): void }[] = []
    const addPanel = (
      geometry: BufferGeometry,
      color: number,
      intensity: number,
      at: readonly [number, number, number],
      side: typeof BackSide | typeof DoubleSide = DoubleSide,
    ): void => {
      const tinted = new Color(color).multiplyScalar(intensity)
      const material = new MeshBasicMaterial({ color: tinted, side, toneMapped: false })
      const mesh = new Mesh(geometry, material)
      mesh.position.set(at[0], at[1], at[2])
      mesh.lookAt(0, 0, 0)
      envScene.add(mesh)
      disposables.push(geometry, material)
    }
    // Deep-space soft enclosure tint.
    addPanel(new SphereGeometry(30, 16, 12), 0x1a2438, 1.0, [0, 0, 0], BackSide)
    // Broad warm solar softbox in the primary key direction for smooth gold/metal sheen.
    addPanel(new CircleGeometry(11, 24), 0xfff0d4, 3.4, [11, 15, 9])
    addPanel(new CircleGeometry(17, 24), 0xffe4b8, 1.35, [12, 16, 10])
    // Broad subtle sky-blue Earth albedo bounce underneath the spacecraft.
    addPanel(new CircleGeometry(18, 28), 0x5c9de0, 1.25, [-4, -15, 5])
    addPanel(new CircleGeometry(12, 24), 0x9ac8f2, 0.95, [3, -14, -4])
    // Soft neutral-cool and faint warm-amber rim cards so gold MLI stays rich amber, never greenish.
    addPanel(new CircleGeometry(13, 24), 0xdbe9ff, 1.35, [-16, 7, -12])
    addPanel(new CircleGeometry(11, 24), 0xffdfa8, 1.1, [14, -2, -15])
    addPanel(new CircleGeometry(12, 24), 0xe6eeff, 1.15, [-12, 12, 11])

    const pmrem = new PMREMGenerator(renderer)
    const target = pmrem.fromScene(envScene, 0.06)
    pmrem.dispose()
    for (const resource of disposables) resource.dispose()
    return target
  } catch (_envUnavailable) {
    return undefined
  }
}

/**
 * Create a restrained deep-space backdrop: distant tinted starfield plus a
 * hairline AIT assembly reticle plane below the spacecraft (kept outside `root`
 * so picking and bus/marker traversal stay strictly unaffected).
 */
function createBackdrop(accent: Color): BackdropResources {
  const group = new Group()
  const geometries: BufferGeometry[] = []
  const materials: { dispose(): void }[] = []

  // Distant spherical starfield shell (radius 54..90 m).
  const count = 340
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const tints = [
    new Color(0xeaf2ff),
    new Color(0xbedbff),
    new Color(0xfff1dc),
    new Color(0xd6caff),
    new Color(0xa9f0ff),
  ]
  for (let i = 0; i < count; i++) {
    const u = seeded(i * 5)
    const v = seeded(i * 5 + 1)
    const r = 54 + seeded(i * 5 + 2) * 36
    const theta = u * TAU
    const phi = Math.acos(2 * v - 1)
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
    positions[i * 3 + 1] = r * Math.cos(phi)
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    const tint = tints[Math.floor(seeded(i * 5 + 3) * tints.length)] ?? tints[0]
    const brightness = 0.42 + seeded(i * 5 + 4) * 0.58
    colors[i * 3] = (tint?.r ?? 1) * brightness
    colors[i * 3 + 1] = (tint?.g ?? 1) * brightness
    colors[i * 3 + 2] = (tint?.b ?? 1) * brightness
  }
  const starGeo = new BufferGeometry()
  starGeo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  starGeo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  const starMat = new PointsMaterial({
    size: 0.34,
    vertexColors: true,
    transparent: true,
    opacity: 0.65,
    sizeAttenuation: true,
    depthWrite: false,
  })
  group.add(new Points(starGeo, starMat))
  geometries.push(starGeo)
  materials.push(starMat)

  // Hairline AIT orbital reference reticle scaled dynamically to fit the build.
  const reticle = new Group()
  const ringMat = new LineBasicMaterial({ color: accent, transparent: true, opacity: 0.14, depthWrite: false })
  const tickMat = new LineBasicMaterial({ color: accent, transparent: true, opacity: 0.2, depthWrite: false })
  materials.push(ringMat, tickMat)

  for (const radius of [0.85, 1.18] as const) {
    const segs = 96
    const pts: number[] = []
    for (let i = 0; i < segs; i++) {
      const a = (TAU * i) / segs
      pts.push(Math.cos(a) * radius, 0, Math.sin(a) * radius)
    }
    const ringGeo = new BufferGeometry()
    ringGeo.setAttribute('position', new Float32BufferAttribute(pts, 3))
    reticle.add(new LineLoop(ringGeo, ringMat))
    geometries.push(ringGeo)
  }

  const ticks: number[] = []
  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24
    const major = i % 6 === 0
    const inner = major ? 0.78 : i % 2 === 0 ? 1.14 : 1.16
    const outer = major ? 1.28 : 1.22
    ticks.push(Math.cos(a) * inner, 0, Math.sin(a) * inner, Math.cos(a) * outer, 0, Math.sin(a) * outer)
  }
  const tickGeo = new BufferGeometry()
  tickGeo.setAttribute('position', new Float32BufferAttribute(ticks, 3))
  reticle.add(new LineSegments(tickGeo, tickMat))
  geometries.push(tickGeo)

  group.add(reticle)
  return {
    group,
    reticle,
    dispose: () => {
      for (const geo of geometries) geo.dispose()
      for (const mat of materials) mat.dispose()
    },
  }
}

/** One 3D bench bound to one renderer. */
export class Bench {
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(38, 1, 0.05, 200)
  private readonly raycaster = new Raycaster()
  private readonly finishes: Finishes = createFinishes()
  private readonly root = new Group()
  private readonly hitArea = new MeshBasicMaterial({ visible: false, side: DoubleSide })
  private readonly sun = new DirectionalLight(0xfff5e4, 2.85)
  private readonly envTarget: WebGLRenderTarget | undefined
  private readonly backdrop: BackdropResources
  private readonly accent: Color
  private readonly focusColor: Color
  private busModel: Group | undefined
  private bus: Bus | undefined
  private markers: SlotMarker[] = []
  private models = new Map<string, MountedModel>()
  private view: BenchView | undefined
  private azimuth: number = HOME_ANGLES[0]
  private polar: number = HOME_ANGLES[1]
  private zoomFactor = 1
  private radius = 1
  private shownRadius = 1
  private lastShadowRadius = -1
  private lastXray = -1
  private explode = 0
  private time = 0

  /**
   * @param renderer - the drawing surface; the bench disposes it.
   * @param palette - marker colours.
   * @param reducedMotion - true to place parts and views without animating.
   */
  constructor(
    private readonly renderer: BenchRenderer,
    palette: BenchPalette,
    private readonly reducedMotion: boolean,
  ) {
    this.accent = new Color(palette.accent)
    this.focusColor = new Color(palette.focus)
    this.envTarget = createSpaceEnvironment(renderer)
    if (this.envTarget !== undefined) {
      this.scene.environment = this.envTarget.texture
      this.scene.environmentIntensity = 0.92
    }

    // Four-point orbital lighting: warm solar key with soft shadows, blue Earthshine bounce, cool rim, and faint violet fill.
    this.sun.position.set(5, 7, 4)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.018
    const earthAlbedo = new DirectionalLight(0x63b8ff, 1.15)
    earthAlbedo.position.set(-2, -6, 3)
    const rim = new DirectionalLight(0x7be8ff, 1.35)
    rim.position.set(-6, 2.5, -5)
    const violetFill = new DirectionalLight(0xb2a4ff, 0.42)
    violetFill.position.set(4, -1, -6)

    this.backdrop = createBackdrop(this.accent)
    // Seam lines are decoration: the default one-unit line tolerance would let them catch rays meant for other parts.
    this.raycaster.params.Line.threshold = 0
    this.scene.add(
      new AmbientLight(0xdce8ff, 0.22),
      new HemisphereLight(0xcde2ff, 0x1e2c44, 0.72),
      this.sun,
      earthAlbedo,
      rim,
      violetFill,
      this.backdrop.group,
      this.root,
    )
  }

  /**
   * Draw a build. A changed bus rebuilds the scene; a changed slot swaps its
   * model, and a newly mounted part travels onto its slot.
   * @param view - the build and the bench state to draw.
   */
  show(view: BenchView): void {
    const first = this.view === undefined
    if (view.bus !== this.bus) this.rebuildBus(view.bus, view.slots)
    const wanted = new Map(view.mounts.map(mount => [mount.slot.id, mount]))
    for (const [slotId, mounted] of this.models) {
      if (wanted.get(slotId)?.part === mounted.mount.part) continue
      this.root.remove(mounted.model)
      disposeModel(mounted.model)
      this.models.delete(slotId)
    }
    let queued = 0
    for (const mount of view.mounts) {
      if (this.models.has(mount.slot.id)) continue
      const model = buildPart(mount.part, this.finishes)
      model.userData['slotId'] = mount.slot.id
      const normal = new Vector3(...mount.slot.normal)
      if (normal.lengthSq() > 0) model.quaternion.copy(new Quaternion().setFromUnitVectors(UP, normal))
      // Align left and right solar wings symmetrically so both active cell faces look sunward (+Y).
      if (mount.slot.face === 'wingL') model.rotateY(Math.PI)
      this.root.add(model)
      // A whole build assembles part by part; a single mounted part starts at once.
      const age = this.reducedMotion ? MOUNT_SECONDS : -(first ? queued++ * STAGGER_SECONDS : 0)
      this.models.set(mount.slot.id, {
        mount,
        model,
        position: new Vector3(...mount.slot.position),
        normal,
        age,
      })
    }
    this.view = view
    this.radius = Math.max(
      Math.hypot(...view.bus.dims) / 2,
      ...view.mounts.map(mount => Math.hypot(...mount.slot.position) + mount.part.size),
    )
    if (first) this.shownRadius = this.radius
    this.place()
  }

  /**
   * Fit the drawing surface to its element.
   * @param width - CSS pixels.
   * @param height - CSS pixels.
   * @param pixelRatio - device pixels per CSS pixel.
   */
  resize(width: number, height: number, pixelRatio: number): void {
    this.renderer.setPixelRatio(Math.min(pixelRatio, 2))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / Math.max(height, 1)
    this.camera.updateProjectionMatrix()
  }

  /**
   * Turn the camera around the build.
   * @param azimuth - radians around the zenith axis.
   * @param polar - radians toward the nadir.
   */
  orbit(azimuth: number, polar: number): void {
    this.azimuth += azimuth
    this.polar = clamp(this.polar + polar, POLAR_RANGE)
  }

  /**
   * Move the camera toward or away from the build.
   * @param factor - multiplier on the distance; below 1 moves closer.
   */
  zoom(factor: number): void {
    this.zoomFactor = clamp(this.zoomFactor * factor, ZOOM_RANGE)
  }

  /** Return the camera to its starting angle and distance. */
  resetCamera(): void {
    this.azimuth = HOME_ANGLES[0]
    this.polar = HOME_ANGLES[1]
    this.zoomFactor = 1
  }

  /**
   * Find the slot under a pointer position: a mounted part or a slot marker.
   * @param x - horizontal position from -1 (left) to 1 (right).
   * @param y - vertical position from -1 (bottom) to 1 (top).
   * @param kind - restrict the answer to slots of this mount kind.
   * @returns the nearest matching slot id, or null over empty space.
   */
  pick(x: number, y: number, kind?: MountKind): string | null {
    // The pointer may arrive between frames, so the transforms are brought up to date here.
    this.place()
    this.scene.updateMatrixWorld()
    this.camera.updateMatrixWorld()
    this.raycaster.setFromCamera(new Vector2(x, y), this.camera)
    const targets: Object3D[] = [
      ...this.markers.filter(marker => kind === undefined || marker.slot.kind === kind).map(marker => marker.mesh),
      ...[...this.models.values()].filter(mounted => kind === undefined || mounted.mount.slot.kind === kind).map(mounted => mounted.model),
    ]
    for (const hit of this.raycaster.intersectObjects(targets, true)) {
      for (let node: Object3D | null = hit.object; node !== null; node = node.parent) {
        const slotId: unknown = node.userData['slotId']
        if (typeof slotId === 'string') return slotId
      }
    }
    return null
  }

  /**
   * Advance the animations and draw one frame.
   * @param seconds - time since the previous frame.
   */
  frame(seconds: number): void {
    const view = this.view
    if (view === undefined) return
    this.time += seconds
    const rate = this.reducedMotion ? Infinity : seconds / EXPLODE_SECONDS
    const target = view.exploded ? 1 : 0
    this.explode += clamp(target - this.explode, [-rate, rate])
    this.shownRadius += (this.radius - this.shownRadius) * Math.min(1, this.reducedMotion ? 1 : seconds * 4)
    for (const mounted of this.models.values()) mounted.age += seconds
    pulseFinishes(this.finishes, this.time, this.reducedMotion)
    this.place()
    this.renderer.render(this.scene, this.camera)
  }

  /** Release every GPU resource and the renderer. */
  dispose(): void {
    for (const mounted of this.models.values()) disposeModel(mounted.model)
    this.models.clear()
    this.clearBus()
    this.backdrop.dispose()
    this.envTarget?.dispose()
    disposeFinishes(this.finishes)
    this.hitArea.dispose()
    this.renderer.dispose()
  }

  private clearBus(): void {
    if (this.busModel !== undefined) {
      this.root.remove(this.busModel)
      disposeModel(this.busModel)
      this.busModel = undefined
    }
    for (const marker of this.markers) {
      this.root.remove(marker.mesh)
      disposeModel(marker.mesh)
      marker.mesh.material.dispose()
    }
    this.markers = []
  }

  private rebuildBus(bus: Bus, slots: readonly Slot[]): void {
    this.clearBus()
    for (const mounted of this.models.values()) {
      this.root.remove(mounted.model)
      disposeModel(mounted.model)
    }
    this.models.clear()
    this.bus = bus
    this.busModel = buildBus(bus, this.finishes)
    this.root.add(this.busModel)
    const edge = Math.min(...bus.dims)
    for (const slot of slots) {
      const material = new MeshBasicMaterial({
        color: this.accent, transparent: true, depthTest: slot.kind !== 'bay', side: DoubleSide,
      })
      const size = edge * (slot.kind === 'wing' ? 0.16 : 0.2)
      const mesh = slot.kind === 'bay'
        ? new Mesh(new BoxGeometry(edge * 0.5, bus.dims[1] / bus.bays * 0.7, edge * 0.5), material)
        : new Mesh(new RingGeometry(size * 0.62, size, 40), material)
      mesh.userData['slotId'] = slot.id
      const position = new Vector3(...slot.position)
      const normal = new Vector3(...slot.normal)
      if (slot.kind !== 'bay') {
        // The ring is open in the middle; an undrawn disc makes the whole marker a pointer target.
        mesh.add(new Mesh(new CircleGeometry(size, 24), this.hitArea))
        mesh.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal))
        mesh.position.copy(position).addScaledVector(normal, edge * 0.012)
      } else {
        mesh.position.copy(position)
      }
      this.root.add(mesh)
      this.markers.push({ slot, mesh, position, normal })
    }
  }

  /** Apply the animation state to the camera, shadows, reticle, bus, markers, and models. */
  private place(): void {
    const view = this.view
    if (view === undefined) return
    const distance = this.shownRadius * FIT_DISTANCE * this.zoomFactor
    this.camera.position.setFromSphericalCoords(distance, this.polar, this.azimuth)
    this.camera.lookAt(0, 0, 0)

    // Keep shadow frustum tight around the current build scale for crisp self-shadowing.
    if (this.shownRadius !== this.lastShadowRadius) {
      this.lastShadowRadius = this.shownRadius
      const span = Math.max(1.2, this.shownRadius * 1.45)
      const shadowCam = this.sun.shadow.camera
      shadowCam.left = -span
      shadowCam.right = span
      shadowCam.top = span
      shadowCam.bottom = -span
      shadowCam.near = 0.5
      shadowCam.far = span * 6 + 16
      shadowCam.updateProjectionMatrix()
      const lightScale = Math.max(1, this.shownRadius * 0.9)
      this.sun.position.set(5 * lightScale, 7 * lightScale, 4 * lightScale)
    }

    // Position the hairline AIT reference reticle cleanly below the bus nadir envelope.
    const edge = Math.max(...view.bus.dims)
    const reticleY = -(view.bus.dims[1] * 0.5 + edge * 0.95)
    this.backdrop.reticle.position.set(0, reticleY, 0)
    this.backdrop.reticle.scale.setScalar(Math.max(0.8, this.shownRadius * 0.85))

    const bayInHand = view.heldKind === 'bay'
      || this.markers.some(marker => marker.slot.id === view.focus && marker.slot.kind === 'bay')
    const xray = Math.max(this.explode, bayInHand ? 1 : 0)
    if (xray !== this.lastXray) {
      this.lastXray = xray
      setBusXray(this.finishes, xray, XRAY_OPACITY)
    }

    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5)
    for (const { slot, mesh, position, normal } of this.markers) {
      const focused = slot.id === view.focus
      const fits = view.heldKind === slot.kind
      const occupied = this.models.has(slot.id)
      mesh.material.color.copy(focused ? this.focusColor : this.accent)
      mesh.material.opacity = focused
        ? 0.75 + 0.25 * pulse
        : fits ? 0.45 + 0.4 * pulse : occupied ? 0 : slot.kind === 'bay' ? 0.16 * xray : 0.2
      mesh.scale.setScalar(focused || fits ? 1.15 + 0.1 * pulse : 1)
      if (slot.kind !== 'bay') {
        const lift = edge * (0.012 + EXPLODE_TRAVEL * 0.5 * this.explode)
        mesh.position.copy(position).addScaledVector(normal, lift)
      }
    }

    for (const { mount, model, position, normal, age } of this.models.values()) {
      const arrived = easeOut(clamp(age / MOUNT_SECONDS, [0, 1]))
      const travel = edge * (EXPLODE_TRAVEL * this.explode + MOUNT_TRAVEL * (1 - arrived))
      model.position.copy(position).addScaledVector(normal, travel)
      model.scale.setScalar(mount.slot.kind === 'bay' ? 0.2 + 0.8 * arrived : 1)
      model.visible = age >= 0
    }
  }
}
