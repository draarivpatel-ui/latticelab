/**
 * Cantilever & 3-Point Bend Stress / Von Mises Safety Analyzer
 * Computes bending stress, shear stress, Von Mises equivalent stress,
 * deflection, part mass, and safety factor for 3D-printed parts.
 * All equations deterministic. Fully deterministic.
 */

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
 * @returns {object} stress analysis results
 */
export function analyzeCantilever({ L, b, h, F, E, sigmaY, rho }) {
  validateBeamParams({ L, b, h, F, E, sigmaY, rho });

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

  // Von Mises equivalent stress at outer fiber (where sigma is max, tau is 0)
  // At the neutral axis, sigma=0 and tau is max
  // Combined worst case: sigma_vm = sqrt(sigma_x^2 + 3*tau_xy^2)
  // At outer fiber: sigma_vm = sigma_bend (tau=0)
  // At neutral axis: sigma_vm = sqrt(3) * tau_max
  const sigmaVmOuter = sigmaBend;
  const sigmaVmNeutral = Math.sqrt(3) * tauMax;
  const sigmaVmMax = Math.max(sigmaVmOuter, sigmaVmNeutral);

  // Tip deflection: delta = F * L^3 / (3 * E * I)
  // E in GPa = 1e9 Pa = 1e3 N/mm^2, I in mm^4, L in mm, F in N
  const E_N_mm2 = E * 1000;           // Convert GPa to N/mm^2 (MPa)
  const deltaTip = (F * L * L * L) / (3 * E_N_mm2 * I);  // mm

  // Part mass: volume * density
  const volume_m3 = (L * b * h) * 1e-9;  // mm^3 to m^3
  const mass_kg = volume_m3 * rho;
  const mass_g = mass_kg * 1000;

  // Safety factor
  const SF = sigmaY / sigmaVmMax;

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
    passes: SF >= 1.0,
    failureMode: SF < 1.0 ? 'yield' : (deltaTip > L / 50 ? 'excessive deflection' : 'none'),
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
 * @returns {object} stress analysis results
 */
export function analyzeThreePointBend({ L, b, h, F, E, sigmaY, rho }) {
  validateBeamParams({ L, b, h, F, E, sigmaY, rho });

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

  // Safety factor
  const SF = sigmaY / sigmaVmMax;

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
    passes: SF >= 1.0,
    failureMode: SF < 1.0 ? 'yield' : (deltaMid > L / 100 ? 'excessive deflection' : 'none'),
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
