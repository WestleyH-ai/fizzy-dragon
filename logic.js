// Port of Rules.kt, Game.kt, Picture.kt and party() in Fizzy.kt; the comments there explain the why.

// ---- Rules ----
export const CAP = 4, MAX_COLORS = 8;
export const hue = layer => layer >> 2;
export const isDone = tube => tube.length === CAP && tube.every(l => hue(l) === hue(tube[0]));
export const isSolved = tubes => tubes.every(t => !t.length || isDone(t));

export function canPour(tubes, s) {
  const from = tubes[s.from], to = tubes[s.to];
  if (s.from === s.to || !from.length || to.length >= CAP) return false;
  return !to.length || hue(from.at(-1)) === hue(to.at(-1));
}

/** Moves every matching layer that fits. Needs canPour. */
export function pour(tubes, s) {
  const from = tubes[s.from], to = tubes[s.to];
  let same = 0;
  while (same < from.length && hue(from[from.length - 1 - same]) === hue(from.at(-1))) same++;
  const count = Math.min(same, CAP - to.length);
  return tubes.map((t, i) => i === s.from ? t.slice(0, t.length - count)
    : i === s.to ? to.concat(from.slice(from.length - count).reverse()) : t);
}

function blocksLeft(tubes) {
  let blocks = 0;
  for (const t of tubes) t.forEach((l, i) => { if (!i || hue(l) !== hue(t[i - 1])) blocks++; });
  return blocks - new Set(tubes.flat().map(hue)).size;
}

/** Same order as Java's PriorityQueue, so levels are dealt as on Android. */
class Heap {
  a = [];
  add(x) {
    const a = this.a;
    let k = a.length;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (x.rank >= a[p].rank) break;
      a[k] = a[p];
      k = p;
    }
    a[k] = x;
  }
  poll() {
    const a = this.a, first = a[0], x = a.pop(), n = a.length;
    if (!n) return first;
    let k = 0;
    while (k < n >> 1) {
      let c = 2 * k + 1;
      if (c + 1 < n && a[c].rank > a[c + 1].rank) c++;
      if (x.rank <= a[c].rank) break;
      a[k] = a[c];
      k = c;
    }
    a[k] = x;
    return first;
  }
}

/** A fairly short way to finish, or null when none was found. */
export function solve(start) {
  const node = (tubes, parent, step, depth) => ({ tubes, parent, step, depth, rank: depth + 2 * blocksLeft(tubes) });
  const todo = new Heap(), seen = new Set();
  todo.add(node(start, null, null, 0));
  while (seen.size < 20000) {
    const now = todo.poll();
    if (!now) return null;
    if (isSolved(now.tubes)) {
      const steps = [];
      for (let n = now; n.step; n = n.parent) steps.unshift(n.step);
      return steps;
    }
    const name = now.tubes.map(t => t.map(hue).join('')).sort().join();
    if (seen.has(name)) continue;
    seen.add(name);
    const empty = now.tubes.findIndex(t => !t.length);
    for (let from = 0; from < now.tubes.length; from++) for (let to = 0; to < now.tubes.length; to++) {
      const step = { from, to }, f = now.tubes[from];
      if (!canPour(now.tubes, step)) continue;
      if (!now.tubes[to].length && (to !== empty || f.every(l => hue(l) === hue(f[0])))) continue;
      todo.add(node(pour(now.tubes, step), now, step, now.depth + 1));
    }
  }
  return null;
}

export const colorsIn = level => Math.min(3 + ((level - 1) >> 1), MAX_COLORS);

function shuffled(level, attempt) {
  let seed = (level % 1000000 * 1009 + attempt * 7919) % 2147483646 + 1;
  const layers = Array.from({ length: colorsIn(level) * CAP }, (_, i) => i);
  for (let i = 1; i < layers.length; i++) {
    seed = seed * 48271 % 2147483647;
    const j = seed % (i + 1);
    [layers[i], layers[j]] = [layers[j], layers[i]];
  }
  const tubes = [];
  for (let i = 0; i < layers.length; i += CAP) tubes.push(layers.slice(i, i + CAP));
  return [...tubes, [], []];
}

export function deal(level) {
  for (let attempt = 0; ; attempt++) {
    const t = shuffled(level, attempt);
    if (!t.some(isDone) && solve(t)) return t;
  }
}

const KINDS = ['Giggling', 'Loud Whispers', 'Warm Socks', 'Tiny Thunder', 'Second Naps', 'Brave Mice', 'Lost Keys', 'Slow Mondays', 'Moon Cheese', 'Polite Dragons', 'Sudden Hats'];
const FORMS = ['Elixir', 'Tonic', 'Brew', 'Draught', 'Syrup', 'Fizz', 'Essence'];
export const potionName = level => `${FORMS[level % FORMS.length]} of ${KINDS[level % KINDS.length]}`;

// ---- Game ----
export const TRAVEL_MS = 340, FALL_MS = 90, RETURN_MS = 300, FLY_MS = 850;
export const flowMs = count => 150 + 130 * count;

/** One level being played: `tubes` changes at once; the screen starts from `shown` and acts out `moves`. */
export class Game {
  steps = [];
  picked = null;
  hint = null;
  #plan = [];
  #dealt;
  constructor(level, steps, now) {
    this.level = level;
    this.tubes = this.#dealt = deal(level);
    for (const s of steps) if (canPour(this.tubes, s)) {
      this.tubes = pour(this.tubes, s);
      this.steps.push(s);
    }
    this.shown = this.tubes;
    this.moves = [{ start: now, end: now + FLY_MS, after: this.tubes, fresh: true }];
  }
  get won() { return isSolved(this.tubes); }
  allDone(now) { return Math.max(now, ...this.moves.map(m => m.end)); }

  #settle(now) {
    while (this.moves.length && this.moves[0].end <= now) this.shown = this.moves.shift().after;
  }

  /** Returns 'nothing', 'poured' or 'won'. */
  tap(i, now) {
    this.#settle(now);
    if (this.won) return 'nothing';
    const from = this.picked;
    if (from === null) {
      if (this.tubes[i].length) this.picked = i;
      return 'nothing';
    }
    const step = { from, to: i };
    if (!canPour(this.tubes, step)) {
      this.picked = from === i || !this.tubes[i].length ? null : i;
      return 'nothing';
    }
    const before = this.tubes[i].length;
    this.tubes = pour(this.tubes, step);
    this.steps.push(step);
    this.picked = this.hint = null;
    const next = this.#plan[0];
    this.#plan = next && next.from === from && next.to === i ? this.#plan.slice(1) : [];
    this.#showPour(step, this.tubes[i].length - before, now);
    return this.won ? 'won' : 'poured';
  }

  undo(now) { return this.steps.length > 0 && this.#rewind(this.steps.length - 1, now); }
  restart(now) { return this.steps.length > 0 && this.#rewind(0, now); }

  #rewind(keep, now) {
    this.#settle(now);
    if (this.won) return false;
    this.steps.length = keep;
    this.tubes = this.steps.reduce((t, s) => pour(t, s), this.#dealt);
    this.picked = this.hint = null;
    this.#plan = [];
    const last = this.moves.at(-1);
    if (last && !last.step && !last.fresh && last.start > now) last.after = this.tubes;
    else {
      const start = this.allDone(now);
      this.moves.push({ start, end: start + FLY_MS, after: this.tubes });
    }
    return true;
  }

  showHint() {
    if (this.won) return false;
    if (!this.#plan.length) this.#plan = solve(this.tubes) ?? [];
    if (!this.#plan.length) return false;
    this.hint = this.#plan[0];
    this.picked = null;
    return true;
  }

  #showPour(step, count, now) {
    let start = now;
    for (const m of this.moves) {
      const s = m.step;
      start = Math.max(start, !s || s.from === step.from || s.from === step.to ? m.end
        : s.to === step.from ? m.end - RETURN_MS + FALL_MS
        : s.to === step.to ? m.end - RETURN_MS : now);
    }
    this.moves.push({ start, end: start + TRAVEL_MS + flowMs(count) + RETURN_MS, after: this.tubes, step, count });
  }
}

// ---- Where everything is ----
export const TUBE_W = 60, TUBE_H = 172, LAYER_H = 38, WALL = 5, HEADROOM = 70, SHELF_PITCH = 200, BOARD_W = 380;
export const tubeX = t => 12 + 74 * (t % 5);
export const tubeY = t => HEADROOM + SHELF_PITCH * Math.floor(t / 5);
export const boardHeight = tubes => HEADROOM + SHELF_PITCH * Math.ceil(tubes / 5);
export const layerY = (tube, height) => tubeY(tube) + TUBE_H - WALL - LAYER_H * (height + 1);
export const unit = x => Math.min(1, Math.max(0, x));
export function ease(a, b, p) {
  const t = unit((p - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const since = (start, now) => Math.max(0, now - start);
export const total = view => view.amounts.reduce((a, b) => a + b, 0);

export function flightsBetween(before, after) {
  const moved = [];
  after.forEach((layers, t) => layers.forEach((layer, h) => {
    const tube = before.findIndex(b => b.includes(layer));
    const [t0, h0] = tube < 0 ? [t, CAP] : [tube, before[tube].indexOf(layer)];
    if (t0 !== t || h0 !== h) moved.push([layer, t0, h0]);
  }));
  return new Map(moved.map(([layer, tube, height], turn) => [layer, { tube, height, turn, of: moved.length }]));
}

/** How the board looks at `now`. */
export function picture(shown, moves, now) {
  let layout = shown, flights = new Map(), flown = 1;
  const arrived = new Map(), sources = new Map();
  for (const m of moves) {
    if (now >= m.end) { layout = m.after; continue; }
    const step = m.step;
    if (!step) {
      if (now < m.start) break;
      flights = flightsBetween(m.fresh ? [] : layout, m.after);
      flown = unit(since(m.start, now) / FLY_MS);
      layout = m.after;
      continue;
    }
    const flow = flowMs(m.count), t = since(m.start, now) - TRAVEL_MS;
    const sent = m.count * unit(t / flow), landed = m.count * unit((t - FALL_MS) / flow);
    if (!sources.has(step.from)) {
      const layers = layout[step.from];
      const amounts = layers.map((layer, h) => {
        const fromTop = layers.length - 1 - h;
        return Math.min(arrived.get(layer) ?? 1, fromTop < m.count ? 1 - unit(sent - fromTop) : 1);
      });
      sources.set(step.from, { layers, amounts, pouring: now >= m.start ? m : null });
    }
    layout = m.after;
    layout[step.to].slice(-m.count).forEach((layer, j) => arrived.set(layer, unit(landed - j)));
  }
  const tubes = layout.map((layers, t) => sources.get(t) ?? { layers, amounts: layers.map(l => arrived.get(l) ?? 1), pouring: null });
  return { tubes, flights, flown };
}

export function ownProgress(f, group) {
  const gap = Math.min(0.2, 1 / f.of);
  return unit(group * (1 + gap * (f.of - 1)) - gap * f.turn);
}

export function layerAt(f, tube, height, p) {
  const x0 = tubeX(f.tube) + WALL, y0 = layerY(f.tube, f.height), x1 = tubeX(tube) + WALL, y1 = layerY(tube, height);
  const over = Math.min(tubeY(f.tube), tubeY(tube)) - 44;
  return {
    x: x0 + (x1 - x0) * ease(0.25, 0.75, p),
    y: y0 + (over - y0) * ease(0, 0.4, p) + (y1 - over) * ease(0.6, 1, p),
  };
}

export function layerCurve(f, height, p) {
  const left = ease(0, 0.2, p), arrived = ease(0.8, 1, p), blob = 19 * left * (1 - arrived);
  return [blob, Math.max(blob, f.height === 0 ? 23 * (1 - left) : 0, height === 0 ? 23 * arrived : 0)];
}

// ---- Liquid in a tilted tube ----
export const FLOOR = 167, LIP_X = 25, LIP_Y = 4;
const inside = [{ x: -LIP_X, y: LIP_Y }, { x: LIP_X, y: LIP_Y }];
for (let i = 0; i <= 24; i++) {
  const a = Math.PI * i / 24;
  inside.push({ x: LIP_X * Math.cos(a), y: FLOOR - LIP_X + LIP_X * Math.sin(a) });
}
export const depth = (p, turn) => p.x * Math.sin(turn) + p.y * Math.cos(turn);

function cut(shape, turn, level, below) {
  const out = [];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length], da = depth(a, turn) - level, db = depth(b, turn) - level;
    const aIn = below ? da >= 0 : da <= 0, bIn = below ? db >= 0 : db <= 0;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  });
  return out;
}

export function area(shape) {
  let sum = 0;
  shape.forEach((a, i) => { const b = shape[(i + 1) % shape.length]; sum += a.x * b.y - b.x * a.y; });
  return Math.abs(sum) / 2;
}
export const volume = layers => area(cut(inside, 0, FLOOR - LAYER_H * layers, true));

export function levelOf(turn, layers) {
  if (Math.abs(turn) < 0.001) return FLOOR - LAYER_H * layers;
  const want = volume(layers), depths = inside.map(p => depth(p, turn));
  let top = Math.min(...depths), bottom = Math.max(...depths);
  for (let i = 0; i < 18; i++) {
    const mid = (top + bottom) / 2;
    if (area(cut(inside, turn, mid, true)) > want) top = mid; else bottom = mid;
  }
  return (top + bottom) / 2;
}
export const band = (turn, top, bottom) => cut(cut(inside, turn, top, true), turn, bottom, false);

export function spillTilt(layers) {
  const want = volume(layers);
  let low = 0, high = Math.PI / 2;
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2;
    if (area(cut(inside, mid, depth({ x: LIP_X, y: LIP_Y }, mid), true)) > want) low = mid; else high = mid;
  }
  return (low + high) / 2;
}

export const resting = (tube, side, lift) => ({ at: { x: tubeX(tube) + 30 + side * LIP_X, y: tubeY(tube) + LIP_Y - lift }, side, tilt: 0 });
export const pourSide = s => s.to % 5 > 2 || (s.to % 5 === 2 && s.from % 5 < 2) ? 1 : -1;
export const pourPoint = s => ({ x: tubeX(s.to) + 30 - pourSide(s) * 5, y: tubeY(s.to) - 14 });

export function pourPose(m, layers, now) {
  const side = pourSide(m.step), out = unit(since(m.start, now) / TRAVEL_MS), back = unit(since(m.end - RETURN_MS, now) / RETURN_MS);
  const home = resting(m.step.from, side, 0).at, over = pourPoint(m.step);
  const across = ease(0.1, 1, out) * (1 - ease(0, 0.9, back));
  const up = ease(0, 0.8, out) * (1 - ease(0.2, 1, back));
  const lean = ease(0.3, 1, out) * (1 - ease(0, 0.8, back));
  return { at: { x: home.x + (over.x - home.x) * across, y: home.y + (over.y - home.y) * up }, side, tilt: spillTilt(layers) * lean };
}

/** The stream's [top, bottom], or null when nothing falls. */
export function stream(m, surface, now) {
  const t = since(m.start, now) - TRAVEL_MS, head = unit(t / FALL_MS), tail = unit((t - flowMs(m.count)) / FALL_MS);
  if (head <= 0 || tail >= 1) return null;
  const lip = pourPoint(m.step).y, top = lip + (surface - lip) * tail * tail;
  return [top, Math.max(top, lip + (surface - lip) * head * head)];
}

// ---- What Fizzy does when a level is won ----
export const GRAB_MS = 450, DRINK_MS = 850, RUB_MS = 2100, AWAY_MS = 3750, PARTY_MS = 4100;
const HOLD = { x: 47, y: -150 }, MOUTH = { x: 16, y: -90 };
const between = (a, b, p) => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p });
const plus = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });

export function party(t, slot, tubes, from, fromSize) {
  const shelf = resting(slot, -1, 0).at, taking = { x: shelf.x - HOLD.x, y: shelf.y - HOLD.y };
  const stage = { x: 115, y: boardHeight(tubes) / 2 + 105 };
  if (t < GRAB_MS) {
    const p = ease(0, GRAB_MS, t);
    return { feet: plus(between(from, taking, p), { x: 0, y: -50 * Math.sin(Math.PI * p) }), size: fromSize + (1 - fromSize) * p, tube: null, layers: CAP, mood: 'happy' };
  }
  const bob = { x: 0, y: 4 * Math.sin(Math.max(0, t - DRINK_MS) / 250) };
  const feet = between(plus(between(taking, stage, ease(GRAB_MS, DRINK_MS, t)), bob), { x: from.x - 300, y: stage.y - 80 }, ease(AWAY_MS, PARTY_MS, t));
  const sip = DRINK_MS + 300, empty = RUB_MS - 250;
  const up = ease(DRINK_MS, sip, t) * (1 - ease(empty, RUB_MS, t));
  const layers = CAP * (1 - unit((t - sip) / (empty - sip)));
  return {
    feet, size: 1, layers, mood: t >= DRINK_MS && t < RUB_MS ? 'drink' : 'happy',
    tube: { at: plus(feet, between(HOLD, MOUTH, up)), side: -1, tilt: spillTilt(layers) * up },
  };
}

export const gripOn = ({ at, tilt }) => ({
  x: at.x + LIP_X * Math.cos(tilt) + 62 * Math.sin(tilt), y: at.y + 62 * Math.cos(tilt) - LIP_X * Math.sin(tilt),
});
