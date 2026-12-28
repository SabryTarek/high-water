const M = FloodModel, BUDGET = 300000;
const $ = id => document.getElementById(id);
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const money = n => '$' + n.toLocaleString('en-US');
const canvas = $('map'), ctx = canvas.getContext('2d');
const COLORS = { road: css('--road'), yard: css('--land'), park: css('--park'), building: css('--building') };
const INK = css('--ink'), MARK = css('--mark'), DEEP = css('--deep'), PAPER = css('--paper');
const LAST = M.DURATION / M.FRAME, MINUTES = M.FRAME / 60;
const NAMES = { none: 'No measures', mine: 'My plan', found: 'Best found' };

const state = { storm: 'heavy', tool: 'garden', view: 'mine', plans: { none: {}, mine: {}, found: null }, runs: {} };
let cursor = null, playing = null, searching = 0;

const rerun = key => {
  state.runs[key] = state.plans[key] && M.simulate(state.plans[key], M.STORMS[state.storm], { frames: true });
};

function radio(name, value, checked, parts, onPick) {
  const label = document.createElement('label'), input = document.createElement('input');
  Object.assign(input, { type: 'radio', name, value, checked });
  input.addEventListener('change', () => onPick(value));
  label.append(input, ...parts);
  return label;
}
const places = m => m.on.length === 3 ? 'open ground' : m.on.join(' or ');
const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });

for (const [id, mm] of Object.entries(M.STORMS)) {
  $('storms').append(radio('storm', id, id === state.storm, [`${id[0].toUpperCase()}${id.slice(1)}, ${mm} mm`], v => {
    stopSearch();
    state.storm = v; state.plans.found = null;
    if (state.view === 'found') state.view = 'mine';
    ['none', 'mine', 'found'].forEach(rerun);
    render();
  }));
}
for (const [id, m] of Object.entries(M.MEASURES)) {
  $('tools').append(radio('tool', id, id === state.tool,
    [el('span', `${m.name} (${m.letter})`), el('small', `holds ${m.capacity} m³, ${places(m)}`), el('b', money(m.cost))],
    v => { state.tool = v; }));
}
$('tools').append(radio('tool', 'remove', false, [el('span', 'Remove')], v => { state.tool = v; }));

// Contours of the ground without the kerb step, by marching squares between cell centres.
const contours = [];
{
  const z = Array.from(M.ground, (g, c) => g - (M.kind[c] === 'road' ? 0 : 0.1));
  for (let y = 0; y < M.H - 1; y++) for (let x = 0; x < M.W - 1; x++) {
    const p = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], v = p.map(([a, b]) => z[b * M.W + a]);
    for (let level = -1; level < 1.5; level += 0.1) {
      const cut = [];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        if (v[i] < level === v[j] < level) continue;
        const f = (level - v[i]) / (v[j] - v[i]);
        cut.push([p[i][0] + f * (p[j][0] - p[i][0]) + 0.5, p[i][1] + f * (p[j][1] - p[i][1]) + 0.5]);
      }
      for (let i = 0; i + 1 < cut.length; i += 2) contours.push([cut[i], cut[i + 1]]);
    }
  }
}

function draw() {
  const width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio / M.W)) * M.W; // whole pixels per square
  if (canvas.width !== width) { canvas.width = width; canvas.height = width * M.H / M.W; }
  const s = width / M.W, run = state.runs[state.view], plan = state.plans[state.view];
  const time = Number($('time').value), i = Math.floor(time), f = time - i;
  const a = run.frames[i], b = run.frames[Math.min(i + 1, LAST)];
  const at = c => [c % M.W * s, (c / M.W | 0) * s];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

  for (let c = 0; c < M.N; c++) {
    const [x, y] = at(c);
    ctx.fillStyle = COLORS[M.kind[c]];
    ctx.fillRect(x, y, s, s);
  }
  ctx.strokeStyle = '#94824a'; ctx.lineWidth = s / 40; ctx.beginPath();
  for (const [p, q] of contours) { ctx.moveTo(p[0] * s, p[1] * s); ctx.lineTo(q[0] * s, q[1] * s); }
  ctx.stroke();

  for (let c = 0; c < M.N; c++) {
    const [x, y] = at(c), depth = a[c] * (1 - f) + b[c] * f;
    if (M.kind[c] === 'building') { ctx.fillStyle = COLORS.building; ctx.fillRect(x, y, s, s); continue; }
    if (depth > 0.01) {
      ctx.globalAlpha = Math.min(0.9, 0.2 + depth * 2.2);
      ctx.fillStyle = DEEP; ctx.fillRect(x, y, s, s);
      ctx.globalAlpha = 1;
    }
    if (depth >= M.FLOOD_DEPTH && !plan[c]) {
      ctx.fillStyle = depth > 0.22 ? '#fff' : INK;
      ctx.font = `italic ${s * 0.42}px Palatino, "Palatino Linotype", serif`;
      ctx.fillText(Math.round(depth * 100), x + s / 2, y + s / 2);
    }
  }

  // Outline everything that floods at some point: this is the area in the table.
  const wet = c => run.peak[c] >= M.FLOOD_DEPTH;
  ctx.strokeStyle = '#1d5f88'; ctx.lineWidth = s / 14; ctx.beginPath();
  for (let c = 0; c < M.N; c++) {
    if (!wet(c)) continue;
    const [x, y] = at(c), col = c % M.W;
    if (c < M.W || !wet(c - M.W)) { ctx.moveTo(x, y); ctx.lineTo(x + s, y); }
    if (c >= M.N - M.W || !wet(c + M.W)) { ctx.moveTo(x, y + s); ctx.lineTo(x + s, y + s); }
    if (col === 0 || !wet(c - 1)) { ctx.moveTo(x, y); ctx.lineTo(x, y + s); }
    if (col === M.W - 1 || !wet(c + 1)) { ctx.moveTo(x + s, y); ctx.lineTo(x + s, y + s); }
  }
  ctx.stroke();

  ctx.font = `600 ${s * 0.5}px "Gill Sans", Calibri, "Trebuchet MS", sans-serif`;
  for (const [c, id] of Object.entries(plan)) {
    const [x, y] = at(c), g = s * 0.12;
    ctx.fillStyle = PAPER; ctx.fillRect(x + g, y + g, s - 2 * g, s - 2 * g);
    ctx.strokeStyle = MARK; ctx.lineWidth = s / 16; ctx.strokeRect(x + g, y + g, s - 2 * g, s - 2 * g);
    ctx.fillStyle = MARK; ctx.fillText(M.MEASURES[id].letter, x + s / 2, y + s * 0.53);
  }
  if (cursor !== null) {
    const [x, y] = at(cursor);
    ctx.strokeStyle = INK; ctx.lineWidth = s / 12; ctx.strokeRect(x, y, s, s);
  }

  const minutes = Math.round(time * MINUTES);
  $('clock').textContent = `${minutes} min, ${minutes < 60 ? 'raining' : 'rain over'}`;
  $('time').setAttribute('aria-valuetext', `${minutes} minutes`);
}

function render() {
  const rows = Object.keys(NAMES).map(key => {
    const run = state.runs[key], tr = document.createElement('tr'), th = document.createElement('th');
    th.scope = 'row';
    const label = radio('view', key, key === state.view, [NAMES[key]], v => { state.view = v; render(); });
    label.firstChild.disabled = !run;
    th.append(label); tr.append(th);
    const cells = run
      ? [run.area.toLocaleString('en-US'), Math.round(run.wall * 100), money(M.cost(state.plans[key]))]
      : ['–', '–', '–'];
    tr.append(...cells.map(text => el('td', text)));
    return tr;
  });
  const refocus = document.activeElement?.name === 'view';
  $('results').replaceChildren(...rows);
  if (refocus) document.querySelector('[name=view]:checked').focus();
  $('left').textContent = `${money(BUDGET - M.cost(state.plans.mine))} left in my plan`;
  $('clear').disabled = !Object.keys(state.plans.mine).length;
  $('adopt').hidden = !state.plans.found;
  draw();
}

const say = text => { $('status').textContent = text; };
function describe(c) {
  const id = state.plans[state.view][c], where = `Column ${c % M.W + 1}, row ${(c / M.W | 0) + 1}: ${M.kind[c]}`;
  if (M.kind[c] === 'building') return where;
  return `${where}${id ? ` with ${M.MEASURES[id].name.toLowerCase()}` : ''}, water peaks at ${Math.round(state.runs[state.view].peak[c] * 100)} cm`;
}

function edit(c, tool) {
  if (state.view !== 'mine') return say('Choose "My plan" in the results table to make changes.');
  const plan = state.plans.mine, m = M.MEASURES[tool];
  if (tool === 'remove' || plan[c] === tool) {
    if (!plan[c]) return say('Nothing to remove here.');
    delete plan[c];
  } else {
    if (!M.canPlace(tool, c)) return say(`${m.name} can only go on ${places(m)}.`);
    const next = { ...plan, [c]: tool };
    if (M.cost(next) > BUDGET) return say(`Not enough budget left for a ${m.name.toLowerCase()}. Remove something first.`);
    plan[c] = tool;
  }
  rerun('mine'); render(); say(describe(c));
}

const cellAt = e => {
  const r = canvas.getBoundingClientRect(), clamp = (v, n) => Math.min(n - 1, Math.max(0, Math.floor(v)));
  return clamp((e.clientY - r.top) / r.height * M.H, M.H) * M.W + clamp((e.clientX - r.left) / r.width * M.W, M.W);
};
canvas.addEventListener('pointermove', e => {
  const c = cellAt(e);
  if (c !== cursor) { cursor = c; say(describe(c)); draw(); }
});
canvas.addEventListener('pointerleave', () => { cursor = null; draw(); });
canvas.addEventListener('click', e => { cursor = cellAt(e); edit(cursor, state.tool); draw(); });
canvas.addEventListener('keydown', e => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (cursor === null && (step || e.key === 'Enter' || e.key === ' ')) cursor = 0;
  else if (step) {
    const x = cursor % M.W + step[0], y = (cursor / M.W | 0) + step[1];
    if (x >= 0 && x < M.W && y >= 0 && y < M.H) cursor = y * M.W + x;
  } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); edit(cursor, state.tool); return draw(); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && cursor !== null) { e.preventDefault(); edit(cursor, 'remove'); return draw(); }
  else return;
  e.preventDefault(); say(describe(cursor)); draw();
});

function pause() { cancelAnimationFrame(playing); playing = null; $('play').textContent = 'Run storm'; }
$('play').addEventListener('click', () => {
  if (playing) return pause();
  if (Number($('time').value) >= LAST) $('time').value = 0;
  const from = Number($('time').value), start = performance.now();
  $('play').textContent = 'Pause';
  const tick = now => {
    $('time').value = Math.min(LAST, from + Math.max(0, now - start) / 220);
    draw();
    if (Number($('time').value) >= LAST) pause(); else playing = requestAnimationFrame(tick);
  };
  playing = requestAnimationFrame(tick);
});
$('time').addEventListener('input', () => { if (playing) pause(); draw(); });

$('clear').addEventListener('click', () => { state.plans.mine = {}; state.view = 'mine'; rerun('mine'); render(); });
$('adopt').addEventListener('click', () => {
  state.plans.mine = { ...state.plans.found }; state.view = 'mine';
  rerun('mine'); render(); say('Copied the found plan into yours.');
});

function stopSearch() { searching++; $('progress').hidden = true; $('search').textContent = 'Find best plan'; }
$('search').addEventListener('click', () => {
  if (!$('progress').hidden) return stopSearch();
  const id = ++searching, steps = M.search(M.STORMS[state.storm], BUDGET);
  $('progress').value = 0; $('progress').hidden = false; $('search').textContent = 'Stop searching';
  let last;
  const slice = () => {
    if (id !== searching) return;
    const until = performance.now() + 25;
    let step;
    do { step = steps.next(); if (!step.done) last = step.value; } while (!step.done && performance.now() < until);
    $('progress').value = last.done / last.runs;
    if (!step.done) return setTimeout(slice);
    stopSearch();
    state.plans.found = last.best.plan; state.view = 'found';
    rerun('found'); render();
    say(`Best plan found: ${state.runs.found.area.toLocaleString('en-US')} m² floods, down from ${state.runs.none.area.toLocaleString('en-US')} m².`);
  };
  slice();
});

$('time').max = LAST; $('time').step = 'any'; $('time').value = 30;
rerun('none'); rerun('mine'); render();
say('Click a square to build there. Click it again to remove it.');
new ResizeObserver(draw).observe(canvas);
