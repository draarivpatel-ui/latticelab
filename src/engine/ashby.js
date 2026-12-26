/**
 * Ashby Materials Library & Performance Index Engine
 * Curated database of engineering & advanced materials with Ashby performance indices.
 * All data is deterministic and offline. No external fetches.
 */

// ---------------------------------------------------------------------------
// Material property database
// Each material: id, name, family, rho (kg/m^3), E (GPa), sigma_y (MPa),
// K_IC (MPa*m^0.5), k (W/mK), T_max (C), co2 (kg CO2/kg), cost (USD/kg)
// ---------------------------------------------------------------------------

export const MATERIALS = [
  // --- Polymers (thermoplastics for 3D printing) ---
  { id: 'pla',       name: 'PLA',              family: 'polymer',    rho: 1240,  E: 3.5,   sigma_y: 50,   K_IC: 1.0,  k: 0.13, T_max: 60,   co2: 2.5,  cost: 20 },
  { id: 'petg',      name: 'PETG',             family: 'polymer',    rho: 1270,  E: 2.1,   sigma_y: 45,   K_IC: 1.5,  k: 0.15, T_max: 70,   co2: 3.0,  cost: 25 },
  { id: 'abs',       name: 'ABS',              family: 'polymer',    rho: 1050,  E: 2.3,   sigma_y: 40,   K_IC: 2.0,  k: 0.17, T_max: 80,   co2: 3.5,  cost: 18 },
  { id: 'peek',      name: 'PEEK',             family: 'polymer',    rho: 1300,  E: 3.6,   sigma_y: 100,  K_IC: 2.5,  k: 0.25, T_max: 250,  co2: 8.0,  cost: 400 },
  { id: 'pa12',      name: 'Nylon PA12',       family: 'polymer',    rho: 1010,  E: 1.7,   sigma_y: 48,   K_IC: 3.0,  k: 0.25, T_max: 120,  co2: 5.0,  cost: 50 },
  { id: 'pc',        name: 'Polycarbonate',    family: 'polymer',    rho: 1200,  E: 2.4,   sigma_y: 65,   K_IC: 2.2,  k: 0.20, T_max: 115,  co2: 4.0,  cost: 30 },
  { id: 'tpu',       name: 'TPU 95A',          family: 'polymer',    rho: 1210,  E: 0.05,  sigma_y: 25,   K_IC: 8.0,  k: 0.20, T_max: 80,   co2: 4.5,  cost: 35 },

  // --- Metals ---
  { id: 'al6061',    name: 'Al 6061-T6',       family: 'metal',      rho: 2700,  E: 69,    sigma_y: 276,  K_IC: 29,   k: 167,  T_max: 200,  co2: 8.0,  cost: 3 },
  { id: 'ti64',      name: 'Ti-6Al-4V',        family: 'metal',      rho: 4430,  E: 114,   sigma_y: 880,  K_IC: 75,   k: 6.7,  T_max: 400,  co2: 35,   cost: 30 },
  { id: 'ss316l',    name: '316L Stainless',   family: 'metal',      rho: 7990,  E: 193,   sigma_y: 290,  K_IC: 200,  k: 16,   T_max: 870,  co2: 5.5,  cost: 4 },
  { id: 'mgaz31',    name: 'Mg AZ31',          family: 'metal',      rho: 1770,  E: 45,    sigma_y: 200,  K_IC: 15,   k: 96,   T_max: 150,  co2: 20,   cost: 5 },
  { id: 'cu',        name: 'Copper C110',      family: 'metal',      rho: 8940,  E: 117,   sigma_y: 220,  K_IC: 90,   k: 390,  T_max: 200,  co2: 4.0,  cost: 9 },
  { id: 'in718',     name: 'Inconel 718',      family: 'metal',      rho: 8190,  E: 200,   sigma_y: 1030, K_IC: 95,   k: 11,   T_max: 700,  co2: 25,   cost: 60 },
  { id: 'nitinol',   name: 'Nitinol (NiTi)',   family: 'metal',      rho: 6450,  E: 75,    sigma_y: 500,  K_IC: 50,   k: 18,   T_max: 400,  co2: 40,   cost: 80 },

  // --- Composites ---
  { id: 'cfrp',      name: 'CFRP (T300/Epoxy)', family: 'composite', rho: 1600,  E: 135,   sigma_y: 1500, K_IC: 35,   k: 5,    T_max: 180,  co2: 25,   cost: 40 },
  { id: 'gfrp',      name: 'GFRP (E-glass)',   family: 'composite', rho: 1900,  E: 45,    sigma_y: 1000, K_IC: 25,   k: 1,    T_max: 150,  co2: 8,    cost: 8 },
  { id: 'kevlar',    name: 'Kevlar-Epoxy',     family: 'composite', rho: 1400,  E: 80,    sigma_y: 1300, K_IC: 40,   k: 0.5,  T_max: 200,  co2: 30,   cost: 50 },
  { id: 'cfrp_pla',  name: 'CFR-PLA (15% CF)', family: 'composite', rho: 1200,  E: 12,    sigma_y: 80,   K_IC: 2.0,  k: 0.3,  T_max: 80,   co2: 4,    cost: 60 },

  // --- Ceramics & Advanced ---
  { id: 'sic',       name: 'Silicon Carbide',  family: 'ceramic',   rho: 3210,  E: 410,   sigma_y: 550,  K_IC: 4,    k: 120,  T_max: 1600, co2: 12,   cost: 15 },
  { id: 'alumina',   name: 'Alumina (Al2O3)',  family: 'ceramic',   rho: 3970,  E: 370,   sigma_y: 400,  K_IC: 4,    k: 30,   T_max: 1700, co2: 8,    cost: 10 },
  { id: 'boro',      name: 'Borosilicate',     family: 'ceramic',   rho: 2230,  E: 64,    sigma_y: 70,   K_IC: 0.8,  k: 1.2,  T_max: 500,  co2: 2,    cost: 3 },
  { id: 'zro2',      name: 'Zirconia (ZrO2)',  family: 'ceramic',   rho: 6100,  E: 210,   sigma_y: 800,  K_IC: 8,    k: 2.5,  T_max: 1200, co2: 15,   cost: 25 },
  { id: 'si3n4',     name: 'Silicon Nitride',  family: 'ceramic',   rho: 3200,  E: 310,   sigma_y: 600,  K_IC: 6,    k: 30,   T_max: 1200, co2: 10,   cost: 20 },

  // --- Metamaterials / Nanomaterials ---
  { id: 'carbon_aero', name: 'Carbon Aerogel', family: 'metamaterial', rho: 200, E: 0.01, sigma_y: 0.5, K_IC: 0.01, k: 0.02, T_max: 400, co2: 50, cost: 200 },
  { id: 'graphene',    name: 'Graphene (monolayer eq)', family: 'metamaterial', rho: 2200, E: 1000, sigma_y: 130000, K_IC: 15, k: 3000, T_max: 600, co2: 100, cost: 500 },
];

// ---------------------------------------------------------------------------
// Ashby Performance Indices
// ---------------------------------------------------------------------------

/**
 * Compute an Ashby performance index for a material.
 * @param {object} mat - material object with rho, E, sigma_y
 * @param {string} index - one of: 'E/rho', 'E^0.5/rho', 'E^0.333/rho',
 *   'sigma_y/rho', 'sigma_y^0.667/rho', 'sigma_y^0.5/rho'
 * @returns {number} performance index value
 */
export function performanceIndex(mat, index) {
  const { rho, E, sigma_y } = mat;
  // Convert E from GPa to Pa for consistency, sigma_y from MPa to Pa
  const E_Pa = E * 1e9;
  const sy_Pa = sigma_y * 1e6;

  switch (index) {
    case 'E/rho':           return E_Pa / rho;                    // stiff tie
    case 'E^0.5/rho':       return Math.sqrt(E_Pa) / rho;         // stiff beam
    case 'E^0.333/rho':     return Math.cbrt(E_Pa) / rho;         // stiff plate
    case 'sigma_y/rho':     return sy_Pa / rho;                   // strong tie
    case 'sigma_y^0.667/rho': return Math.pow(sy_Pa, 2/3) / rho;  // strong beam
    case 'sigma_y^0.5/rho': return Math.sqrt(sy_Pa) / rho;        // strong plate
    default: throw new Error(`Unknown performance index: ${index}`);
  }
}

export const PERFORMANCE_INDICES = [
  { id: 'E/rho',             label: 'Stiff Tie',    formula: 'E/rho',             slope: 1,    axis: 'E',       unit: 'Pa/(kg/m^3)' },
  { id: 'E^0.5/rho',         label: 'Stiff Beam',   formula: 'E^(1/2)/rho',       slope: 0.5,  axis: 'E',       unit: 'Pa^(1/2)/(kg/m^3)' },
  { id: 'E^0.333/rho',       label: 'Stiff Plate',  formula: 'E^(1/3)/rho',       slope: 1/3,  axis: 'E',       unit: 'Pa^(1/3)/(kg/m^3)' },
  { id: 'sigma_y/rho',       label: 'Strong Tie',   formula: 'sigma_y/rho',       slope: 1,    axis: 'sigma_y', unit: 'Pa/(kg/m^3)' },
  { id: 'sigma_y^0.667/rho', label: 'Strong Beam',  formula: 'sigma_y^(2/3)/rho', slope: 2/3,  axis: 'sigma_y', unit: 'Pa^(2/3)/(kg/m^3)' },
  { id: 'sigma_y^0.5/rho',   label: 'Strong Plate', formula: 'sigma_y^(1/2)/rho', slope: 0.5,  axis: 'sigma_y', unit: 'Pa^(1/2)/(kg/m^3)' },
];

/**
 * Rank materials by a performance index (descending).
 * @param {string} index - performance index id
 * @param {Array} materials - optional subset of materials (defaults to MATERIALS)
 * @returns {Array} sorted array of { material, value }
 */
export function rankByIndex(index, materials = MATERIALS) {
  return materials
    .map(mat => ({ material: mat, value: performanceIndex(mat, index) }))
    .sort((a, b) => b.value - a.value);
}

/**
 * Extract Pareto-optimal materials for a two-objective optimization.
 * Objectives: minimize rho, maximize E (stiffness-to-weight)
 * @param {string} xAxis - 'rho' | 'E' | 'sigma_y' | 'K_IC' | 'co2' | 'cost'
 * @param {string} yAxis - 'rho' | 'E' | 'sigma_y' | 'K_IC' | 'co2' | 'cost'
 * @param {boolean} minimizeX - true to minimize x, false to maximize
 * @param {boolean} minimizeY - true to minimize y, false to maximize
 * @param {Array} materials - optional subset of materials (defaults to MATERIALS)
 * @returns {Array} Pareto-optimal materials
 */
export function paretoFrontier(xAxis = 'rho', yAxis = 'E', minimizeX = true, minimizeY = false, materials = MATERIALS) {
  const points = materials.map(m => ({
    material: m,
    x: m[xAxis],
    y: m[yAxis],
  }));

  const isDominated = (p, q) => {
    const xBetter = minimizeX ? q.x <= p.x : q.x >= p.x;
    const yBetter = minimizeY ? q.y <= p.y : q.y >= p.y;
    const xStrict = minimizeX ? q.x < p.x : q.x > p.x;
    const yStrict = minimizeY ? q.y < p.y : q.y > p.y;
    return xBetter && yBetter && (xStrict || yStrict);
  };

  return points.filter(p => !points.some(q => q !== p && isDominated(p, q)));
}

/**
 * Get materials filtered by family.
 * @param {string} family - 'polymer' | 'metal' | 'composite' | 'ceramic' | 'metamaterial'
 * @returns {Array} filtered materials
 */
export function byFamily(family) {
  return MATERIALS.filter(m => m.family === family);
}

/**
 * Get a material by id.
 * @param {string} id
 * @returns {object|undefined}
 */
export function getMaterial(id) {
  return MATERIALS.find(m => m.id === id);
}

/**
 * Compute iso-index slope line points for Ashby chart.
 * For log-log plot: log10(y) = slope * log10(x) + log10(indexValue)
 *
 * The indexValue is in Pa-based SI units (as returned by performanceIndex).
 * The returned y values are divided by yUnitScale so they match the chart
 * axis units: pass 1e9 when the y-axis plots E in GPa, 1e6 when it plots
 * sigma_y in MPa, or 1 to get raw Pa values.
 *
 * @param {string} index - performance index id
 * @param {number} indexValue - target index value (Pa-based, from performanceIndex)
 * @param {number} xMin - minimum x value (chart units, e.g. kg/m^3)
 * @param {number} xMax - maximum x value (chart units)
 * @param {number} steps - number of points
 * @param {number} yUnitScale - divisor to convert y from Pa to chart units (1e9 for GPa, 1e6 for MPa, 1 for Pa)
 * @returns {Array} array of {x, y} points with y in chart units
 */
export function isoLine(index, indexValue, xMin, xMax, steps = 50, yUnitScale = 1) {
  const def = PERFORMANCE_INDICES.find(d => d.id === index);
  if (!def) throw new Error(`Unknown index: ${index}`);

  const points = [];
  const logMin = Math.log10(xMin);
  const logMax = Math.log10(xMax);

  for (let i = 0; i <= steps; i++) {
    const logX = logMin + (logMax - logMin) * (i / steps);
    const x = Math.pow(10, logX);
    // index = y_Pa^slope / x  =>  y_Pa = (index * x)^(1/slope)
    // y_chart = y_Pa / yUnitScale
    const yPa = Math.pow(indexValue * x, 1 / def.slope);
    const y = yPa / yUnitScale;
    points.push({ x, y });
  }
  return points;
}

/**
 * Rank materials by embodied CO2 (ascending, lowest first) for eco-conscious selection.
 * @param {Array} materials - optional subset of materials (defaults to MATERIALS)
 * @returns {Array} sorted array of { material, co2, rank }
 */
export function ecoRank(materials = MATERIALS) {
  return materials
    .map(m => ({ material: m, co2: m.co2 }))
    .sort((a, b) => a.co2 - b.co2)
    .map((entry, i) => ({ ...entry, rank: i + 1 }));
}
