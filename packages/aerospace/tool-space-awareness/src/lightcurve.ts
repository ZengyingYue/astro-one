/**
 * Light-curve period analysis: the generalized (floating-mean, weighted) Lomb–Scargle
 * periodogram of Zechmeister and Kürster (2009) with its analytic false-alarm probability, and
 * Stellingwerf (1978) phase dispersion minimization to compare a period with its double.
 * @module @astro-one/tool-space-awareness/lightcurve
 */

import { goldenSectionMax, TWO_PI } from '@astro-one/astrodynamics'

/** One photometric measurement. */
export interface Photometry {
  /** Time, s, on any common origin. */
  readonly t: number
  /** Magnitude. */
  readonly mag: number
  /** One-sigma magnitude uncertainty. */
  readonly sigma: number
}

/** Periodogram value at one frequency. */
export interface PeriodogramPoint {
  /** Frequency, Hz. */
  readonly frequency: number
  /** Normalized power in [0, 1]. */
  readonly power: number
  /** Semi-amplitude of the best-fit sinusoid, magnitudes. */
  readonly amplitude: number
}

/** Precomputed normalized weights and variance for evaluating a light curve across many frequencies. */
export interface PreparedLightcurve {
  /** Sample times, s. */
  readonly t: Float64Array
  /** Normalized inverse-variance weights summing to 1. */
  readonly w: Float64Array
  /** Weighted mean-subtracted magnitudes times normalized weight, `w[k] * (mag[k] - mean)`. */
  readonly wy: Float64Array
  /** Weighted variance `YY = Σ w_k (y_k − ȳ)²`. */
  readonly yy: number
}

/**
 * Precompute frequency-independent weights and variance for repeated Lomb–Scargle evaluations.
 * @param points - measurements, at least three.
 * @returns prepared arrays and variance.
 */
export function prepareLombScargle(points: readonly Photometry[]): PreparedLightcurve {
  const n = points.length
  const t = new Float64Array(n)
  const w = new Float64Array(n)
  let total = 0
  for (let k = 0; k < n; k++) {
    const p = points[k] as Photometry
    t[k] = p.t
    const wk = 1 / (p.sigma * p.sigma)
    w[k] = wk
    total += wk
  }
  let mean = 0
  for (let k = 0; k < n; k++) {
    const wk = (w[k] as number) / total
    w[k] = wk
    mean += wk * (points[k] as Photometry).mag
  }
  const wy = new Float64Array(n)
  let yy = 0
  for (let k = 0; k < n; k++) {
    const wk = w[k] as number
    const dy = (points[k] as Photometry).mag - mean
    wy[k] = wk * dy
    yy += wk * dy * dy
  }
  return { t, w, wy, yy }
}

/**
 * Generalized Lomb–Scargle power and sinusoid amplitude using precomputed light-curve statistics.
 * @param prepared - precomputed light curve from {@link prepareLombScargle}.
 * @param frequency - trial frequency, Hz.
 * @returns the normalized power and fitted semi-amplitude.
 */
export function lombScarglePrepared(prepared: PreparedLightcurve, frequency: number): PeriodogramPoint {
  if (!(prepared.yy > 0)) return { frequency, power: 0, amplitude: 0 }
  const { t, w, wy, yy: YY } = prepared
  const omega = TWO_PI * frequency
  let c = 0, s = 0, YC = 0, YS = 0, cc = 0, ss = 0, cs = 0
  for (let k = 0; k < t.length; k++) {
    const wk = w[k] as number
    const wyk = wy[k] as number
    const x = omega * (t[k] as number)
    const cos = Math.cos(x)
    const sin = Math.sin(x)
    c += wk * cos
    s += wk * sin
    YC += wyk * cos
    YS += wyk * sin
    cc += wk * cos * cos
    ss += wk * sin * sin
    cs += wk * cos * sin
  }
  const CC = cc - c * c
  const SS = ss - s * s
  const CS = cs - c * s
  const d = CC * SS - CS * CS
  if (!(d > 0)) return { frequency, power: 0, amplitude: 0 }
  const a = (YC * SS - YS * CS) / d
  const b = (YS * CC - YC * CS) / d
  return { frequency, power: Math.min(1, (SS * YC * YC + CC * YS * YS - 2 * CS * YC * YS) / (YY * d)), amplitude: Math.hypot(a, b) }
}

/**
 * Generalized Lomb–Scargle power and sinusoid amplitude.
 * @param points - measurements, at least three.
 * @param frequency - trial frequency, Hz.
 * @returns the normalized power and fitted semi-amplitude.
 */
export function lombScargle(points: readonly Photometry[], frequency: number): PeriodogramPoint {
  return lombScarglePrepared(prepareLombScargle(points), frequency)
}

/**
 * False-alarm probability of a periodogram peak (Zechmeister and Kürster 2009, eqs. 24–25).
 * @param power - normalized peak power.
 * @param count - number of measurements.
 * @param independent - number of independent frequencies searched.
 * @returns the probability that noise alone gives a peak this high.
 */
export function falseAlarmProbability(power: number, count: number, independent: number): number {
  const single = (1 - power) ** ((count - 3) / 2)
  return Math.min(1, -Math.expm1(Math.max(1, independent) * Math.log1p(-Math.min(single, 1 - 1e-16))))
}

/**
 * Stellingwerf phase-dispersion statistic: pooled within-bin variance over total variance.
 * @param points - measurements.
 * @param period - trial period, s.
 * @param bins - phase bins.
 * @returns Θ; values well below 1 indicate a coherent light curve at this period.
 */
export function phaseDispersion(points: readonly Photometry[], period: number, bins: number): number {
  const mean = points.reduce((s, p) => s + p.mag, 0) / points.length
  const total = points.reduce((s, p) => s + (p.mag - mean) ** 2, 0) / (points.length - 1)
  const groups: number[][] = Array.from({ length: bins }, () => [])
  for (const p of points) {
    const phase = (((p.t / period) % 1) + 1) % 1
    ;(groups[Math.min(bins - 1, Math.floor(phase * bins))] as number[]).push(p.mag)
  }
  let pooled = 0
  let dof = 0
  for (const g of groups) {
    if (g.length < 2) continue
    const m = g.reduce((s, x) => s + x, 0) / g.length
    pooled += g.reduce((s, x) => s + (x - m) ** 2, 0)
    dof += g.length - 1
  }
  return dof === 0 || !(total > 0) ? 1 : pooled / dof / total
}

/**
 * Local maxima of a periodogram, strongest first.
 * @param periodogram - values on an ascending frequency grid.
 * @param count - largest number of peaks.
 * @returns the peaks.
 */
export function strongestPeaks(periodogram: readonly PeriodogramPoint[], count: number): PeriodogramPoint[] {
  const peaks = periodogram.filter((p, k) => p.power > 0
    && (k === 0 || p.power > (periodogram[k - 1] as PeriodogramPoint).power)
    && (k === periodogram.length - 1 || p.power >= (periodogram[k + 1] as PeriodogramPoint).power))
  return peaks.sort((a, b) => b.power - a.power).slice(0, count)
}

/**
 * Golden-section refinement of a periodogram peak within one grid step on each side.
 * @param points - measurements or precomputed light curve.
 * @param peak - grid peak.
 * @param step - grid frequency step, Hz.
 * @returns the refined peak, never weaker than the grid peak.
 */
export function refinePeak(points: readonly Photometry[] | PreparedLightcurve, peak: PeriodogramPoint, step: number): PeriodogramPoint {
  const prepared = Array.isArray(points) ? prepareLombScargle(points) : points as PreparedLightcurve
  const frequency = goldenSectionMax(f => lombScarglePrepared(prepared, f).power, peak.frequency - step, peak.frequency + step, 40)
  const refined = lombScarglePrepared(prepared, frequency)
  return refined.power > peak.power ? refined : peak
}
