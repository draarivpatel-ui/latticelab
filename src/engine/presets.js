/**
 * Presets & Export Engine
 * 4 realistic presets, CSV/JSON export, printable material-spec sheet.
 * All deterministic. Fully deterministic.
 */

import { getMaterial, MATERIALS, performanceIndex, rankByIndex } from './ashby.js';
import { analyzeLattice, ARCHITECTURES, scaledFractureToughness } from './lattice.js';
import { analyzeComposite } from './composite.js';
import { analyzeCantilever, analyzeThreePointBend } from './stress.js';

// ---------------------------------------------------------------------------
// Presets
// Each preset is tuned so that passing presets have physically sensible
// deflections (well under L/100) and the intentionally-overloaded preset
// (crash-bumper) clearly demonstrates failure.
// ---------------------------------------------------------------------------

export const PRESETS = [
  {
    id: 'drone-arm',
    name: 'Drone Carbon-Lattice Arm',
    description: 'Lightweight cantilever arm for a racing drone using CFRP with octet-truss lattice core. Designed to PASS all failure modes.',
    material: 'cfrp',
    architecture: 'stretching',
    relDensity: 0.30,
    orientation: 'XY',
    loadCase: 'cantilever',
    geometry: { L: 120, b: 20, h: 12, F: 30 },
    expectedVerdict: 'pass',
  },
  {
    id: 'peek-bracket',
    name: '3D-Printed PEEK Medical Bracket',
    description: 'Load-bearing medical bracket printed in PEEK with gyroid infill for stiffness and biocompatibility. Designed to PASS all failure modes.',
    material: 'peek',
    architecture: 'gyroid',
    relDensity: 0.50,
    orientation: 'XY',
    loadCase: 'three-point-bend',
    geometry: { L: 80, b: 25, h: 15, F: 150 },
    expectedVerdict: 'pass',
  },
  {
    id: 'aerospace-gyroid',
    name: 'Lightweight Aerospace Gyroid Core',
    description: 'Ti-6Al-4V gyroid sandwich core for aerospace panel, optimized for stiffness-to-weight. Designed to PASS all failure modes.',
    material: 'ti64',
    architecture: 'gyroid',
    relDensity: 0.25,
    orientation: 'XY',
    loadCase: 'three-point-bend',
    geometry: { L: 200, b: 50, h: 20, F: 800 },
    expectedVerdict: 'pass',
  },
  {
    id: 'crash-bumper',
    name: 'Crash-Absorbing Cellular Bumper (Overloaded)',
    description: 'TPU bending-dominated foam bumper intentionally overloaded to demonstrate FAIL verdict with multiple failure modes (yield, buckling, deflection).',
    material: 'tpu',
    architecture: 'bending',
    relDensity: 0.30,
    orientation: 'XY',
    loadCase: 'three-point-bend',
    geometry: { L: 100, b: 40, h: 30, F: 800 },
    expectedVerdict: 'fail',
  },
];

/**
 * Get a preset by id.
 * @param {string} id
 * @returns {object|undefined}
 */
export function getPreset(id) {
  return PRESETS.find(p => p.id === id);
}

/**
 * Run a full analysis for a preset.
 * @param {string} presetId
 * @returns {object} complete analysis results
 */
export function analyzePreset(presetId) {
  const preset = getPreset(presetId);
  if (!preset) throw new Error(`Unknown preset: ${presetId}`);

  const mat = getMaterial(preset.material);
  if (!mat) throw new Error(`Unknown material: ${preset.material}`);

  const lattice = analyzeLattice(mat, preset.relDensity, preset.architecture, preset.orientation);

  const stressParams = {
    ...preset.geometry,
    E: lattice.EStar,
    sigmaY: lattice.sigmaStar,
    rho: lattice.rhoStar,
    bucklingStress: lattice.sigmaElStar,
    K_IC: lattice.KICStar,
    crackLength: 1.0,
  };

  const stress = preset.loadCase === 'cantilever'
    ? analyzeCantilever(stressParams)
    : analyzeThreePointBend(stressParams);

  // Embodied CO2 for the part
  const embodiedCO2_kg = stress.mass_kg * mat.co2;

  return {
    preset,
    material: mat,
    lattice,
    stress,
    embodiedCO2_kg,
  };
}

// ---------------------------------------------------------------------------
// Export functions
// ---------------------------------------------------------------------------

/**
 * Export materials database as CSV.
 * @returns {string} CSV string
 */
export function exportMaterialsCSV() {
  const headers = ['id', 'name', 'family', 'rho_kg_m3', 'E_GPa', 'sigma_y_MPa', 'K_IC_MPa_m0.5', 'k_W_mK', 'T_max_C', 'co2_kg_kg', 'cost_USD_kg'];
  const rows = MATERIALS.map(m => [
    m.id, m.name, m.family, m.rho, m.E, m.sigma_y, m.K_IC, m.k, m.T_max, m.co2, m.cost,
  ].join(','));
  return [headers.join(','), ...rows].join('\n');
}

/**
 * Export materials database as JSON.
 * @returns {string} JSON string
 */
export function exportMaterialsJSON() {
  return JSON.stringify(MATERIALS, null, 2);
}

/**
 * Export Ashby ranking as CSV.
 * @param {string} index - performance index id
 * @returns {string} CSV string
 */
export function exportRankingCSV(index) {
  const ranked = rankByIndex(index);
  const headers = ['rank', 'material', 'family', 'index_value'];
  const rows = ranked.map((r, i) => [i + 1, r.material.name, r.material.family, r.value.toExponential(6)].join(','));
  return [headers.join(','), ...rows].join('\n');
}

/**
 * Export lattice analysis as CSV.
 * @param {object} solidMat - parent solid material
 * @param {string} archId - architecture id
 * @param {string} orientation - 'XY' | 'Z'
 * @param {number} steps - number of density steps
 * @returns {string} CSV string
 */
export function exportLatticeCSV(solidMat, archId, orientation = 'XY', steps = 20) {
  const headers = ['rel_density', 'rho_star', 'E_star_GPa', 'sigma_star_MPa', 'sigma_el_MPa', 'energy_kJ_kg', 'specific_modulus', 'specific_strength'];
  const rows = [];
  for (let i = 0; i <= steps; i++) {
    const rd = 0.05 + (0.80 - 0.05) * (i / steps);
    const a = analyzeLattice(solidMat, rd, archId, orientation);
    rows.push([
      rd.toFixed(4), a.rhoStar.toFixed(2), a.EStar.toFixed(6),
      a.sigmaStar.toFixed(4), a.sigmaElStar.toFixed(4),
      a.energyAbsorption.toFixed(6), a.specificModulus.toExponential(4),
      a.specificStrength.toExponential(4),
    ].join(','));
  }
  return [headers.join(','), ...rows].join('\n');
}

/**
 * Export composite analysis as CSV.
 * @param {number} Em - matrix modulus (GPa)
 * @param {number} Ef - fiber modulus (GPa)
 * @param {number} aspectRatio - fiber aspect ratio
 * @param {number} steps - number of Vf steps
 * @returns {string} CSV string
 */
export function exportCompositeCSV(Em, Ef, aspectRatio, steps = 20) {
  const headers = ['V_f', 'E1_GPa', 'E2_GPa', 'E_Voigt_GPa', 'E_Reuss_GPa'];
  const rows = [];
  for (let i = 0; i <= steps; i++) {
    const Vf = i / steps;
    const c = analyzeComposite(Em, Ef, Vf, aspectRatio);
    rows.push([Vf.toFixed(4), c.E1.toFixed(6), c.E2.toFixed(6), c.EVoigt.toFixed(6), c.EReuss.toFixed(6)].join(','));
  }
  return [headers.join(','), ...rows].join('\n');
}

/**
 * Generate a printable material-spec sheet as HTML.
 * @param {string} materialId
 * @returns {string} HTML string
 */
export function generateSpecSheet(materialId) {
  const mat = getMaterial(materialId);
  if (!mat) throw new Error(`Unknown material: ${materialId}`);

  const indices = ['E/rho', 'E^0.5/rho', 'E^0.333/rho', 'sigma_y/rho', 'sigma_y^0.667/rho', 'sigma_y^0.5/rho'];
  const indexRows = indices.map(idx => {
    const val = performanceIndex(mat, idx);
    return `<tr><td>${idx}</td><td>${val.toExponential(4)}</td></tr>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Material Spec Sheet: ${mat.name}</title>
<style>
body { font-family: Georgia, serif; max-width: 800px; margin: 40px auto; padding: 0 20px; color: #1a1a2e; }
h1 { border-bottom: 3px solid #e94560; padding-bottom: 10px; }
table { width: 100%; border-collapse: collapse; margin: 20px 0; }
th, td { border: 1px solid #ccc; padding: 8px 12px; text-align: left; }
th { background: #1a1a2e; color: #fff; }
.prop { font-weight: bold; }
.footer { margin-top: 40px; font-size: 0.85em; color: #666; border-top: 1px solid #ccc; padding-top: 10px; }
</style>
</head>
<body>
<h1>${mat.name}</h1>
<p><strong>Family:</strong> ${mat.family}</p>
<h2>Material Properties</h2>
<table>
<tr><th>Property</th><th>Value</th><th>Unit</th></tr>
<tr><td class="prop">Density (rho)</td><td>${mat.rho}</td><td>kg/m^3</td></tr>
<tr><td class="prop">Young's Modulus (E)</td><td>${mat.E}</td><td>GPa</td></tr>
<tr><td class="prop">Yield Strength (sigma_y)</td><td>${mat.sigma_y}</td><td>MPa</td></tr>
<tr><td class="prop">Fracture Toughness (K_IC)</td><td>${mat.K_IC}</td><td>MPa*m^0.5</td></tr>
<tr><td class="prop">Thermal Conductivity (k)</td><td>${mat.k}</td><td>W/mK</td></tr>
<tr><td class="prop">Max Service Temp (T_max)</td><td>${mat.T_max}</td><td>C</td></tr>
<tr><td class="prop">Embodied CO2</td><td>${mat.co2}</td><td>kg CO2/kg</td></tr>
<tr><td class="prop">Cost Index</td><td>${mat.cost}</td><td>USD/kg</td></tr>
</table>
<h2>Ashby Performance Indices</h2>
<table>
<tr><th>Index</th><th>Value</th></tr>
${indexRows}
</table>
<div class="footer">
Generated by LatticeLab - Offline-first Materials Selection Workbench
</div>
</body>
</html>`;
}

/**
 * Export preset analysis as JSON.
 * @param {string} presetId
 * @returns {string} JSON string
 */
export function exportPresetJSON(presetId) {
  const result = analyzePreset(presetId);
  return JSON.stringify(result, null, 2);
}
