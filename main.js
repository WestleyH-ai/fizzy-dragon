// Port of MainActivity.kt without ads, shop and lives: undos, hints and restarts are free.
import * as L from './logic.js';
import { Board } from './board.js';

const KEY = 'fizzy-dragon', $ = id => document.getElementById(id);
const HOW_TO = 'Tap a tube, then tap where to pour it.';
let profile = { level: 1, steps: [], sound: true, symbols: false };
try { profile = { ...profile, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* unreadable: start over */ }
const save = change => {
  Object.assign(profile, change);
  try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* private browsing: play without saving */ }
};
navigator.storage?.persist?.();

// ---- Sound ----
const audio = new AudioContext(), sounds = {};
for (const name of ['pour1', 'pour2', 'pour3', 'pour4', 'cork', 'win']) {
  fetch(`${name}.wav`).then(r => r.arrayBuffer()).then(b => audio.decodeAudioData(b)).then(b => { sounds[name] = b; }).catch(console.warn);
}
// iPhones keep sound off until a touch, and again after a call or a switch to another app.
for (const type of ['pointerdown', 'pointerup', 'click']) {
  addEventListener(type, () => { if (audio.state !== 'running') audio.resume().catch(() => {}); }, true);
}
function sound(name) {
  if (!profile.sound || !sounds[name] || audio.state !== 'running') return;
  const s = audio.createBufferSource();
  s.buffer = sounds[name];
  s.connect(audio.destination);
  s.start();
}

// ---- Playing ----
let game, later = [];
const say = text => { $('message').textContent = text; };
const at = (time, run) => later.push(setTimeout(run, time - performance.now()));
const board = new Board($('board'), $('shelves'), $('front'), tapped);
board.symbols = profile.symbols;

function play() {
  later = [];
  game = new L.Game(profile.level, profile.steps, performance.now());
  $('level').textContent = `Level ${game.level}`;
  say(HOW_TO);
  board.play(game);
}

function finished() {
  later.forEach(clearTimeout);
  board.endParty();
  play();
}

function tapped(tube) {
  if (game.won) {
    // A tap cuts the celebration short.
    if (board.canSkip()) finished();
    return;
  }
  const now = performance.now(), hadHint = game.hint !== null, result = game.tap(tube, now);
  board.refresh();
  if (result === 'nothing') return;
  if (hadHint) say(HOW_TO);
  const m = game.moves.at(-1);
  at(m.start + L.TRAVEL_MS, () => sound(`pour${m.count}`));
  if (L.isDone(m.after[m.step.to])) at(m.end, () => { sound('cork'); board.cheer(); });
  if (result === 'poured') return save({ steps: game.steps });
  // Saved at once, so closing the game during the celebration loses nothing.
  save({ level: profile.level + 1, steps: [] });
  const end = game.allDone(now);
  board.celebrate(end);
  at(end + L.GRAB_MS, () => sound('cork'));
  at(end + L.DRINK_MS + 300, () => sound('pour4'));
  at(end + L.RUB_MS, () => { say(`You brewed the ${L.potionName(game.level)}!`); sound('win'); });
  at(end + L.PARTY_MS, finished);
}

function rewound(done) {
  if (!done) return;
  save({ steps: game.steps });
  say(HOW_TO);
  board.refresh();
}
$('undo').onclick = () => rewound(game.undo(performance.now()));
$('restart').onclick = () => { if (!game.won && game.steps.length) $('confirm').showModal(); };
$('confirm').onclose = () => { if ($('confirm').returnValue === 'yes') rewound(game.restart(performance.now())); $('confirm').returnValue = ''; };
$('hint').onclick = () => {
  if (game.won || game.hint) return;
  if (game.showHint()) say(`Pour tube ${game.hint.from + 1} (glowing) into tube ${game.hint.to + 1} (arrow).`);
  else {
    say("This can't be finished from here. Undo or restart.");
    board.stuckAt = game.steps.length;
  }
  board.refresh();
};

// ---- Settings ----
$('open-settings').onclick = () => $('settings').showModal();
$('sound').checked = profile.sound;
$('symbols').checked = profile.symbols;
$('sound').onchange = e => save({ sound: e.target.checked });
$('symbols').onchange = e => { save({ symbols: e.target.checked }); board.symbols = e.target.checked; board.refresh(); };

// The Home Screen app keeps its own progress, so say so before anyone plays far in Safari.
$('install').hidden = !(navigator.standalone === false && /iPhone|iPad|Macintosh/.test(navigator.userAgent));
navigator.serviceWorker?.register('sw.js').catch(console.warn);
play();
