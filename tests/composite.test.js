import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  halpinTsaiLongitudinal, halpinTsaiTransverse, voigtUpperBound,
  reussLowerBound, tsaiPaganoQuasiIsotropic, analyzeComposite, compositeCurves,
} from '../src/engine/composite.js';

// ---------------------------------------------------------------------------
// Endpoint Limits
// ---------------------------------------------------------------------------

test('HT longitudinal Vf=0 returns Em', () => {
  assert.equal(halpinTsaiLongitudinal(3.5, 230, 0, 50), 3.5);
});

test('HT longitudinal Vf=1 returns Ef', () => {
  assert.equal(halpinTsaiLongitudinal(3.5, 230, 1, 50), 230);
});

test('HT transverse Vf=0 returns Em', () => {
  assert.equal(halpinTsaiTransverse(3.5, 230, 0, 50), 3.5);
});

test('HT transverse Vf=1 returns Ef', () => {
  assert.equal(halpinTsaiTransverse(3.5, 230, 1, 50), 230);
});

test('Voigt Vf=0 returns Em', () => {
  assert.equal(voigtUpperBound(3.5, 230, 0), 3.5);
});

test('Voigt Vf=1 returns Ef', () => {
  assert.equal(voigtUpperBound(3.5, 230, 1), 230);
});

test('Reuss Vf=0 returns Em', () => {
  assert.equal(reussLowerBound(3.5, 230, 0), 3.5);
});

test('Reuss Vf=1 returns Ef', () => {
  assert.equal(reussLowerBound(3.5, 230, 1), 230);
});

// ---------------------------------------------------------------------------
// Voigt/Reuss Bound Compliance
// ---------------------------------------------------------------------------

test('E_Reuss <= E_HT_longitudinal <= E_Voigt for Vf=0.1', () => {
  const Em = 3.5, Ef = 230, Vf = 0.1, AR = 50;
  const E1 = halpinTsaiLongitudinal(Em, Ef, Vf, AR);
  const ev = voigtUpperBound(Em, Ef, Vf);
  const er = reussLowerBound(Em, Ef, Vf);
  assert.ok(er <= E1 + 1e-10, `Reuss (${er}) > HT (${E1})`);
  assert.ok(E1 <= ev + 1e-10, `HT (${E1}) > Voigt (${ev})`);
});

test('E_Reuss <= E_HT_longitudinal <= E_Voigt for Vf=0.3', () => {
  const Em = 3.5, Ef = 230, Vf = 0.3, AR = 50;
  const E1 = halpinTsaiLongitudinal(Em, Ef, Vf, AR);
  const ev = voigtUpperBound(Em, Ef, Vf);
  const er = reussLowerBound(Em, Ef, Vf);
  assert.ok(er <= E1 + 1e-10);
  assert.ok(E1 <= ev + 1e-10);
});

test('E_Reuss <= E_HT_longitudinal <= E_Voigt for Vf=0.5', () => {
  const Em = 3.5, Ef = 230, Vf = 0.5, AR = 50;
  const E1 = halpinTsaiLongitudinal(Em, Ef, Vf, AR);
  const ev = voigtUpperBound(Em, Ef, Vf);
  const er = reussLowerBound(Em, Ef, Vf);
  assert.ok(er <= E1 + 1e-10);
  assert.ok(E1 <= ev + 1e-10);
});

test('E_Reuss <= E_HT_longitudinal <= E_Voigt for Vf=0.7', () => {
  const Em = 3.5, Ef = 230, Vf = 0.7, AR = 50;
  const E1 = halpinTsaiLongitudinal(Em, Ef, Vf, AR);
  const ev = voigtUpperBound(Em, Ef, Vf);
  const er = reussLowerBound(Em, Ef, Vf);
  assert.ok(er <= E1 + 1e-10);
  assert.ok(E1 <= ev + 1e-10);
});

test('E_Reuss <= E_HT_longitudinal <= E_Voigt for Vf=0.9', () => {
  const Em = 3.5, Ef = 230, Vf = 0.9, AR = 50;
  const E1 = halpinTsaiLongitudinal(Em, Ef, Vf, AR);
  const ev = voigtUpperBound(Em, Ef, Vf);
  const er = reussLowerBound(Em, Ef, Vf);
  assert.ok(er <= E1 + 1e-10);
  assert.ok(E1 <= ev + 1e-10);
});

test('bounds hold across all Vf from 0 to 1', () => {
  const Em = 2.1, Ef = 72, AR = 100;
  for (let i = 0; i <= 100; i++) {
    const Vf = i / 100;
    const E1 = halpinTsaiLongitudinal(Em, Ef, Vf, AR);
    const ev = voigtUpperBound(Em, Ef, Vf);
    const er = reussLowerBound(Em, Ef, Vf);
    assert.ok(er <= E1 + 1e-10, `Vf=${Vf}: Reuss ${er} > HT ${E1}`);
    assert.ok(E1 <= ev + 1e-10, `Vf=${Vf}: HT ${E1} > Voigt ${ev}`);
  }
});

test('bounds hold for transverse modulus', () => {
  const Em = 3.5, Ef = 230, AR = 50;
  for (let i = 0; i <= 100; i++) {
    const Vf = i / 100;
    const E2 = halpinTsaiTransverse(Em, Ef, Vf, AR);
    const ev = voigtUpperBound(Em, Ef, Vf);
    const er = reussLowerBound(Em, Ef, Vf);
    assert.ok(er <= E2 + 1e-10, `Vf=${Vf}: Reuss ${er} > HT ${E2}`);
    assert.ok(E2 <= ev + 1e-10, `Vf=${Vf}: HT ${E2} > Voigt ${ev}`);
  }
});

// ---------------------------------------------------------------------------
// Monotonicity
// ---------------------------------------------------------------------------

test('HT longitudinal increases with Vf', () => {
  const Em = 3.5, Ef = 230, AR = 50;
  let prev = 0;
  for (let i = 0; i <= 100; i++) {
    const Vf = i / 100;
    const val = halpinTsaiLongitudinal(Em, Ef, Vf, AR);
    assert.ok(val >= prev - 1e-10, `E1 decreased at Vf=${Vf}`);
    prev = val;
  }
});

test('HT transverse increases with Vf', () => {
  const Em = 3.5, Ef = 230, AR = 50;
  let prev = 0;
  for (let i = 0; i <= 100; i++) {
    const Vf = i / 100;
    const val = halpinTsaiTransverse(Em, Ef, Vf, AR);
    assert.ok(val >= prev - 1e-10, `E2 decreased at Vf=${Vf}`);
    prev = val;
  }
});

test('Voigt upper bound increases with Vf', () => {
  const Em = 3.5, Ef = 230;
  let prev = 0;
  for (let i = 0; i <= 100; i++) {
    const Vf = i / 100;
    const val = voigtUpperBound(Em, Ef, Vf);
    assert.ok(val >= prev - 1e-10);
    prev = val;
  }
});

test('Reuss lower bound increases with Vf', () => {
  const Em = 3.5, Ef = 230;
  let prev = 0;
  for (let i = 0; i <= 100; i++) {
    const Vf = i / 100;
    const val = reussLowerBound(Em, Ef, Vf);
    assert.ok(val >= prev - 1e-10);
    prev = val;
  }
});

// ---------------------------------------------------------------------------
// Aspect Ratio Effects
// ---------------------------------------------------------------------------

test('HT longitudinal increases with aspect ratio', () => {
  const Em = 3.5, Ef = 230, Vf = 0.5;
  const e1_ar10 = halpinTsaiLongitudinal(Em, Ef, Vf, 10);
  const e1_ar100 = halpinTsaiLongitudinal(Em, Ef, Vf, 100);
  const e1_ar1000 = halpinTsaiLongitudinal(Em, Ef, Vf, 1000);
  assert.ok(e1_ar100 > e1_ar10);
  assert.ok(e1_ar1000 > e1_ar100);
});

test('HT longitudinal approaches Voigt as aspect ratio -> infinity', () => {
  const Em = 3.5, Ef = 230, Vf = 0.5;
  const e1_ht = halpinTsaiLongitudinal(Em, Ef, Vf, 100000);
  const ev = voigtUpperBound(Em, Ef, Vf);
  // At very high AR, HT should be close to Voigt
  assert.ok(e1_ht > 0.95 * ev, `HT (${e1_ht}) not close to Voigt (${ev})`);
});

// ---------------------------------------------------------------------------
// Exact Value Tests
// ---------------------------------------------------------------------------

test('Voigt upper bound exact value', () => {
  // E_Voigt = Ef*Vf + Em*(1-Vf) = 230*0.5 + 3.5*0.5 = 116.75
  const val = voigtUpperBound(3.5, 230, 0.5);
  assert.ok(Math.abs(val - 116.75) < 1e-10);
});

test('Reuss lower bound exact value', () => {
  // E_Reuss = 1 / (Vf/Ef + (1-Vf)/Em) = 1 / (0.5/230 + 0.5/3.5)
  const expected = 1 / (0.5 / 230 + 0.5 / 3.5);
  const val = reussLowerBound(3.5, 230, 0.5);
  assert.ok(Math.abs(val - expected) < 1e-10);
});

test('HT longitudinal exact value for known inputs', () => {
  const Em = 3.5, Ef = 230, Vf = 0.5, AR = 50;
  const ratio = Ef / Em;
  const etaL = (ratio - 1) / (ratio + 2 * AR);
  const expected = Em * (1 + 2 * AR * etaL * Vf) / (1 - etaL * Vf);
  const val = halpinTsaiLongitudinal(Em, Ef, Vf, AR);
  assert.ok(Math.abs(val - expected) < 1e-10);
});

test('HT transverse exact value for known inputs', () => {
  const Em = 3.5, Ef = 230, Vf = 0.5;
  const ratio = Ef / Em;
  const etaT = (ratio - 1) / (ratio + 2);
  const expected = Em * (1 + 2 * etaT * Vf) / (1 - etaT * Vf);
  const val = halpinTsaiTransverse(Em, Ef, Vf, 50);
  assert.ok(Math.abs(val - expected) < 1e-10);
});

// ---------------------------------------------------------------------------
// Tsai-Pagano Tests
// ---------------------------------------------------------------------------

test('Tsai-Pagano returns positive value', () => {
  const val = tsaiPaganoQuasiIsotropic(100, 10, 0.3);
  assert.ok(val > 0);
});

test('Tsai-Pagano is between E2 and E1', () => {
  const E1 = 100, E2 = 10;
  const val = tsaiPaganoQuasiIsotropic(E1, E2, 0.3);
  assert.ok(val >= E2 - 1e-10);
  assert.ok(val <= E1 + 1e-10);
});

test('Tsai-Pagano for isotropic material (E1=E2) returns E1', () => {
  const E = 70;
  const val = tsaiPaganoQuasiIsotropic(E, E, 0.3);
  assert.ok(Math.abs(val - E) < 1e-10);
});

// ---------------------------------------------------------------------------
// Analyze Composite Tests
// ---------------------------------------------------------------------------

test('analyzeComposite returns complete result', () => {
  const result = analyzeComposite(3.5, 230, 0.5, 50);
  assert.ok('E1' in result);
  assert.ok('E2' in result);
  assert.ok('EIso' in result);
  assert.ok('EVoigt' in result);
  assert.ok('EReuss' in result);
  assert.ok('boundsOk' in result);
  assert.ok('reinforcementEfficiency' in result);
});

test('analyzeComposite boundsOk is true for valid inputs', () => {
  const result = analyzeComposite(3.5, 230, 0.5, 50);
  assert.ok(result.boundsOk);
});

test('analyzeComposite reinforcementEfficiency is between 0 and 1', () => {
  const result = analyzeComposite(3.5, 230, 0.5, 50);
  assert.ok(result.reinforcementEfficiency > 0);
  assert.ok(result.reinforcementEfficiency <= 1 + 1e-10);
});

test('analyzeComposite throws for invalid Vf', () => {
  assert.throws(() => analyzeComposite(3.5, 230, -0.1, 50));
  assert.throws(() => analyzeComposite(3.5, 230, 1.1, 50));
});

test('analyzeComposite throws for invalid Em', () => {
  assert.throws(() => analyzeComposite(0, 230, 0.5, 50));
  assert.throws(() => analyzeComposite(-1, 230, 0.5, 50));
});

test('analyzeComposite throws for invalid aspect ratio', () => {
  assert.throws(() => analyzeComposite(3.5, 230, 0.5, 0));
  assert.throws(() => analyzeComposite(3.5, 230, 0.5, -5));
});

// ---------------------------------------------------------------------------
// Composite Curves Tests
// ---------------------------------------------------------------------------

test('compositeCurves returns correct number of points', () => {
  const curves = compositeCurves(3.5, 230, 50, 50);
  assert.equal(curves.length, 51);
});

test('compositeCurves first point has Vf=0', () => {
  const curves = compositeCurves(3.5, 230, 50, 50);
  assert.equal(curves[0].Vf, 0);
});

test('compositeCurves last point has Vf=1', () => {
  const curves = compositeCurves(3.5, 230, 50, 50);
  assert.equal(curves[curves.length - 1].Vf, 1);
});

test('compositeCurves all points satisfy bounds', () => {
  const curves = compositeCurves(3.5, 230, 50, 50);
  for (const c of curves) {
    assert.ok(c.EReuss <= c.E1 + 1e-10);
    assert.ok(c.E1 <= c.EVoigt + 1e-10);
    assert.ok(c.EReuss <= c.E2 + 1e-10);
    assert.ok(c.E2 <= c.EVoigt + 1e-10);
  }
});

// ---------------------------------------------------------------------------
// Determinism Tests
// ---------------------------------------------------------------------------

test('composite functions are deterministic', () => {
  const a = analyzeComposite(3.5, 230, 0.5, 50);
  const b = analyzeComposite(3.5, 230, 0.5, 50);
  assert.deepEqual(a, b);
});

test('no randomness in composite module source', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/engine/composite.js', import.meta.url), 'utf-8');
  assert.ok(!src.includes('Math' + '.random'), 'Random call found in composite.js');
});

// ---------------------------------------------------------------------------
// E1 >= E2 (longitudinal >= transverse)
// ---------------------------------------------------------------------------

test('E1 >= E2 for all Vf when Ef > Em', () => {
  const Em = 3.5, Ef = 230, AR = 50;
  for (let i = 0; i <= 100; i++) {
    const Vf = i / 100;
    const E1 = halpinTsaiLongitudinal(Em, Ef, Vf, AR);
    const E2 = halpinTsaiTransverse(Em, Ef, Vf, AR);
    assert.ok(E1 >= E2 - 1e-10, `Vf=${Vf}: E1 (${E1}) < E2 (${E2})`);
  }
});
