/**
 * Halpin-Tsai Short-Fiber Composite Predictor
 * Computes longitudinal & transverse modulus, Tsai-Pagano quasi-isotropic
 * estimate, and Voigt/Reuss bounds verification.
 * All equations deterministic. Fully deterministic.
 */

/**
 * Halpin-Tsai longitudinal modulus E_1.
 * E_1 = E_m * (1 + 2*(L/D)*eta_L*V_f) / (1 - eta_L*V_f)
 * where eta_L = (E_f/E_m - 1) / (E_f/E_m + 2*(L/D))
 * @param {number} Em - matrix modulus (GPa)
 * @param {number} Ef - fiber modulus (GPa)
 * @param {number} Vf - fiber volume fraction [0, 1]
 * @param {number} aspectRatio - fiber aspect ratio L/D
 * @returns {number} longitudinal modulus E_1 (GPa)
 */
export function halpinTsaiLongitudinal(Em, Ef, Vf, aspectRatio) {
  validateInputs(Em, Ef, Vf, aspectRatio);
  if (Vf === 0) return Em;
  if (Vf === 1) return Ef;

  const ratio = Ef / Em;
  const etaL = (ratio - 1) / (ratio + 2 * aspectRatio);
  return Em * (1 + 2 * aspectRatio * etaL * Vf) / (1 - etaL * Vf);
}

/**
 * Halpin-Tsai transverse modulus E_2.
 * E_2 = E_m * (1 + 2*eta_T*V_f) / (1 - eta_T*V_f)
 * where eta_T = (E_f/E_m - 1) / (E_f/E_m + 2)
 * @param {number} Em - matrix modulus (GPa)
 * @param {number} Ef - fiber modulus (GPa)
 * @param {number} Vf - fiber volume fraction [0, 1]
 * @param {number} aspectRatio - fiber aspect ratio L/D (unused for E2, kept for API consistency)
 * @returns {number} transverse modulus E_2 (GPa)
 */
export function halpinTsaiTransverse(Em, Ef, Vf, aspectRatio = 10) {
  validateInputs(Em, Ef, Vf, aspectRatio);
  if (Vf === 0) return Em;
  if (Vf === 1) return Ef;

  const ratio = Ef / Em;
  const etaT = (ratio - 1) / (ratio + 2);
  return Em * (1 + 2 * etaT * Vf) / (1 - etaT * Vf);
}

/**
 * Voigt (rule-of-mixtures) upper bound.
 * E_Voigt = E_f * V_f + E_m * (1 - V_f)
 * @param {number} Em - matrix modulus (GPa)
 * @param {number} Ef - fiber modulus (GPa)
 * @param {number} Vf - fiber volume fraction [0, 1]
 * @returns {number} upper bound modulus (GPa)
 */
export function voigtUpperBound(Em, Ef, Vf) {
  validateVf(Vf);
  return Ef * Vf + Em * (1 - Vf);
}

/**
 * Reuss (inverse rule-of-mixtures) lower bound.
 * E_Reuss = 1 / (V_f/E_f + (1-V_f)/E_m)
 * @param {number} Em - matrix modulus (GPa)
 * @param {number} Ef - fiber modulus (GPa)
 * @param {number} Vf - fiber volume fraction [0, 1]
 * @returns {number} lower bound modulus (GPa)
 */
export function reussLowerBound(Em, Ef, Vf) {
  validateVf(Vf);
  if (Vf === 0) return Em;
  if (Vf === 1) return Ef;
  return 1 / (Vf / Ef + (1 - Vf) / Em);
}

/**
 * Tsai-Pagano quasi-isotropic laminate estimate.
 * Uses the standard invariant-based approximation:
 *   E_iso = (3/8) * E1 + (5/8) * E2
 * This is the widely-cited Tsai-Pagano weighting for quasi-isotropic
 * laminates [0/±45/90]s where the in-plane stiffness is dominated by
 * the transverse and shear contributions. Reduces to E1 when E1=E2
 * (isotropic limit) and satisfies E2 <= E_iso <= E1.
 * Reference: N.J. Pagano, "Exact Solutions for Rectangular Anisotropic
 * Plates" and S.W. Tsai & E. Pagano invariant formulation.
 * @param {number} E1 - longitudinal modulus (GPa)
 * @param {number} E2 - transverse modulus (GPa)
 * @param {number} nu12 - major Poisson's ratio (unused, kept for API consistency)
 * @param {number} G12 - in-plane shear modulus (unused, kept for API consistency)
 * @returns {number} quasi-isotropic modulus (GPa)
 */
export function tsaiPaganoQuasiIsotropic(E1, E2, nu12 = 0.3, G12 = null) {
  // Standard Tsai-Pagano quasi-isotropic weighting: 3/8 * E1 + 5/8 * E2
  return (3 / 8) * E1 + (5 / 8) * E2;
}

/**
 * Full Halpin-Tsai analysis with bounds verification.
 * @param {number} Em - matrix modulus (GPa)
 * @param {number} Ef - fiber modulus (GPa)
 * @param {number} Vf - fiber volume fraction [0, 1]
 * @param {number} aspectRatio - fiber aspect ratio L/D
 * @param {number} nu12 - major Poisson's ratio
 * @returns {object} complete analysis
 */
export function analyzeComposite(Em, Ef, Vf, aspectRatio, nu12 = 0.3) {
  validateInputs(Em, Ef, Vf, aspectRatio);

  const E1 = halpinTsaiLongitudinal(Em, Ef, Vf, aspectRatio);
  const E2 = halpinTsaiTransverse(Em, Ef, Vf, aspectRatio);
  const EVoigt = voigtUpperBound(Em, Ef, Vf);
  const EReuss = reussLowerBound(Em, Ef, Vf);
  const EIso = tsaiPaganoQuasiIsotropic(E1, E2, nu12);

  // Verify bounds: E_Reuss <= E_HT <= E_Voigt
  const boundsOk = EReuss <= E1 + 1e-10 && E1 <= EVoigt + 1e-10;

  return {
    Em,
    Ef,
    Vf,
    aspectRatio,
    E1,
    E2,
    EIso,
    EVoigt,
    EReuss,
    boundsOk,
    reinforcementEfficiency: E1 / EVoigt, // how close to upper bound
  };
}

/**
 * Generate E1 and E2 curves vs Vf for plotting.
 * @param {number} Em - matrix modulus (GPa)
 * @param {number} Ef - fiber modulus (GPa)
 * @param {number} aspectRatio - fiber aspect ratio L/D
 * @param {number} steps - number of points
 * @returns {Array} array of { Vf, E1, E2, EVoigt, EReuss }
 */
export function compositeCurves(Em, Ef, aspectRatio, steps = 50) {
  const results = [];
  for (let i = 0; i <= steps; i++) {
    const Vf = i / steps;
    results.push({
      Vf,
      E1: halpinTsaiLongitudinal(Em, Ef, Vf, aspectRatio),
      E2: halpinTsaiTransverse(Em, Ef, Vf, aspectRatio),
      EVoigt: voigtUpperBound(Em, Ef, Vf),
      EReuss: reussLowerBound(Em, Ef, Vf),
    });
  }
  return results;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validateVf(Vf) {
  if (typeof Vf !== 'number' || isNaN(Vf) || Vf < 0 || Vf > 1) {
    throw new Error(`Vf must be in [0, 1], got ${Vf}`);
  }
}

function validateInputs(Em, Ef, Vf, aspectRatio) {
  if (typeof Em !== 'number' || Em <= 0) throw new Error(`Em must be > 0, got ${Em}`);
  if (typeof Ef !== 'number' || Ef <= 0) throw new Error(`Ef must be > 0, got ${Ef}`);
  validateVf(Vf);
  if (typeof aspectRatio !== 'number' || aspectRatio <= 0) {
    throw new Error(`aspectRatio must be > 0, got ${aspectRatio}`);
  }
}
