/**
 * Procedural 3D models of the bus and every catalog part. A part model is
 * built around its mount point: the origin sits on the mount and local +Y
 * points away from the bus, so the bench orients a model by rotating +Y onto
 * the slot normal. Bay parts are centred on their origin.
 */

import {
  AdditiveBlending, BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, LineBasicMaterial,
  Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry,
  Vector2,
  type DataTexture, type Material, type Object3D,
} from 'three'
import type { Bus, Part, PartShape } from './catalog.ts'
import {
  HALF_PI, TAU, baffleHood, bellNozzle, beveledBox, copvTank, corrugatedHorn, flange, helixCoil,
  outline, pipeBend, put, reflectorDish, ringBolts, strut, truncatedPatch,
} from './geometry.ts'
import { createWorkshopTextures } from './textures.ts'

/** The surface finishes the models are painted with. */
export interface Finishes {
  /** Gold multilayer insulation on the bus body (fades in X-ray view). */
  readonly foil: MeshStandardMaterial
  /** Bare brushed machined aluminium. */
  readonly metal: MeshStandardMaterial
  /** Dark anodized housings. */
  readonly dark: MeshStandardMaterial
  /** White aerospace thermal control paint (Z-93). */
  readonly white: MeshStandardMaterial
  /** Triple-junction GaAs solar cells with coverglass sheen. */
  readonly cell: MeshStandardMaterial
  /** Multi-layer AR-coated optical glass. */
  readonly glass: MeshStandardMaterial
  /** Copper-coloured radio elements and waveguides. */
  readonly copper: MeshStandardMaterial
  /** Glowing thruster discharge and optical link surfaces. */
  readonly glow: MeshStandardMaterial
  /** Subtle panel seams and frames. */
  readonly seam: LineBasicMaterial
  /** Bright gold-plated hardware and optical trim. */
  readonly gold: MeshStandardMaterial
  /** Gold MLI thermal wrap used on external parts (stays opaque during bus X-ray). */
  readonly goldWrap: MeshStandardMaterial
  /** Silver Teflon MLI wrap used on external parts. */
  readonly silverWrap: MeshStandardMaterial
  /** Silver MLI blanket accents on the bus exterior (fades in X-ray view). */
  readonly silverFoil: MeshStandardMaterial
  /** Satin Ti-6Al-4V titanium structure and tanks. */
  readonly titanium: MeshStandardMaterial
  /** Woven 2x2 twill carbon-fiber composite. */
  readonly carbon: MeshStandardMaterial
  /** White boron-nitride / alumina RF and plasma ceramic. */
  readonly ceramic: MeshStandardMaterial
  /** Ultra-matte black optical stray-light vane coating. */
  readonly baffle: MeshStandardMaterial
  /** High-temperature radiation-cooled niobium nozzle alloy. */
  readonly niobium: MeshStandardMaterial
  /** Optical Solar Reflector (OSR) quartz mirror radiator tiles. */
  readonly radiator: MeshStandardMaterial
  /** Phased-array SAR copper microstrip patch grid. */
  readonly sarArray: MeshStandardMaterial
  /** Enamelled copper magnet-wire windings. */
  readonly coil: MeshStandardMaterial
  /** Translucent additive cyan plasma plume for electric propulsion. */
  readonly plume: MeshBasicMaterial
  /** Subtle warm amber status/telemetry beacon. */
  readonly beaconWarm: MeshStandardMaterial
  /** Exterior bus hardware trims that fade with bus X-ray. */
  readonly busTrim: MeshStandardMaterial
  /** Exterior bus OSR thermal patches that fade with bus X-ray. */
  readonly busRadiator: MeshStandardMaterial
  /** Exterior Kapton seam tape strips that fade with bus X-ray. */
  readonly busTape: MeshStandardMaterial
  /** Internal orange-copper Kapton avionics cable harness. */
  readonly harness: MeshStandardMaterial
}

const OWNED_TEXTURES = new WeakMap<Finishes, readonly DataTexture[]>()

/**
 * Create the PBR finishes and procedural textures one bench shares across its models.
 * @returns the materials; the bench disposes them with {@link disposeFinishes}.
 */
export function createFinishes(): Finishes {
  const tex = createWorkshopTextures()
  const foilNormalScale = new Vector2(0.58, 0.58)
  const cellNormalScale = new Vector2(0.42, 0.42)
  const carbonNormalScale = new Vector2(0.6, 0.6)

  const makeMli = (
    set: typeof tex.foil,
    tint: number,
    metalness: number,
    roughness: number,
    transparent: boolean,
  ): MeshPhysicalMaterial => new MeshPhysicalMaterial({
    color: tint,
    map: set.map ?? null,
    normalMap: set.normalMap ?? null,
    normalScale: foilNormalScale,
    roughnessMap: set.roughnessMap ?? null,
    metalness,
    roughness,
    clearcoat: 0.24,
    clearcoatRoughness: 0.26,
    envMapIntensity: 1.4,
    transparent,
  })

  const finishes: Finishes = {
    // With roughnessMap active, Three.js multiplies `roughness * roughnessMap.g`.
    foil: makeMli(tex.foil, 0xffffff, 0.9, 0.92, true),
    metal: new MeshStandardMaterial({
      color: 0xcfd7e0,
      bumpMap: tex.metal.bumpMap ?? null,
      bumpScale: 0.004,
      roughnessMap: tex.metal.roughnessMap ?? null,
      metalness: 0.88,
      roughness: 0.92,
      envMapIntensity: 1.25,
      side: DoubleSide,
    }),
    dark: new MeshStandardMaterial({
      color: 0x262d36,
      bumpMap: tex.metal.bumpMap ?? null,
      bumpScale: 0.003,
      metalness: 0.62,
      roughness: 0.44,
      envMapIntensity: 1.1,
      side: DoubleSide,
    }),
    white: new MeshStandardMaterial({
      color: 0xeef2f7,
      metalness: 0.06,
      roughness: 0.52,
      envMapIntensity: 0.95,
      side: DoubleSide,
    }),
    cell: new MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.cell.map ?? null,
      normalMap: tex.cell.normalMap ?? null,
      normalScale: cellNormalScale,
      roughnessMap: tex.cell.roughnessMap ?? null,
      metalness: 0.36,
      roughness: 0.96,
      clearcoat: 0.66,
      clearcoatRoughness: 0.14,
      iridescence: 0.22,
      iridescenceIOR: 1.48,
      envMapIntensity: 1.05,
      side: DoubleSide,
    }),
    glass: new MeshPhysicalMaterial({
      color: 0x091a36,
      metalness: 0.22,
      roughness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      iridescence: 0.94,
      iridescenceIOR: 1.42,
      reflectivity: 1,
      envMapIntensity: 1.9,
      side: DoubleSide,
    }),
    copper: new MeshStandardMaterial({
      color: 0xd08149,
      metalness: 0.92,
      roughness: 0.26,
      envMapIntensity: 1.3,
      side: DoubleSide,
    }),
    glow: new MeshStandardMaterial({
      color: 0x9ef6ff,
      emissive: 0x32dcff,
      emissiveIntensity: 1.9,
      roughness: 0.22,
      metalness: 0.1,
    }),
    seam: new LineBasicMaterial({ color: 0x8ea0b5, transparent: true, opacity: 0.34 }),
    gold: new MeshStandardMaterial({
      color: 0xe4b84b,
      metalness: 0.95,
      roughness: 0.2,
      envMapIntensity: 1.45,
      side: DoubleSide,
    }),
    goldWrap: makeMli(tex.foil, 0xffeec6, 0.9, 0.92, false),
    silverWrap: makeMli(tex.silverFoil, 0xffffff, 0.88, 0.88, false),
    silverFoil: makeMli(tex.silverFoil, 0xffffff, 0.88, 0.88, true),
    titanium: new MeshStandardMaterial({
      color: 0x989fa8,
      bumpMap: tex.metal.bumpMap ?? null,
      bumpScale: 0.004,
      roughnessMap: tex.metal.roughnessMap ?? null,
      metalness: 0.86,
      roughness: 1,
      envMapIntensity: 1.25,
      side: DoubleSide,
    }),
    carbon: new MeshStandardMaterial({
      color: 0xffffff,
      map: tex.carbon.map ?? null,
      normalMap: tex.carbon.normalMap ?? null,
      normalScale: carbonNormalScale,
      roughnessMap: tex.carbon.roughnessMap ?? null,
      metalness: 0.3,
      roughness: 1,
      envMapIntensity: 1.1,
      side: DoubleSide,
    }),
    ceramic: new MeshStandardMaterial({
      color: 0xf4f1ea,
      metalness: 0.04,
      roughness: 0.36,
      envMapIntensity: 0.9,
      side: DoubleSide,
    }),
    baffle: new MeshStandardMaterial({
      color: 0x0b0e13,
      metalness: 0.06,
      roughness: 0.95,
      envMapIntensity: 0.25,
      side: DoubleSide,
    }),
    niobium: new MeshStandardMaterial({
      color: 0x56505a,
      bumpMap: tex.metal.bumpMap ?? null,
      bumpScale: 0.005,
      metalness: 0.9,
      roughness: 0.34,
      envMapIntensity: 1.3,
      side: DoubleSide,
    }),
    radiator: new MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.radiator.map ?? null,
      bumpMap: tex.radiator.bumpMap ?? null,
      bumpScale: 0.006,
      metalness: 0.54,
      roughness: 0.16,
      clearcoat: 0.72,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
      side: DoubleSide,
    }),
    sarArray: new MeshStandardMaterial({
      color: 0xffffff,
      map: tex.sar.map ?? null,
      bumpMap: tex.sar.bumpMap ?? null,
      bumpScale: 0.006,
      metalness: 0.74,
      roughness: 0.3,
      envMapIntensity: 1.25,
      side: DoubleSide,
    }),
    coil: new MeshStandardMaterial({
      color: 0xffffff,
      map: tex.coil.map ?? null,
      bumpMap: tex.coil.bumpMap ?? null,
      bumpScale: 0.009,
      metalness: 0.88,
      roughness: 0.28,
      envMapIntensity: 1.3,
    }),
    plume: new MeshBasicMaterial({
      color: 0x4ae8ff,
      transparent: true,
      opacity: 0.24,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    }),
    beaconWarm: new MeshStandardMaterial({
      color: 0xffd28a,
      emissive: 0xff9f2e,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    }),
    busTrim: new MeshStandardMaterial({
      color: 0x303844,
      metalness: 0.68,
      roughness: 0.42,
      transparent: true,
    }),
    busRadiator: new MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.radiator.map ?? null,
      bumpMap: tex.radiator.bumpMap ?? null,
      bumpScale: 0.005,
      metalness: 0.56,
      roughness: 0.18,
      clearcoat: 0.65,
      envMapIntensity: 1.35,
      transparent: true,
    }),
    busTape: new MeshStandardMaterial({
      color: 0xd99228,
      metalness: 0.78,
      roughness: 0.28,
      transparent: true,
    }),
    harness: new MeshStandardMaterial({
      color: 0xd96e26,
      metalness: 0.32,
      roughness: 0.5,
    }),
  }

  OWNED_TEXTURES.set(finishes, tex.all)
  return finishes
}

/**
 * Synchronize the bus exterior blanket and surface-patch translucency for X-ray / exploded views.
 * @param finishes - shared bench materials.
 * @param xray - blend factor in `[0, 1]`, where `1` reveals internal bays.
 * @param minOpacity - target foil opacity at `xray === 1`.
 */
export function setBusXray(finishes: Finishes, xray: number, minOpacity: number): void {
  const foilOpacity = 1 - (1 - minOpacity) * xray
  const detailOpacity = 1 - (1 - minOpacity * 0.75) * xray
  const writeDepth = xray < 0.5
  finishes.foil.opacity = foilOpacity
  finishes.foil.depthWrite = writeDepth
  for (const material of [finishes.silverFoil, finishes.busTrim, finishes.busRadiator, finishes.busTape]) {
    material.opacity = detailOpacity
    material.depthWrite = writeDepth
  }
}

/**
 * Gently breathe emissive thruster plasma, optical apertures, and status beacons.
 * @param finishes - shared bench materials.
 * @param time - elapsed bench clock in seconds.
 * @param reducedMotion - freezes animation at resting intensities when `true`.
 */
export function pulseFinishes(finishes: Finishes, time: number, reducedMotion: boolean): void {
  if (reducedMotion) {
    finishes.glow.emissiveIntensity = 1.9
    finishes.plume.opacity = 0.24
    finishes.beaconWarm.emissiveIntensity = 1.6
    return
  }
  const slow = 0.5 + 0.5 * Math.sin(time * 2.4)
  const plasma = 0.5 + 0.5 * Math.sin(time * 9.5)
  finishes.glow.emissiveIntensity = 1.72 + slow * 0.34 + plasma * 0.12
  finishes.plume.opacity = 0.19 + plasma * 0.08 + slow * 0.03
  finishes.beaconWarm.emissiveIntensity = 1.15 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(time * 1.9), 2)
}

/**
 * Release the finishes' GPU materials and procedural textures.
 * @param finishes - the materials a bench created.
 */
export function disposeFinishes(finishes: Finishes): void {
  const materials: readonly Material[] = [
    finishes.foil, finishes.metal, finishes.dark, finishes.white, finishes.cell, finishes.glass, finishes.copper,
    finishes.glow, finishes.seam, finishes.gold, finishes.goldWrap, finishes.silverWrap, finishes.silverFoil,
    finishes.titanium, finishes.carbon, finishes.ceramic, finishes.baffle, finishes.niobium, finishes.radiator,
    finishes.sarArray, finishes.coil, finishes.plume, finishes.beaconWarm, finishes.busTrim, finishes.busRadiator,
    finishes.busTape, finishes.harness,
  ]
  for (const material of materials) material.dispose()
  const textures = OWNED_TEXTURES.get(finishes)
  if (textures !== undefined) {
    for (const texture of textures) texture.dispose()
    OWNED_TEXTURES.delete(finishes)
  }
}

/**
 * Release the geometries of a model the bench removes.
 * @param model - the model root.
 */
export function disposeModel(model: Object3D): void {
  model.traverse((node) => {
    const geometry = (node as Partial<Mesh>).geometry
    if (geometry !== undefined) geometry.dispose()
  })
}

/**
 * One builder per catalog shape: adds the meshes of a part of size `s` to `g`.
 * Every builder appends a solid, raycastable primary outer mesh as the final
 * direct child of `g` so pointer/test targeting of `children.at(-1)` always hits.
 */
const BUILDERS: Record<PartShape, (g: Group, s: number, f: Finishes) => void> = {
  wing: (g, s, f) => {
    const yoke = s * 0.14
    const panels = s >= 3 ? 4 : 3
    const panelW = s * 0.42
    const pitch = (s - yoke) / panels
    const panelL = pitch * 0.945
    const frameT = Math.max(s * 0.011, 0.008)
    const rimW = s * 0.013

    // Solar Array Drive Assembly (SADA) rotary actuator drum & bolted flange.
    flange(g, 0, s * 0.048, s * 0.016, 8, f.titanium, f.metal)
    put(g, new CylinderGeometry(s * 0.032, s * 0.036, s * 0.048, 20), f.dark, [0, s * 0.038, 0])
    put(g, new CylinderGeometry(s * 0.038, s * 0.038, s * 0.012, 20), f.gold, [0, s * 0.056, 0])
    put(g, new BoxGeometry(s * 0.072, s * 0.018, s * 0.028), f.metal, [0, s * 0.072, 0])

    // Carbon-fiber A-frame deployment yoke truss spanning SADA to the first panel root.
    const rootY = yoke + pitch * 0.028
    strut(g, [-s * 0.026, s * 0.074, 0], [-panelW * 0.39, rootY, 0], s * 0.007, f.carbon, 8)
    strut(g, [s * 0.026, s * 0.074, 0], [panelW * 0.39, rootY, 0], s * 0.007, f.carbon, 8)
    strut(g, [0, s * 0.074, 0], [0, rootY, 0], s * 0.0055, f.titanium, 8)
    strut(g, [-panelW * 0.21, s * 0.106, 0], [panelW * 0.21, s * 0.106, 0], s * 0.0042, f.metal, 8)

    for (let i = 0; i < panels; i++) {
      const cy = yoke + pitch * (i + 0.5)
      // CFRP honeycomb backing substrate.
      const backing = put(g, new BoxGeometry(panelW, panelL, frameT * 0.62), f.carbon, [0, cy, -frameT * 0.16])
      outline(backing, f.seam)

      // Brushed aluminium perimeter edge frame rails.
      for (const sx of [-1, 1] as const) {
        put(g, new BoxGeometry(rimW, panelL + rimW * 0.4, frameT * 1.15), f.metal, [sx * (panelW / 2 - rimW * 0.35), cy, 0])
      }
      for (const sy of [-1, 1] as const) {
        put(g, new BoxGeometry(panelW, rimW, frameT * 1.15), f.metal, [0, cy + sy * (panelL / 2 - rimW * 0.35), 0])
      }

      // Rear structural cross-stiffeners and copper power transfer bus strip.
      put(g, new BoxGeometry(panelW * 0.06, panelL * 0.94, frameT * 0.35), f.copper, [0, cy, -frameT * 0.56])
      for (const ry of [-0.28, 0.28] as const) {
        put(g, new BoxGeometry(panelW * 0.92, rimW * 0.6, frameT * 0.35), f.titanium, [0, cy + panelL * ry, -frameT * 0.52])
      }
      // Corner hold-down & release mechanism (HDRM) titanium cup bosses.
      for (const sx of [-1, 1] as const) {
        const bossAt = [sx * panelW * 0.44, cy, 0] as const
        put(g, new CylinderGeometry(s * 0.011, s * 0.013, frameT * 1.45, 10), f.gold, bossAt, [HALF_PI, 0, 0], false)
      }

      // Twin spring-loaded inter-panel deployment hinges along panel seams.
      if (i > 0) {
        const hy = yoke + pitch * i
        for (const hx of [-0.34, 0.34] as const) {
          put(g, new CylinderGeometry(s * 0.01, s * 0.01, s * 0.048, 12), f.titanium, [panelW * hx, hy, 0], [0, 0, HALF_PI])
          put(g, new CylinderGeometry(s * 0.013, s * 0.013, s * 0.014, 10), f.gold, [panelW * hx, hy, 0], [0, 0, HALF_PI])
        }
        // Flexible flat-cable jumper crossing the hinge line on the rear face.
        put(g, new BoxGeometry(s * 0.03, pitch * 0.08, frameT * 0.3), f.harness, [0, hy, -frameT * 0.58])
      }

      // Active GaAs solar cell surfaces (subtle twin string divider strips).
      const cellW = panelW - rimW * 1.8
      const cellL = panelL - rimW * 1.8
      for (const dx of [-0.165, 0.165] as const) {
        put(g, new BoxGeometry(s * 0.004, cellL, frameT * 0.35), f.metal, [panelW * dx, cy, frameT * 0.42], [0, 0, 0], false)
      }
      if (i < panels - 1) {
        put(g, new BoxGeometry(cellW, cellL, frameT * 0.52), f.cell, [0, cy, frameT * 0.28])
      }
    }

    // Subtle deploy-tip stiffener bumper bar at the wing outer edge.
    const tipY = yoke + pitch * panels - pitch * 0.018
    put(g, new CylinderGeometry(s * 0.006, s * 0.006, panelW * 0.88, 8), f.titanium, [0, tipY, 0], [0, 0, HALF_PI])

    // Final direct child: outermost solid solar cell panel for reliable picking.
    const outerY = yoke + pitch * (panels - 0.5)
    put(g, new BoxGeometry(panelW - rimW * 1.8, panelL - rimW * 1.8, frameT * 0.52), f.cell, [0, outerY, frameT * 0.28])
  },

  bodyPanel: (g, s, f) => {
    const w = s * 0.52
    const t = s * 0.018
    // Standoff mounting pads and corner fasteners lifting the substrate off the bus face.
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        put(g, new CylinderGeometry(s * 0.02, s * 0.024, t * 0.9, 10), f.titanium, [sx * w * 0.44, t * 0.4, sz * w * 0.44])
        put(g, new CylinderGeometry(s * 0.009, s * 0.009, t * 0.4, 6), f.gold, [sx * w * 0.44, t * 1.4, sz * w * 0.44], [0, 0, 0], false)
      }
    }
    const tray = put(g, beveledBox(w, t * 0.85, w, s * 0.005), f.metal, [0, t * 0.9, 0])
    outline(tray, f.seam)
    // Bypass diode junction box along one edge.
    put(g, new BoxGeometry(w * 0.26, t * 0.95, s * 0.036), f.dark, [0, t * 1.0, w * 0.47])
    put(g, new CylinderGeometry(s * 0.008, s * 0.008, s * 0.02, 8), f.gold, [w * 0.06, t * 1.0, w * 0.51], [HALF_PI, 0, 0], false)
    // String divider rails.
    for (const sx of [-0.16, 0.16] as const) {
      put(g, new BoxGeometry(s * 0.005, t * 0.35, w * 0.88), f.metal, [w * sx, t * 1.48, 0], [0, 0, 0], false)
    }
    // Primary GaAs cell sheet (last child).
    put(g, new BoxGeometry(w * 0.9, t * 0.45, w * 0.9), f.cell, [0, t * 1.32, 0])
  },

  battery: (g, s, f) => {
    // Mounting ear rails along base perimeter.
    for (const sz of [-1, 1] as const) {
      put(g, new BoxGeometry(s * 1.08, s * 0.055, s * 0.11), f.titanium, [0, -s * 0.25, sz * s * 0.34])
      for (const sx of [-0.45, 0, 0.45] as const) {
        put(g, new CylinderGeometry(s * 0.022, s * 0.022, s * 0.035, 6), f.metal, [s * sx, -s * 0.21, sz * s * 0.35], [0, 0, 0], false)
      }
    }
    // Side heat-sink cooling fins.
    for (let i = -3; i <= 3; i++) {
      put(g, new BoxGeometry(s * 0.022, s * 0.42, s * 0.74), f.titanium, [i * s * 0.125, -s * 0.02, 0])
    }
    // Prismatic / cylindrical Li-ion cell bank bands & copper inter-cell busbars.
    for (const x of [-0.31, -0.105, 0.105, 0.31] as const) {
      put(g, beveledBox(s * 0.16, s * 0.56, s * 0.56, s * 0.018), f.metal, [s * x, s * 0.01, 0])
      put(g, new BoxGeometry(s * 0.11, s * 0.04, s * 0.44), f.copper, [s * x, s * 0.295, 0])
      for (const sz of [-0.15, 0.15] as const) {
        put(g, new CylinderGeometry(s * 0.024, s * 0.024, s * 0.045, 10), f.gold, [s * x, s * 0.315, s * sz], [0, 0, 0], false)
      }
    }
    // Cross-busbar collector rails and BMS umbilical plug.
    for (const sz of [-0.21, 0.21] as const) {
      put(g, new BoxGeometry(s * 0.84, s * 0.025, s * 0.045), f.harness, [0, s * 0.305, s * sz])
    }
    put(g, beveledBox(s * 0.1, s * 0.16, s * 0.28, s * 0.012), f.dark, [s * 0.51, s * 0.06, 0])
    put(g, new CylinderGeometry(s * 0.032, s * 0.032, s * 0.05, 12), f.gold, [s * 0.56, s * 0.09, -s * 0.06], [0, 0, HALF_PI])
    put(g, new CylinderGeometry(s * 0.026, s * 0.026, s * 0.05, 12), f.copper, [s * 0.56, s * 0.03, s * 0.06], [0, 0, HALF_PI])
    put(g, new SphereGeometry(s * 0.022, 10, 8), f.glow, [s * 0.48, s * 0.2, s * 0.28], [0, 0, 0], false)
    // Main beveled anodized chassis block (last child).
    const body = put(g, beveledBox(s * 0.98, s * 0.52, s * 0.68, s * 0.028), f.dark, [0, 0, 0])
    outline(body, f.seam)
  },

  camera: (g, s, f) => {
    // Bolted vibration-isolated mounting flange.
    flange(g, 0, s * 0.34, s * 0.045, 12, f.titanium, f.metal)
    for (let i = 0; i < 4; i++) {
      const a = i * HALF_PI + Math.PI / 4
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      strut(g, [ca * s * 0.31, s * 0.045, sa * s * 0.31], [ca * s * 0.27, s * 0.18, sa * s * 0.27], s * 0.016, f.metal, 8)
    }
    // Aft focal-plane thermal ring and side avionics readout box with cooling fins.
    put(g, new CylinderGeometry(s * 0.29, s * 0.31, s * 0.16, 32), f.dark, [0, s * 0.14, 0])
    put(g, beveledBox(s * 0.22, s * 0.26, s * 0.28, s * 0.016), f.dark, [s * 0.32, s * 0.24, 0])
    for (let i = -2; i <= 2; i++) {
      put(g, new BoxGeometry(s * 0.022, s * 0.22, s * 0.016), f.metal, [s * 0.43, s * 0.24, i * s * 0.05])
    }
    put(g, new CylinderGeometry(s * 0.024, s * 0.024, s * 0.06, 10), f.gold, [s * 0.34, s * 0.1, s * 0.13])

    // Main Z-93 white optical barrel with silver MLI thermal collar & stiffening rings.
    put(g, new CylinderGeometry(s * 0.265, s * 0.29, s * 0.56, 36), f.white, [0, s * 0.49, 0])
    put(g, new CylinderGeometry(s * 0.286, s * 0.294, s * 0.18, 32), f.silverWrap, [0, s * 0.36, 0])
    for (const ry of [0.26, 0.46, 0.67] as const) {
      put(g, new TorusGeometry(s * 0.285 - ry * s * 0.02, s * 0.015, 8, 36), f.titanium, [0, s * ry, 0], [HALF_PI, 0, 0])
    }
    // Gold lens cell bezel with bolt ring.
    put(g, new CylinderGeometry(s * 0.29, s * 0.275, s * 0.075, 36), f.dark, [0, s * 0.785, 0])
    ringBolts(g, s * 0.825, s * 0.26, 12, s * 0.01, s * 0.014, f.gold)

    // Slanted optical sunshade baffle with internal knife-edge matte vanes.
    baffleHood(g, s * 0.81, s * 0.275, s * 0.325, s * 0.19, 0.22, 3, f.dark, f.baffle, f.titanium)

    // Dark recessed optical chamber behind the lens.
    put(g, new CylinderGeometry(s * 0.225, s * 0.225, s * 0.03, 32), f.baffle, [0, s * 0.79, 0], [0, 0, 0], false)
    // Convex iridescent AR-coated primary objective lens centered on its dome (last child).
    const lens = new SphereGeometry(s * 0.34, 32, 16, 0, TAU, 0, 0.72)
    lens.scale(1, 0.38, 1)
    lens.translate(0, -s * 0.11, 0)
    put(g, lens, f.glass, [0, s * 0.83, 0])
  },

  telescope: (g, s, f) => {
    // Heavy bolted base ring and aft instrument/cryo deck wrapped in gold MLI.
    flange(g, 0, s * 0.36, s * 0.045, 16, f.titanium, f.metal)
    put(g, new CylinderGeometry(s * 0.33, s * 0.35, s * 0.17, 36), f.goldWrap, [0, s * 0.125, 0])
    // Twin side focal-plane radiator electronics modules.
    for (const sx of [-1, 1] as const) {
      put(g, beveledBox(s * 0.12, s * 0.2, s * 0.26, s * 0.012), f.dark, [sx * s * 0.35, s * 0.14, 0])
      put(g, new BoxGeometry(s * 0.018, s * 0.16, s * 0.22), f.radiator, [sx * s * 0.412, s * 0.14, 0])
    }

    // Woven CFRP optical metering tube with Z-93 thermal shroud band & stiffening rings.
    put(g, new CylinderGeometry(s * 0.305, s * 0.312, s * 0.62, 40), f.carbon, [0, s * 0.51, 0])
    put(g, new CylinderGeometry(s * 0.314, s * 0.318, s * 0.28, 40), f.white, [0, s * 0.48, 0])
    for (const ry of [0.22, 0.34, 0.62, 0.79] as const) {
      put(g, new CylinderGeometry(s * 0.332, s * 0.332, s * 0.032, 40), f.titanium, [0, s * ry, 0])
      ringBolts(g, s * (ry + 0.018), s * 0.322, 16, s * 0.007, s * 0.009, f.metal)
    }
    // 6 longitudinal structural longeron ribs along the barrel.
    for (let i = 0; i < 6; i++) {
      const a = (TAU * i) / 6
      const ribAt = [Math.cos(a) * s * 0.322, s * 0.505, Math.sin(a) * s * 0.322] as const
      put(g, new BoxGeometry(s * 0.022, s * 0.58, s * 0.028), f.metal, ribAt, [0, -a, 0])
    }

    // Deep slanted sunshade hood with 4 internal stray-light baffle rings.
    baffleHood(g, s * 0.805, s * 0.312, s * 0.365, s * 0.22, 0.28, 4, f.white, f.baffle, f.titanium)

    // Recessed matte cavity + Ritchey-Chretien primary mirror (deep iridescent glass).
    put(g, new CylinderGeometry(s * 0.295, s * 0.295, s * 0.04, 36), f.baffle, [0, s * 0.72, 0], [0, 0, 0], false)
    put(g, new CylinderGeometry(s * 0.282, s * 0.282, s * 0.022, 36), f.glass, [0, s * 0.76, 0])
    // Central primary baffle cone.
    put(g, new CylinderGeometry(s * 0.055, s * 0.085, s * 0.11, 20), f.baffle, [0, s * 0.81, 0])

    // Four-vane spider assembly supporting the Cassegrain secondary mirror cell.
    for (const a of [0, HALF_PI, Math.PI, HALF_PI * 3] as const) {
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      strut(g, [ca * s * 0.31, s * 0.86, sa * s * 0.31], [ca * s * 0.085, s * 0.905, sa * s * 0.085], s * 0.006, f.carbon, 6)
    }
    put(g, new CylinderGeometry(s * 0.095, s * 0.082, s * 0.075, 24), f.dark, [0, s * 0.905, 0])
    put(g, new TorusGeometry(s * 0.092, s * 0.009, 8, 24), f.gold, [0, s * 0.942, 0], [HALF_PI, 0, 0])
    // Solid secondary mirror back cap (outermost centered mesh, last child).
    put(g, new CylinderGeometry(s * 0.086, s * 0.092, s * 0.025, 24), f.titanium, [0, s * 0.948, 0])
  },

  sar: (g, s, f) => {
    const span = s
    const chord = s * 0.31
    const deckY = s * 0.16
    const segments = 3
    const segW = span / segments

    // Bolted pedestal flange & azimuth/tilt elevation yoke.
    flange(g, 0, s * 0.075, s * 0.018, 8, f.titanium, f.metal)
    put(g, new CylinderGeometry(s * 0.042, s * 0.052, s * 0.09, 20), f.dark, [0, s * 0.06, 0])
    put(g, beveledBox(s * 0.14, s * 0.04, s * 0.1, s * 0.008), f.titanium, [0, s * 0.105, 0])

    // Four angled carbon-fiber backing truss struts stabilizing the wide wing.
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const root = [sx * s * 0.05, s * 0.055, sz * s * 0.032] as const
        const tip = [sx * span * 0.34, deckY - s * 0.016, sz * chord * 0.34] as const
        strut(g, root, tip, s * 0.008, f.carbon, 8)
      }
      strut(g, [sx * s * 0.05, s * 0.085, 0], [sx * span * 0.18, deckY - s * 0.016, 0], s * 0.007, f.metal, 8)
    }

    // Rear copper waveguide distribution bus & T/R RF module enclosures.
    put(g, new BoxGeometry(span * 0.88, s * 0.014, s * 0.026), f.copper, [0, deckY - s * 0.024, 0])
    for (let i = -2; i <= 2; i++) {
      put(g, beveledBox(s * 0.09, s * 0.028, chord * 0.42, s * 0.004), f.dark, [i * span * 0.17, deckY - s * 0.026, 0])
    }

    // Three hinged phased-array antenna panels with aluminium perimeter frames.
    for (let i = 0; i < segments; i++) {
      const cx = (i - 1) * segW
      const pw = segW * 0.97
      const chassis = put(g, beveledBox(pw, s * 0.028, chord, s * 0.005), f.metal, [cx, deckY, 0])
      outline(chassis, f.seam)
      // Active microstrip sub-array patch tile (two tiles per wing segment).
      for (const sub of [-0.245, 0.245] as const) {
        put(g, new BoxGeometry(pw * 0.46, s * 0.008, chord * 0.86), f.sarArray, [cx + pw * sub, deckY + s * 0.016, 0])
      }
      put(g, new BoxGeometry(s * 0.008, s * 0.01, chord * 0.92), f.titanium, [cx, deckY + s * 0.016, 0])
      if (i > 0) {
        const hx = (i - 1.5) * segW
        for (const sz of [-0.36, 0.36] as const) {
          put(g, new CylinderGeometry(s * 0.011, s * 0.011, s * 0.04, 10), f.gold, [hx, deckY, chord * sz], [HALF_PI, 0, 0])
        }
      }
    }
    // Center primary patch face plate (last child for crisp picking).
    put(g, new BoxGeometry(segW * 0.88, s * 0.009, chord * 0.84), f.sarArray, [0, deckY + s * 0.018, 0])
  },

  reflector: (g, s, f) => {
    const r = s * 0.46
    const depth = s * 0.165
    const dishY = s * 0.29
    const feedY = s * 0.65

    // Gimbal pedestal wrapped with gold thermal boot.
    flange(g, 0, s * 0.1, s * 0.025, 10, f.titanium, f.metal)
    put(g, new CylinderGeometry(s * 0.048, s * 0.062, s * 0.16, 20), f.goldWrap, [0, s * 0.105, 0])
    put(g, new CylinderGeometry(s * 0.078, s * 0.078, s * 0.06, 20), f.dark, [0, s * 0.21, 0])
    put(g, new CylinderGeometry(s * 0.036, s * 0.036, s * 0.13, 16), f.titanium, [0, s * 0.23, 0], [0, 0, HALF_PI])

    // Rear structural backing hub & 6 radial stiffening ribs hugging the parabolic contour.
    put(g, new CylinderGeometry(r * 0.28, r * 0.22, s * 0.04, 24), f.carbon, [0, dishY - s * 0.024, 0])
    for (let i = 0; i < 6; i++) {
      const a = (TAU * i) / 6
      strut(
        g,
        [Math.cos(a) * r * 0.2, dishY - s * 0.028, Math.sin(a) * r * 0.2],
        [Math.cos(a) * r * 0.92, dishY + depth * 0.82 - s * 0.02, Math.sin(a) * r * 0.92],
        s * 0.009,
        f.carbon,
        8,
      )
    }

    // Thick-walled white composite parabolic reflector dish + metallic trim ring.
    put(g, reflectorDish(r, depth, s * 0.018, 44), f.white, [0, dishY, 0])
    put(g, new TorusGeometry(r + s * 0.009, s * 0.009, 8, 44), f.titanium, [0, dishY + depth + s * 0.004, 0], [HALF_PI, 0, 0])

    // Exact 3-leg carbon-fiber tripod connecting dish inner rim directly to the Ku-band feed box.
    const legR = r * 0.78
    const legBaseY = dishY + depth * (legR / r) ** 2
    for (let i = 0; i < 3; i++) {
      const a = (TAU * i) / 3
      const foot = [Math.cos(a) * legR, legBaseY, Math.sin(a) * legR] as const
      const top = [Math.cos(a) * s * 0.055, feedY, Math.sin(a) * s * 0.055] as const
      strut(g, foot, top, s * 0.0085, f.carbon, 8)
      put(g, new CylinderGeometry(s * 0.018, s * 0.018, s * 0.014, 10), f.metal, foot, [0, 0, 0], false)
    }
    // Waveguide coax run following one tripod leg into the hub.
    strut(g, [legR * 0.94, legBaseY + s * 0.01, 0], [s * 0.06, feedY - s * 0.01, 0], s * 0.005, f.gold, 6)

    // Corrugated feed horn aimed back into the parabolic bowl.
    put(g, corrugatedHorn(s * 0.024, s * 0.062, s * 0.095, 5), f.copper, [0, feedY - s * 0.02, 0], [Math.PI, 0, 0])
    // Ku-band transceiver feed housing cap (solid outermost mesh, last child).
    const feedBox = put(g, beveledBox(s * 0.145, s * 0.095, s * 0.145, s * 0.012), f.gold, [0, feedY + s * 0.03, 0])
    outline(feedBox, f.seam)
  },

  whipArray: (g, s, f) => {
    flange(g, 0, s * 0.25, s * 0.02, 8, f.titanium, f.metal)
    const chassis = put(g, beveledBox(s * 0.42, s * 0.115, s * 0.42, s * 0.014), f.dark, [0, s * 0.075, 0])
    outline(chassis, f.seam)
    // Machined cooling ribs on sides of combiner box.
    for (const sx of [-1, 1] as const) {
      for (let i = -2; i <= 2; i++) {
        put(g, new BoxGeometry(s * 0.016, s * 0.075, s * 0.018), f.metal, [sx * s * 0.214, s * 0.075, i * s * 0.065])
      }
    }
    // 4 gently canted turnstile quad-whip dipoles with SMA boots, loading coils & anti-static tips.
    const corners = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const
    for (const [cx, cz] of corners) {
      const bx = s * 0.145 * cx
      const bz = s * 0.145 * cz
      const tx = s * 0.24 * cx
      const tz = s * 0.24 * cz
      put(g, new CylinderGeometry(s * 0.024, s * 0.032, s * 0.038, 12), f.gold, [bx, s * 0.145, bz])
      put(g, new CylinderGeometry(s * 0.018, s * 0.018, s * 0.028, 12), f.ceramic, [bx, s * 0.174, bz])
      strut(g, [bx, s * 0.185, bz], [tx, s * 0.94, tz], s * 0.0085, f.copper, 8)
      // Mid-mast inductive loading coil sleeve.
      const mx = (bx + tx) * 0.48
      const mz = (bz + tz) * 0.48
      const dx = (tx - bx) * 0.08
      const dz = (tz - bz) * 0.08
      strut(g, [mx - dx, s * 0.48, mz - dz], [mx + dx, s * 0.56, mz + dz], s * 0.018, f.coil, 12)
      put(g, new SphereGeometry(s * 0.016, 10, 8), f.white, [tx, s * 0.95, tz])
    }
    // Central RF combiner radome cap (solid centered last child).
    put(g, new CylinderGeometry(s * 0.1, s * 0.125, s * 0.04, 20), f.white, [0, s * 0.15, 0])
  },

  helixArray: (g, s, f) => {
    // Ground-plane mounting frame & perimeter stiffening rim.
    put(g, new CylinderGeometry(s * 0.32, s * 0.36, s * 0.032, 24), f.titanium, [0, s * 0.016, 0])
    const deck = put(g, beveledBox(s * 0.98, s * 0.056, s * 0.98, s * 0.014), f.metal, [0, s * 0.052, 0])
    outline(deck, f.seam)
    // Perimeter choke lip framing the 3x3 GNSS L-band element array.
    for (const side of [-1, 1] as const) {
      put(g, new BoxGeometry(s * 0.98, s * 0.028, s * 0.028), f.titanium, [0, s * 0.092, side * s * 0.476])
      put(g, new BoxGeometry(s * 0.028, s * 0.028, s * 0.924), f.titanium, [side * s * 0.476, s * 0.092, 0])
    }
    // Corner fiducial bolts & gold alignment brackets.
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        put(g, new CylinderGeometry(s * 0.018, s * 0.018, s * 0.02, 6), f.gold, [sx * s * 0.44, s * 0.11, sz * s * 0.44], [0, 0, 0], false)
      }
    }
    // 3x3 array of true 3D copper helical antennas around white dielectric cores.
    const baseY = s * 0.08
    for (let ix = -1; ix <= 1; ix++) {
      for (let iz = -1; iz <= 1; iz++) {
        const px = s * 0.285 * ix
        const pz = s * 0.285 * iz
        // Dark anodized cavity choke cup.
        put(g, new CylinderGeometry(s * 0.088, s * 0.096, s * 0.048, 18), f.dark, [px, baseY + s * 0.024, pz])
        put(g, new TorusGeometry(s * 0.084, s * 0.008, 6, 18), f.gold, [px, baseY + s * 0.048, pz], [HALF_PI, 0, 0])
        // Tapered ceramic support mast & true 3D helical conductor coil.
        put(g, new CylinderGeometry(s * 0.028, s * 0.04, s * 0.29, 14), f.ceramic, [px, baseY + s * 0.175, pz])
        put(g, helixCoil(s * 0.068, s * 0.28, 4.5, s * 0.009), f.copper, [px, baseY + s * 0.042, pz])
        put(g, new SphereGeometry(s * 0.032, 12, 8), f.white, [px, baseY + s * 0.325, pz])
      }
    }
    // Central gold calibration disc / primary element cap (last child).
    put(g, new CylinderGeometry(s * 0.052, s * 0.058, s * 0.028, 16), f.gold, [0, baseY + s * 0.338, 0])
  },

  spectrometer: (g, s, f) => {
    flange(g, 0, s * 0.32, s * 0.03, 10, f.titanium, f.metal)
    // Main optical bench chassis with partial gold MLI thermal blanket.
    const bench = put(g, beveledBox(s * 0.68, s * 0.44, s * 0.56, s * 0.024), f.dark, [0, s * 0.25, 0])
    outline(bench, f.seam)
    put(g, new BoxGeometry(s * 0.42, s * 0.39, s * 0.58), f.goldWrap, [s * 0.08, s * 0.24, 0])
    // Filter-wheel drum housing on the +Z side.
    put(g, new CylinderGeometry(s * 0.145, s * 0.145, s * 0.075, 24), f.titanium, [s * 0.11, s * 0.28, s * 0.31], [HALF_PI, 0, 0])
    // Stirling cryocooler cold-head with radial cooling fins on -Z side.
    put(g, new CylinderGeometry(s * 0.075, s * 0.085, s * 0.16, 20), f.metal, [-s * 0.14, s * 0.24, -s * 0.34], [HALF_PI, 0, 0])
    for (const fz of [-0.3, -0.34, -0.38] as const) {
      put(g, new CylinderGeometry(s * 0.105, s * 0.105, s * 0.014, 20), f.titanium, [-s * 0.14, s * 0.24, s * fz], [HALF_PI, 0, 0])
    }
    // Side OSR passive thermal radiator firmly mounted with brackets & twin copper heat pipes (no floating gap).
    const radX = -s * 0.43
    put(g, beveledBox(s * 0.03, s * 0.5, s * 0.56, s * 0.005), f.metal, [radX, s * 0.31, 0])
    put(g, new BoxGeometry(s * 0.012, s * 0.44, s * 0.5), f.radiator, [radX - s * 0.014, s * 0.31, 0])
    for (const sz of [-0.18, 0.18] as const) {
      strut(g, [-s * 0.33, s * 0.18, s * sz], [radX + s * 0.012, s * 0.18, s * sz], s * 0.014, f.titanium, 8)
      strut(g, [-s * 0.33, s * 0.4, s * sz], [radX + s * 0.012, s * 0.4, s * sz], s * 0.014, f.titanium, 8)
    }
    for (const sz of [-0.08, 0.08] as const) {
      strut(g, [-s * 0.31, s * 0.29, s * sz], [radX + s * 0.012, s * 0.31, s * sz], s * 0.012, f.copper, 8)
    }
    // Calibration white diffuser paddle bracket near the collimating barrel.
    strut(g, [-s * 0.06, s * 0.47, 0], [-s * 0.14, s * 0.62, 0], s * 0.01, f.metal, 6)
    put(g, new BoxGeometry(s * 0.09, s * 0.016, s * 0.12), f.ceramic, [-s * 0.16, s * 0.64, 0], [0, 0, 0.45])

    // Precision collimating slit telescope & slanted sunshade baffle.
    put(g, new CylinderGeometry(s * 0.185, s * 0.195, s * 0.06, 24), f.titanium, [s * 0.11, s * 0.5, 0])
    put(g, new CylinderGeometry(s * 0.155, s * 0.165, s * 0.28, 28), f.carbon, [s * 0.11, s * 0.66, 0])
    put(g, new TorusGeometry(s * 0.162, s * 0.012, 8, 28), f.gold, [s * 0.11, s * 0.72, 0], [HALF_PI, 0, 0])
    const hood = new Group()
    hood.position.set(s * 0.11, 0, 0)
    ringBolts(hood, s * 0.532, s * 0.168, 8, s * 0.009, s * 0.012, f.metal)
    baffleHood(hood, s * 0.79, s * 0.155, s * 0.195, s * 0.14, 0.26, 2, f.metal, f.baffle, f.dark)
    g.add(hood)
    // Solid AR-coated spectrometer entrance window (last child).
    put(g, new CylinderGeometry(s * 0.142, s * 0.142, s * 0.025, 24), f.glass, [s * 0.11, s * 0.805, 0])
  },

  whip: (g, s, f) => {
    flange(g, 0, s * 0.068, s * 0.02, 6, f.titanium, f.metal)
    put(g, new CylinderGeometry(s * 0.04, s * 0.052, s * 0.055, 16), f.dark, [0, s * 0.048, 0])
    put(g, new CylinderGeometry(s * 0.028, s * 0.032, s * 0.032, 16), f.ceramic, [0, s * 0.09, 0])
    // Flexible spring-coil deployment hinge & inductive base matcher.
    put(g, new CylinderGeometry(s * 0.022, s * 0.022, s * 0.065, 14), f.coil, [0, s * 0.135, 0])
    put(g, new CylinderGeometry(s * 0.018, s * 0.018, s * 0.022, 12), f.gold, [0, s * 0.175, 0])
    // Mid-section tuning collar and upper slender element.
    put(g, new CylinderGeometry(s * 0.016, s * 0.016, s * 0.045, 12), f.titanium, [0, s * 0.56, 0])
    put(g, new SphereGeometry(s * 0.018, 12, 8), f.white, [0, s * 0.985, 0])
    // Primary tapered copper-beryllium whip mast (last child).
    put(g, new CylinderGeometry(s * 0.007, s * 0.014, s * 0.8, 12), f.copper, [0, s * 0.58, 0])
  },

  patch: (g, s, f) => {
    // Machined recessed aluminium RF cavity tray with corner mounting screws.
    const tray = put(g, beveledBox(s, s * 0.072, s, s * 0.016), f.metal, [0, s * 0.036, 0])
    outline(tray, f.seam)
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const boltAt = [sx * s * 0.42, s * 0.078, sz * s * 0.42] as const
        put(g, new CylinderGeometry(s * 0.034, s * 0.034, s * 0.022, 6), f.titanium, boltAt, [0, 0, 0], false)
      }
    }
    // Side SMA coaxial feed port.
    put(g, new CylinderGeometry(s * 0.024, s * 0.024, s * 0.06, 10), f.gold, [s * 0.51, s * 0.036, 0], [0, 0, HALF_PI])
    // Raised protective border walls around the ceramic substrate.
    for (const side of [-1, 1] as const) {
      put(g, new BoxGeometry(s * 0.96, s * 0.032, s * 0.055), f.dark, [0, s * 0.084, side * s * 0.455])
      put(g, new BoxGeometry(s * 0.055, s * 0.032, s * 0.86), f.dark, [side * s * 0.455, s * 0.084, 0])
    }
    // High-permittivity white ceramic dielectric substrate.
    put(g, new BoxGeometry(s * 0.84, s * 0.03, s * 0.84), f.ceramic, [0, s * 0.084, 0])
    // Dual circular-polarization coaxial feed probe solder dots.
    put(g, new CylinderGeometry(s * 0.024, s * 0.024, s * 0.018, 12), f.gold, [s * 0.14, s * 0.114, 0], [0, 0, 0], false)
    put(g, new CylinderGeometry(s * 0.024, s * 0.024, s * 0.018, 12), f.gold, [0, s * 0.114, s * 0.14], [0, 0, 0], false)
    // Corner-truncated circularly polarized copper microstrip radiating patch (last child).
    put(g, truncatedPatch(s * 0.62, s * 0.018, s * 0.11), f.copper, [0, s * 0.108, 0])
  },

  horn: (g, s, f) => {
    flange(g, 0, s * 0.24, s * 0.032, 8, f.titanium, f.metal)
    // Ortho-mode transducer & waveguide feeder block.
    put(g, beveledBox(s * 0.24, s * 0.12, s * 0.24, s * 0.016), f.dark, [0, s * 0.095, 0])
    put(g, new BoxGeometry(s * 0.09, s * 0.06, s * 0.14), f.gold, [s * 0.14, s * 0.095, 0])
    put(g, new CylinderGeometry(s * 0.11, s * 0.13, s * 0.14, 24), f.gold, [0, s * 0.22, 0])
    // External radial structural stiffening gussets along the lower flare.
    for (let i = 0; i < 4; i++) {
      const a = i * HALF_PI
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      strut(g, [ca * s * 0.13, s * 0.16, sa * s * 0.13], [ca * s * 0.26, s * 0.56, sa * s * 0.26], s * 0.011, f.titanium, 6)
    }
    // Stepped corrugated copper conical horn.
    put(g, corrugatedHorn(s * 0.105, s * 0.42, s * 0.66, 7), f.copper, [0, s * 0.29, 0])
    // Aperture protective choke rim & bolt ring.
    put(g, new TorusGeometry(s * 0.425, s * 0.02, 10, 36), f.metal, [0, s * 0.95, 0], [HALF_PI, 0, 0])
    ringBolts(g, s * 0.968, s * 0.425, 12, s * 0.01, s * 0.012, f.gold)
    // Dielectric radome / lens cover at horn mouth (solid last child).
    put(g, new CylinderGeometry(s * 0.37, s * 0.37, s * 0.022, 32), f.ceramic, [0, s * 0.92, 0])
  },

  dish: (g, s, f) => {
    const r = s * 0.5
    const depth = s * 0.175
    const dishY = s * 0.28
    const subY = s * 0.72

    // 2-axis azimuth-elevation pointing gimbal assembly.
    flange(g, 0, s * 0.105, s * 0.024, 10, f.titanium, f.metal)
    put(g, new CylinderGeometry(s * 0.058, s * 0.068, s * 0.11, 20), f.dark, [0, s * 0.08, 0])
    put(g, new CylinderGeometry(s * 0.072, s * 0.072, s * 0.02, 20), f.gold, [0, s * 0.135, 0])
    // U-yoke gimbal arms & elevation stepper motor drums.
    put(g, beveledBox(s * 0.19, s * 0.028, s * 0.08, s * 0.006), f.metal, [0, s * 0.155, 0])
    for (const sx of [-1, 1] as const) {
      put(g, new BoxGeometry(s * 0.026, s * 0.095, s * 0.068), f.metal, [sx * s * 0.082, s * 0.205, 0])
      put(g, new CylinderGeometry(s * 0.036, s * 0.036, s * 0.036, 16), f.dark, [sx * s * 0.106, s * 0.232, 0], [0, 0, HALF_PI])
    }
    put(g, new CylinderGeometry(s * 0.032, s * 0.032, s * 0.17, 16), f.titanium, [0, s * 0.232, 0], [0, 0, HALF_PI])

    // Backing truss ring and 8 radial rear ribs.
    put(g, new CylinderGeometry(r * 0.26, r * 0.2, s * 0.044, 24), f.carbon, [0, dishY - s * 0.026, 0])
    put(g, new TorusGeometry(r * 0.56, s * 0.009, 6, 36), f.carbon, [0, dishY + depth * 0.28 - s * 0.024, 0], [HALF_PI, 0, 0])
    for (let i = 0; i < 8; i++) {
      const a = (TAU * i) / 8
      strut(
        g,
        [Math.cos(a) * r * 0.2, dishY - s * 0.028, Math.sin(a) * r * 0.2],
        [Math.cos(a) * r * 0.94, dishY + depth * 0.85 - s * 0.018, Math.sin(a) * r * 0.94],
        s * 0.0075,
        f.carbon,
        6,
      )
    }

    // Thick-walled high-gain Ka-band parabolic dish with gold outer lip trim.
    put(g, reflectorDish(r, depth, s * 0.016, 48), f.white, [0, dishY, 0])
    put(g, new TorusGeometry(r + s * 0.008, s * 0.0085, 8, 48), f.gold, [0, dishY + depth + s * 0.003, 0], [HALF_PI, 0, 0])

    // Central corrugated Cassegrain feed horn emerging from the apex.
    put(g, corrugatedHorn(s * 0.026, s * 0.056, s * 0.115, 5), f.copper, [0, dishY - s * 0.005, 0])
    put(g, new CylinderGeometry(s * 0.048, s * 0.048, s * 0.012, 18), f.ceramic, [0, dishY + s * 0.11, 0])

    // 4 exact CFRP quadrupod struts joining dish rim to Cassegrain secondary sub-reflector.
    const footR = r * 0.72
    const footY = dishY + depth * (footR / r) ** 2
    for (const a of [0, HALF_PI, Math.PI, HALF_PI * 3] as const) {
      const foot = [Math.cos(a) * footR, footY, Math.sin(a) * footR] as const
      const head = [Math.cos(a) * s * 0.048, subY + s * 0.018, Math.sin(a) * s * 0.048] as const
      strut(g, foot, head, s * 0.0068, f.carbon, 8)
      put(g, new CylinderGeometry(s * 0.015, s * 0.015, s * 0.012, 8), f.metal, foot, [0, 0, 0], false)
    }
    // Hyperbolic sub-reflector cone & gold thermal collar.
    put(g, new ConeGeometry(s * 0.072, s * 0.042, 24), f.metal, [0, subY - s * 0.01, 0], [Math.PI, 0, 0])
    // Solid sub-reflector back cap (outermost centered mesh, last child).
    put(g, new CylinderGeometry(s * 0.068, s * 0.074, s * 0.036, 24), f.gold, [0, subY + s * 0.025, 0])
  },

  laser: (g, s, f) => {
    // Azimuth pedestal & base mounting flange.
    flange(g, 0, s * 0.36, s * 0.045, 12, f.titanium, f.metal)
    put(g, new CylinderGeometry(s * 0.27, s * 0.32, s * 0.18, 28), f.dark, [0, s * 0.13, 0])
    put(g, new TorusGeometry(s * 0.285, s * 0.018, 8, 28), f.gold, [0, s * 0.215, 0], [HALF_PI, 0, 0])
    // Twin vertical U-yoke elevation gimbal arms with torque-motor drums.
    put(g, beveledBox(s * 0.58, s * 0.065, s * 0.22, s * 0.014), f.titanium, [0, s * 0.25, 0])
    for (const sz of [-1, 1] as const) {
      put(g, beveledBox(s * 0.18, s * 0.36, s * 0.075, s * 0.014), f.metal, [0, s * 0.44, sz * s * 0.325])
      put(g, new CylinderGeometry(s * 0.095, s * 0.095, s * 0.06, 20), f.dark, [0, s * 0.57, sz * s * 0.375], [HALF_PI, 0, 0])
      put(g, new CylinderGeometry(s * 0.055, s * 0.055, s * 0.02, 16), f.gold, [0, s * 0.57, sz * s * 0.408], [HALF_PI, 0, 0])
    }
    // Primary optical TX/RX barrel facing +X with slanted shroud, AR lens & subtle cyan emitter ring.
    put(g, new CylinderGeometry(s * 0.165, s * 0.185, s * 0.22, 28), f.dark, [s * 0.25, s * 0.58, 0], [0, 0, -HALF_PI])
    put(g, new CylinderGeometry(s * 0.175, s * 0.165, s * 0.08, 28, 1, true), f.titanium, [s * 0.38, s * 0.58, 0], [0, 0, -HALF_PI])
    put(g, new CylinderGeometry(s * 0.14, s * 0.14, s * 0.02, 28), f.glass, [s * 0.355, s * 0.58, 0], [0, 0, -HALF_PI])
    put(g, new TorusGeometry(s * 0.112, s * 0.016, 10, 28), f.glow, [s * 0.368, s * 0.58, 0], [0, HALF_PI, 0], false)
    // Secondary fine-tracking beacon aperture above main barrel.
    put(g, new CylinderGeometry(s * 0.052, s * 0.058, s * 0.14, 16), f.metal, [s * 0.2, s * 0.78, 0], [0, 0, -HALF_PI])
    put(g, new CylinderGeometry(s * 0.038, s * 0.038, s * 0.018, 16), f.glass, [s * 0.272, s * 0.78, 0], [0, 0, -HALF_PI])
    // Rear turret cooling fins.
    for (let i = -2; i <= 2; i++) {
      put(g, new BoxGeometry(s * 0.05, s * 0.22, s * 0.022), f.titanium, [-s * 0.27, s * 0.57, i * s * 0.065])
    }
    // Spherical coarse-pointing optical head shell (solid centered last child).
    put(g, new SphereGeometry(s * 0.275, 28, 20), f.white, [0, s * 0.57, 0])
  },

  rods: (g, s, f) => {
    const axes: readonly [readonly [number, number, number], readonly [number, number, number]][] = [
      [[0, 0, 0], [0, 1, 0]],
      [[0, 0, HALF_PI], [1, 0, 0]],
      [[HALF_PI, 0, 0], [0, 0, 1]],
    ]
    for (const [turn, axis] of axes) {
      // Exposed high-permeability permalloy core tips.
      put(g, new CylinderGeometry(s * 0.044, s * 0.044, s * 1.02, 16), f.titanium, [0, 0, 0], turn)
      // Enamelled copper magnet-wire winding sleeve.
      put(g, new CylinderGeometry(s * 0.064, s * 0.064, s * 0.84, 20), f.coil, [0, 0, 0], turn)
      // Precision aluminium end-bobbin collars & retaining clamps.
      for (const sign of [-0.42, -0.22, 0.22, 0.42] as const) {
        put(
          g,
          new CylinderGeometry(s * 0.076, s * 0.076, s * 0.032, 16),
          Math.abs(sign) > 0.3 ? f.metal : f.dark,
          [axis[0] * s * sign, axis[1] * s * sign, axis[2] * s * sign],
          turn,
        )
      }
    }
    // Central H-bridge driver electronics cube with fasteners (solid last child).
    const hub = put(g, beveledBox(s * 0.28, s * 0.28, s * 0.28, s * 0.024), f.dark, [0, 0, 0])
    outline(hub, f.seam)
  },

  wheels: (g, s, f) => {
    // Octagonal machined mounting baseplate & central power/telemetry manifold.
    put(g, new CylinderGeometry(s * 0.46, s * 0.48, s * 0.04, 8), f.titanium, [0, -s * 0.14, 0])
    put(g, new CylinderGeometry(s * 0.11, s * 0.13, s * 0.1, 16), f.dark, [0, -s * 0.08, 0])
    for (let i = 0; i < 4; i++) {
      const turn = i * HALF_PI
      const x = Math.cos(turn) * s * 0.29
      const z = Math.sin(turn) * s * 0.29
      const rot = [Math.sin(turn) * 0.6, 0, -Math.cos(turn) * 0.6] as const
      const wheel = new Group()
      wheel.position.set(x, 0, z)
      wheel.rotation.set(rot[0], rot[1], rot[2])
      // Vacuum-sealed rotor drum housing with machined flange & rim ring.
      put(wheel, new CylinderGeometry(s * 0.23, s * 0.23, s * 0.03, 28), f.titanium, [0, -s * 0.045, 0])
      put(wheel, new CylinderGeometry(s * 0.205, s * 0.215, s * 0.11, 28), f.metal, [0, 0.01 * s, 0])
      put(wheel, new TorusGeometry(s * 0.21, s * 0.015, 8, 28), f.dark, [0, s * 0.055, 0], [HALF_PI, 0, 0])
      ringBolts(wheel, s * 0.072, s * 0.18, 10, s * 0.01, s * 0.014, f.gold)
      put(wheel, new CylinderGeometry(s * 0.075, s * 0.09, s * 0.05, 18), f.dark, [0, s * 0.075, 0])
      put(wheel, new CylinderGeometry(s * 0.036, s * 0.036, s * 0.025, 14), f.copper, [0, s * 0.1, 0])
      // Harness link from wheel base to central manifold.
      strut(g, [x * 0.72, -s * 0.08, z * 0.72], [0, -s * 0.08, 0], s * 0.012, f.harness, 6)
      g.add(wheel)
    }
    // Central power/telemetry manifold drum as final direct solid child.
    put(g, new CylinderGeometry(s * 0.125, s * 0.135, s * 0.12, 16), f.dark, [0, -s * 0.04, 0])
  },

  cmg: (g, s, f) => {
    // Structural twin-bay mounting cradle baseplate with stiffening rails.
    const cradle = put(g, beveledBox(s * 0.96, s * 0.045, s * 0.42, s * 0.01), f.titanium, [0, -s * 0.285, 0])
    outline(cradle, f.seam)
    for (const sx of [-0.265, 0.265] as const) {
      const cx = s * sx
      // Dual gimbal pedestal columns tying the outer gimbal to the cradle.
      for (const side of [-1, 1] as const) {
        put(g, new BoxGeometry(s * 0.035, s * 0.28, s * 0.06), f.metal, [cx + side * s * 0.26, -s * 0.14, 0])
        // Outer torque-motor & optical resolver drum housings.
        put(g, new CylinderGeometry(s * 0.052, s * 0.052, s * 0.068, 16), f.dark, [cx + side * s * 0.285, 0, 0], [0, 0, HALF_PI])
        put(g, new CylinderGeometry(s * 0.028, s * 0.028, s * 0.02, 12), f.gold, [cx + side * s * 0.322, 0, 0], [0, 0, HALF_PI])
      }
      // Precision dual orthogonal gimbal rings.
      put(g, new TorusGeometry(s * 0.245, s * 0.02, 10, 36), f.dark, [cx, 0, 0])
      put(g, new TorusGeometry(s * 0.22, s * 0.016, 10, 36), f.copper, [cx, 0, 0], [HALF_PI, 0, 0])
      // Inner gimbal pivot motors along Z axis.
      for (const sz of [-1, 1] as const) {
        put(g, new CylinderGeometry(s * 0.038, s * 0.038, s * 0.045, 14), f.gold, [cx, 0, sz * s * 0.225], [HALF_PI, 0, 0])
      }
      // Bolted equatorial flange around the flywheel vacuum housing sphere.
      put(g, new TorusGeometry(s * 0.185, s * 0.015, 8, 32), f.gold, [cx, 0, 0], [HALF_PI, 0, 0])
      const flangeBolts = new Group()
      flangeBolts.position.set(cx, 0, 0)
      ringBolts(flangeBolts, 0, s * 0.19, 10, s * 0.008, s * 0.026, f.metal)
      g.add(flangeBolts)
      if (sx < 0) {
        put(g, new SphereGeometry(s * 0.182, 28, 18), f.titanium, [cx, 0, 0])
      }
    }
    // Second titanium flywheel vacuum sphere as final direct solid child.
    put(g, new SphereGeometry(s * 0.182, 28, 18), f.titanium, [s * 0.265, 0, 0])
  },

  tracker: (g, s, f) => {
    // 3-point titanium kinematic isolation feet.
    for (let i = 0; i < 3; i++) {
      const a = (TAU * i) / 3 + Math.PI / 6
      const footAt = [Math.cos(a) * s * 0.25, s * 0.022, Math.sin(a) * s * 0.25] as const
      put(g, new CylinderGeometry(s * 0.045, s * 0.06, s * 0.045, 12), f.titanium, footAt)
    }
    // Chamfered dark-anodized detector electronics box with cooling fins & micro-D connector.
    const box = put(g, beveledBox(s * 0.5, s * 0.34, s * 0.5, s * 0.026), f.dark, [0, s * 0.21, 0])
    outline(box, f.seam)
    for (const sx of [-1, 1] as const) {
      for (let i = -2; i <= 2; i++) {
        put(g, new BoxGeometry(s * 0.026, s * 0.24, s * 0.022), f.metal, [sx * s * 0.26, s * 0.21, i * s * 0.08])
      }
    }
    put(g, new BoxGeometry(s * 0.14, s * 0.075, s * 0.05), f.gold, [0, s * 0.15, s * 0.265])

    // Stepped optical lens cell collar.
    put(g, new CylinderGeometry(s * 0.21, s * 0.24, s * 0.07, 24), f.titanium, [0, s * 0.405, 0])
    ringBolts(g, s * 0.442, s * 0.205, 8, s * 0.011, s * 0.014, f.metal)

    // Signature slanted multi-vane star-tracker sunshade baffle.
    baffleHood(g, s * 0.435, s * 0.195, s * 0.335, s * 0.5, 0.32, 4, f.white, f.baffle, f.titanium)

    // Iridescent coated star-camera objective lens (solid centered last child for picking!).
    put(g, new CylinderGeometry(s * 0.18, s * 0.18, s * 0.032, 24), f.glass, [0, s * 0.445, 0])
  },

  coldGas: (g, s, f) => {
    // Internal COPV spherical nitrogen tank with polar titanium bosses & strap band.
    copvTank(g, s * 0.31, 0, [0, -s * 0.33, 0], [0, 0, HALF_PI], f.white, f.titanium, f.carbon)
    // Tank support struts to the aft thrust plate.
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
      strut(g, [sx * s * 0.21, -s * 0.24, sz * s * 0.21], [sx * s * 0.33, 0, sz * s * 0.33], s * 0.014, f.titanium, 8)
    }
    // Pressure regulator, distribution manifold block & 4 stainless propellant feed lines.
    put(g, new CylinderGeometry(s * 0.068, s * 0.068, s * 0.09, 16), f.gold, [0, -s * 0.05, 0])
    put(g, beveledBox(s * 0.18, s * 0.07, s * 0.18, s * 0.012), f.dark, [0, s * 0.08, 0])
    // 4 slightly outward-canted micro Laval bell thrusters with solenoid valve collars.
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
      const nx = s * 0.3 * sx
      const nz = s * 0.3 * sz
      strut(g, [sx * s * 0.08, s * 0.08, sz * s * 0.08], [nx, s * 0.075, nz], s * 0.012, f.metal, 8)
      put(g, new CylinderGeometry(s * 0.044, s * 0.052, s * 0.045, 14), f.dark, [nx, s * 0.068, nz])
      put(g, bellNozzle(s * 0.022, s * 0.068, s * 0.17, s * 0.005, 22), f.niobium, [nx, s * 0.085, nz], [sz * 0.14, 0, -sx * 0.14])
      put(g, new CylinderGeometry(s * 0.014, s * 0.014, s * 0.02, 6), f.gold, [sx * s * 0.38, s * 0.062, sz * s * 0.38], [0, 0, 0], false)
    }
    // Chamfered aluminium aft thruster plate (solid centered last child).
    const plate = put(g, beveledBox(s * 0.84, s * 0.058, s * 0.84, s * 0.014), f.metal, [0, s * 0.028, 0])
    outline(plate, f.seam)
  },

  monoprop: (g, s, f) => {
    // Internal titanium spherical hydrazine tank with polar bosses & equatorial weld ring.
    copvTank(g, s * 0.35, 0, [0, -s * 0.36, 0], [0, 0, 0], f.titanium, f.metal, f.gold)
    for (let i = 0; i < 4; i++) {
      const a = i * HALF_PI + Math.PI / 4
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      strut(g, [ca * s * 0.28, -s * 0.24, sa * s * 0.28], [ca * s * 0.22, 0, sa * s * 0.22], s * 0.014, f.metal, 8)
    }
    // Aft bolted engine flange & thermal isolation standoffs.
    flange(g, 0, s * 0.24, s * 0.028, 12, f.titanium, f.metal)
    // Dual series propellant solenoid valve cans & bent feed lines.
    for (const sx of [-1, 1] as const) {
      put(g, new CylinderGeometry(s * 0.036, s * 0.036, s * 0.085, 14), f.metal, [sx * s * 0.115, s * 0.07, 0], [0, 0, sx * 0.35])
      strut(g, [sx * s * 0.09, s * 0.02, 0], [sx * s * 0.065, s * 0.115, 0], s * 0.011, f.copper, 8)
    }
    // Gold MLI insulated catalyst decomposition chamber & heater bands.
    put(g, new CylinderGeometry(s * 0.088, s * 0.118, s * 0.125, 24), f.goldWrap, [0, s * 0.092, 0])
    put(g, new CylinderGeometry(s * 0.064, s * 0.088, s * 0.055, 24), f.dark, [0, s * 0.175, 0])
    // Smooth Rao-profile bell nozzle with external circumferential stiffening hoops.
    put(g, bellNozzle(s * 0.054, s * 0.215, s * 0.43, s * 0.008, 36), f.niobium, [0, s * 0.195, 0])
    for (const u of [0.35, 0.72] as const) {
      const hr = s * (0.054 + (0.215 - 0.054) * (1 - Math.pow(1 - u, 1.85)))
      put(g, new TorusGeometry(hr + s * 0.004, s * 0.007, 8, 36), f.metal, [0, s * (0.195 + 0.43 * u), 0], [HALF_PI, 0, 0])
    }
    // Solid injector manifold core collar (last child).
    put(g, new CylinderGeometry(s * 0.105, s * 0.125, s * 0.06, 24), f.dark, [0, s * 0.16, 0])
  },

  hall: (g, s, f) => {
    // Internal cylindrical composite-overwrapped xenon tank with clamp straps & flow controller.
    copvTank(g, s * 0.215, s * 0.24, [0, -s * 0.34, 0], [0, 0, 0], f.white, f.titanium, f.carbon)
    put(g, beveledBox(s * 0.14, s * 0.075, s * 0.14, s * 0.01), f.gold, [s * 0.14, -s * 0.06, 0])
    strut(g, [0, -s * 0.06, 0], [s * 0.12, -s * 0.06, 0], s * 0.012, f.copper, 8)

    // Heavy bolted thruster mounting base & dark perforated outer magnetic screen shroud.
    flange(g, 0, s * 0.41, s * 0.032, 12, f.titanium, f.metal)
    put(g, new CylinderGeometry(s * 0.37, s * 0.39, s * 0.145, 36), f.dark, [0, s * 0.105, 0])
    // 6 external copper-wound electromagnetic trim coil pillars.
    for (let i = 0; i < 6; i++) {
      const a = (TAU * i) / 6
      const px = Math.cos(a) * s * 0.335
      const pz = Math.sin(a) * s * 0.335
      put(g, new CylinderGeometry(s * 0.044, s * 0.044, s * 0.135, 16), f.coil, [px, s * 0.12, pz])
      put(g, new CylinderGeometry(s * 0.052, s * 0.052, s * 0.02, 16), f.metal, [px, s * 0.192, pz])
    }
    // Front magnetic pole plate & crisp white boron-nitride ceramic discharge channel walls.
    put(g, new CylinderGeometry(s * 0.38, s * 0.38, s * 0.028, 36), f.metal, [0, s * 0.188, 0])
    put(g, new TorusGeometry(s * 0.275, s * 0.022, 10, 36), f.ceramic, [0, s * 0.205, 0], [HALF_PI, 0, 0])
    put(g, new TorusGeometry(s * 0.185, s * 0.02, 10, 36), f.ceramic, [0, s * 0.205, 0], [HALF_PI, 0, 0])
    // Glowing cyan xenon ionization discharge ring inside the ceramic channel.
    put(g, new TorusGeometry(s * 0.23, s * 0.038, 12, 40), f.glow, [0, s * 0.208, 0], [HALF_PI, 0, 0], false)

    // Layered soft additive cyan plasma plume extending aft along +Y (non-shadowing).
    put(g, new CylinderGeometry(s * 0.31, s * 0.24, s * 0.38, 32, 1, true), f.plume, [0, s * 0.4, 0], [0, 0, 0], false)
    put(g, new CylinderGeometry(s * 0.21, s * 0.18, s * 0.56, 28, 1, true), f.plume, [0, s * 0.49, 0], [0, 0, 0], false)

    // External side-mounted hollow cathode neutralizer assembly aimed into the beam.
    strut(g, [s * 0.36, s * 0.12, 0], [s * 0.41, s * 0.26, 0], s * 0.018, f.titanium, 8)
    put(g, new CylinderGeometry(s * 0.036, s * 0.044, s * 0.12, 16), f.dark, [s * 0.375, s * 0.285, 0], [0, 0, 0.58])
    put(g, new CylinderGeometry(s * 0.022, s * 0.026, s * 0.04, 12), f.ceramic, [s * 0.335, s * 0.32, 0], [0, 0, 0.58])
    put(g, new SphereGeometry(s * 0.018, 10, 8), f.glow, [s * 0.318, s * 0.336, 0], [0, 0, 0], false)

    // Central boron-nitride & iron inner magnetic pole nosecap (solid centered last child).
    put(g, new CylinderGeometry(s * 0.125, s * 0.14, s * 0.075, 24), f.titanium, [0, s * 0.218, 0])
  },

  biprop: (g, s, f) => {
    // Twin internal titanium spherical oxidizer & fuel tanks + central COPV helium pressurant sphere.
    for (const sz of [-0.27, 0.27] as const) {
      copvTank(g, s * 0.245, 0, [0, -s * 0.3, s * sz], [HALF_PI, 0, 0], f.titanium, f.metal, f.gold)
      strut(g, [0, -s * 0.14, s * sz], [0, s * 0.03, s * sz * 0.38], s * 0.014, f.copper, 8)
      for (const sx of [-1, 1] as const) {
        strut(g, [sx * s * 0.18, -s * 0.22, s * sz], [sx * s * 0.2, 0, s * sz * 0.65], s * 0.012, f.metal, 6)
      }
    }
    copvTank(g, s * 0.12, 0, [0, -s * 0.52, 0], [0, 0, 0], f.white, f.titanium, f.carbon)

    // Heavy bolted aft thrust adapter ring.
    flange(g, 0, s * 0.3, s * 0.035, 16, f.titanium, f.metal)
    // Dual electromechanical TVC gimbal struts.
    for (const a of [0.55, 2.12] as const) {
      strut(
        g,
        [Math.cos(a) * s * 0.24, s * 0.035, Math.sin(a) * s * 0.24],
        [Math.cos(a) * s * 0.13, s * 0.21, Math.sin(a) * s * 0.13],
        s * 0.016,
        f.metal,
        10,
      )
    }
    // Dual propellant injector valve pods & gold MLI insulated combustion chamber neck.
    for (const sz of [-1, 1] as const) {
      put(g, new CylinderGeometry(s * 0.044, s * 0.044, s * 0.11, 14), f.dark, [0, s * 0.11, sz * s * 0.145], [sz * 0.25, 0, 0])
      strut(g, [0, s * 0.04, sz * s * 0.15], [0, s * 0.17, sz * s * 0.09], s * 0.013, f.gold, 8)
    }
    put(g, new CylinderGeometry(s * 0.11, s * 0.155, s * 0.15, 28), f.goldWrap, [0, s * 0.105, 0])

    // Large radiation-cooled apogee bell nozzle with circumferential cooling/stiffening hoops.
    const nozY = s * 0.185
    const nozL = s * 0.61
    put(g, bellNozzle(s * 0.074, s * 0.315, nozL, s * 0.01, 44), f.copper, [0, nozY, 0])
    for (const u of [0.22, 0.48, 0.74, 0.96] as const) {
      const hr = s * (0.074 + (0.315 - 0.074) * (1 - Math.pow(1 - u, 1.85)))
      put(g, new TorusGeometry(hr + s * 0.006, s * 0.0085, 8, 44), u > 0.9 ? f.niobium : f.gold, [0, nozY + nozL * u, 0], [HALF_PI, 0, 0])
    }
    // Solid injector throat body (last child).
    put(g, new CylinderGeometry(s * 0.115, s * 0.13, s * 0.07, 24), f.niobium, [0, s * 0.18, 0])
  },

  radiator: (g, s, f) => {
    const w = s * 0.72
    const h = s * 0.86
    const cy = s * 0.56
    const thick = s * 0.022
    const rim = s * 0.024

    // Bolted base flange, fluid-loop rotary hinge & twin angled root struts.
    flange(g, 0, s * 0.072, s * 0.02, 8, f.titanium, f.metal)
    put(g, new CylinderGeometry(s * 0.028, s * 0.028, s * 0.12, 14), f.titanium, [0, s * 0.075, 0], [0, 0, HALF_PI])
    for (const sx of [-1, 1] as const) {
      strut(g, [sx * s * 0.045, s * 0.075, 0], [sx * w * 0.24, cy - h * 0.49, 0], s * 0.011, f.metal, 8)
    }
    // Twin flexible coolant supply jumpers.
    for (const sx of [-0.024, 0.024] as const) {
      strut(g, [s * sx, s * 0.02, 0], [s * sx * 3.5, cy - h * 0.47, thick * 0.65], s * 0.008, f.copper, 8)
    }

    // Aluminium perimeter frame & corner reinforcement gussets.
    for (const sx of [-1, 1] as const) {
      put(g, new BoxGeometry(rim, h, thick * 1.25), f.metal, [sx * (w * 0.5 - rim * 0.4), cy, 0])
    }
    for (const sy of [-1, 1] as const) {
      put(g, new BoxGeometry(w, rim, thick * 1.25), f.metal, [0, cy + sy * (h * 0.5 - rim * 0.4), 0])
    }
    for (const sx of [-1, 1] as const) {
      for (const sy of [-1, 1] as const) {
        const corner = [sx * (w * 0.46), cy + sy * (h * 0.46), 0] as const
        put(g, new CylinderGeometry(s * 0.014, s * 0.014, thick * 1.5, 6), f.gold, corner, [HALF_PI, 0, 0], false)
      }
    }

    // 5 parallel titanium heat pipes with smooth U-bent serpentine manifold returns on both faces.
    const pipeXs = [-0.26, -0.13, 0, 0.13, 0.26].map(k => s * k)
    const pipeLen = h * 0.8
    const pipeR = s * 0.011
    for (const side of [-1, 1] as const) {
      const pz = side * (thick * 0.62)
      for (const px of pipeXs) {
        put(g, new CylinderGeometry(pipeR, pipeR, pipeLen, 10), f.titanium, [px, cy, pz])
      }
      for (let i = 0; i < pipeXs.length - 1; i++) {
        const x0 = pipeXs[i]
        const x1 = pipeXs[i + 1]
        if (x0 === undefined || x1 === undefined) continue
        const top = i % 2 === 0
        pipeBend(g, x0, x1, cy + (top ? 1 : -1) * pipeLen * 0.5, pz, (top ? 1 : -1) * s * 0.048, pipeR, f.metal)
      }
    }

    // Main OSR quartz-mirror thermal radiator panel (solid centered last child).
    const panel = put(g, new BoxGeometry(w - rim * 1.6, h - rim * 1.6, thick), f.radiator, [0, cy, 0])
    outline(panel, f.seam)
  },
}

/**
 * Build a part's model.
 * @param part - the catalog part.
 * @param finishes - the bench's shared materials.
 * @returns the model root, origin on the mount point and +Y away from the bus.
 */
export function buildPart(part: Part, finishes: Finishes): Group {
  const group = new Group()
  BUILDERS[part.shape](group, part.size, finishes)
  return group
}

/**
 * Add an open machined perimeter frame of 4 bars around a horizontal Y plane,
 * leaving the interior open so internal bays stay visible in X-ray view.
 */
function addHorizontalFrame(
  group: Group,
  dx: number,
  dz: number,
  y: number,
  thick: number,
  depth: number,
  material: Material,
): void {
  const overhang = thick * 0.15
  for (const sz of [-1, 1] as const) {
    put(group, new BoxGeometry(dx + overhang, depth, thick), material, [0, y, sz * (dz - thick * 0.72) / 2])
  }
  for (const sx of [-1, 1] as const) {
    put(group, new BoxGeometry(thick, depth, dz - thick * 1.1), material, [sx * (dx - thick * 0.72) / 2, y, 0])
  }
}

/**
 * Build a bus body: crinkled gold MLI shell wrapped over an opaque aerospace
 * structural frame, internal bay shelves and cable harness (revealed in X-ray
 * and exploded views), PAF aft separation adapter ring, and class-specific
 * thermal/sensor details.
 * @param bus - the catalog bus.
 * @param finishes - the bench's shared materials.
 * @returns the model root centred on the bus centre; the exact `bus.dims` box mesh is `children[0]`.
 */
export function buildBus(bus: Bus, finishes: Finishes): Group {
  const [dx, dy, dz] = bus.dims
  const minEdge = Math.min(dx, dy, dz)
  const isMicro = bus.id === 'bus-micro'
  const isLarge = bus.id === 'bus-large'
  const group = new Group()

  // Child 0: exact `bus.dims` foil box (contract tested by bench.client.spec.ts).
  const body = put(group, new BoxGeometry(dx, dy, dz), finishes.foil, [0, 0, 0])
  outline(body, finishes.seam, 35)

  // --- Opaque primary structural skeleton (always visible, shines through X-ray) ---
  const rail = minEdge * (isMicro ? 0.052 : isLarge ? 0.036 : 0.042)
  // 4 stepped L-profile corner longerons + end gusset brackets.
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const cx = sx * (dx - rail * 0.72) / 2
      const cz = sz * (dz - rail * 0.72) / 2
      put(group, new BoxGeometry(rail, dy + rail * 0.35, rail), finishes.metal, [cx, 0, cz])
      // Chamfered dark-anodized outer corner runner strip.
      const stripAt = [sx * (dx / 2 + rail * 0.04), 0, sz * (dz / 2 + rail * 0.04)] as const
      put(group, new BoxGeometry(rail * 0.42, dy * 0.96, rail * 0.42), finishes.titanium, stripAt)
      for (const sy of [-1, 1] as const) {
        const gy = sy * (dy - rail * 0.7) / 2
        put(group, new BoxGeometry(rail * 1.48, rail * 1.15, rail * 1.48), finishes.titanium, [cx * 0.985, gy, cz * 0.985])
        // Corner titanium bolt head.
        const boltAt = [sx * (dx / 2 - rail * 0.2), sy * (dy / 2 + rail * 0.16), sz * (dz / 2 - rail * 0.2)] as const
        put(group, new CylinderGeometry(rail * 0.22, rail * 0.22, rail * 0.28, 6), finishes.gold, boltAt, [0, 0, 0], false)
      }
      // Corner CubeSat/ESPA lifting lugs / deployment standoffs.
      if (isMicro) {
        for (const sy of [-1, 1] as const) {
          put(group, new CylinderGeometry(rail * 0.35, rail * 0.35, rail * 0.48, 8), finishes.metal, [cx, sy * (dy / 2 + rail * 0.28), cz])
        }
      }
    }
  }

  // Open top & bottom machined perimeter frame decks (clear center preserves X-ray sightline).
  for (const sy of [-1, 1] as const) {
    addHorizontalFrame(group, dx, dz, sy * (dy - rail * 0.72) / 2, rail * 1.05, rail * 0.92, finishes.metal)
  }

  // Class-specific mid-deck stiffening rings around the exterior hull (kept clear of y = 0 slots).
  const midRings = isLarge ? [-dy * 0.17, dy * 0.17] : isMicro ? [] : [-dy * 0.18, dy * 0.18]
  for (const ry of midRings) {
    addHorizontalFrame(group, dx + minEdge * 0.004, dz + minEdge * 0.004, ry, rail * 0.44, rail * 0.48, finishes.titanium)
  }

  // Internal load-bearing bay shelves, corner truss diagonals & orange Kapton cable harness.
  const innerInset = rail * 1.4
  const ix = dx - innerInset * 2
  const iz = dz - innerInset * 2
  const shelfBar = minEdge * 0.02
  for (let i = 1; i < bus.bays; i++) {
    const sy = dy * (i / bus.bays - 0.5)
    addHorizontalFrame(group, ix, iz, sy, shelfBar * 1.6, shelfBar * 0.65, finishes.carbon)
    put(group, new BoxGeometry(ix * 0.94, shelfBar * 0.4, shelfBar * 0.9), finishes.titanium, [0, sy, 0])
  }
  // Dual internal Kapton avionics harness trunks running past every bay.
  for (const sz of [-1, 1] as const) {
    const hz = sz * iz * 0.42
    put(group, new CylinderGeometry(minEdge * 0.011, minEdge * 0.011, dy * 0.88, 8), finishes.harness, [ix * 0.42, 0, hz], [0, 0, 0], false)
    put(group, new CylinderGeometry(minEdge * 0.007, minEdge * 0.007, dy * 0.88, 6), finishes.gold, [-ix * 0.42, 0, hz], [0, 0, 0], false)
  }
  // Subtle internal X-bracing diagonals on the +-Z structural ribs (visible through X-ray).
  for (const sz of [-1, 1] as const) {
    const z = sz * (iz * 0.47)
    strut(group, [-ix * 0.44, -dy * 0.42, z], [ix * 0.44, dy * 0.42, z], minEdge * 0.007, finishes.carbon, 6)
    strut(group, [ix * 0.44, -dy * 0.42, z], [-ix * 0.44, dy * 0.42, z], minEdge * 0.007, finishes.carbon, 6)
  }

  // Aft (-X) Payload Adapter Fitting (PAF) launch-vehicle separation ring encircling `aft-1`.
  const pafR = Math.min(dy, dz) * 0.44
  const pafTube = minEdge * 0.02
  const aftX = -dx / 2 - pafTube * 0.45
  put(group, new TorusGeometry(pafR, pafTube, 10, 40), finishes.titanium, [aftX, 0, 0], [0, HALF_PI, 0])
  put(group, new TorusGeometry(pafR * 0.92, pafTube * 0.45, 8, 36), finishes.gold, [aftX - pafTube * 0.25, 0, 0], [0, HALF_PI, 0])
  const pafBolts = isLarge ? 16 : isMicro ? 8 : 12
  for (let i = 0; i < pafBolts; i++) {
    const a = (TAU * i) / pafBolts
    put(
      group,
      new CylinderGeometry(pafTube * 0.34, pafTube * 0.34, pafTube * 0.7, 6),
      finishes.metal,
      [aftX - pafTube * 0.8, Math.cos(a) * pafR, Math.sin(a) * pafR],
      [0, 0, HALF_PI],
      false,
    )
  }

  // --- Exterior MLI surface details (kept < minEdge * 0.007 proud so slot markers stay clear; fade in X-ray) ---
  const proud = minEdge * 0.0045
  const tapeW = minEdge * 0.024
  const tapeT = proud * 0.75

  // Kapton edge-sealing tapes along the +-X and +-Z foil blanket seams.
  for (const sx of [-1, 1] as const) {
    const fx = sx * (dx / 2 + tapeT * 0.5)
    for (const sz of [-0.36, 0.36] as const) {
      put(group, new BoxGeometry(tapeT, dy * 0.88, tapeW), finishes.busTape, [fx, 0, dz * sz], [0, 0, 0], false)
    }
    for (const sy of [-0.41, 0.41] as const) {
      put(group, new BoxGeometry(tapeT, tapeW, dz * 0.82), finishes.busTape, [fx, dy * sy, 0], [0, 0, 0], false)
    }
  }
  for (const sz of [-1, 1] as const) {
    const fz = sz * (dz / 2 + tapeT * 0.5)
    for (const sx of [-0.36, 0.36] as const) {
      put(group, new BoxGeometry(tapeW, dy * 0.88, tapeT), finishes.busTape, [dx * sx, 0, fz], [0, 0, 0], false)
    }
  }

  // Contrasting silver-Teflon MLI shoulder blanket bands on micro & large buses.
  if (isMicro || isLarge) {
    const bandH = dy * (isMicro ? 0.22 : 0.14)
    const bandY = isMicro ? dy * 0.28 : dy * 0.34
    for (const sy of isLarge ? [-1, 1] as const : [1] as const) {
      for (const sx of [-1, 1] as const) {
        const bandAt = [sx * (dx / 2 + proud * 0.5), sy * bandY, 0] as const
        put(group, new BoxGeometry(proud, bandH, dz * 0.74), finishes.silverFoil, bandAt, [0, 0, 0], false)
      }
    }
  }

  // OSR quartz-mirror thermal radiator windows on +-Z flanks, clear of the y = 0 wing hinge.
  const radW = dx * (isLarge ? 0.58 : 0.48)
  const radH = dy * (isLarge ? 0.2 : 0.17)
  const radOffsetY = dy * (isLarge ? 0.31 : 0.29)
  for (const sz of [-1, 1] as const) {
    const fz = sz * (dz / 2 + proud * 0.65)
    for (const sy of [-1, 1] as const) {
      const bezelGeo = new BoxGeometry(radW + tapeW * 0.8, radH + tapeW * 0.8, proud * 0.8)
      put(group, bezelGeo, finishes.busTrim, [0, sy * radOffsetY, fz - sz * proud * 0.2], [0, 0, 0], false)
      const tileAt = [0, sy * radOffsetY, fz + sz * proud * 0.25] as const
      put(group, new BoxGeometry(radW, radH, proud * 0.7), finishes.busRadiator, tileAt, [0, 0, 0], false)
    }
    // Reinforced titanium collar plate surrounding each wing hinge root at y = 0.
    const collarR = minEdge * 0.115
    const collarAt = [0, 0, sz * (dz / 2 + proud * 0.4)] as const
    put(group, new CylinderGeometry(collarR, collarR * 1.08, proud * 1.1, 20), finishes.busTrim, collarAt, [HALF_PI, 0, 0], false)
  }

  // Umbilical avionics test-port plate on the ram (+X) side flank, off-center from ram slots.
  put(
    group,
    new BoxGeometry(proud * 1.8, dy * 0.12, dz * 0.16),
    finishes.busTrim,
    [dx / 2 + proud * 0.8, -dy * 0.32, dz * 0.29],
    [0, 0, 0],
    false,
  )
  put(
    group,
    new CylinderGeometry(minEdge * 0.015, minEdge * 0.015, proud * 2.4, 10),
    finishes.gold,
    [dx / 2 + proud * 1.2, -dy * 0.32, dz * 0.29],
    [0, 0, HALF_PI],
    false,
  )

  // Corner coarse sun sensors (angled dark photodiode housings) on zenith edge rails.
  const cssSize = minEdge * 0.036
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const cx = sx * (dx * 0.39)
      const cz = sz * (dz * 0.39)
      const baseGeo = new CylinderGeometry(cssSize * 0.62, cssSize, cssSize * 0.55, 4)
      put(group, baseGeo, finishes.busTrim, [cx, dy / 2 + cssSize * 0.24, cz], [0, Math.PI / 4, 0], false)
      const chipGeo = new BoxGeometry(cssSize * 0.52, cssSize * 0.12, cssSize * 0.52)
      put(group, chipGeo, finishes.glass, [cx, dy / 2 + cssSize * 0.52, cz], [0, 0, 0], false)
    }
  }

  // Twin subtle spacecraft navigation / health micro-beacons on opposite upper corners.
  const ledR = minEdge * 0.013
  const ledX = dx / 2 + rail * 0.14
  const ledY = dy / 2 - rail * 0.4
  const ledZ = dz / 2 + rail * 0.14
  put(group, new SphereGeometry(ledR, 10, 8), finishes.glow, [ledX, ledY, ledZ], [0, 0, 0], false)
  put(group, new SphereGeometry(ledR, 10, 8), finishes.beaconWarm, [ledX, ledY, -ledZ], [0, 0, 0], false)

  return group
}
