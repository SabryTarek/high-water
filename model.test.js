// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const M = require('./model.js');
const plan = {};
for (const id of Object.keys(M.MEASURES))
  for (let c = 0, n = 0; c < M.N && n < 4; c += 7)
    if (!plan[c] && M.canPlace(id, c)) { plan[c] = id; n++; }

test('no water appears or vanishes', () => {
  for (const mm of Object.values(M.STORMS)) for (const p of [{}, plan]) {
    const v = M.simulate(p, mm).volume;
    assert.ok(Math.abs(v.surface + v.soaked + v.drained + v.held - v.rain) < 1e-6 * v.rain, JSON.stringify(v));
  }
});

test('depths are finite, never negative, and dry weather stays dry', () => {
  assert.ok(M.simulate(plan, 75).h.every(d => d >= 0 && d < 3));
  assert.strictEqual(M.simulate({}, 0).area, 0);
});

test('a level lake over uneven ground stays still', () => {
  const h0 = M.ground.map((z, c) => M.kind[c] === 'building' ? 0 : 4 - z);
  const { h } = M.simulate({}, 0, { h0, losses: false });
  assert.ok(h.every((d, c) => Math.abs(d - h0[c]) < 1e-9));
});

test('a mound of water on flat ground settles level', () => {
  const h0 = M.ground.map((_, c) => M.kind[c] === 'building' ? 0 : c % M.W < 12 ? 0.6 : 0.4);
  const { h } = M.simulate({}, 0, { h0, z: new Float64Array(M.N), losses: false });
  const wet = [...h].filter((_, c) => M.kind[c] !== 'building');
  assert.ok(Math.max(...wet) - Math.min(...wet) < 0.01, `${Math.min(...wet)}..${Math.max(...wet)}`);
});

test('measures respect their capacity and where they can go', () => {
  const { stored } = M.simulate(plan, 75);
  for (const [c, id] of Object.entries(plan)) assert.ok(stored[c] * M.AREA <= M.MEASURES[id].capacity + 1e-9);
  assert.throws(() => M.simulate({ [M.kind.indexOf('building')]: 'tank' }, 50));
});

test('search is repeatable, keeps to the budget and reduces flooding', () => {
  const run = () => { let r; for (r of M.search(50, 200000, 60)); return r.best; };
  const best = run();
  assert.deepStrictEqual(best, run());
  assert.ok(M.cost(best.plan) <= 200000);
  assert.ok(best.score < M.simulate({}, 50).score);
});
