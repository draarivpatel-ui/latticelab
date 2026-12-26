import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MATERIALS, PERFORMANCE_INDICES, rankByIndex, paretoFrontier, ecoRank, getMaterial,
} from '../src/engine/ashby.js';
import { analyzeLattice, ARCHITECTURES } from '../src/engine/lattice.js';
import { analyzeComposite } from '../src/engine/composite.js';
import { analyzeCantilever, analyzeThreePointBend } from '../src/engine/stress.js';
import {
  formatScore, ashbyTakeaway, latticeTakeaway, compositeTakeaway, stressTakeaway,
} from '../src/engine/takeaway.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

const ALL_FAMILIES = ['polymer', 'metal', 'composite', 'ceramic', 'metamaterial'];
const EM_DASH = String.fromCharCode(0x2014);
const EN_DASH = String.fromCharCode(0x2013);

function assertNoDashes(text, label) {
  assert.ok(!text.includes(EM_DASH), `${label} contains an em dash`);
  assert.ok(!text.includes(EN_DASH), `${label} contains an en dash`);
}

// ---------------------------------------------------------------------------
// formatScore
// ---------------------------------------------------------------------------

test('formatScore handles zero, small, large, and non-finite values', () => {
  assert.equal(formatScore(0), '0');
  assert.equal(formatScore(454.545), '454.5');
  assert.equal(formatScore(25.678), '25.68');
  assert.equal(formatScore(0.5), '0.500');
  assert.equal(formatScore(25600000), '2.56e+7');
  assert.equal(formatScore(0.0001), '1.00e-4');
  assert.equal(formatScore(NaN), 'n/a');
  assert.equal(formatScore(Infinity), 'n/a');
  assert.equal(formatScore('x'), 'n/a');
});

// ---------------------------------------------------------------------------
// Ashby tab verdict
// ---------------------------------------------------------------------------

test('ashbyTakeaway default state ranks top material with index score and units', () => {
  const r = ashbyTakeaway({
    index: 'E^0.5/rho',
    families: ALL_FAMILIES,
    ecoMode: false,
    xAxis: 'rho',
    yAxis: 'E',
  });
  assert.equal(r.ok, true);
  assert.equal(r.status, 'info');
  const expectedTop = rankByIndex('E^0.5/rho', MATERIALS)[0];
  assert.equal(r.topName, expectedTop.material.name);
  assert.equal(r.topValue, expectedTop.value);
  const def = PERFORMANCE_INDICES.find(d => d.id === 'E^0.5/rho');
  assert.equal(r.topUnit, def.unit);
  assert.equal(r.materialCount, MATERIALS.length);
  assert.ok(r.paretoCount > 0);
  assert.ok(r.text.includes(r.topName));
  assert.ok(r.text.includes('Pareto-optimal'));
  assert.ok(r.text.includes(def.unit));
  assertNoDashes(r.text, 'ashby default text');
});

test('ashbyTakeaway pareto count matches engine paretoFrontier under current filters', () => {
  const families = ['metal', 'ceramic'];
  const filtered = MATERIALS.filter(m => families.includes(m.family));
  const expected = paretoFrontier('rho', 'E', true, false, filtered).length;
  const r = ashbyTakeaway({
    index: 'E/rho', families, ecoMode: false, xAxis: 'rho', yAxis: 'E',
  });
  assert.equal(r.paretoCount, expected);
  assert.equal(r.materialCount, filtered.length);
  const topExpected = rankByIndex('E/rho', filtered)[0];
  assert.equal(r.topName, topExpected.material.name);
});

test('ashbyTakeaway respects co2 and cost axes as minimize objectives', () => {
  const r = ashbyTakeaway({
    index: '', families: ALL_FAMILIES, ecoMode: false, xAxis: 'co2', yAxis: 'cost',
  });
  const expected = paretoFrontier('co2', 'cost', true, true, MATERIALS).length;
  assert.equal(r.paretoCount, expected);
});

test('ashbyTakeaway eco mode picks lowest embodied carbon material', () => {
  const r = ashbyTakeaway({
    index: 'E^0.5/rho', families: ALL_FAMILIES, ecoMode: true, xAxis: 'rho', yAxis: 'E',
  });
  assert.equal(r.ok, true);
  const expectedTop = ecoRank(MATERIALS)[0];
  assert.equal(r.topName, expectedTop.material.name);
  assert.equal(r.topValue, expectedTop.co2);
  assert.equal(r.topUnit, 'kg CO2/kg');
  assert.ok(r.text.includes('Eco pick'));
  assert.ok(r.text.includes('kg CO2/kg'));
  assertNoDashes(r.text, 'ashby eco text');
});

test('ashbyTakeaway eco mode respects family filters', () => {
  const metals = MATERIALS.filter(m => m.family === 'metal');
  const r = ashbyTakeaway({
    index: '', families: ['metal'], ecoMode: true, xAxis: 'rho', yAxis: 'E',
  });
  const expectedTop = ecoRank(metals)[0];
  assert.equal(r.topName, expectedTop.material.name);
  assert.equal(r.materialCount, metals.length);
});

test('ashbyTakeaway empty family filter returns warning verdict', () => {
  const r = ashbyTakeaway({
    index: 'E/rho', families: [], ecoMode: false, xAxis: 'rho', yAxis: 'E',
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'warn');
  assert.equal(r.topName, null);
  assert.equal(r.paretoCount, 0);
  assert.equal(r.materialCount, 0);
  assert.ok(r.text.includes('family filter'));
  assertNoDashes(r.text, 'ashby empty filter text');
});

test('ashbyTakeaway with no index and no eco mode reports pareto count only', () => {
  const r = ashbyTakeaway({
    index: '', families: ALL_FAMILIES, ecoMode: false, xAxis: 'rho', yAxis: 'E',
  });
  assert.equal(r.ok, true);
  assert.equal(r.topName, null);
  assert.ok(r.paretoCount > 0);
  assert.ok(r.text.includes('Pareto-optimal'));
  assert.ok(r.text.includes('performance index'));
});

test('ashbyTakeaway unknown index returns warning verdict', () => {
  const r = ashbyTakeaway({
    index: 'E^9/rho', families: ALL_FAMILIES, ecoMode: false, xAxis: 'rho', yAxis: 'E',
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'warn');
  assert.ok(r.text.includes('Unknown performance index'));
});

test('ashbyTakeaway accepts a Set of families like the app state uses', () => {
  const r = ashbyTakeaway({
    index: 'sigma_y/rho',
    families: new Set(['polymer']),
    ecoMode: false,
    xAxis: 'rho',
    yAxis: 'sigma_y',
  });
  assert.equal(r.ok, true);
  const polymers = MATERIALS.filter(m => m.family === 'polymer');
  assert.equal(r.materialCount, polymers.length);
  assert.equal(r.topName, rankByIndex('sigma_y/rho', polymers)[0].material.name);
});

test('ashbyTakeaway is deterministic across repeated calls', () => {
  const args = { index: 'E^0.5/rho', families: ALL_FAMILIES, ecoMode: false, xAxis: 'rho', yAxis: 'E' };
  assert.equal(ashbyTakeaway(args).text, ashbyTakeaway(args).text);
});

// ---------------------------------------------------------------------------
// Lattice tab verdict
// ---------------------------------------------------------------------------

test('latticeTakeaway default PLA bending at 0.20 reports relative properties and mass savings', () => {
  const pla = getMaterial('pla');
  const r = latticeTakeaway({ material: pla, relDensity: 0.20, archId: 'bending', orientation: 'XY' });
  assert.equal(r.ok, true);
  const a = analyzeLattice(pla, 0.20, 'bending', 'XY');
  assert.equal(r.effectiveModulus, a.EStar);
  assert.equal(r.effectiveStrength, a.sigmaStar);
  assert.ok(Math.abs(r.relativeModulus - a.EStar / pla.E) < 1e-12);
  assert.ok(Math.abs(r.relativeStrength - a.sigmaStar / pla.sigma_y) < 1e-12);
  assert.ok(Math.abs(r.massSavingsPct - 80) < 1e-9);
  assert.ok(r.text.includes('PLA'));
  assert.ok(r.text.includes('80% mass'));
  assert.ok(r.text.includes('GPa'));
  assert.ok(r.text.includes('MPa'));
  assertNoDashes(r.text, 'lattice default text');
});

test('latticeTakeaway stretching architecture beats bending at same density', () => {
  const pla = getMaterial('pla');
  const bend = latticeTakeaway({ material: pla, relDensity: 0.20, archId: 'bending', orientation: 'XY' });
  const stretch = latticeTakeaway({ material: pla, relDensity: 0.20, archId: 'stretching', orientation: 'XY' });
  assert.ok(stretch.relativeModulus > bend.relativeModulus);
  assert.ok(stretch.relativeStrength > bend.relativeStrength);
  assert.ok(stretch.text.includes('Stretching-Dominated'));
});

test('latticeTakeaway extreme low density 0.05 edge case', () => {
  const pla = getMaterial('pla');
  const r = latticeTakeaway({ material: pla, relDensity: 0.05, archId: 'gyroid', orientation: 'XY' });
  assert.equal(r.ok, true);
  assert.ok(Math.abs(r.massSavingsPct - 95) < 1e-9);
  assert.ok(r.text.includes('95% mass'));
  assert.ok(r.text.includes('5% relative density'));
});

test('latticeTakeaway extreme high density 0.80 edge case', () => {
  const pla = getMaterial('pla');
  const r = latticeTakeaway({ material: pla, relDensity: 0.80, archId: 'bending', orientation: 'XY' });
  assert.equal(r.ok, true);
  assert.ok(Math.abs(r.massSavingsPct - 20) < 1e-9);
  assert.ok(r.text.includes('20% mass'));
});

test('latticeTakeaway out of range density returns warning verdict', () => {
  const pla = getMaterial('pla');
  const r = latticeTakeaway({ material: pla, relDensity: 0.95, archId: 'bending', orientation: 'XY' });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'warn');
  assert.equal(r.relativeModulus, null);
  assert.ok(r.text.includes('out of range'));
  assertNoDashes(r.text, 'lattice out of range text');
});

test('latticeTakeaway missing material returns warning verdict', () => {
  const r = latticeTakeaway({ material: null, relDensity: 0.20, archId: 'bending', orientation: 'XY' });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'warn');
  assert.ok(r.text.includes('base material'));
});

test('latticeTakeaway Z orientation knocks down relative modulus vs XY', () => {
  const ti = getMaterial('ti64');
  const xy = latticeTakeaway({ material: ti, relDensity: 0.30, archId: 'stretching', orientation: 'XY' });
  const z = latticeTakeaway({ material: ti, relDensity: 0.30, archId: 'stretching', orientation: 'Z' });
  assert.ok(z.relativeModulus < xy.relativeModulus);
  assert.ok(z.relativeStrength < xy.relativeStrength);
});

test('latticeTakeaway relative modulus matches architecture scaling exponent', () => {
  const al = getMaterial('al6061');
  for (const archId of Object.keys(ARCHITECTURES)) {
    const arch = ARCHITECTURES[archId];
    const r = latticeTakeaway({ material: al, relDensity: 0.25, archId, orientation: 'XY' });
    const expected = arch.C1 * Math.pow(0.25, arch.n);
    assert.ok(Math.abs(r.relativeModulus - expected) < 1e-12, `arch ${archId} modulus mismatch`);
  }
});

// ---------------------------------------------------------------------------
// Composite tab verdict
// ---------------------------------------------------------------------------

test('compositeTakeaway default state reports longitudinal vs transverse reinforcement factors', () => {
  const r = compositeTakeaway({ Em: 3.5, Ef: 230, Vf: 0.50, aspectRatio: 50 });
  assert.equal(r.ok, true);
  const c = analyzeComposite(3.5, 230, 0.50, 50);
  assert.equal(r.E1, c.E1);
  assert.equal(r.E2, c.E2);
  assert.ok(Math.abs(r.longitudinalFactor - c.E1 / 3.5) < 1e-12);
  assert.ok(Math.abs(r.transverseFactor - c.E2 / 3.5) < 1e-12);
  assert.ok(r.longitudinalFactor > r.transverseFactor);
  assert.ok(r.longitudinalFactor > 1);
  assert.ok(r.text.includes('anisotropy ratio'));
  assert.ok(r.text.includes('0.50'));
  assertNoDashes(r.text, 'composite default text');
});

test('compositeTakeaway Vf=0 edge case returns matrix properties with factor 1', () => {
  const r = compositeTakeaway({ Em: 3.5, Ef: 230, Vf: 0, aspectRatio: 50 });
  assert.equal(r.ok, true);
  assert.equal(r.E1, 3.5);
  assert.equal(r.E2, 3.5);
  assert.equal(r.longitudinalFactor, 1);
  assert.equal(r.transverseFactor, 1);
  assert.equal(r.anisotropy, 1);
});

test('compositeTakeaway Vf=1 edge case returns fiber properties', () => {
  const r = compositeTakeaway({ Em: 3.5, Ef: 230, Vf: 1, aspectRatio: 50 });
  assert.equal(r.ok, true);
  assert.equal(r.E1, 230);
  assert.equal(r.E2, 230);
  assert.ok(Math.abs(r.longitudinalFactor - 230 / 3.5) < 1e-12);
});

test('compositeTakeaway invalid inputs return warning verdict', () => {
  const r = compositeTakeaway({ Em: 0, Ef: 230, Vf: 0.5, aspectRatio: 50 });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'warn');
  assert.equal(r.longitudinalFactor, null);
  assert.ok(r.text.includes('out of range'));
  const r2 = compositeTakeaway({ Em: 3.5, Ef: 230, Vf: 1.5, aspectRatio: 50 });
  assert.equal(r2.ok, false);
  assertNoDashes(r.text, 'composite invalid text');
});

test('compositeTakeaway reinforcement factor grows with fiber volume fraction', () => {
  const low = compositeTakeaway({ Em: 3.5, Ef: 230, Vf: 0.1, aspectRatio: 50 });
  const high = compositeTakeaway({ Em: 3.5, Ef: 230, Vf: 0.7, aspectRatio: 50 });
  assert.ok(high.longitudinalFactor > low.longitudinalFactor);
  assert.ok(high.transverseFactor > low.transverseFactor);
});

// ---------------------------------------------------------------------------
// Stress & Fracture tab verdict
// ---------------------------------------------------------------------------

const PASSING_BEAM = { L: 100, b: 20, h: 10, F: 10, E: 3.5, sigmaY: 50, rho: 1240, K_IC: 1.0, crackLength: 1.0 };
const FAILING_BEAM = { L: 100, b: 20, h: 10, F: 1000, E: 3.5, sigmaY: 50, rho: 1240, K_IC: 1.0, crackLength: 1.0 };

test('stressTakeaway passing beam reports PASS with governing safety factor and margins', () => {
  const analysis = analyzeCantilever(PASSING_BEAM);
  assert.equal(analysis.overallPass, true);
  const r = stressTakeaway(analysis);
  assert.equal(r.ok, true);
  assert.equal(r.status, 'PASS');
  assert.equal(r.overallPass, true);
  const expectedGoverning = Math.min(analysis.safetyFactor, analysis.fractureSF);
  assert.ok(Math.abs(r.governingSF - expectedGoverning) < 1e-12);
  assert.ok(Math.abs(r.fractureMargin - (analysis.fractureSF - 1)) < 1e-12);
  assert.equal(r.bucklingMargin, null);
  assert.ok(r.text.includes('PASS'));
  assert.ok(r.text.includes('Governing safety factor'));
  assert.ok(r.text.includes('fracture margin'));
  assert.ok(!r.text.includes('buckling margin'));
  assertNoDashes(r.text, 'stress passing text');
});

test('stressTakeaway failing safety factor reports FAIL with failing modes', () => {
  const analysis = analyzeCantilever(FAILING_BEAM);
  assert.equal(analysis.overallPass, false);
  assert.ok(analysis.safetyFactor < 1);
  const r = stressTakeaway(analysis);
  assert.equal(r.ok, true);
  assert.equal(r.status, 'FAIL');
  assert.equal(r.overallPass, false);
  assert.ok(r.governingSF < 1);
  assert.ok(r.failureModes.includes('yield'));
  assert.ok(r.text.includes('FAIL'));
  assert.ok(r.text.includes('failing modes'));
  assert.ok(r.text.includes('yield'));
  assertNoDashes(r.text, 'stress failing text');
});

test('stressTakeaway buckling margin positive and negative cases', () => {
  const safe = analyzeCantilever({ ...PASSING_BEAM, bucklingStress: 100 });
  const rSafe = stressTakeaway(safe);
  assert.equal(rSafe.status, 'PASS');
  assert.ok(rSafe.bucklingMargin > 0);
  assert.ok(rSafe.text.includes('buckling margin +'));

  const unsafe = analyzeCantilever({ ...PASSING_BEAM, bucklingStress: 0.001 });
  const rUnsafe = stressTakeaway(unsafe);
  assert.equal(rUnsafe.status, 'FAIL');
  assert.ok(rUnsafe.bucklingMargin < 0);
  assert.ok(rUnsafe.failureModes.includes('buckling'));
  assert.ok(rUnsafe.text.includes('buckling margin -'));
  assert.ok(rUnsafe.text.includes('buckling'));
});

test('stressTakeaway without fracture data uses yield safety factor as governing', () => {
  const analysis = analyzeCantilever({ ...PASSING_BEAM, K_IC: null });
  assert.equal(analysis.fractureSF, null);
  const r = stressTakeaway(analysis);
  assert.equal(r.fractureSF, null);
  assert.equal(r.fractureMargin, null);
  assert.equal(r.governingSF, analysis.safetyFactor);
  assert.ok(!r.text.includes('fracture margin'));
});

test('stressTakeaway works for three-point bend load case', () => {
  const analysis = analyzeThreePointBend(PASSING_BEAM);
  const r = stressTakeaway(analysis);
  assert.equal(r.ok, true);
  assert.equal(r.status, analysis.overallPass ? 'PASS' : 'FAIL');
  assert.ok(r.governingSF > 0);
});

test('stressTakeaway null or malformed analysis returns warning verdict', () => {
  for (const bad of [null, undefined, {}, { safetyFactor: 'x' }, { safetyFactor: NaN }]) {
    const r = stressTakeaway(bad);
    assert.equal(r.ok, false);
    assert.equal(r.status, 'warn');
    assert.equal(r.governingSF, null);
    assert.ok(r.text.includes('valid inputs'));
  }
});

test('stressTakeaway governing SF is the minimum of yield and fracture SF', () => {
  const analysis = analyzeCantilever(PASSING_BEAM);
  const r = stressTakeaway(analysis);
  assert.equal(r.governingSF, Math.min(r.yieldSF, r.fractureSF));
});

// ---------------------------------------------------------------------------
// Hygiene: no em/en dashes, determinism, UI wiring
// ---------------------------------------------------------------------------

test('takeaway module source contains no em or en dashes', () => {
  const src = readFileSync(join(rootDir, 'src', 'engine', 'takeaway.js'), 'utf-8');
  assertNoDashes(src, 'takeaway.js source');
});

test('all takeaway verdict texts across tabs contain no em or en dashes', () => {
  const texts = [
    ashbyTakeaway({ index: 'E/rho', families: ALL_FAMILIES, ecoMode: false, xAxis: 'rho', yAxis: 'E' }).text,
    ashbyTakeaway({ index: '', families: [], ecoMode: false, xAxis: 'rho', yAxis: 'E' }).text,
    ashbyTakeaway({ index: '', families: ALL_FAMILIES, ecoMode: true, xAxis: 'rho', yAxis: 'E' }).text,
    latticeTakeaway({ material: getMaterial('pla'), relDensity: 0.2, archId: 'bending', orientation: 'XY' }).text,
    latticeTakeaway({ material: getMaterial('pla'), relDensity: 0.9, archId: 'bending', orientation: 'XY' }).text,
    compositeTakeaway({ Em: 3.5, Ef: 230, Vf: 0.5, aspectRatio: 50 }).text,
    compositeTakeaway({ Em: -1, Ef: 230, Vf: 0.5, aspectRatio: 50 }).text,
    stressTakeaway(analyzeCantilever(PASSING_BEAM)).text,
    stressTakeaway(analyzeCantilever(FAILING_BEAM)).text,
    stressTakeaway(null).text,
  ];
  for (const t of texts) assertNoDashes(t, 'verdict text');
});

test('index.html renders the live verdict banner above the tab panels', () => {
  const html = readFileSync(join(rootDir, 'index.html'), 'utf-8');
  assert.ok(html.includes('id="verdict-banner"'), 'verdict banner missing');
  assert.ok(html.includes('id="verdict-text"'), 'verdict text element missing');
  assert.ok(html.includes('aria-live="polite"'), 'banner should be an aria-live region');
  const bannerIdx = html.indexOf('id="verdict-banner"');
  const firstPanelIdx = html.indexOf('id="tab-ashby"');
  assert.ok(bannerIdx > -1 && firstPanelIdx > -1 && bannerIdx < firstPanelIdx,
    'verdict banner must appear before the tab panels');
});

test('index.html demo button reads Show me and keeps the demo-btn id', () => {
  const html = readFileSync(join(rootDir, 'index.html'), 'utf-8');
  assert.ok(html.includes('id="demo-btn"'), 'demo-btn id must be preserved');
  assert.ok(/id="demo-btn"[^>]*>Show me</.test(html), 'demo button label should be Show me');
  assert.ok(!html.includes('>Guided Demo<'), 'old Guided Demo label should be gone');
});

test('app.js wires the verdict banner into every render path and the demo restart', () => {
  const src = readFileSync(join(rootDir, 'js', 'app.js'), 'utf-8');
  assert.ok(src.includes("from '../src/engine/takeaway.js'"), 'takeaway import missing');
  assert.ok(src.includes('function renderVerdictBanner()'), 'renderVerdictBanner missing');
  for (const fn of ['renderAshbyChart', 'renderAshbyRanking', 'renderLattice', 'renderComposite', 'renderStress']) {
    const fnIdx = src.indexOf(`function ${fn}(`);
    assert.ok(fnIdx > -1, `${fn} missing`);
    const body = src.slice(fnIdx, fnIdx + 120);
    assert.ok(body.includes('renderVerdictBanner();'), `${fn} does not update the verdict banner`);
  }
  assert.ok(src.includes('clearDemoTimers();'), 'demo restart must clear stale timers');
  assert.ok(src.includes('runDemoStep(0);'), 'demo restart must replay from step 1');
});

test('no eyebrow kicker or tagline markup around headings in UI files', () => {
  const files = ['index.html', 'styles.css', 'js/app.js'];
  const banned = ['kick' + 'er', 'eyeb' + 'row', 'tag' + 'line', 'sub' + 'title'];
  for (const f of files) {
    const content = readFileSync(join(rootDir, f), 'utf-8').toLowerCase();
    for (const word of banned) {
      assert.ok(!content.includes(word), `${f} contains banned heading decoration: ${word}`);
    }
  }
});
