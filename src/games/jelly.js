// Jelly Gates: drag each jelly to the gate of its colour before the clock runs out.
// Rules in jelly/logic.js; levels (all proven solvable) from src/data/jelly-levels.json
// (scripts/make-jelly-levels.mjs).
import { ac, buzz, click, tone } from '../lib/sound.js';
import { progress, loadSave, writeSave } from '../lib/progress.js';
import { panel, levelPicker, starsHTML, pills } from '../lib/ui.js';
import { confetti, floater, shake } from '../lib/fx.js';
import { makeState, reachable, occupancy, gateFor, passGate, locked, won, absCells, DIRS, freeAt, group, groupCells, moveGroup, groupLocked, groupGate, remove } from './jelly/logic.js';

const INK = '#1A1238';
const HUE = { red: '#FF5A6E', blue: '#4DA6FF', yellow: '#FFD23F', green: '#4FD67A', purple: '#A77BFF', orange: '#FF9A3C' };
const ICONS = { // our booster icons, drawn (emoji look different on every phone)
  freeze: '<svg viewBox="0 0 40 40"><g stroke="#0D0920" stroke-width="7" stroke-linecap="round"><path d="M20 4v32M6 12l28 16M6 28l28-16"/></g><g stroke="#BFEFFF" stroke-width="3.6" stroke-linecap="round"><path d="M20 4v32M6 12l28 16M6 28l28-16"/><path d="M15 7l5 4 5-4M15 33l5-4 5 4"/></g><circle cx="20" cy="20" r="5" fill="#fff" stroke="#0D0920" stroke-width="2.5"/></svg>',
  hammer: '<svg viewBox="0 0 40 40"><rect x="17" y="14" width="6" height="23" rx="3" fill="#C98A50" stroke="#0D0920" stroke-width="2.5" transform="rotate(35 20 24)"/><rect x="6" y="6" width="24" height="11" rx="3.5" fill="#B9C2D9" stroke="#0D0920" stroke-width="2.5" transform="rotate(35 18 11)"/><rect x="9" y="8" width="17" height="3" rx="1.5" fill="#fff" opacity=".7" transform="rotate(35 18 11)"/></svg>',
  rocket: '<svg viewBox="0 0 40 40"><path d="M14 30c-3 1-6 5-6 7 2 0 6-3 7-6z" fill="#FFB020" stroke="#0D0920" stroke-width="2.2"/><path d="M12 27 23 9c3-4 8-5 11-5 0 3-1 8-5 11L11 26z" fill="#F4F1FF" stroke="#0D0920" stroke-width="2.5" stroke-linejoin="round"/><path d="M27 4.5c2.5-.5 5.5-.5 7-.5 0 1.5 0 4.5-.5 7z" fill="#FF5A6E" stroke="#0D0920" stroke-width="2.2"/><circle cx="24" cy="15" r="3.4" fill="#4DA6FF" stroke="#0D0920" stroke-width="2.2"/><path d="M12 19l-6 1 4 5M20 27l-1 6 5-4" fill="#A77BFF" stroke="#0D0920" stroke-width="2.2" stroke-linejoin="round"/></svg>',
};
const BOOST = { freeze: { icon: '❄️', label: 'Freeze', cost: 40, tip: 'Stops the clock for 15 seconds.' },
  hammer: { icon: '🔨', label: 'Hammer', cost: 60, tip: 'Tap ice, a chain, a fuse, a crate or an icy gate to smash it.' },
  rocket: { icon: '🚀', label: 'Rocket', cost: 90, tip: 'Tap a jelly to blast it off the board.' } };
// mix a #rrggbb colour toward white (k > 0) or black (k < 0)
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), t = k > 0 ? 255 : 0, a = Math.abs(k);
  const ch = s => Math.round(((n >> s) & 255) * (1 - a) + t * a); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };
const starsFor = (left, total) => (left / total >= .5 ? 3 : left / total >= .25 ? 2 : 1);

export default {
  id: 'jelly',
  name: 'Jelly Gates',
  description: 'Slide every jelly out through the gate of its colour, against the clock. Ice, chains, crates and double jellies. 60 levels.',
  color: '--pink',
  icon: '<svg viewBox="0 0 40 40" fill="currentColor"><rect x="5" y="9" width="14" height="14" rx="4"/><rect x="21" y="17" width="14" height="14" rx="4" opacity=".7"/><path d="M14 2h12v4H14z"/></svg>',
  levels: 60,
  art: `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="16" fill="#3A2A7A" stroke="#0D0920" stroke-width="4"/>
    <rect x="38" y="4" width="26" height="9" rx="3" fill="#4FD67A" stroke="#0D0920" stroke-width="3"/><rect x="84" y="50" width="9" height="24" rx="3" fill="#FF5A6E" stroke="#0D0920" stroke-width="3"/>
    <g stroke="#0D0920" stroke-width="3"><rect x="18" y="18" width="30" height="30" rx="9" fill="#4FD67A"/><rect x="52" y="18" width="30" height="30" rx="9" fill="#FFD23F"/><rect x="18" y="52" width="64" height="30" rx="9" fill="#4DA6FF"/><rect x="60" y="56" width="18" height="22" rx="6" fill="#FF5A6E"/></g>
    <g fill="#0D0920"><circle cx="28" cy="33" r="2.5"/><circle cx="38" cy="33" r="2.5"/><circle cx="40" cy="67" r="2.5"/><circle cx="50" cy="67" r="2.5"/></g>
    <g fill="#fff" opacity=".55"><rect x="22" y="22" width="10" height="5" rx="2.5"/><rect x="56" y="22" width="10" height="5" rx="2.5"/><rect x="22" y="56" width="14" height="5" rx="2.5"/></g></svg>`,
  css: `
.jg-fx{position:absolute;left:0;top:0;pointer-events:none;z-index:1}
.jg-wrap{background:radial-gradient(120% 70% at 50% 38%,#2D2672 0%,#221D5B 60%);position:relative;flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:6px 10px 14px}
.jg-board{touch-action:none;display:block}
.jg-tip{max-width:460px;min-height:1.3em;text-align:center;color:var(--muted);font-size:14px;line-height:1.3;margin:0}
.jg-boosts{display:flex;gap:18px;padding-bottom:6px}
.jg-boost{position:relative;width:66px;height:62px;border-radius:20px;display:grid;place-items:center;border:3px solid #0D0920;color:var(--ink);
  background:linear-gradient(150deg,#8E80FF 0%,#6A5AE8 42%,#4E3FC4 100%);
  box-shadow:inset 3px 4px 0 rgba(255,255,255,.35),inset -3px -5px 0 rgba(20,10,80,.35),0 6px 0 #2E2484,0 10px 14px rgba(5,2,25,.55)}
.jg-boost svg{width:38px;height:38px;filter:drop-shadow(0 2px 0 rgba(13,9,32,.35))}
.jg-boost:active{transform:translateY(4px);box-shadow:inset 3px 4px 0 rgba(255,255,255,.35),inset -3px -5px 0 rgba(20,10,80,.35),0 2px 0 #2E2484,0 4px 8px rgba(5,2,25,.5)}
.jg-boost.on{background:linear-gradient(150deg,#FFE58A,#FFD25A 45%,#E8A92A);animation:pulse .5s ease-in-out infinite alternate}
.jg-boost b{position:absolute;right:-10px;bottom:-9px;font-size:11px;line-height:1;background:linear-gradient(#FFE58A,#FFC93C);color:#2B1D3A;border:2.5px solid #0D0920;border-radius:999px;padding:3px 6px;font-weight:700;box-shadow:0 2px 0 #0D0920}
.pill.time.low{background:var(--peach);color:var(--on-accent)}
`,

  init(el) {
    el.innerHTML = `<div class="gbar"><span class="stat"></span><button class="ibtn undo" aria-label="Undo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button><button class="ibtn restart" aria-label="Restart level"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 3v5h-5"/></svg></button><button class="ibtn lvls" aria-label="Levels"><svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/></svg></button></div>
      <div class="jg-wrap"><canvas class="jg-board"></canvas><canvas class="jg-fx"></canvas><p class="jg-tip"></p><div class="jg-boosts">${Object.entries(BOOST).map(([k, b]) => `<button class="jg-boost" data-b="${k}" aria-label="${b.label}">${ICONS[k]}<b>🪙${b.cost}</b></button>`).join('')}</div></div>`;
    const stat = el.querySelector('.stat'), wrap = el.querySelector('.jg-wrap'), cv = el.querySelector('canvas'), main = cv.getContext('2d');
    const fxCv = el.querySelector('.jg-fx'), fxg = fxCv.getContext('2d'); let fbx = 0, fby = 0; // particles fly over the whole play area, past the board's edge
    let g = main; // drawing goes here; swapped to an offscreen canvas while caching a picture
    const tipEl = el.querySelector('.jg-tip'), undoBtn = el.querySelector('.undo');
    const prog = progress('jelly'), bank = loadSave('jelly') || { coins: 150 };
    let LEVELS = [], n = 1, L = null, S = null, hist = [], cs = 40, ox = 0, oy = 0, dpr = 1, dead = false, raf = 0, last = performance.now();
    let fuses = [], timeLeft = 0, frozenFor = 0, phase = 'play', drag = null, armed = null, fx = [], view = [];

    const saveBank = () => writeSave('jelly', bank);
    function hud() {
      const tl = Math.ceil(timeLeft), mm = `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`;
      stat.innerHTML = pills([{ label: 'Lv', value: n, cls: 'lvl' }, { value: (frozenFor > 0 ? '❄️ ' : '⏱ ') + mm, cls: 'time' + (timeLeft < 15 && !frozenFor ? ' low' : '') }, { value: `🪙 ${bank.coins}`, cls: 'star' }]);
      undoBtn.disabled = !hist.length || phase !== 'play';
      el.querySelectorAll('.jg-boost').forEach(b => { b.classList.toggle('on', armed === b.dataset.b); b.disabled = phase !== 'play'; });
    }
    let hudT = 0;

    function start(level) {
      n = level; L = LEVELS[n - 1]; S = makeState(L); prog.play(n);
      hist = []; timeLeft = L.time; frozenFor = 0; phase = 'play'; drag = null; armed = null; fx = [];
      fuses = L.blocks.map(b => b.fuse || 0); // fuse jellies' countdowns (undo doesn't rewind them)
      view = S.blocks.map(b => ({ r: b.r, c: b.c, path: [], out: 0, pop: 0 }));
      tipEl.textContent = L.tip || '';
      layout(); hud(); needDraw = true;
      // a quick sparkle over the board as the level opens
      for (let k = 0; k < 46; k++) fx.push({ x: Math.random() * L.w, y: Math.random() * L.h, vx: (Math.random() - .5) * .8, vy: -.4 - Math.random() * .9, t: -Math.random() * .35, life: .55 + Math.random() * .3,
        color: Math.random() < .5 ? '#FFFFFF' : '#FFE38A', size: .05 + Math.random() * .08, sq: false, g: 0 });
    }
    function layout() {
      if (!L) return;
      dpr = Math.min(devicePixelRatio || 1, 2);
      const W = wrap.clientWidth - 8, H = wrap.clientHeight - 110;
      cs = Math.max(18, Math.floor(Math.min(W / (L.w + 1.4), H / (L.h + 1.4), 64)));
      const bw = (L.w + 1.4) * cs, bh = (L.h + 1.4) * cs; ox = oy = .7 * cs;
      cv.style.width = bw + 'px'; cv.style.height = bh + 'px'; cv.width = Math.round(bw * dpr); cv.height = Math.round(bh * dpr);
      fxCv.width = Math.round(wrap.clientWidth * dpr); fxCv.height = Math.round(wrap.clientHeight * dpr);
      fxCv.style.width = wrap.clientWidth + 'px'; fxCv.style.height = wrap.clientHeight + 'px';
      requestAnimationFrame(() => { fbx = cv.offsetLeft; fby = cv.offsetTop; }); // after the board has been laid out
    }

    // ---------- moves ----------
    const snapshot = () => ({ blocks: JSON.stringify(S.blocks), out: S.out });
    const restore = h => { S.blocks = JSON.parse(h.blocks); S.out = h.out; view = S.blocks.map(b => ({ r: b.r, c: b.c, path: [], out: b.gone ? 1 : 0, pop: 0 })); };
    function moveTo(i, tr, tc) { // slide to the reachable spot nearest (tr, tc), along the path
      const b = S.blocks[i], reach = reachable(S, i), W = L.w;
      let best = b.r * W + b.c, bd = Math.hypot(tr - b.r, tc - b.c);
      for (const k of reach.keys()) { const d = Math.hypot(tr - Math.floor(k / W), tc - k % W); if (d < bd - 1e-6) { bd = d; best = k; } }
      if (best === b.r * W + b.c) return;
      const path = []; for (let k = best; k !== -1 && k !== b.r * W + b.c; k = reach.get(k)) path.unshift([Math.floor(k / W), k % W]);
      const offs = group(S, i).map(m => [m, S.blocks[m].r - b.r, S.blocks[m].c - b.c]);
      for (const [m, dr, dc] of offs) view[m].path.push(...path.map(([r, c]) => [r + dr, c + dc]));
      moveGroup(S, i, Math.floor(best / W), best % W);
      click(700 + path.length * 40, .02, .08, 'triangle');
      checkGate(i);
    }
    function checkGate(held) { // the piece held by `held`: whichever member is against its gate goes
      const hit = groupGate(S, held); if (!hit) return;
      const gt = hit.g, i = hit.m, wasLinked = !!S.blocks[i].link;
      const res = passGate(S, i);
      if (wasLinked && res === 'out') click(700, .06, .12, 'square'); // the rest of the piece comes apart
      if (res === 'out') { // gone at once, in a spray of its colour out through the gate (no slide-out)
        view[i].exit = gt.side; view[i].out = 1; drag = null; tone(880); buzz(15);
        gateSpray(gt, HUE[gt.color], 44); gateFlash.set(gt, 1);
        for (const g2 of L.gates) if (g2.ice === S.out) { gateSpray(g2, '#D2F0FF', 30, true); gateSpray(g2, HUE[g2.color], 12); gateFlash.set(g2, 1); click(1600, .06, .1, 'triangle'); }
        for (const cr of L.crates || []) if (cr.n === S.out) crateBreak(cr);
        for (const b2 of S.blocks) if (!b2.gone && b2.ice === S.out) burstAt(S.blocks.indexOf(b2), '#D2F0FF');
        if (won(S)) setTimeout(win, 350);
      } else { view[i].pop = 1; click(1200, .05, .12, 'square'); buzz(10); burstAt(i, HUE[gt.color]); drag = null; }
    }
    // particles: squares and sparkles that fly out of a gate, the way it opens
    const gateFlash = new Map();
    function gateRect(gt) { // the gate's gap, in board cells: [x, y, w, h] and its outward direction
      const vert = gt.side === 'up' || gt.side === 'down', [dr, dc] = DIRS[gt.side];
      const x = vert ? gt.from : gt.side === 'left' ? -.55 : L.w, y = vert ? (gt.side === 'up' ? -.55 : L.h) : gt.from;
      return { x, y, w: vert ? gt.len : .55, h: vert ? .55 : gt.len, dr, dc };
    }
    function gateSpray(gt, color, n, ice) {
      const q = gateRect(gt);
      for (let k = 0; k < n; k++) { // a dense burst that pours out of the gap and hangs there for a moment
        const along = Math.random(), sp = .6 + Math.random() * 2.6, side = (Math.random() - .5) * 2.4;
        fx.push({ x: q.x + (q.dc ? q.w / 2 : along * q.w), y: q.y + (q.dr ? q.h / 2 : along * q.h),
          vx: q.dc * sp + (q.dr ? side : side * .5), vy: q.dr * sp + (q.dc ? side : 0) - .8 - Math.random() * 1.2, t: 0, life: .6 + Math.random() * .45,
          color: Math.random() < .28 ? '#FFFFFF' : color, size: .07 + Math.random() * .12, sq: !ice || Math.random() < .5, g: 1.6 });
      }
    }
    function crateBreak(cr) {
      for (const [r, c] of cr.cells) for (let k = 0; k < 7; k++) fx.push({ x: c + Math.random(), y: r + Math.random(), vx: (Math.random() - .5) * 7, vy: -2 - Math.random() * 4, t: 0, life: .7, color: Math.random() < .5 ? '#C98A50' : '#8A5A36', size: .1 + Math.random() * .1, sq: true, g: 12 });
      click(160, .12, .2, 'square'); buzz(25);
    }
    function burstAt(i, color) {
      const b = S.blocks[i], cells = absCells(b), cr = cells.reduce((a, [r]) => a + r, 0) / cells.length, cc = cells.reduce((a, [, c]) => a + c, 0) / cells.length;
      for (let k = 0; k < 14; k++) fx.push({ x: cc + .5, y: cr + .5, vx: (Math.random() - .5) * 6, vy: (Math.random() - .5) * 6 - 2, t: 0, color });
    }
    const cellAt = (e, b = drag?.rect || cv.getBoundingClientRect()) => [(e.clientY - b.top - oy) / cs, (e.clientX - b.left - ox) / cs];
    const blockAt = (r, c) => { // the jelly under the finger, or the nearest one within ~3/4 of a square (fast swipes start sloppy)
      let hit = S.blocks.findIndex(b => !b.gone && absCells(b).some(([rr, cc]) => rr === Math.floor(r) && cc === Math.floor(c)));
      if (hit >= 0) return hit;
      let bd = .75;
      S.blocks.forEach((b, i) => { if (!b.gone) for (const [rr, cc] of absCells(b)) { const d = Math.max(Math.abs(r - rr - .5), Math.abs(c - cc - .5)) - .5; if (d < bd) { bd = d; hit = i; } } });
      return hit;
    };

    cv.addEventListener('pointerdown', e => {
      if (!S || phase !== 'play') return; ac();
      const [r, c] = cellAt(e), i = blockAt(r, c);
      if (armed) return useBoost(armed, r, c, i);
      if (i < 0) return;
      const b = S.blocks[i];
      if (groupLocked(S, i)) {
        shake(cv); click(160, .08, .12, 'square'); buzz(20);
        const lb = group(S, i).map(j => S.blocks[j]).find(x => locked(S, x)) || b;
        const why = lb.ice && S.out < lb.ice ? `Frozen: ${lb.ice - S.out} more to go` : 'Chained: free its key first';
        const bx = cv.getBoundingClientRect(), ex = el.getBoundingClientRect();
        floater(el, e.clientX - ex.left, e.clientY - ex.top - 20, why); return;
      }
      cv.setPointerCapture(e.pointerId);
      hist.push(snapshot()); if (hist.length > 60) hist.shift();
      const members = group(S, i); // a linked piece moves as one
      drag = { i, members, offs: members.map(m => [m, S.blocks[m].r - b.r, S.blocks[m].c - b.c]), gc: groupCells(S, i), r0: b.r, c0: b.c, pr: r, pc: c, fr: b.r, fc: b.c, occ: occupancy(S, members), lastCell: b.r * 100 + b.c, trail: [[performance.now(), r, c]], rect: cv.getBoundingClientRect() };
      click(500, .02, .1, 'sine');
    });
    // Smooth dragging: the jelly follows your finger in any direction (diagonals too) in small
    // steps, sliding along whatever it touches instead of stopping, and easing into gaps it's
    // nearly lined up with. It snaps to the nearest square when you let go.
    const STEP = .1, EASE = .45;
    const near = v => Math.abs(v - Math.round(v));
    function glide(tr, tc) {
      const d = drag, b = S.blocks[d.i], ok = (r, c) => freeAt(S, d.i, r, c, d.occ, d.gc);
      const axes = new Set(d.members.map(m => S.blocks[m].axis).filter(Boolean)); if (axes.size > 1) return;
      const ax = [...axes][0]; let dy = ax === 'h' ? 0 : tr - d.fr, dx = ax === 'v' ? 0 : tc - d.fc;
      const n = Math.ceil(Math.max(Math.abs(dy), Math.abs(dx)) / STEP);
      for (let k = 0; k < n && drag; k++) {
        const sy = dy / n, sx = dx / n;
        // the way your finger mostly goes wins: if that's blocked, first ease back into line with the
        // row (or column) rather than drift off it, so a jelly never snags on a corner by a hair
        const tryX = () => sx && ok(d.fr, d.fc + sx) && ((d.fc += sx), true);
        const tryY = () => sy && ok(d.fr + sy, d.fc) && ((d.fr += sy), true);
        const ease = (axisR, amt) => {
          const v = axisR ? d.fr : d.fc, a = Math.round(v); if (Math.abs(a - v) < 1e-9 || near(v) > EASE) return false;
          const st = Math.sign(a - v) * Math.min(Math.abs(a - v), Math.max(Math.abs(amt), STEP * .5));
          if (axisR ? !ok(d.fr + st, d.fc) : !ok(d.fr, d.fc + st)) return false;
          if (axisR) d.fr += st; else d.fc += st; return true;
        };
        if (ok(d.fr + sy, d.fc + sx)) { d.fr += sy; d.fc += sx; }
        else if (Math.abs(sx) >= Math.abs(sy)) { tryX() || ease(true, sx) || tryY() || ease(false, sy); }
        else { tryY() || ease(false, sy) || tryX() || ease(true, sx); }
        for (const [m, or, oc] of d.offs) { view[m].r = d.fr + or; view[m].c = d.fc + oc; view[m].path = []; }
        // lined up with a square? that's where it is now; on a gate of its colour it leaves
        const rr = Math.round(d.fr), rc = Math.round(d.fc);
        if (near(d.fr) < .22 && near(d.fc) < .22 && rr * 100 + rc !== d.lastCell) {
          d.lastCell = rr * 100 + rc; moveGroup(S, d.i, rr, rc); d.moved = true;
          click(720 + (rr + rc) * 25, .015, .06, 'triangle');
          checkGate(d.i);
        }
      }
    }
    const SLACK = .2; // how far the finger may get ahead of a blocked jelly before it drags the anchor along
    cv.addEventListener('pointermove', e => {
      if (!drag || phase !== 'play') return;
      // every point the finger passed this frame, so fast swipes round corners as you drew them
      for (const ev of e.getCoalescedEvents?.() || [e]) {
        if (!drag) break;
        const [r, c] = cellAt(ev), tr = drag.r0 + r - drag.pr, tc = drag.c0 + c - drag.pc;
        glide(tr, tc);
        if (!drag) break;
        // no dead zone: pushing into a wall doesn't bank distance you'd have to win back to reverse
        const er = tr - drag.fr, ec = tc - drag.fc;
        if (Math.abs(er) > SLACK) drag.pr += er - Math.sign(er) * SLACK;
        if (Math.abs(ec) > SLACK) drag.pc += ec - Math.sign(ec) * SLACK;
        drag.trail.push([ev.timeStamp || performance.now(), r, c]); if (drag.trail.length > 12) drag.trail.shift();
      }
    });
    // A flick: let go while the finger is still moving fast and the jelly keeps sliding that way
    // until it hits something (or leaves through its gate).
    function flick(i) {
      const d = drag, now = d.trail[d.trail.length - 1], old = d.trail.find(p => now[0] - p[0] <= 90) || d.trail[0];
      if (performance.now() - now[0] > 70) return false; // the finger stopped before lifting: a placement, not a flick
      const dt = (now[0] - old[0]) / 1000; if (dt <= 0) return false;
      const vr = (now[1] - old[1]) / dt, vc = (now[2] - old[2]) / dt, b = S.blocks[i];
      if (Math.hypot(vr, vc) < 9) return false; // cells per second
      let dr = 0, dc = 0;
      if (Math.abs(vc) >= Math.abs(vr)) dc = Math.sign(vc); else dr = Math.sign(vr);
      if (d.members.some(m => (S.blocks[m].axis === 'h' && dr) || (S.blocks[m].axis === 'v' && dc))) return false;
      const occ = d.occ, path = [];
      while (freeAt(S, i, b.r + dr, b.c + dc, occ, d.gc)) {
        moveGroup(S, i, b.r + dr, b.c + dc); path.push([b.r, b.c]);
        if (groupGate(S, i, occ)) break;
      }
      if (!path.length) return false;
      for (const [m, or, oc] of d.offs) view[m].path.push(...path.map(([r, c]) => [r + or, c + oc]));
      click(900, .02, .08, 'triangle');
      return true;
    }
    const up = () => {
      if (drag) {
        const b = S.blocks[drag.i];
        moveGroup(S, drag.i, Math.round(drag.fr), Math.round(drag.fc)); // the nearest square is always free
        for (const [m, or, oc] of drag.offs) { view[m].r = drag.fr + or; view[m].c = drag.fc + oc; }
        const flung = flick(drag.i);
        if (!flung && b.r === drag.r0 && b.c === drag.c0 && !groupGate(S, drag.i)) hist.pop(); else checkGate(drag.i); // a tap sends out a jelly already at its gate
      }
      drag = null; hud();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

    undoBtn.onclick = () => { const h = hist.pop(); if (!h || phase !== 'play') return; restore(h); click(600, .03, .15); hud(); };
    el.querySelector('.restart').onclick = () => { start(n); click(900, .03, .2, 'triangle'); };
    el.querySelector('.lvls').onclick = () => { phase = 'menu'; levelPicker(el, { count: LEVELS.length, prog, onPick: start }); };

    // ---------- boosters ----------
    el.querySelectorAll('.jg-boost').forEach(btn => btn.onclick = () => {
      if (phase !== 'play') return; ac();
      const k = btn.dataset.b, bo = BOOST[k];
      if (bank.coins < bo.cost) { shake(btn); floater(el, btn.offsetLeft + 30, btn.offsetTop - 10, `Needs 🪙 ${bo.cost}`); return; }
      if (k === 'freeze') { bank.coins -= bo.cost; saveBank(); frozenFor = 15; tone(1320); hud(); return; }
      armed = armed === k ? null : k; tipEl.textContent = armed ? bo.tip : (L.tip || ''); hud();
    });
    function useBoost(k, r, c, i) {
      const bo = BOOST[k]; let used = false;
      if (k === 'rocket' && i >= 0) {
        hist.push(snapshot()); const b = S.blocks[i];
        remove(S, i); view[i].exit = 'up'; view[i].out = 1; burstAt(i, HUE[b.color]); used = true;
        if (won(S)) setTimeout(win, 500);
      }
      if (k === 'hammer') {
        const b = i >= 0 ? S.blocks[i] : null;
        const ri = Math.floor(r), ci = Math.floor(c);
        const crate = (L.crates || []).find(cr => S.out < cr.n && cr.cells.some(([a, bb]) => a === ri && bb === ci));
        const gate = (L.gates || []).find(gg => gg.ice && S.out < gg.ice && gateHit(gg, r, c));
        hist.push(snapshot());
        if (b && b.ice && S.out < b.ice) { b.ice = 0; used = true; }
        else if (b && fuses[i] > 0) { fuses[i] = 0; used = true; burstAt(i, '#FFD25A'); }
        else if (b && b.lock) { delete b.lock; used = true; }
        else if (crate) { crate.n = 0; used = true; }
        else if (gate) { gate.ice = 0; used = true; }
        else hist.pop();
        if (used) { shake(cv); click(140, .1, .2, 'square'); buzz(30); }
      }
      if (used) { bank.coins -= bo.cost; saveBank(); }
      armed = null; tipEl.textContent = L.tip || ''; hud();
    }
    const gateHit = (gg, r, c) => { // a tap on the frame beside the gap
      const vert = gg.side === 'up' || gg.side === 'down', a = vert ? c : r, d = vert ? r : c;
      const edge = gg.side === 'up' || gg.side === 'left' ? -.7 : (vert ? L.h : L.w) - .3;
      return a >= gg.from && a < gg.from + gg.len && Math.abs(d - edge - .35) < 1;
    };

    // ---------- end of level ----------
    function win() {
      if (phase !== 'play') return; phase = 'done';
      const stars = starsFor(timeLeft, L.time), coins = 10 + stars * 10;
      prog.complete(n, stars); bank.coins += coins; saveBank();
      confetti(el, 100); [523, 659, 784, 1047].forEach((f, j) => setTimeout(() => tone(f), j * 100)); buzz(40);
      const lastLv = n >= LEVELS.length;
      setTimeout(() => !dead && panel(el, {
        title: lastLv ? 'All 60 cleared!' : `Level ${n} cleared`, mood: 'win',
        html: `${starsHTML(stars)}<p style="text-align:center">${Math.ceil(timeLeft)}s to spare · +🪙 ${coins}${stars < 3 ? '<br>Finish with half the clock left for three stars.' : ''}</p>`,
        buttons: [{ label: 'Retry', onClick: () => start(n) },
          lastLv ? { label: 'Levels', primary: true, onClick: () => levelPicker(el, { count: LEVELS.length, prog, onPick: start }) } : { label: 'Next level', primary: true, onClick: () => start(n + 1) }],
      }), 600);
      hud();
    }
    function kaboom(i) { // a fuse ran out: the jelly blows and the level is lost
      phase = 'over'; drag = null; const b = S.blocks[i];
      for (let k = 0; k < 3; k++) burstAt(i, k ? HUE[b.color] : '#FFD25A');
      for (let k = 0; k < 40; k++) { const cl = absCells(b)[0]; fx.push({ x: cl[1] + .5, y: cl[0] + .5, vx: (Math.random() - .5) * 12, vy: (Math.random() - .5) * 12, t: 0, life: .8, color: Math.random() < .5 ? '#FF8A3D' : '#FFD25A', size: .08 + Math.random() * .12, sq: Math.random() < .5, g: 3 }); }
      b.gone = true; view[i].exit = 'up'; view[i].out = 1;
      shake(cv); click(90, .5, .35, 'sawtooth'); buzz(120); hud();
      setTimeout(() => !dead && panel(el, { title: 'Kaboom!', html: '<p style="text-align:center">A fuse ran out. Send fuse jellies out first, or 🔨 defuse one.</p>',
        buttons: [{ label: 'Levels', onClick: () => levelPicker(el, { count: LEVELS.length, prog, onPick: start }) }, { label: 'Retry', primary: true, onClick: () => start(n) }] }), 700);
    }
    function timeUp() {
      phase = 'over'; click(220, .3, .2, 'sawtooth'); buzz(60); hud();
      panel(el, {
        title: 'Out of time!', html: `<p style="text-align:center">${S.blocks.filter(b => !b.gone).length} jellies still on the board.</p>`,
        buttons: [{ label: 'Retry', onClick: () => start(n) }, { label: `+20s · 🪙 50`, primary: true, onClick: () => {
          if (bank.coins < 50) { start(n); return; } bank.coins -= 50; saveBank(); timeLeft = 20; phase = 'play'; hud(); } }],
      });
    }

    // ---------- drawing ----------
    // One rounded outline around a set of cells: trace the outer edges into loops, push each edge in
    // by `inset`, round every corner. Drawn as a single shape, so a piece has no seams between squares.
    const outlineCache = new Map();
    function outline(cells) {
      const key = cells.map(c => c.join(',')).join(';'); let loops = outlineCache.get(key); if (loops) return loops;
      const has = new Set(cells.map(([r, c]) => r + ',' + c)), out = new Map(), edges = [];
      const edge = (x1, y1, x2, y2) => { const e = { x1, y1, x2, y2 }; edges.push(e); const k = x1 + ',' + y1; (out.get(k) || out.set(k, []).get(k)).push(e); };
      for (const [r, c] of cells) {
        if (!has.has((r - 1) + ',' + c)) edge(c, r, c + 1, r);
        if (!has.has(r + ',' + (c + 1))) edge(c + 1, r, c + 1, r + 1);
        if (!has.has((r + 1) + ',' + c)) edge(c + 1, r + 1, c, r + 1);
        if (!has.has(r + ',' + (c - 1))) edge(c, r + 1, c, r);
      }
      loops = []; const used = new Set();
      for (const e0 of edges) {
        if (used.has(e0)) continue;
        const pts = []; let e = e0;
        while (e && !used.has(e)) { used.add(e); pts.push([e.x1, e.y1, e.x2 - e.x1, e.y2 - e.y1]); e = (out.get(e.x2 + ',' + e.y2) || []).find(n => !used.has(n)); }
        const vs = pts.filter((p, i) => { const q = pts[(i - 1 + pts.length) % pts.length]; return q[2] !== p[2] || q[3] !== p[3]; }); // corners only
        loops.push(vs);
      }
      outlineCache.set(key, loops); return loops;
    }
    function roundCells(cells, inset, rad, x0, y0) {
      g.beginPath();
      for (const vs of outline(cells)) {
        const n = vs.length, P = vs.map((v, i) => { const pv = vs[(i - 1 + n) % n]; // corner pushed inward along both edges' normals
          return [x0 + v[0] * cs + (-pv[3] - v[3]) * inset, y0 + v[1] * cs + (pv[2] + v[2]) * inset]; });
        const mid = (i, j) => [(P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2], m0 = mid(0, 1);
        g.moveTo(m0[0], m0[1]);
        for (let k = 1; k <= n; k++) {
          const i = k % n, j = (k + 1) % n, h = (k - 1 + n) % n, m = mid(i, j);
          const lim = Math.min(rad, Math.hypot(P[i][0] - P[h][0], P[i][1] - P[h][1]) / 2, Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]) / 2);
          g.arcTo(P[i][0], P[i][1], m[0], m[1], Math.max(0, lim));
        }
        g.closePath();
      }
    }
    function jelly(b, v, t) {
      const rel = b.cells, x0 = ox + v.c * cs, y0 = oy + v.r * cs, pop = v.pop ? 1 + Math.sin(v.pop * Math.PI) * .08 : 1;
      const cr = rel.reduce((a, [r]) => a + r, 0) / rel.length, cc = rel.reduce((a, [, c]) => a + c, 0) / rel.length;
      g.save(); const cx = x0 + (cc + .5) * cs, cy = y0 + (cr + .5) * cs;
      g.translate(cx, cy); g.scale(pop, pop); g.translate(-cx, -cy);
      if (v.exit) g.globalAlpha = Math.max(0, 1 - v.out);
      const base = HUE[b.color];
      const rs = rel.map(c => c[0]), cs2 = rel.map(c => c[1]), bx0 = x0 + Math.min(...cs2) * cs, by0 = y0 + Math.min(...rs) * cs, bx1 = x0 + (Math.max(...cs2) + 1) * cs, by1 = y0 + (Math.max(...rs) + 1) * cs;
      // contact shadow and the extruded side (light comes from the upper left)
      g.save(); g.shadowColor = 'rgba(6,3,28,.6)'; g.shadowBlur = cs * .16; g.shadowOffsetY = cs * .12;
      roundCells(rel, cs * .06, cs * .26, x0, y0 + cs * .1); g.fillStyle = shade(base, -.45); g.fill(); g.restore();
      roundCells(rel, cs * .06, cs * .26, x0, y0 + cs * .1); g.lineWidth = Math.max(1.5, cs * .045); g.strokeStyle = INK; g.stroke();
      // the top face: bright at the top-left, deeper toward the bottom-right
      const face = (inset, rad, col) => {
        roundCells(rel, inset, rad, x0, y0);
        const gr = g.createLinearGradient(bx0, by0, bx1, by1); gr.addColorStop(0, shade(col, .32)); gr.addColorStop(.45, col); gr.addColorStop(1, shade(col, -.2));
        g.fillStyle = gr; g.fill(); g.lineWidth = Math.max(1.5, cs * .045); g.strokeStyle = INK; g.stroke();
        // inner bevel: a light band inside the top-left edges, a shade inside the bottom-right ones
        g.save(); roundCells(rel, inset, rad, x0, y0); g.clip();
        g.translate(cs * .07, cs * .07); roundCells(rel, inset, rad, x0, y0); g.lineWidth = cs * .12; g.strokeStyle = 'rgba(255,255,255,.38)'; g.stroke();
        g.translate(-cs * .13, -cs * .13); roundCells(rel, inset, rad, x0, y0); g.strokeStyle = 'rgba(10,5,40,.22)'; g.stroke();
        g.restore();
      };
      face(cs * .06, cs * .26, base);
      // layers underneath, each a beveled ring further in (as many as it has)
      (b.layers || []).forEach((col, k) => face(cs * (.2 + k * .1), cs * Math.max(.08, .18 - k * .03), HUE[col]));
      // a soft specular spot on every square, toward the light
      for (const [r, c] of rel) {
        const hx = x0 + c * cs + cs * .3, hy = y0 + r * cs + cs * .25, sg = g.createRadialGradient(hx, hy, 0, hx, hy, cs * .24);
        sg.addColorStop(0, 'rgba(255,255,255,.75)'); sg.addColorStop(.5, 'rgba(255,255,255,.22)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = sg; g.beginPath(); g.ellipse(hx, hy, cs * .22, cs * .14, -.5, 0, 7); g.fill();
      }
      const [fr, fc] = rel[rel.length >> 1], fx0 = x0 + (fc + .5) * cs, fy0 = y0 + (fr + .55) * cs;
      if (!b.axis) {
      g.fillStyle = INK; for (const dx of [-.12, .12]) { g.beginPath(); g.arc(fx0 + dx * cs, fy0, cs * .05, 0, 7); g.fill(); }
      g.lineWidth = Math.max(1.5, cs * .035); g.strokeStyle = INK; g.beginPath(); g.arc(fx0, fy0 + cs * .06, cs * .07, .3, Math.PI - .3); g.stroke();
      }
      if (b.axis) { // one-way: a groove with a bold double arrow on every square, so it reads at a glance
        const hz = b.axis === 'h';
        for (const [r, c] of rel) {
          const mx = x0 + (c + .5) * cs, my = y0 + (r + .52) * cs;
          g.fillStyle = 'rgba(26,18,56,.28)'; g.beginPath();
          if (hz) g.roundRect(x0 + c * cs + cs * .08, my - cs * .13, cs * .84, cs * .26, cs * .13); else g.roundRect(mx - cs * .13, y0 + r * cs + cs * .08, cs * .26, cs * .84, cs * .13);
          g.fill();
          dblArrow(mx, my, hz, cs * .36);
        }
      }
      if (b.key) badge(x0 + (rel[0][1] + .78) * cs, y0 + (rel[0][0] + .22) * cs, '🔑');
      if (b.lock && S.blocks.some(k => k.key === b.lock && !k.gone)) {
        g.strokeStyle = '#C9C3D9'; g.lineWidth = cs * .09; g.setLineDash([cs * .12, cs * .06]);
        for (const [r, c] of rel) { const x = x0 + c * cs, y = y0 + r * cs; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cs, y + cs); g.moveTo(x + cs, y); g.lineTo(x, y + cs); g.stroke(); }
        g.setLineDash([]); badge(x0 + (rel[0][1] + .5) * cs, y0 + (rel[0][0] + .5) * cs, '🔒');
      }
      if (b.ice && S.out < b.ice) {
        roundCells(rel, cs * .04, cs * .24, x0, y0); g.fillStyle = 'rgba(210,240,255,.72)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
        num(x0 + (cc + .5) * cs, y0 + (cr + .5) * cs, b.ice - S.out, '#2E7CC0');
      }
      g.restore();
    }
    // a double-headed arrow centred on (x, y), half-length `h`, outlined so it reads on any colour
    function dblArrow(x, y, horiz, h) {
      const t = h * .32, hw = h * .62, hl = h * .5;
      g.save(); g.translate(x, y); if (!horiz) g.rotate(Math.PI / 2);
      g.beginPath();
      g.moveTo(-h, 0); g.lineTo(-h + hl, -hw); g.lineTo(-h + hl, -t / 2); g.lineTo(h - hl, -t / 2); g.lineTo(h - hl, -hw);
      g.lineTo(h, 0); g.lineTo(h - hl, hw); g.lineTo(h - hl, t / 2); g.lineTo(-h + hl, t / 2); g.lineTo(-h + hl, hw); g.closePath();
      g.lineJoin = 'round'; g.lineWidth = Math.max(2.5, cs * .07); g.strokeStyle = INK; g.stroke(); g.fillStyle = '#FFFFFF'; g.fill();
      g.restore();
    }
    // a gate's arrow: a drawn triangle (text arrows turn into emoji on iPhones)
    function gateArrow(x, y, side, sz) {
      const rot = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[side];
      g.save(); g.translate(x, y); g.rotate(rot);
      g.beginPath(); g.moveTo(0, -sz * .55); g.lineTo(sz * .6, sz * .4); g.lineTo(-sz * .6, sz * .4); g.closePath();
      g.lineJoin = 'round'; g.save(); g.shadowColor = 'rgba(10,5,40,.55)'; g.shadowOffsetY = sz * .12; g.shadowBlur = sz * .15; g.fillStyle = '#FFFFFF'; g.fill(); g.restore();
      g.lineWidth = 1.5; g.strokeStyle = 'rgba(26,18,56,.45)'; g.stroke();
      g.restore();
    }
    // a fuse jelly's countdown: a round badge on its middle square, red and pulsing in the last 5s
    function fuseBadge(b, v, left, t) {
      const [r, c] = b.cells[b.cells.length >> 1], x = ox + (v.c + c + .5) * cs, y = oy + (v.r + r + .5) * cs;
      const hot = left <= 5, pulse = hot ? 1 + Math.sin(t * 16) * .1 : 1, R = cs * .3 * pulse, sec = Math.ceil(left);
      g.beginPath(); g.arc(x, y, R + cs * .05, 0, 7); g.fillStyle = INK; g.fill();
      g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = hot ? '#E5303F' : '#3A2A7A'; g.fill();
      g.lineWidth = Math.max(2, cs * .055); g.strokeStyle = hot ? '#FFD0D0' : '#FFD25A'; g.stroke();
      // the fuse ring burns down over the countdown's last minute
      g.beginPath(); g.arc(x, y, R - cs * .02, -Math.PI / 2, -Math.PI / 2 + Math.min(1, left / 60) * Math.PI * 2); g.lineWidth = cs * .04; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke();
      g.font = `700 ${cs * (sec >= 100 ? .22 : .28)}px Fredoka, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#FFFFFF'; g.fillText(sec, x, y + 1);
    }
    // linked jellies: a bright clasp across every edge where two members of one piece meet
    function drawLinks() {
      const seen = new Set();
      S.blocks.forEach((a, i) => {
        if (a.gone || !a.link) return;
        S.blocks.forEach((b2, j) => {
          if (j <= i || b2.gone || b2.link !== a.link) return;
          const va = view[i], vb = view[j];
          for (const [r1, c1] of a.cells) for (const [r2, c2] of b2.cells) {
            const R1 = a.r + r1, C1 = a.c + c1, R2 = b2.r + r2, C2 = b2.c + c2;
            if (Math.abs(R1 - R2) + Math.abs(C1 - C2) !== 1) continue;
            const k = [R1, C1, R2, C2].join(); if (seen.has(k)) continue; seen.add(k);
            const x = ox + ((va.c + c1 + .5) + (vb.c + c2 + .5)) / 2 * cs, y = oy + ((va.r + r1 + .5) + (vb.r + r2 + .5)) / 2 * cs, hz = R1 === R2;
            const w = hz ? cs * .34 : cs * .5, h = hz ? cs * .5 : cs * .34;
            g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, cs * .1); g.fillStyle = '#F4F1FF'; g.fill(); g.lineWidth = Math.max(2, cs * .05); g.strokeStyle = INK; g.stroke();
            g.fillStyle = '#9C8FC4'; for (const s2 of [-1, 1]) { g.beginPath(); g.arc(x + (hz ? 0 : s2 * cs * .12), y + (hz ? s2 * cs * .12 : 0), cs * .045, 0, 7); g.fill(); }
          }
        });
      });
    }
    function badge(x, y, ch) { g.font = `${cs * .34}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, x, y); }
    function num(x, y, v, color) {
      g.font = `700 ${cs * .42}px Fredoka, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = Math.max(3, cs * .09); g.strokeStyle = '#fff'; g.strokeText(v, x, y); g.fillStyle = color; g.fillText(v, x, y);
    }
    function drawBoard() { // board housing, play well, gates, crates: drawn into the cached board layer
      const W = L.w, H = L.h;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const fx0 = ox - cs * .55, fy0 = oy - cs * .55, fw = W * cs + cs * 1.1, fh = H * cs + cs * 1.1, fr = cs * .45;
      const slab = (dx, dy) => { g.beginPath(); g.roundRect(fx0 + dx, fy0 + dy, fw, fh, fr); };
      // drop shadow onto the background, then the extruded base
      g.save(); g.shadowColor = 'rgba(4,2,22,.75)'; g.shadowBlur = cs * .6; g.shadowOffsetY = cs * .35; slab(0, cs * .16); g.fillStyle = '#26206E'; g.fill(); g.restore();
      slab(0, cs * .16); g.fillStyle = '#26206E'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
      // the face, lit from the upper left, with beveled edges
      slab(0, 0); const fg = g.createLinearGradient(fx0, fy0, fx0 + fw, fy0 + fh); fg.addColorStop(0, '#5D55D0'); fg.addColorStop(.5, '#4B43B8'); fg.addColorStop(1, '#3B339C');
      g.fillStyle = fg; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
      g.save(); slab(0, 0); g.clip();
      g.translate(cs * .08, cs * .08); slab(0, 0); g.lineWidth = cs * .14; g.strokeStyle = 'rgba(255,255,255,.28)'; g.stroke();
      g.translate(-cs * .16, -cs * .16); slab(0, 0); g.strokeStyle = 'rgba(8,4,40,.3)'; g.stroke(); g.restore();
      // the play well: floor cells sunk into the face, shadowed along its top-left walls
      const fl = []; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (L.floor[r][c] === '.') fl.push([r, c]);
      roundCells(fl, 0, cs * .22, ox, oy); g.fillStyle = '#2A2478'; g.fill();
      for (const [r, c] of fl) if ((r + c) % 2) { g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(ox + c * cs, oy + r * cs, cs, cs); }
      g.save(); roundCells(fl, 0, cs * .22, ox, oy); g.clip();
      g.translate(cs * .12, cs * .14); roundCells(fl, 0, cs * .22, ox, oy); g.lineWidth = cs * .26; g.strokeStyle = 'rgba(6,3,30,.55)'; g.stroke();
      g.translate(-cs * .2, -cs * .2); roundCells(fl, 0, cs * .22, ox, oy); g.lineWidth = cs * .1; g.strokeStyle = 'rgba(255,255,255,.1)'; g.stroke(); g.restore();
      roundCells(fl, 0, cs * .22, ox, oy); g.lineWidth = 2; g.strokeStyle = 'rgba(8,4,40,.7)'; g.stroke();
      // gates: coloured gaps in the frame with an arrow; icy ones show how many must leave first
      for (const gt of L.gates) {
        const vert = gt.side === 'up' || gt.side === 'down', th = cs * .5;
        const x = vert ? ox + gt.from * cs + 3 : gt.side === 'left' ? ox - th - 2 : ox + W * cs + 2;
        const y = vert ? (gt.side === 'up' ? oy - th - 2 : oy + H * cs + 2) : oy + gt.from * cs + 3;
        const w = vert ? gt.len * cs - 6 : th, h = vert ? th : gt.len * cs - 6, iced = gt.ice && S.out < gt.ice;
        // the recessed channel it sits in, then a glossy beveled tab
        g.beginPath(); g.roundRect(x - 3, y - 3, w + 6, h + 6, cs * .17); g.fillStyle = '#1C1760'; g.fill();
        const tab = () => { g.beginPath(); g.roundRect(x, y, w, h, cs * .14); };
        const col = iced ? '#9AD8F5' : HUE[gt.color], tg = g.createLinearGradient(x, y, x + w, y + h);
        tg.addColorStop(0, iced ? '#EAF8FF' : shade(col, .35)); tg.addColorStop(.5, col); tg.addColorStop(1, iced ? '#4FA9DD' : shade(col, -.25));
        tab(); g.fillStyle = tg; g.fill();
        g.save(); tab(); g.clip(); g.translate(2.5, 2.5); tab(); g.lineWidth = cs * .09; g.strokeStyle = 'rgba(255,255,255,.5)'; g.stroke();
        g.translate(-5, -5); tab(); g.strokeStyle = 'rgba(10,5,40,.25)'; g.stroke();
        if (iced) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.translate(2.5, 2.5); for (const k of [.25, .6]) { g.beginPath(); g.moveTo(x + w * k, y + h); g.lineTo(x + w * k + Math.min(w, h) * .5, y); g.stroke(); } }
        g.restore(); tab(); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke();
        if (iced) num(x + w / 2, y + h / 2, gt.ice - S.out, '#1F6FAE');
        else gateArrow(x + w / 2, y + h / 2, gt.side, cs * .3);
      }
      // crates
      for (const cr of L.crates || []) if (S.out < cr.n) {
        const rs = cr.cells.map(c => c[0]), cs2 = cr.cells.map(c => c[1]), r0 = Math.min(...rs), c0 = Math.min(...cs2), rw = Math.max(...cs2) - c0 + 1, rh = Math.max(...rs) - r0 + 1;
        const x = ox + c0 * cs + 3, y = oy + r0 * cs + 3, w = rw * cs - 6, h = rh * cs - 6;
        g.save(); g.shadowColor = 'rgba(6,3,28,.55)'; g.shadowBlur = cs * .15; g.shadowOffsetY = cs * .1; g.beginPath(); g.roundRect(x, y + cs * .08, w, h, cs * .12); g.fillStyle = '#7A4A26'; g.fill(); g.restore();
        const wg = g.createLinearGradient(x, y, x + w, y + h); wg.addColorStop(0, '#E2AC72'); wg.addColorStop(.5, '#C98A50'); wg.addColorStop(1, '#A86A35');
        g.beginPath(); g.roundRect(x, y, w, h, cs * .12); g.fillStyle = wg; g.fill();
        g.save(); g.beginPath(); g.roundRect(x, y, w, h, cs * .12); g.clip();
        g.strokeStyle = 'rgba(90,50,20,.55)'; g.lineWidth = 1.5; for (let k = 1; k < rh * 3; k++) { g.beginPath(); g.moveTo(x, y + h * k / (rh * 3)); g.lineTo(x + w, y + h * k / (rh * 3)); g.stroke(); }
        g.strokeStyle = '#8A5A36'; g.lineWidth = cs * .12; g.beginPath(); g.moveTo(x + 6, y + 6); g.lineTo(x + w - 6, y + h - 6); g.moveTo(x + w - 6, y + 6); g.lineTo(x + 6, y + h - 6); g.stroke();
        g.translate(2.5, 2.5); g.beginPath(); g.roundRect(x, y, w, h, cs * .12); g.lineWidth = cs * .09; g.strokeStyle = 'rgba(255,240,210,.45)'; g.stroke(); g.restore();
        g.beginPath(); g.roundRect(x, y, w, h, cs * .12); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke();
        for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { g.beginPath(); g.arc(px + (px === x ? 1 : -1) * cs * .16, py + (py === y ? 1 : -1) * cs * .16, cs * .07, 0, 7); g.fillStyle = '#C9CFDF'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = INK; g.stroke(); }
        g.beginPath(); g.roundRect(x + w / 2 - cs * .32, y + h / 2 - cs * .24, cs * .64, cs * .48, cs * .1); g.fillStyle = '#7A2E2E'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#FFD23F'; g.stroke();
        g.font = `700 ${cs * .34}px Fredoka, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(cr.n - S.out, x + w / 2, y + h / 2 + 1);
      }
    }
    // ---- cached pictures: the board (frame, floor, gates, crates) and each jelly are drawn once
    // and stamped every frame, so a frame is a handful of image copies, not hundreds of paths ----
    const sprites = new Map(); let boardCv = null, boardKey = '', needDraw = true;
    const offscreen = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr); return c; };
    function boardLayer() {
      const key = [n, cs, dpr, cv.width, S.out, L.gates.map(x => x.ice || 0).join(), (L.crates || []).map(x => x.n).join()].join('|');
      if (key !== boardKey) { boardKey = key; boardCv = offscreen(cv.width / dpr, cv.height / dpr); g = boardCv.getContext('2d'); drawBoard(); g = main; }
      return boardCv;
    }
    function sprite(b) {
      const lockOn = b.lock && S.blocks.some(k => k.key === b.lock && !k.gone), ice = b.ice && S.out < b.ice ? b.ice - S.out : 0;
      const key = [cs, dpr, JSON.stringify(b.cells), b.color, (b.layers || []).join('>'), b.axis || '', b.key || '', lockOn ? 1 : 0, ice].join('|');
      let sp = sprites.get(key); if (sp) return sp;
      const rows = Math.max(...b.cells.map(c => c[0])) + 1, cols = Math.max(...b.cells.map(c => c[1])) + 1, pad = .42;
      sp = offscreen((cols + pad * 2) * cs, (rows + pad * 2) * cs); sp.pad = pad * cs; sp.w = sp.width / dpr; sp.h = sp.height / dpr;
      const keep = [ox, oy]; ox = oy = pad * cs; g = sp.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      jelly(b, { r: 0, c: 0, pop: 0, out: 0 }, 0); g = main; [ox, oy] = keep;
      if (sprites.size > 400) sprites.clear();
      sprites.set(key, sp); return sp;
    }
    function draw(t) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(boardLayer(), 0, 0, cv.width / dpr, cv.height / dpr);
      // jellies (the one you hold on top, lifted a touch)
      const held = new Set(drag?.members || []), order = S.blocks.map((b, i) => i).sort((a, b) => held.has(a) - held.has(b));
      for (const i of order) {
        const b = S.blocks[i], v = view[i]; if (b.gone && (!v.exit || v.out >= 1)) continue;
        const sp = sprite(b), x = ox + v.c * cs - sp.pad, y = oy + v.r * cs - sp.pad;
        const sc = v.pop ? 1 + Math.sin(v.pop * Math.PI) * .08 : 1;
        g.globalAlpha = v.exit ? Math.max(0, 1 - v.out) : 1;
        if (held.has(i)) { // the piece you're holding: a bright white outline
          const keep = g; g = main; roundCells(b.cells, -cs * .02, cs * .3, ox + v.c * cs, oy + v.r * cs);
          g.lineWidth = Math.max(3, cs * .09); g.strokeStyle = '#FFFFFF'; g.shadowColor = 'rgba(255,255,255,.8)'; g.shadowBlur = cs * .25; g.stroke(); g.shadowBlur = 0; g = keep;
        }
        if (sc === 1) g.drawImage(sp, x, y, sp.w, sp.h);
        else { const cx = x + sp.w / 2, cy = y + sp.h / 2; g.drawImage(sp, cx - sp.w * sc / 2, cy - sp.h * sc / 2, sp.w * sc, sp.h * sc); }
        if (fuses[i] > 0 && !b.gone) fuseBadge(b, v, fuses[i], t);
      }
      drawLinks();
      g.globalAlpha = 1;
      // hammer/rocket targeting hint
      if (armed) { g.strokeStyle = '#FFD25A'; g.lineWidth = 3; g.setLineDash([8, 6]); g.lineDashOffset = -t * 30; g.beginPath(); g.roundRect(ox - 2, oy - 2, L.w * cs + 4, L.h * cs + 4, 8); g.stroke(); g.setLineDash([]); }
      fxg.setTransform(1, 0, 0, 1, 0, 0); fxg.clearRect(0, 0, fxCv.width, fxCv.height);
      fxg.setTransform(dpr, 0, 0, dpr, dpr * (fbx + ox), dpr * (fby + oy)); // board cells -> effects layer
      for (const p of fx) {
        if (p.t < 0) continue;
        const life = p.life || .7, k = p.t / life, sz = cs * (p.size || .09) * (1 - k * .4);
        fxg.globalAlpha = Math.max(0, 1 - k); fxg.fillStyle = p.color;
        if (p.sq) { fxg.save(); fxg.translate(p.x * cs, p.y * cs); fxg.rotate(p.t * 8 + p.x); fxg.fillRect(-sz, -sz, sz * 2, sz * 2); fxg.restore(); }
        else { fxg.beginPath(); fxg.arc(p.x * cs, p.y * cs, sz, 0, 7); fxg.fill(); }
      }
      fxg.globalAlpha = 1;
      // gates light up as a jelly goes through (or as the ice breaks)
      for (const [gt, f] of gateFlash) {
        const q = gateRect(gt); g.globalAlpha = f * .85; g.fillStyle = '#FFFFFF';
        g.beginPath(); g.roundRect(ox + q.x * cs + 2, oy + q.y * cs + 2, q.w * cs - 4, q.h * cs - 4, cs * .14); g.fill();
      }
      g.globalAlpha = 1;
    }
    function frame(now) {
      const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000;
      if (L) {
        if (phase === 'play' && document.visibilityState === 'visible' && !el.querySelector('.ov')) {
          if (frozenFor > 0) frozenFor = Math.max(0, frozenFor - dt); else {
            timeLeft -= dt;
            fuses.forEach((f, i) => { if (f > 0 && !S.blocks[i].gone) { fuses[i] = f - dt; if (fuses[i] <= 0 && phase === 'play') { fuses[i] = 0; kaboom(i); } } });
          }
          if ((hudT -= dt) <= 0) { hudT = .25; hud(); }
          if (timeLeft <= 0) { timeLeft = 0; timeUp(); }
        }
        // jellies glide along their paths; leaving ones slide out through the gap
        view.forEach((v, i) => {
          const b = S.blocks[i];
          if (v.path.length) { const [tr, tc] = v.path[0], d = Math.hypot(tr - v.r, tc - v.c), step = dt * 36; if (d <= step) { v.r = tr; v.c = tc; v.path.shift(); } else { v.r += (tr - v.r) / d * step; v.c += (tc - v.c) / d * step; } }
          else if (!v.exit && !drag?.members.includes(i)) { const k = Math.min(1, dt * 32); v.r += (b.r - v.r) * k; v.c += (b.c - v.c) * k; if (Math.abs(b.r - v.r) + Math.abs(b.c - v.c) < .01) { v.r = b.r; v.c = b.c; } } // settle onto the square
          if (v.exit && !v.path.length) { const [dr, dc] = DIRS[v.exit]; v.out += dt * 4; v.r += dr * dt * 14; v.c += dc * dt * 14; }
          if (v.pop) v.pop = Math.max(0, v.pop - dt * 3);
        });
        for (const p of fx) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g ?? 9) * dt; p.vx *= 1 - dt * 2.2; p.vy *= 1 - dt * 1.2; }
        for (const [gt, f] of gateFlash) { const v = f - dt * 3.5; if (v <= 0) gateFlash.delete(gt); else gateFlash.set(gt, v); }
        fx = fx.filter(p => p.t < (p.life || .7));
        // only paint when something moved or changed: idle frames cost nothing
        const busy = drag || armed || fx.length || gateFlash.size || (phase === 'play' && fuses.some((f, i) => f > 0 && !S.blocks[i].gone)) || view.some((v, i) => v.path.length || v.pop || (v.exit && v.out < 1) || (!v.exit && (v.r !== S.blocks[i].r || v.c !== S.blocks[i].c)));
        if (busy || needDraw) { draw(t); needDraw = false; }
      }
      raf = requestAnimationFrame(frame);
    }

    for (const ev of ['pointerdown', 'pointerup', 'pointercancel']) cv.addEventListener(ev, () => { needDraw = true; });
    el.addEventListener('click', () => { needDraw = true; }); // buttons: undo, restart, boosters, panels
    const ro = new ResizeObserver(() => { layout(); needDraw = true; }); ro.observe(wrap);
    fetch(new URL('../data/jelly-levels.json', import.meta.url)).then(r => r.json()).then(l => { if (dead) return; LEVELS = l; start(prog.last); raf = requestAnimationFrame(frame); });
    el._jelly = { get fuses() { return fuses; }, get S() { return S; }, get L() { return L; }, moveTo: (i, r, c) => moveTo(i, r, c), reachable: i => reachable(S, i), start, get phase() { return phase; } }; // for the automated checks
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); };
  },
};
