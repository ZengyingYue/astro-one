/**
 * Ground-station visibility: rise/set and culmination search over an Earth-fixed trajectory,
 * with satellite illumination and site darkness at culmination for optical tracking.
 * @module @astro-one/astrodynamics/passes
 */

import { sunPosition, sunlitFraction } from './ephemeris.ts'
import { earthOrientation, enuMatrix, gcrfToItrf, gcrfToTod, geodeticToItrf } from './frames.ts'
import { apply3, cross, dot, goldenSectionMax, mul3, norm, rot3, sub, wrap2pi } from './linalg.ts'
import { OMEGA_EARTH } from './constants.ts'
import type { Geodetic, LookAngles, StateVector, UtcMs, Vec3 } from './types.ts'

const OMEGA_VEC: Vec3 = [0, 0, OMEGA_EARTH]

/** GCRF state as a function of time. */
export type InertialTrajectory = (t: UtcMs) => StateVector

/** One visibility pass. */
export interface Pass {
  /** Rise above the elevation mask, or the window start when already visible. */
  readonly rise: UtcMs
  /** Set below the mask, or the window end when still visible. */
  readonly set: UtcMs
  /** Culmination time. */
  readonly culmination: UtcMs
  /** Look angles at rise, culmination, and set. */
  readonly riseAngles: LookAngles
  /** Look angles at culmination. */
  readonly culminationAngles: LookAngles
  /** Look angles at set. */
  readonly setAngles: LookAngles
  /** Whether the pass was already in progress at the window start. */
  readonly truncatedStart: boolean
  /** Whether the pass continues past the window end. */
  readonly truncatedEnd: boolean
  /** Sunlit fraction of the satellite at culmination (0 umbra … 1 full sun). */
  readonly sunlit: number
  /** Sun elevation at the site at culmination, rad. */
  readonly siteSunElevation: number
}

/**
 * Search visibility passes over a window.
 * @param trajectory - GCRF satellite trajectory.
 * @param site - ground station.
 * @param start - window start.
 * @param end - window end.
 * @param minElevation - elevation mask, rad.
 * @param stepMs - coarse sampling step; must be shorter than the shortest pass of interest.
 * @returns passes in time order.
 */
export function findPasses(
  trajectory: InertialTrajectory, site: Geodetic, start: UtcMs, end: UtcMs, minElevation: number, stepMs: number,
): Pass[] {
  const siteItrf = geodeticToItrf(site)
  const enu = enuMatrix(site.lat, site.lon)
  const lookAt = (target: StateVector): LookAngles => {
    const rho = sub(target.r, siteItrf)
    const local = apply3(enu, rho)
    const range = norm(rho)
    return {
      az: wrap2pi(Math.atan2(local[0], local[1])),
      el: Math.asin(local[2] / range),
      range,
      rangeRate: dot(rho, target.v) / range,
    }
  }
  const angles = (t: UtcMs): LookAngles => lookAt(gcrfToItrf(trajectory(t), t))
  const above = (t: UtcMs): number => angles(t).el - minElevation
  const refine = (lo: UtcMs, hi: UtcMs, rising: boolean): UtcMs => {
    let a = lo
    let b = hi
    for (let i = 0; i < 60 && b - a > 1; i++) {
      const mid = (a + b) / 2
      if ((above(mid) >= 0) === rising) b = mid
      else a = mid
    }
    return (a + b) / 2
  }
  const passes: Pass[] = []
  let t = start
  let visible = above(t) >= 0
  let riseTime: UtcMs | undefined = visible ? start : undefined
  while (t < end) {
    const next = Math.min(end, t + stepMs)
    const nowVisible = above(next) >= 0
    if (!visible && nowVisible) riseTime = refine(t, next, true)
    if (visible && !nowVisible) passes.push(build(riseTime as UtcMs, refine(t, next, false), riseTime === start, false))
    visible = nowVisible
    t = next
  }
  if (visible) passes.push(build(riseTime as UtcMs, end, riseTime === start, true))
  return passes

  function build(rise: UtcMs, set: UtcMs, truncatedStart: boolean, truncatedEnd: boolean): Pass {
    const culmination = goldenSectionMax(x => angles(x).el, rise, set, 80, 1)
    const state = trajectory(culmination)
    const rSun = sunPosition(culmination)
    const o = earthOrientation(culmination)
    const toPef = mul3(rot3(o.gast), gcrfToTod(o))
    const rPef = apply3(toPef, state.r)
    const stateItrf: StateVector = {
      r: apply3(o.polarMotion, rPef),
      v: apply3(o.polarMotion, sub(apply3(toPef, state.v), cross(OMEGA_VEC, rPef))),
    }
    const sunFixed = apply3(o.polarMotion, apply3(toPef, rSun))
    const toSun = apply3(enu, sub(sunFixed, siteItrf))
    return {
      rise,
      set,
      culmination,
      riseAngles: angles(rise),
      culminationAngles: lookAt(stateItrf),
      setAngles: angles(set),
      truncatedStart,
      truncatedEnd,
      sunlit: sunlitFraction(state.r, rSun),
      siteSunElevation: Math.asin(toSun[2] / norm(toSun)),
    }
  }
}
