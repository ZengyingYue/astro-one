/**
 * Reusable geometric primitives and exact mounting helpers for procedural
 * spacecraft models: point-to-point struts, bolted flanges, thick-walled
 * parabolic reflectors, Rao bell nozzles, corrugated feed horns, 3D helix
 * coils, angled optical baffles, beveled housings, and wrapped COPV tanks.
 */

import {
  CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, EdgesGeometry, ExtrudeGeometry, Group, LatheGeometry,
  LineBasicMaterial, LineSegments, Mesh, Shape, SphereGeometry, TorusGeometry, TubeGeometry,
  Vector2, Vector3,
  type BufferGeometry, type Material,
} from 'three'

/** A 3D coordinate or Euler angle triple. */
export type Triple = readonly [number, number, number]

/** Right angle in radians. */
export const HALF_PI = Math.PI / 2

/** Full turn in radians. */
export const TAU = Math.PI * 2

/** Unit +Y axis vector. */
export const UP = new Vector3(0, 1, 0)

/**
 * Add a mesh to `group` at a position and optional Euler rotation.
 * @param group - parent group.
 * @param geometry - mesh geometry.
 * @param material - shared finish material.
 * @param at - local position `[x, y, z]`.
 * @param turn - optional local Euler rotation `[rx, ry, rz]`.
 * @param castShadow - whether the mesh casts and receives shadows (default `true`).
 * @returns the created mesh.
 */
export function put(
  group: Group,
  geometry: BufferGeometry,
  material: Material,
  at: Triple,
  turn: Triple = [0, 0, 0],
  castShadow = true,
): Mesh {
  const mesh = new Mesh(geometry, material)
  const [x, y, z] = at
  const [rx, ry, rz] = turn
  mesh.position.set(x, y, z)
  mesh.rotation.set(rx, ry, rz)
  mesh.castShadow = castShadow
  mesh.receiveShadow = castShadow
  group.add(mesh)
  return mesh
}

/**
 * Outline a mesh's hard edges with subtle seam lines.
 * @param mesh - target mesh.
 * @param seam - shared line material.
 * @param threshold - crease angle threshold in degrees.
 */
export function outline(mesh: Mesh, seam: LineBasicMaterial, threshold = 22): void {
  mesh.add(new LineSegments(new EdgesGeometry(mesh.geometry, threshold), seam))
}

/**
 * Place a cylindrical strut, truss tube, or propellant line connecting `from` to `to` exactly.
 * @param group - parent group.
 * @param from - start point in local coordinates.
 * @param to - end point in local coordinates.
 * @param radius - tube radius.
 * @param material - shared finish material.
 * @param segments - radial segment count.
 * @returns the created mesh.
 */
export function strut(
  group: Group,
  from: Triple,
  to: Triple,
  radius: number,
  material: Material,
  segments = 10,
): Mesh {
  const a = new Vector3(from[0], from[1], from[2])
  const b = new Vector3(to[0], to[1], to[2])
  const delta = b.clone().sub(a)
  const length = Math.max(delta.length(), 1e-5)
  const mesh = new Mesh(new CylinderGeometry(radius, radius, length, segments), material)
  mesh.position.copy(a).add(b).multiplyScalar(0.5)
  const dir = delta.multiplyScalar(1 / length)
  if (dir.y < -0.9999) {
    mesh.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI)
  } else {
    mesh.quaternion.setFromUnitVectors(UP, dir)
  }
  mesh.castShadow = true
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

/**
 * Place a ring of hex-like fastener studs oriented along local +Y.
 * @param group - parent group.
 * @param y - local Y height of bolt centres.
 * @param radius - bolt-circle radius.
 * @param count - number of bolts.
 * @param boltR - bolt head radius.
 * @param boltH - bolt head height.
 * @param material - shared finish material.
 * @param phase - starting azimuth angle in radians.
 */
export function ringBolts(
  group: Group,
  y: number,
  radius: number,
  count: number,
  boltR: number,
  boltH: number,
  material: Material,
  phase = 0,
): void {
  const geo = new CylinderGeometry(boltR, boltR, boltH, 6)
  for (let i = 0; i < count; i++) {
    const angle = phase + (TAU * i) / count
    put(
      group,
      geo,
      material,
      [Math.cos(angle) * radius, y, Math.sin(angle) * radius],
      [0, angle, 0],
      false,
    )
  }
}

/**
 * Build a stepped machined circular mounting flange with perimeter fasteners seated at `y`.
 * @param group - parent group.
 * @param y - base Y elevation where the flange sits.
 * @param outerR - flange outer radius.
 * @param height - total flange height.
 * @param bolts - bolt count around the rim.
 * @param baseMat - flange ring material.
 * @param boltMat - fastener head material.
 */
export function flange(
  group: Group,
  y: number,
  outerR: number,
  height: number,
  bolts: number,
  baseMat: Material,
  boltMat: Material,
): void {
  put(group, new CylinderGeometry(outerR * 0.96, outerR, height, 28), baseMat, [0, y + height * 0.5, 0])
  put(group, new CylinderGeometry(outerR * 0.8, outerR * 0.84, height * 0.55, 24), baseMat, [0, y + height * 1.15, 0])
  ringBolts(group, y + height + height * 0.16, outerR * 0.88, bolts, outerR * 0.042, height * 0.34, boltMat)
}

/**
 * Thick-walled parabolic reflector dish with a rolled stiffened outer lip, opening toward +Y.
 * @param radius - aperture rim radius.
 * @param depth - parabolic depth at the rim.
 * @param thickness - shell wall thickness.
 * @param radialSegments - circumferential segment count.
 * @returns closed revolution geometry with outward normals on both faces.
 */
export function reflectorDish(
  radius: number,
  depth: number,
  thickness: number,
  radialSegments = 40,
): LatheGeometry {
  const steps = 16
  const profile: Vector2[] = []
  // Rear convex backing shell from apex hub to rim (outward normals face -Y / +r).
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const r = Math.max(radius * 0.002, radius * u)
    const hubDrop = u < 0.22 ? thickness * 1.2 * (1 - u / 0.22) : 0
    profile.push(new Vector2(r, depth * u * u - thickness - hubDrop))
  }
  // Rolled stiffening lip around the rim.
  const rimR = radius + thickness * 0.7
  profile.push(new Vector2(rimR, depth - thickness * 0.9))
  profile.push(new Vector2(rimR, depth + thickness * 0.45))
  // Inner concave reflecting surface from rim back to apex (outward normals face +Y / -r).
  for (let i = steps; i >= 0; i--) {
    const u = i / steps
    const r = Math.max(radius * 0.002, radius * u)
    profile.push(new Vector2(r, depth * u * u))
  }
  return new LatheGeometry(profile, radialSegments)
}

/**
 * Outer radius along a smooth Rao-style parabolic bell nozzle contour.
 * @param throat - throat radius at `u = 0`.
 * @param exit - exit radius at `u = 1`.
 * @param u - normalized axial position in `[0, 1]`.
 * @returns outer nozzle radius at `u`.
 */
export function bellNozzleRadius(throat: number, exit: number, u: number): number {
  return throat + (exit - throat) * (1 - Math.pow(1 - u, 1.85))
}

/**
 * Smooth Rao-style bell thruster nozzle opening toward +Y with realistic throat and exit lip.
 * @param throat - throat radius at `y = 0`.
 * @param exit - exit radius at `y = length`.
 * @param length - axial length along `+Y`.
 * @param wall - wall thickness.
 * @param radialSegments - circumferential segment count.
 * @returns closed double-walled revolution geometry.
 */
export function bellNozzle(
  throat: number,
  exit: number,
  length: number,
  wall = Math.max(throat * 0.14, exit * 0.025),
  radialSegments = 32,
): LatheGeometry {
  const steps = 16
  const outer = (u: number): number => bellNozzleRadius(throat, exit, u)
  const profile: Vector2[] = []
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    profile.push(new Vector2(outer(u), length * u))
  }
  // Stiffened rolled exit lip.
  profile.push(new Vector2(exit + wall * 0.65, length))
  profile.push(new Vector2(exit - wall * 0.6, length))
  // Inner nozzle cavity down to the throat.
  for (let i = steps; i >= 0; i--) {
    const u = i / steps
    const r = Math.max(throat * 0.45, outer(u) - wall)
    profile.push(new Vector2(r, length * u))
  }
  return new LatheGeometry(profile, radialSegments)
}

/**
 * Corrugated conical RF feed horn with precision external choke grooves, opening toward +Y.
 * @param throatR - input waveguide radius.
 * @param mouthR - flared aperture radius.
 * @param length - horn length along `+Y`.
 * @param rings - number of corrugation fins.
 * @returns revolution geometry.
 */
export function corrugatedHorn(throatR: number, mouthR: number, length: number, rings = 6): LatheGeometry {
  const profile: Vector2[] = [new Vector2(throatR * 0.72, 0), new Vector2(throatR, 0)]
  for (let i = 0; i < rings; i++) {
    const u0 = i / rings
    const uMid = (i + 0.48) / rings
    const u1 = (i + 1) / rings
    const r0 = throatR + (mouthR - throatR) * Math.pow(u0, 0.9)
    const rPeak = throatR + (mouthR - throatR) * Math.pow(uMid, 0.9) + (mouthR - throatR) * 0.095
    const r1 = throatR + (mouthR - throatR) * Math.pow(u1, 0.9)
    profile.push(new Vector2(r0, length * u0))
    profile.push(new Vector2(rPeak, length * (u0 + 0.14 / rings)))
    profile.push(new Vector2(rPeak, length * uMid))
    profile.push(new Vector2(r1 * 0.93, length * (uMid + 0.14 / rings)))
    profile.push(new Vector2(r1, length * u1))
  }
  profile.push(new Vector2(mouthR * 0.9, length))
  profile.push(new Vector2(throatR * 0.68, length * 0.08))
  return new LatheGeometry(profile, 32)
}

/**
 * True 3D helical antenna coil winding around local `+Y` from `y = 0` to `y = height`.
 * @param radius - helix centerline radius.
 * @param height - axial height.
 * @param turns - number of complete turns.
 * @param wireR - conductor tube radius.
 * @returns extruded tube geometry.
 */
export function helixCoil(radius: number, height: number, turns: number, wireR: number): TubeGeometry {
  const samples = Math.max(24, Math.round(turns * 14))
  const points: Vector3[] = []
  for (let i = 0; i <= samples; i++) {
    const u = i / samples
    const angle = u * turns * TAU
    const taper = 1 - u * 0.18
    points.push(new Vector3(Math.cos(angle) * radius * taper, u * height, Math.sin(angle) * radius * taper))
  }
  return new TubeGeometry(new CatmullRomCurve3(points), samples, wireR, 6, false)
}

/**
 * Beveled rectangular plate/housing centered on the origin for realistic specular edge catchlights.
 * @param width - X extent (including bevel).
 * @param height - Y extent (including bevel).
 * @param depth - Z extent (including bevel).
 * @param bevel - corner and edge bevel size.
 * @returns centered `ExtrudeGeometry`.
 */
export function beveledBox(width: number, height: number, depth: number, bevel: number): ExtrudeGeometry {
  const b = Math.min(bevel, width * 0.18, height * 0.18, depth * 0.18)
  const w = Math.max(1e-4, width - b * 2)
  const d = Math.max(1e-4, depth - b * 2)
  const hw = w / 2
  const hd = d / 2
  const r = b * 0.7
  const shape = new Shape()
  shape.moveTo(-hw + r, -hd)
  shape.lineTo(hw - r, -hd)
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r)
  shape.lineTo(hw, hd - r)
  shape.quadraticCurveTo(hw, hd, hw - r, hd)
  shape.lineTo(-hw + r, hd)
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r)
  shape.lineTo(-hw, -hd + r)
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd)
  const bodyH = Math.max(1e-4, height - b * 2)
  const geometry = new ExtrudeGeometry(shape, {
    depth: bodyH,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 4,
  })
  geometry.rotateX(-HALF_PI)
  geometry.translate(0, -bodyH / 2, 0)
  return geometry
}

/**
 * Corner-truncated square plate for circularly polarized microstrip patch antennas.
 * @param width - side length along X and Z.
 * @param height - thickness along Y.
 * @param chamfer - diagonal cut length on opposite corners.
 * @returns centered `ExtrudeGeometry`.
 */
export function truncatedPatch(width: number, height: number, chamfer: number): ExtrudeGeometry {
  const h = width / 2
  const c = Math.min(chamfer, h * 0.65)
  const shape = new Shape()
  shape.moveTo(-h + c, -h)
  shape.lineTo(h, -h)
  shape.lineTo(h, h - c)
  shape.lineTo(h - c, h)
  shape.lineTo(-h, h)
  shape.lineTo(-h, -h + c)
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
  geometry.rotateX(-HALF_PI)
  geometry.translate(0, -height / 2, 0)
  return geometry
}

/**
 * Flared optical sunshade baffle with internal matte-black knife-edge stray-light vanes
 * and an optional slanted lip cut.
 * @param group - parent group.
 * @param y - base Y elevation.
 * @param baseR - inner attachment radius.
 * @param topR - outer aperture radius.
 * @param length - baffle height along `+Y`.
 * @param slant - bevel droop ratio across the aperture lip (`0` = flat).
 * @param vanes - number of internal stray-light baffle rings.
 * @param outerMat - exterior finish material.
 * @param innerMat - ultra-matte interior cavity material.
 * @param rimMat - aperture lip trim material.
 */
export function baffleHood(
  group: Group,
  y: number,
  baseR: number,
  topR: number,
  length: number,
  slant: number,
  vanes: number,
  outerMat: Material,
  innerMat: Material,
  rimMat: Material,
): void {
  const segments = 32
  const outer = new CylinderGeometry(topR, baseR, length, segments, 1, true)
  const inner = new CylinderGeometry(topR * 0.93, baseR * 0.92, length * 0.99, segments, 1, true)
  if (slant > 0) {
    for (const geo of [outer, inner]) {
      const pos = geo.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        const py = pos.getY(i)
        if (py > 0) {
          const px = pos.getX(i)
          pos.setY(i, py + (px / Math.max(topR, 1e-4)) * length * slant)
        }
      }
      geo.computeVertexNormals()
    }
  }
  put(group, outer, outerMat, [0, y + length * 0.5, 0])
  put(group, inner, innerMat, [0, y + length * 0.5, 0], [0, 0, 0], false)
  // Stiffened rim ring angled to match the slanted baffle mouth.
  const rimTilt = slant > 0 ? Math.atan2(length * slant, topR) : 0
  const rim = new TorusGeometry(topR * 0.97, Math.max(topR * 0.032, 0.002), 8, segments)
  rim.scale(1 / Math.cos(rimTilt), 1, 1)
  put(group, rim, rimMat, [0, y + length, 0], [HALF_PI, 0, rimTilt])
  // Stepped internal knife-edge stray-light stops.
  for (let i = 1; i <= vanes; i++) {
    const u = i / (vanes + 1.15)
    const r = baseR + (topR - baseR) * u
    put(
      group,
      new TorusGeometry(r * 0.89, r * 0.028, 6, 28),
      innerMat,
      [0, y + length * u * (1 - slant * 0.45), 0],
      [HALF_PI, 0, 0],
      false,
    )
  }
}

/**
 * Composite-overwrapped pressure vessel (COPV) or titanium propellant tank with
 * polar metal bosses and equatorial mounting strap bands.
 * @param group - parent group.
 * @param radius - tank barrel radius.
 * @param barrelLength - straight cylinder length (`0` builds a spherical tank).
 * @param at - tank center `[x, y, z]`.
 * @param turn - tank orientation `[rx, ry, rz]`.
 * @param shellMat - tank shell finish.
 * @param bossMat - polar boss / weld flange finish.
 * @param strapMat - retaining band finish.
 */
export function copvTank(
  group: Group,
  radius: number,
  barrelLength: number,
  at: Triple,
  turn: Triple,
  shellMat: Material,
  bossMat: Material,
  strapMat: Material,
): void {
  const tank = new Group()
  tank.position.set(at[0], at[1], at[2])
  tank.rotation.set(turn[0], turn[1], turn[2])
  const shellGeo = barrelLength > 0
    ? new CapsuleGeometry(radius, barrelLength, 10, 28)
    : new SphereGeometry(radius, 28, 18)
  put(tank, shellGeo, shellMat, [0, 0, 0])
  const poleY = barrelLength * 0.5 + radius * 0.94
  for (const sign of [-1, 1] as const) {
    put(tank, new CylinderGeometry(radius * 0.2, radius * 0.28, radius * 0.22, 16), bossMat, [0, sign * poleY, 0])
    put(tank, new CylinderGeometry(radius * 0.1, radius * 0.1, radius * 0.14, 12), bossMat, [0, sign * (poleY + radius * 0.14), 0])
  }
  const bands = barrelLength > 0 ? [-barrelLength * 0.34, barrelLength * 0.34] : [0]
  for (const by of bands) {
    put(tank, new TorusGeometry(radius * 1.01, radius * 0.036, 8, 28), strapMat, [0, by, 0], [HALF_PI, 0, 0])
  }
  group.add(tank)
}

/**
 * Smooth U-turn tube connecting two parallel heat pipes or fluid manifolds.
 * @param group - parent group.
 * @param x0 - first pipe X position.
 * @param x1 - second pipe X position.
 * @param y - base Y elevation of the pipe ends.
 * @param z - local Z offset.
 * @param bow - Y excursion of the bend (positive bends toward `+Y`, negative toward `-Y`).
 * @param radius - tube radius.
 * @param material - shared finish material.
 */
export function pipeBend(
  group: Group,
  x0: number,
  x1: number,
  y: number,
  z: number,
  bow: number,
  radius: number,
  material: Material,
): void {
  const mid = (x0 + x1) * 0.5
  const curve = new CatmullRomCurve3([
    new Vector3(x0, y, z),
    new Vector3(x0, y + bow * 0.72, z),
    new Vector3(mid, y + bow, z),
    new Vector3(x1, y + bow * 0.72, z),
    new Vector3(x1, y, z),
  ])
  put(group, new TubeGeometry(curve, 14, radius, 6, false), material, [0, 0, 0])
}
