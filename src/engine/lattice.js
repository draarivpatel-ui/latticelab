/**
 * Gibson-Ashby Cellular Lattice & 3D-Print Infill Scaling Engine
 * Models bending-dominated, stretching-dominated, and TPMS gyroid architectures.
 * All equations are deterministic. Fully deterministic.
 */

// ---------------------------------------------------------------------------
// Architecture definitions
// n = modulus scaling exponent, m = strength scaling exponent
// ---------------------------------------------------------------------------

export const ARCHITECTURES = {
  bending: {
    id: 'bending',
    name: 'Bending-Dominated (Kelvin/Cubic Foam)',
    n: 2,      // E* / E_s = C1 * (rho_star/rho_s)^n
    m: 1.5,    // sigma* / sigma_ys = C2 * (rho_star/rho_s)^m
    C1: 1.0,   // modulus prefactor
    C2: 0.3,   // strength prefactor
    bucklingExp: 2,  // elastic buckling scales as (rho_star/rho_s)^2
    description: 'Cell edges bend under load. Low stiffness and strength at low relative density.',
  },
  stretching: {
    id: 'stretching',
    name: 'Stretching-Dominated (Octet-Truss)',
    n: 1,
    m: 1,
    C1: 0.3,
    C2: 0.3,
    bucklingExp: 2,  // Euler strut buckling scales as (rho_star/rho_s)^2 (Deshpande-Ashby-Fleck)
    description: 'Cell struts carry axial loads. High stiffness and strength even at low relative density.',
  },
  gyroid: {
    id: 'gyroid',
    name: 'TPMS Gyroid',
    n: 1.6,
    m: 1.35,
    C1: 0.45,
    C2: 0.35,
    bucklingExp: 1.8,
    description: 'Triply Periodic Minimal Surface. Smooth, shear-friendly, excellent energy absorption.',
  },
};

// Print-layer anisotropy knockdown factors (XY vs Z build orientation)
export const ANISOTROPY = {
  XY: { modulus: 1.0,  strength: 1.0,  label: 'XY (in-plane)' },
  Z:  { modulus: 0.75, strength: 0.65, label: 'Z (build direction)' },
};

// ---------------------------------------------------------------------------
// Core Gibson-Ashby scaling functions
// ---------------------------------------------------------------------------

/**
 * Compute effective modulus of a cellular lattice.
 * E* = C1 * E_s * (rho_star/rho_s)^n * anisotropyKnockdown
 * @param {number} Es - solid modulus (GPa)
 * @param {number} relDensity - relative density rho_star/rho_s in [0.05, 0.80]
 * @param {string} archId - 'bending' | 'stretching' | 'gyroid'
 * @param {string} orientation - 'XY' | 'Z'
 * @returns {number} effective modulus E* (GPa)
 */
export function effectiveModulus(Es, relDensity, archId = 'bending', orientation = 'XY') {
  validateRelDensity(relDensity);
  const arch = ARCHITECTURES[archId];
  if (!arch) throw new Error(`Unknown architecture: ${archId}`);
  const aniso = ANISOTROPY[orientation];
  if (!aniso) throw new Error(`Unknown orientation: ${orientation}`);

  return arch.C1 * Es * Math.pow(relDensity, arch.n) * aniso.modulus;
}

/**
 * Compute effective yield strength of a cellular lattice.
 * sigma* = C2 * sigma_ys * (rho_star/rho_s)^m * anisotropyKnockdown
 * @param {number} sigmaYs - solid yield strength (MPa)
 * @param {number} relDensity - relative density
 * @param {string} archId - architecture id
 * @param {string} orientation - 'XY' | 'Z'
 * @returns {number} effective yield strength sigma* (MPa)
 */
export function effectiveStrength(sigmaYs, relDensity, archId = 'bending', orientation = 'XY') {
  validateRelDensity(relDensity);
  const arch = ARCHITECTURES[archId];
  if (!arch) throw new Error(`Unknown architecture: ${archId}`);
  const aniso = ANISOTROPY[orientation];
  if (!aniso) throw new Error(`Unknown orientation: ${orientation}`);

  return arch.C2 * sigmaYs * Math.pow(relDensity, arch.m) * aniso.strength;
}

/**
 * Compute elastic buckling stress of a cellular lattice.
 * sigma_el* = C3 * E_s * (rho_star/rho_s)^bucklingExp * anisotropyKnockdown
 * @param {number} Es - solid modulus (GPa)
 * @param {number} relDensity - relative density
 * @param {string} archId - architecture id
 * @param {string} orientation - 'XY' | 'Z'
 * @returns {number} elastic buckling stress (MPa)
 */
export function elasticBucklingStress(Es, relDensity, archId = 'bending', orientation = 'XY') {
  validateRelDensity(relDensity);
  const arch = ARCHITECTURES[archId];
  if (!arch) throw new Error(`Unknown architecture: ${archId}`);
  const aniso = ANISOTROPY[orientation];
  if (!aniso) throw new Error(`Unknown orientation: ${orientation}`);

  // Buckling stress in MPa: E_s in GPa -> convert to MPa (x1000)
  // Scales with build-direction modulus knockdown (Euler buckling ~ E_s)
  const C3 = 0.05;
  return C3 * Es * 1000 * Math.pow(relDensity, arch.bucklingExp) * aniso.modulus;
}

/**
 * Compute energy absorption per unit mass using the Gibson-Ashby
 * densification/crush model for cellular solids.
 *
 * For elastomeric and plastic foams, the energy absorbed per unit volume
 * up to densification strain eps_d is approximately:
 *   W_V = sigma_pl * eps_d
 * where sigma_pl is the plateau stress and eps_d = 1 - relDensity
 * is the densification strain (Gibson and Ashby, "Cellular Solids", 2nd ed.).
 *
 * The plateau stress scales with relative density as sigma_pl ~ sigma_ys * relDensity^m.
 * Energy per unit mass is then W_V / rhoStar.
 *
 * @param {number} sigmaStar - effective plateau strength (MPa)
 * @param {number} EStar - effective modulus (GPa, unused in crush model, kept for API consistency)
 * @param {number} rhoStar - effective density (kg/m^3)
 * @param {number} relDensity - relative density (for densification strain)
 * @param {number} solidRho - solid parent density (kg/m^3, for densification strain)
 * @returns {number} energy absorption per unit mass (kJ/kg)
 */
export function energyAbsorptionPerMass(sigmaStar, EStar, rhoStar, relDensity = null, solidRho = null) {
  if (rhoStar <= 0 || sigmaStar <= 0) return 0;

  // Densification strain: eps_d = 1 - relDensity (Gibson-Ashby)
  // Fall back to elastic energy model if relDensity not provided
  if (relDensity === null || solidRho === null) {
    // Legacy elastic energy: W = sigma^2 / (2E) per volume
    if (EStar <= 0) return 0;
    const energyPerVolume_MJ_m3 = (sigmaStar * sigmaStar) / (2 * EStar * 1000);
    const energyPerMass_J_kg = (energyPerVolume_MJ_m3 * 1e6) / rhoStar;
    return energyPerMass_J_kg / 1000; // kJ/kg
  }

  // Gibson-Ashby crush model: W_V = sigma_pl * eps_d
  // eps_d = 1 - rho*/rho_s = 1 - relDensity
  const densificationStrain = 1 - relDensity;
  if (densificationStrain <= 0) return 0;

  // sigmaStar in MPa = 1e6 Pa = 1 MJ/m^3 per unit strain
  // W_V (MJ/m^3) = sigmaStar (MPa) * eps_d
  const energyPerVolume_MJ_m3 = sigmaStar * densificationStrain;
  // Convert to J/kg: (MJ/m^3 * 1e6 J/MJ) / (kg/m^3) = J/kg
  const energyPerMass_J_kg = (energyPerVolume_MJ_m3 * 1e6) / rhoStar;
  return energyPerMass_J_kg / 1000; // kJ/kg
}

/**
 * Compute scaled fracture toughness of a cellular lattice.
 * K_IC_star scales with relative density as K_IC_star = K_IC_solid * relDensity^q
 * where q is typically 1.0-1.5 for bending-dominated foams (Gibson-Ashby).
 * @param {number} solidKIC - solid parent fracture toughness (MPa*m^0.5)
 * @param {number} relDensity - relative density (rho_star / rho_solid)
 * @param {string} archId - architecture id
 * @returns {number} effective lattice fracture toughness (MPa*m^0.5)
 */
export function scaledFractureToughness(solidKIC, relDensity, archId = 'bending') {
  validateRelDensity(relDensity);
  const arch = ARCHITECTURES[archId];
  if (!arch) throw new Error(`Unknown architecture: ${archId}`);

  // Fracture toughness scaling exponent: typically matches strength exponent m
  // for bending-dominated foams (cell edge bending controls crack propagation)
  const q = arch.m;
  return solidKIC * Math.pow(relDensity, q);
}

/**
 * Full lattice analysis for a given solid material and architecture.
 * @param {object} solidMat - parent solid material { rho, E, sigma_y }
 * @param {number} relDensity - relative density in [0.05, 0.80]
 * @param {string} archId - architecture id
 * @param {string} orientation - 'XY' | 'Z'
 * @returns {object} complete lattice analysis
 */
export function analyzeLattice(solidMat, relDensity, archId = 'bending', orientation = 'XY') {
  validateRelDensity(relDensity);
  const arch = ARCHITECTURES[archId];
  if (!arch) throw new Error(`Unknown architecture: ${archId}`);

  const rhoStar = solidMat.rho * relDensity;
  const EStar = effectiveModulus(solidMat.E, relDensity, archId, orientation);
  const sigmaStar = effectiveStrength(solidMat.sigma_y, relDensity, archId, orientation);
  const sigmaElStar = elasticBucklingStress(solidMat.E, relDensity, archId, orientation);
  const energyAbs = energyAbsorptionPerMass(sigmaStar, EStar, rhoStar, relDensity, solidMat.rho);
  const KICStar = solidMat.K_IC != null ? scaledFractureToughness(solidMat.K_IC, relDensity, archId) : null;

  // Specific properties (divided by effective density)
  const specificModulus = EStar / rhoStar;           // GPa/(kg/m^3)
  const specificStrength = sigmaStar / rhoStar;      // MPa/(kg/m^3)

  return {
    architecture: archId,
    architectureName: arch.name,
    orientation,
    relDensity,
    rhoStar,
    EStar,
    sigmaStar,
    sigmaElStar,
    KICStar,
    energyAbsorption: energyAbs,
    specificModulus,
    specificStrength,
    solidMaterial: solidMat.id,
    solidMaterialName: solidMat.name,
  };
}

/**
 * Generate scaling curve data for plotting.
 * @param {object} solidMat - parent solid material
 * @param {string} archId - architecture id
 * @param {string} orientation - 'XY' | 'Z'
 * @param {number} steps - number of points
 * @returns {Array} array of analysis results across density range
 */
export function scalingCurve(solidMat, archId = 'bending', orientation = 'XY', steps = 40) {
  const results = [];
  const minRD = 0.05;
  const maxRD = 0.80;
  for (let i = 0; i <= steps; i++) {
    const rd = minRD + (maxRD - minRD) * (i / steps);
    results.push(analyzeLattice(solidMat, rd, archId, orientation));
  }
  return results;
}

/**
 * Compare architectures at a given relative density.
 * @param {object} solidMat - parent solid material
 * @param {number} relDensity - relative density
 * @param {string} orientation - 'XY' | 'Z'
 * @returns {Array} comparison of all architectures
 */
export function compareArchitectures(solidMat, relDensity, orientation = 'XY') {
  return Object.keys(ARCHITECTURES).map(archId =>
    analyzeLattice(solidMat, relDensity, archId, orientation)
  );
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validateRelDensity(rd) {
  if (typeof rd !== 'number' || isNaN(rd)) {
    throw new Error('Relative density must be a number');
  }
  if (rd < 0.05 || rd > 0.80) {
    throw new Error(`Relative density ${rd} out of range [0.05, 0.80]`);
  }
}
