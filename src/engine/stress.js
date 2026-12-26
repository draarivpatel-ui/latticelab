/**
 * Cantilever & 3-Point Bend Stress / Von Mises Safety Analyzer
 * Computes bending stress, shear stress, Von Mises equivalent stress,
 * deflection, part mass, and a unified PASS/FAIL verdict accounting for
 * yield, buckling, fracture, and deflection limit failure modes.
 * All equations deterministic. Fully deterministic.
 */

/**
 * Compute the unified structural verdict from all failure mode checks.
 * @param {object} checks - { yieldSF, bucklingStress, appliedStress, fractureSF, deflection, deflectionLimit }
 * @returns {object} { overallPass, failureModes, yieldPass, bucklingPass, fracturePass, deflectionPass }
 */
export function unifiedVerdict({ yieldSF, bucklingStress, appliedStress, fractureSF, deflection, deflectionLimit }) {
  const failureModes = [];

  const yieldPass = yieldSF >= 1.0;
  if (!yieldPass) failureModes.push('yield');

  const bucklingPass = bucklingStress == null || appliedStress < bucklingStress;
  if (!bucklingPass) failureModes.push('buckling');

  const fracturePass = fractureSF == null || fractureSF >= 1.0;
  if (!fracturePass) failureModes.push('fracture');

  const deflectionPass = deflectionLimit == null || deflection <= deflectionLimit;
  if (!deflectionPass) failureModes.push('deflection');

  return {
    overallPass: failureModes.length === 0,
    failureModes,
    yieldPass,
    bucklingPass,
    fracturePass,
    deflectionPass,
  };
}

/**
 * Analyze a cantilever beam with point load at the tip.
 * @param {object} params
 *   - L: beam length (mm)
 *   - b: beam width (mm)
 *   - h: beam height (mm)
 *   - F: tip load (N)
 *   - E: effective modulus (GPa)
 *   - sigmaY: effective yield strength (MPa)
 *   - rho: effective density (kg/m^3)
 *   - bucklingStress: effective elastic buckling stress (MPa, optional)
 *   - K_IC: effective fracture toughness (MPa*m^0.5, optional)
 *   - crackLength: assumed crack length (mm, optional, default 1.0)
 *   - deflectionLimit: maximum allowed deflection (mm, optional, default L/100)
 * @returns {object} stress analysis results with unified verdict
 */
export function analyzeCantilever({ L, b, h, F, E, sigmaY, rho, bucklingStress = null, K_IC = null, crackLength = 1.0, deflectionLimit = null }) {
  validateBeamParams({ L, b, h, F, E, sigmaY, rho });
  validateCrackLength(crackLength);

  // Cross-section properties (rectangular)
  const A = b * h;                    // area (mm^2)
  const I = (b * h * h * h) / 12;     // second moment of area (mm^4)
  const c = h / 2;                    // distance to outer fiber (mm)
  const W = I / c;                    // section modulus (mm^3)

  // Maximum bending moment at fixed end: M = F * L
  const M_max = F * L;                // N*mm

  // Maximum bending stress: sigma = M / W = M * c / I
  const sigmaBend = M_max / W;        // MPa (N/mm^2)

  // Maximum transverse shear stress (rectangular cross-section):
  // tau_max = 3/2 * V / A  where V = F
  const tauMax = 1.5 * F / A;         // MPa

  // Von Mises equivalent stress
  const sigmaVmOuter = sigmaBend;
  const sigmaVmNeutral = Math.sqrt(3) * tauMax;
  const sigmaVmMax = Math.max(sigmaVmOuter, sigmaVmNeutral);

  // Tip deflection: delta = F * L^3 / (3 * E * I)
  const E_N_mm2 = E * 1000;           // Convert GPa to N/mm^2 (MPa)
  const deltaTip = (F * L * L * L) / (3 * E_N_mm2 * I);  // mm

  // Part mass: volume * density
  const volume_m3 = (L * b * h) * 1e-9;  // mm^3 to m^3
  const mass_kg = volume_m3 * rho;
  const mass_g = mass_kg * 1000;

  // Safety factor against yield
  const SF = sigmaY / sigmaVmMax;

  // Default deflection limit: L/100
  const defLimit = deflectionLimit != null ? deflectionLimit : L / 100;

  // Fracture screening (if K_IC provided)
  let fractureSF = null;
  let K_I = null;
  if (K_IC != null && K_IC > 0) {
    const a_m = crackLength / 1000;
    K_I = sigmaVmMax * Math.sqrt(Math.PI * a_m);
    fractureSF = K_IC / K_I;
  }

  // Unified verdict across all failure modes
  const verdict = unifiedVerdict({
    yieldSF: SF,
    bucklingStress,
    appliedStress: sigmaVmMax,
    fractureSF,
    deflection: deltaTip,
    deflectionLimit: defLimit,
  });

  return {
    loadCase: 'cantilever',
    L, b, h, F,
    area: A,
    momentOfInertia: I,
    sectionModulus: W,
    maxBendingMoment: M_max,
    sigmaBend,
    tauMax,
    sigmaVmOuter,
    sigmaVmNeutral,
    sigmaVmMax,
    deltaTip,
    mass_g,
    mass_kg,
    sigmaY,
    safetyFactor: SF,
    bucklingStress,
    K_IC,
    K_I,
    fractureSF,
    crackLength,
    deflectionLimit: defLimit,
    passes: verdict.overallPass,
    overallPass: verdict.overallPass,
    failureModes: verdict.failureModes,
    failureMode: verdict.failureModes.length > 0 ? verdict.failureModes[0] : 'none',
    yieldPass: verdict.yieldPass,
    bucklingPass: verdict.bucklingPass,
    fracturePass: verdict.fracturePass,
    deflectionPass: verdict.deflectionPass,
  };
}

/**
 * Analyze a 3-point bend test.
 * @param {object} params
 *   - L: span length (mm)
 *   - b: beam width (mm)
 *   - h: beam height (mm)
 *   - F: center load (N)
 *   - E: effective modulus (GPa)
 *   - sigmaY: effective yield strength (MPa)
 *   - rho: effective density (kg/m^3)
 *   - bucklingStress: effective elastic buckling stress (MPa, optional)
 *   - K_IC: effective fracture toughness (MPa*m^0.5, optional)
 *   - crackLength: assumed crack length (mm, optional, default 1.0)
 *   - deflectionLimit: maximum allowed deflection (mm, optional, default L/100)
 * @returns {object} stress analysis results with unified verdict
 */
export function analyzeThreePointBend({ L, b, h, F, E, sigmaY, rho, bucklingStress = null, K_IC = null, crackLength = 1.0, deflectionLimit = null }) {
  validateBeamParams({ L, b, h, F, E, sigmaY, rho });
  validateCrackLength(crackLength);

  // Cross-section properties
  const A = b * h;
  const I = (b * h * h * h) / 12;
  const c = h / 2;
  const W = I / c;

  // Maximum bending moment at center: M = F * L / 4
  const M_max = (F * L) / 4;          // N*mm

  // Maximum bending stress
  const sigmaBend = M_max / W;        // MPa

  // Maximum transverse shear stress: tau_max = 3/2 * (F/2) / A
  const tauMax = 1.5 * (F / 2) / A;   // MPa

  // Von Mises
  const sigmaVmOuter = sigmaBend;
  const sigmaVmNeutral = Math.sqrt(3) * tauMax;
  const sigmaVmMax = Math.max(sigmaVmOuter, sigmaVmNeutral);

  // Midspan deflection: delta = F * L^3 / (48 * E * I)
  const E_N_mm2 = E * 1000;
  const deltaMid = (F * L * L * L) / (48 * E_N_mm2 * I);  // mm

  // Part mass
  const volume_m3 = (L * b * h) * 1e-9;
  const mass_kg = volume_m3 * rho;
  const mass_g = mass_kg * 1000;

  // Safety factor against yield
  const SF = sigmaY / sigmaVmMax;

  // Default deflection limit: L/100
  const defLimit = deflectionLimit != null ? deflectionLimit : L / 100;

  // Fracture screening (if K_IC provided)
  let fractureSF = null;
  let K_I = null;
  if (K_IC != null && K_IC > 0) {
    const a_m = crackLength / 1000;
    K_I = sigmaVmMax * Math.sqrt(Math.PI * a_m);
    fractureSF = K_IC / K_I;
  }

  // Unified verdict across all failure modes
  const verdict = unifiedVerdict({
    yieldSF: SF,
    bucklingStress,
    appliedStress: sigmaVmMax,
    fractureSF,
    deflection: deltaMid,
    deflectionLimit: defLimit,
  });

  return {
    loadCase: 'three-point-bend',
    L, b, h, F,
    area: A,
    momentOfInertia: I,
    sectionModulus: W,
    maxBendingMoment: M_max,
    sigmaBend,
    tauMax,
    sigmaVmOuter,
    sigmaVmNeutral,
    sigmaVmMax,
    deltaMid,
    mass_g,
    mass_kg,
    sigmaY,
    safetyFactor: SF,
    bucklingStress,
    K_IC,
    K_I,
    fractureSF,
    crackLength,
    deflectionLimit: defLimit,
    passes: verdict.overallPass,
    overallPass: verdict.overallPass,
    failureModes: verdict.failureModes,
    failureMode: verdict.failureModes.length > 0 ? verdict.failureModes[0] : 'none',
    yieldPass: verdict.yieldPass,
    bucklingPass: verdict.bucklingPass,
    fracturePass: verdict.fracturePass,
    deflectionPass: verdict.deflectionPass,
  };
}

/**
 * Generate stress profile along beam height for heatmap visualization.
 * @param {object} params - same as analyzeCantilever
 * @param {number} steps - number of points along height
 * @returns {Array} array of { y, sigmaX, tauXY, sigmaVm } from bottom to top
 */
export function stressProfile({ L, b, h, F, E, sigmaY, rho }, loadCase = 'cantilever', steps = 20) {
  validateBeamParams({ L, b, h, F, E, sigmaY, rho });

  const A = b * h;
  const I = (b * h * h * h) / 12;

  const M_max = loadCase === 'cantilever' ? F * L : (F * L) / 4;
  const V = loadCase === 'cantilever' ? F : F / 2;

  const profile = [];
  for (let i = 0; i <= steps; i++) {
    const y = -h / 2 + (h * i) / steps;  // from -h/2 to +h/2
    // Bending stress varies linearly: sigma_x = M * y / I
    const sigmaX = (M_max * y) / I;
    // Shear stress parabolic: tau_xy = (V / (2*I)) * (h^2/4 - y^2)
    const tauXY = (V / (2 * I)) * ((h * h) / 4 - y * y);
    // Von Mises: sigma_vm = sqrt(sigma_x^2 + 3*tau_xy^2)
    const sigmaVm = Math.sqrt(sigmaX * sigmaX + 3 * tauXY * tauXY);
    profile.push({ y, sigmaX, tauXY, sigmaVm });
  }
  return profile;
}

/**
 * Screen a design against yield and fracture criteria.
 * @param {object} analysis - result from analyzeCantilever or analyzeThreePointBend
 * @param {number} K_IC - fracture toughness (MPa*m^0.5)
 * @param {number} crackLength - assumed crack length (mm)
 * @returns {object} screening results
 */
export function fractureScreening(analysis, K_IC, crackLength = 1.0) {
  validateCrackLength(crackLength);
  // Stress intensity factor: K_I = sigma * sqrt(pi * a)
  // sigma in MPa, a in mm -> convert a to m: a_m = a / 1000
  const a_m = crackLength / 1000;
  const K_I = analysis.sigmaVmMax * Math.sqrt(Math.PI * a_m);
  const fractureSF = K_IC / K_I;

  return {
    K_I,
    K_IC,
    crackLength,
    fractureSF,
    yieldPass: analysis.safetyFactor >= 1.0,
    fracturePass: fractureSF >= 1.0,
    overallPass: analysis.safetyFactor >= 1.0 && fractureSF >= 1.0,
  };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validateCrackLength(crackLength) {
  if (typeof crackLength !== 'number' || isNaN(crackLength) || crackLength < 0) {
    throw new Error(`crackLength must be >= 0, got ${crackLength}`);
  }
}

function validateBeamParams({ L, b, h, F, E, sigmaY, rho }) {
  const params = { L, b, h, F, E, sigmaY, rho };
  for (const [key, val] of Object.entries(params)) {
    if (typeof val !== 'number' || isNaN(val)) {
      throw new Error(`${key} must be a number, got ${val}`);
    }
  }
  if (L <= 0) throw new Error('L must be > 0');
  if (b <= 0) throw new Error('b must be > 0');
  if (h <= 0) throw new Error('h must be > 0');
  if (F < 0) throw new Error('F must be >= 0');
  if (E <= 0) throw new Error('E must be > 0');
  if (sigmaY <= 0) throw new Error('sigmaY must be > 0');
  if (rho <= 0) throw new Error('rho must be > 0');
}
