import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeCantilever, analyzeThreePointBend, stressProfile, fractureScreening,
} from '../src/engine/stress.js';

// ---------------------------------------------------------------------------
// Cantilever Exact Value Tests
// ---------------------------------------------------------------------------

const cantileverParams = { L: 100, b: 20, h: 10, F: 100, E: 70, sigmaY: 250, rho: 2700 };

test('cantilever area is b*h', () => {
  const r = analyzeCantilever(cantileverParams);
  assert.equal(r.area, 200);
});

test('cantilever moment of inertia is b*h^3/12', () => {
  const r = analyzeCantilever(cantileverParams);
  const expected = (20 * 10 * 10 * 10) / 12;
  assert.ok(Math.abs(r.momentOfInertia - expected) < 1e-10);
});

test('cantilever section modulus is I/c', () => {
  const r = analyzeCantilever(cantileverParams);
  const expected = r.momentOfInertia / 5; // c = h/2 = 5
  assert.ok(Math.abs(r.sectionModulus - expected) < 1e-10);
});

test('cantilever max bending moment is F*L', () => {
  const r = analyzeCantilever(cantileverParams);
  assert.equal(r.maxBendingMoment, 100 * 100);
});

test('cantilever bending stress is M/W', () => {
  const r = analyzeCantilever(cantileverParams);
  const expected = r.maxBendingMoment / r.sectionModulus;
  assert.ok(Math.abs(r.sigmaBend - expected) < 1e-10);
});

test('cantilever bending stress exact value', () => {
  // M = 100*100 = 10000 N*mm
  // I = 20*1000/12 = 1666.67 mm^4
  // W = I/5 = 333.33 mm^3
  // sigma = 10000/333.33 = 30 MPa
  const r = analyzeCantilever(cantileverParams);
  assert.ok(Math.abs(r.sigmaBend - 30) < 0.01);
});

test('cantilever max shear stress is 1.5*F/A', () => {
  const r = analyzeCantilever(cantileverParams);
  const expected = 1.5 * 100 / 200;
  assert.ok(Math.abs(r.tauMax - expected) < 1e-10);
});

test('cantilever Von Mises at outer fiber equals bending stress', () => {
  const r = analyzeCantilever(cantileverParams);
  assert.ok(Math.abs(r.sigmaVmOuter - r.sigmaBend) < 1e-10);
});

test('cantilever Von Mises at neutral axis is sqrt(3)*tau', () => {
  const r = analyzeCantilever(cantileverParams);
  const expected = Math.sqrt(3) * r.tauMax;
  assert.ok(Math.abs(r.sigmaVmNeutral - expected) < 1e-10);
});

test('cantilever max Von Mises is max of outer and neutral', () => {
  const r = analyzeCantilever(cantileverParams);
  const expected = Math.max(r.sigmaVmOuter, r.sigmaVmNeutral);
  assert.ok(Math.abs(r.sigmaVmMax - expected) < 1e-10);
});

test('cantilever tip deflection exact value', () => {
  // delta = F*L^3 / (3*E*I)
  // F=100N, L=100mm, E=70GPa=70000 N/mm^2, I=1666.67 mm^4
  // delta = 100*1000000 / (3*70000*1666.67) = 1e8 / 3.5e8 = 0.2857 mm
  const r = analyzeCantilever(cantileverParams);
  const E_N_mm2 = 70 * 1000;
  const I = (20 * 10 * 10 * 10) / 12;
  const expected = (100 * 100 * 100 * 100) / (3 * E_N_mm2 * I);
  assert.ok(Math.abs(r.deltaTip - expected) < 1e-10);
});

test('cantilever mass calculation', () => {
  const r = analyzeCantilever(cantileverParams);
  // Volume = 100*20*10 = 20000 mm^3 = 2e-5 m^3
  // Mass = 2e-5 * 2700 = 0.054 kg = 54 g
  assert.ok(Math.abs(r.mass_g - 54) < 0.01);
});

test('cantilever safety factor is sigmaY/sigmaVmMax', () => {
  const r = analyzeCantilever(cantileverParams);
  const expected = 250 / r.sigmaVmMax;
  assert.ok(Math.abs(r.safetyFactor - expected) < 1e-10);
});

test('cantilever passes when SF >= 1', () => {
  const r = analyzeCantilever(cantileverParams);
  // sigmaVmMax = 30 MPa, sigmaY = 250 MPa, SF = 8.33 > 1
  assert.ok(r.passes);
  assert.ok(r.safetyFactor > 1);
});

test('cantilever fails when load is very high', () => {
  const r = analyzeCantilever({ ...cantileverParams, F: 100000 });
  assert.ok(!r.passes);
  assert.ok(r.safetyFactor < 1);
});

// ---------------------------------------------------------------------------
// 3-Point Bend Exact Value Tests
// ---------------------------------------------------------------------------

const bendParams = { L: 100, b: 20, h: 10, F: 100, E: 70, sigmaY: 250, rho: 2700 };

test('3-point bend max moment is F*L/4', () => {
  const r = analyzeThreePointBend(bendParams);
  assert.equal(r.maxBendingMoment, (100 * 100) / 4);
});

test('3-point bend bending stress exact value', () => {
  // M = 100*100/4 = 2500 N*mm
  // W = 333.33 mm^3
  // sigma = 2500/333.33 = 7.5 MPa
  const r = analyzeThreePointBend(bendParams);
  assert.ok(Math.abs(r.sigmaBend - 7.5) < 0.01);
});

test('3-point bend max shear is 1.5*(F/2)/A', () => {
  const r = analyzeThreePointBend(bendParams);
  const expected = 1.5 * 50 / 200;
  assert.ok(Math.abs(r.tauMax - expected) < 1e-10);
});

test('3-point bend midspan deflection exact value', () => {
  // delta = F*L^3 / (48*E*I)
  const r = analyzeThreePointBend(bendParams);
  const E_N_mm2 = 70 * 1000;
  const I = (20 * 10 * 10 * 10) / 12;
  const expected = (100 * 100 * 100 * 100) / (48 * E_N_mm2 * I);
  assert.ok(Math.abs(r.deltaMid - expected) < 1e-10);
});

test('3-point bend deflection is less than cantilever for same params', () => {
  const cant = analyzeCantilever(bendParams);
  const bend = analyzeThreePointBend(bendParams);
  assert.ok(bend.deltaMid < cant.deltaTip);
});

test('3-point bend bending stress is 1/4 of cantilever for same params', () => {
  const cant = analyzeCantilever(bendParams);
  const bend = analyzeThreePointBend(bendParams);
  assert.ok(Math.abs(bend.sigmaBend - cant.sigmaBend / 4) < 1e-10);
});

test('3-point bend mass equals cantilever mass for same geometry', () => {
  const cant = analyzeCantilever(bendParams);
  const bend = analyzeThreePointBend(bendParams);
  assert.ok(Math.abs(bend.mass_g - cant.mass_g) < 1e-10);
});

// ---------------------------------------------------------------------------
// Stress Profile Tests
// ---------------------------------------------------------------------------

test('stressProfile returns correct number of points', () => {
  const profile = stressProfile(cantileverParams, 'cantilever', 20);
  assert.equal(profile.length, 21);
});

test('stressProfile bending stress is zero at neutral axis', () => {
  const profile = stressProfile(cantileverParams, 'cantilever', 20);
  const mid = profile[Math.floor(profile.length / 2)];
  assert.ok(Math.abs(mid.sigmaX) < 1e-10);
});

test('stressProfile bending stress is max at outer fibers', () => {
  const profile = stressProfile(cantileverParams, 'cantilever', 20);
  const top = profile[profile.length - 1];
  const bottom = profile[0];
  assert.ok(Math.abs(top.sigmaX) > Math.abs(profile[10].sigmaX));
  assert.ok(Math.abs(bottom.sigmaX) > Math.abs(profile[10].sigmaX));
});

test('stressProfile shear stress is max at neutral axis', () => {
  const profile = stressProfile(cantileverParams, 'cantilever', 20);
  const mid = profile[Math.floor(profile.length / 2)];
  const top = profile[profile.length - 1];
  assert.ok(mid.tauXY > top.tauXY);
});

test('stressProfile shear stress is zero at outer fibers', () => {
  const profile = stressProfile(cantileverParams, 'cantilever', 20);
  const top = profile[profile.length - 1];
  const bottom = profile[0];
  assert.ok(Math.abs(top.tauXY) < 1e-10);
  assert.ok(Math.abs(bottom.tauXY) < 1e-10);
});

test('stressProfile Von Mises is always non-negative', () => {
  const profile = stressProfile(cantileverParams, 'cantilever', 20);
  for (const p of profile) {
    assert.ok(p.sigmaVm >= 0);
  }
});

test('stressProfile Von Mises satisfies sigma_vm = sqrt(sigma_x^2 + 3*tau_xy^2)', () => {
  const profile = stressProfile(cantileverParams, 'cantilever', 20);
  for (const p of profile) {
    const expected = Math.sqrt(p.sigmaX * p.sigmaX + 3 * p.tauXY * p.tauXY);
    assert.ok(Math.abs(p.sigmaVm - expected) < 1e-10);
  }
});

test('stressProfile top and bottom bending stresses are equal and opposite', () => {
  const profile = stressProfile(cantileverParams, 'cantilever', 20);
  const top = profile[profile.length - 1];
  const bottom = profile[0];
  assert.ok(Math.abs(top.sigmaX + bottom.sigmaX) < 1e-10);
});

// ---------------------------------------------------------------------------
// Fracture Screening Tests
// ---------------------------------------------------------------------------

test('fractureScreening computes K_I correctly', () => {
  const analysis = analyzeCantilever(cantileverParams);
  const result = fractureScreening(analysis, 29, 1.0);
  // K_I = sigma * sqrt(pi * a) where a in meters
  const a_m = 1.0 / 1000;
  const expected = analysis.sigmaVmMax * Math.sqrt(Math.PI * a_m);
  assert.ok(Math.abs(result.K_I - expected) < 1e-10);
});

test('fractureScreening fractureSF is K_IC/K_I', () => {
  const analysis = analyzeCantilever(cantileverParams);
  const result = fractureScreening(analysis, 29, 1.0);
  const expected = 29 / result.K_I;
  assert.ok(Math.abs(result.fractureSF - expected) < 1e-10);
});

test('fractureScreening passes for tough material with small crack', () => {
  const analysis = analyzeCantilever(cantileverParams);
  const result = fractureScreening(analysis, 200, 0.1);
  assert.ok(result.fracturePass);
});

test('fractureScreening fails for brittle material with large crack', () => {
  const analysis = analyzeCantilever({ ...cantileverParams, F: 10000 });
  const result = fractureScreening(analysis, 0.8, 10.0);
  assert.ok(!result.fracturePass);
});

test('fractureScreening overallPass requires both yield and fracture pass', () => {
  const analysis = analyzeCantilever(cantileverParams);
  const good = fractureScreening(analysis, 200, 0.1);
  assert.ok(good.overallPass);

  const badFracture = fractureScreening(analysis, 0.01, 10.0);
  assert.ok(!badFracture.overallPass);
});

// ---------------------------------------------------------------------------
// Validation Tests
// ---------------------------------------------------------------------------

test('analyzeCantilever throws for zero length', () => {
  assert.throws(() => analyzeCantilever({ ...cantileverParams, L: 0 }), /L must be/);
});

test('analyzeCantilever throws for negative width', () => {
  assert.throws(() => analyzeCantilever({ ...cantileverParams, b: -5 }), /b must be/);
});

test('analyzeCantilever throws for zero modulus', () => {
  assert.throws(() => analyzeCantilever({ ...cantileverParams, E: 0 }), /E must be/);
});

test('analyzeCantilever throws for negative load', () => {
  assert.throws(() => analyzeCantilever({ ...cantileverParams, F: -10 }), /F must be/);
});

test('analyzeCantilever throws for NaN input', () => {
  assert.throws(() => analyzeCantilever({ ...cantileverParams, L: NaN }));
});

test('analyzeThreePointBend throws for zero height', () => {
  assert.throws(() => analyzeThreePointBend({ ...bendParams, h: 0 }), /h must be/);
});

test('analyzeCantilever throws for negative crackLength', () => {
  assert.throws(() => analyzeCantilever({ ...cantileverParams, K_IC: 29, crackLength: -1 }), /crackLength must be >= 0/);
});

test('analyzeThreePointBend throws for negative crackLength', () => {
  assert.throws(() => analyzeThreePointBend({ ...bendParams, K_IC: 29, crackLength: -0.5 }), /crackLength must be >= 0/);
});

test('fractureScreening throws for negative crackLength', () => {
  const analysis = analyzeCantilever(cantileverParams);
  assert.throws(() => fractureScreening(analysis, 29, -2), /crackLength must be >= 0/);
});

test('zero crackLength produces zero K_I and passes fracture check without NaN', () => {
  const r = analyzeCantilever({ ...cantileverParams, K_IC: 29, crackLength: 0 });
  assert.equal(r.K_I, 0);
  assert.ok(!Number.isNaN(r.fractureSF));
  assert.ok(r.fracturePass);
});

// ---------------------------------------------------------------------------
// Zero Load Tests
// ---------------------------------------------------------------------------

test('cantilever with zero load has zero stress', () => {
  const r = analyzeCantilever({ ...cantileverParams, F: 0 });
  assert.equal(r.sigmaBend, 0);
  assert.equal(r.tauMax, 0);
  assert.equal(r.sigmaVmMax, 0);
  assert.equal(r.deltaTip, 0);
});

test('cantilever with zero load has infinite safety factor', () => {
  const r = analyzeCantilever({ ...cantileverParams, F: 0 });
  assert.ok(r.safetyFactor === Infinity || r.safetyFactor > 1e10);
});

test('3-point bend with zero load has zero deflection', () => {
  const r = analyzeThreePointBend({ ...bendParams, F: 0 });
  assert.equal(r.deltaMid, 0);
});

// ---------------------------------------------------------------------------
// Determinism Tests
// ---------------------------------------------------------------------------

test('stress functions are deterministic', () => {
  const a = analyzeCantilever(cantileverParams);
  const b = analyzeCantilever(cantileverParams);
  assert.deepEqual(a, b);
});

test('no randomness in stress module source', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/engine/stress.js', import.meta.url), 'utf-8');
  assert.ok(!src.includes('Math' + '.random'), 'Random call found in stress.js');
});

// ---------------------------------------------------------------------------
// Scaling Tests
// ---------------------------------------------------------------------------

test('cantilever bending stress scales linearly with F', () => {
  const r1 = analyzeCantilever({ ...cantileverParams, F: 100 });
  const r2 = analyzeCantilever({ ...cantileverParams, F: 200 });
  assert.ok(Math.abs(r2.sigmaBend / r1.sigmaBend - 2) < 1e-10);
});

test('cantilever bending stress scales linearly with L', () => {
  const r1 = analyzeCantilever({ ...cantileverParams, L: 100 });
  const r2 = analyzeCantilever({ ...cantileverParams, L: 200 });
  assert.ok(Math.abs(r2.sigmaBend / r1.sigmaBend - 2) < 1e-10);
});

test('cantilever deflection scales as L^3', () => {
  const r1 = analyzeCantilever({ ...cantileverParams, L: 100 });
  const r2 = analyzeCantilever({ ...cantileverParams, L: 200 });
  assert.ok(Math.abs(r2.deltaTip / r1.deltaTip - 8) < 1e-10);
});

test('cantilever deflection scales inversely with E', () => {
  const r1 = analyzeCantilever({ ...cantileverParams, E: 70 });
  const r2 = analyzeCantilever({ ...cantileverParams, E: 140 });
  assert.ok(Math.abs(r2.deltaTip / r1.deltaTip - 0.5) < 1e-10);
});

test('cantilever bending stress scales inversely with h^2', () => {
  const r1 = analyzeCantilever({ ...cantileverParams, h: 10 });
  const r2 = analyzeCantilever({ ...cantileverParams, h: 20 });
  // sigma ~ 1/W ~ 1/(b*h^2/6) ~ 1/h^2
  assert.ok(Math.abs(r2.sigmaBend / r1.sigmaBend - 0.25) < 1e-10);
});
