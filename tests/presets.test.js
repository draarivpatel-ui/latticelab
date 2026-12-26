import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS, getPreset, analyzePreset,
  exportMaterialsCSV, exportMaterialsJSON, exportRankingCSV,
  exportLatticeCSV, exportCompositeCSV, generateSpecSheet, exportPresetJSON,
} from '../src/engine/presets.js';
import { getMaterial, MATERIALS } from '../src/engine/ashby.js';

// ---------------------------------------------------------------------------
// Preset Tests
// ---------------------------------------------------------------------------

test('there are exactly 4 presets', () => {
  assert.equal(PRESETS.length, 4);
});

test('preset ids are unique', () => {
  const ids = PRESETS.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('each preset has required fields', () => {
  for (const p of PRESETS) {
    assert.ok(p.id);
    assert.ok(p.name);
    assert.ok(p.description);
    assert.ok(p.material);
    assert.ok(p.architecture);
    assert.ok(typeof p.relDensity === 'number');
    assert.ok(p.orientation);
    assert.ok(p.loadCase);
    assert.ok(p.geometry);
  }
});

test('preset drone-arm exists', () => {
  const p = getPreset('drone-arm');
  assert.ok(p);
  assert.equal(p.name, 'Drone Carbon-Lattice Arm');
});

test('preset peek-bracket exists', () => {
  const p = getPreset('peek-bracket');
  assert.ok(p);
  assert.equal(p.name, '3D-Printed PEEK Medical Bracket');
});

test('preset aerospace-gyroid exists', () => {
  const p = getPreset('aerospace-gyroid');
  assert.ok(p);
  assert.equal(p.name, 'Lightweight Aerospace Gyroid Core');
});

test('preset crash-bumper exists', () => {
  const p = getPreset('crash-bumper');
  assert.ok(p);
  assert.equal(p.name, 'Crash-Absorbing Cellular Bumper (Overloaded)');
});

test('getPreset returns undefined for unknown id', () => {
  assert.equal(getPreset('nonexistent'), undefined);
});

test('all preset materials exist in database', () => {
  for (const p of PRESETS) {
    const mat = getMaterial(p.material);
    assert.ok(mat, `Preset ${p.id} references unknown material ${p.material}`);
  }
});

test('all preset relative densities are in valid range', () => {
  for (const p of PRESETS) {
    assert.ok(p.relDensity >= 0.05 && p.relDensity <= 0.80, `Preset ${p.id} relDensity ${p.relDensity} out of range`);
  }
});

// ---------------------------------------------------------------------------
// Analyze Preset Tests
// ---------------------------------------------------------------------------

test('analyzePreset returns complete result for drone-arm', () => {
  const result = analyzePreset('drone-arm');
  assert.ok(result.preset);
  assert.ok(result.material);
  assert.ok(result.lattice);
  assert.ok(result.stress);
});

test('analyzePreset returns complete result for all presets', () => {
  for (const p of PRESETS) {
    const result = analyzePreset(p.id);
    assert.ok(result.preset, `Preset ${p.id} missing preset`);
    assert.ok(result.material, `Preset ${p.id} missing material`);
    assert.ok(result.lattice, `Preset ${p.id} missing lattice`);
    assert.ok(result.stress, `Preset ${p.id} missing stress`);
  }
});

test('analyzePreset throws for unknown preset', () => {
  assert.throws(() => analyzePreset('nonexistent'), /Unknown preset/);
});

test('analyzePreset lattice uses correct material', () => {
  const result = analyzePreset('drone-arm');
  assert.equal(result.lattice.solidMaterial, 'cfrp');
});

test('analyzePreset stress uses lattice effective properties', () => {
  const result = analyzePreset('drone-arm');
  assert.ok(Math.abs(result.stress.sigmaY - result.lattice.sigmaStar) < 1e-10);
});

// ---------------------------------------------------------------------------
// Export CSV Tests
// ---------------------------------------------------------------------------

test('exportMaterialsCSV returns valid CSV with header', () => {
  const csv = exportMaterialsCSV();
  const lines = csv.split('\n');
  assert.ok(lines.length > 1);
  assert.ok(lines[0].includes('id'));
  assert.ok(lines[0].includes('name'));
  assert.ok(lines[0].includes('rho_kg_m3'));
});

test('exportMaterialsCSV has one row per material', () => {
  const csv = exportMaterialsCSV();
  const lines = csv.split('\n');
  assert.equal(lines.length, MATERIALS.length + 1); // +1 for header
});

test('exportMaterialsJSON returns valid JSON', () => {
  const json = exportMaterialsJSON();
  const parsed = JSON.parse(json);
  assert.equal(parsed.length, MATERIALS.length);
});

test('exportMaterialsJSON round-trips correctly', () => {
  const json = exportMaterialsJSON();
  const parsed = JSON.parse(json);
  assert.deepEqual(parsed, MATERIALS);
});

test('exportRankingCSV returns valid CSV', () => {
  const csv = exportRankingCSV('E/rho');
  const lines = csv.split('\n');
  assert.ok(lines.length > 1);
  assert.ok(lines[0].includes('rank'));
  assert.ok(lines[0].includes('material'));
});

test('exportRankingCSV has one row per material', () => {
  const csv = exportRankingCSV('E/rho');
  const lines = csv.split('\n');
  assert.equal(lines.length, MATERIALS.length + 1);
});

test('exportLatticeCSV returns valid CSV with header', () => {
  const mat = getMaterial('pla');
  const csv = exportLatticeCSV(mat, 'bending', 'XY', 10);
  const lines = csv.split('\n');
  assert.ok(lines.length > 1);
  assert.ok(lines[0].includes('rel_density'));
  assert.ok(lines[0].includes('E_star_GPa'));
});

test('exportLatticeCSV has correct number of rows', () => {
  const mat = getMaterial('pla');
  const csv = exportLatticeCSV(mat, 'bending', 'XY', 10);
  const lines = csv.split('\n');
  assert.equal(lines.length, 12); // header + 11 data rows (0 to 10 inclusive)
});

test('exportCompositeCSV returns valid CSV with header', () => {
  const csv = exportCompositeCSV(3.5, 230, 50, 10);
  const lines = csv.split('\n');
  assert.ok(lines.length > 1);
  assert.ok(lines[0].includes('V_f'));
  assert.ok(lines[0].includes('E1_GPa'));
});

test('exportCompositeCSV has correct number of rows', () => {
  const csv = exportCompositeCSV(3.5, 230, 50, 10);
  const lines = csv.split('\n');
  assert.equal(lines.length, 12); // header + 11 data rows
});

// ---------------------------------------------------------------------------
// Spec Sheet Tests
// ---------------------------------------------------------------------------

test('generateSpecSheet returns valid HTML', () => {
  const html = generateSpecSheet('pla');
  assert.ok(html.includes('<!DOCTYPE html>'));
  assert.ok(html.includes('</html>'));
});

test('generateSpecSheet contains material name', () => {
  const html = generateSpecSheet('pla');
  assert.ok(html.includes('PLA'));
});

test('generateSpecSheet contains material properties', () => {
  const html = generateSpecSheet('ti64');
  assert.ok(html.includes('Ti-6Al-4V'));
  assert.ok(html.includes('4430')); // density
  assert.ok(html.includes('114'));  // modulus
});

test('generateSpecSheet contains performance indices with units', () => {
  const html = generateSpecSheet('al6061');
  assert.ok(html.includes('E/rho'));
  assert.ok(html.includes('sigma_y/rho'));
  assert.ok(html.includes('Pa/(kg/m^3)'));
  assert.ok(html.includes('Pa^(1/2)/(kg/m^3)'));
});

test('generateSpecSheet throws for unknown material', () => {
  assert.throws(() => generateSpecSheet('nonexistent'), /Unknown material/);
});

test('generateSpecSheet has no external URLs', () => {
  const html = generateSpecSheet('pla');
  assert.ok(!html.includes('http://'));
  assert.ok(!html.includes('https://'));
  assert.ok(!html.includes('//cdn'));
});

// ---------------------------------------------------------------------------
// Export Preset JSON Tests
// ---------------------------------------------------------------------------

test('exportPresetJSON returns valid JSON', () => {
  const json = exportPresetJSON('drone-arm');
  const parsed = JSON.parse(json);
  assert.ok(parsed.preset);
  assert.ok(parsed.material);
  assert.ok(parsed.lattice);
  assert.ok(parsed.stress);
});

test('exportPresetJSON round-trips correctly', () => {
  const json = exportPresetJSON('peek-bracket');
  const parsed = JSON.parse(json);
  assert.equal(parsed.preset.id, 'peek-bracket');
});

// ---------------------------------------------------------------------------
// Determinism Tests
// ---------------------------------------------------------------------------

test('export functions are deterministic', () => {
  const csv1 = exportMaterialsCSV();
  const csv2 = exportMaterialsCSV();
  assert.equal(csv1, csv2);

  const json1 = exportMaterialsJSON();
  const json2 = exportMaterialsJSON();
  assert.equal(json1, json2);
});

test('analyzePreset is deterministic', () => {
  const r1 = analyzePreset('drone-arm');
  const r2 = analyzePreset('drone-arm');
  assert.deepEqual(r1, r2);
});

test('no randomness in presets module source', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/engine/presets.js', import.meta.url), 'utf-8');
  assert.ok(!src.includes('Math' + '.random'), 'Random call found in presets.js');
});

// ---------------------------------------------------------------------------
// No External URLs in Exports
// ---------------------------------------------------------------------------

test('exportMaterialsCSV has no external URLs', () => {
  const csv = exportMaterialsCSV();
  assert.ok(!csv.includes('http://'));
  assert.ok(!csv.includes('https://'));
});

test('exportLatticeCSV has no external URLs', () => {
  const mat = getMaterial('pla');
  const csv = exportLatticeCSV(mat, 'bending', 'XY', 10);
  assert.ok(!csv.includes('http://'));
  assert.ok(!csv.includes('https://'));
});
