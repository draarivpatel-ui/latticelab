import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIALS, PERFORMANCE_INDICES, performanceIndex, rankByIndex,
  paretoFrontier, byFamily, getMaterial, isoLine,
} from '../src/engine/ashby.js';

// ---------------------------------------------------------------------------
// Materials Database Tests
// ---------------------------------------------------------------------------

test('materials database has at least 24 materials', () => {
  assert.ok(MATERIALS.length >= 24, `Expected >= 24 materials, got ${MATERIALS.length}`);
});

test('all materials have required properties', () => {
  const required = ['id', 'name', 'family', 'rho', 'E', 'sigma_y', 'K_IC', 'k', 'T_max', 'co2', 'cost'];
  for (const m of MATERIALS) {
    for (const prop of required) {
      assert.ok(prop in m, `Material ${m.id} missing property ${prop}`);
      assert.ok(m[prop] !== undefined && m[prop] !== null, `Material ${m.id} has null/undefined ${prop}`);
    }
  }
});

test('all material ids are unique', () => {
  const ids = MATERIALS.map(m => m.id);
  const unique = new Set(ids);
  assert.equal(ids.length, unique.size, 'Duplicate material ids found');
});

test('all densities are positive', () => {
  for (const m of MATERIALS) {
    assert.ok(m.rho > 0, `${m.id} has non-positive density`);
  }
});

test('all moduli are positive', () => {
  for (const m of MATERIALS) {
    assert.ok(m.E > 0, `${m.id} has non-positive modulus`);
  }
});

test('all yield strengths are positive', () => {
  for (const m of MATERIALS) {
    assert.ok(m.sigma_y > 0, `${m.id} has non-positive yield strength`);
  }
});

test('all fracture toughness values are positive', () => {
  for (const m of MATERIALS) {
    assert.ok(m.K_IC > 0, `${m.id} has non-positive K_IC`);
  }
});

test('polymer family contains expected materials', () => {
  const polymers = byFamily('polymer');
  const ids = polymers.map(m => m.id);
  assert.ok(ids.includes('pla'));
  assert.ok(ids.includes('petg'));
  assert.ok(ids.includes('abs'));
  assert.ok(ids.includes('peek'));
  assert.ok(ids.includes('pa12'));
});

test('metal family contains expected materials', () => {
  const metals = byFamily('metal');
  const ids = metals.map(m => m.id);
  assert.ok(ids.includes('al6061'));
  assert.ok(ids.includes('ti64'));
  assert.ok(ids.includes('ss316l'));
  assert.ok(ids.includes('mgaz31'));
  assert.ok(ids.includes('nitinol'));
});

test('composite family contains expected materials', () => {
  const composites = byFamily('composite');
  const ids = composites.map(m => m.id);
  assert.ok(ids.includes('cfrp'));
  assert.ok(ids.includes('gfrp'));
  assert.ok(ids.includes('kevlar'));
});

test('ceramic family contains expected materials', () => {
  const ceramics = byFamily('ceramic');
  const ids = ceramics.map(m => m.id);
  assert.ok(ids.includes('sic'));
  assert.ok(ids.includes('alumina'));
  assert.ok(ids.includes('boro'));
  assert.ok(ids.includes('si3n4'));
});

test('metamaterial family contains only genuine metamaterials/nanomaterials', () => {
  const metas = byFamily('metamaterial');
  const ids = metas.map(m => m.id);
  assert.equal(metas.length, 2);
  assert.ok(ids.includes('carbon_aero'));
  assert.ok(ids.includes('graphene'));
});

test('getMaterial returns correct material by id', () => {
  const pla = getMaterial('pla');
  assert.ok(pla);
  assert.equal(pla.name, 'PLA');
  assert.equal(pla.rho, 1240);
});

test('getMaterial returns undefined for unknown id', () => {
  assert.equal(getMaterial('nonexistent'), undefined);
});

// ---------------------------------------------------------------------------
// Performance Index Tests
// ---------------------------------------------------------------------------

test('performanceIndex E/rho for PLA is correct', () => {
  const pla = getMaterial('pla');
  const expected = (3.5e9) / 1240;
  assert.ok(Math.abs(performanceIndex(pla, 'E/rho') - expected) < 1);
});

test('performanceIndex E^0.5/rho for PLA is correct', () => {
  const pla = getMaterial('pla');
  const expected = Math.sqrt(3.5e9) / 1240;
  assert.ok(Math.abs(performanceIndex(pla, 'E^0.5/rho') - expected) < 1);
});

test('performanceIndex E^0.333/rho for PLA is correct', () => {
  const pla = getMaterial('pla');
  const expected = Math.cbrt(3.5e9) / 1240;
  assert.ok(Math.abs(performanceIndex(pla, 'E^0.333/rho') - expected) < 1);
});

test('performanceIndex sigma_y/rho for PLA is correct', () => {
  const pla = getMaterial('pla');
  const expected = (50e6) / 1240;
  assert.ok(Math.abs(performanceIndex(pla, 'sigma_y/rho') - expected) < 1);
});

test('performanceIndex sigma_y^0.667/rho for PLA is correct', () => {
  const pla = getMaterial('pla');
  const expected = Math.pow(50e6, 2/3) / 1240;
  assert.ok(Math.abs(performanceIndex(pla, 'sigma_y^0.667/rho') - expected) < 1);
});

test('performanceIndex sigma_y^0.5/rho for PLA is correct', () => {
  const pla = getMaterial('pla');
  const expected = Math.sqrt(50e6) / 1240;
  assert.ok(Math.abs(performanceIndex(pla, 'sigma_y^0.5/rho') - expected) < 1);
});

test('performanceIndex throws for unknown index', () => {
  const pla = getMaterial('pla');
  assert.throws(() => performanceIndex(pla, 'invalid'), /Unknown performance index/);
});

test('all performance indices return finite positive values for all materials', () => {
  for (const idx of PERFORMANCE_INDICES) {
    for (const m of MATERIALS) {
      const val = performanceIndex(m, idx.id);
      assert.ok(isFinite(val), `${m.id} ${idx.id} is not finite`);
      assert.ok(val > 0, `${m.id} ${idx.id} is not positive`);
    }
  }
});

// ---------------------------------------------------------------------------
// Ranking Tests
// ---------------------------------------------------------------------------

test('rankByIndex returns all materials sorted descending', () => {
  const ranked = rankByIndex('E/rho');
  assert.equal(ranked.length, MATERIALS.length);
  for (let i = 1; i < ranked.length; i++) {
    assert.ok(ranked[i - 1].value >= ranked[i].value, 'Ranking not sorted descending');
  }
});

test('rankByIndex E/rho top material is a high-modulus low-density material', () => {
  const ranked = rankByIndex('E/rho');
  const top = ranked[0].material;
  // Graphene has the highest E/rho by far
  assert.equal(top.id, 'graphene');
});

test('rankByIndex sigma_y/rho top material is strong and light', () => {
  const ranked = rankByIndex('sigma_y/rho');
  const top = ranked[0].material;
  // Graphene has extremely high strength
  assert.equal(top.id, 'graphene');
});

test('rankByIndex returns correct structure', () => {
  const ranked = rankByIndex('E/rho');
  assert.ok('material' in ranked[0]);
  assert.ok('value' in ranked[0]);
});

// ---------------------------------------------------------------------------
// Pareto Frontier Tests
// ---------------------------------------------------------------------------

test('paretoFrontier returns non-empty array', () => {
  const front = paretoFrontier('rho', 'E', true, false);
  assert.ok(front.length > 0);
});

test('paretoFrontier results are not dominated', () => {
  const front = paretoFrontier('rho', 'E', true, false);
  const all = MATERIALS.map(m => ({ material: m, x: m.rho, y: m.E }));
  for (const p of front) {
    for (const q of all) {
      if (q.material.id === p.material.id) continue;
      const dominates = q.x <= p.x && q.y >= p.y && (q.x < p.x || q.y > p.y);
      assert.ok(!dominates, `${q.material.id} dominates ${p.material.id} but ${p.material.id} is in frontier`);
    }
  }
});

test('paretoFrontier for rho vs E includes graphene', () => {
  const front = paretoFrontier('rho', 'E', true, false);
  const ids = front.map(f => f.material.id);
  // Graphene has very high E and moderate rho, should be on frontier
  assert.ok(ids.includes('graphene'));
});

test('paretoFrontier for rho vs sigma_y includes high-strength materials', () => {
  const front = paretoFrontier('rho', 'sigma_y', true, false);
  assert.ok(front.length > 0);
  const ids = front.map(f => f.material.id);
  assert.ok(ids.includes('graphene') || ids.includes('cfrp'));
});

// ---------------------------------------------------------------------------
// Iso-line Tests
// ---------------------------------------------------------------------------

test('isoLine returns correct number of points', () => {
  const pts = isoLine('E/rho', 1e6, 100, 10000, 50);
  assert.equal(pts.length, 51);
});

test('isoLine points satisfy the index equation', () => {
  const indexVal = 1e6;
  const pts = isoLine('E/rho', indexVal, 100, 10000, 20);
  for (const p of pts) {
    // E/rho = indexVal => E = indexVal * rho
    const computed = p.y / p.x;
    assert.ok(Math.abs(computed - indexVal) / indexVal < 0.01, `Iso line point off: ${computed} vs ${indexVal}`);
  }
});

test('isoLine throws for unknown index', () => {
  assert.throws(() => isoLine('invalid', 1e6, 100, 10000), /Unknown index/);
});

test('isoLine x values are monotonically increasing', () => {
  const pts = isoLine('E/rho', 1e6, 100, 10000, 50);
  for (let i = 1; i < pts.length; i++) {
    assert.ok(pts[i].x > pts[i - 1].x);
  }
});

// ---------------------------------------------------------------------------
// Performance Indices metadata tests
// ---------------------------------------------------------------------------

test('PERFORMANCE_INDICES has 6 entries', () => {
  assert.equal(PERFORMANCE_INDICES.length, 6);
});

test('each performance index has required fields', () => {
  for (const idx of PERFORMANCE_INDICES) {
    assert.ok(idx.id);
    assert.ok(idx.label);
    assert.ok(idx.formula);
    assert.ok(idx.unit);
    assert.ok(typeof idx.slope === 'number');
    assert.ok(idx.axis === 'E' || idx.axis === 'sigma_y');
  }
});

test('stiff tie slope is 1', () => {
  const def = PERFORMANCE_INDICES.find(d => d.id === 'E/rho');
  assert.equal(def.slope, 1);
});

test('stiff beam slope is 0.5', () => {
  const def = PERFORMANCE_INDICES.find(d => d.id === 'E^0.5/rho');
  assert.equal(def.slope, 0.5);
});

test('stiff plate slope is 1/3', () => {
  const def = PERFORMANCE_INDICES.find(d => d.id === 'E^0.333/rho');
  assert.ok(Math.abs(def.slope - 1/3) < 1e-10);
});

test('strong beam slope is 2/3', () => {
  const def = PERFORMANCE_INDICES.find(d => d.id === 'sigma_y^0.667/rho');
  assert.ok(Math.abs(def.slope - 2/3) < 1e-10);
});
