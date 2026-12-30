// The bench press of the weight room, on the campus walk: hold to raise the bar, let go and it comes down. The rules are in
// shared/benchpress.js. The set is played here at once; the server gets the moments of each push and has the last word on the count.
import * as THREE from '/vendor/three.module.js';
import { LIFT, benchNear, findBenches, newSet, stepSet } from '/shared/benchpress.js';

const $ = (id) => document.getElementById(id);
const KEY = 'desupelec.benchpress'; // the best set of this browser
const RACK = [9.5, 39];             // the bar, along the bench and above the floor: as drawn in objects/weights.js
const HANDS = -0.5, CHEST = 29, ARMS = 43.5; // in the hands: along the bench, and its lowest and highest places
const EYE = [-66, -68, 62], LOOK = [-2, 0, 22]; // the camera, from the middle of the bench
const AGAIN = 700;                  // ms after a set before a push starts another: one was still pushing

export class BenchPress {
  // game: { send(message), audio, toast(text) }
  constructor(game) {
    Object.assign(this, { game, mine: null, others: new Map() });
    this.setMap([]);
    this.best = 0;
    try { this.best = Math.max(0, Math.floor(Number(localStorage.getItem(KEY)))) || 0; } catch { /* storage unavailable */ }
    const button = $('pressPush');
    button.addEventListener('pointerdown', (e) => { e.preventDefault(); button.setPointerCapture(e.pointerId); game.audio.init(); this.push(true); });
    for (const type of ['pointerup', 'pointercancel']) button.addEventListener(type, () => this.push(false));
    $('pressUp').addEventListener('click', () => this.getUp());
  }

  setMap(entities) {
    this.benches = findBenches(entities);
    this.bars = this.benches.map(() => ({ held: 0, h: 1, at: RACK, offset: new THREE.Vector3() }));
    this.stop();
  }

  get on() { return !!this.mine; }

  // Nobody lies down any more, for this page: another map, or no connection.
  stop() { this.mine = null; this.others.clear(); this.show(); }

  // The free bench in front of someone, by index, or -1.
  near(origin, yaw) {
    const i = benchNear(this.benches, origin);
    if (i < 0 || [...this.others.values()].some((o) => o.bench === i)) return -1;
    const { at } = this.benches[i], dx = at[0] - origin[0], dy = at[1] - origin[1], a = yaw * Math.PI / 180;
    return Math.cos(a) * dx + Math.sin(a) * dy > 0.4 * Math.hypot(dx, dy) ? i : -1;
  }

  lieDown(bench) { this.game.send({ t: 'lift', b: bench }); }

  getUp() {
    if (!this.mine) return;
    this.game.send({ t: 'lift', up: 1 });
    this.mine = null;
    this.show();
  }

  push(on) {
    const m = this.mine, now = performance.now();
    if (!m || m.set.push === on) return;
    if (m.set.over) {
      m.set.push = on;
      if (on && now - m.ended > AGAIN && !m.asked) { m.asked = true; this.lieDown(m.bench); }
      return;
    }
    this.play(now);
    m.set.push = on;
    this.game.send({ t: 'lift', k: m.set.ticks, on: Number(on) });
  }

  // Something the server tells this player only.
  hear(ev) {
    if (ev.up) { this.mine = null; this.show(); }
    else if (ev.ok === 0) this.game.toast('Ce banc est déjà pris.');
    else if (ev.ok) {
      this.mine = { bench: ev.b, set: newSet(), start: performance.now(), ended: 0, asked: false, record: false };
      this.show();
    } else if (this.mine) {
      const s = this.mine.set;
      if (!s.over) this.finish();
      Object.assign(s, { over: true, reps: ev.reps });
      if (ev.reps > this.best) {
        this.best = ev.reps;
        this.mine.record = true;
        try { localStorage.setItem(KEY, this.best); } catch { /* kept until the page closes */ }
      }
    }
  }

  // Who lies where, in each snapshot. me: the player of this page
  news(lifts, me) {
    const seen = new Set();
    for (const [id, bench, h, reps, energy, lifting] of lifts) {
      if (id === me) continue;
      seen.add(id);
      const before = this.others.get(id);
      if (before && reps > before.reps) this.game.audio.lift('rep', this.benches[bench].at);
      this.others.set(id, { bench, h, reps, energy, lifting: !!lifting });
    }
    for (const id of this.others.keys()) if (!seen.has(id)) this.others.delete(id);
  }

  play(now) {
    const { set, start } = this.mine, to = Math.floor((now - start) * 64 / 1000);
    while (set.ticks < to && !set.over) {
      const what = stepSet(set);
      if (what === 'over') this.finish();
      else if (what) this.game.audio.lift(what, null);
    }
  }

  finish() {
    this.mine.ended = performance.now();
    this.game.audio.lift('over', null);
  }

  // Every frame. Returns how far each bar is from its rack, in the space of the picture.
  update(now, dt) {
    if (this.mine) { this.play(now); this.hud(); }
    this.bars.forEach((bar, i) => {
      const own = this.mine?.bench === i ? this.mine.set : null, other = own ? null : [...this.others.values()].find((o) => o.bench === i);
      const lifting = own ? own.begun && !own.over : !!other?.lifting, h = (own ?? other)?.h ?? 1, energy = (own ?? other)?.energy ?? 100;
      bar.held += ((lifting ? 1 : 0) - bar.held) * (1 - Math.exp(-dt * 9));
      if (lifting) bar.h = own ? h : bar.h + (h - bar.h) * (1 - Math.exp(-dt * 25)); // the others come 32 times a second
      const shake = lifting ? Math.max(0, 1 - energy / 45) * 0.35 * Math.sin(now * 0.055) : 0;
      const z = CHEST + (ARMS - CHEST) * bar.h + shake;
      bar.at = [RACK[0] + (HANDS - RACK[0]) * bar.held, RACK[1] + (z - RACK[1]) * bar.held];
      const along = bar.at[0] - RACK[0], a = this.benches[i].yaw * Math.PI / 180;
      bar.offset.set(Math.cos(a) * along, bar.at[1] - RACK[1], -Math.sin(a) * along);
    });
    return this.bars.map((b) => b.offset);
  }

  // Lays the body of a player on their bench, if they are on one. Returns where it is, or null.
  lay(model, id, dt) {
    const bench = id === null ? this.mine?.bench : this.others.get(id)?.bench;
    if (bench === undefined) return null;
    const { at: [x, y, z], yaw } = this.benches[bench];
    model.root.position.set(x, z, -y);
    model.root.rotation.y = yaw * Math.PI / 180;
    model.lie(this.bars[bench].at, dt);
    return [x, y, z];
  }

  // Where the camera is, and what it looks at.
  view() {
    const { at, yaw } = this.benches[this.mine.bench], a = yaw * Math.PI / 180;
    return [EYE, LOOK].map(([x, y, z]) => [at[0] + Math.cos(a) * x - Math.sin(a) * y, at[1] + Math.sin(a) * x + Math.cos(a) * y, at[2] + z]);
  }

  show() {
    $('press').classList.toggle('hidden', !this.mine);
    document.documentElement.classList.toggle('lifting', !!this.mine);
  }

  hud() {
    const { set: s, record } = this.mine, touch = document.documentElement.classList.contains('touch');
    const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    text('pressReps', String(s.reps));
    text('pressUnit', s.reps > 1 ? 'répétitions' : 'répétition');
    text('pressBest', this.best ? `Record : ${this.best}` : '');
    const tired = s.still > LIFT.rest;
    $('press').classList.toggle('losing', !s.over && (tired || (s.begun && s.h === 0)));
    $('pressEnergy').style.width = s.energy + '%';
    $('pressBar').style.bottom = s.h * 100 + '%';
    $('pressLow').style.height = LIFT.low * 100 + '%';
    const push = touch ? 'le bouton' : 'Espace';
    text('pressHint', s.over ? (record ? 'Nouveau record ! ' : 'Plus d’énergie. ') + `Appuie sur ${push} pour recommencer`
      : !s.begun ? `Maintiens ${push} pour soulever la barre, relâche pour la laisser descendre`
        : s.h === 0 ? 'La barre est sur ta poitrine : pousse !'
          : tired ? 'Bras tendus trop longtemps : tu perds de l’énergie !'
            : s.reps ? '' : s.low ? `Appuie sur ${push} avant qu’elle touche la poitrine` : 'Relâche : elle doit descendre dans la zone verte');
    text('pressPush', s.over ? 'Recommencer' : 'Pousser');
  }
}
