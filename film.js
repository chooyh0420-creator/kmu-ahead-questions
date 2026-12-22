/* 여정 영상 · 위성 지도 위를 차가 달리고, 도착한 곳마다 우리 사진이 펼쳐지는 영상을 이 기기에서 바로 만들어요 */
(() => {
  'use strict';
  const S = window.QSHARE, esc = S.esc, $ = (q, r = document) => r.querySelector(q);
  const FONT = '"Pretendard Variable",Pretendard,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const TILE = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  const PIC = (id, w) => `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w${w}`;
  const COL = ['#ff5a5f', '#4da3ff', '#2ed47a', '#ffb52e', '#b784ff', '#ff8a4d'];
  const ICN = [37.4602, 126.4407 - 360], SFO = [37.6156, -122.391];
  const PHONE = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), TRIP = new Date(2027, 0, 19);
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), io = (t) => { t = cl(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }, eo = (t) => 1 - Math.pow(1 - cl(t), 3);
  const back = (t) => { t = cl(t); const c = 1.25; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const mx = (lo) => (lo + 180) / 360, my = (la) => { const s = Math.sin(la * Math.PI / 180); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); }, M = (ll) => [mx(ll[1]), my(ll[0])];

  let W = 1920, H = 1080, U = 1, cv, g;       // U: 글자·여백 크기 단위 (짧은 변 1080 기준)
  let photos = [], off = new Set(S.store.get('qa_film_off') ? JSON.parse(S.store.get('qa_film_off')) : []);
  const opt = { day: 'all', per: 6, shape: innerWidth < innerHeight ? 'v' : 'h', music: 'calm' };
  let segs = [], total = 0, T = 0, playing = false, raf = 0, last = 0, rec = null, built = false, myMusic = null, waitFrom = 0;

  /* ── 지도 조각 · tiles ── */
  const tiles = new Map();
  function tile(z, x, y) {
    const n = 2 ** z; x = ((x % n) + n) % n; if (y < 0 || y >= n) return null; const k = z + '/' + x + '/' + y;
    let t = tiles.get(k); if (!t) { t = { im: new Image(), ok: 0 }; t.p = new Promise(r => { t.im.onload = () => { t.ok = 1; r(); }; t.im.onerror = () => { t.ok = -1; r(); }; }); t.im.crossOrigin = 'anonymous'; t.im.src = TILE(z, x, y); tiles.set(k, t); }
    return t;
  }
  const lv = (z) => Math.max(1, Math.min(17, Math.floor(z + .3)));
  function span(cam, z) { const s = 2 ** z, w = W / 256 / 2 ** (cam.z - z), h = H / 256 / 2 ** (cam.z - z); return [Math.floor(cam.x * s - w / 2), Math.floor(cam.y * s - h / 2), Math.floor(cam.x * s + w / 2), Math.floor(cam.y * s + h / 2)]; }
  function need(cam, z = lv(cam.z)) { const [a, b, c, d] = span(cam, z), o = []; for (let x = a; x <= c; x++) for (let y = b; y <= d; y++) { const t = tile(z, x, y); if (t) o.push(t.p); } return o; }
  // 낮은 단계를 깔고, 확대할수록 더 선명한 단계를 서서히 덧그려요. 화면을 다 덮을 때만 나타나서 네모난 조각이 보이지 않아요
  function drawMap(cam, levels, deeper) {
    g.fillStyle = '#0b1828'; g.fillRect(0, 0, W, H);
    const ls = [...new Set(levels)].sort((a, b) => a - b).map(z => [z, 1]).concat((deeper ? deeper.at : []).map(q => [q.l, cl((cam.z - q.z) / .35)]).filter(q => q[1] > 0));
    const top = ls.map(q => q[1]).lastIndexOf(1);
    for (const [z, al] of deeper && top >= new Set(levels).size ? ls.slice(top) : ls) {
      g.globalAlpha = al; const size = 256 * 2 ** (cam.z - z), s = 2 ** z, [a, b, c, d] = span(cam, z);
      for (let x = a; x <= c; x++) for (let y = b; y <= d; y++) { const n = 2 ** z, t = tiles.get(z + '/' + (((x % n) + n) % n) + '/' + y); if (t && t.ok > 0) { const X = Math.floor((x - cam.x * s) * size + W / 2), Y = Math.floor((y - cam.y * s) * size + H / 2); g.drawImage(t.im, X, Y, Math.ceil(size) + 1, Math.ceil(size) + 1); } }
    }
    g.globalAlpha = 1;
  }
  const at = (cam, m) => { const s = 256 * 2 ** cam.z; return [(m[0] - cam.x) * s + W / 2, (m[1] - cam.y) * s + H / 2]; };
  function fit(ms, pad = .2, maxZ = 15.5, dy = 0) {
    let a = 9, b = 9, c = -9, d = -9; ms.forEach(m => { a = Math.min(a, m[0]); b = Math.min(b, m[1]); c = Math.max(c, m[0]); d = Math.max(d, m[1]); });
    const z = Math.min(maxZ, Math.log2(Math.min(W * (1 - 2 * pad) / 256 / Math.max(c - a, 1e-9), H * (1 - 2 * pad) / 256 / Math.max(d - b, 1e-9)))); return { x: (a + c) / 2, y: (b + d) / 2 - dy * H / 256 / 2 ** z, z };
  }
  function mix(A, B, t) { const z = A.z + (B.z - A.z) * t, dz = B.z - A.z, k = Math.abs(dz) < .02 ? t : (1 - 2 ** -(z - A.z)) / (1 - 2 ** -dz); return { z, x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k }; }

  // A(넓게)에서 B(가까이)로 내려갈 때 쓸 단계들
  function deep(A, B) {
    const dz = B.z - A.z, o = []; if (dz < .3) return { at: o, load: () => [] };
    if (dz > 1.6) for (const t of dz > 3 ? [.3, .62] : [.45]) { const c = mix(A, B, t); o.push({ z: c.z, l: Math.max(1, Math.floor(c.z - .1)), c }); }
    const c = mix(A, B, 1 - Math.min(.45, dz / 2) / dz); o.push({ z: c.z, l: lv(B.z), c });
    return { at: o, load: () => [...o.flatMap(q => need(q.c, q.l)), ...need(B)] };
  }

  /* ── 글자 · 선 ── */
  function text(s, x, y, size, { c = '#fff', w = 700, a = 'left', o = 1, sh = 1, max = 0 } = {}) {
    if (o <= 0) return 0; g.save(); g.globalAlpha *= o; size *= U; g.font = `${w} ${size}px ${FONT}`; g.textAlign = a; g.textBaseline = 'alphabetic';
    if (max) { const m = g.measureText(s).width; if (m > max) { size *= Math.max(.6, max / m); g.font = `${w} ${size}px ${FONT}`; if (g.measureText(s).width > max) { while (s.length > 2 && g.measureText(s + '…').width > max) s = s.slice(0, -1); s += '…'; } } }
    if (sh) { g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = size * .35; g.shadowOffsetY = size * .04; } g.fillStyle = c; g.fillText(s, x, y); const r = g.measureText(s).width; g.restore(); return r;
  }
  function shade(top, bot) { let q; if (top) { q = g.createLinearGradient(0, 0, 0, H * .34); q.addColorStop(0, `rgba(3,8,18,${top})`); q.addColorStop(1, 'rgba(3,8,18,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H * .34); } if (bot) { q = g.createLinearGradient(0, H * .6, 0, H); q.addColorStop(0, 'rgba(3,8,18,0)'); q.addColorStop(1, `rgba(3,8,18,${bot})`); g.fillStyle = q; g.fillRect(0, H * .6, W, H * .4); } }
  const dim = (o) => { if (o > 0) { g.fillStyle = `rgba(4,9,20,${o})`; g.fillRect(0, 0, W, H); } };
  function path(cam, ms, f, color, wd, glow) {
    if (f <= 0) return null; const L = ms.cum || (ms.cum = ms.reduce((o, m, i) => { o.push(i ? o[i - 1] + Math.hypot(m[0] - ms[i - 1][0], m[1] - ms[i - 1][1]) : 0); return o; }, []));
    const D = L[L.length - 1] * Math.min(1, f); let i = 1; g.beginPath(); let p = at(cam, ms[0]), q = p; g.moveTo(p[0], p[1]);
    for (; i < ms.length && L[i] < D; i++) { q = p; p = at(cam, ms[i]); g.lineTo(p[0], p[1]); }
    if (i < ms.length) { const t = (D - L[i - 1]) / (L[i] - L[i - 1] || 1), n = at(cam, [ms[i - 1][0] + (ms[i][0] - ms[i - 1][0]) * t, ms[i - 1][1] + (ms[i][1] - ms[i - 1][1]) * t]); q = p; p = n; g.lineTo(p[0], p[1]); }
    g.save(); g.lineJoin = g.lineCap = 'round'; if (glow) { g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = (wd + 5) * U; g.stroke(); } g.strokeStyle = color; g.lineWidth = wd * U; g.stroke(); g.restore(); return { p, back: p[0] < q[0] };
  }
  function pin(p, n, color, s = 1) { const r = 17 * U * s; g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 12 * U; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.shadowBlur = 0; g.beginPath(); g.arc(p[0], p[1], r * .78, 0, 7); g.fillStyle = color; g.fill(); g.restore(); if (n) text(String(n), p[0], p[1] + 7 * U * s, 20 * s, { a: 'center', w: 800, sh: 0 }); }
  function badge(p, e, back, s = 1) { const r = 34 * U * s; g.save(); g.translate(p[0], p[1]); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 16 * U; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.shadowBlur = 0; if (!back) g.scale(-1, 1); g.font = `${r * 1.15}px ${FONT},"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 0, r * .08); g.restore(); }
  const credit = () => text('Imagery © Esri, Maxar, Earthstar Geographics', W - 18 * U, H - 14 * U, 14, { a: 'right', w: 500, o: .7 });
  const pill = (s, x, y, size, color) => { g.font = `800 ${size * U}px ${FONT}`; const w = g.measureText(s).width + size * 1.4 * U, h = size * 1.75 * U; g.save(); g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); g.restore(); text(s, x + w / 2, y + h * .69, size, { a: 'center', w: 800, sh: 0 }); return w; };

  /* ── 사진 펼치기 ── */
  const imgs = new Map();
  function pic(p) { let t = imgs.get(p.id); if (!t) { t = { im: new Image(), ok: 0 }; t.p = new Promise(r => { t.im.onload = () => { t.ok = 1; r(); }; t.im.onerror = () => { t.ok = -1; r(); }; }); t.im.crossOrigin = 'anonymous'; t.im.src = PIC(p.id, PHONE ? 1000 : 1400); imgs.set(p.id, t); } return t; }
  function groups(list) { const o = [], a = [...list]; while (a.length) o.push(a.splice(0, a.length === 4 ? 2 : Math.min(3, a.length))); return o; }
  function slots(ps) {          // 보이는 비율대로 줄 세우기: 가로 영상은 옆으로, 세로 영상은 아래로
    const R = { x: W * .06, y: H * (W > H ? .185 : .17), w: W * .88, h: H * (W > H ? .64 : .64) }, gap = 34 * U, ar = ps.map(p => { const t = pic(p); return t.ok > 0 ? t.im.naturalWidth / t.im.naturalHeight : (p.w / p.h || 1.33); });
    if (W > H) { const h = Math.min(R.h, (R.w - gap * (ps.length - 1)) / ar.reduce((a, b) => a + b, 0)), full = ar.reduce((a, b) => a + b * h, 0) + gap * (ps.length - 1); let x = R.x + (R.w - full) / 2; return ar.map(a => { const s = { x: x + a * h / 2, y: R.y + R.h / 2, w: a * h, h }; x += a * h + gap; return s; }); }
    const w = Math.min(R.w, (R.h - gap * (ps.length - 1)) / ar.reduce((a, b) => a + 1 / b, 0)), full = ar.reduce((a, b) => a + w / b, 0) + gap * (ps.length - 1); let y = R.y + (R.h - full) / 2; return ar.map(a => { const s = { x: W / 2, y: y + w / a / 2, w, h: w / a }; y += w / a + gap; return s; });
  }
  const gdur = (gp) => 1.9 + gp.length * .95;
  function drawPhotos(gp, sec, from, end) {
    const ps = gp.filter(p => pic(p).ok >= 0), d = gdur(gp), sl = slots(ps), out = io((sec - (d - .55)) / .55);
    ps.forEach((p, i) => {
      const t = pic(p), s = sl[i], k = back((sec - i * .2) / .85); if (t.ok <= 0 || sec < i * .2) return;
      const rot = ((i % 2 ? 1 : -1) * (1.1 + i * .5)) * (ps.length > 1 ? 1 : .5) * Math.PI / 180, x = from[0] + (s.x - from[0]) * k, y = from[1] + (s.y - from[1]) * k - out * H * .1, z = (.08 + .92 * k) * (1 + sec / d * .025), b = 13 * U;
      g.save(); g.globalAlpha = cl((sec - i * .2) / .25) * (1 - out); g.translate(x, y); g.rotate(rot * (3 - 2 * Math.min(1, k)) + (1 - Math.min(1, k)) * .5); g.scale(z, z); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 38 * U; g.shadowOffsetY = 14 * U; g.fillStyle = '#fff'; g.fillRect(-s.w / 2 - b, -s.h / 2 - b, s.w + 2 * b, s.h + 2 * b); g.shadowColor = 'transparent'; g.drawImage(t.im, -s.w / 2, -s.h / 2, s.w, s.h); g.restore();
    });
    const caps = [...new Set(ps.map(p => p.caption).filter(Boolean))].slice(0, 2).join('  ·  '); if (caps) text(caps, W / 2, H * (W > H ? .92 : .87), 32, { a: 'center', w: 600, o: cl((sec - .6) / .4) * (1 - out), max: W * .84 });
  }

  /* ── 장면 만들기 ── */
  const add = (dur, draw, load) => { segs.push({ at: total, dur, draw, load: load || [] }); total += dur; };
  async function compose() {
    const Q = window.QSCHED, { P, DAYS, geom, legsOf } = Q; segs = []; total = 0;
    [W, H] = opt.shape === 'v' ? (PHONE ? [720, 1280] : [1080, 1920]) : (PHONE ? [1280, 720] : [1920, 1080]); U = Math.min(W, H) / 1080; if (opt.shape === 'v') U *= 1.12; cv.width = W; cv.height = H; g = cv.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high';
    const use = photos.filter(p => !off.has(p.id)), of = (d) => use.filter(p => p.album === d).sort((a, b) => String(a.taken || a.time).localeCompare(String(b.taken || b.time)));
    const thin = (a) => { if (a.length <= opt.per) return a; const o = []; for (let i = 0; i < opt.per; i++) o.push(a[Math.round(i * (a.length - 1) / (opt.per - 1))]); return o; };
    const days = DAYS.map((d, i) => ({ ...d, n: i + 1 })).filter(d => opt.day === 'all' ? d.route.length || of(d.d).length : d.d === opt.day);
    const legs = new Map(); for (const d of days) legs.set(d.d, await Promise.all(legsOf(d).map(async l => ({ ...l, m: (await geom(l.a, l.b)).map(M) }))));
    const allPts = days.flatMap(d => d.route.map(k => M(P[k].ll))), pts0 = allPts.length ? allPts : [M(P.hotel.ll), M(P.ggb.ll)], bay = fit(pts0, .16, 11), wide = { ...bay, z: bay.z - .9 };
    const isAll = opt.day === 'all', soon = Date.now() < TRIP, used = [];
    const still = (cam) => ({ cam, l: [lv(cam.z)] }), V = (H > W);
    const cards = (list, cam, title, sub) => { const gs = groups(thin(list)); gs.forEach((gp, i) => { used.push(...gp); add(gdur(gp), (s) => { drawMap(cam, still(cam).l); dim(.62); shade(.5, .55); text(title, W / 2, H * (V ? .1 : .1), 46, { a: 'center', w: 800, o: i ? 1 : cl(s / .5) }); if (sub) text(sub, W / 2, H * .1 + 44 * U, 25, { a: 'center', w: 500, c: '#cfdcf0', o: i ? 1 : cl(s / .5) }); drawPhotos(gp, s, [W / 2, H * .6]); }, () => [...need(cam), ...gp.map(p => pic(p).p)]); }); };

    // 1. 첫 화면
    if (isAll) {
      const dp = deep(wide, bay); add(5, (s) => { const c = mix(wide, bay, eo(s / 6)); drawMap(c, [lv(wide.z)], dp); dim(.48 - .1 * io(s / 5)); const o = eo((s - .4) / .9), y = H * .47; text('KMU AHEAD 2027', W / 2, y + (1 - o) * 40 * U, V ? 96 : 128, { a: 'center', w: 900, o }); g.fillStyle = `rgba(255,201,77,${o})`; g.fillRect(W / 2 - 60 * U * o, y + 34 * U, 120 * U * o, 6 * U); text('12일의 여정 · San Francisco & Silicon Valley', W / 2, y + 98 * U, V ? 32 : 38, { a: 'center', w: 600, o: eo((s - 1) / .9), max: W * .9 }); text('2027. 1. 19. ~ 1. 30.' + (soon ? '  ·  예고편' : ''), W / 2, y + 152 * U, 28, { a: 'center', w: 500, c: '#ffd978', o: eo((s - 1.4) / .9) }); dim(cl(1 - s / .7)); dim(io((s - 4.4) / .6)); }, () => [...need(wide), ...dp.load()]);
      const pre = of('pre'); if (pre.length) cards(pre, wide, '출국 전, 함께 준비한 시간', 'Before departure');
      flight(ICN, SFO, 'KE027', '인천 → 샌프란시스코', '1/19 (화)', 21);
    }
    // 2. 날짜별
    let prev = null;
    for (const d of days) {
      const L = legs.get(d.d), mine = of(d.d), col = COL[(d.n - 1) % COL.length];
      if (!L.length) { cards(mine.length ? mine : [], wide, `${d.d} (${d.w}) · ${d.title}`, d.en); continue; }
      const view = fit(L.flatMap(l => l.m), V ? .13 : .17, 12.5, V ? 0 : .03), start = prev || wide, order = [...new Set(d.route.filter(k => k !== 'hotel'))];
      const chip = (o = 1, place) => { g.save(); g.globalAlpha = o; const w = pill(`DAY ${d.n}`, 48 * U, 44 * U, 26, col); text(`${d.d} (${d.w})`, 48 * U + w + 18 * U, 77 * U, 32, { w: 800 }); if (place) text(place, 48 * U, 136 * U, 40, { w: 800, max: W * .85 }); g.restore(); };
      const done = (cam, upto, f) => { L.forEach((l, i) => { if (i < upto) path(cam, l.m, 1, COL[i % COL.length], 7, true); }); order.forEach((k, n) => pin(at(cam, M(P[k].ll)), n + 1, col)); const h = at(cam, M(P.hotel.ll)); if (d.route.includes('hotel')) badge(h, '🏨', true, .62); };
      add(2.9, (s) => { const t = io(s / 1.7), c = mix(start, view, t); drawMap(c, [lv(wide.z), lv(start.z), lv(view.z)]); g.save(); g.globalAlpha = cl((s - 1) / .7); done(c, 0); g.restore(); const o = eo((s - .15) / .6) * (1 - io((s - 2.35) / .5)); dim(.5 * o); const y = H * .48; g.save(); g.globalAlpha = o; pillC(`DAY ${d.n}`, W / 2, y - 158 * U, 32, col); g.restore(); text(`${d.d} (${d.w})`, W / 2, y, V ? 104 : 120, { a: 'center', w: 900, o }); text(d.title, W / 2, y + 74 * U, 46, { a: 'center', w: 700, o, max: W * .9 }); text(d.en, W / 2, y + 122 * U, 26, { a: 'center', w: 500, c: '#cfdcf0', o, max: W * .9 }); credit(); }, () => [...need(wide), ...need(start), ...need(view)]);
      let from = view; const shown = new Set(), rest = mine.filter(p => !p.place || !d.route.includes(p.place));
      const stop = (k, i) => {       // 도착: 위성 사진으로 내려가서 우리 사진을 펼쳐요
        const mc = M(P[k].ll), zoomed = { x: mc[0], y: mc[1], z: V ? 15.3 : 15.7 }, ps = shown.has(k) ? [] : thin(mine.filter(p => p.place === k)); shown.add(k); if (k === 'hotel' && !ps.length) return;
        const base = from, dp = deep(base, zoomed), name = P[k].ko.replace(/^숙소 · /, '');
        add(ps.length ? 2.1 : 2.9, (s) => { const c = mix(base, zoomed, io(s / 1.35)); c.z += cl((s - 1.3) / 3) * .12; drawMap(c, [lv(base.z)], dp); dim(.3 * eo((s - .95) / .45)); shade(.6, .3); const fade = 1 - cl(s / .6); if (fade > 0) { g.save(); g.globalAlpha = fade; done(c, i + 1); g.restore(); } const p = at(c, mc), pu = (s * 1.1) % 1; g.strokeStyle = `rgba(255,255,255,${.8 * (1 - pu)})`; g.lineWidth = 5 * U; g.beginPath(); g.arc(p[0], p[1], (20 + 90 * pu) * U, 0, 7); g.stroke(); pin(p, order.indexOf(k) + 1 || '', col, 1.35); const o = eo((s - .95) / .45); text(name, W / 2, H * .5 - 96 * U + (1 - o) * 20 * U, V ? 58 : 68, { a: 'center', w: 900, o, max: W * .9 }); text(P[k].en, W / 2, H * .5 + 100 * U, 28, { a: 'center', w: 600, o, c: '#e3ecfa', max: W * .9 }); chip(); credit(); }, () => [...need(base), ...dp.load()]);
        from = zoomed; groups(ps).forEach((gp, n) => { used.push(...gp); add(gdur(gp), (s) => { drawMap(zoomed, [lv(zoomed.z)]); dim(n ? .5 : .5 * cl(s / .4)); shade(.6, .6); drawPhotos(gp, s, [W / 2, H / 2]); chip(1, name); credit(); }, () => [...need(zoomed), ...gp.map(p => pic(p).p)]); });
      };
      if (d.route[0] !== 'hotel' && mine.some(p => p.place === d.route[0])) stop(d.route[0], -1);
      L.forEach((l, i) => {
        const base = from, dp = base === view ? null : deep(view, base), dur = cl(l.min * .045, 1.9, 3.2) + (base === view ? 0 : .5), c0 = base === view ? 0 : .5;
        add(dur, (s) => { const c = mix(base, view, io(s / 1.1)); drawMap(c, [lv(view.z)], dp); shade(.6, .5); g.save(); g.globalAlpha = base === view ? 1 : cl((s - .35) / .4); done(c, i); const f = io((s - c0) / (dur - c0 - .1)), r = path(c, l.m, f, COL[i % COL.length], 7, true); if (r) badge(r.p, '🚗', r.back); g.restore(); chip(); text(`${P[l.a].ko.replace(/^숙소 · .*/, '숙소')} → ${P[l.b].ko.replace(/^숙소 · .*/, '숙소')}`, 48 * U, H - 92 * U, 38, { w: 800, max: W * .85 }); text(`약 ${l.min}분 · ${Math.round(l.km)}km`, 48 * U, H - 48 * U, 28, { w: 600, c: '#d9e4f5' }); credit(); }, () => [...need(view), ...(dp ? dp.load() : [])]);
        from = view; stop(l.b, i);
      });
      if (rest.length) { cards(rest, view, `${d.d} (${d.w}), 그날의 순간들`, d.title); from = view; }
      prev = from;
    }
    // 3. 돌아오는 길과 마지막 화면
    if (isAll) flight(SFO, ICN, 'KE028', '샌프란시스코 → 인천', '1/28 (목) ~ 1/30 (토)', 23);
    const visits = new Set(days.flatMap(d => d.route).filter(k => k !== 'hotel' && k !== 'sfo')).size, km = [...legs.values()].flat().reduce((a, l) => a + l.km, 0), nP = used.length;
    if (used.length) used.slice(0, 40).forEach(p => pic(p));
    const dpe = deep(wide, bay);
    add(isAll ? 8 : 6, (s) => {
      const c = mix(bay, wide, io(s / 9)); drawMap(c, [lv(wide.z)], dpe); let n = 0; const all = [...legs.entries()], t = s / 2.6 * all.length; all.forEach(([k, L], di) => L.forEach(l => path(c, l.m, cl(t - di), COL[di % COL.length], 5))); dim(.32 + .22 * io((s - 1.6) / 1.2)); shade(.3, .5);
      const y = H * (V ? .36 : .4), st = [[visits, '곳', soon ? '방문할 곳' : '방문한 곳'], [Math.round(km), 'km', soon ? '차로 달릴 거리' : '차로 달린 거리'], ...(nP ? [[nP, '장', '영상 속 사진']] : []), ...(isAll ? [[12, '일', '함께하는 시간']] : [])];
      const o1 = eo((s - 1.6) / .7); text(isAll ? (soon ? '곧, 시작합니다' : '함께한 12일, 고맙습니다') : `${days[0]?.d || ''} ${days[0]?.title || ''}`, W / 2, y, V ? 62 : 76, { a: 'center', w: 900, o: o1, max: W * .9 });
      st.forEach((q, i) => { const cols = V ? 2 : st.length, cx = W * (V ? .27 + .46 * (i % 2) : .5 + (i - (st.length - 1) / 2) * .2), cy = y + (V ? 200 + Math.floor(i / 2) * 210 : 190) * U, o = eo((s - 2.1 - i * .18) / .6); text(Math.round(q[0] * eo((s - 2.1 - i * .18) / 1.3)).toLocaleString() + q[1], cx, cy, 74, { a: 'center', w: 900, o, c: '#ffd978' }); text(q[2], cx, cy + 46 * U, 27, { a: 'center', w: 600, o }); });
      text('KMU AHEAD 2027', W / 2, H - 70 * U, 30, { a: 'center', w: 800, o: eo((s - 3) / .6) }); credit(); dim(io((s - (isAll ? 7.1 : 5.2)) / .8));
    }, () => [...need(wide), ...dpe.load()]);

    function flight(a, b, no, ttl, when, hr) {
      const A = a, R = Math.PI / 180, v = (ll) => [Math.cos(ll[0] * R) * Math.cos(ll[1] * R), Math.cos(ll[0] * R) * Math.sin(ll[1] * R), Math.sin(ll[0] * R)], p = v(a), q = v(b), w = Math.acos(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]), arc = [];
      for (let i = 0; i <= 80; i++) { const t = i / 80, s1 = Math.sin((1 - t) * w) / Math.sin(w), s2 = Math.sin(t * w) / Math.sin(w), x = p.map((e, j) => e * s1 + q[j] * s2); let lo = Math.atan2(x[1], x[0]) / R; if (lo > 0) lo -= 360; arc.push(M([Math.asin(x[2]) / R, lo])); }
      const km = Math.round(w * 6371 / 10) * 10, cam = fit(arc, V ? .1 : .13, 6, V ? 0 : -.04), cam2 = { ...cam, z: cam.z + 5.3 * .012 }, near = { x: M(b)[0], y: M(b)[1], z: cam.z + 3 }, dp = deep(cam2, near);
      add(6.4, (s) => { const c = s < 5.3 ? { ...cam, z: cam.z + s * .012 } : mix(cam2, near, io((s - 5.3) / 1.4) * .8); drawMap(c, [lv(cam.z)], dp); dim(.18); shade(.6, .6); const f = io((s - .7) / 4.4); path(c, arc, 1, 'rgba(255,255,255,.35)', 3); const r = path(c, arc, f, '#ffc94d', 7); pin(at(c, M(a)), '', '#c8102e'); pin(at(c, M(b)), '', '#c8102e'); if (r) badge(r.p, '✈️', true, 1.05);
        const o = eo((s - .2) / .6) * (1 - io((s - 5.6) / .6)); pillC(no, W / 2, H * .08, 28, `rgba(200,16,46,${o})`, o); text(ttl, W / 2, H * .08 + 118 * U, V ? 56 : 66, { a: 'center', w: 900, o }); text(`${when}  ·  약 ${Math.round(km * f).toLocaleString()} km`, W / 2, H * .08 + 172 * U, 32, { a: 'center', w: 600, c: '#ffd978', o }); credit(); dim(cl(1 - s / .5)); dim(io((s - 5.9) / .5)); }, () => [...need(cam), ...dp.load()]);
    }
    return { days: days.length, photos: used.length };
  }
  const pillC = (s, x, y, size, color, o = 1) => { g.save(); g.globalAlpha *= o; g.font = `800 ${size * U}px ${FONT}`; const w = g.measureText(s).width + size * 1.4 * U; pill(s, x - w / 2, y, size, color); g.restore(); };

  /* ── 음악: 이 기기에서 만들어 내는 잔잔한 반주 (저작권 걱정 없음) ── */
  let ac = null, src = null, gain = null, dest = null;
  async function calm(rate = 32000) {
    const bpm = 76, beat = 60 / bpm, bars = 16, len = bars * 4 * beat, o = new OfflineAudioContext(2, Math.ceil(len * rate), rate), out = o.createGain(); out.gain.value = 1.9; const lp = o.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.connect(out); out.connect(o.destination);
    const dl = o.createDelay(1), fb = o.createGain(), wet = o.createGain(); dl.delayTime.value = beat * .75; fb.gain.value = .32; wet.gain.value = .3; dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(lp);
    const f = (n) => 440 * 2 ** ((n - 69) / 12), chords = [[48, 60, 64, 67, 71], [43, 59, 62, 67, 74], [45, 60, 64, 69, 72], [41, 57, 60, 65, 72], [48, 60, 64, 67, 76], [40, 59, 64, 67, 71], [41, 57, 60, 65, 69], [43, 59, 62, 65, 74]];
    const note = (n, t, d, v, type, pan = 0) => { const s = o.createOscillator(), e = o.createGain(), p = o.createStereoPanner(); s.type = type; s.frequency.value = f(n); p.pan.value = pan; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v, t + (type === 'sine' && d > 2 ? .5 : .008)); e.gain.exponentialRampToValueAtTime(.0008, Math.min(len, t + d)); s.connect(e); e.connect(p); p.connect(lp); if (d < 2) p.connect(dl); s.start(t); s.stop(Math.min(len, t + d)); };
    for (let b = 0; b < bars; b++) { const c = chords[b % 8], t = b * 4 * beat; note(c[0], t, 4 * beat, .26, 'sine'); c.slice(1, 4).forEach((n, i) => note(n, t, 4.2 * beat, .07, 'sine', (i - 1) * .5)); const pat = b % 2 ? [1, 3, 2, 4, 3, 2, 3, 2] : [1, 2, 3, 4, 3, 2, 4, 3]; pat.forEach((k, i) => { if (b === 0 && i % 2) return; note(c[k] + 12, t + i * beat / 2, 1.5, i % 4 ? .1 : .14, 'triangle', i % 2 ? .3 : -.3); }); }
    return o.startRendering();
  }
  let calmBuf = null;
  async function sound(on, offset) {
    try { src && src.stop(); } catch (e) {} src = null; if (!on || opt.music === 'none') return;
    const buf = opt.music === 'mine' ? myMusic : (calmBuf || (calmBuf = await calm())); if (!buf || !playing) return;
    src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(gain); const t = ac.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(.85, t + 1.2); const left = total - offset; if (left > 4) { gain.gain.setValueAtTime(.85, t + left - 3); gain.gain.linearRampToValueAtTime(0, t + left - .1); } src.start(0, offset % buf.duration);
  }
  function audio() { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); gain = ac.createGain(); gain.connect(ac.destination); } ac.resume?.(); }

  /* ── 재생 ── */
  const segAt = (t) => { let i = segs.findIndex(s => t < s.at + s.dur); return i < 0 ? segs.length - 1 : i; };
  function load(i) { const s = segs[i]; if (!s) return Promise.resolve(); if (!s.ready) { s.ok = 0; s.ready = Promise.all(typeof s.load === 'function' ? s.load() : s.load).then(() => { s.ok = 1; }); } return s.ready; }
  function frame(t) { const i = segAt(t), s = segs[i]; g.globalAlpha = 1; s.draw(cl(t - s.at, 0, s.dur)); return i; }
  function tick(ts) {
    if (!playing) return; raf = requestAnimationFrame(tick); const dt = Math.min(.1, (ts - last) / 1000 || 0); last = ts; const i = segAt(T); for (let k = 0; k < 4; k++) load(i + k);
    const near = segs[segAt(T + .1)]; if (!near.ok) { if (!waitFrom) waitFrom = ts; if (ts - waitFrom < 9000) { $('#fmWait').hidden = false; return; } near.ok = 1; } waitFrom = 0; $('#fmWait').hidden = true;
    T += dt; if (T >= total) { T = total - .02; frame(T); return finish(); } frame(T); bar();
  }
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function bar() { $('#fmSeek').value = T / total * 1000; $('#fmTime').textContent = `${mmss(T)} / ${mmss(total)}`; $('#fmPlay').textContent = playing ? '❚❚' : '▶'; }
  function play() { if (T >= total - .1) T = 0; audio(); playing = true; last = performance.now(); sound(true, T); raf = requestAnimationFrame(tick); navigator.wakeLock?.request('screen').then(w => { lock = w; }).catch(() => {}); bar(); }
  let lock = null;
  function pause() { playing = false; cancelAnimationFrame(raf); sound(false); try { lock && lock.release(); } catch (e) {} lock = null; bar(); }
  function finish() { pause(); if (rec) { const r = rec; setTimeout(() => { try { r.stop(); } catch (e) {} }, 250); } }
  const view = (v) => { $('#film').dataset.v = v; };

  async function begin(save) {
    const btns = $('#film').querySelectorAll('.fm-go button'); btns.forEach(b => { b.disabled = true; }); audio();
    try {
      const info = await compose(); T = 0; if (opt.music === 'mine' && !myMusic) opt.music = 'none'; if (opt.music === 'calm' && !calmBuf) { try { calmBuf = await calm(); } catch (e) { opt.music = 'none'; } }
      view('play'); $('#film').classList.toggle('rec', !!save); $('#fmWait').hidden = false; frame(0);
      if (save) { let n = 0; for (let i = 0; i < segs.length; i++) { await Promise.race([load(i), new Promise(r => setTimeout(r, 20000))]); segs[i].ok = 1; $('#fmWait b').textContent = `지도와 사진 준비 ${Math.round(++n / segs.length * 100)}%`; if ($('#film').dataset.v !== 'play') return; } $('#fmWait b').textContent = '불러오는 중…'; record(); }
      else await Promise.race([Promise.all([load(0), load(1)]), new Promise(r => setTimeout(r, 9000))]);
      if ($('#film').dataset.v !== 'play') return; $('#fmWait').hidden = true; play(); return info;
    } catch (e) { console.error(e); S.toast('영상을 만들지 못했어요. 인터넷을 확인하고 다시 눌러 주세요'); view('set'); } finally { btns.forEach(b => { b.disabled = false; }); }
  }
  function record() {
    const types = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4d0028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'], type = types.find(t => MediaRecorder.isTypeSupported(t)), st = cv.captureStream(30);
    dest = ac.createMediaStreamDestination(); gain.connect(dest); if (opt.music !== 'none') dest.stream.getAudioTracks().forEach(t => st.addTrack(t));
    const parts = [], r = rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: W * H > 1e6 ? 8e6 : 5e6 }); r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => { if (rec === r) rec = null; try { gain.disconnect(dest); } catch (e) {} st.getTracks().forEach(t => t.stop()); $('#film').classList.remove('rec'); if (r.cancel) return; const ext = /mp4/.test(r.mimeType || type) ? 'mp4' : 'webm', b = new Blob(parts, { type: 'video/' + ext }), name = `KMU_AHEAD_2027_여정영상${opt.day === 'all' ? '' : '_' + opt.day.replace('/', '-')}${opt.shape === 'v' ? '_세로' : ''}.${ext}`; result(b, name); };
    r.start(1000);
  }
  let out = null;
  function result(b, name) {
    if (out) URL.revokeObjectURL(out.url); out = { b, name, url: URL.createObjectURL(b) }; const v = $('#fmOut'); v.src = out.url; $('#fmInfo').textContent = `${name} · ${(b.size / 1048576).toFixed(0)}MB`; $('#fmDown').href = out.url; $('#fmDown').download = name;
    const f = new File([b], name, { type: b.type }); $('#fmShare').hidden = !(PHONE && navigator.canShare && navigator.canShare({ files: [f] })); $('#fmShare').onclick = () => navigator.share({ files: [f] }).catch(() => {}); view('done');
  }

  /* ── 화면 ── */
  function paintSet() {
    const Q = window.QSCHED, cnt = (d) => photos.filter(p => p.album === d && !off.has(p.id)).length, days = Q.DAYS.filter(d => d.route.length || cnt(d.d)), pool = photos.filter(p => opt.day === 'all' ? p.album !== 'etc' : p.album === opt.day);
    const chips = (name, arr) => `<div class="fm-ch">${arr.map(([v, l]) => `<button type="button" data-set="${name}" data-v="${v}" class="${String(opt[name]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    $('#fmSet').innerHTML = `<h2>🎬 여정 영상</h2><p class="fm-sub">위성 지도 위를 차가 달리고, 도착한 곳마다 사진첩의 우리 사진이 펼쳐져요. ${Date.now() < TRIP ? '지금은 방문할 곳을 미리 둘러보는 예고편이고, 사진이 쌓이면 그대로 여행 영상이 돼요.' : ''}</p>
      <h4>어디를 볼까요</h4>${chips('day', [['all', '전체 여정'], ...days.map(d => [d.d, `${d.d}(${d.w})${cnt(d.d) ? ` 📷${cnt(d.d)}` : ''}`])])}
      <div class="fm-3"><div><h4>한 장소에 사진</h4>${chips('per', [[3, '3장'], [6, '6장'], [12, '12장']])}</div><div><h4>화면 모양</h4>${chips('shape', [['h', '가로 (발표용)'], ['v', '세로 (휴대폰용)']])}</div><div><h4>음악</h4>${chips('music', [['calm', '잔잔한 반주'], ['mine', myMusic ? '내 음악 ✓' : '내 음악 넣기'], ['none', '없음']])}</div></div>
      ${pool.length ? `<h4>들어갈 사진 <small>누르면 빼거나 다시 넣어요 · ${pool.filter(p => !off.has(p.id)).length}/${pool.length}장</small></h4><div class="fm-pics">${pool.map(p => `<button type="button" data-off="${esc(p.id)}" class="${off.has(p.id) ? 'x' : ''}" title="${esc(p.caption || p.name)}"><img src="https://drive.google.com/thumbnail?id=${encodeURIComponent(p.id)}&sz=w200" alt="${esc(p.caption || '')}" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div>` : '<p class="fm-none">아직 이 날짜의 사진이 없어서 지도와 장소만 나와요</p>'}
      <div class="fm-go"><button type="button" class="main" data-play>▶ 바로 보기</button><button type="button" data-save>⬇ 영상 파일로 저장</button></div>
      <p class="fm-note">저장은 영상 길이만큼 걸려요. 저장하는 동안 이 화면을 켜 둔 채로 기다려 주세요. 위성 사진을 많이 받으니 와이파이에서 하시는 게 좋아요.</p><input type="file" id="fmMusic" accept="audio/*" hidden>`;
  }
  function build() {
    document.body.insertAdjacentHTML('beforeend', `<div class="fm" id="film" role="dialog" aria-modal="true" aria-label="여정 영상" data-v="set"><button type="button" class="fm-x" data-x aria-label="닫기">✕</button>
      <div class="fm-set" id="fmSet"></div>
      <div class="fm-play"><canvas id="fmCv" width="1280" height="720"></canvas><div class="fm-wait" id="fmWait" hidden><i></i><b>불러오는 중…</b></div><div class="fm-rec"><i></i>저장하는 중 · 끝날 때까지 이 화면을 켜 두세요</div>
        <div class="fm-bar"><button type="button" id="fmPlay" aria-label="재생 멈춤">▶</button><input type="range" id="fmSeek" min="0" max="1000" value="0" aria-label="재생 위치"><span id="fmTime"></span><button type="button" data-full aria-label="전체 화면">⛶</button><button type="button" data-back>설정</button></div></div>
      <div class="fm-done"><h2>영상이 만들어졌어요 🎉</h2><video id="fmOut" controls playsinline></video><p id="fmInfo"></p><div class="fm-go"><a class="main" id="fmDown">⬇ 내려받기</a><button type="button" id="fmShare" hidden>공유 · 사진첩에 저장</button><button type="button" data-back>다시 만들기</button></div><p class="fm-note">발표에 쓰실 때는 발표할 컴퓨터에서 미리 한 번 재생해 보세요.</p></div></div>`);
    cv = $('#fmCv'); const root = $('#film');
    const leave = () => { if (rec) { rec.cancel = true; const r = rec; rec = null; try { r.stop(); } catch (e) {} } pause(); root.classList.remove('rec'); };
    root.addEventListener('click', (e) => {
      const h = (s) => e.target.closest(s); let b;
      if (h('[data-x]')) { leave(); if (document.fullscreenElement) document.exitFullscreen(); root.classList.remove('show'); document.body.classList.remove('fm-open'); return; }
      if ((b = h('[data-set]'))) { const k = b.dataset.set, v = b.dataset.v; if (k === 'music' && v === 'mine') return $('#fmMusic').click(); opt[k] = k === 'per' ? +v : v; const y = $('#fmSet').scrollTop; paintSet(); $('#fmSet').scrollTop = y; return; }
      if ((b = h('[data-off]'))) { const id = b.dataset.off; off.has(id) ? off.delete(id) : off.add(id); S.store.set('qa_film_off', JSON.stringify([...off])); b.classList.toggle('x'); const pool = root.querySelectorAll('[data-off]'); $('#fmSet h4 small').textContent = `누르면 빼거나 다시 넣어요 · ${[...pool].filter(x => !x.classList.contains('x')).length}/${pool.length}장`; return; }
      if (h('[data-play]')) return begin(false); if (h('[data-save]')) { if (!window.MediaRecorder || !cv.captureStream) return S.toast('이 브라우저는 영상 저장을 지원하지 않아요. 크롬에서 열어 주세요'); return begin(true); }
      if (h('[data-back]')) { leave(); view('set'); return paintSet(); }
      if (h('[data-full]')) { document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.(); return; }
      if (h('#fmPlay') || (h('#fmCv') && !rec)) return playing ? pause() : play();
    });
    root.addEventListener('change', async (e) => { if (e.target.id !== 'fmMusic') return; const f = e.target.files[0]; if (!f) return; audio(); try { myMusic = await ac.decodeAudioData(await f.arrayBuffer()); opt.music = 'mine'; S.toast('음악을 넣었어요 🎵'); } catch (x) { S.toast('이 음악 파일은 열 수 없어요. MP3로 넣어 주세요'); } paintSet(); });
    $('#fmSeek').addEventListener('input', async (e) => { if (rec) return; const was = playing, to = e.target.value / 1000 * (total - .05); pause(); T = to; const i = segAt(T); await Promise.race([load(i), new Promise(r => setTimeout(r, 5000))]); segs[i].ok = 1; frame(T); bar(); if (was) play(); });
    // 다른 탭으로 가면 화면이 멈추므로, 저장도 같이 멈췄다가 돌아오면 이어서 해요
    document.addEventListener('visibilitychange', () => { if (!playing && !root._held) return; if (document.hidden) { root._held = true; rec?.pause?.(); pause(); } else if (root._held) { root._held = false; if (rec?.state === 'paused') rec.resume(); play(); } });
    addEventListener('keydown', (e) => { if (!root.classList.contains('show')) return; if (e.key === 'Escape' && !document.fullscreenElement) $('[data-x]', root).click(); if (e.key === ' ' && root.dataset.v === 'play' && !rec) { e.preventDefault(); playing ? pause() : play(); } });
  }
  async function open() {
    if (!built) { built = true; build(); } view('set'); $('#film').classList.add('show'); document.body.classList.add('fm-open'); paintSet();
    const r = await S.read(S.TAB.photo, null, '파일ID'); if (r) { photos = r.filter(x => x[0]).map(x => ({ id: x[0], album: x[1], name: x[2], caption: x[3], time: x[4], w: +x[5] || 4, h: +x[6] || 3, place: x[8] || '', taken: x[9] || '' })); if ($('#film').dataset.v === 'set') paintSet(); }
  }
  window.QFILM = { open, _t: { set: (o) => Object.assign(opt, o), compose, frame: async (t) => { await load(segAt(t)); frame(t); }, segs: () => segs, total: () => total, calm } };
})();
