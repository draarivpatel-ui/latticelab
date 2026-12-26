/**
 * LatticeLab Live Takeaway Engine
 * Pure helpers that compute a concise, plain-English, data-backed verdict
 * for the active tab directly from live simulation state.
 * No DOM access, no randomness, fully deterministic.
 */

import {
  MATERIALS, PERFORMANCE_INDICES, rankByIndex, paretoFrontier, ecoRank,
} from './ashby.js';
import { ARCHITECTURES, analyzeLattice } from './lattice.js';
import { analyzeComposite } from './composite.js';

// Axes where smaller values are better for Pareto dominance
const MINIMIZE_AXES = new Set(['rho', 'co2', 'cost']);

/**
 * Format a numeric score compactly for banner display.
 * @param {number} value
 * @returns {string}
 */
export function formatScore(value) {
  if (typeof value !== 'number' || !isFinite(value)) return 'n/a';
  const abs = Math.abs(value);
  if (abs === 0) return '0';
  if (abs >= 1000 || abs < 0.01) return value.toExponential(2);
  if (abs >= 100) return value.toFixed(1);
  if (abs >= 1) return value.toFixed(2);
  return value.toFixed(3);
}

/**
 * Format a signed margin value.
 * @param {number} value
 * @param {number} digits
 * @returns {string}
 */
function formatSigned(value, digits) {
  const sign = value >= 0 ? '+' : '';
  return sign + value.toFixed(digits);
}

function toFamilySet(families) {
  if (families instanceof Set) return families;
  return new Set(Array.isArray(families) ? families : []);
}

/**
 * Ashby tab verdict: top-ranked material, performance index score with
 * units, and Pareto-optimal count under current filters and eco toggle.
 * @param {object} state - { index, families, ecoMode, xAxis, yAxis, materials }
 * @returns {object} { ok, status, text, topName, topValue, topUnit, paretoCount, materialCount }
 */
export function ashbyTakeaway({
  index = '',
  families = [],
  ecoMode = false,
  xAxis = 'rho',
  yAxis = 'E',
  materials = MATERIALS,
} = {}) {
  const fams = toFamilySet(families);
  const filtered = materials.filter(m => fams.has(m.family));

  if (filtered.length === 0) {
    return {
      ok: false,
      status: 'warn',
      topName: null,
      topValue: null,
      topUnit: null,
      paretoCount: 0,
      materialCount: 0,
      text: 'No material families selected. Enable at least one family filter to see a live verdict.',
    };
  }

  const minimizeX = MINIMIZE_AXES.has(xAxis);
  const minimizeY = MINIMIZE_AXES.has(yAxis);
  const paretoCount = paretoFrontier(xAxis, yAxis, minimizeX, minimizeY, filtered).length;

  if (ecoMode) {
    const top = ecoRank(filtered)[0];
    return {
      ok: true,
      status: 'info',
      topName: top.material.name,
      topValue: top.co2,
      topUnit: 'kg CO2/kg',
      paretoCount,
      materialCount: filtered.length,
      text: `Eco pick: ${top.material.name} has the lowest embodied carbon at ${top.co2} kg CO2/kg among ${filtered.length} filtered materials, with ${paretoCount} Pareto-optimal choices on the current axes.`,
    };
  }

  if (index) {
    const def = PERFORMANCE_INDICES.find(d => d.id === index);
    if (!def) {
      return {
        ok: false,
        status: 'warn',
        topName: null,
        topValue: null,
        topUnit: null,
        paretoCount,
        materialCount: filtered.length,
        text: `Unknown performance index: ${index}. Select a valid index to see a ranked verdict.`,
      };
    }
    const top = rankByIndex(index, filtered)[0];
    return {
      ok: true,
      status: 'info',
      topName: top.material.name,
      topValue: top.value,
      topUnit: def.unit,
      paretoCount,
      materialCount: filtered.length,
      text: `Top pick: ${top.material.name} leads the ${def.label} index at ${formatScore(top.value)} ${def.unit}, with ${paretoCount} Pareto-optimal materials among ${filtered.length} under current filters.`,
    };
  }

  return {
    ok: true,
    status: 'info',
    topName: null,
    topValue: null,
    topUnit: null,
    paretoCount,
    materialCount: filtered.length,
    text: `${paretoCount} Pareto-optimal materials among ${filtered.length} under current filters. Select a performance index or eco ranking for a top pick.`,
  };
}

/**
 * Lattice tab verdict: effective relative modulus and strength of the chosen
 * architecture at the current relative density, plus mass savings vs the
 * solid base material.
 * @param {object} state - { material, relDensity, archId, orientation }
 * @returns {object} { ok, status, text, relativeModulus, relativeStrength, massSavingsPct, ... }
 */
export function latticeTakeaway({ material, relDensity, archId = 'bending', orientation = 'XY' } = {}) {
  if (!material) {
    return {
      ok: false,
      status: 'warn',
      relativeModulus: null,
      relativeStrength: null,
      massSavingsPct: null,
      text: 'Select a base material to see a live lattice verdict.',
    };
  }

  let a;
  try {
    a = analyzeLattice(material, relDensity, archId, orientation);
  } catch (e) {
    return {
      ok: false,
      status: 'warn',
      relativeModulus: null,
      relativeStrength: null,
      massSavingsPct: null,
      text: `Lattice inputs out of range: ${e.message}`,
    };
  }

  const arch = ARCHITECTURES[archId];
  const archName = arch ? arch.name.split('(')[0].trim() : archId;
  const relativeModulus = a.EStar / material.E;
  const relativeStrength = a.sigmaStar / material.sigma_y;
  const massSavingsPct = (1 - relDensity) * 100;

  return {
    ok: true,
    status: 'info',
    architecture: archId,
    relDensity,
    effectiveModulus: a.EStar,
    effectiveStrength: a.sigmaStar,
    relativeModulus,
    relativeStrength,
    massSavingsPct,
    text: `${archName} at ${(relDensity * 100).toFixed(0)}% relative density: modulus is ${(relativeModulus * 100).toFixed(1)}% of solid ${material.name} (${formatScore(a.EStar)} GPa) and strength is ${(relativeStrength * 100).toFixed(1)}% (${formatScore(a.sigmaStar)} MPa), saving ${massSavingsPct.toFixed(0)}% mass versus the solid base material.`,
  };
}

/**
 * Composite tab verdict: longitudinal versus transverse modulus
 * reinforcement factor at the current fiber volume fraction.
 * @param {object} state - { Em, Ef, Vf, aspectRatio }
 * @returns {object} { ok, status, text, longitudinalFactor, transverseFactor, ... }
 */
export function compositeTakeaway({ Em, Ef, Vf, aspectRatio } = {}) {
  let c;
  try {
    c = analyzeComposite(Em, Ef, Vf, aspectRatio);
  } catch (e) {
    return {
      ok: false,
      status: 'warn',
      longitudinalFactor: null,
      transverseFactor: null,
      text: `Composite inputs out of range: ${e.message}`,
    };
  }

  const longitudinalFactor = c.E1 / Em;
  const transverseFactor = c.E2 / Em;
  const anisotropy = c.E2 > 0 ? c.E1 / c.E2 : null;

  return {
    ok: true,
    status: 'info',
    E1: c.E1,
    E2: c.E2,
    longitudinalFactor,
    transverseFactor,
    anisotropy,
    text: `At fiber volume fraction ${Vf.toFixed(2)}: longitudinal modulus is ${longitudinalFactor.toFixed(2)}x the matrix (${formatScore(c.E1)} GPa) versus transverse ${transverseFactor.toFixed(2)}x (${formatScore(c.E2)} GPa), an anisotropy ratio of ${anisotropy.toFixed(1)}:1.`,
  };
}

/**
 * Stress & Fracture tab verdict: governing Safety Factor, PASS/FAIL status,
 * and buckling/fracture margins.
 * @param {object} analysis - result of analyzeCantilever or analyzeThreePointBend
 * @returns {object} { ok, status, text, governingSF, bucklingMargin, fractureMargin, ... }
 */
export function stressTakeaway(analysis) {
  if (!analysis || typeof analysis.safetyFactor !== 'number' || !isFinite(analysis.safetyFactor)) {
    return {
      ok: false,
      status: 'warn',
      governingSF: null,
      bucklingMargin: null,
      fractureMargin: null,
      text: 'Run a stress analysis with valid inputs to see a live verdict.',
    };
  }

  const yieldSF = analysis.safetyFactor;
  const fractureSF = typeof analysis.fractureSF === 'number' && isFinite(analysis.fractureSF)
    ? analysis.fractureSF
    : null;
  const governingSF = fractureSF != null ? Math.min(yieldSF, fractureSF) : yieldSF;
  const overallPass = !!analysis.overallPass;
  const status = overallPass ? 'PASS' : 'FAIL';

  const bucklingMargin = typeof analysis.bucklingStress === 'number' && analysis.bucklingStress != null
    ? analysis.bucklingStress - analysis.sigmaVmMax
    : null;
  const fractureMargin = fractureSF != null ? fractureSF - 1 : null;

  const parts = [`Governing safety factor ${governingSF.toFixed(2)}: ${status}`];
  if (bucklingMargin != null) {
    parts.push(`buckling margin ${formatSigned(bucklingMargin, 3)} MPa`);
  }
  if (fractureMargin != null) {
    parts.push(`fracture margin ${formatSigned(fractureMargin, 2)} SF`);
  }
  const failureModes = Array.isArray(analysis.failureModes) ? analysis.failureModes : [];
  if (!overallPass && failureModes.length > 0) {
    parts.push(`failing modes: ${failureModes.join(', ')}`);
  }

  return {
    ok: true,
    status,
    overallPass,
    governingSF,
    yieldSF,
    fractureSF,
    bucklingMargin,
    fractureMargin,
    failureModes,
    text: parts.join('; ') + '.',
  };
}
