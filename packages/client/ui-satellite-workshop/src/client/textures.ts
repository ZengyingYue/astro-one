/**
 * Deterministic procedural PBR textures backed by `DataTexture`, requiring no
 * DOM canvas context so models build identically in WebGL browsers and headless
 * test environments. Every texture tiles seamlessly with `RepeatWrapping`.
 */

import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping, SRGBColorSpace,
  UnsignedByteType,
} from 'three'
import { TAU } from './geometry.ts'

/** A paired set of seamless PBR maps for one surface finish. */
export interface TextureSet {
  readonly map?: DataTexture
  readonly normalMap?: DataTexture
  readonly bumpMap?: DataTexture
  readonly roughnessMap?: DataTexture
}

/** All procedural texture maps owned by one {@link Finishes} instance. */
export interface WorkshopTextures {
  readonly foil: TextureSet
  readonly silverFoil: TextureSet
  readonly cell: TextureSet
  readonly metal: TextureSet
  readonly carbon: TextureSet
  readonly radiator: TextureSet
  readonly sar: TextureSet
  readonly coil: TextureSet
  /** Flat list of every allocated texture, disposed once by the bench. */
  readonly all: readonly DataTexture[]
}

/** Clamp a floating-point byte value into `[0, 255]`. */
function byte(value: number): number {
  return value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value)
}

/** Wrap an integer grid coordinate into `[0, period)`. */
function wrap(index: number, period: number): number {
  const m = index % period
  return m < 0 ? m + period : m
}

/** Deterministic periodic 2D hash returning `[0, 1)`. */
function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = wrap(ix, period)
  const y = wrap(iy, period)
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Cubic Hermite smoothstep on `[0, 1]`. */
function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}

/** Seamless tileable bilinear value noise at integer frequency `freq`. */
function valueNoise(u: number, v: number, freq: number, seed: number): number {
  const fx = u * freq
  const fy = v * freq
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const tx = smooth(fx - ix)
  const ty = smooth(fy - iy)
  const a = hash2(ix, iy, freq, seed)
  const b = hash2(ix + 1, iy, freq, seed)
  const c = hash2(ix, iy + 1, freq, seed)
  const d = hash2(ix + 1, iy + 1, freq, seed)
  return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty
}

/** Periodic Worley cellular facet distance (F2 - F1) for crisp foil crease lines. */
function foilFacets(u: number, v: number, cells: number, seed: number): number {
  const fx = u * cells
  const fy = v * cells
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  let d1 = 10
  let d2 = 10
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx
      const cy = iy + dy
      const px = cx + 0.15 + 0.7 * hash2(cx, cy, cells, seed)
      const py = cy + 0.15 + 0.7 * hash2(cx, cy, cells, seed + 17)
      const dist = Math.hypot(px - fx, py - fy)
      if (dist < d1) {
        d2 = d1
        d1 = dist
      } else if (dist < d2) {
        d2 = dist
      }
    }
  }
  return Math.min(1, (d2 - d1) * 1.45)
}

/** Finalize an RGBA `DataTexture` configured for mipmapped seamless tiling. */
function makeTexture(
  data: Uint8Array,
  size: number,
  color: boolean,
  repeatX = 1,
  repeatY = 1,
): DataTexture {
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.colorSpace = color ? SRGBColorSpace : NoColorSpace
  texture.repeat.set(repeatX, repeatY)
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

/** Convert a scalar seamless heightfield `[0, 1]` into a tangent-space normal map. */
function buildNormalMap(height: Float32Array, size: number, strength: number, repeatX = 1, repeatY = 1): DataTexture {
  const data = new Uint8Array(size * size * 4)
  const sample = (x: number, y: number): number => height[wrap(y, size) * size + wrap(x, size)] ?? 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1)
      const tc = sample(x, y - 1)
      const tr = sample(x + 1, y - 1)
      const ml = sample(x - 1, y)
      const mr = sample(x + 1, y)
      const bl = sample(x - 1, y + 1)
      const bc = sample(x, y + 1)
      const br = sample(x + 1, y + 1)
      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength
      const inv = 1 / Math.hypot(dx, dy, 1)
      const offset = (y * size + x) * 4
      data[offset] = byte((-dx * inv * 0.5 + 0.5) * 255)
      data[offset + 1] = byte((-dy * inv * 0.5 + 0.5) * 255)
      data[offset + 2] = byte((inv * 0.5 + 0.5) * 255)
      data[offset + 3] = 255
    }
  }
  return makeTexture(data, size, false, repeatX, repeatY)
}

/** Convert a scalar heightfield into a grayscale RGBA map (bump or roughness). */
function buildGrayMap(values: Float32Array, size: number, repeatX = 1, repeatY = 1): DataTexture {
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const v = byte((values[i] ?? 0) * 255)
    const offset = i * 4
    data[offset] = v
    data[offset + 1] = v
    data[offset + 2] = v
    data[offset + 3] = 255
  }
  return makeTexture(data, size, false, repeatX, repeatY)
}

/** Crinkled, diamond-quilted multilayer insulation (Kapton gold or Teflon silver). */
function createMliTextures(
  size: number,
  seed: number,
  baseRgb: readonly [number, number, number],
  warmRgb: readonly [number, number, number],
  creaseRgb: readonly [number, number, number],
  quiltCells: number,
): TextureSet {
  const color = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const [br, bg, bb] = baseRgb
  const [wr, wg, wb] = warmRgb
  const [cr, cg, cb] = creaseRgb

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      // Broad, pillowed aerospace blanket creases that read cleanly without far-field sparkle noise.
      const facetA = foilFacets(u, v, 4, seed)
      const facetB = foilFacets(u, v, 8, seed + 41)
      const ridgeA = 1 - Math.abs(valueNoise(u, v, 4, seed + 7) * 2 - 1)
      const ridgeB = 1 - Math.abs(valueNoise(u, v, 8, seed + 19) * 2 - 1)
      const crinkle = facetA * 0.42 + facetB * 0.24 + ridgeA * 0.22 + ridgeB * 0.12

      // Clean rectangular blanket panel seams with subtle stitched indentation.
      const qx = Math.min((u * quiltCells) % 1, 1 - (u * quiltCells) % 1)
      const qy = Math.min((v * quiltCells) % 1, 1 - (v * quiltCells) % 1)
      const seamDist = Math.min(qx, qy)
      const seam = seamDist < 0.04 ? smooth(seamDist / 0.04) : 1
      const pillow = Math.sin(((u * quiltCells) % 1) * Math.PI) * Math.sin(((v * quiltCells) % 1) * Math.PI)

      const h = (crinkle * 0.68 + pillow * 0.32) * (0.58 + 0.42 * seam)
      const idx = y * size + x
      height[idx] = h

      const tint = valueNoise(u, v, 3, seed + 99)
      const valley = Math.max(0, 1 - facetA * 2.0) * 0.24 + (1 - seam) * 0.48
      const r0 = br + (wr - br) * tint
      const g0 = bg + (wg - bg) * tint
      const b0 = bb + (wb - bb) * tint
      const highlight = 0.92 + h * 0.16
      const offset = idx * 4
      color[offset] = byte((r0 * (1 - valley) + cr * valley) * highlight)
      color[offset + 1] = byte((g0 * (1 - valley) + cg * valley) * highlight)
      color[offset + 2] = byte((b0 * (1 - valley) + cb * valley) * highlight)
      color[offset + 3] = 255

      // Smooth satin-gold facets with slightly more diffuse fold valleys and stitch lines.
      rough[idx] = Math.min(0.76, Math.max(0.24, 0.28 + (1 - facetA) * 0.16 + (1 - seam) * 0.24))
    }
  }

  return {
    map: makeTexture(color, size, true),
    normalMap: buildNormalMap(height, size, 1.35),
    roughnessMap: buildGrayMap(rough, size),
  }
}

/** Triple-junction GaAs solar wafer array with cropped corners, busbars, and fine fingers. */
function createSolarCellTextures(size: number): TextureSet {
  const color = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const cols = 4
  const rows = 8

  for (let y = 0; y < size; y++) {
    const v = y / size
    const row = Math.floor(v * rows)
    const lv = (v * rows) % 1
    for (let x = 0; x < size; x++) {
      const u = x / size
      const col = Math.floor(u * cols)
      const lu = (u * cols) % 1
      const idx = y * size + x
      const offset = idx * 4

      const gapX = lu < 0.038 || lu > 0.962
      const gapY = lv < 0.055 || lv > 0.945
      // Cropped corner diamonds revealing silver interconnect tabs.
      const cornerX = Math.min(lu, 1 - lu)
      const cornerY = Math.min(lv, 1 - lv) * (cols / rows)
      const cornerTab = cornerX + cornerY < 0.145 && !gapX && !gapY
      const busbar = Math.abs(lu - 0.28) < 0.014 || Math.abs(lu - 0.72) < 0.014
      const fingerPhase = (lv * 8) % 1
      const finger = fingerPhase < 0.08 && !gapX && !gapY

      if (gapX || gapY) {
        // Dark substrate gap with thin silver weld bridges.
        const bridge = gapY && (Math.abs(lu - 0.28) < 0.026 || Math.abs(lu - 0.72) < 0.026)
        color[offset] = bridge ? 168 : 12
        color[offset + 1] = bridge ? 182 : 20
        color[offset + 2] = bridge ? 202 : 34
        color[offset + 3] = 255
        height[idx] = bridge ? 0.45 : 0.1
        rough[idx] = bridge ? 0.3 : 0.78
      } else if (cornerTab) {
        // Crisp silver-blue corner diode / interconnect pad.
        color[offset] = 152
        color[offset + 1] = 174
        color[offset + 2] = 204
        color[offset + 3] = 255
        height[idx] = 0.35
        rough[idx] = 0.28
      } else {
        // Deep aerospace royal-cobalt wafer tint with subtle per-cell variation.
        const shift = (hash2(col, row, 16, 303) - 0.5) * 14
        const sheen = Math.sin(lu * Math.PI) * 5 + (valueNoise(u, v, 10, 311) - 0.5) * 4
        let r = 13 + shift * 0.35 + sheen * 0.2
        let g = 40 + shift * 0.55 + sheen * 0.45
        let b = 114 + shift * 1.1 + sheen * 0.85
        let h = 0.76
        let rg = 0.18
        if (busbar) {
          r = 148
          g = 172
          b = 208
          h = 0.94
          rg = 0.24
        } else if (finger) {
          r = r * 0.76 + 34
          g = g * 0.76 + 44
          b = b * 0.76 + 62
          h = 0.82
          rg = 0.22
        }
        color[offset] = byte(r)
        color[offset + 1] = byte(g)
        color[offset + 2] = byte(b)
        color[offset + 3] = 255
        height[idx] = h
        rough[idx] = rg
      }
    }
  }

  return {
    map: makeTexture(color, size, true),
    normalMap: buildNormalMap(height, size, 1.1),
    roughnessMap: buildGrayMap(rough, size),
  }
}

/** Anisotropic brushed aerospace aluminium bump and roughness maps. */
function createBrushedMetalTextures(size: number): TextureSet {
  const bump = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    const v = y / size
    const streak = valueNoise(0.25, v, 48, 401) * 0.65 + valueNoise(0.75, v, 96, 409) * 0.35
    for (let x = 0; x < size; x++) {
      const u = x / size
      const fine = valueNoise(u, v, 8, 419) * 0.25 + streak * 0.75
      const seam = x === 0 || y === 0 ? -0.25 : 0
      const idx = y * size + x
      bump[idx] = Math.max(0, Math.min(1, fine + seam))
      rough[idx] = 0.24 + fine * 0.16 + (seam < 0 ? 0.2 : 0)
    }
  }
  return {
    bumpMap: buildGrayMap(bump, size, 2, 2),
    roughnessMap: buildGrayMap(rough, size, 2, 2),
  }
}

/** 2x2 twill carbon-fiber reinforced polymer weave. */
function createCarbonTextures(size: number): TextureSet {
  const color = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const strands = 16
  for (let y = 0; y < size; y++) {
    const v = y / size
    const sy = Math.floor(v * strands)
    const fy = (v * strands) % 1
    for (let x = 0; x < size; x++) {
      const u = x / size
      const sx = Math.floor(u * strands)
      const fx = (u * strands) % 1
      const warp = ((sx + sy) & 3) < 2
      const profile = Math.sin((warp ? fx : fy) * Math.PI)
      const cross = Math.sin((warp ? fy : fx) * Math.PI) * 0.2 + 0.8
      const shade = (warp ? 38 : 24) + profile * cross * (warp ? 28 : 20)
      const idx = y * size + x
      const offset = idx * 4
      color[offset] = byte(shade)
      color[offset + 1] = byte(shade * 1.03)
      color[offset + 2] = byte(shade * 1.08)
      color[offset + 3] = 255
      height[idx] = 0.2 + profile * cross * 0.8
      rough[idx] = warp ? 0.3 : 0.48
    }
  }
  return {
    map: makeTexture(color, size, true, 2, 2),
    normalMap: buildNormalMap(height, size, 1.5, 2, 2),
    roughnessMap: buildGrayMap(rough, size, 2, 2),
  }
}

/** Optical Solar Reflector (OSR) quartz-mirror thermal tile grid. */
function createRadiatorTextures(size: number): TextureSet {
  const color = new Uint8Array(size * size * 4)
  const bump = new Float32Array(size * size)
  const tiles = 8
  for (let y = 0; y < size; y++) {
    const v = y / size
    const ty = Math.floor(v * tiles)
    const fy = (v * tiles) % 1
    for (let x = 0; x < size; x++) {
      const u = x / size
      const tx = Math.floor(u * tiles)
      const fx = (u * tiles) % 1
      const grout = fx < 0.06 || fx > 0.94 || fy < 0.06 || fy > 0.94
      const delta = (hash2(tx, ty, tiles, 601) - 0.5) * 14
      const idx = y * size + x
      const offset = idx * 4
      if (grout) {
        color[offset] = 104
        color[offset + 1] = 118
        color[offset + 2] = 136
        color[offset + 3] = 255
        bump[idx] = 0.12
      } else {
        color[offset] = byte(214 + delta)
        color[offset + 1] = byte(226 + delta)
        color[offset + 2] = byte(242 + delta * 0.8)
        color[offset + 3] = 255
        bump[idx] = 0.86
      }
    }
  }
  return {
    map: makeTexture(color, size, true),
    bumpMap: buildGrayMap(bump, size),
  }
}

/** Phased-array SAR microstrip patch element matrix. */
function createSarTextures(size: number): TextureSet {
  const color = new Uint8Array(size * size * 4)
  const bump = new Float32Array(size * size)
  const cols = 12
  const rows = 4
  for (let y = 0; y < size; y++) {
    const v = y / size
    const fy = (v * rows) % 1
    for (let x = 0; x < size; x++) {
      const u = x / size
      const fx = (u * cols) % 1
      const patch = fx > 0.14 && fx < 0.86 && fy > 0.16 && fy < 0.84
      const slot = Math.abs(fx - 0.5) < 0.045 && fy > 0.3 && fy < 0.7
      const trace = Math.abs(fy - 0.08) < 0.025 || (Math.abs(fx - 0.5) < 0.028 && fy <= 0.16)
      const idx = y * size + x
      const offset = idx * 4
      if (patch && !slot) {
        const micro = (valueNoise(u, v, 24, 701) - 0.5) * 16
        color[offset] = byte(204 + micro)
        color[offset + 1] = byte(148 + micro * 0.8)
        color[offset + 2] = byte(78 + micro * 0.5)
        color[offset + 3] = 255
        bump[idx] = 0.92
      } else if (trace) {
        color[offset] = 186
        color[offset + 1] = 132
        color[offset + 2] = 68
        color[offset + 3] = 255
        bump[idx] = 0.65
      } else {
        color[offset] = 224
        color[offset + 1] = 228
        color[offset + 2] = 234
        color[offset + 3] = 255
        bump[idx] = 0.25
      }
    }
  }
  return {
    map: makeTexture(color, size, true),
    bumpMap: buildGrayMap(bump, size),
  }
}

/** Fine parallel enamelled magnet-wire winding pattern. */
function createCoilTextures(size: number): TextureSet {
  const color = new Uint8Array(size * size * 4)
  const bump = new Float32Array(size * size)
  const windings = 32
  for (let y = 0; y < size; y++) {
    const v = y / size
    const strand = Math.sin(v * windings * TAU) * 0.5 + 0.5
    const ridge = Math.pow(strand, 0.65)
    for (let x = 0; x < size; x++) {
      const idx = y * size + x
      const offset = idx * 4
      const sheen = 0.72 + ridge * 0.42
      color[offset] = byte(186 * sheen)
      color[offset + 1] = byte(104 * sheen)
      color[offset + 2] = byte(56 * sheen)
      color[offset + 3] = 255
      bump[idx] = ridge
    }
  }
  return {
    map: makeTexture(color, size, true),
    bumpMap: buildGrayMap(bump, size),
  }
}

/**
 * Generate the full set of procedural PBR textures for one workshop bench.
 * @returns grouped texture sets and a flat disposal list.
 */
export function createWorkshopTextures(): WorkshopTextures {
  const foil = createMliTextures(256, 11, [226, 162, 44], [248, 194, 78], [134, 82, 16], 3)
  const silverFoil = createMliTextures(128, 73, [196, 206, 218], [226, 232, 240], [108, 118, 132], 2)
  const cell = createSolarCellTextures(256)
  const metal = createBrushedMetalTextures(128)
  const carbon = createCarbonTextures(128)
  const radiator = createRadiatorTextures(128)
  const sar = createSarTextures(256)
  const coil = createCoilTextures(128)
  const sets = [foil, silverFoil, cell, metal, carbon, radiator, sar, coil]
  const all: DataTexture[] = []
  for (const set of sets) {
    if (set.map !== undefined) all.push(set.map)
    if (set.normalMap !== undefined) all.push(set.normalMap)
    if (set.bumpMap !== undefined) all.push(set.bumpMap)
    if (set.roughnessMap !== undefined) all.push(set.roughnessMap)
  }
  return { foil, silverFoil, cell, metal, carbon, radiator, sar, coil, all }
}
