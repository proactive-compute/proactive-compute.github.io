// Every figure is a pure function of time, render(t). One Player per figure drives it from requestAnimationFrame,
// the scrubber, or a direct seek. Figures rest on their last frame, then replay once when scrolled into view.
(() => {
  const Q = (s, r = document) => r.querySelector(s), QA = (s, r = document) => [...r.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg';
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const eo = t => 1 - Math.pow(1 - t, 3), eio = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CSSK = new Set(['fill', 'stroke', 'opacity', 'stop-color']);
  const PAL = { none: '#8A8A8A', p1: '#B4DD59', p2: '#8CCB00', p3: '#56C71D', p4: '#1FC23A', p5: '#10AB42', p6: '#00934A', p7: '#036737', p8: '#053B24',
    o1: '#A6D35C', o2: '#2FAE5C', o3: '#0B6B3A', accent: '#1E9E4A', 'accent-ink': '#0B6B3A', 'pro-fill': '#DDF5E5', react: '#8C7B66', 'react-fill': '#E5DCCD', gen: '#B49C82',
    rule: '#DDDDDD', grid: '#E6E6E6', axis: '#9A9A9A', fg: '#111111', fg2: '#444444', fg3: '#6E6D66', fg4: '#9A9A9A', bg: '#FFFFFF', warn: '#E0603A', rag: '#E6550D', rlm: '#7B2D8E', idle: '#E8E8E8', mark: '#1A1A1A' };
  const pc = v => typeof v === 'string' ? v.replace(/var\(--([\w-]+)\)/g, (m, k) => PAL[k] || m) : v;
  function E(p, tag, a = {}, txt) {
    const e = document.createElementNS(NS, tag); let st = '';
    for (const k in a) { const v = pc(a[k]); if (v == null || k === 'style') continue; if (CSSK.has(k)) st += `${k}:${v};`; else e.setAttribute(k, v); }
    if (st) e.setAttribute('style', st);
    if (a.style) e.setAttribute('style', (e.getAttribute('style') || '') + pc(a.style));
    if (txt != null) e.textContent = txt; if (p) p.appendChild(e); return e;
  }
  const kfmt = v => v >= 1024 ? (v / 1024) + 'k' : String(v);
  const pct = v => (100 * v).toFixed(0) + '%', p100 = v => (100 * v).toFixed(0);
  let uid = 0;
  const RAMP = { 0: 'var(--none)', 64: 'var(--p1)', 256: 'var(--p2)', 1024: 'var(--p3)', 4096: 'var(--p4)', 16384: 'var(--p5)', 32768: 'var(--p6)', 65536: 'var(--p7)', 131072: 'var(--p8)' };
  const ARM = { blocking: ['Reactive', 'var(--none)', '5 4'], free1_p1k: ['1k', 'var(--o1)', null], free1_p4k: ['4k', 'var(--o2)', null], free1_p16k: ['16k', 'var(--o3)', null] };
  const BED = { aime: 'AIME 2024', aime25: 'AIME 2025', aime26: 'AIME 2026', hmmt: 'HMMT', arc: 'ARC-AGI-1', mir: 'MIR-Bench', studybench: 'StudyBench', sweqa_pro: 'SWE-QA-Pro', harvey: 'Harvey LAB' };
  const MODEL = { qwen: 'Qwen3.8-27B', dsv4: 'DeepSeek-V4-Flash', luna: 'gpt-5.6-luna' };
  const arrowHead = (p, x, y, ang, c) => E(p, 'path', { d: 'M-7,-4 L0,0 L-7,4', transform: `translate(${x} ${y}) rotate(${ang})`, fill: 'none', stroke: c, 'stroke-width': 1.6, 'stroke-linecap': 'round' });

  // ── chart: axes, clip-revealed series, riding heads ──────────────────────────────────────────────────────────────
  function chart(svg, o) {
    const g = E(svg, 'g', { transform: `translate(${o.x} ${o.y})` });
    const lx = v => Math.log(v), [x0, x1] = o.xd, [y0, y1] = o.yd;
    const X = o.xs === 'log' ? v => (lx(v) - lx(x0)) / (lx(x1) - lx(x0)) * o.w : v => (v - x0) / (x1 - x0) * o.w;
    const Y = o.ys === 'log' ? v => o.h - (lx(v) - lx(y0)) / (lx(y1) - lx(y0)) * o.h : v => o.h - (v - y0) / (y1 - y0) * o.h;
    (o.yt || []).forEach(([v, l]) => { E(g, 'line', { x1: 0, x2: o.w, y1: Y(v), y2: Y(v), class: 'grid' }); E(g, 'text', { x: -8, y: Y(v) + 4, 'text-anchor': 'end', class: 't-ax' }, l); });
    (o.xt || []).forEach(([v, l]) => { if (!o.noxgrid) E(g, 'line', { x1: X(v), x2: X(v), y1: 0, y2: o.h, class: 'grid' }); E(g, 'text', { x: X(v), y: o.h + 17, 'text-anchor': 'middle', class: 't-ax' }, l); });
    E(g, 'path', { d: `M0,-4 V${o.h} H${o.w}`, fill: 'none', class: 'axis' });
    if (o.sub) E(g, 'text', { x: 0, y: o.title ? -32 : -12, class: 't-sub' }, o.sub);
    if (o.title) E(g, 'text', { x: 0, y: -12, class: 't-title' }, o.title);
    if (o.note) E(g, 'text', { x: o.w, y: -12, 'text-anchor': 'end', class: 't-note' }, o.note);
    if (o.xl) E(g, 'text', { x: o.w / 2, y: o.h + 36, 'text-anchor': 'middle', class: 't-lab' }, o.xl);
    if (o.yl) E(g, 'text', { x: -o.yo || -38, y: o.h / 2, 'text-anchor': 'middle', class: 't-lab', transform: `rotate(-90 ${-o.yo || -38} ${o.h / 2})` }, o.yl);
    const id = 'c' + (++uid), cp = E(E(g, 'defs'), 'clipPath', { id }), cr = E(cp, 'rect', { x: -10, y: -30, width: 0, height: o.h + 60 });
    const layer = E(g, 'g', { 'clip-path': `url(#${id})` }), top = E(g, 'g');
    const S = [];
    const C = {
      g, X, Y, layer, top, w: o.w, h: o.h,
      add(pts, st) {
        const sp = pts.filter(q => q[1] != null).map(([x, y]) => [X(x), Y(y)]), none = st.c === 'var(--none)';
        if (none) { st.dash = st.dash ? '2 6' : st.dash; st.hollow = true; }
        if (st.band) E(layer, 'path', { d: 'M' + st.band.map(([x, y]) => `${X(x)},${Y(y)}`).join(' L') + ' Z', fill: st.c, opacity: .12 });
        E(layer, 'path', { d: 'M' + sp.map(q => q.join(',')).join(' L'), fill: 'none', stroke: st.c, 'stroke-width': st.w || 2.4, 'stroke-dasharray': st.dash, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
        if (st.dots) sp.forEach(([x, y]) => st.shape ? E(layer, 'path', { d: st.shape(x, y, (st.r || 3.8) * 1.25), fill: st.c, stroke: 'var(--mark)', 'stroke-width': 1 }) : E(layer, 'circle', { cx: x, cy: y, r: st.r || 3.8, fill: st.hollow ? '#FFFFFF' : st.c, stroke: st.hollow ? '#8A8A8A' : 'var(--mark)', 'stroke-width': 1 }));
        const head = st.head === false ? null : E(top, 'circle', { r: st.hr || 4.6, fill: st.hollow ? '#FFFFFF' : st.c, stroke: st.hollow ? '#8A8A8A' : 'var(--mark)', 'stroke-width': 1.2 });
        const s = { sp, head, st }; S.push(s); return s;
      },
      reveal(p) {
        const edge = p * o.w; cr.setAttribute('width', p <= 0 ? 0 : p >= 1 ? o.w + 40 : edge + 10);   // the clip starts at x = -10, so its right side is the riding dot
        S.forEach(s => {
          if (!s.head) return; const at = yAt(s.sp, edge);
          s.head.style.opacity = at && p > 0 && p < 1 ? 1 : 0;
          if (at) { s.head.setAttribute('cx', at[0]); s.head.setAttribute('cy', at[1]); }
        });
      },
    };
    return C;
  }
  function yAt(pts, x) {
    if (!pts.length || x < pts[0][0]) return null;
    if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1];
    let i = 0; while (pts[i + 1][0] <= x) i++;
    const [a, b] = [pts[i], pts[i + 1]], f = (x - a[0]) / (b[0] - a[0] || 1);
    return [x, a[1] + f * (b[1] - a[1])];
  }
  const fadeIn = (els, k) => els.forEach(e => { e.style.opacity = k; });
  function legend(svg, x, y, items, gap = 18, title, center) {
    const g = E(svg, 'g'), box = E(g, 'rect', { rx: 9, fill: '#F7F7F7', stroke: '#ECECEC', 'stroke-width': 1.2 }); let cx = x;
    if (title) { const t = E(g, 'text', { x: cx, y: y + 4, class: 't-legt' }, title); cx += (t.getComputedTextLength() || title.length * 6.4) + 14; }
    items.forEach(([lab, c, dash, mk = true, shape]) => {
      const none = c === 'var(--none)';
      E(g, 'line', { x1: cx, x2: cx + 24, y1: y, y2: y, stroke: c, 'stroke-width': 2.6, 'stroke-dasharray': none ? '2 5' : dash, 'stroke-linecap': 'round' });
      if (mk && shape) E(g, 'path', { d: shape(cx + 12, y, 4.4), fill: c, stroke: 'var(--mark)', 'stroke-width': 1 });
      else if (mk) E(g, 'circle', { cx: cx + 12, cy: y, r: 3.6, fill: none ? '#FFFFFF' : c, stroke: none ? '#8A8A8A' : 'var(--mark)', 'stroke-width': 1 });
      const t = E(g, 'text', { x: cx + 31, y: y + 4, class: 't-leg' }, lab); cx += 31 + (t.getComputedTextLength() || lab.length * 6.6) + gap;
    });
    box.setAttribute('x', x - 14); box.setAttribute('y', y - 14); box.setAttribute('height', 28); box.setAttribute('width', cx - gap - x + 28);
    if (center != null) g.setAttribute('transform', `translate(${center - (cx - gap + x) / 2} 0)`);
    return g;
  }
  function spread(labels, minGap) {   // labels: [{y}] sorted top→bottom after this, nudged apart
    labels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < minGap) labels[i].y = labels[i - 1].y + minGap;
    return labels;
  }

  // ── player and controls ──────────────────────────────────────────────────────────────────────────────────────────
  const ANIMATED = new Set(['timeline', 'offline', 'study', 'online', 'sessions', 'tools']);
  class Player {
    constructor(fig) { this.fig = fig; this.t = fig.dur; this.playing = false; fig.player = this; }
    play(from) {
      if (this.fig.still) return this.seek(this.fig.dur);
      this.fig.paused = false; if (from != null) this.t = from; if (this.t >= this.fig.dur) this.t = 0;
      if (this.playing) return; this.playing = true; this.sync();
      let last = performance.now();
      const tick = now => {
        if (!this.playing) return;
        this.t = Math.min(this.fig.dur, this.t + (now - last)); last = now; this.seek(this.t);
        if (this.t >= this.fig.dur) return this.stop();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    seek(t) { this.t = t; this.fig.render(t); this.sync(); if (this.fig.scrub) { this.fig.scrub.value = Math.round(t / this.fig.dur * 1000); this.fig.scrub.style.setProperty('--v', (100 * t / this.fig.dur).toFixed(2) + '%'); } }
    stop() { this.playing = false; this.sync(); }
    sync() { if (this.fig.scrub) this.fig.scrub.classList.toggle('paused', !!this.fig.paused); if (this.fig.btn) { const end = !this.playing && this.t >= this.fig.dur; { const st = this.playing ? 'pause' : end ? 'replay' : 'play'; if (this.fig.btn.dataset.st !== st) { this.fig.btn.dataset.st = st; this.fig.btn.setAttribute('aria-label', st === 'pause' ? 'Pause' : st === 'replay' ? 'Replay' : 'Play'); this.fig.btn.innerHTML = st === 'pause' ? '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" style="width:12px;height:12px;display:block;margin:auto;pointer-events:none"><rect x="4.5" y="3" width="2" height="10" rx="1" fill="currentColor"/><rect x="9.5" y="3" width="2" height="10" rx="1" fill="currentColor"/></svg>' : st === 'replay' ? '↻' : '▶'; } }; this.fig.btn.setAttribute('aria-label', this.playing ? 'Pause' : end ? 'Replay' : 'Play'); } }
  }
  function controls(el, fig, { scrub = true, extra } = {}) {
    // pickers sit above the figure; the player (play, replay, scrubber) sits below it, like a video
    const bar = document.createElement('div'); bar.className = 'ctl'; if (extra) { el.prepend(bar); extra(bar); }
    fig.still = !ANIMATED.has(el.dataset.fig); if (fig.still) return bar;
    const pl = document.createElement('div'); pl.className = 'ctl player'; Q('.stage', el).after(pl);
    // a play / pause / replay button in front of the scrubber, so it is obvious the figure is animated
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pp'; b.textContent = '▶'; b.setAttribute('aria-label', 'Play'); pl.appendChild(b); fig.btn = b;
    b.addEventListener('click', () => { const P = fig.player; if (P.playing) { fig.paused = true; P.stop(); } else P.play(P.t >= fig.dur ? 0 : null); });
    // a scrubber that works like a video play bar: click or drag anywhere to seek; if the figure was playing it keeps playing after you let go
    if (scrub) {
      const s = document.createElement('input'); s.type = 'range'; s.min = 0; s.max = 1000; s.value = 1000; s.setAttribute('aria-label', 'Animation time'); pl.appendChild(s); fig.scrub = s;
      let was = false;
      s.addEventListener('pointerdown', () => { was = fig.player.playing; fig.player.stop(); });
      s.addEventListener('input', () => { if (fig.player.playing) { was = true; fig.player.stop(); } fig.player.seek(s.value / 1000 * fig.dur); });
      const done = () => { if (was) { was = false; fig.paused = false; fig.player.play(); } else fig.paused = true; };
      s.addEventListener('pointerup', done); s.addEventListener('change', () => { if (was) done(); });
      s.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'k') { e.preventDefault(); fig.player.playing ? (fig.paused = true, fig.player.stop()) : fig.player.play(fig.player.t >= fig.dur ? 0 : null); } });
    }
    const ro = document.createElement('span'); ro.className = 'ro'; pl.appendChild(ro); fig.ro = ro;
    return bar;
  }
  // a picker change replays the figure; with reduced motion it jumps to the final frame instead
  const replay = fig => REDUCED ? fig.player.seek(fig.dur) : fig.player.play(0);
  const seg = (bar, label, opts, cur, on) => {
    const w = document.createElement('span'); w.className = 'seg'; w.setAttribute('role', 'group'); w.setAttribute('aria-label', label); bar.appendChild(w);
    opts.forEach(([v, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.classList.toggle('on', v === cur);
      b.addEventListener('click', () => { QA('button', w).forEach(x => x.classList.toggle('on', x === b)); on(v); }); w.appendChild(b); });
  };
  function fresh(el, vb) { const old = Q('svg', el); if (old) old.remove(); const svg = E(null, 'svg', { viewBox: vb, role: 'img', 'aria-label': el.dataset.alt || '' }); Q('.stage', el).appendChild(svg); return svg; }

  // ── E(P): log2-weighted trapezoid area of accuracy over T ────────────────────────────────────────────────────────
  const Eff = (T, a) => { let s = 0, w = 0; for (let k = 0; k < T.length - 1; k++) { if (a[k] == null || a[k + 1] == null) continue; const wk = Math.log2(T[k + 1] / T[k]); s += wk * (a[k] + a[k + 1]) / 2; w += wk; } return s / w; };
  const nT = (m, b) => m === 'luna' ? 5 : 7;   // paper fig2/fig49: Harvey uses all 7 T; luna was run to 16k

  const FIGS = {};
  // 1. teaser ───────────────────────────────────────────────────────────────────────────────────────────────────────
  FIGS.teaser = (el, D) => {
    const model = 'dsv4';   // headline figure: DeepSeek-V4-Flash only
    const fig = { dur: 1, render: () => {} };
    const band = (C, lo, hi, xs, c) => E(C.g, 'path', { d: 'M' + xs.map((x, i) => `${C.X(x)},${C.Y(hi[i])}`).join(' L') + ' L' + xs.map((x, i) => `${C.X(x)},${C.Y(lo[i])}`).reverse().join(' L') + ' Z', fill: c, 'fill-opacity': .16, stroke: 'none' });
    function build() {
      const nar = el.clientWidth < 600, svg = fresh(el, nar ? '0 0 480 880' : '0 0 960 420'), H = D.head[model], n = nT(model, 'sweqa_pro'), T = D.T.slice(0, n);
      const off = [['0', 'No Study', 'var(--none)', '5 4'], ['4096', '4k', 'var(--p3)'], ['16384', '16k', 'var(--p6)'], ['131072', '128k', 'var(--p8)']];
      const all = off.flatMap(([p]) => H.off[p].slice(0, n)).concat(H.band ? Object.values(H.band).flat(2) : []);
      const ylo = Math.max(0, Math.floor(Math.min(...all) * 10 - .5) / 10), yhi = Math.min(1, Math.ceil(Math.max(...all) * 10 + .3) / 10);
      const L = chart(svg, { x: nar ? 64 : 70, y: 46, w: nar ? 390 : 360, h: 260, xs: 'log', xd: [64, T[n - 1]], yd: [ylo, yhi], xt: T.map(t => [t, kfmt(t)]), yt: Array.from({ length: Math.round((yhi - ylo) * 10) + 1 }, (_, i) => ylo + i / 10).map(v => [v, p100(v)]), title: 'Studying Before the Task Arrives', sub: `SWE-QA-Pro, ${MODEL[model]}`, xl: 'Test Budget T', yl: 'Accuracy (%)', yo: 40 });
      const R = chart(svg, { x: nar ? 64 : 570, y: nar ? 506 : 46, w: nar ? 390 : 360, h: 260, xd: [0, 120], yd: [0, 100], xt: [0, 30, 60, 90, 120].map(t => [t, String(t)]), yt: [0, 25, 50, 75, 100].map(v => [v, String(v)]), title: 'Preparing While Waiting for Tools', sub: H.on ? `8 MLE-Bench Tasks, ${MODEL[model]}` : 'Not in the online run', xl: 'Session Time (min)', yl: 'Runs Above Median Human (%)', yo: 40 });
      if (H.band) off.forEach(([p, , c]) => band(L, H.band[p].map(v => v[0]), H.band[p].map(v => v[1]), T, pc(c)));
      off.forEach(([p, , c, d]) => L.add(T.map((t, i) => [t, H.off[p][i]]), { c, dash: d, dots: true, hollow: p === '0', w: p === '131072' ? 2.8 : 2.2, head: false }));
      L.reveal(1);
      legend(svg, 84, nar ? 400 : 406, off.map(([, l, c, d]) => [l, c, d]), 12, nar ? null : 'Proactive Budget P:', nar ? 240 : 250);
      const v0 = H.off['0'][0], v1 = H.off['131072'][0], xa = L.X(64) + 16, g = E(L.top, 'g');
      E(g, 'line', { x1: xa, x2: xa, y1: L.Y(v0) - 4, y2: L.Y(v1) + 6, stroke: '#555555', 'stroke-width': 1.4 }); arrowHead(g, xa, L.Y(v1) + 5, -90, '#555555');
      const ym = L.Y(Math.max(ylo + .08, v0 - .02));
      E(g, 'text', { x: xa + 10, y: ym - 16, class: 't-strong t-halo', style: 'fill:#053B24' }, `${pct(v1)} at T = 64`); E(g, 'text', { x: xa + 10, y: ym, class: 't-lab t-halo' }, `vs ${pct(v0)}, no study`);
      const best = i => Math.max(...['4096', '16384', '131072'].map(p => H.off[p][i])), full = T.find((t, i) => H.off['0'][i] >= best(i));
      if (full) E(g, 'text', { x: L.w - 4, y: L.Y(ylo + (yhi - ylo) * .4), 'text-anchor': 'end', class: 't-note' }, `No study needs ${kfmt(full)} tokens to catch up`);
      if (H.band) E(g, 'text', { x: L.w - 4, y: L.h - 8, 'text-anchor': 'end', class: 't-note' }, 'Bands: 95% CI over contexts');
      if (!H.on) return;
      const ARMS = ['blocking', 'free1_p1k', 'free1_p4k', 'free1_p16k'], G = H.on.blocking.m.map((_, i) => i);
      ARMS.forEach(a => band(R, H.on[a].lo, H.on[a].hi, G, pc(ARM[a][1])));
      ARMS.forEach(a => R.add(G.map(i => [i, H.on[a].m[i]]), { c: ARM[a][1], dash: ARM[a][2], w: a === 'free1_p16k' ? 2.8 : 2.2, head: false }));
      R.reveal(1);
      legend(svg, 584, nar ? 860 : 406, ARMS.map(a => [ARM[a][0], ARM[a][1], ARM[a][2]]), 10, nar ? null : 'Proactive Budget P:', nar ? 240 : 736);
      const ta = H.on.free1_p16k.t50, tb = H.on.blocking.t50, r = E(R.top, 'g'), yA = R.Y(14);
      [ta, tb].forEach(t => { E(r, 'line', { x1: R.X(t), x2: R.X(t), y1: R.Y(50) + 6, y2: yA, stroke: '#777777', 'stroke-dasharray': '3 3' }); E(r, 'circle', { cx: R.X(t), cy: R.Y(50), r: 5, fill: t === ta ? '#053B24' : '#FFFFFF', stroke: t === ta ? '#1A1A1A' : '#777777', 'stroke-width': 1.4 }); });
      E(r, 'line', { x1: R.X(tb), x2: R.X(ta) + 6, y1: yA, y2: yA, stroke: '#555555', 'stroke-width': 1.4 }); arrowHead(r, R.X(ta) + 5, yA, 180, '#555555');
      E(r, 'text', { x: (R.X(ta) + R.X(tb)) / 2, y: yA + 18, 'text-anchor': 'middle', class: 't-strong t-halo', style: 'fill:#053B24' }, `${(tb / ta).toFixed(1)}× faster`);
      E(r, 'text', { x: R.X(4), y: R.Y(95), class: 't-lab' }, 'Half of seeds beat median human:');
      E(r, 'text', { x: R.X(4), y: R.Y(87), class: 't-strong', style: 'fill:#053B24' }, `16k tokens: ${ta} min`); E(r, 'text', { x: R.X(4), y: R.Y(79), class: 't-strong', style: 'fill:#777777' }, `Reactive: ${tb} min`);
      E(r, 'text', { x: R.w - 4, y: R.h - 8, 'text-anchor': 'end', class: 't-note' }, 'Bands: 95% CI over seeds');
    }
    build();
    return fig;
  };

  FIGS.timeline = el => {
    // the paper's method figure (Fig. 2, Oct 27): environment and agent lanes for a proactive and a reactive agent; a playhead draws it left to right
    const nar = el.clientWidth < 600, F = nar ? 1.35 : 1, svg = fresh(el, nar ? '120 0 1490 800' : '0 0 1610 790');
    const RF = '#E6DDD0', RS = '#7A6650', PF = '#DDF3E3', PS = '#2E9E4A', GI = '#1E8A47', ink = '#222222';
    const defs = E(svg, 'defs'), pat = E(defs, 'pattern', { id: 'hatch2', width: 10, height: 10, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    E(pat, 'rect', { width: 10, height: 10, fill: '#F2F2F0' }); E(pat, 'line', { x1: 0, y1: 0, x2: 0, y2: 10, stroke: '#A8A8A4', 'stroke-width': 2.2 });   // idle: grey hatch on a light-grey ground
    const T = (g, x, y, t, st = '', a = 'start') => E(g, 'text', { x, y, 'text-anchor': a, style: `font-size:${24 * F}px;fill:${ink};${st}` }, t);
    const items = [], boxes = [];
    const item = (x0, g) => { items.push({ x0, g }); g.style.opacity = 0; return g; };
    const box = (x, y, w, h, kind, label, lst) => { const fill = kind === 'r' ? RF : kind === 'p' ? PF : kind === 'e' ? '#FFFFFF' : 'url(#hatch2)', st = kind === 'r' ? RS : kind === 'p' ? PS : kind === 'e' ? '#BBBBBB' : '#7E7E7A';
      const r = E(svg, 'rect', { x, y, width: 0, height: h, rx: 5, fill, stroke: st, 'stroke-width': 1.8, 'stroke-dasharray': kind === 'i' ? '7 4' : null });
      const t = label ? (Array.isArray(label) ? label : [label]).map((l, k, a) => T(svg, x + w / 2, y + h / 2 + 8 * F + (k - (a.length - 1) / 2) * 26 * F, l, lst || `font-weight:${kind === 'p' ? 800 : 400};fill:${kind === 'p' ? GI : ink}`, 'middle')) : [];
      t.forEach(e => e.style.opacity = 0); boxes.push({ r, x, w, t }); };
    const curve = (g, x1, y1, x2, y2, c = '#555555') => { E(g, 'path', { d: `M${x1},${y1} C${x1 + 18},${y1} ${x2 - 18},${y1} ${x2 - 14},${(y1 + y2) / 2} S${x2 - 18},${y2} ${x2},${y2}`, fill: 'none', stroke: c, 'stroke-width': 2.4 });
      const d = y2 > y1 ? 1 : -1; E(g, 'path', { d: `M${x2 + 2},${y2} l-12,-6 v12Z`.replace('l-12,-6 v12Z', `l-11,${-6} v12Z`), fill: c }); };
    const up = (g, x1, y1, x2, y2) => { E(g, 'path', { d: `M${x1},${y1} C${x1 + 26},${y1} ${x2 - 6},${y1} ${x2 - 6},${(y1 + y2) / 2} S${x2},${y2} ${x2 + 12},${y2}`, fill: 'none', stroke: '#222222', 'stroke-width': 2.4 }); E(g, 'path', { d: `M${x2 + 20},${y2} l-11,-6 v12Z`, fill: '#222222' }); };
    const docs = (g, x, y) => { [[8, -8], [4, -4], [0, 0]].forEach(([dx, dy]) => { E(g, 'rect', { x: x - 18 + dx, y: y - 24 + dy, width: 30, height: 38, rx: 3, fill: '#FFFFFF', stroke: '#333333', 'stroke-width': 2 }); }); [0, 1, 2, 3].forEach(k => E(g, 'line', { x1: x - 12, x2: x + 6, y1: y - 14 + k * 7, y2: y - 14 + k * 7, stroke: '#333333', 'stroke-width': 1.8 })); };
    const person = (g, x, y) => { E(g, 'circle', { cx: x - 12, cy: y - 2, r: 8, fill: '#FFFFFF', stroke: '#333333', 'stroke-width': 2.2 }); E(g, 'path', { d: `M${x - 26},${y + 24} q14,-24 28,0`, fill: 'none', stroke: '#333333', 'stroke-width': 2.2 });
      E(g, 'rect', { x: x + 2, y: y - 32, width: 30, height: 24, rx: 6, fill: '#FFFFFF', stroke: '#333333', 'stroke-width': 2 }); E(g, 'text', { x: x + 17, y: y - 13, 'text-anchor': 'middle', style: 'font-size:18px;font-weight:800;fill:#333333' }, '?'); };
    const call = (g, x, y, n, label) => { E(g, 'circle', { cx: x, cy: y, r: 22, fill: GI }); E(g, 'text', { x, y: y + 9, 'text-anchor': 'middle', style: 'font-size:24px;font-weight:800;fill:#FFFFFF' }, n);
      const t = E(g, 'text', { x: x + 40, y: y + 9, style: `font-size:${24 * F}px;font-weight:800;font-style:italic;fill:#13633A` }, label); E(g, 'rect', { x: x + 30, y: y + 14, width: label.length * 11.2 * F + 20, height: 4, rx: 2, fill: '#BFE5C8' }); };
    // legend and phase titles
    const lg = E(svg, 'g'); [[RF, RS, 'Reactive compute', 420], [PF, PS, 'Proactive compute', 750], ['url(#hatch2)', '#7E7E7A', 'Idle time', 1090]].forEach(([f, s2, l, x]) => { E(lg, 'rect', { x, y: 4, width: 36, height: 24, rx: 4, fill: f, stroke: s2, 'stroke-width': 1.6 }); T(lg, x + 50, 25, l); });
    T(svg, 412, 88, 'Offline', 'font-size:' + 30 * F + 'px;font-style:italic', 'middle'); T(svg, 1128, 88, 'Online', 'font-size:' + 30 * F + 'px;font-style:italic', 'middle');
    E(svg, 'line', { x1: 580, x2: 580, y1: 110, y2: 715, stroke: '#9A9A9A', 'stroke-width': 1.6, 'stroke-dasharray': '6 5' });
    // two lanes: [label, colour, env y, agent y, boxes, env boxes, arrow labels, end x]
    const LANES = [
      ['Proactive agent', GI, 178, 313, [[305, 260, 'p', ['Study S', 'P']], [607, 109, 'r'], [768, 152, 'p', 'Prepare'], [973, 107, 'r'], [1132, 152, 'p', 'Prepare'], [1337, 106, 'r']], [[768, 150], [1131, 150]], [[597, 'tool call a₁'], [955, 'result o₁'], [1115, 'a₂'], [1318, 'o₂']], 1480],
      ['Reactive agent', '#7A5A3A', 505, 640, [[305, 260, 'i'], [607, 184, 'r'], [843, 145, 'i'], [1040, 169, 'r'], [1258, 146, 'i'], [1456, 107, 'r']], [[843, 142], [1258, 144]], [[672, 'tool call a₁'], [1022, 'result o₁'], [1197, 'a₂'], [1438, 'o₂']], 1588]];
    LANES.forEach(([name, col, ey, ay, bx, ex, labs, endx]) => {
      if (nar) T(svg, 240, ey - 52, name, `font-size:${28 * F}px;font-weight:800;fill:${col}`);   // phone: the lane name sits above its block, the label column is cropped
      else { T(svg, 222, ey + 9, 'Environment', 'font-size:28px;font-weight:800', 'end'); T(svg, 222, ay + 9, name, `font-size:28px;font-weight:800;fill:${col}`, 'end'); }
      E(svg, 'line', { x1: 232, x2: 1595, y1: ey, y2: ey, stroke: '#D0D0D0', 'stroke-width': 2 }); E(svg, 'line', { x1: 232, x2: 1595, y1: ay, y2: ay, stroke: '#D0D0D0', 'stroke-width': 2 });
      const g0 = item(240, E(svg, 'g')); docs(g0, 278, ey); T(g0, 258, ey + 70, 'context C', 'font-style:italic;fill:#666666', 'end'); curve(g0, 280, ey + 22, 303, ay);
      const g1 = item(570, E(svg, 'g')); person(g1, 580, ey); T(g1, 562, ey + 70, 'task q', 'font-style:italic;fill:#666666', 'end'); curve(g1, 582, ey + 26, 605, ay);
      bx.forEach(([x, w, k, l]) => box(x, ay - 40, w, 80, k, k === 'i' ? 'Idle' : k === 'p' && Array.isArray(l) ? null : l, k === 'i' ? 'font-weight:800;font-style:italic;fill:#55554F;paint-order:stroke;stroke:#F2F2F0;stroke-width:6px' : undefined));
      if (name === 'Proactive agent') { const g = item(320, E(svg, 'g')); const st = E(g, 'text', { x: 435, y: ay + 9, 'text-anchor': 'middle', style: `font-size:${26 * F}px;font-weight:800;fill:${GI}` }, 'Study S'); E(st, 'tspan', { dy: 8, style: `font-size:${17 * F}px` }, 'P'); }
      ex.forEach(([x, w]) => box(x, ey - 38, w, 76, 'e', ['Environment', 'processing'], 'font-weight:400;font-size:22px'));
      labs.forEach(([x, l]) => { const g = item(x, E(svg, 'g')); T(g, x, ey + 70, l, 'font-style:italic;fill:#555555'); });
      const rs = bx.filter(b => b[2] === 'r');
      rs.forEach((b, k) => { const g = item(b[0] + b[1], E(svg, 'g')); const xe = b[0] + b[1];
        if (k < ex.length) { up(g, xe, ay, ex[k][0] - 20, ey); E(g, 'path', { d: `M${ex[k][0] + ex[k][1]},${ey} C${ex[k][0] + ex[k][1] + 24},${ey} ${ex[k][0] + ex[k][1] + 4},${ey} ${ex[k][0] + ex[k][1] + 4},${(ey + ay) / 2} S${rs[k + 1][0] - 24},${ay} ${rs[k + 1][0] - 10},${ay}`, fill: 'none', stroke: '#555555', 'stroke-width': 2.4 }); E(g, 'path', { d: `M${rs[k + 1][0] - 2},${ay} l-11,-6 v12Z`, fill: '#555555' }); }
        else { up(g, xe, ay, endx - 6, ey); E(g, 'circle', { cx: endx, cy: ey, r: 6, fill: '#111111' }); } });
    });
    // the three takeaways appear one by one once the playhead has crossed the figure
    const c1 = E(svg, 'g'); c1.style.opacity = 0; call(c1, 628, 387, '1', 'Better utilizes idle time');
    const fin = E(svg, 'g'); fin.style.opacity = 0;
    E(fin, 'line', { x1: 1480, x2: 1480, y1: 190, y2: 765, stroke: GI, 'stroke-width': 2, 'stroke-dasharray': '7 5' }); E(fin, 'line', { x1: 1588, x2: 1588, y1: 517, y2: 765, stroke: '#555555', 'stroke-width': 2, 'stroke-dasharray': '7 5' });
    E(fin, 'line', { x1: 1580, x2: 1496, y1: 760, y2: 760, stroke: GI, 'stroke-width': 2.4 }); E(fin, 'path', { d: 'M1486,760 l12,-6 v12Z', fill: GI });
    call(fin, 1052, 736, '2', 'Earlier task completion');
    const c3 = E(svg, 'g'); c3.style.opacity = 0; call(c3, 1282, 82, '3', 'Better performance');
    const head = E(svg, 'line', { y1: 110, y2: 715, stroke: '#111111', 'stroke-width': 1.5, opacity: .3 });
    const fig = { dur: 9600, render: t => {
      const hx = 240 + 1360 * eio(clamp(t / 6800)); head.setAttribute('x1', hx); head.setAttribute('x2', hx); head.style.opacity = hx > 241 && hx < 1599 ? .3 : 0;
      boxes.forEach(({ r, x, w, t: tx }) => { r.setAttribute('width', Math.max(0, Math.min(w, hx - x))); tx.forEach(e => e.style.opacity = clamp((hx - x - w / 2) / 40)); });
      items.forEach(({ x0, g }) => g.style.opacity = clamp((hx - x0) / 40));
      [c1, fin, c3].forEach((g, k) => { g.style.opacity = eo(clamp((t - 7000 - 800 * k) / 600)); });
    } };
    return fig;
  };

  // 3. one real study, collapsed into a book and handed to three sessions (replaces the old study + sessions figures) ──
  // a closed book, centred on 0,0, about 76 x 54; the cover says what is in it
  const studyBook = (p, label, bare) => {   // bare: no cover text (the small copies in each session, where text would be ~3 px)
    const g = E(p, 'g');
    E(g, 'rect', { x: -32, y: -24, width: 68, height: 50, rx: 3, fill: '#FFFFFF', stroke: '#6E6D66', 'stroke-width': 1.2 });
    [-14, -6, 2, 10, 18].forEach(y => E(g, 'line', { x1: 30, x2: 35, y1: y, y2: y, stroke: '#BBBBBB', 'stroke-width': 1 }));
    E(g, 'rect', { x: -38, y: -28, width: 66, height: 52, rx: 4, fill: 'var(--p6)', stroke: 'var(--mark)', 'stroke-width': 1.2 });
    E(g, 'rect', { x: -38, y: -28, width: 9, height: 52, rx: 3, fill: 'var(--p7)' });
    if (bare) return g;
    E(g, 'text', { x: 0, y: -4, 'text-anchor': 'middle', class: 't-strong', style: 'font-size:12px;fill:#FFFFFF' }, 'Study');
    E(g, 'text', { x: 0, y: 12, 'text-anchor': 'middle', class: 't-lab', style: 'font-size:11px;fill:#FFFFFF' }, label);
    return g;
  };
  const wrapWords = (s, n) => s.split(' ').reduce((a, w) => { const l = a[a.length - 1]; if (l && (l + ' ' + w).length <= n) a[a.length - 1] = l + ' ' + w; else a.push(w); return a; }, []);
  FIGS.study = (el, D) => {
    const nar = el.clientWidth < 600, S = D.study, P = S.p, ev = S.ev.filter(e => e[0] <= P), N = ev.length;
    const svg = fresh(el, nar ? '0 0 480 950' : '0 0 960 525');
    const RC = { 1024: 'var(--p2)', 4096: 'var(--p4)', 16384: 'var(--p6)' };
    // phase 1 layout: robot | live trace | file tree; phase 2: book on top, split view (with the study | no study) below
    // phase 1 fills the height phase 2 needs (no empty band above the player); phones use larger type (fonts are in viewBox units)
    const L = nar ? { sx: 14, sy: 50, sw: 104, tx: 20, ty: 200, tw: 440, th: 322, cx: 262, cy: 724, sc: 228, sv: 188, ky: 872, bx: 240, by: 82, fs: 15, hf: 13, hh: 30, lf: 14, ff: 15, kf: 14, bf: 14 }
                  : { sx: 6, sy: 190, sw: 172, tx: 196, ty: 46, tw: 360, th: 404, cx: 778, cy: 282, sc: 186, sv: 188, ky: 490, bx: 245, by: 86, fs: 12, hf: 11, hh: 26, lf: 12, ff: 13.5, kf: 13.5, bf: 12 };
    const title = E(svg, 'text', { x: 20, y: 24, class: 't-title' });
    // speed badge, top left, under the title: a drawn fast-forward icon and the speed, shown only while the trace is fast-forwarded
    // (on phones it sits top right, clear of the robot and its thought bubbles)
    const BDX = nar ? 342 : 20, BDY = nar ? 40 : 36, badge = E(svg, 'g', { opacity: 0 }), bdg = E(badge, 'g', { transform: `translate(${BDX - 20} ${BDY - 36})` });
    E(bdg, 'rect', { x: 20, y: 36, width: 118, height: 42, rx: 21, fill: '#111111' });
    E(bdg, 'path', { d: 'M36,46 L50,57 L36,68 Z M51,46 L65,57 L51,68 Z', fill: '#FFFFFF', 'stroke-linejoin': 'round' });
    const badgeT = E(bdg, 'text', { x: 73, y: 66, class: 't-strong study-speed' });
    // ── phase 1: robot, trace, tree ──
    const p1 = E(svg, 'g'), robot = E(p1, 'g'), term = E(p1, 'g'), tree = E(p1, 'g');
    const img = E(robot, 'image', { href: 'robot_study_hair.png', x: L.sx, y: L.sy, width: L.sw, height: L.sw * 444 / 340 });
    // thought bubbles above the robot's head while it studies: each holds the file being read; they pop in and out
    // on a clock that speeds up with the fast-forward (2.5x at 4x, 6x at 16x), so they come and go faster
    // at most two bubbles are alive at once and they alternate between two slots on separate rows, so they never overlap
    // each other, the speed badge, the title or the terminal (phones: to the right of the head, left of the badge)
    const HX = L.sx + L.sw * .5, HY = L.sy + L.sw * 1.306 * .2, SLOTS = nar ? [[206, 62], [250, 148]] : [[62, 106], [130, 166]], XMIN = nar ? 124 : 4, XMAX = nar ? 334 : 188;
    const cloud = (g, w) => { const a2 = w / 2;   // a cloud: flat-ish bottom, two bumps on the sides, three on top
      E(g, 'path', { d: `M${-a2 + 12},13 L${a2 - 12},13 A11,11 0 0,0 ${a2 - 6},-6 A13,13 0 0,0 ${a2 * .3},-15 A14,14 0 0,0 ${-a2 * .25},-16 A12,12 0 0,0 ${-a2 + 6},-5 A10,10 0 0,0 ${-a2 + 12},13 Z`, fill: '#FFFFFF', stroke: '#9AA49E', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }); };
    const bub = SLOTS.map(() => { const g = E(robot, 'g', { opacity: 0 }), d1 = E(g, 'circle', { r: 2.6, fill: '#FFFFFF', stroke: '#9AA49E', 'stroke-width': 1.2 }), d2 = E(g, 'circle', { r: 4, fill: '#FFFFFF', stroke: '#9AA49E', 'stroke-width': 1.2 }), c = E(g, 'g'), tx = E(c, 'text', { 'text-anchor': 'middle', y: L.bf * .3, class: 't-mono', style: `font-size:${L.bf}px;fill:#1E5C38;font-weight:600` }); return { g, d1, d2, c, tx, lab: null, w: 60 }; });
    const readAt = tk => { const j = ev.findIndex(e => e[0] >= tk); for (let q = (j < 0 ? N : j); q >= 0; q--) { const e = ev[q]; if (e && e[1] === 'c') { const m = e[2].match(/([\w.-]+\.\w+)/g); if (m) { const f = m[m.length - 1]; return f.length > 13 ? f.slice(0, 12) + '…' : f; } } } return 'repo/'; };
    // the terminal is plain SVG (iOS Safari mis-scales HTML inside foreignObject): a dark box, a header bar, and the trace
    // as wrapped monospace lines stacked from the bottom; only whole lines that fit under the header are drawn
    const MONO = "font-family:'JetBrains Mono',ui-monospace,Menlo,monospace";
    E(term, 'rect', { x: L.tx, y: L.ty, width: L.tw, height: L.th, rx: 8, fill: '#1C1D1A' });
    E(term, 'rect', { x: L.tx, y: L.ty, width: L.tw, height: L.hh, rx: 8, fill: '#26282A' }); E(term, 'rect', { x: L.tx, y: L.ty + L.hh - 8, width: L.tw, height: 8, fill: '#26282A' });
    const hl = E(term, 'text', { x: L.tx + 10, y: L.ty + L.hh / 2 + L.hf * .36, style: `${MONO};font-size:${L.hf}px;fill:#8FD49A` });
    const hr = E(term, 'text', { x: L.tx + L.tw - 10, y: L.ty + L.hh / 2 + L.hf * .36, 'text-anchor': 'end', style: `${MONO};font-size:${L.hf}px;fill:#8FD49A` });
    const body = E(term, 'g'), LH = L.fs * 1.45, MAXC = Math.floor((L.tw - 24) / (L.fs * .61)), WTOP = L.ty + L.hh + 4, WBOT = L.ty + L.th - 10;
    const wrapC = t => { const out = []; let cur = ''; t.split(' ').forEach(w => { while (w.length > MAXC) { if (cur) { out.push(cur); cur = ''; } out.push(w.slice(0, MAXC)); w = w.slice(MAXC); }
      if (!cur) cur = w; else if (cur.length + 1 + w.length <= MAXC) cur += ' ' + w; else { out.push(cur); cur = w; } }); if (cur) out.push(cur); return out; };
    const PX = x => L.cx + x * L.sc, PY = y => L.cy + y * L.sv, key = (x, y) => x.toFixed(3) + ',' + y.toFixed(3);
    const files = S.tree.files.filter(f => f.rung <= P), at = {}; files.forEach(f => at[key(...f.xy)] = f.ev);
    S.tree.dirs.forEach(d => { const fs = files.filter(f => f.n.startsWith(d.name)); at[key(...d.xy)] = fs.length ? Math.min(...fs.map(f => f.ev ?? N)) : 0; });
    const fev = f => f.ev ?? Math.max(0, ev.findIndex(e => e[0] >= f.rung * .75));   // 3 files have no logged read event: place them inside their rung
    const kids = {}, fileEv = {}; S.tree.edges.forEach(([a, b]) => (kids[key(...a)] = kids[key(...a)] || []).push(b)); files.forEach(f => fileEv[key(...f.xy)] = fev(f));
    const memo = {}, sub = v => { const kk = key(...v); if (kk in memo) return memo[kk]; let m = fileEv[kk] ?? Infinity; (kids[kk] || []).forEach(b => m = Math.min(m, sub(b))); return memo[kk] = m; };   // earliest read below a node
    const SEG = 70, depth = {}; S.tree.edges.forEach(([, b, d]) => depth[key(...b)] = d);   // ms per edge of the growing stroke
    const MAXD = Math.max(1, ...S.tree.edges.map(e => e[2] || 1));
    S.tree.edges.forEach(([a, b]) => E(tree, 'line', { x1: PX(a[0]), y1: PY(a[1]), x2: PX(b[0]), y2: PY(b[1]), stroke: '#DCDCD6', 'stroke-width': 1 }));
    S.tree.edges.forEach(([, b]) => { const kk = key(...b); if (!kids[kk] && !(kk in fileEv)) E(tree, 'circle', { cx: PX(b[0]), cy: PY(b[1]), r: 2.2, fill: '#D6D6D0' }); });   // unread files: faint dots
    const edges = S.tree.edges.map(([a, b, d]) => ({ a, b, d, ev: sub(b), e: E(tree, 'line', { x1: PX(a[0]), y1: PY(a[1]), x2: PX(a[0]), y2: PY(a[1]), stroke: 'var(--p4)', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0 }) }));
    E(tree, 'circle', { cx: PX(0), cy: PY(0), r: 5, fill: '#444444' });
    const nodes = files.map(f => ({ c: E(tree, 'circle', { cx: PX(f.xy[0]), cy: PY(f.xy[1]), r: 0, fill: RC[f.rung], stroke: 'var(--mark)', 'stroke-width': .8 }), ev: fev(f), d: depth[key(...f.xy)] || 1 }));
    S.tree.dirs.filter(d => ['cekit/', 'tests/', 'docs/'].includes(d.name)).forEach(d => E(tree, 'text', { x: PX(d.xy[0]) + 6, y: PY(d.xy[1]) - 6, class: 't-mono', style: `font-size:${L.lf}px;fill:#555555;paint-order:stroke;stroke:#FFFFFF;stroke-width:4px;stroke-linejoin:round` }, d.name));   // white halo over the green strokes
    const filT = E(tree, 'text', { x: nar ? 460 : L.cx - 170, y: nar ? 108 : 50, 'text-anchor': nar ? 'end' : 'start', class: 't-mono', style: `font-size:${L.ff}px;fill:#555555` });
    const key1 = E(p1, 'g');   // which study budget first reads each file
    { const ks = `font-size:${L.kf}px`, t = E(key1, 'text', { x: 0, y: 4, class: 't-lab', style: ks }, 'File first read by the study at:'), tw = t.getComputedTextLength() || 190;
      // phones: the key takes two centred lines (title, then the three swatches)
      const row = E(key1, 'g'); let x = nar ? 0 : tw + 12;
      [['1k', 1024], ['4k', 4096], ['16k', 16384]].forEach(([l, r]) => { E(row, 'circle', { cx: x + 4, cy: 0, r: 5, fill: RC[r], stroke: 'var(--mark)', 'stroke-width': .8 }); const u = E(row, 'text', { x: x + 14, y: 4, class: 't-lab', style: ks }, l + ' tokens'); x += 14 + (u.getComputedTextLength() || 50) + 16; });
      if (nar) { t.setAttribute('x', 240); t.setAttribute('text-anchor', 'middle'); row.setAttribute('transform', `translate(${240 - (x - 16) / 2} 26)`); key1.setAttribute('transform', `translate(0 ${L.ky})`); }
      else key1.setAttribute('transform', `translate(${Math.min(L.cx - (x - 16) / 2, 950 - x)} ${L.ky})`); }
    // ── phase 2: split view; each question is a session. The book moves into the left half and a copy goes into each left session; the right half gets no study ──
    const p2 = E(svg, 'g'), book = studyBook(p2, `${kfmt(P)} tokens`), rows = [], halves = [];
    const HW = nar ? 440 : 450, QL = nar ? 19 : 18, CH = nar ? 104 : 96, GAP = 8, PADL = 40, BWm = HW - PADL - 16, MAXT = 12000, TX = v => v / MAXT * BWm, SLOW = Math.max(...S.qs.map(q => q.none.think));
    const fmt = v => Math.round(v).toLocaleString('en-US'), FS = nar ? 'font-size:15px' : 'font-size:14px';
    [['with', 'With the study', 20, 150], ['none', 'No study', nar ? 20 : 490, nar ? 556 : 150]].forEach(([a, name, hx, hy]) => {
      const g = E(p2, 'g'); E(g, 'text', { x: hx, y: hy, class: 't-strong study-side-' + a }, name);
      const xa = hx + PADL, yA = hy + 12 + 3 * (CH + GAP) + 2;   // this half's time axis; both halves use one scale
      halves.push(g);
      S.qs.forEach((q, i) => {
        const y = hy + 12 + i * (CH + GAP), by = y + 14 + 2 * QL - 2, d = q[a], w = TX(d.think), r = E(g, 'g');
        E(r, 'rect', { x: hx, y, width: HW, height: CH, rx: 8, class: 'study-card' });
        wrapWords(q.short, nar ? 46 : 54).slice(0, 2).forEach((l, j) => E(r, 'text', { x: hx + 12, y: y + 21 + j * QL, class: 't-lab study-q', style: nar ? 'font-size:16px' : 'font-size:15px' }, l));
        const bar = E(r, 'rect', { x: xa, y: by, width: 0, height: 14, rx: 3, class: 'study-bar-' + a });
        const ph = E(r, 'line', { x1: 0, x2: 0, y1: by - 3, y2: by + 17, stroke: '#111111', 'stroke-width': 1.2, 'stroke-dasharray': '3 2', opacity: 0 });
        const done = E(r, 'g', { opacity: 0 }); E(done, 'circle', { cx: xa + w, cy: by + 7, r: 7, class: 'study-done-' + a });
        E(done, 'path', { d: `M${xa + w - 3.5},${by + 7} l2.5,2.5 l4.5,-5`, fill: 'none', stroke: '#FFFFFF', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        // live counters under the bar: thinking tokens and tool calls count up while the bar grows
        const st = E(r, 'text', { x: xa, y: by + 32, class: 't-lab study-num', style: FS }), sT = E(st, 'tspan', {}), sC = E(st, 'tspan', { class: 't-strong study-calls-' + a, style: nar ? 'font-size:16px' : 'font-size:15.5px' });
        let mb = null; if (a === 'with') { mb = E(p2, 'g', { opacity: 0 }); studyBook(mb, '', true).setAttribute('transform', 'scale(.34)'); }
        // the small copy flies left above the cards, down the gutter left of them and in under the question, so it never crosses text
        const wp = [[L.bx, L.by + 40], [hx - 9, L.by + 40], [hx - 9, by + 7], [hx + 21, by + 7]];
        rows.push({ bar, ph, done, sT, sC, d, xa, mb, wp, i });
      });
    });
    // ── timing: 1x for 2.5 s, then 4x, then 16x; the whole study plays in 7 s ──
    const T1 = 2500, T2 = 4000, T3 = 7000, RATE = P / (T1 + (T2 - T1) * 4 + (T3 - T2) * 16);
    const tokAt = t => RATE * (t < T1 ? t : t < T2 ? T1 + (t - T1) * 4 : T1 + (T2 - T1) * 4 + (Math.min(t, T3) - T2) * 16);
    const tOf = k => { const v = k / RATE; return v < T1 ? v : v < T1 + (T2 - T1) * 4 ? T1 + (v - T1) / 4 : T2 + (v - T1 - (T2 - T1) * 4) / 16; };   // inverse of tokAt
    const C0 = 7600, C1 = 9000, TS = 8700, F0 = 8800, RACE = 10200, RRATE = SLOW / 3000;   // collapse, title switch (the study has shrunk into the book), hand-off, race (the slowest session works for 3 s)
    const drawTrace = items => { body.replaceChildren(); let yb = WBOT - L.fs * .3;   // items: [[text, isCommand]], newest last
      for (let q = items.length - 1; q >= 0; q--) { const [txt, cmd] = items[q], ls = wrapC(cmd ? '$ ' + txt : txt);
        for (let r = ls.length - 1; r >= 0; r--) { if (yb - L.fs < WTOP) return; E(body, 'text', { x: L.tx + 12, y: yb, style: `${MONO};font-size:${L.fs}px;white-space:pre;fill:${cmd ? '#8FD49A' : '#C9CBC2'}` }, ls[r]); yb -= LH; }
        yb -= L.fs * .4; } };
    const G1 = [[robot, L.sx + L.sw / 2, L.sy + L.sw * .6], [term, L.tx + L.tw / 2, L.ty + L.th / 2], [tree, L.cx, L.cy]];
    let lastI = -2, lastN = -1;
    const fig = { dur: 14600, render: t => {
      const tok = Math.min(P, tokAt(t)), i = t <= 0 ? -1 : Math.min(N - 1, ev.findIndex(e => e[0] >= tok)), done = t >= T3;
      // trace: the last few events, the current one typed in proportion to its tokens
      const n = i < 0 ? 0 : done ? null : Math.ceil(ev[i][2].length * clamp((tok - (i ? ev[i - 1][0] : 0)) / (ev[i][0] - (i ? ev[i - 1][0] : 0))));
      if (i !== lastI || n !== lastN) { drawTrace(i < 0 ? [] : [...ev.slice(Math.max(0, i - 9), i).map(e => [e[2], e[1] === 'c']), [n == null ? ev[i][2] : ev[i][2].slice(0, n), ev[i][1] === 'c']]); lastI = i; lastN = n; }
      hr.textContent = `${Math.round(tok).toLocaleString('en-US')} / ${P.toLocaleString('en-US')} tokens`;
      hl.textContent = done ? '● study done' : '● studying, no question yet';
      const sp = t < T1 || done ? 0 : t < T2 ? 4 : 16; badge.style.opacity = sp ? 1 : 0; badgeT.textContent = sp ? `${sp}×` : '';
      { const u = clamp((t - (t < T2 ? T1 : T2)) / 380), k = 1 + .2 * Math.sin(Math.PI * u); badge.setAttribute('transform', sp ? `translate(${BDX + 59} ${BDY + 21}) scale(${k.toFixed(3)}) translate(${-BDX - 59} ${-BDY - 21})` : ''); }
      img.setAttribute('href', done ? 'robot_done_hair.png' : 'robot_study_hair.png'); img.setAttribute('transform', `translate(0 ${(Math.sin(t / 380) * 3).toFixed(2)})`);
      { const bu = s => s < T1 ? s : s < T2 ? T1 + (s - T1) * 2.5 : T1 + (T2 - T1) * 2.5 + (s - T2) * 6, unb = v => v < T1 ? v : v < T1 + (T2 - T1) * 2.5 ? T1 + (v - T1) / 2.5 : T2 + (v - T1 - (T2 - T1) * 2.5) / 6;
        const U = bu(Math.min(t, T3)), DS = 700, LF = 1300, j0 = Math.floor(U / DS), by = (Math.sin(t / 380) * 3);   // LF < 2 DS: at most two bubbles alive
        bub.forEach(b => b.g.style.opacity = 0);
        for (let j = j0; j > j0 - 2 && j >= 1; j--) { const life = (U - j * DS) / LF; if (life < 0 || life > 1 || t >= T3) continue;
          const b = bub[j % 2], [cx0, cy] = SLOTS[j % 2], lab = readAt(tokAt(unb(j * DS))), w = Math.max(58, lab.length * L.bf * .62 + 26), cx = Math.max(XMIN + w / 2, Math.min(XMAX - w / 2, cx0));
          if (b.lab !== lab) { b.lab = lab; b.tx.textContent = lab; b.c.replaceChildren(); cloud(b.c, w); b.c.appendChild(b.tx); }
          const pop = eo(clamp(life / .18)), out = clamp((1 - life) / .25), sc = .4 + .6 * pop;
          b.g.style.opacity = Math.min(pop, out); b.c.setAttribute('transform', `translate(${cx} ${cy + by}) scale(${sc.toFixed(3)})`);
          // trail dots leave the cloud's edge towards the head
          const vx = HX - cx, vy = HY - cy, vl = Math.hypot(vx, vy) || 1, ux = vx / vl, uy = vy / vl, rr = 1 / Math.hypot(ux / (w / 2), uy / 17);
          b.d2.setAttribute('cx', cx + ux * (rr + 7)); b.d2.setAttribute('cy', cy + uy * (rr + 7) + by); b.d1.setAttribute('cx', cx + ux * (rr + 16)); b.d1.setAttribute('cy', cy + uy * (rr + 16) + by); } }
      // a file read at event k starts its stroke when the trace reaches k; each edge of its path takes SEG ms, the dot lights when the stroke arrives
      // the per-edge time shrinks for reads near the end, so the growth (and the files-read count) is complete when the trace ends
      const t0 = k => tOf(k > 0 ? ev[k - 1][0] : 0), sg = s0 => Math.max(1, Math.min(SEG, (T3 - s0) / MAXD));
      edges.forEach(o => { const s0 = o.ev === Infinity ? 0 : t0(o.ev), g = sg(s0), u = o.ev === Infinity ? 0 : t >= T3 ? 1 : clamp((t - s0 - (o.d - 1) * g) / g); o.e.style.opacity = u > 0 ? 1 : 0;
        if (u > 0) { o.e.setAttribute('x2', (PX(o.a[0]) + (PX(o.b[0]) - PX(o.a[0])) * u).toFixed(1)); o.e.setAttribute('y2', (PY(o.a[1]) + (PY(o.b[1]) - PY(o.a[1])) * u).toFixed(1)); } });
      let shown = 0; nodes.forEach(nd => { const s0 = t0(nd.ev), on = t > 0 && (t >= T3 || t >= s0 + nd.d * sg(s0)); if (on) shown++; nd.c.setAttribute('r', on ? 3.8 : 0); });
      filT.textContent = `files read: ${shown} of 177`;
      // collapse: trace, tree and robot shrink into the book
      const k = eio(clamp((t - C0) / (C1 - C0))), kb = eo(clamp((t - C0 - 700) / 600));
      G1.forEach(([g, gx, gy]) => { g.setAttribute('transform', k ? `translate(${gx + (L.bx - gx) * k} ${gy + (L.by - gy) * k}) scale(${1 - .94 * k}) translate(${-gx} ${-gy})` : ''); g.style.opacity = 1 - clamp((k - .45) / .5); });
      key1.style.opacity = 1 - clamp(k * 3);
      book.setAttribute('transform', `translate(${L.bx} ${L.by}) scale(${.4 + .6 * kb})`); book.style.opacity = kb;
      title.textContent = t < TS ? (nar ? 'Studying CEKit, No Question Yet' : 'Studying the CEKit Repository Before Any Question') : (nar ? 'Three Sessions, With and Without' : 'Three Sessions, With the Study and Without It');
      title.style.opacity = t < TS ? 1 - clamp((t - TS + 200) / 200) : clamp((t - TS) / 200);
      // hand-off: a small copy of the book flies into each left session; then all six sessions work on one clock
      const tk = Math.max(0, (t - RACE) * RRATE), fade = eo(clamp((t - F0) / 500));
      halves.forEach(g => g.style.opacity = fade);
      rows.forEach(o => {
        if (o.mb) { const u = eio(clamp((t - F0 - 300 - o.i * 150) / 800)); o.mb.style.opacity = u > 0 ? 1 : 0;
          const sl = o.wp.slice(1).map((q, j) => Math.hypot(q[0] - o.wp[j][0], q[1] - o.wp[j][1])), tot = sl.reduce((a, b) => a + b, 0);
          let r = u * tot, j = 0; while (j < sl.length - 1 && r > sl[j]) { r -= sl[j]; j++; }
          const f = sl[j] ? Math.min(1, r / sl[j]) : 1, [ax, ay] = o.wp[j], [bx2, by2] = o.wp[j + 1];
          o.mb.setAttribute('transform', `translate(${(ax + (bx2 - ax) * f).toFixed(1)} ${(ay + (by2 - ay) * f).toFixed(1)})`); }
        const f = clamp(tk / o.d.think), fin = f >= 1, x = o.xa + TX(o.d.think * f);
        o.bar.setAttribute('width', TX(o.d.think * f)); o.ph.setAttribute('x1', x); o.ph.setAttribute('x2', x); o.ph.style.opacity = tk > 0 && !fin ? .6 : 0;
        o.done.style.opacity = eo(clamp((tk - o.d.think) / 400));
        o.sT.textContent = `${fmt(o.d.think * f)} thinking tokens · `;
        o.sC.textContent = fin ? `${o.d.calls.toFixed(1)} tool calls` : `${Math.floor(o.d.calls * f)} tool calls`;
      });
    } };
    return fig;
  };

  // one real context and task per benchmark (frozen sets in sleeprun/benchmarks/*/v1 and the Harvey LAB upstream tasks)
  const EX = {
      // math: the frozen sets in sleeprun/benchmarks/{aime24,aime25,aime26,hmmt}/v1 (C = the problem without its last statement, q = that statement)
      aime: ['Every morning Aya goes for a 9-kilometer-long walk and stops at a coffee shop afterwards. When she walks at a constant speed of <i>s</i> kilometers per hour, the walk takes her 4 hours, including <i>t</i> minutes spent in the coffee shop. When she walks <i>s</i> + 2 kilometers per hour, the walk takes her 2 hours and 24 minutes, including <i>t</i> minutes spent in the coffee shop. Suppose Aya walks at <i>s</i> + ½ kilometers per hour.', 'Find the number of minutes the walk takes her, including the <i>t</i> minutes spent in the coffee shop. <span class="mut">(Answer: 204.)</span>'],
      aime25: ['Suppose △<i>ABC</i> has angles ∠<i>BAC</i> = 84°, ∠<i>ABC</i> = 60°, and ∠<i>ACB</i> = 36°. Let <i>D</i>, <i>E</i>, and <i>F</i> be the midpoints of sides <i>BC</i>, <i>AC</i>, and <i>AB</i>, respectively. The circumcircle of △<i>DEF</i> intersects <i>BD</i>, <i>AE</i>, and <i>AF</i> at points <i>G</i>, <i>H</i>, and <i>J</i>, respectively. The points <i>G</i>, <i>D</i>, <i>E</i>, <i>H</i>, <i>J</i>, and <i>F</i> divide the circumcircle of △<i>DEF</i> into six minor arcs, as shown.', 'Find arc <i>DE</i> + 2·arc <i>HJ</i> + 3·arc <i>FG</i>, where the arcs are measured in degrees. <span class="mut">(Answer: 336.)</span>'],
      aime26: ['Patrick started walking at a constant rate along a straight road from school to the park. One hour after Patrick left, Tanya started running along the same road from school to the park. One hour after Tanya left, Jose started bicycling along the same road from school to the park. Tanya ran at a constant rate of 2 miles per hour faster than Patrick walked, Jose bicycled at a constant rate of 7 miles per hour faster than Tanya ran, and all three arrived at the park at the same time. The distance from the school to the park is <i>m</i>/<i>n</i> miles, where <i>m</i> and <i>n</i> are relatively prime positive integers.', 'Find <i>m</i> + <i>n</i>. <span class="mut">(Answer: 277.)</span>'],
      hmmt: ['A line intersects the graph of <i>y</i> = <i>x</i>² + 2/<i>x</i> at three distinct points.', 'Given that the <i>x</i>-coordinates of two of the points are 6 and 7, respectively, compute the <i>x</i>-coordinate of the third point. <span class="mut">(Answer: −1/21.)</span>'],
      arc: ['Three solved grid puzzles that share one hidden rule (ARC task f0afb749).', 'Apply the rule to a new 3 × 3 test grid.'],
      harvey: ['The document system of a fictitious law firm: 266 matters, 9,288 documents, about 112M tokens.', '\u201cPull every one of our antitrust matters where we drew an HSR second request, with the documents showing each request.\u201d'],
      sweqa_pro: ['The CEKit repository (177 files).', '\u201cWhere are the test tag identifiers processed and transformed during behave test execution?\u201d'],
      studybench: ['The dspy repository (470 files).', '\u201cI\u2019m debugging a tiny GEPA run [\u2026] I want to see, for the reflection step specifically: the exact request the reflection model received [\u2026]\u201d'],
      mir: ['512 input \u2192 output examples of one hidden function, e.g. {\'s\': \'wszC,l\'} \u2192 [\'wszC\', \'l\'].', 'Give the output for a new input: {\'s\': \'vw,aif tB tVBOz OL,GnWxGKZC \u2026\'}.'] };
  // the example context C and task q per benchmark; shown in a fixed-size box under the offline figure and
  // driven by that figure's benchmark list, so the page doesn't jump when the benchmark changes
  const exampleHTML = (D, b) => {
    const X = D.examples || {}, esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const ARC = ['#000000', '#0074D9', '#FF4136', '#2ECC40', '#FFDC00', '#AAAAAA', '#F012BE', '#FF851B', '#7FDBFF', '#870C25'];
    const g = m => `<span class="ag" style="grid-template-columns:repeat(${m[0].length},auto)">${m.flat().map(v => `<i style="background:${ARC[v]}"></i>`).join('')}</span>`;
    const ctx = () => { const x = X[b];
      if (!x) return EX[b][0];
      if (x.kind === 'grids') { const nc = x.pairs.reduce((s, [a, o]) => s + a[0].length + o[0].length, 0), ng = 3 * x.pairs.length;   // all pairs on one row: cells shrink to fit the box
        return `Solved input → output pairs that share one hidden rule (ARC task ${x.id}):<div class="ex-row ex-fit" style="--nc:${nc};--ng:${ng}">${x.pairs.map(([a, o]) => `${g(a)}<span class="ar">→</span>${g(o)}`).join('<span class="ar">&nbsp;</span>')}${x.more ? `<span class="mut">… ${x.more} more</span>` : ''}</div>`; }
      if (x.kind === 'pairs') return `${x.n} input → output examples of one hidden function:<pre>${x.pairs.map(([a, o]) => { const l = a + '  →  ' + o; return esc(l.length > 96 ? l.slice(0, 95) + ' …' : l); }).join('\n')}\n<span class="mut">… ${x.n - x.pairs.length} more</span></pre>`;
      return `${EX[b][0]}<pre>${esc(x.tree)}</pre>`; };
    const task = () => { const x = X[b];
      if (x && x.kind === 'grids') return `<span class="ex-task">Apply the rule to a new grid: ${g(x.test)}<span class="ar">→</span><b>?</b></span>`;
      if (x && x.kind === 'pairs') return `Give the output for a new input: <code>${esc(x.test.length > 70 ? x.test.slice(0, 70) + ' …' : x.test)}</code>`;
      return EX[b][1]; };
    return `<div class="ex-in"><div class="ex-head">Example from ${BED[b]}</div><div class="ex-c"><b>Context <i>C</i>.</b> ${ctx()}</div><div class="ex-q"><b>Task <i>q</i>.</b> ${task()}</div></div>`;
  };

  FIGS.offline = (el, D) => {
    // 3 × 3 grid of benchmarks, each a pair of small panels: accuracy vs T (one curve per study budget P) and the gain in
    // test-time efficiency E over no study vs P. Hover a cell ~700 ms (or click / tap / Enter) to zoom it into a detailed
    // view with an example context C and task q; a click pins the zoom (×, Esc or a click outside closes it).
    const OB = ['aime', 'aime25', 'aime26', 'hmmt', 'arc', 'mir', 'studybench', 'sweqa_pro', 'harvey'];
    const PL = D.P, stage = Q('.stage', el);
    let model = 'qwen', cur = -1, pinned = false, timer = 0, zoomAnim = 0;
    // per-model ramp, as in the paper's appendix figures: DeepSeek blue, luna orange; Qwen (the default) keeps the site green
    const HUE = { dsv4: ['#BDD3ED', '#5E8CC8', '#14305B'], luna: ['#F9DB5E', '#EE7B1E', '#4A2008'] };
    const mixHex = (a, b, t) => '#' + [0, 2, 4].map(i => Math.round(parseInt(a.substr(i + 1, 2), 16) * (1 - t) + parseInt(b.substr(i + 1, 2), 16) * t).toString(16).padStart(2, '0')).join('');
    const PSTEP = [0, 64, 256, 1024, 4096, 16384, 32768, 65536, 131072];
    const RC = p => { const h = HUE[model], i = PSTEP.indexOf(+p); if (!h || i <= 0) return RAMP[p]; const t = (i - 1) / 7; return t < .5 ? mixHex(h[0], h[1], t * 2) : mixHex(h[1], h[2], (t - .5) * 2); };
    const setHue = m => { const h = HUE[m];
      for (let i = 1; i <= 8; i++) { const t = (i - 1) / 7; if (h) el.style.setProperty('--p' + i, t < .5 ? mixHex(h[0], h[1], t * 2) : mixHex(h[1], h[2], (t - .5) * 2)); else el.style.removeProperty('--p' + i); }
      if (h) { el.style.setProperty('--accent', h[1]); el.style.setProperty('--accent-ink', mixHex(h[1], h[2], .45)); } else { el.style.removeProperty('--accent'); el.style.removeProperty('--accent-ink'); } };

    if (el._offAbort) el._offAbort.abort();
    const ac = new AbortController(), sig = { signal: ac.signal }; el._offAbort = ac;
    [document.documentElement, document.body].forEach(n => { n.style.overflow = ''; });   // a rebuild while the phone sheet was open must not leave the page locked
    const fig = { dur: 4300, render: () => {} };   // > last cell's last gain-dot pop (8 × 60 + 3510 + 180 = 4170 ms), so the resting frame is clean
    controls(el, fig, { extra: bar => seg(bar, 'Model', Object.entries(MODEL), model, v => { model = v; setHue(v); QA('.oleg', el).forEach(d => { d.outerHTML = legHTML(); }); buildGrid(); if (cur >= 0) fillZoom(); replay(fig); }) });
    const nice = (lo, hi) => { const st = hi - lo > .45 ? .2 : hi - lo > .2 ? .1 : .05, a = Math.floor(lo / st) * st, b = Math.ceil(hi / st) * st, t = []; for (let v = a; v <= b + 1e-9; v += st) t.push(+v.toFixed(2)); return t; };
    const ppTicks = (lo, hi) => { const r = hi - lo, st = r > 60 ? 20 : r > 24 ? 10 : r > 10 ? 5 : r > 4 ? 2 : 1, t = [], top = Math.ceil(hi / st) * st, bot = Math.min(lo, 0) - .06 * (top - lo);   // bottom = data minimum with a margin, not a whole tick below it
      for (let v = Math.ceil(bot / st) * st; v <= top + 1e-9; v += st) t.push(v); return { t, d: [Math.min(bot, t[0]), top] }; };
    // per-benchmark numbers: curves, E per P, gain in percentage points over no study
    const series = b => {
      const n = nT(model, b), T = D.T.slice(0, n), A = D.off[model][b], curve = p => A[String(p)].slice(0, n);
      const Es = PL.map(p => Eff(T, curve(p))), gains = Es.map(v => 100 * (v - Es[0]));
      const g = gains[PL.length - 1], lab = `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(0)} pp at 128k`;
      return { n, T, curve, Es, gains, lab, gt: ppTicks(Math.min(0, ...gains.slice(1)), Math.max(0, ...gains.slice(1))) };
    };
    const gainPts = s => PL.slice(1).map((p, k) => [p, s.gains[k + 1]]);
    const drawSeries = (C, R, s, r) => {
      PL.forEach(p => C.add(s.T.map((t, j) => [t, s.curve(p)[j]]), { c: RC(p), dots: true, dash: p === 0, w: p ? r * .62 : r * .55, r, head: false }));
      E(R.layer, 'line', { x1: 0, x2: R.w, y1: R.Y(0), y2: R.Y(0), stroke: 'var(--none)', 'stroke-dasharray': '4 4', 'stroke-width': 1.2 });
      R.add(gainPts(s), { c: HUE[model] ? HUE[model][1] : '#10AB42', w: r * .65, head: false });
      gainPts(s).forEach(([p, v]) => E(R.layer, 'circle', { cx: R.X(p), cy: R.Y(v), r, fill: RC(p), stroke: 'var(--mark)', 'stroke-width': .9 }));
    };
    // grid cells animate one budget at a time: each accuracy curve draws in (smallest P first), then shrinks into its point on the gain panel
    const STEP = 260, DRAW = 950, COL = 480, STAG = 60;   // each curve builds along T over ~1 s; budgets overlap so a cell takes ~3.5 s
    const offOf = g => { const m = g.transform.baseVal.consolidate().matrix; return [m.e, m.f]; };
    const drawSeq = (C, R, s, r) => {
      C.reveal(1); R.reveal(1);
      const [cx0, cy0] = offOf(C.g), [rx0, ry0] = offOf(R.g), dx = rx0 - cx0, dy = ry0 - cy0;
      const gp = gainPts(s), curves = [];
      PL.forEach((p, k) => {
        const n0 = C.layer.childNodes.length;
        const rec = C.add(s.T.map((t, j) => [t, s.curve(p)[j]]), { c: RC(p), dots: true, dash: p === 0, w: p ? r * .62 : r * .55, r, head: false });
        const els = [...C.layer.childNodes].slice(n0), path = els[0], dots = els.slice(1), sp = rec.sp;
        let L = 0; for (let j = 1; j < sp.length; j++) L += Math.hypot(sp[j][0] - sp[j - 1][0], sp[j][1] - sp[j - 1][1]);
        if (p) { path.setAttribute('stroke-dasharray', `${L} ${L}`); }
        dots.forEach(d => d.style.opacity = 0);
        let ghost = null, cen = null, tgt = null;
        if (p) { ghost = path.cloneNode(true); ghost.removeAttribute('stroke-dasharray'); ghost.style.opacity = 0; ghost.setAttribute('vector-effect', 'non-scaling-stroke'); ghost.setAttribute('stroke-width', r * 1.5); C.top.appendChild(ghost);
          cen = sp.reduce((q, v) => [q[0] + v[0] / sp.length, q[1] + v[1] / sp.length], [0, 0]); const g = gp[k - 1]; tgt = [dx + R.X(g[0]), dy + R.Y(g[1])]; }
        curves.push({ p, path, dots, L, ghost, cen, tgt, n: sp.length });
      });
      E(R.layer, 'line', { x1: 0, x2: R.w, y1: R.Y(0), y2: R.Y(0), stroke: 'var(--none)', 'stroke-dasharray': '4 4', 'stroke-width': 1.2 });
      const g0 = R.layer.childNodes.length; R.add(gp, { c: HUE[model] ? HUE[model][1] : '#10AB42', w: r * .65, head: false });
      const gpath = R.layer.childNodes[g0], gv = gp.map(([p, v]) => [R.X(p), R.Y(v)]), gcum = [0];
      for (let j = 1; j < gv.length; j++) gcum.push(gcum[j - 1] + Math.hypot(gv[j][0] - gv[j - 1][0], gv[j][1] - gv[j - 1][1]));
      const gtot = gcum[gcum.length - 1] || 1; gpath.setAttribute('stroke-dasharray', `${gtot} ${gtot}`);
      const gdots = gp.map(([p, v]) => E(R.layer, 'circle', { cx: R.X(p), cy: R.Y(v), r, fill: RC(p), stroke: 'var(--mark)', 'stroke-width': .9, style: 'opacity:0' }));
      return { curves, gpath, gcum, gtot, gdots, r };
    };
    const SEQ_END = (PL.length - 1) * STEP + DRAW + COL;
    const playSeq = (A, u) => {
      let glen = 0;
      A.curves.forEach((c, k) => {
        const st = k * STEP, f = clamp((u - st) / DRAW);
        if (c.p) c.path.setAttribute('stroke-dashoffset', c.L * (1 - eo(f))); c.path.style.opacity = f > 0 ? 1 : 0;   // hidden before it starts: a zero-length dash still paints a round-cap speck
        c.dots.forEach((d, j) => { d.style.opacity = f >= (c.n > 1 ? j / (c.n - 1) : 0) - 1e-6 && f > 0 ? 1 : 0; });
        if (!c.p) return;
        const q = clamp((u - st - DRAW) / COL), e = eio(q);
        if (q > 0 && q < 1) { const sc = 1 - .94 * e, px = c.cen[0] + (c.tgt[0] - c.cen[0]) * e, py = c.cen[1] + (c.tgt[1] - c.cen[1]) * e;
          c.ghost.style.opacity = 1 - .25 * e; c.ghost.setAttribute('stroke-width', A.r * (1.5 + 1.6 * e)); c.ghost.setAttribute('transform', `translate(${px} ${py}) scale(${sc}) translate(${-c.cen[0]} ${-c.cen[1]})`); }
        else c.ghost.style.opacity = 0;
        const gi = k - 1, pop = clamp((u - st - DRAW - COL) / 180), gd = A.gdots[gi]; gd.style.opacity = q >= 1 ? 1 : 0; gd.setAttribute('r', q >= 1 ? A.r * (1 + .8 * Math.sin(Math.PI * pop)) : A.r);
        if (gi >= 1 && q > 0) glen = A.gcum[gi - 1] + (A.gcum[gi] - A.gcum[gi - 1]) * e;
      });
      A.gpath.setAttribute('stroke-dashoffset', A.gtot - glen); A.gpath.style.opacity = glen > 0 ? 1 : 0;
    };
    const legHTML = () => `<div class="oleg"><i>Proactive budget P</i>${PL.map(p => `<span><svg viewBox="0 0 20 10" width="20" height="10"><line x1="1" x2="19" y1="5" y2="5" stroke="${pc(RC(p))}" stroke-width="2.4" stroke-linecap="round"${p ? '' : ' stroke-dasharray="2 4"'}/><circle cx="10" cy="5" r="3.2" fill="${p ? pc(RC(p)) : '#FFFFFF'}" stroke="${p ? '#1A1A1A' : '#8A8A8A'}" stroke-width="1"/></svg>${p ? kfmt(p) : 'none'}</span>`).join('')}</div>`;
    const LEG = legHTML();
    stage.innerHTML = `<p class="ohint"><span class="h-mouse">Hover over a benchmark to zoom in and see its values; click to pin it.</span><span class="h-click">Click a benchmark to zoom in and see its values.</span><span class="h-touch">Tap a benchmark to zoom in and see its values.</span></p><div class="owrap"><div class="ogrid"></div>${LEG}
      <div class="ozoom" role="dialog" aria-modal="false" hidden><div class="oz-head"><b class="oz-name"></b><span class="oz-gain"></span><span class="oz-meta"></span>
      <span class="oz-nav"><button type="button" class="oz-prev" aria-label="Previous benchmark">‹</button><button type="button" class="oz-next" aria-label="Next benchmark">›</button><button type="button" class="oz-x" aria-label="Close">×</button></span></div>
      <div class="oz-svg"></div>${LEG}<div class="exbox"></div></div><div class="obackdrop" aria-hidden="true"></div></div>
`;
    const grid = Q('.ogrid', stage), zoom = Q('.ozoom', stage), wrap = Q('.owrap', stage);
    let minis = [];
    function buildGrid() {
      grid.innerHTML = ''; minis = []; el.classList.toggle('o-nar', el.clientWidth < 600);   // site.css keys the compact grid and the full-screen sheet off this class, so CSS and JS share one breakpoint
      OB.forEach((b, i) => {
        const s = series(b), cell = document.createElement('div');
        cell.className = 'ocell'; cell.tabIndex = 0; cell.setAttribute('role', 'button'); cell.setAttribute('aria-label', `${BED[b]}: ${s.lab}. Open the detailed view`);
        if (el.clientWidth < 600) {   // phone: a compact 3x3 grid of accuracy panels; tap one for the detailed view
          const svg = E(cell, 'svg', { viewBox: '0 0 120 127', 'aria-hidden': 'true' }); grid.appendChild(cell);
          E(svg, 'text', { x: 1, y: 13, class: 'oc-name' }, BED[b]);
          const lab = E(svg, 'text', { x: 1, y: 28, class: 'oc-gain' }, s.lab.replace(' at 128k', ''));
          const C = chart(svg, { x: 31, y: 38, w: 76, h: 68, xs: 'log', xd: [64, s.T[s.n - 1]], yd: [0, 1], xt: [[64, '64'], [16384, '16k']], yt: [[0, '0'], [1, '100']] });
          PL.forEach(p => C.add(s.T.map((t, j) => [t, s.curve(p)[j]]), { c: RC(p), dash: p === 0, w: p ? 1.3 : 1.1, dots: true, r: 1.6, head: false }));
          minis.push({ C, lab, compact: true });
          cell.addEventListener('click', () => open(i, true));
          return;
        }
        const svg = E(cell, 'svg', { viewBox: '0 0 280 182', 'aria-hidden': 'true' }); grid.appendChild(cell);
        E(svg, 'text', { x: 2, y: 15, class: 'oc-name' }, BED[b]);
        const lab = E(svg, 'text', { x: 278, y: 15, 'text-anchor': 'end', class: 'oc-gain' }, s.lab);
        E(svg, 'text', { x: 26, y: 33, class: 'oc-sub' }, 'Accuracy (%)');
        E(svg, 'text', { x: 168, y: 33, class: 'oc-sub' }, 'Gain in E (pp)');
        const C = chart(svg, { x: 26, y: 44, w: 104, h: 104, xs: 'log', xd: [64, s.T[s.n - 1]], yd: [0, 1], xt: [[64, '64'], [1024, '1k'], [16384, '16k']], yt: [[0, '0'], [.5, '50'], [1, '100']] });
        const R = chart(svg, { x: 170, y: 44, w: 96, h: 104, xs: 'log', xd: [64, 131072], yd: s.gt.d, xt: [[64, '64'], [1024, '1k'], [16384, '16k'], [131072, '128k']], yt: s.gt.t.map(v => [v, String(v).replace('-', '−')]) });
        const A = drawSeq(C, R, s, 2.1);
        E(svg, 'text', { x: 78, y: 180, 'text-anchor': 'middle', class: 'oc-ax' }, 'Test Budget T');
        E(svg, 'text', { x: 218, y: 180, 'text-anchor': 'middle', class: 'oc-ax' }, 'Proactive Budget P');
        minis.push({ C, R, lab, A });
        cell.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse' || cur >= 0) return; grid.classList.add('hov'); cell.classList.add('hot'); clearTimeout(timer); timer = setTimeout(() => open(i, false), 700); });
        cell.addEventListener('pointerleave', () => { cell.classList.remove('hot'); grid.classList.remove('hov'); clearTimeout(timer); });
        cell.addEventListener('click', () => { clearTimeout(timer); open(i, true); });
        cell.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i, true); Q('.oz-x', zoom).focus(); } });
      });
    }
    // grid animation: each cell's curves grow left to right, staggered by cell; the gain label fades in at the end
    fig.render = t => minis.forEach((m, i) => { const u = t - i * STAG; if (m.compact) { const p = eo(clamp(u / 1600)); m.C.reveal(p); m.lab.style.opacity = clamp((p - .7) / .3); return; } playSeq(m.A, u); m.lab.style.opacity = clamp((u - SEQ_END + 150) / 150); });
    // zoomed view: big accuracy panel, gain panel, legend and the example context and task
    function fillZoom() {
      const b = OB[cur], s = series(b), nar = el.clientWidth < 600;
      Q('.oz-name', zoom).textContent = BED[b]; Q('.oz-gain', zoom).textContent = s.lab; Q('.oz-meta', zoom).textContent = `${MODEL[model]}, 3 seeds`;
      zoom.setAttribute('aria-label', `${BED[b]}, detailed view`); zoom.classList.toggle('pinned', pinned);
      const host = Q('.oz-svg', zoom); host.innerHTML = '';
      const G = nar ? { vb: '0 0 480 660', cx: 62, cy: 34, cw: 396, ch: 250, rx: 62, ry: 380, rw: 396, rh: 210 } : { vb: '0 0 960 336', cx: 62, cy: 34, cw: 470, ch: 240, rx: 652, ry: 34, rw: 286, rh: 240 };
      const svg = E(host, 'svg', { viewBox: G.vb, role: 'img', 'aria-label': `Accuracy against test budget per study budget, and the gain in test-time efficiency, on ${BED[b]}` });
      const all = PL.flatMap(p => s.curve(p)).filter(v => v != null), yt = nice(Math.max(0, Math.min(...all) - .02), Math.min(1, Math.max(...all) + .02));
      const C = chart(svg, { x: G.cx, y: G.cy, w: G.cw, h: G.ch, xs: 'log', xd: [64, s.T[s.n - 1]], yd: [yt[0], yt[yt.length - 1]], xt: s.T.map(t => [t, kfmt(t)]), yt: yt.map(v => [v, p100(v)]), title: 'Accuracy vs Test Budget', xl: 'Test Budget T', yl: 'Accuracy (%)', yo: 42 });
      const R = chart(svg, { x: G.rx, y: G.ry, w: G.rw, h: G.rh, xs: 'log', xd: [64, 131072], yd: s.gt.d, xt: [[64, '64'], [1024, '1k'], [16384, '16k'], [131072, '128k']], yt: s.gt.t.map(v => [v, String(v).replace('-', '−')]), title: 'Test-Time Efficiency Gain (pp)', xl: 'Proactive Budget P', yl: 'Gain (pp)', yo: 38 });
      drawSeries(C, R, s, 3.6);
      Q('.exbox', zoom).innerHTML = exampleHTML(D, b);
      cancelAnimationFrame(zoomAnim);
      if (REDUCED) { C.reveal(1); R.reveal(1); return; }
      const t0 = performance.now(), step = now => { const p = eo(clamp((now - t0) / 900)); C.reveal(p); R.reveal(p); if (p < 1) zoomAnim = requestAnimationFrame(step); };
      C.reveal(0); R.reveal(0); zoomAnim = requestAnimationFrame(step);
    }
    // the zoom grows out of the cell's rectangle and shrinks back into it
    const fromCell = () => { const c = grid.children[cur], cr = c.getBoundingClientRect(), zr = zoom.getBoundingClientRect();
      return `translate(${cr.left - zr.left}px, ${cr.top - zr.top}px) scale(${cr.width / zr.width}, ${cr.height / zr.height})`; };
    // desktop: the zoomed view covers the grid exactly (site.css); its example box takes the space left and scrolls inside,
    // so opening a zoom never changes the page height. Phones: a full-screen sheet over a backdrop, with the page scroll locked.
    const sheet = () => el.classList.contains('o-nar');
    const lock = on => { [document.documentElement, document.body].forEach(n => { n.style.overflow = on ? 'hidden' : ''; }); };
    function open(i, pin) {
      const was = cur >= 0; cur = i; pinned = pinned && was || pin;
      QA('.ocell', grid).forEach(c => c.classList.remove('hot')); grid.classList.remove('hov');
      fillZoom();
      if (was) return;
      zoom.hidden = false; wrap.classList.add('zoomed');
      if (sheet()) lock(true);
      else if (pin) { const zr = zoom.getBoundingClientRect(); if (zr.top < 0 || zr.top > innerHeight - 120) scrollBy({ top: zr.top - 8, behavior: REDUCED ? 'auto' : 'smooth' }); }   // short screens (landscape phones): bring the header and × into view
      if (REDUCED) return;
      zoom.style.transition = 'none'; zoom.style.transform = fromCell(); zoom.style.opacity = .3; zoom.getBoundingClientRect();
      zoom.style.transition = ''; zoom.style.transform = 'none'; zoom.style.opacity = 1;
    }
    function close() {
      if (cur < 0) return; const i = cur; clearTimeout(timer); cancelAnimationFrame(zoomAnim);
      lock(false);
      const done = () => { zoom.hidden = true; wrap.classList.remove('zoomed'); wrap.style.minHeight = ''; zoom.style.transform = ''; zoom.style.opacity = ''; };
      if (REDUCED) done(); else { zoom.style.transform = fromCell(); zoom.style.opacity = 0; setTimeout(() => { if (cur < 0) done(); }, 320); }
      const refocus = zoom.contains(document.activeElement); cur = -1; pinned = false;
      if (refocus) grid.children[i].focus({ preventScroll: true });
    }
    const step = d => { pinned = true; open((cur + d + OB.length) % OB.length, true); };
    Q('.oz-prev', zoom).addEventListener('click', e => { e.stopPropagation(); step(-1); });
    Q('.oz-next', zoom).addEventListener('click', e => { e.stopPropagation(); step(1); });
    Q('.oz-x', zoom).addEventListener('click', e => { e.stopPropagation(); close(); });
    zoom.addEventListener('click', () => { if (cur >= 0 && !pinned) { pinned = true; zoom.classList.add('pinned'); } });
    zoom.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !pinned) close(); });
    document.addEventListener('click', e => { if (cur >= 0 && pinned && !zoom.contains(e.target) && !e.target.closest('.ocell')) close(); }, sig);
    document.addEventListener('keydown', e => {
      if (cur < 0) return;
      if (e.key === 'Escape') close();
      else if (pinned && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); }
    }, sig);
    buildGrid();
    return fig;
  };

  // 6. online: eight tasks, one clock ─────────────────────────────────────────────────────────────────────────────
  FIGS.online = (el, D) => {
    // one session clock drives both rows: eight tasks (top), generating share and the session split (bottom)
    // phones (nar): 2x4 task grid, then the two bottom panels stacked, in a 480-wide viewBox
    const nar = el.clientWidth < 600, VW = nar ? 480 : 960, SHORT = { 'Dogs vs. Cats Classification': 'Dogs vs. Cats', 'Patent Phrase Matching': 'Patent Phrases', 'Tweet Sentiment Extraction': 'Tweet Sentiment' };
    const ARMS = ['blocking', 'free1_p1k', 'free1_p4k', 'free1_p16k'];
    const part = el.dataset.part || 'all';   // 'grid' = the eight tasks (Figure 6), 'idle' = generating share + session split (Figure 7)
    let model = 'dsv4', charts = [], C = null, bars = [], clk, ST, BX, BW;   // model picker: Qwen3.8-27B or DeepSeek-V4-Flash (D.onl, online_models.py)
    const AC = a => ARM[a][1];   // both models in the site green
    const draw = () => {
    const PRO = '#6CC487', INK = '#1E7A3E';
    const VB = { all: nar ? '0 0 480 1460' : '0 0 960 800', grid: nar ? '0 0 480 830' : '0 0 960 486', idle: nar ? '0 846 480 614' : '0 482 960 318' }[part];   // phones: the bottom panels sit 30 lower so the legend clears the panel title
    const svg = fresh(el, VB), MO = D.onl[model], O = MO.share, G = O.grid;
    charts = part === 'idle' ? [] : O.tasks.map((tk, i) => {
      const NC = nar ? 2 : 4, col = i % NC, row = Math.floor(i / NC);
      const C = chart(svg, { ...(nar ? { x: 48 + col * 236, y: 96 + row * 186, w: 180, h: 116 } : { x: 40 + col * 232, y: 84 + row * 205, w: 190, h: 130 }), xd: [0, 120], yd: [0, 100], xt: [0, 60, 120].map(t => [t, String(t)]), yt: [0, 50, 100].map(v => [v, String(v)]), title: nar ? SHORT[tk.name] || tk.name : tk.name });
      const tt = Q('.t-title', C.g); if (!nar && SHORT[tk.name] && tt.getComputedTextLength() > C.w + 6) tt.textContent = SHORT[tk.name];   // a full name wider than its plot runs into the next panel
      ARMS.forEach(a => { const m = tk.arms[a].m; C.add(m.map((r, j) => [G[j], r[0]]), { c: AC(a), dash: ARM[a][2], w: a === 'free1_p16k' ? 2.4 : 1.7, hr: 3.2, band: m.map((r, j) => [G[j], r[2]]).concat(m.map((r, j) => [G[j], r[1]]).reverse()) }); });
      return C;
    });
    const LY = part === 'idle' ? (nar ? 866 : 500) : 22;
    legend(svg, 0, LY, ARMS.map(a => [ARM[a][0], AC(a), ARM[a][2], false]), nar ? 10 : 14, 'Tokens per Wait:', VW / 2);
    if (part !== 'idle') { E(svg, 'text', { x: nar ? 8 : 40, y: 54, class: 't-sub' }, 'Seeds Beating the Median Human (%)');
      E(svg, 'text', { x: VW / 2, y: nar ? 818 : 472, 'text-anchor': 'middle', class: 't-lab' }, 'Session Time (min)'); }
    clk = E(svg, 'text', { x: nar ? 472 : 920, y: part === 'idle' ? (nar ? 918 : LY) : (nar ? 54 : LY + 5), 'text-anchor': 'end', class: 't-strong', style: 'font-size:15px' });
    if (part === 'grid') return;
    // bottom row: generating share over time (log clock) and the mean split of the session
    C = chart(svg, { x: 70, y: nar ? 930 : 548, w: nar ? 386 : 380, h: nar ? 170 : 190, xs: 'log', xd: [1, 120], yd: [0, 1], xt: [1, 5, 10, 30, 60, 120].map(t => [t, String(t)]), yt: [0, .25, .5, .75, 1].map(v => [v, pct(v)]), title: 'Share of Session Spent Generating', xl: 'Session Time (min, log)', yo: 40 });
    ARMS.forEach(a => C.add(D.onl.tp.map((t, i) => [t, MO.pooled[a][i]]), { c: AC(a), dash: ARM[a][2], w: a === 'free1_p16k' ? 2.6 : 2 }));
    BX = nar ? 90 : 565; BW = nar ? 366 : 300; const BY = nar ? 1164 : 520; bars = [];
    E(svg, 'text', { x: BX, y: BY + 16, class: 't-title' }, 'Split of the Session So Far');
    ST = MO.split;   // running split at each minute, mean over 8 tasks
    ARMS.forEach((a, i) => {
      const y = BY + 40 + i * 44;
      E(svg, 'text', { x: BX - 10, y: y + 17, 'text-anchor': 'end', class: 't-strong', style: `fill:${a === 'blocking' ? '#666666' : pc(AC(a))}` }, a === 'blocking' ? 'Reactive' : ARM[a][0]);
      const segs = ['#8D8D86', PRO, 'var(--warn)', '#E4E4E1'].map(c => E(svg, 'rect', { y, height: 24, fill: c }));
      const fs = 'font-size:14.5px', ty = y + 17;
      const tr = E(svg, 'text', { x: BX + 4, y: ty, class: 't-strong', style: `${fs};fill:#FFFFFF` }), tf = E(svg, 'text', { y: ty, class: 't-strong', style: `${fs};fill:${INK}` }), ti = E(svg, 'text', { y: ty, 'text-anchor': 'middle', class: 't-lab', style: `${fs};fill:#555555` });
      bars.push({ a, segs, tr, tf, ti });
    });
    const AY = BY + 40 + 4 * 44 - 6; E(svg, 'line', { x1: BX, x2: BX + BW, y1: AY, y2: AY, stroke: '#9A9A9A' });
    [0, .25, .5, .75, 1].forEach(v => E(svg, 'text', { x: BX + BW * v, y: AY + 16, 'text-anchor': 'middle', class: 't-ax' }, pct(v)));
    legend(svg, 0, nar ? 1436 : 784, [['Reactive Compute', '#8D8D86', null, false], ['Proactive Compute', PRO, null, false], ['Idle', '#D4D4D0', null, false]], nar ? 10 : 14, null, nar ? 240 : BX + BW / 2);   // centred under the bars (on phones, centred on the screen)
    };
    const CLK = 4400, fig = { dur: 4800, render: t => {
      const m = 120 * clamp(t / CLK);
      charts.forEach(c => c.reveal(m / 120));
      if (C) C.reveal(m <= 1 ? 0 : Math.log(m) / Math.log(120));
      clk.textContent = `t = ${Math.round(m)} min`; if (fig.ro) fig.ro.textContent = '';
      // the split covers the session so far, so it is recomputed every minute of the clock
      const mi = Math.max(0, Math.min(D.onl.ts.length - 1, Math.round(m) - 1)), on = t > 0;
      bars.forEach(bb => { const v = ST[bb.a][mi]; let x0 = 0;
        bb.segs.forEach((e, j) => { e.setAttribute('x', BX + BW * x0); e.setAttribute('width', on ? BW * v[j] : 0); x0 += v[j]; });
        const [r, f, , id] = v; bb.tr.textContent = on ? pct(r) : ''; bb.tf.textContent = on && f > .005 ? pct(f) : '';
        // the reactive share sits inside its dark segment in white; when it doesn't fit, it moves just past the bar's coloured part in dark grey
        const rw = on ? bb.tr.getComputedTextLength() : 0, fit = rw + 6 <= BW * r, xr = BX + BW * (r + f) + 5;
        bb.tr.setAttribute('x', fit || f > .005 ? BX + 4 : xr); bb.tr.style.fill = fit ? '#FFFFFF' : '#444444';
        if (!fit && f > .005) { bb.tr.setAttribute('x', xr); bb.tf.setAttribute('x', xr + rw + 6); } else bb.tf.setAttribute('x', xr);
        const after = fit ? (f > .005 ? xr + bb.tf.getComputedTextLength() + 8 : BX + BW * r) : xr + rw + (f > .005 ? bb.tf.getComputedTextLength() + 6 : 0) + 8;
        bb.ti.textContent = on ? pct(id) : ''; bb.ti.setAttribute('x', Math.max(BX + BW * (1 - id / 2) + (f > .005 ? 28 : 0), after + 22)); });
    } };
    controls(el, fig, { extra: bar => seg(bar, 'Model', ['dsv4', 'qwen'].map(k => [k, MODEL[k]]), model, v => { model = v; draw(); replay(fig); }) });
    draw();
    return fig;
  };

  FIGS.harvey = (el, D) => {
    // static: every method in its own colour and marker, with a vertical legend on the right (below the chart on phones)
    const H = D.harvey, HS = '#2B6CB0';
    const pent = (x, y, r) => 'M' + Array.from({ length: 5 }, (_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; return [x + r * Math.cos(a), y + r * Math.sin(a)].map(v => v.toFixed(1)).join(','); }).join(' L') + 'Z';
    const star = (x, y, r) => 'M' + Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r; return [x + q * Math.cos(a), y + q * Math.sin(a)].map(v => v.toFixed(1)).join(','); }).join(' L') + 'Z';
    const dot = (x, y) => `M${x - 6},${y} a6,6 0 1,0 12,0 a6,6 0 1,0 -12,0Z`;
    const M = {
      plain: { name: 'Plain Study', c: '#A3A39C', mk: (x, y) => `M${x},${y - 5.5} L${x + 5},${y + 3.5} L${x - 5},${y + 3.5}Z`, pts: H.series.plain.map(r => [r[1], r[2]]) },
      wiki: { name: 'Wiki Study', c: '#84C45A', mk: (x, y) => `M${x},${y - 5.5} L${x + 5.5},${y} L${x},${y + 5.5} L${x - 5.5},${y}Z`, pts: H.series.wiki.map(r => [r[1], r[2]]) },
      par: { name: 'Parallel, N Agents', c: '#1F7A3E', mk: (x, y) => `M${x - 4.6},${y} a4.6,4.6 0 1,0 9.2,0 a4.6,4.6 0 1,0 -9.2,0Z`, pts: H.series.par.map(r => [r[1], r[2]]), labs: H.series.par.map(r => r[0]) },
      ser: { name: 'Serial, N Agents', c: '#5BAE47', dash: '6 4', mk: (x, y) => `M${x - 4.2},${y - 4.2} h8.4 v8.4 h-8.4Z`, pts: H.series.ser.map(r => [r[1], r[2]]), labs: H.series.ser.map(r => r[0]) },
      hier: { name: 'Hierarchical Summary', c: '#0B4426', mk: (x, y) => star(x, y, 7.5), pts: H.schema },
      rag: { name: 'RAG', c: '#6E6E68', mk: dot, pts: [H.pts.rag_tool_opt] },
      rlm: { name: 'RLM Study', c: '#3A3A36', mk: (x, y) => pent(x, y, 9.5), hollow: true, pts: [H.pts.rlm] },   // an outline: it sits on Serial N = 4, which stays visible inside it
    };
    const ORDER = ['plain', 'wiki', 'ser', 'par', 'hier', 'rag', 'rlm'];
    const nar = el.clientWidth < 600, svg = fresh(el, nar ? '0 0 480 520' : '0 0 960 400');
    const C = chart(svg, { x: nar ? 62 : 70, y: 46, w: nar ? 400 : 560, h: nar ? 270 : 290, title: 'Test-Time Efficiency vs Study Price', xs: 'log', xd: [0.02, 6], yd: [0.36, 0.6], xt: [[0.1, '$0.10'], [1, '$1']], yt: [.4, .45, .5, .55, .6].map(v => [v, String(Math.round(v * 100))]), xl: 'Study Price (USD)', yl: 'Test-Time Efficiency E (%)', yo: 44 });
    C.reveal(1);
    E(C.g, 'text', { x: C.w - 4, y: C.h - 8, 'text-anchor': 'end', class: 't-ax' }, `No study: E = ${Math.round(H.none * 100)}%`);   // below the zoomed range
    const segs = [], marks = [], labs = [];
    ORDER.forEach(k => { const m = M[k], g = E(C.g, 'g'), pts = m.pts.map(([x, y]) => [C.X(x), C.Y(y)]);
      if (pts.length > 1) E(g, 'path', { d: 'M' + pts.map(q => q.join(',')).join(' L'), fill: 'none', stroke: m.c, 'stroke-width': 2.4, 'stroke-dasharray': m.dash });
      pts.forEach(([x, y]) => E(g, 'path', { d: m.mk(x, y), fill: m.hollow ? 'none' : m.c, stroke: m.hollow ? m.c : 'var(--mark)', 'stroke-width': m.hollow ? 1.8 : 1 }));
      pts.slice(1).forEach((q, j) => segs.push([pts[j], q])); pts.forEach(q => marks.push([q[0], q[1], m.hollow ? 11 : 6]));
      (m.labs || []).forEach((l, j) => { if (k === 'ser' && M.par.pts.some(([x, y], i) => M.par.labs[i] === l && x === m.pts[j][0] && y === m.pts[j][1])) return;   // N = 1 is one shared point: label it once
        labs.push({ l, x: pts[j][0], y: pts[j][1], c: m.c, g }); }); });
    // N labels: the first spot around the point that clears every line, marker and label already placed
    const hit = (b, pad = 1.5) => segs.some(([a, c]) => { const n = Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1])); for (let i = 0; i <= n; i++) { const x = a[0] + (c[0] - a[0]) * i / n, y = a[1] + (c[1] - a[1]) * i / n; if (x > b[0] - pad && x < b[2] + pad && y > b[1] - pad && y < b[3] + pad) return true; } return false; })
      || marks.some(([x, y, r]) => x > b[0] - r && x < b[2] + r && y > b[1] - r && y < b[3] + r);
    const placed = [], CAND = [[0, -16], [0, 18], [13, -13], [-13, -13], [14, 0], [-14, 0], [13, 15], [-13, 15], [-14, -10], [-13, -9], [14, -10], [-14, 10], [14, 10], [0, -26], [0, 28]];
    labs.forEach(o => { const hw = 4.5 * o.l.length + 1, hh = 5;
      const box = ([dx, dy]) => [o.x + dx - hw, o.y + dy - hh, o.x + dx + hw, o.y + dy + hh];
      const ok = d => { const b = box(d); return !hit(b) && !placed.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) && b[1] > -20; };
      const d = CAND.find(ok) || CAND[0]; placed.push(box(d));
      E(o.g, 'text', { x: o.x + d[0], y: o.y + d[1] + 5, 'text-anchor': 'middle', class: 't-strong t-halo', style: `font-size:14px;fill:${o.c}` }, o.l); });
    // legend: one row per method, a line sample with its marker and the name
    const L = E(svg, 'g'), LX = nar ? 30 : 676, LY = nar ? 400 : 66, ROW = nar ? 30 : 34;
    ORDER.forEach((k, i) => { const m = M[k], x = nar ? LX + (i % 2) * 240 : LX, y = nar ? LY + Math.floor(i / 2) * ROW : LY + i * ROW;
      if (m.pts.length > 1) E(L, 'line', { x1: x, x2: x + 34, y1: y, y2: y, stroke: m.c, 'stroke-width': 2.4, 'stroke-dasharray': m.dash });
      E(L, 'path', { d: m.mk(x + 17, y), fill: m.hollow ? '#FFFFFF' : m.c, stroke: m.hollow ? m.c : 'var(--mark)', 'stroke-width': m.hollow ? 1.8 : 1 });
      E(L, 'text', { x: x + 44, y: y + 6, class: 't-leg', style: nar ? null : 'font-size:17px' }, m.name); });
    return { dur: 1, render: () => {} };
  };

  // 9. tool calls fall with a study; the uncapped solver thinks less and keeps its accuracy ───────────────────────────
  FIGS.tools = (el, D) => {
    const nar = el.clientWidth < 600, PS = [0, 256, 4096, 32768, 131072], BEDS = ['studybench', 'sweqa_pro', 'harvey'];
    const RP = { 0: 'var(--none)', 256: '#8CCB00', 4096: '#1FC23A', 32768: '#00934A', 131072: '#053B24' };
    const SH = { 4096: (x, y, r) => `M${x},${y - r} L${x + r},${y + r * .75} L${x - r},${y + r * .75}Z`, 32768: (x, y, r) => `M${x - r * .8},${y - r * .8} h${r * 1.6} v${r * 1.6} h${-r * 1.6}Z`, 131072: (x, y, r) => `M${x},${y - r} L${x + r},${y} L${x},${y + r} L${x - r},${y}Z` };   // paper Fig. 9 markers
    const Ps = [64, 256, 1024, 4096, 16384, 32768, 65536], PX = [[16, '0'], [64, '64'], [1024, '1k'], [65536, '64k']];
    const down = (C, y0, y1, lab) => { const g = E(C.top, 'g'), x = C.w + 14;   // arrow from no study down to the largest study
      E(g, 'line', { x1: x, x2: x, y1: y0, y2: y1 - 2, stroke: 'var(--accent)', 'stroke-width': 2.2 }); arrowHead(g, x, y1, 90, 'var(--accent)');
      E(g, 'text', { x: x + 8, y: (y0 + y1) / 2 - 2, class: 't-strong', style: 'fill:var(--accent-ink)' }, lab[0]); E(g, 'text', { x: x + 8, y: (y0 + y1) / 2 + 13, class: 't-lab', style: 'font-size:14.5px;fill:var(--accent-ink)' }, lab[1]); return g; };
    const ACC = '#C8372D', THK = '#1F5FAD', TRI = (x, y, r) => `M${x},${y - r * 1.1} L${x + r},${y + r * .75} L${x - r},${y + r * .75}Z`;   // accuracy = red triangles, thinking tokens = blue circles
    let bed = 'sweqa_pro', charts = [], anns = [];
    const draw = () => {
      charts = []; anns = [];
      // phone: one benchmark at full width, picked with the tabs above; desktop: the three benchmarks side by side
      const beds = nar ? [bed] : BEDS, svg = fresh(el, nar ? '0 0 480 690' : '0 0 960 670');
      const X = i => nar ? 74 : 64 + i * 305, W = nar ? 330 : 205, first = i => nar || i === 0, mid = i => nar || i === 1;
      beds.forEach((b, i) => {
        const A = D.calls[b], n = 7, T = D.T.slice(0, n), top = Math.ceil(Math.max(...PS.flatMap(p => A[String(p)].slice(0, n))) / 20) * 20;
        const C = chart(svg, { x: X(i), y: 40, w: W, h: 190, xs: 'log', xd: [64, T[n - 1]], yd: [0, top], xt: T.filter((t, j) => j % 2 === 0 || j === n - 1).map(t => [t, kfmt(t)]), yt: [0, top / 2, top].map(v => [v, String(v)]), title: nar ? 'Tool Calls' : BED[b], yl: first(i) ? 'Tool Calls' : null, yo: 50, xl: mid(i) ? 'Test Budget T' : null });
        PS.forEach(p => C.add(T.map((t, j) => [t, A[String(p)][j]]), { c: RP[p], dash: p ? null : '5 4', dots: true, hollow: !p, shape: SH[p], r: 2.6, w: p === 131072 ? 2.6 : 1.8, head: false }));
        const a0 = A['0'][n - 1], a1 = A['131072'][n - 1];
        anns.push(down(C, C.Y(a0), C.Y(a1), [`${(a0 / a1).toFixed(a0 / a1 >= 3 ? 0 : 1)}×`, 'fewer'])); charts.push(C);
        // lower row, as in the paper: thinking tokens and accuracy of the uncapped solver, both relative to no study
        const N = D.nat[b], n0 = N['0'][0];
        const R = Ps.map(p => [p, N[p][0] / n0, N[p][1] / n0, N[p][2] / n0]);
        const C2 = chart(svg, { x: X(i), y: nar ? 400 : 380, w: W, h: 190, xs: 'log', xd: [16, 65536], yd: [0, 1.25], xt: PX, yt: [0, .5, 1].map(v => [v, v.toFixed(1) + '×']), title: nar ? 'Uncapped Solver, Relative to No Study' : BED[b], yl: first(i) ? 'Relative to No Study' : null, yo: 50, xl: mid(i) ? 'Proactive Budget P (Uncapped Solver)' : null });
        E(C2.layer, 'line', { x1: C2.X(16), x2: C2.w, y1: C2.Y(1), y2: C2.Y(1), stroke: '#8A8A8A', 'stroke-dasharray': '2 4', 'stroke-width': 1.6 });
        C2.add([[16, 1]], { c: '#1A1A1A', dots: true, r: 3.4, head: false });
        C2.add(R.map(r => [r[0], r[1]]), { c: THK, dash: '6 3 1.5 3', dots: true, r: 3, w: 2, head: false });
        E(C2.g, 'text', { x: C2.X(32), y: C2.h + 18, 'text-anchor': 'middle', class: 't-ax' }, '//');
        anns.push(down(C2, C2.Y(1), C2.Y(R[R.length - 1][1]), [`${(1 / R[R.length - 1][1]).toFixed(1)}×`, 'fewer'])); charts.push(C2);
      });
      const LP = PS.map(p => [p ? kfmt(p) : 'No Study', RP[p], p ? null : '5 4', true, SH[p]]);
      const LB = [['Thinking Tokens', THK, '6 3 1.5 3']];
      // each legend sits under the row it describes
      if (nar) { legend(svg, 0, 302, LP.slice(0, 3), 14, 'Proactive Budget P:', 240); legend(svg, 0, 332, LP.slice(3), 14, null, 240); legend(svg, 0, 664, LB, 14, 'Uncapped Solver:', 240); }
      else { legend(svg, 0, 300, LP, 14, 'Proactive Budget P:', 480); legend(svg, 0, 650, LB, 14, 'Uncapped Solver:', 480); }
    };
    // curves draw left to right along x, then the drop arrows and the accuracy change fade in
    const DRAW = 1300;
    const fig = { dur: DRAW + 350, render: t => { charts.forEach(C => C.reveal(eo(clamp(t / DRAW)))); fadeIn(anns, eo(clamp((t - DRAW) / 350))); } };
    if (nar) controls(el, fig, { extra: bar => seg(bar, 'Benchmark', BEDS.map(b => [b, BED[b]]), bed, v => { bed = v; draw(); replay(fig); }) });
    draw();
    return fig;
  };

  // ── boot ───────────────────────────────────────────────────────────────────────────────────────────────────────
  fetch('data.json?v=20261203').then(r => r.json()).then(D => {
    const live = [];
    const build = el => {
      const i = live.findIndex(f => f.el === el), was = live[i];
      if (was) { was.player.stop(); QA('.ctl', el).forEach(c => c.remove()); }
      const make = FIGS[el.dataset.fig]; if (!make) return;
      const fig = make(el, D); fig.el = el;
      fig.still = !ANIMATED.has(el.dataset.fig);
      if (!fig.scrub && !fig.still) controls(el, fig);
      new Player(fig); fig.player.seek(fig.dur);
      if (was) { fig.seen = true; live[i] = fig; } else live.push(fig);
    };
    QA('[data-fig]').forEach(build);
    if (REDUCED) return;
    const io = new IntersectionObserver(es => es.forEach(e => {
      const fig = live.find(f => f.el === e.target); if (!fig) return;
      // replay every time the figure comes back into view after leaving it completely
      if (e.intersectionRatio === 0) { fig.seen = false; return; }
      if (e.intersectionRatio >= .35 && !fig.seen && !fig.still) { fig.seen = true; fig.player.play(0); }
    }), { threshold: [0, .35] });
    live.forEach(f => io.observe(f.el));
    // phone vs desktop layout: rebuild a figure when its width crosses 600 px
    let rt, narw = new Map(live.map(f => [f.el, f.el.clientWidth < 600]));
    addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => QA('[data-fig]').forEach(el => { const n = el.clientWidth < 600; if (narw.get(el) !== n) { narw.set(el, n); build(el); } }), 200); });
  }).catch(err => { console.error('figure error:', err && err.stack || err); QA('figure.fig .stage').forEach(s => { s.textContent = 'This figure could not load its data. Reload the page, or open it over http(s).'; s.classList.add('err'); }); });
  // contents rail: highlight the section being read
  const links = QA('nav.toc a'), heads = QA('main h2[id]');
  const so = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-10% 0px -80% 0px' });
  heads.forEach(h => so.observe(h));
})();
