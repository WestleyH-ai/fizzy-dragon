// Port of BoardView.kt. The shelves and Fizzy's party have a canvas each, so the shelves can fade as one.
import * as L from './logic.js';
import * as fizzy from './fizzy.js';
const { LIP_X, LIP_Y, FLOOR, LAYER_H, BOARD_W, hue, ease, unit } = L;
const { sin, cos, abs, min, max, PI } = Math;

const PALETTE = ['#e5484d', '#3e8ef7', '#46c46a', '#f5c542', '#9b5de5', '#f78c3b', '#35c9c9', '#f27bb5'];
const NAMES = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'teal', 'pink'];
/** The lines of each color's symbol, as x0, y0, x1, y1 from -1 to 1. */
const SYMBOLS = [
  [0, -1, 1, .8, 1, .8, -1, .8, -1, .8, 0, -1],
  [-.8, -.8, .8, -.8, .8, -.8, .8, .8, .8, .8, -.8, .8, -.8, .8, -.8, -.8],
  [0, -1, 0, 1, -1, 0, 1, 0],
  [0, -1, 1, 0, 1, 0, 0, 1, 0, 1, -1, 0, -1, 0, 0, -1],
  [-.8, -.8, .8, .8, .8, -.8, -.8, .8],
  [-.9, -.5, .9, -.5, -.9, .5, .9, .5],
  [-.9, -.5, 0, .6, 0, .6, .9, -.5],
  [0, -.9, 0, .9],
];
const BLINK_EVERY_MS = 4000, BLINK_MS = 150;
const blinking = now => now % BLINK_EVERY_MS >= BLINK_EVERY_MS - BLINK_MS;

function mix(color, other, t) {
  const part = i => {
    const x = parseInt(color.slice(i, i + 2), 16);
    return Math.trunc(x + (other - x) * t);
  };
  return `rgb(${part(1)},${part(3)},${part(5)})`;
}
const white = a => `rgba(255,255,255,${a})`;

export class Board {
  game = null;
  symbols = false;
  /** How many pours were made when the player learned there is no way to finish. */
  stuckAt = null;
  #partyAt = null;
  #dealtAt = 0;
  #happyUntil = 0;
  #calm = matchMedia('(prefers-reduced-motion: reduce)');
  #lifts = Array(10).fill(0);
  #corks = Array(10).fill(0);
  #last = 0;
  #frame = 0;
  #timer = 0;
  #touched = -Infinity;

  constructor(area, shelves, front, onTap) {
    this.area = area;
    this.canvases = [shelves, front];
    [this.c, this.f] = this.canvases.map(x => x.getContext('2d'));
    this.onTap = onTap;
    const gradient = (x0, y0, x1, y1, a, b) => {
      const g = this.c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, a); g.addColorStop(1, b);
      return g;
    };
    this.liquids = PALETTE.map(p => gradient(-LIP_X, 0, LIP_X, 0, mix(p, 255, .18), mix(p, 0, .28)));
    this.wood = gradient(0, 0, 0, 9, '#8a5a35', '#4e3020');
    this.corkShade = gradient(9, 0, 51, 0, '#d9a86c', '#9a6a3a');
    // On touch rather than release, so quick taps feel immediate.
    area.addEventListener('pointerdown', e => this.#touch(e));
    new ResizeObserver(() => this.refresh()).observe(area);
    addEventListener('resize', () => this.refresh());
  }

  play(game) {
    this.game = game;
    this.#lifts.fill(0); this.#corks.fill(0);
    this.#partyAt = this.stuckAt = null;
    this.#dealtAt = performance.now();
    // Buttons for screen readers and keyboards; fingers are handled by #touch.
    this.area.replaceChildren(...game.tubes.map((_, i) => {
      const b = document.createElement('button');
      b.onclick = () => { if (performance.now() - this.#touched > 1000) this.onTap(i); };
      return b;
    }));
    this.refresh();
  }
  celebrate(time) { this.#partyAt = time; this.#wake(); }
  canSkip() {
    const ms = performance.now() - this.#partyAt;
    return this.#partyAt !== null && ms >= L.GRAB_MS && ms < L.PARTY_MS;
  }
  endParty() { this.#partyAt = performance.now() - L.PARTY_MS; this.#wake(); }
  cheer() { this.#happyUntil = performance.now() + 900; this.#wake(); }

  /** Draws again after the game or the screen changed. */
  refresh() {
    if (!this.game) return;
    const r = this.area.getBoundingClientRect(), dpr = devicePixelRatio || 1;
    for (const x of this.canvases) {
      const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
      if (x.width !== w || x.height !== h) { x.width = w; x.height = h; }
    }
    const tall = L.boardHeight(this.game.tubes.length) + 14;
    this.dpr = dpr;
    this.scale = max(.01, min(r.width / (BOARD_W + 20), r.height / tall));
    this.left = (r.width - BOARD_W * this.scale) / 2;
    this.top = (r.height - tall * this.scale) / 2;
    this.rect = r;
    [...this.area.children].forEach((b, i) => {
      const tube = this.game.tubes[i], s = this.scale;
      b.style.cssText = `left:${this.left + L.tubeX(i) * s}px;top:${this.top + L.tubeY(i) * s}px;width:${L.TUBE_W * s}px;height:${L.TUBE_H * s}px`;
      b.setAttribute('aria-label', tube.length ? `Tube ${i + 1}, bottom to top: ${tube.map(l => NAMES[hue(l)]).join(', ')}` : `Tube ${i + 1}, empty`);
      b.setAttribute('aria-pressed', this.game.picked === i);
    });
    this.#last = performance.now();
    this.#wake();
  }

  #wake() {
    clearTimeout(this.#timer);
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(() => this.#draw());
  }

  #touch(e) {
    this.#touched = performance.now();
    if (!this.game) return;
    if (this.game.won) return this.onTap(0);
    const x = (e.clientX - this.rect.left - this.left) / this.scale, y = (e.clientY - this.rect.top - this.top) / this.scale;
    const tube = this.game.tubes.findIndex((_, i) => abs(x - L.tubeX(i) - 30) <= 37 && y >= L.tubeY(i) - 14 && y < L.tubeY(i) + L.SHELF_PITCH - 14);
    const at = this.#peekAt();
    if (tube >= 0) this.onTap(tube);
    else if (Math.hypot(x - at.x, y - at.y) < 75 * this.#peekSize()) this.cheer();
  }

  /** Moves values[i] smoothly towards target and returns whether it is still on its way. */
  #approach(values, i, target, ms, speed) {
    values[i] += (target - values[i]) * (1 - Math.exp(-ms / speed));
    if (abs(target - values[i]) < .004) values[i] = target;
    return values[i] !== target;
  }

  #draw() {
    const g = this.game, c = this.c, now = performance.now(), calm = this.#calm.matches;
    const ms = min(50, now - this.#last);
    this.#last = now;
    const pic = L.picture(g.shown, g.moves, now), done = g.allDone(now) <= now;
    const hint = done ? g.hint : null;
    let moving = !done || hint !== null;

    const partyMs = this.#partyAt !== null && now >= this.#partyAt ? now - this.#partyAt : null;
    const lastTube = g.steps.at(-1)?.to;
    let party = null;
    if (partyMs !== null) {
      const from = this.#peekAt(), size = this.#peekSize();
      from.y += 120 * size;
      // Without animations he is simply there, with the empty tube.
      party = L.party(calm && partyMs < L.PARTY_MS ? L.RUB_MS : partyMs, lastTube, g.tubes.length, from, size);
      moving ||= partyMs < L.PARTY_MS && !calm;
    }
    const taken = party?.tube ? lastTube : null;

    for (const x of [c, this.f]) {
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, this.canvases[0].width, this.canvases[0].height);
      x.scale(this.dpr, this.dpr);
      x.translate(this.rect.left + this.left, this.rect.top + this.top);
      x.scale(this.scale, this.scale);
      x.lineCap = x.lineJoin = 'round';
    }
    // The shelves fade behind him, so the empty tube he holds does not look full.
    this.canvases[0].style.opacity = partyMs === null ? 1 : 1 - .7 * (calm ? 1 : ease(0, L.DRINK_MS, partyMs));
    if (partyMs === null) moving = this.#drawPeek(g, now, hint, calm) || moving;

    for (let row = 0; row < g.tubes.length / 5; row++) {
      c.save(); c.translate(0, L.tubeY(row * 5) + L.TUBE_H);
      c.fillStyle = this.wood; this.#round(c, 0, 0, BOARD_W, 9, 3);
      c.restore();
    }
    // Layers in the air are drawn on their own; the tubes hold the rest.
    const still = pic.tubes.map(t => {
      const keep = t.layers.map((_, i) => i).filter(i => !pic.flights.has(t.layers[i]));
      return { layers: keep.map(i => t.layers[i]), amounts: keep.map(i => t.amounts[i]), pouring: t.pouring };
    });
    pic.tubes.forEach((view, t) => view.layers.forEach((layer, h) => {
      const f = pic.flights.get(layer);
      if (f) this.#drawFlying(c, layer, f, t, h, L.ownProgress(f, pic.flown));
    }));
    still.forEach((view, t) => {
      if (t === taken) return;
      const picked = g.picked === t;
      moving = this.#approach(this.#lifts, t, picked ? 1 : 0, ms, 45) || moving;
      const sealed = L.isDone(view.layers) && L.total(view) > 3.999 && !view.pouring;
      moving = this.#approach(this.#corks, t, sealed ? 1 : 0, ms, 90) || moving;
      const cork = this.#corks[t];
      if (cork > .01) {
        c.save(); c.translate(L.tubeX(t), L.tubeY(t) - 18 - 24 * (1 - cork));
        c.globalAlpha = cork; c.fillStyle = this.corkShade; this.#round(c, 9, 0, 42, 22, 4);
        c.restore();
      }
      if (!view.pouring) this.#drawTube(c, view, L.resting(t, 1, 10 * this.#lifts[t]), picked);
    });
    if (hint) this.#drawHint(c, hint, now);
    // Pouring tubes go in front of everything else.
    for (const view of still) {
      const m = view.pouring;
      if (!m) continue;
      const to = m.step.to, s = L.stream(m, L.tubeY(to) + FLOOR - LAYER_H * L.total(pic.tubes[to]), now);
      if (s) {
        const lip = L.pourPoint(m.step), side = L.pourSide(m.step), color = mix(PALETTE[hue(m.after[to].at(-1))], 255, .08);
        this.#line(c, color, 7, lip.x + side * 3, s[0], lip.x + side * 3, s[1]);
        if (s[0] <= lip.y) this.#line(c, color, 7, lip.x - side * 3, lip.y - 1, lip.x + side * 3, lip.y + 3);
      }
      this.#drawTube(c, view, L.pourPose(m, L.total(view), now), false);
    }
    if (party && partyMs < L.PARTY_MS) this.#drawParty(this.f, g, party, calm ? 0 : partyMs / 1000, calm);

    if (moving) this.#wake();
    else if (this.#partyAt > now) this.#timer = setTimeout(() => this.#wake(), this.#partyAt - now);
    // The next blink. Drawing only then saves the battery.
    else if (!calm && partyMs === null) this.#timer = setTimeout(() => this.#wake(), blinking(now) ? BLINK_MS : BLINK_EVERY_MS - BLINK_MS - now % BLINK_EVERY_MS);
  }

  #peekSize() { return min(.9, max(.55, (this.top / this.scale + L.HEADROOM) / 170)); }
  #peekAt() {
    const size = this.#peekSize();
    return { x: (-this.left - this.rect.left) / this.scale + 24 * size, y: L.HEADROOM - 14 - 50 * size - this.top / this.scale * .25 };
  }

  /** Fizzy hiding at the side while the player thinks. Returns whether he is moving. */
  #drawPeek(g, now, hint, calm) {
    const c = this.c, size = this.#peekSize(), at = this.#peekAt();
    const mood = now < this.#happyUntil ? 'happy' : this.stuckAt === g.steps.length ? 'worry' : hint ? 'idea' : blinking(now) && !calm ? 'blink' : 'smug';
    const out = calm ? 1 : ease(300, 850, now - this.#dealtAt);
    // His eyes follow the tube being poured into.
    const m = g.moves.findLast(m => m.step && now >= m.start && now < m.end);
    const laughing = mood === 'happy' && !calm;
    c.save();
    c.translate(at.x - 120 * (1 - out), at.y); c.scale(size, size);
    c.rotate((16 + (laughing ? 5 * sin(now / 45) : 0)) * PI / 180); c.translate(0, 120);
    fizzy.head(c, mood, m ? L.tubeX(m.step.to) / BOARD_W : .35);
    c.restore();
    return out < 1 || laughing;
  }

  #drawParty(c, g, p, s, calm) {
    const layers = g.tubes[g.steps.at(-1).to], rubbing = p.mood === 'happy' && p.layers === 0;
    c.save();
    c.translate(p.feet.x, p.feet.y); c.scale(p.size, p.size);
    fizzy.body(c, s);
    fizzy.head(c, p.mood, 0);
    if (rubbing) fizzy.arm(c, -1, -8 + 13 * cos(s * 9), -38 + 9 * sin(s * 9));
    else if (!p.tube) fizzy.arm(c, -1, -62, -92);
    else fizzy.arm(c, -1, -33, -36);
    if (!p.tube) fizzy.arm(c, 1, 66, -84);
    if (rubbing && !calm) fizzy.fizz(c, PALETTE[hue(layers[0])], s);
    c.restore();
    if (p.tube) {
      this.#drawTube(c, { layers, amounts: layers.map((_, i) => unit(p.layers - i)) }, p.tube, false);
      const hand = L.gripOn(p.tube);
      c.save(); c.translate(p.feet.x, p.feet.y);
      fizzy.arm(c, 1, hand.x - p.feet.x, hand.y - p.feet.y);
      c.restore();
    }
    if (rubbing) this.#drawSpeech(c, p.feet, g.level);
  }

  #drawSpeech(c, feet, level) {
    const x = feet.x + 75, y = feet.y - 232;
    c.fillStyle = '#f4efff';
    this.#round(c, x - 142, y - 34, 284, 64, 18);
    c.beginPath(); c.moveTo(feet.x + 14, y + 28); c.lineTo(feet.x + 18, y + 50); c.lineTo(feet.x + 38, y + 28); c.fill();
    c.fillStyle = '#2a1f55'; c.textAlign = 'center';
    c.font = '17px system-ui, sans-serif'; c.fillText('Mmm, tasty!', x, y - 9);
    c.font = 'bold 20px system-ui, sans-serif'; c.fillText(L.potionName(level), x, y + 16, 270);
  }

  #round(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
  #line(c, color, width, x0, y0, x1, y1) {
    c.strokeStyle = color; c.lineWidth = width;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  }

  #drawFlying(c, layer, f, tube, height, p) {
    const at = L.layerAt(f, tube, height, p), [above, below] = L.layerCurve(f, height, p), slim = above * .25;
    c.save(); c.translate(at.x + LIP_X, at.y);
    c.fillStyle = this.liquids[hue(layer)];
    this.#round(c, -LIP_X + slim, 0, 2 * (LIP_X - slim), height > 0 ? LAYER_H + 1 : LAYER_H, [above, above, below, below]);
    c.restore();
  }

  #drawTube(c, t, pose, picked) {
    const turn = pose.side * pose.tilt;
    c.save();
    c.translate(pose.at.x, pose.at.y); c.rotate(turn); c.translate(-pose.side * LIP_X, -LIP_Y);
    this.#glass(c, LIP_X, LIP_Y, FLOOR);
    c.fillStyle = white(.06); c.fill();
    // Neighbours of one color are drawn as one body of liquid.
    let from = 0, sum = 0;
    t.layers.forEach((layer, h) => {
      sum += t.amounts[h];
      const next = t.layers[h + 1];
      if (next !== undefined && hue(next) === hue(layer)) return;
      if (sum - from > .004) {
        const top = L.levelOf(turn, sum), covered = next !== undefined && t.amounts[h + 1] > .02;
        // Reaches a little under the next color, so no seam shows between them.
        const body = L.band(turn, covered ? top - 1 : top, from > 0 ? L.levelOf(turn, from) : 1000);
        c.beginPath();
        for (const p of body) c.lineTo(p.x, p.y);
        c.fillStyle = this.liquids[hue(layer)]; c.fill();
        if (!covered) this.#drawSurface(c, body, turn, top, PALETTE[hue(layer)]);
      }
      from = sum;
    });
    if (this.symbols && pose.tilt < .4) this.#drawSymbols(c, t, 1 - pose.tilt / .4);
    this.#line(c, white(.32), 6, -17, 26, -17, 134);
    this.#line(c, white(.14), 3, 18.5, 36, 18.5, 102);
    this.#glass(c, 29, 0, 171);
    c.strokeStyle = picked ? '#fff' : '#8f8fa8'; c.lineWidth = picked ? 3 : 2; c.stroke();
    this.#line(c, picked ? '#fff' : '#a7abc4', 8, -30, 0, 30, 0);
    c.restore();
  }

  #glass(c, half, top, bottom) {
    c.beginPath(); c.moveTo(-half, top); c.lineTo(-half, bottom - half);
    c.arc(0, bottom - half, half, PI, 0, true); c.lineTo(half, top);
  }

  #drawSurface(c, body, turn, level, color) {
    const edge = body.filter(p => abs(L.depth(p, turn) - level) < .05);
    if (edge.length < 2) return;
    const a = edge[0], b = edge.at(-1), long = Math.hypot(b.x - a.x, b.y - a.y);
    if (long < 8) return;
    const dx = (b.x - a.x) * 3 / long, dy = (b.y - a.y) * 3 / long;
    this.#line(c, mix(color, 255, .45), 6, a.x + dx, a.y + dy, b.x - dx, b.y - dy);
  }

  #drawSymbols(c, t, alpha) {
    let up = 0;
    t.layers.forEach((layer, h) => {
      const y = FLOOR - LAYER_H * (up + t.amounts[h] / 2), s = SYMBOLS[hue(layer)];
      up += t.amounts[h];
      if (t.amounts[h] < .9) return;
      c.save(); c.globalAlpha = alpha; c.translate(0, y); c.scale(8, 8);
      for (let i = 0; i < s.length; i += 4) this.#line(c, mix(PALETTE[hue(layer)], 0, .7), 2.5 / 8, ...s.slice(i, i + 4));
      c.restore();
    });
  }

  /** A glow around the tube to pour, and an arrow bobbing over the one to pour it into. */
  #drawHint(c, s, now) {
    const pulse = (1 + sin(now / 180)) / 2, glow = '#ffe27a';
    c.save(); c.translate(L.tubeX(s.from) + 30, L.tubeY(s.from) - 10 * this.#lifts[s.from]);
    this.#glass(c, 32, -3, 175);
    c.globalAlpha = (120 + 135 * pulse) / 255; c.strokeStyle = glow; c.lineWidth = 4; c.stroke();
    c.restore();
    c.save(); c.translate(L.tubeX(s.to) + 30, L.tubeY(s.to) - 16 - 8 * pulse);
    this.#line(c, glow, 6, 0, -28, 0, 0); this.#line(c, glow, 6, -10, -10, 0, 0); this.#line(c, glow, 6, 10, -10, 0, 0);
    c.restore();
  }
}
