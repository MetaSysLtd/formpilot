/* FormPilot animation engine: renders stick-figure demos from the pose data in data.js. */
(function () {
  const L = { tr: 70, nk: 13, hr: 11, ua: 38, fa: 34, th: 48, sh: 46, ft: 15 };
  const D2R = Math.PI / 180;
  const dir = (a) => [Math.sin(a * D2R), Math.cos(a * D2R)];
  const add = (p, a, len) => { const d = dir(a); return [p[0] + d[0] * len, p[1] + d[1] * len]; };
  const ang = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]) / D2R;
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);

  function ik(root, target, L1, L2, bend) {
    const dx = target[0] - root[0], dy = target[1] - root[1];
    let d = Math.hypot(dx, dy);
    d = Math.max(Math.abs(L1 - L2) + 0.5, Math.min(L1 + L2 - 0.3, d));
    const base = Math.atan2(dx, dy) / D2R;
    const c = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d);
    const a = Math.acos(Math.max(-1, Math.min(1, c))) / D2R;
    const a1 = base + (bend || 1) * a;
    const j = add(root, a1, L1);
    return [j, add(j, ang(j, target), L2)];
  }

  function mix(A, B, t) {
    if (!B || A === B) return A;
    const o = {};
    const keys = new Set([...Object.keys(A), ...Object.keys(B)]);
    keys.forEach((k) => {
      const a = A[k], b = B[k];
      if (a === undefined) { o[k] = b; return; }
      if (b === undefined) { o[k] = a; return; }
      if (Array.isArray(a)) o[k] = a.map((v, i) => lerp(v, b[i], t));
      else if (typeof a === 'number') o[k] = lerp(a, b, t);
      else o[k] = t < 0.5 ? a : b;
    });
    return o;
  }

  // ----- side view skeleton -----
  function sideJoints(p) {
    const J = {};
    J.hip = p.hip;
    J.shoulder = add(p.hip, p.tr, L.tr);
    const nk = p.nk !== undefined ? p.nk : p.tr;
    J.neck = add(J.shoulder, nk, L.nk);
    J.head = add(J.shoulder, nk, L.nk + L.hr);
    J.face = nk - 90;
    J.bend = p.bend || 0;
    const arm = (sfx, near) => {
      const hand = p['hand' + sfx], elbow = p['elbow' + sfx];
      if (hand && elbow) { J['elbow' + sfx] = elbow; J['hand' + sfx] = hand; return true; }
      if (hand) { const r = ik(J.shoulder, hand, L.ua, L.fa, p['eb' + sfx] || -1); J['elbow' + sfx] = r[0]; J['hand' + sfx] = r[1]; return true; }
      const ua = p['ua' + sfx], fa = p['fa' + sfx];
      if (ua !== undefined) { J['elbow' + sfx] = add(J.shoulder, ua, L.ua); J['hand' + sfx] = add(J['elbow' + sfx], fa !== undefined ? fa : ua, L.fa); return true; }
      return false;
    };
    if (!arm('', true)) { J.elbow = add(J.shoulder, 4, L.ua); J.hand = add(J.elbow, 4, L.fa); }
    if (!arm('2', false)) { J.elbow2 = [J.elbow[0] - 4, J.elbow[1] - 1]; J.hand2 = [J.hand[0] - 4, J.hand[1] - 1]; J.copyArm = true; }
    const leg = (sfx) => {
      const foot = p['foot' + sfx];
      if (foot) { const r = ik(J.hip, foot, L.th, L.sh, p['kb' + sfx] || 1); J['knee' + sfx] = r[0]; J['ankle' + sfx] = r[1]; }
      else if (p['th' + sfx] !== undefined) { J['knee' + sfx] = add(J.hip, p['th' + sfx], L.th); J['ankle' + sfx] = add(J['knee' + sfx], p['sh' + sfx] !== undefined ? p['sh' + sfx] : p['th' + sfx], L.sh); }
      else return false;
      const shA = ang(J['knee' + sfx], J['ankle' + sfx]);
      J['toe' + sfx] = add(J['ankle' + sfx], p['ft' + sfx] !== undefined ? p['ft' + sfx] : shA + 90, L.ft);
      return true;
    };
    if (!leg('')) { J.knee = add(J.hip, 0, L.th); J.ankle = add(J.knee, 0, L.sh); J.toe = add(J.ankle, 90, L.ft); }
    if (!leg('2')) { J.knee2 = [J.knee[0] - 4, J.knee[1]]; J.ankle2 = [J.ankle[0] - 4, J.ankle[1]]; J.toe2 = [J.toe[0] - 4, J.toe[1]]; }
    J.mid = J.hand;
    return J;
  }

  // ----- front view skeleton -----
  function frontJoints(p) {
    const J = {}, cx = 150, py = p.py, tl = p.tl || 70, sw = p.sw || 24, hw = p.hw || 11;
    J.pelvis = [cx, py];
    J.shoulder = [cx + sw, py - tl]; J.shoulder2 = [cx - sw, py - tl];
    J.neckBase = [cx, py - tl]; J.neck = [cx, py - tl - 12]; J.head = [cx, py - tl - 24];
    J.hip = [cx + hw, py]; J.hip2 = [cx - hw, py];
    const R = (base, off) => [base[0] + off[0], base[1] + off[1]];
    const Lm = (base, off) => [base[0] - off[0], base[1] + off[1]];
    J.elbow = R(J.shoulder, p.el); J.hand = R(J.shoulder, p.hd);
    J.elbow2 = Lm(J.shoulder2, p.el2 || p.el); J.hand2 = Lm(J.shoulder2, p.hd2 || p.hd);
    J.knee = R(J.hip, p.kn); J.ankle = R(J.hip, p.an);
    J.knee2 = Lm(J.hip2, p.kn2 || p.kn); J.ankle2 = Lm(J.hip2, p.an2 || p.an);
    J.toe = [J.ankle[0] + 9, J.ankle[1] + 3]; J.toe2 = [J.ankle2[0] - 9, J.ankle2[1] + 3];
    J.mid = [(J.hand[0] + J.hand2[0]) / 2, (J.hand[1] + J.hand2[1]) / 2];
    return J;
  }

  // ----- timeline -----
  function buildTimeline(view, tempo) {
    if (view.cycle) return { cycle: true, total: view.cycle.period, steps: [] };
    const fr = view.frames;
    if (view.seq) {
      let from = 0; const steps = [];
      view.seq.forEach(([to, d, label]) => { steps.push({ from, to, d, label }); from = to; });
      return { steps, total: steps.reduce((s, x) => s + x.d, 0) };
    }
    const t = tempo || view.tempo || [2, 1, 3, 0.6];
    const lab = view.labels || ['LIFT', 'HOLD', 'LOWER', ''];
    const pause = t[3] !== undefined ? t[3] : 0.6;
    const steps = [
      { from: 0, to: 1, d: t[0], label: lab[0], kind: 'up' },
      { from: 1, to: 1, d: t[1], label: lab[1], kind: 'hold' },
      { from: 1, to: 0, d: t[2], label: lab[2], kind: 'down' },
    ];
    if (pause > 0) steps.push({ from: 0, to: 0, d: pause, label: lab[3] || 'RESET', kind: 'rest' });
    if (fr.length < 2) steps.length = 1;
    return { steps: steps.filter((s) => s.d > 0), total: steps.reduce((s, x) => s + x.d, 0) };
  }

  function poseAt(view, tl, time) {
    const fr = view.frames;
    if (tl.cycle) {
      const ph = (time % tl.total) / tl.total;
      const p = Object.assign({}, fr[0]);
      view.cycle.parts.forEach((c) => {
        const a = (ph * 360 + (c.ph || 0)) * D2R;
        let y = c.c[1] + Math.sin(a) * c.ry;
        if (c.flat !== undefined) y = Math.min(y, c.flat);
        p[c.j] = [c.c[0] + Math.cos(a) * c.rx, y];
      });
      return { pose: p, step: { label: view.label || 'KEEP GOING' }, stepIdx: 0, stepT: ph, remain: 0 };
    }
    let t = time % tl.total, i = 0;
    while (i < tl.steps.length - 1 && t >= tl.steps[i].d) { t -= tl.steps[i].d; i++; }
    const s = tl.steps[i];
    const k = Math.min(1, t / s.d);
    return { pose: mix(fr[s.from], fr[s.to], ease(k)), step: s, stepIdx: i, stepT: k, remain: s.d - t };
  }

  // ----- drawing helpers -----
  const f1 = (n) => Math.round(n * 10) / 10;
  const f2 = (n) => Math.round(n * 100) / 100;
  const P = (p) => `${f1(p[0])},${f1(p[1])}`;
  const seg = (a, b, w, cls, extra) => `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke-width="${w}" class="${cls}" ${extra || ''}/>`;

  function angleAt(a, j, b) {
    const v1 = [a[0] - j[0], a[1] - j[1]], v2 = [b[0] - j[0], b[1] - j[1]];
    const d = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1);
    return Math.acos(Math.max(-1, Math.min(1, d))) / D2R;
  }
  function arc(a, j, b, r) {
    const u = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
    const u1 = u([a[0] - j[0], a[1] - j[1]]), u2 = u([b[0] - j[0], b[1] - j[1]]);
    const s = [j[0] + u1[0] * r, j[1] + u1[1] * r], e = [j[0] + u2[0] * r, j[1] + u2[1] * r];
    const cross = u1[0] * u2[1] - u1[1] * u2[0];
    const bis = u([u1[0] + u2[0], u1[1] + u2[1]]);
    return { d: `M${P(s)} A${r},${r} 0 0 ${cross > 0 ? 1 : 0} ${P(e)}`, label: [j[0] + bis[0] * (r + 13), j[1] + bis[1] * (r + 13)] };
  }
  let VB = { x: 0, y: 0, w: 300, h: 260 };
  function pill(x, y, text, cls) {
    text = String(text).replace(/\s*\u2014\s*/g, ', ');
    const w = text.length * 5.6 + 12;
    x = Math.max(VB.x + w / 2 + 2, Math.min(VB.x + VB.w - w / 2 - 2, x));
    y = Math.max(VB.y + VB.h * 0.2, Math.min(VB.y + VB.h - 10, y));
    return `<g class="pill ${cls || ''}"><rect x="${f1(x - w / 2)}" y="${f1(y - 8)}" width="${f1(w)}" height="16" rx="8"/><text x="${f1(x)}" y="${f1(y + 3.5)}">${text}</text></g>`;
  }

  const TRIPLE = {
    elbow: ['shoulder', 'elbow', 'hand'], knee: ['hip', 'knee', 'ankle'], hip: ['shoulder', 'hip', 'knee'], shoulder: ['hip', 'shoulder', 'elbow'],
    elbow2: ['shoulder2', 'elbow2', 'hand2'], knee2: ['hip', 'knee2', 'ankle2'],
  };

  function hotZones(J, hot, front, pulse) {
    const out = [];
    const ell = (c, rx, ry, rot) => out.push(`<ellipse class="hot" cx="${f1(c[0])}" cy="${f1(c[1])}" rx="${rx}" ry="${ry}" transform="rotate(${f1(rot)} ${f1(c[0])} ${f1(c[1])})" style="opacity:${f1(0.35 + 0.35 * pulse)}"/>`);
    if (front) {
      const S = J.shoulder, S2 = J.shoulder2, py = J.pelvis[1], sy = S[1];
      const both = (fn) => { fn(1); fn(-1); };
      hot.forEach((h) => {
        if (h === 'chest') both((s) => ell([150 + s * 11, sy + 13], 10, 7, 0));
        if (h === 'delts' || h === 'rearDelts') { ell(S, 7, 7, 0); ell(S2, 7, 7, 0); }
        if (h === 'lats') both((s) => ell([150 + s * 19, sy + 28], 6, 15, s * -10));
        if (h === 'upperBack') both((s) => ell([150 + s * 11, sy - 2], 9, 5, 0));
        if (h === 'core') ell([150, (sy + py) / 2 + 10], 10, 18, 0);
        if (h === 'quads') { ell(mid(J.hip, J.knee), 6, 15, -ang(J.hip, J.knee)); ell(mid(J.hip2, J.knee2), 6, 15, -ang(J.hip2, J.knee2)); }
        if (h === 'glutes') { ell([J.hip[0] + 6, py + 2], 6, 9, 0); ell([J.hip2[0] - 6, py + 2], 6, 9, 0); }
        if (h === 'biceps' || h === 'triceps') { ell(mid(J.shoulder, J.elbow), 5, 12, -ang(J.shoulder, J.elbow)); ell(mid(J.shoulder2, J.elbow2), 5, 12, -ang(J.shoulder2, J.elbow2)); }
      });
      return out.join('');
    }
    const Z = {
      chest: ['shoulder', 'hip', 0.2, -1, 7, 11], upperBack: ['shoulder', 'hip', 0.22, 1, 6, 12], lats: ['shoulder', 'hip', 0.35, 1, 6, 14],
      core: ['shoulder', 'hip', 0.62, -1, 6, 13], glutes: ['hip', 'knee', 0.12, 1, 7, 9], quads: ['hip', 'knee', 0.5, -1, 6, 15],
      hams: ['hip', 'knee', 0.5, 1, 6, 15], calves: ['knee', 'ankle', 0.35, 1, 5, 11], biceps: ['shoulder', 'elbow', 0.5, -1, 5, 11],
      triceps: ['shoulder', 'elbow', 0.5, 1, 5, 11], delts: ['shoulder', 'elbow', 0.08, 0, 7, 8], rearDelts: ['shoulder', 'elbow', 0.1, 1, 6, 7],
      forearms: ['elbow', 'hand', 0.4, 0, 4, 9],
    };
    hot.forEach((h) => {
      const z = Z[h]; if (!z) return;
      const a = J[z[0]], b = J[z[1]];
      const c = [lerp(a[0], b[0], z[2]), lerp(a[1], b[1], z[2])];
      const sa = ang(a, b);
      let side = z[3];
      const trunk = z[0] === 'shoulder' && z[1] === 'hip', up = ang(b, a);
      const frontDir = trunk ? (J.bend ? up - 90 : J.face) : sa + 90; // trunk front = face direction
      const n = dir(frontDir);
      const off = trunk ? 5 : 3;
      // a rounded or arched back (cat-cow): the zone follows the same bow as torsoSide
      if (trunk && J.bend) { const bn = dir(up + 90), t = 1 - z[2], bow = J.bend * 4 * t * (1 - t); c[0] += bn[0] * bow; c[1] += bn[1] * bow; }
      if (side) { c[0] += -side * n[0] * off; c[1] += -side * n[1] * off; }
      ell(c, z[4], z[5], -sa);
    });
    return out.join('');
  }
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

  function props(scene, J, front, layer) {
    return scene.map((s) => {
      const isBack = ['rect', 'line', 'circle'].includes(s.k);
      if ((layer === 'back') !== isBack) return '';
      // equipment is what the person lies on, hangs from or steps on: always clearly visible. The numbers in the data
      // only set front from back. Thin lines (the floor) stay quiet; a big area (a mat, a pad behind the body) is an outline.
      const raw = s.o !== undefined ? s.o : 0.55, thin = s.k === 'line' && (s.w || 4) <= 2, big = s.k === 'rect' && s.w > 40 && s.h > 60;
      const o = thin ? Math.max(0.45, raw) : f2(0.86 + 0.14 * raw);
      const j = s.j ? (s.j === 'mid' ? J.mid : J[s.j]) : null;
      switch (s.k) {
        case 'rect': return `<rect class="${big ? 'eqb' : 'eq'}" x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.r || 0}" style="opacity:${o}"/>`;
        case 'line': return `<line class="eqs" x1="${s.a[0]}" y1="${s.a[1]}" x2="${s.b[0]}" y2="${s.b[1]}" stroke-width="${s.w || 4}" style="opacity:${o}"/>`;
        case 'circle': return `<circle class="eqs" cx="${s.c[0]}" cy="${s.c[1]}" r="${s.r}" stroke-width="4" fill="none" style="opacity:${o}"/>`;
        case 'cable': return `<line class="cable" x1="${s.a[0]}" y1="${s.a[1]}" x2="${f1(j[0])}" y2="${f1(j[1])}"/><circle class="pulley" cx="${s.a[0]}" cy="${s.a[1]}" r="4"/>`;
        case 'lever': return `<line class="eqs" x1="${s.a[0]}" y1="${s.a[1]}" x2="${f1(j[0])}" y2="${f1(j[1])}" stroke-width="5" style="opacity:.6"/><circle class="pulley" cx="${s.a[0]}" cy="${s.a[1]}" r="4"/>`;
        case 'handle': return `<circle class="metal" cx="${f1(j[0])}" cy="${f1(j[1])}" r="4.5"/>`;
        case 'rope': return `<path class="rope" d="M${P(j)} l-4,9 M${P(j)} l4,9"/>`;
        case 'rope2': return `<path class="rope" d="M${P(J.hand)} Q150,${f1(J.hand[1] + 6)} ${P(J.hand2)}"/>`;
        case 'bar2': return `<line class="metalbar" x1="${f1(J.hand2[0] - 12)}" y1="${f1(J.hand2[1])}" x2="${f1(J.hand[0] + 12)}" y2="${f1(J.hand[1])}"/>`;
        case 'db': {
          const sc = s.s || 1, c = [j[0], j[1] + (s.dy || 0)];
          if (front || s.v) return `<g transform="translate(${f1(c[0])},${f1(c[1])}) scale(${sc})"><rect class="metal" x="-2" y="-9" width="4" height="18" rx="1"/><rect class="plate" x="-5" y="-12" width="10" height="5" rx="2"/><rect class="plate" x="-5" y="7" width="10" height="5" rx="2"/></g>`;
          return `<g transform="translate(${f1(c[0])},${f1(c[1])}) scale(${sc})"><rect class="metal" x="-9" y="-2" width="18" height="4" rx="1"/><rect class="plate" x="-12" y="-5" width="5" height="10" rx="2"/><rect class="plate" x="7" y="-5" width="5" height="10" rx="2"/></g>`;
        }
        case 'platform': {
          const sh = s.shift || 0, base = add(J.ankle, s.ang + 180, -sh * 0);
          const c = add(add(J.ankle, s.ang + 180, 6 + sh), s.ang - 90, 4);
          const a = add(c, s.ang, s.len / 2), b = add(c, s.ang + 180, s.len / 2);
          void base;
          return `<line class="metalbar" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke-width="7"/>`;
        }
        case 'pad': {
          const sa = ang(J.knee, J.ankle), n = dir(sa + 90 * (s.side || 1));
          const c = [J.ankle[0] + n[0] * 8 - dir(sa)[0] * 6, J.ankle[1] + n[1] * 8 - dir(sa)[1] * 6];
          return `<circle class="padc" cx="${f1(c[0])}" cy="${f1(c[1])}" r="7"/>`;
        }
      }
      return '';
    }).join('');
  }

  // ----- mannequin renderer -----
  function cap(a, b, r1, r2, cls) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L0 = Math.hypot(dx, dy) || 0.01;
    const nx = -dy / L0, ny = dx / L0;
    const A1 = [a[0] + nx * r1, a[1] + ny * r1], B1 = [b[0] + nx * r2, b[1] + ny * r2];
    const B2 = [b[0] - nx * r2, b[1] - ny * r2], A2 = [a[0] - nx * r1, a[1] - ny * r1];
    return `<path class="${cls}" d="M${P(A1)} L${P(B1)} A${f1(r2)},${f1(r2)} 0 0 0 ${P(B2)} L${P(A2)} A${f1(r1)},${f1(r1)} 0 0 0 ${P(A1)}Z"/>`;
  }
  const at = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  function limb(a, b, r1, r2, cls, hl) {
    let s = cap(a, b, r1, r2, cls);
    if (hl) s += cap([a[0] - 0.9, a[1] - 1.1], [b[0] - 0.9, b[1] - 1.1], r1 * 0.38, r2 * 0.38, 'hl');
    return s;
  }
  function smooth(pts) { // closed catmull-rom -> bezier
    const n = pts.length; let d = `M${P(pts[0])}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${P(c1)} ${P(c2)} ${P(p2)}`;
    }
    return d + 'Z';
  }
  function armSide(S, E, H, far, g) {
    const k = g ? 'gh' : far ? 'f' : '';
    return limb(S, E, 5.6, 4.6, 'sk' + k, !g && !far) + cap(S, at(S, E, 0.42), 6.4, 5.6, 'shirt' + k) + limb(E, H, 4.5, 3.6, 'sk' + k, !g && !far) + `<circle class="sk${k}" cx="${f1(H[0])}" cy="${f1(H[1])}" r="4.3"/>`;
  }
  function legSide(Hp, K, A, T, far, g) {
    const k = g ? 'gh' : far ? 'f' : '';
    const heel = add(A, ang(A, T) + 180, 3);
    return limb(Hp, K, 8.2, 6.2, 'sk' + k, !g && !far) + cap(Hp, at(Hp, K, 0.55), 8.8, 7.4, 'shorts' + k) + limb(K, A, 6.2, 4.4, 'sk' + k, !g && !far) + cap(heel, T, 4.8, 3.6, 'shoe' + k);
  }
  function headSide(J, g) {
    const k = g ? 'gh' : '';
    const up = dir(ang(J.shoulder, J.head)), fc = dir(J.face), bk = [-fc[0], -fc[1]];
    const H = J.head;
    let s = limb(J.shoulder, J.neck, 4.8, 4.4, 'sk' + k, false);
    if (g) return s + `<circle class="skgh" cx="${f1(H[0])}" cy="${f1(H[1])}" r="12"/>`;
    s += `<circle class="hair" cx="${f1(H[0] + bk[0] * 1.6 + up[0] * 1.6)}" cy="${f1(H[1] + bk[1] * 1.6 + up[1] * 1.6)}" r="12"/>`;
    s += `<circle class="sk" cx="${f1(H[0] + fc[0] * 1.6 - up[0] * 1.2)}" cy="${f1(H[1] + fc[1] * 1.6 - up[1] * 1.2)}" r="10.6"/>`;
    s += `<circle class="sk" cx="${f1(H[0] + fc[0] * 10.8 - up[0] * 1)}" cy="${f1(H[1] + fc[1] * 10.8 - up[1] * 1)}" r="2.3"/>`;
    s += `<circle class="ear" cx="${f1(H[0] - fc[0] * 1.5)}" cy="${f1(H[1] - fc[1] * 1.5)}" r="2.6"/>`;
    s += `<circle class="eye" cx="${f1(H[0] + fc[0] * 6.5 + up[0] * 1.8)}" cy="${f1(H[1] + fc[1] * 6.5 + up[1] * 1.8)}" r="1.6"/>`;
    return s;
  }
  function torsoSide(J, g) {
    const k = g ? 'gh' : '';
    // bend: a rounded (positive) or arched back, for cat-cow; every other drawing has none
    const h = J.hip, s = J.shoulder, u = dir(ang(h, s)), f = J.bend ? dir(ang(h, s) - 90) : dir(J.face);
    const bn = dir(ang(h, s) + 90), bow = (t) => (J.bend || 0) * 4 * Math.max(0, t) * Math.max(0, 1 - t);
    const pt = (t, off) => [h[0] + (s[0] - h[0]) * t + f[0] * off + bn[0] * bow(t), h[1] + (s[1] - h[1]) * t + f[1] * off + bn[1] * bow(t)];
    const pts = [pt(-0.06, 0), pt(0.02, 8), pt(0.36, 7.5), pt(0.72, 11.5), pt(0.98, 7), [s[0] + u[0] * 5, s[1] + u[1] * 5], pt(0.98, -8), pt(0.7, -9.5), pt(0.36, -7.5), pt(0.04, -10)];
    let out = `<path class="shirt${k}" d="${smooth(pts)}"/>`;
    if (!g) out += `<path class="hl" d="${smooth([pt(0.45, 4), pt(0.72, 8.5), pt(0.92, 4.5), pt(0.72, 2)])}"/>`;
    out += `<circle class="shorts${k}" cx="${f1(h[0])}" cy="${f1(h[1])}" r="9.6"/>`;
    return out;
  }
  function figureSide(J, g) {
    let s = '';
    s += legSide(J.hip, J.knee2, J.ankle2, J.toe2, true, g);
    s += armSide(J.shoulder, J.elbow2, J.hand2, true, g);
    s += torsoSide(J, g);
    s += headSide(J, g);
    s += legSide(J.hip, J.knee, J.ankle, J.toe, false, g);
    s += armSide(J.shoulder, J.elbow, J.hand, false, g);
    return s;
  }
  function figureFront(J, g) {
    const k = g ? 'gh' : '';
    const S = J.shoulder, S2 = J.shoulder2, py = J.pelvis[1], sy = S[1], tl = py - sy;
    let s = '';
    const leg = (Hp, K, A, T) => limb(Hp, K, 8.6, 6.4, 'sk' + k, !g) + cap(Hp, at(Hp, K, 0.5), 9.2, 7.8, 'shorts' + k) + limb(K, A, 6.2, 4.6, 'sk' + k, !g) + cap(A, T, 4.6, 4, 'shoe' + k);
    s += leg(J.hip, J.knee, J.ankle, J.toe) + leg(J.hip2, J.knee2, J.ankle2, J.toe2);
    // torso
    const w = (x) => [150 + x[0], x[1]];
    const pts = [w([-27, sy - 1]), w([-21, sy - 5]), w([21, sy - 5]), w([27, sy - 1]), w([22, sy + tl * 0.38]), w([16, sy + tl * 0.72]), w([17, py + 3]), w([-17, py + 3]), w([-16, sy + tl * 0.72]), w([-22, sy + tl * 0.38])];
    s += `<path class="shirt${k}" d="${smooth(pts)}"/>`;
    s += `<path class="shorts${k}" d="${smooth([w([-17, py - 7]), w([17, py - 7]), w([19, py + 8]), w([0, py + 11]), w([-19, py + 8])])}"/>`;
    if (!g) s += `<path class="hl" d="${smooth([w([-14, sy + 4]), w([-4, sy + 2]), w([-6, sy + tl * 0.45]), w([-15, sy + tl * 0.4])])}"/>`;
    const arm = (Sh, E, H) => limb(Sh, E, 6, 4.9, 'sk' + k, !g) + cap(Sh, at(Sh, E, 0.42), 7, 6, 'shirt' + k) + limb(E, H, 4.8, 3.8, 'sk' + k, !g) + `<circle class="sk${k}" cx="${f1(H[0])}" cy="${f1(H[1])}" r="4.5"/>`;
    s += arm(S, J.elbow, J.hand) + arm(S2, J.elbow2, J.hand2);
    s += limb(J.neckBase, J.neck, 5.2, 4.8, 'sk' + k, false);
    const H = J.head;
    if (g) return s + `<circle class="skgh" cx="${H[0]}" cy="${H[1]}" r="12"/>`;
    s += `<circle class="ear" cx="${H[0] - 11}" cy="${H[1] + 1}" r="2.8"/><circle class="ear" cx="${H[0] + 11}" cy="${H[1] + 1}" r="2.8"/>`;
    s += `<circle class="sk" cx="${H[0]}" cy="${H[1]}" r="11.5"/><path class="hair" d="M${H[0] - 11.8},${H[1] - 1} A12,12 0 0 1 ${H[0] + 11.8},${H[1] - 1} Q${H[0]},${H[1] - 7} ${H[0] - 11.8},${H[1] - 1}Z"/>`;
    s += `<circle class="eye" cx="${H[0] - 4}" cy="${H[1] + 1}" r="1.5"/><circle class="eye" cx="${H[0] + 4}" cy="${H[1] + 1}" r="1.5"/>`;
    return s;
  }
  function shadow(J) {
    const xs = [J.ankle[0], J.ankle2[0], J.hip[0], (J.shoulder || J.hip)[0]];
    const lo = Math.min(...xs), hi = Math.max(...xs);
    return `<ellipse class="shadow" cx="${f1((lo + hi) / 2)}" cy="250" rx="${f1(Math.max(26, (hi - lo) / 2 + 16))}" ry="4.5"/>`;
  }
  function figure(J, front, ghost) {
    return front ? figureFront(J, ghost) : figureSide(J, ghost);
  }

  function guides(view, J, front, pathPts) {
    let s = '';
    (view.guides || []).forEach((g) => {
      if (g.t === 'spine' && !front) {
        const from = g.from === 'ankle' ? J.ankle : J.hip;
        const d = ang(from, J.head);
        const end = add(J.head, d, 16), start = g.from === 'ankle' ? from : add(J.hip, d, -6);
        s += `<line class="gspine" x1="${f1(start[0])}" y1="${f1(start[1])}" x2="${f1(end[0])}" y2="${f1(end[1])}"/>`;
      } else if (g.t === 'angle' || g.t === 'fangle') {
        let a, j, b;
        if (g.t === 'fangle') {
          if (g.j === 'shoulder') { j = J.shoulder; a = [j[0], j[1] + 40]; b = J.elbow; }
          else if (g.j === 'elbow') { j = J.elbow; a = J.shoulder; b = J.hand; }
          else { j = J.knee; a = J.hip; b = J.ankle; }
        } else { const tr = TRIPLE[g.j]; a = J[tr[0]]; j = J[tr[1]]; b = J[tr[2]]; }
        const v = angleAt(a, j, b);
        const ok = g.target === undefined || Math.abs(v - g.target) <= (g.tol || 15);
        const A2 = arc(a, j, b, 15);
        s += `<path class="garc ${ok ? 'ok' : ''}" d="${A2.d}"/>`;
        s += pill(A2.label[0], A2.label[1], Math.round(v) + '°', ok && g.target !== undefined ? 'ok' : 'warn');
      } else if (g.t === 'line') {
        s += `<line class="gline" x1="${g.a[0]}" y1="${g.a[1]}" x2="${g.b[0]}" y2="${g.b[1]}"/>`;
      } else if (g.t === 'path' && pathPts && pathPts[g.j]) {
        s += `<polyline class="gpath" points="${pathPts[g.j].map(P).join(' ')}"/>`;
      }
    });
    return s;
  }

  /** What the picture says in words ("back long and flat"), for the caption under the figure. */
  function captions(view) {
    return (view.guides || []).filter((g) => g.label && (g.t === 'spine' || g.t === 'line' || g.t === 'text')).map((g) => String(g.label).replace(/\s*\u2014\s*/g, ', '));
  }
  function guideLabels(view) {
    return (view.guides || []).filter((g) => g.label && (g.t === 'angle' || g.t === 'fangle' || g.t === 'path')).map((g) => g.label);
  }

  /** Room for those words under the drawing, as a share of its height: they wrap beside the play button (72 px). */
  function captionShare(words, w, h) {
    let rows = 1, x = 0;
    words.forEach((t) => { const need = Math.min(w - 86, t.length * 6.8 + 20); if (x && x + 6 + need > w - 86) { rows++; x = 0; } x += (x ? 6 : 0) + need; if (t.length * 6.8 + 20 > w - 86) rows++; });
    const px = Math.min(h * 0.4, rows * 27 + 8);
    return px / (h - px);
  }

  // ----- public: Animator -----
  const live = new Set();
  let rafOn = false;
  function loop(now) {
    live.forEach((a) => { if (!a.el.isConnected) live.delete(a); else if (!a.off) a.frame(now); else a.last = now; });
    if (live.size) requestAnimationFrame(loop); else rafOn = false;
  }

  // the small pictures of a long list (the library has 117) are only drawn while they are near the screen
  const near = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => es.forEach((e) => { const a = e.target.fpAnim; if (a) a.off = !e.isIntersecting; }), { rootMargin: '150px' }) : null;
  class Animator {
    constructor(el, view, opts) {
      this.el = el; this.view = view; this.opts = opts || {};
      this.front = !view.frames[0].hip;
      this.tl = buildTimeline(view, this.opts.tempo);
      this.speed = 1; this.playing = true; this.t0 = performance.now(); this.acc = 0; this.last = this.t0;
      this.lastStep = -1; this.onStep = null;
      this.mini = !!this.opts.mini;
      const J = (p) => (this.front ? frontJoints(p) : sideJoints(p));
      this.J = J;
      // ghost target pose & motion paths
      this.ghost = !view.cycle && view.frames.length > 1 ? J(view.frames[view.seq ? view.seq[0][0] : 1]) : null;
      this.paths = {};
      (view.guides || []).filter((g) => g.t === 'path').forEach((g) => {
        const pts = []; const n = 40;
        for (let i = 0; i <= n; i++) { const pose = mix(view.frames[0], view.frames[1], i / n); pts.push(J(pose)[g.j]); }
        this.paths[g.j] = pts;
      });
      // the words that belong to the picture stand under the feet (the screen draws them, see captions()): keep room there
      const words = this.mini || this.opts.quiet ? [] : captions(view);
      // auto-fit: frame the body across all poses
      const pts = [];
      const samples = view.cycle ? [0, 0.25, 0.5, 0.75].map((t) => poseAt(view, this.tl, t * this.tl.total).pose) : view.frames;
      samples.forEach((pz) => { const jj = J(pz); ['head', 'hand', 'hand2', 'toe', 'toe2', 'knee', 'knee2', 'hip', 'shoulder', 'elbow', 'elbow2', 'ankle', 'ankle2'].forEach((k) => jj[k] && pts.push(jj[k])); });
      let x0 = Math.min(...pts.map((q) => q[0])) - 22, x1 = Math.max(...pts.map((q) => q[0])) + 22;
      let y0 = Math.min(...pts.map((q) => q[1])) - (this.mini ? 20 : 62), y1 = Math.max(252, Math.max(...pts.map((q) => q[1])) + 8);
      let w = x1 - x0, h = y1 - y0;
      const AR = 300 / 260;
      if (w / h < AR) { const nw = h * AR; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / AR; y0 -= (nh - h) / 2 + 0; h = nh; if (y0 + h < 254) y0 = 254 - h; }
      if (w < 170) { const sc = 170 / w; const cx = x0 + w / 2, by = y0 + h; w = 170; h = h * sc; x0 = cx - w / 2; y0 = by - h; }
      // the widest frame: the whole drawing box, plus some air when the head or hands are near its top (pull-ups)
      if (w > 300) { const top = Math.min(0, Math.min(...pts.map((q) => q[1])) - 26); x0 = 0; y0 = top; w = 300; h = 260 - top; }
      this.capH = words.length ? h * captionShare(words, el.clientWidth || 350, el.clientHeight || 219) : 0;
      this.vb = this.mini ? { x: x0 + w * 0.04, y: y0, w: w * 0.92, h } : { x: x0, y: y0, w, h: h + this.capH };
      el.innerHTML = '';
      if (this.mini && near) { el.fpAnim = this; this.off = true; near.observe(el); }
      live.add(this);
      if (!rafOn) { rafOn = true; requestAnimationFrame(loop); }
    }
    setSpeed(s) { this.speed = s; }
    toggle() { this.playing = !this.playing; return this.playing; }
    destroy() { live.delete(this); if (this.mini && near) near.unobserve(this.el); }
    frame(now) {
      const dt = (now - this.last) / 1000; this.last = now;
      if (this.playing) this.acc += dt * this.speed;
      const st = poseAt(this.view, this.tl, this.acc);
      const J = this.J(st.pose);
      const pulse = 0.5 + 0.5 * Math.sin(this.acc * 4);
      let s = `<defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter><filter id="soft" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="2.5"/></filter></defs>`;
      s += props(this.view.scene || [], J, this.front, 'back');
      s += `<g filter="url(#soft)">${shadow(J)}</g>`;
      if (this.ghost && !this.mini) s += `<g class="ghostg">${figure(this.ghost, this.front, true)}</g>`;
      s += `<g class="fig">${figure(J, this.front, false)}</g>`;
      s += props(this.view.scene || [], J, this.front, 'front');
      s += `<g filter="url(#glow)">${hotZones(J, this.view.hot || [], this.front, pulse)}</g>`;
      VB = this.vb;
      if (!this.mini) s += guides(this.view, J, this.front, this.paths);
      const v = this.vb;
      this.el.innerHTML = `<svg viewBox="${f1(v.x)} ${f1(v.y)} ${f1(v.w)} ${f1(v.h)}" preserveAspectRatio="xMidYMid meet">${s}</svg>`;
      if (st.stepIdx !== this.lastStep) { this.lastStep = st.stepIdx; if (this.onStep) this.onStep(st.step, this.tl.steps, st.stepIdx); }
      if (this.onTick) this.onTick(st, this.tl);
    }
  }

  window.FPAnim = { Animator, guideLabels, captions, buildTimeline };
})();
