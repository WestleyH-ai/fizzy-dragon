// Port of the drawing half of Fizzy.kt: about 190 units tall with his feet at 0, 0.
const LIGHT = '#ffe58a', GOLD = '#f6b832', DARK = '#c07a17', BELLY = '#fff7dc', FIN = '#ef5f6e', HORN = '#fff0cf', INK = '#2a1838', INSIDE = '#6b1f3a', TONGUE = '#ff8fa0';
const { sin, PI } = Math;
const wing = new Path2D('M0,0C10,-34 34,-46 54,-42C48,-32 50,-24 56,-16C44,-18 38,-12 38,-2C28,-8 20,-4 14,8Z');
const tailTip = new Path2D('M0,-26C18,-12 18,4 0,8C-18,4 -18,-12 0,-26Z');
const ear = new Path2D('M48,-126C66,-140 78,-138 82,-132C76,-128 76,-122 78,-116C68,-116 58,-110 48,-108Z');
const horn = new Path2D('M20,-154C22,-176 34,-186 46,-188C42,-176 44,-164 42,-146Z');
const crest = new Path2D('M-13,-156C-10,-172 -4,-180 2,-184C4,-174 10,-166 13,-156Z');
const laugh = new Path2D('M-18,-99Q0,-94 18,-99Q15,-80 0,-80Q-15,-80 -18,-99Z');
const laughFang = new Path2D('M-13,-98L-6,-97L-10,-90Z');
const fang = new Path2D('M8,-91L15,-94L13,-85Z');

function shade(c, half) {
  const g = c.createLinearGradient(-half, 0, half, 0);
  g.addColorStop(0, LIGHT); g.addColorStop(.45, GOLD); g.addColorStop(1, DARK);
  return g;
}
function oval(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 2 * PI); c.fill();
}
function shape(c, path, color) { c.fillStyle = color; c.fill(path); }
function line(c, width, color, x0, y0, x1, y1, x2, y2) {
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = color; c.lineWidth = width;
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke();
}

/** Everything but his head and arms; s is the time in seconds. */
export function body(c, s) {
  const sway = sin(s * 5) * 7;
  line(c, 19, DARK, 20, -16, 86, 0, 88 + sway, -52);
  c.save(); c.translate(88 + sway, -56); shape(c, tailTip, FIN); c.restore();
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1); c.translate(34, -62); c.rotate((-10 + 24 * sin(s * 22)) * PI / 180);
    shape(c, wing, FIN);
    line(c, 5, DARK, 0, 0, 14, -34, 54, -42);
    line(c, 3, DARK, 4, -4, 26, -20, 54, -17);
    c.restore();
  }
  oval(c, 0, -42, 47, 45, shade(c, 47));
  oval(c, -2, -37, 31, 35, BELLY);
  for (const y of [-52, -38, -24]) line(c, 2.5, '#78463c33', -20, y, -2, y + 7, 17, y);
  for (const side of [-1, 1]) {
    oval(c, side * 27, -3, 20, 11, side < 0 ? GOLD : DARK);
    for (const toe of [-1, 0, 1]) oval(c, side * 27 + toe * 9, 2, 3.6, 4.6, HORN);
  }
}

export function arm(c, side, x, y) {
  line(c, 15, side < 0 ? GOLD : DARK, side * 37, -62, side * 46, (y - 62) / 2 + 4, x, y);
  oval(c, x, y, 9.5, 9, side < 0 ? LIGHT : GOLD);
}

export function head(c, mood, look) {
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1);
    shape(c, ear, FIN); shape(c, horn, HORN);
    line(c, 2.5, '#96643c59', 26, -164, 33, -160, 42, -163);
    c.restore();
  }
  shape(c, crest, FIN);
  oval(c, 0, -120, 58, 48, shade(c, 58));
  c.save(); c.translate(-24, -150); c.rotate(-26 * PI / 180); oval(c, 0, 0, 17, 7, '#ffffff4d'); c.restore();
  oval(c, 0, -101, 40, 24, LIGHT);
  for (const side of [-1, 1]) {
    oval(c, side * 9, -113, 3.4, 2.6, DARK);
    oval(c, side * 43, -107, 9, 6, '#ff5a6e61');
    eye(c, mood, look, side);
  }
  if (mood === 'smug' || mood === 'blink') {
    line(c, 4, INK, -15, -93, 4, -83, 22, -99);
    shape(c, fang, HORN);
  } else if (mood === 'idea' || mood === 'happy') {
    shape(c, laugh, INSIDE); oval(c, 0, -84, 8, 4, TONGUE); shape(c, laughFang, HORN);
  } else if (mood === 'worry') {
    line(c, 4, INK, -15, -90, -8, -98, 0, -91);
    line(c, 4, INK, 0, -91, 8, -84, 15, -92);
  } else oval(c, 12, -92, 10, 9, INSIDE);
}

function eye(c, mood, look, side) {
  const x = side * 23, y = -134;
  if (mood === 'happy' || mood === 'drink') return line(c, 5, INK, x - 11, y + 4, x, y - 10, x + 11, y + 4);
  if (mood === 'blink') return line(c, 5, INK, x - 11, y + 2, x, y + 6, x + 11, y + 2);
  const lx = look * 6, ly = mood === 'idea' ? -4 : 4;
  oval(c, x, y, 14, 17, '#fff');
  oval(c, x + lx, y + ly, 8.5, 11, INK);
  oval(c, x + lx - 3, y + ly - 4, 3.3, 3.8, '#fff');
  if (mood === 'worry') line(c, 5, DARK, x - side * 9, y - 24, x, y - 20, x + side * 11, y - 16);
  else if (mood === 'idea') line(c, 5, DARK, x - 11, y - 22, x, y - 30, x + 11, y - 22);
  else {
    const low = side > 0 ? 4 : 0;
    c.save();
    c.beginPath(); c.ellipse(x, y, 15, 18, 0, 0, 2 * PI); c.clip();
    c.fillStyle = GOLD; c.fillRect(x - 16, y - 20, 32, 10 + low);
    c.restore();
    line(c, 3.5, DARK, x - 13, y - 9 + low, x, y - 9 + low, x + 13, y - 9 + low);
  }
}

/** Fizz in `color` rising from his mouth. */
export function fizz(c, color, s) {
  c.save();
  for (let i = 0; i < 9; i++) {
    const p = (s * .8 + i / 9) % 1, r = 3 + p * (4 + i % 4 * 2);
    const x = -14 - p * (76 + 22 * sin(i * 5)), y = -88 - p * (40 + 34 * sin(i * 3.7));
    c.globalAlpha = 1 - p * p;
    oval(c, x, y, r, r, color);
    c.globalAlpha = (1 - p * p) * .78;
    oval(c, x - r * .3, y - r * .35, r * .28, r * .28, '#fff');
  }
  c.restore();
}
