// Street flood model: rain on a small closed district, moved downhill with the
// local-inertial shallow-water scheme (Bates, Horritt & Fewtrell 2010), with the
// smoothing of de Almeida et al. (2012) that stops checkerboard oscillations.
// Lengths in metres, times in seconds, plan = { cellIndex: measureId }.
const FloodModel = (() => {
  const W = 24, H = 16, DX = 10, AREA = DX * DX, G = 9.81, MANNING = 0.04;
  const DURATION = 5400, FRAME = 120, STORM_LENGTH = 3600, STORM_PEAK = 0.4;
  const FLOOD_DEPTH = 0.1, THETA = 0.9;

  // # building, = road, . yard, p park
  const LAYOUT = [
    '....=......=......=.....',
    '.##.=.####.=.##.#.=.###.',
    '....=......=......=.....',
    '========================',
    '....=......=pppppp=.....',
    '.##.=.##.#.=pppppp=.##..',
    '.##.=.##.#.=pppppp=.##..',
    '....=......=pppppp=.....',
    '========================',
    '....=......=......=.....',
    '.##.=.####.=.##.#.=.###.',
    '.##.=.####.=.##.#.=.###.',
    '....=......=......=.....',
    '========================',
    '....=......=......=.....',
    '.##.=.##.#.=.####.=.##..',
  ].join('');
  const KINDS = { '#': 'building', '=': 'road', '.': 'yard', p: 'park' };
  const N = W * H;
  const kind = Array.from(LAYOUT, c => KINDS[c]);

  // Illustrative values. rate = mm/h taken in, capacity = m³ per 10 × 10 m cell.
  const SOAK = { road: 0, yard: 8, park: 20 };
  const DRAIN = 12; // mm/h removed by the existing street drains
  const MEASURES = {
    garden: { name: 'Rain garden', letter: 'G', cost: 12000, rate: 300, capacity: 25, on: ['yard', 'park'] },
    paving: { name: 'Permeable paving', letter: 'P', cost: 10000, rate: 300, capacity: 15, on: ['road'] },
    tank: { name: 'Storage tank', letter: 'T', cost: 50000, rate: 1800, capacity: 80, on: ['road', 'yard', 'park'] },
  };
  const STORMS = { heavy: 35, severe: 50, extreme: 75 }; // mm in one hour

  // Gentle fall to the south-east with separate hollows: [x, y, depth, radius in cells].
  const HOLLOWS = [[15, 10, 0.42, 2.6], [4, 9, 0.34, 2.2], [20, 4, 0.32, 2.2], [8, 3, 0.26, 2.2], [9, 13, 0.24, 2]];
  const ground = new Float64Array(N);
  for (let c = 0; c < N; c++) {
    const x = c % W, y = (c / W) | 0;
    ground[c] = 1 - 0.012 * x - 0.01 * y + (kind[c] === 'road' ? 0 : 0.1);
    for (const [hx, hy, depth, r] of HOLLOWS) ground[c] -= depth * Math.exp(-((x - hx) ** 2 + (y - hy) ** 2) / (2 * r * r));
  }

  const near = c => {
    const x = c % W, out = [];
    if (x > 0) out.push(c - 1);
    if (x < W - 1) out.push(c + 1);
    if (c >= W) out.push(c - W);
    if (c < N - W) out.push(c + W);
    return out;
  };

  // Walls block flow, so only faces between two open cells carry water.
  const faceA = [], faceB = [];
  for (let c = 0; c < N; c++) {
    if (kind[c] === 'building') continue;
    for (const d of near(c)) if (d > c && kind[d] !== 'building') { faceA.push(c); faceB.push(d); }
  }

  // Next face along the same line on each side, or a dummy face that never flows.
  const FACES = faceA.length, faceAt = new Map(faceA.map((a, f) => [a + ':' + faceB[f], f]));
  const before = Int32Array.from(faceA, (a, f) => faceAt.get((2 * a - faceB[f]) + ':' + a) ?? FACES);
  const after = Int32Array.from(faceB, (b, f) => faceAt.get(b + ':' + (2 * b - faceA[f])) ?? FACES);

  // Roof rain lands on the open cells beside the building.
  const catchment = new Float64Array(N);
  const besideBuilding = new Uint8Array(N);
  for (let c = 0; c < N; c++) {
    if (kind[c] !== 'building') { catchment[c] += 1; continue; }
    const open = near(c).filter(d => kind[d] !== 'building');
    if (!open.length) throw new Error(`Building cell ${c} has nowhere to drain`);
    for (const d of open) { catchment[d] += 1 / open.length; besideBuilding[d] = 1; }
  }

  // Share of the storm fallen by time t, for a triangular storm.
  function fallen(t) {
    const u = Math.min(t / STORM_LENGTH, 1);
    return u < STORM_PEAK ? u * u / STORM_PEAK : 1 - (1 - u) ** 2 / (1 - STORM_PEAK);
  }

  const canPlace = (id, c) => MEASURES[id].on.includes(kind[c]);
  const cost = plan => Object.values(plan).reduce((s, id) => s + MEASURES[id].cost, 0);

  // options.z, options.h0 and options.losses exist so the tests can isolate the flow scheme.
  function simulate(plan, stormMm, { frames = false, z = ground, h0, losses = true } = {}) {
    const h = h0 ? Float64Array.from(h0) : new Float64Array(N);
    const peak = Float64Array.from(h), out = new Float64Array(N), stored = new Float64Array(N);
    const q = new Float64Array(FACES + 1), old = new Float64Array(FACES + 1);
    const rate = new Float64Array(N), room = new Float64Array(N), soak = new Float64Array(N);
    for (let c = 0; c < N; c++) soak[c] = losses && kind[c] !== 'building' ? SOAK[kind[c]] / 3.6e6 : 0;
    for (const [c, id] of Object.entries(plan)) {
      if (!canPlace(id, c)) throw new Error(`${id} cannot go on cell ${c}`);
      rate[c] = MEASURES[id].rate / 3.6e6;
      room[c] = MEASURES[id].capacity / AREA;
    }
    const saved = frames ? [Float32Array.from(h)] : null;
    let soaked = 0, drained = 0, t = 0, nextFrame = FRAME;

    while (t < DURATION) {
      let deepest = 0.01;
      for (let c = 0; c < N; c++) if (h[c] > deepest) deepest = h[c];
      const dt = Math.min(10, 0.6 * DX / Math.sqrt(G * deepest), nextFrame - t);
      const rain = stormMm / 1000 * (fallen(t + dt) - fallen(t));

      for (let c = 0; c < N; c++) {
        out[c] = 0;
        if (!catchment[c]) continue;
        let d = h[c] + rain * catchment[c];
        if (room[c] > 0) {
          const v = Math.min(d, rate[c] * dt, room[c]);
          d -= v; room[c] -= v; stored[c] += v;
        }
        const s = Math.min(d, soak[c] * dt);
        d -= s; soaked += s;
        if (losses && kind[c] === 'road') {
          const v = Math.min(d, DRAIN / 3.6e6 * dt);
          d -= v; drained += v;
        }
        h[c] = d;
      }

      old.set(q);
      for (let f = 0; f < FACES; f++) {
        const a = faceA[f], b = faceB[f], ea = z[a] + h[a], eb = z[b] + h[b];
        const hf = Math.max(ea, eb) - Math.max(z[a], z[b]);
        if (hf < 1e-4) { q[f] = 0; continue; }
        const smooth = THETA * old[f] + (1 - THETA) / 2 * (old[before[f]] + old[after[f]]);
        q[f] = (smooth - G * hf * dt * (eb - ea) / DX) /
          (1 + G * dt * MANNING * MANNING * Math.abs(old[f]) / (hf * hf * Math.cbrt(hf)));
        out[q[f] > 0 ? a : b] += Math.abs(q[f]) * dt / DX;
      }
      // A cell can never send out more water than it holds.
      for (let c = 0; c < N; c++) out[c] = out[c] > h[c] ? h[c] / out[c] : 1;
      for (let f = 0; f < FACES; f++) {
        if (!q[f]) continue;
        const a = faceA[f], b = faceB[f];
        q[f] *= out[q[f] > 0 ? a : b];
        const v = q[f] * dt / DX;
        h[a] -= v; h[b] += v;
      }
      for (let c = 0; c < N; c++) {
        if (h[c] < 0) h[c] = 0; // rounding only, about 1e-18 m
        if (h[c] > peak[c]) peak[c] = h[c];
      }
      t += dt;
      if (nextFrame - t < 1e-9) {
        t = nextFrame; nextFrame += FRAME;
        if (saved) saved.push(Float32Array.from(h));
      }
    }

    let area = 0, wall = 0, excess = 0, surface = 0, held = 0;
    for (let c = 0; c < N; c++) {
      surface += h[c]; held += stored[c];
      if (peak[c] >= FLOOD_DEPTH) { area += AREA; excess += peak[c] - FLOOD_DEPTH; }
      if (besideBuilding[c] && peak[c] > wall) wall = peak[c];
    }
    return {
      h, peak, stored, frames: saved, area, wall,
      // Flooded area decides; depth above the threshold only breaks ties.
      score: area + excess,
      volume: { rain: stormMm / 1000 * N * AREA, surface: surface * AREA, soaked: soaked * AREA, drained: drained * AREA, held: held * AREA },
    };
  }

  function random(seed) { // mulberry32
    return () => {
      seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // Seeded local search: drop a few measures, favouring those that filled least for
  // their cost, refill the budget at random, keep the plan if it floods no more than before.
  // Yields after every simulated plan so the page stays responsive.
  // shortcut: heuristic, no optimality proof; use an exact solver if a guarantee is needed.
  function* search(stormMm, budget, runs = 150, seed = 1) {
    const rnd = random(seed), pick = a => a[(rnd() * a.length) | 0];
    const ids = Object.keys(MEASURES), dry = simulate({}, stormMm);
    const wettest = [...Array(N).keys()].filter(c => kind[c] !== 'building')
      .sort((a, b) => dry.peak[b] - dry.peak[a]).slice(0, 100);
    let best = { plan: {}, score: dry.score, stored: dry.stored };
    for (let done = 1; done <= runs; done++) {
      const plan = { ...best.plan };
      const value = c => best.stored[c] / MEASURES[plan[c]].cost;
      const placed = Object.keys(plan).sort((a, b) => value(a) - value(b));
      for (let k = 1 + (rnd() * 4 | 0); k > 0 && placed.length; k--) {
        delete plan[placed.splice(rnd() ** 2 * placed.length | 0, 1)[0]];
      }
      for (let tries = 0; tries < 60; tries++) {
        const c = pick(wettest), id = pick(ids);
        if (!plan[c] && canPlace(id, c) && cost(plan) + MEASURES[id].cost <= budget) plan[c] = id;
      }
      const { score, stored } = simulate(plan, stormMm);
      if (score <= best.score) best = { plan, score, stored };
      yield { done, runs, best };
    }
  }

  return { W, H, N, DX, AREA, FRAME, DURATION, FLOOD_DEPTH, MEASURES, STORMS, DRAIN, SOAK, kind, ground, simulate, search, cost, canPlace };
})();
if (typeof module !== 'undefined') module.exports = FloodModel;
