import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIALS, performanceIndex, isoLine, ecoRank, getMaterial,
  PERFORMANCE_INDICES, paretoFrontier, rankByIndex, byFamily,
} from '../src/engine/ashby.js';
import {
  analyzeLattice, energyAbsorptionPerMass, scaledFractureToughness,
  elasticBucklingStress, ARCHITECTURES, ANISOTROPY,
} from '../src/engine/lattice.js';
import { tsaiPaganoQuasiIsotropic, analyzeComposite } from '../src/engine/composite.js';
import {
  analyzeCantilever, analyzeThreePointBend, unifiedVerdict,
} from '../src/engine/stress.js';
import { PRESETS, analyzePreset, getPreset } from '../src/engine/presets.js';

// ---------------------------------------------------------------------------
// Fix 1: CO2/cost axes, ecoRank, embodied CO2
// ---------------------------------------------------------------------------

test('REGRESSION: all materials have co2 and cost properties', () => {
  for (const m of MATERIALS) {
    assert.ok(typeof m.co2 === 'number' && m.co2 > 0, `${m.id} missing co2`);
    assert.ok(typeof m.cost === 'number' && m.cost > 0, `${m.id} missing cost`);
  }
});

test('REGRESSION: ecoRank returns materials sorted by CO2 ascending', () => {
  const ranked = ecoRank();
  assert.equal(ranked.length, MATERIALS.length);
  for (let i = 1; i < ranked.length; i++) {
    assert.ok(ranked[i].co2 >= ranked[i - 1].co2, 'ecoRank not sorted ascending');
    assert.equal(ranked[i].rank, i + 1);
  }
});

test('REGRESSION: ecoRank lowest CO2 material is borosilicate', () => {
  const ranked = ecoRank();
  assert.equal(ranked[0].material.id, 'boro');
  assert.equal(ranked[0].co2, 2);
});

test('REGRESSION: analyzePreset includes embodiedCO2_kg', () => {
  for (const p of PRESETS) {
    const result = analyzePreset(p.id);
    assert.ok('embodiedCO2_kg' in result, `Preset ${p.id} missing embodiedCO2_kg`);
    assert.ok(result.embodiedCO2_kg > 0, `Preset ${p.id} embodiedCO2_kg not positive`);
    const expected = result.stress.mass_kg * result.material.co2;
    assert.ok(Math.abs(result.embodiedCO2_kg - expected) < 1e-10);
  }
});

// ---------------------------------------------------------------------------
// Fix 2: Unified verdict, retuned presets
// ---------------------------------------------------------------------------

test('REGRESSION: unifiedVerdict passes when all checks pass', () => {
  const v = unifiedVerdict({
    yieldSF: 2.0,
    bucklingStress: 100,
    appliedStress: 50,
    fractureSF: 3.0,
    deflection: 0.5,
    deflectionLimit: 1.0,
  });
  assert.ok(v.overallPass);
  assert.equal(v.failureModes.length, 0);
  assert.ok(v.yieldPass && v.bucklingPass && v.fracturePass && v.deflectionPass);
});

test('REGRESSION: unifiedVerdict fails on yield only', () => {
  const v = unifiedVerdict({
    yieldSF: 0.5,
    bucklingStress: 100,
    appliedStress: 50,
    fractureSF: 3.0,
    deflection: 0.5,
    deflectionLimit: 1.0,
  });
  assert.ok(!v.overallPass);
  assert.ok(v.failureModes.includes('yield'));
  assert.ok(!v.failureModes.includes('buckling'));
});

test('REGRESSION: unifiedVerdict fails on buckling only', () => {
  const v = unifiedVerdict({
    yieldSF: 2.0,
    bucklingStress: 30,
    appliedStress: 50,
    fractureSF: 3.0,
    deflection: 0.5,
    deflectionLimit: 1.0,
  });
  assert.ok(!v.overallPass);
  assert.ok(v.failureModes.includes('buckling'));
  assert.ok(!v.failureModes.includes('yield'));
});

test('REGRESSION: unifiedVerdict fails on fracture only', () => {
  const v = unifiedVerdict({
    yieldSF: 2.0,
    bucklingStress: 100,
    appliedStress: 50,
    fractureSF: 0.5,
    deflection: 0.5,
    deflectionLimit: 1.0,
  });
  assert.ok(!v.overallPass);
  assert.ok(v.failureModes.includes('fracture'));
});

test('REGRESSION: unifiedVerdict fails on deflection only', () => {
  const v = unifiedVerdict({
    yieldSF: 2.0,
    bucklingStress: 100,
    appliedStress: 50,
    fractureSF: 3.0,
    deflection: 5.0,
    deflectionLimit: 1.0,
  });
  assert.ok(!v.overallPass);
  assert.ok(v.failureModes.includes('deflection'));
  assert.ok(!v.failureModes.includes('yield'));
});

test('REGRESSION: unifiedVerdict reports multiple simultaneous failures', () => {
  const v = unifiedVerdict({
    yieldSF: 0.5,
    bucklingStress: 30,
    appliedStress: 50,
    fractureSF: 0.5,
    deflection: 5.0,
    deflectionLimit: 1.0,
  });
  assert.ok(!v.overallPass);
  assert.equal(v.failureModes.length, 4);
});

test('REGRESSION: analyzeCantilever returns unified verdict fields', () => {
  const r = analyzeCantilever({ L: 100, b: 20, h: 10, F: 100, E: 70, sigmaY: 250, rho: 2700 });
  assert.ok('overallPass' in r);
  assert.ok('failureModes' in r);
  assert.ok('yieldPass' in r);
  assert.ok('bucklingPass' in r);
  assert.ok('fracturePass' in r);
  assert.ok('deflectionPass' in r);
  assert.ok('deflectionLimit' in r);
  assert.equal(r.deflectionLimit, 1.0); // L/100 = 100/100
});

test('REGRESSION: analyzeCantilever deflection failure does not say PASS', () => {
  // Very flexible beam: low E, high L -> large deflection but low stress
  const r = analyzeCantilever({ L: 500, b: 10, h: 5, F: 10, E: 0.05, sigmaY: 1000, rho: 1000 });
  // Deflection will be huge, yield SF will be high
  assert.ok(r.safetyFactor > 1, 'Expected yield to pass');
  assert.ok(!r.deflectionPass, 'Expected deflection to fail');
  assert.ok(!r.overallPass, 'Overall must be FAIL when deflection fails');
  assert.ok(r.failureModes.includes('deflection'));
  assert.ok(!r.failureModes.includes('yield'));
});

test('REGRESSION: analyzeCantilever with buckling stress checks buckling', () => {
  const r = analyzeCantilever({
    L: 100, b: 20, h: 10, F: 100, E: 70, sigmaY: 250, rho: 2700,
    bucklingStress: 10, // Very low buckling stress
  });
  // sigmaVmMax = 30 MPa > 10 MPa buckling stress
  assert.ok(!r.bucklingPass);
  assert.ok(!r.overallPass);
  assert.ok(r.failureModes.includes('buckling'));
});

test('REGRESSION: analyzeCantilever with K_IC uses scaled toughness for fracture', () => {
  const r = analyzeCantilever({
    L: 100, b: 20, h: 10, F: 100, E: 70, sigmaY: 250, rho: 2700,
    K_IC: 5.0, crackLength: 1.0,
  });
  assert.ok(r.fractureSF != null);
  assert.ok(r.K_I != null);
  assert.ok('fracturePass' in r);
});

test('REGRESSION: passing presets have sensible deflections (under L/100)', () => {
  for (const p of PRESETS) {
    if (p.expectedVerdict !== 'pass') continue;
    const result = analyzePreset(p.id);
    const deflection = result.stress.loadCase === 'cantilever'
      ? result.stress.deltaTip
      : result.stress.deltaMid;
    const limit = result.stress.L / 100;
    assert.ok(
      deflection <= limit,
      `Preset ${p.id} deflection ${deflection.toFixed(2)}mm exceeds L/100=${limit.toFixed(2)}mm`
    );
  }
});

test('REGRESSION: passing presets have overallPass=true', () => {
  for (const p of PRESETS) {
    if (p.expectedVerdict !== 'pass') continue;
    const result = analyzePreset(p.id);
    assert.ok(
      result.stress.overallPass,
      `Preset ${p.id} expected to PASS but got failureModes: ${result.stress.failureModes.join(', ')}`
    );
  }
});

test('REGRESSION: crash-bumper preset intentionally fails', () => {
  const result = analyzePreset('crash-bumper');
  assert.ok(!result.stress.overallPass, 'Crash bumper should FAIL (intentionally overloaded)');
  assert.ok(result.stress.failureModes.length > 0);
});

test('REGRESSION: no preset has deflection > L (sanity check)', () => {
  for (const p of PRESETS) {
    const result = analyzePreset(p.id);
    const deflection = result.stress.loadCase === 'cantilever'
      ? result.stress.deltaTip
      : result.stress.deltaMid;
    assert.ok(
      deflection < result.stress.L,
      `Preset ${p.id} deflection ${deflection.toFixed(2)}mm exceeds beam length ${result.stress.L}mm (physically impossible)`
    );
  }
});

// ---------------------------------------------------------------------------
// Fix 3: Iso-line unit correctness
// ---------------------------------------------------------------------------

test('REGRESSION: isoLine with yUnitScale=1e9 returns GPa values for E indices', () => {
  const pla = getMaterial('pla');
  const idxVal = performanceIndex(pla, 'E/rho'); // Pa-based
  const pts = isoLine('E/rho', idxVal, 100, 10000, 20, 1e9);
  // At x = pla.rho, y should equal pla.E (in GPa)
  const pointAtPlaRho = pts.reduce((best, p) =>
    Math.abs(p.x - pla.rho) < Math.abs(best.x - pla.rho) ? p : best
  );
  assert.ok(
    Math.abs(pointAtPlaRho.y - pla.E) / pla.E < 0.05,
    `Expected y ~ ${pla.E} GPa at rho=${pla.rho}, got ${pointAtPlaRho.y}`
  );
});

test('REGRESSION: isoLine with yUnitScale=1e6 returns MPa values for sigma_y indices', () => {
  const pla = getMaterial('pla');
  const idxVal = performanceIndex(pla, 'sigma_y/rho'); // Pa-based
  const pts = isoLine('sigma_y/rho', idxVal, 100, 10000, 20, 1e6);
  const pointAtPlaRho = pts.reduce((best, p) =>
    Math.abs(p.x - pla.rho) < Math.abs(best.x - pla.rho) ? p : best
  );
  assert.ok(
    Math.abs(pointAtPlaRho.y - pla.sigma_y) / pla.sigma_y < 0.05,
    `Expected y ~ ${pla.sigma_y} MPa at rho=${pla.rho}, got ${pointAtPlaRho.y}`
  );
});

test('REGRESSION: isoLine default yUnitScale=1 returns Pa (backward compatible)', () => {
  const pts = isoLine('E/rho', 1e6, 100, 10000, 20);
  for (const p of pts) {
    const computed = p.y / p.x;
    assert.ok(Math.abs(computed - 1e6) / 1e6 < 0.01);
  }
});

test('REGRESSION: all 6 iso-lines produce visible points within chart bounds', () => {
  // Simulate chart bounds: rho from 100 to 10000, E from 0.01 to 1000 GPa
  const xMin = 100, xMax = 10000;
  const yMinGPa = 0.01, yMaxGPa = 1000;

  for (const def of PERFORMANCE_INDICES) {
    const yUnitScale = def.axis === 'E' ? 1e9 : 1e6;
    const yMin = def.axis === 'E' ? yMinGPa : 0.1; // MPa for sigma_y
    const yMax = def.axis === 'E' ? yMaxGPa : 10000;

    // Get a mid-range index value from real materials
    const vals = MATERIALS.map(m => performanceIndex(m, def.id)).filter(v => isFinite(v) && v > 0);
    const midVal = vals.sort((a, b) => a - b)[Math.floor(vals.length / 2)];

    const pts = isoLine(def.id, midVal, xMin, xMax, 50, yUnitScale);
    const visiblePts = pts.filter(p => p.y >= yMin && p.y <= yMax);
    assert.ok(
      visiblePts.length > 0,
      `Iso-line ${def.id} has no visible points in chart bounds [${yMin}, ${yMax}]`
    );
  }
});

// ---------------------------------------------------------------------------
// Fix 4a: Tsai-Pagano 3/8 E1 + 5/8 E2
// ---------------------------------------------------------------------------

test('REGRESSION: Tsai-Pagano uses 3/8*E1 + 5/8*E2 weighting', () => {
  const E1 = 100, E2 = 10;
  const val = tsaiPaganoQuasiIsotropic(E1, E2);
  const expected = (3 / 8) * E1 + (5 / 8) * E2;
  assert.ok(Math.abs(val - expected) < 1e-10, `Expected ${expected}, got ${val}`);
});

test('REGRESSION: Tsai-Pagano exact value for known inputs', () => {
  // E1=80, E2=8: (3/8)*80 + (5/8)*8 = 30 + 5 = 35
  const val = tsaiPaganoQuasiIsotropic(80, 8);
  assert.ok(Math.abs(val - 35) < 1e-10);
});

test('REGRESSION: Tsai-Pagano isotropic limit (E1=E2) returns E1', () => {
  const val = tsaiPaganoQuasiIsotropic(70, 70);
  assert.ok(Math.abs(val - 70) < 1e-10);
});

test('REGRESSION: Tsai-Pagano is between E2 and E1', () => {
  const val = tsaiPaganoQuasiIsotropic(200, 10);
  assert.ok(val >= 10 && val <= 200);
  // With 3/8+5/8 weighting, result should be closer to E2
  assert.ok(val < (200 + 10) / 2, 'Should be below midpoint due to 5/8 weight on E2');
});

test('REGRESSION: analyzeComposite EIso uses correct Tsai-Pagano', () => {
  const c = analyzeComposite(3.5, 230, 0.5, 50);
  const expected = (3 / 8) * c.E1 + (5 / 8) * c.E2;
  assert.ok(Math.abs(c.EIso - expected) < 1e-10);
});

// ---------------------------------------------------------------------------
// Fix 4b: Energy absorption density-dependent (Gibson-Ashby)
// ---------------------------------------------------------------------------

test('REGRESSION: energyAbsorptionPerMass with crush model is density-dependent', () => {
  const mat = getMaterial('pla');
  const e_low = analyzeLattice(mat, 0.10, 'bending', 'XY').energyAbsorption;
  const e_high = analyzeLattice(mat, 0.50, 'bending', 'XY').energyAbsorption;
  // Both should be positive and different (density-dependent)
  assert.ok(e_low > 0);
  assert.ok(e_high > 0);
  assert.notEqual(e_low, e_high);
});

test('REGRESSION: energyAbsorptionPerMass crush model is density-dependent (not flat)', () => {
  const mat = getMaterial('al6061');
  const values = [];
  for (let rd = 0.05; rd <= 0.80; rd += 0.05) {
    values.push(analyzeLattice(mat, rd, 'bending', 'XY').energyAbsorption);
  }
  // Values must vary with density (not constant)
  const unique = new Set(values.map(v => v.toFixed(6)));
  assert.ok(unique.size > 1, 'Energy absorption is constant across densities (not density-dependent)');
  // All values must be positive
  for (const v of values) {
    assert.ok(v > 0, 'Energy absorption must be positive');
  }
});

test('REGRESSION: energyAbsorptionPerMass crush model differs from legacy elastic model', () => {
  const mat = getMaterial('pla');
  const rd = 0.20;
  const result = analyzeLattice(mat, rd, 'bending', 'XY');
  // Legacy elastic: sigma^2/(2E) / rho
  const legacy = (result.sigmaStar * result.sigmaStar) / (2 * result.EStar * 1000) * 1e6 / result.rhoStar / 1000;
  // Crush model should give different (typically higher) values
  assert.notEqual(result.energyAbsorption.toFixed(6), legacy.toFixed(6));
});

test('REGRESSION: energyAbsorptionPerMass legacy mode still works (3 args)', () => {
  const val = energyAbsorptionPerMass(50, 3.5, 1240);
  assert.ok(val > 0);
});

test('REGRESSION: energyAbsorptionPerMass crush model exact calculation', () => {
  // sigmaStar=10 MPa, relDensity=0.2, rhoStar=248 kg/m^3
  // eps_d = 1 - 0.2 = 0.8
  // W_V = 10 * 0.8 = 8 MJ/m^3
  // W/m = 8e6 J/m^3 / 248 kg/m^3 = 32258 J/kg = 32.258 kJ/kg
  const val = energyAbsorptionPerMass(10, 3.5, 248, 0.2, 1240);
  const expected = (10 * 0.8 * 1e6) / 248 / 1000;
  assert.ok(Math.abs(val - expected) < 1e-6);
});

test('REGRESSION: scaledFractureToughness reduces K_IC with density', () => {
  const solidKIC = 75; // Ti-6Al-4V
  const k_low = scaledFractureToughness(solidKIC, 0.10, 'bending');
  const k_high = scaledFractureToughness(solidKIC, 0.50, 'bending');
  assert.ok(k_low < solidKIC);
  assert.ok(k_high < solidKIC);
  assert.ok(k_low < k_high);
});

test('REGRESSION: scaledFractureToughness bending scales as relDensity^1.5', () => {
  const solidKIC = 75;
  const rd1 = 0.20, rd2 = 0.40;
  const k1 = scaledFractureToughness(solidKIC, rd1, 'bending');
  const k2 = scaledFractureToughness(solidKIC, rd2, 'bending');
  const ratio = k2 / k1;
  const expected = Math.pow(rd2 / rd1, ARCHITECTURES.bending.m);
  assert.ok(Math.abs(ratio - expected) < 1e-10);
});

test('REGRESSION: analyzeLattice includes KICStar', () => {
  const mat = getMaterial('ti64');
  const result = analyzeLattice(mat, 0.25, 'gyroid', 'XY');
  assert.ok('KICStar' in result);
  assert.ok(result.KICStar > 0);
  assert.ok(result.KICStar < mat.K_IC);
});

// ---------------------------------------------------------------------------
// Fix 4d: No duplicate materials
// ---------------------------------------------------------------------------

test('REGRESSION: no duplicate material properties (all unique)', () => {
  const seen = new Set();
  for (const m of MATERIALS) {
    const key = `${m.rho},${m.E},${m.sigma_y},${m.K_IC}`;
    assert.ok(!seen.has(key), `Duplicate material properties: ${m.id} duplicates another material`);
    seen.add(key);
  }
});

test('REGRESSION: nitinol and si3n4 replace former duplicates', () => {
  assert.ok(getMaterial('nitinol'), 'nitinol should exist');
  assert.ok(getMaterial('si3n4'), 'si3n4 should exist');
  assert.ok(!getMaterial('ti_lattice'), 'ti_lattice should be removed');
  assert.ok(!getMaterial('gyroid_pla'), 'gyroid_pla should be removed');
});

test('REGRESSION: material count is 25', () => {
  assert.equal(MATERIALS.length, 25);
});

// ---------------------------------------------------------------------------
// Tough Judge Audit Fixes (P0 + P1)
// ---------------------------------------------------------------------------

test('REGRESSION: Nitinol is classified as metal and Silicon Nitride as ceramic', () => {
  assert.equal(getMaterial('nitinol').family, 'metal');
  assert.equal(getMaterial('si3n4').family, 'ceramic');
  const metas = byFamily('metamaterial').map(m => m.id).sort();
  assert.deepEqual(metas, ['carbon_aero', 'graphene']);
});

test('REGRESSION: octet-truss buckling exponent is 2 and Z-orientation applies modulus knockdown', () => {
  assert.equal(ARCHITECTURES.stretching.bucklingExp, 2);
  const ti = getMaterial('ti64');
  const xy = analyzeLattice(ti, 0.25, 'stretching', 'XY');
  const z = analyzeLattice(ti, 0.25, 'stretching', 'Z');
  assert.ok(Math.abs(z.sigmaElStar / xy.sigmaElStar - ANISOTROPY.Z.modulus) < 1e-10);
  const direct = elasticBucklingStress(ti.E, 0.25, 'stretching', 'Z');
  assert.ok(Math.abs(z.sigmaElStar - direct) < 1e-10);
});

test('REGRESSION: paretoFrontier and rankByIndex support pre-filtered material subsets', () => {
  const metalsOnly = byFamily('metal');
  const front = paretoFrontier('rho', 'E', true, false, metalsOnly);
  assert.ok(front.length > 0);
  for (const p of front) {
    assert.equal(p.material.family, 'metal');
  }
  // Without metamaterials/composites, Al 6061 or Mg AZ31 / Inconel / 316L appear on metal frontier
  const ids = front.map(p => p.material.id);
  assert.ok(ids.includes('mgaz31') || ids.includes('al6061'));

  const ranked = rankByIndex('E^0.5/rho', metalsOnly);
  assert.equal(ranked.length, metalsOnly.length);
  for (const r of ranked) {
    assert.equal(r.material.family, 'metal');
  }

  const eco = ecoRank(metalsOnly);
  assert.equal(eco.length, metalsOnly.length);
  for (const r of eco) {
    assert.equal(r.material.family, 'metal');
  }
});

test('REGRESSION: index.html has no subtitle tagline and defaults Ashby to Stiff Beam + Pareto', async () => {
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf-8');
  assert.ok(!html.includes('app-subtitle'), 'Subtitle span should be removed from index.html');
  assert.ok(html.includes('value="E^0.5/rho" selected'), 'Default Ashby index should be E^0.5/rho');
  assert.ok(html.includes('id="ashby-pareto-toggle" checked'), 'Pareto frontier toggle should be checked by default');
  assert.ok(html.includes('id="demo-toast"'), 'Guided Demo toast element should exist');
});

test('REGRESSION: styles.css removes .app-subtitle and includes mobile 640px responsive rules', async () => {
  const fs = await import('node:fs');
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf-8');
  assert.ok(!css.includes('.app-subtitle'), 'Unused .app-subtitle rule should be removed');
  assert.ok(css.includes('@media (max-width: 640px)'), 'Mobile responsive media query missing');
  assert.ok(css.includes('.button-row'), 'Button row flex/gap class missing');
});

test('REGRESSION: app.js registers ./sw.js, tracks co2PerKg explicitly, resets bucklingStress, and clamps composite inputs', async () => {
  const fs = await import('node:fs');
  const appSrc = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf-8');
  assert.ok(appSrc.includes("navigator.serviceWorker.register('./sw.js')"), 'Service worker registration missing');
  assert.ok(appSrc.includes('stressState.co2PerKg = mat.co2'), 'Explicit co2PerKg tracking missing');
  assert.ok(appSrc.includes('stressState.bucklingStress = null'), 'bucklingStress reset missing');
  assert.ok(appSrc.includes('clampPositive'), 'Positive input clamping for composite inputs missing');
  assert.ok(appSrc.includes('Solid: E* (GPa)') && appSrc.includes('Dashed: sigma* (MPa)'), 'Lattice line style legend missing');
  assert.ok(appSrc.includes('GPa/(kg/m^3)') && appSrc.includes('MPa/(kg/m^3)'), 'Lattice specific property units missing');
});

test('REGRESSION: DEVPOST_SUBMISSION_PACK.md uses real GitHub repo URL, not placeholder', async () => {
  const fs = await import('node:fs');
  const pack = fs.readFileSync(new URL('../DEVPOST_SUBMISSION_PACK.md', import.meta.url), 'utf-8');
  assert.ok(!pack.includes('Local git repository on'), 'Placeholder repo link still present');
  assert.ok(pack.includes('https://github.com/draarivpatel-ui/latticelab'), 'GitHub repository URL missing');
  assert.ok(pack.includes('https://aariv.xyz/latticelab/'), 'Live demo URL missing');
});
