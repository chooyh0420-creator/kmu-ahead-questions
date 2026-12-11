(() => {
  'use strict';
  const Q = window.QMAP;
  if (!Q) return;
  const { map } = Q;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  /* ── 장소 · Places ───────────────────────────── */
  const P = {
    hotel:    { ll: [37.52198, -121.99002], ko: '숙소 · DoubleTree by Hilton', en: 'Hotel · Newark–Fremont' },
    sfo:      { ll: [37.61560, -122.39100], ko: '샌프란시스코 국제공항', en: 'SFO Airport' },
    stanford: { ll: [37.43007, -122.17330], ko: '스탠퍼드 (HAI·캠퍼스)', en: 'Stanford HAI · Campus' },
    minerva:  { ll: [37.78272, -122.40769], ko: '미네르바대학교', en: 'Minerva University' },
    apple:    { ll: [37.33284, -122.00537], ko: '애플 파크 방문자센터', en: 'Apple Park Visitor Center' },
    scet:     { ll: [37.87487, -122.25834], ko: 'UC 버클리 SCET', en: 'UC Berkeley SCET' },
    intel:    { ll: [37.38783, -121.96337], ko: '인텔 박물관', en: 'Intel Museum' },
    ggb:      { ll: [37.80746, -122.47503], ko: '금문교', en: 'Golden Gate Bridge' },
    sausalito:{ ll: [37.85903, -122.48547], ko: '소살리토', en: 'Sausalito' },
    pier39:   { ll: [37.80985, -122.41035], ko: '피어 39', en: 'Pier 39' },
    lombard:  { ll: [37.80211, -122.41880], ko: '롬바드 스트리트', en: 'Lombard Street' },
    openai:   { ll: [37.77005, -122.38879], ko: '오픈AI', en: 'OpenAI' },
    sfsu:     { ll: [37.72452, -122.48000], ko: '샌프란시스코 주립대', en: 'SF State University' },
    google:   { ll: [37.42192, -122.08033], ko: '구글', en: 'Google' },
    sjsu:     { ll: [37.33519, -121.88123], ko: '산호세 주립대', en: 'San José State University' },
    pnp:      { ll: [37.38354, -122.01319], ko: '플러그앤플레이', en: 'Plug and Play' },
  };

  // 차량 이동 시간(분)·거리(km) — 경로 계산 서비스(OSRM) 기준, 교통 체증 미반영
  // driving minutes / km from OSRM, free-flow (no traffic)
  const LEG = {
    'sfo-hotel': [39, 50.6], 'hotel-stanford': [34, 28.7], 'stanford-hotel': [32, 28.3],
    'hotel-minerva': [49, 59.3], 'minerva-apple': [58, 73.1], 'apple-hotel': [29, 31.2],
    'hotel-scet': [45, 50.1], 'scet-intel': [61, 69.8], 'intel-hotel': [21, 22.1],
    'hotel-ggb': [61, 66.8], 'ggb-sausalito': [9, 7.5], 'sausalito-pier39': [22, 15.0],
    'pier39-lombard': [5, 1.9], 'lombard-hotel': [53, 60.0],
    'hotel-openai': [51, 60.2], 'openai-sfsu': [16, 15.1], 'sfsu-hotel': [56, 68.7],
    'hotel-google': [25, 29.7], 'google-sjsu': [22, 22.9], 'sjsu-hotel': [25, 25.7],
    'hotel-pnp': [24, 26.4], 'pnp-hotel': [24, 26.2], 'hotel-sfo': [41, 52.2],
  };

  /* ── 일정 · Days (사진 속 일정표 그대로) ─────────── */
  const DAYS = [
    { d: '1/19', w: '화', we: 'Tue', stay: '1박', title: '출국 · 샌프란시스코 도착', en: 'Departure & arrival', route: ['sfo', 'hotel'], items: [
      { t: '출국', te: 'Flight', tag: '출국', name: '아시아나 OZ212 (대한항공 변경 예정)', en: 'Asiana OZ212 · ICN 21:00 → SFO 14:30', desc: '인천 21:00 출발 → 샌프란시스코 14:30 도착', at: 'sfo' },
      { t: '오후', te: 'PM', tag: '참가자 교류회', name: '연수 목표 공유 및 네트워킹', en: 'Sharing goals & networking', at: 'hotel' }] },
    { d: '1/20', w: '수', we: 'Wed', stay: '2박', title: '스탠퍼드', en: 'Stanford', route: ['hotel', 'stanford', 'hotel'], items: [
      { t: '오전', te: 'AM', tag: 'AI 교육혁신', name: 'Stanford HAI', en: 'Human-centered AI for education innovation', desc: '스탠퍼드 인간중심 인공지능연구소 · 인간중심 AI 기반 교육혁신', at: 'stanford' },
      { t: '오후', te: 'PM', tag: '인프라 체험', name: 'Stanford University', en: 'Stanford campus tour', desc: '스탠퍼드대학 캠퍼스 탐방', at: 'stanford' }] },
    { d: '1/21', w: '목', we: 'Thu', stay: '3박', title: '미네르바 · 애플 파크', en: 'Minerva · Apple Park', route: ['hotel', 'minerva', 'apple', 'hotel'], items: [
      { t: '오전', te: 'AM', tag: 'Digital-first', name: 'Minerva University', en: 'Digital-based future university innovation', desc: '디지털 기반 미래대학 혁신', at: 'minerva' },
      { t: '오후', te: 'PM', tag: '인프라 체험', name: 'Apple Park Visitor Center', en: 'Global innovation space', desc: '글로벌 혁신공간 체험', at: 'apple' }] },
    { d: '1/22', w: '금', we: 'Fri', stay: '4박', title: 'UC 버클리 · 인텔 박물관', en: 'UC Berkeley · Intel Museum', route: ['hotel', 'scet', 'intel', 'hotel'], items: [
      { t: '오전', te: 'AM', tag: '대학행정혁신', name: 'UC Berkeley SCET', en: 'AI-based university administration innovation', desc: '창업혁신학술센터 · AI 기반 대학행정 혁신', at: 'scet' },
      { t: '오후', te: 'PM', tag: '인프라 체험', name: 'Intel Museum', en: 'Semiconductor & computing innovation', desc: '반도체·컴퓨팅 혁신 체험', at: 'intel' }] },
    { d: '1/23', w: '토', we: 'Sat', stay: '5박', title: '자체 연구 워크숍', en: 'Research workshop', route: [], items: [
      { t: '종일', te: 'All day', tag: '자체 연구 워크숍', name: '종일 · 대학 자체 일정', en: 'Full-day university workshop', at: 'hotel' }] },
    { d: '1/24', w: '일', we: 'Sun', stay: '6박', title: '샌프란시스코 랜드마크', en: 'SF landmarks', route: ['hotel', 'ggb', 'sausalito', 'pier39', 'lombard', 'hotel'], items: [
      { t: '오전', te: 'AM', tag: '현지 인프라 체험', name: '금문교 · 소살리토 랜드마크 탐방', en: 'Golden Gate Bridge & Sausalito', at: 'ggb' },
      { t: '오후', te: 'PM', tag: '현지 인프라 체험', name: '피어39 · 롬바드스트릿 도심 탐방', en: 'Pier 39 & Lombard Street', at: 'pier39' }] },
    { d: '1/25', w: '월', we: 'Mon', stay: '7박', title: 'OpenAI · SF State', en: 'OpenAI · SF State', route: ['hotel', 'openai', 'sfsu', 'hotel'], items: [
      { t: '오전', te: 'AM', tag: 'AI Agent', name: 'OpenAI', en: 'AI agents & the future of work', desc: 'AI Agent와 미래 업무혁신', at: 'openai' },
      { t: '오후', te: 'PM', tag: '인프라 체험', name: 'SF State', en: 'Global campus tour', desc: '글로벌 캠퍼스 탐방', at: 'sfsu' }] },
    { d: '1/26', w: '화', we: 'Tue', stay: '8박', title: 'Google · 산호세 주립대', en: 'Google · San José State', route: ['hotel', 'google', 'sjsu', 'hotel'], items: [
      { t: '오전', te: 'AM', tag: 'AI 업무혁신', name: 'Google', en: 'AI-driven ways of working', desc: 'AI 기반 일하는 방식 혁신', at: 'google' },
      { t: '오후', te: 'PM', tag: '인프라 체험', name: 'San José State University', en: 'Campus tour', desc: '캠퍼스 탐방', at: 'sjsu' }] },
    { d: '1/27', w: '수', we: 'Wed', stay: '9박', title: 'Plug and Play · 워크숍', en: 'Plug and Play · Workshop', route: ['hotel', 'pnp', 'hotel'], items: [
      { t: '오전', te: 'AM', tag: 'AI 산업생태계', name: 'Plug and Play', en: 'Silicon Valley AI innovation ecosystem', desc: '실리콘밸리 AI 혁신생태계', at: 'pnp' },
      { t: '오후', te: 'PM', tag: '적용과제 도출 워크숍', name: '방문 결과 정리 · 적용과제 도출', en: 'Wrap-up & action items', at: 'hotel' }] },
    { d: '1/28', w: '목', we: 'Thu', stay: '기내 1박', title: '워크숍 · 귀국', en: 'Workshop · Departure', route: ['hotel', 'sfo'], items: [
      { t: '오전', te: 'AM', tag: '자체 연구 워크숍', name: '종일 · 대학 자체 일정', en: 'University workshop', at: 'hotel' },
      { t: '오후', te: 'PM', tag: '공항 이동', name: '석식 후 출발', en: 'Dinner, then to the airport', at: 'sfo' },
      { t: '귀국', te: 'Flight', tag: '귀국', name: '아시아나 OZ211 (대한항공 변경 예정)', en: 'Asiana OZ211 · SFO 23:00 →', desc: 'SFO 23:00 출발', at: 'sfo' }] },
    { d: '1/29', w: '금', we: 'Fri', stay: '', title: '기내 · 날짜변경선 통과', en: 'In flight · crossing the date line', route: [], items: [
      { t: '기내', te: 'In flight', tag: '이동', name: '날짜변경선 통과', en: 'Crossing the International Date Line' }] },
    { d: '1/30', w: '토', we: 'Sat', stay: '', title: '인천 도착', en: 'Arrive in Incheon', route: [], items: [
      { t: '도착', te: 'Arrival', tag: '귀국', name: '인천 05:10 도착', en: 'Arrive ICN 05:10' }] },
  ];

  const fmtKo = (m) => m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}`;
  const fmtEn = (m) => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`;
  const legsOf = (day) => day.route.slice(1).map((b, i) => {
    const a = day.route[i]; const v = LEG[`${a}-${b}`] || [0, 0];
    return { a, b, min: v[0], km: v[1] };
  });

  /* ── 지도 레이어 · Layers ─────────────────────── */
  const road = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18, updateWhenZooming: false, keepBuffer: 2,
    attribution: 'Map © Esri, HERE, Garmin, OpenStreetMap contributors'
  });
  const layer = L.layerGroup();      // 장소 마커
  const routeLayer = L.layerGroup(); // 경로·차량
  const stopMk = {};

  Object.entries(P).forEach(([k, p]) => {
    if (k === 'hotel') return;
    const html = `<div class="stop" data-k="${k}"><i></i><span><b>${esc(p.ko)}</b><small>${esc(p.en)}</small></span></div>`;
    stopMk[k] = L.marker(p.ll, { icon: L.divIcon({ className: 'stop-wrap', html, iconSize: [0, 0] }) }).addTo(layer);
  });
  const hotelMk = L.marker(P.hotel.ll, {
    zIndexOffset: 2000,
    icon: L.divIcon({ className: 'stop-wrap', iconSize: [0, 0], html:
      `<div class="hotel"><div class="h-ic">🏨</div><div class="h-tag"><em>우리 숙소 · Our hotel</em><b>DoubleTree by Hilton</b><small>Newark–Fremont · 9박 · 9 nights</small></div></div>` })
  }).addTo(layer);
  hotelMk.on('click', () => showHotel());

  /* ── 경로 모양 불러오기 · route geometry ───────── */
  const geoCache = {};
  async function geom(a, b) {
    const key = `${a}-${b}`;
    if (geoCache[key]) return geoCache[key];
    try {
      const ss = sessionStorage.getItem('rt:' + key);
      if (ss) return (geoCache[key] = JSON.parse(ss));
    } catch (e) {}
    const A = P[a].ll, B = P[b].ll;
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${A[1]},${A[0]};${B[1]},${B[0]}?overview=full&geometries=geojson`, { signal: ctl.signal }).then(r => r.json());
      clearTimeout(to);
      const pts = simplify(r.routes[0].geometry.coordinates.map(([x, y]) => [y, x]), 0.00012);
      try { sessionStorage.setItem('rt:' + key, JSON.stringify(pts)); } catch (e) {}
      return (geoCache[key] = pts);
    } catch (e) {
      // 실패하면 부드러운 곡선으로 대신 · fall back to a gentle arc
      const pts = []; const mx = (A[0] + B[0]) / 2 + (B[1] - A[1]) * 0.12, my = (A[1] + B[1]) / 2 - (B[0] - A[0]) * 0.12;
      for (let t = 0; t <= 1.0001; t += 0.04) pts.push([(1 - t) ** 2 * A[0] + 2 * (1 - t) * t * mx + t * t * B[0], (1 - t) ** 2 * A[1] + 2 * (1 - t) * t * my + t * t * B[1]]);
      return (geoCache[key] = pts);
    }
  }
  function simplify(pts, tol) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); let md = 0, mi = -1;
      const [x1, y1] = pts[a], [x2, y2] = pts[b]; const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1e-12;
      for (let i = a + 1; i < b; i++) {
        let t = ((pts[i][0] - x1) * dx + (pts[i][1] - y1) * dy) / L2; t = Math.max(0, Math.min(1, t));
        const ex = x1 + t * dx - pts[i][0], ey = y1 + t * dy - pts[i][1]; const d = ex * ex + ey * ey;
        if (d > md) { md = d; mi = i; }
      }
      if (md > tol * tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  // 다음 날 경로를 미리 받아 두기 · prefetch
  const prefetch = (day) => legsOf(day).forEach(l => geom(l.a, l.b));

  /* ── 화면 · UI ───────────────────────────────── */
  const daysEl = $('#schDays'), card = $('#schCard');
  daysEl.innerHTML = DAYS.map((d, i) => {
    const mins = legsOf(d).reduce((s, l) => s + l.min, 0);
    return `<button class="day" data-i="${i}"><b>${d.d}<em>(${d.w})</em></b><small>${esc(d.title)}</small>${mins ? `<span>🚗 ${fmtKo(mins)}</span>` : '<span class="nil">이동 없음</span>'}</button>`;
  }).join('');
  daysEl.addEventListener('click', e => {
    const b = e.target.closest('.day'); if (!b) return;
    stopAll(); playDay(+b.dataset.i);
  });

  function showHotel() {
    stopAll();
    daysEl.querySelectorAll('.day').forEach(b => b.classList.remove('on'));
    routeLayer.clearLayers(); dimStops(null);
    card.innerHTML = `
      <div class="c-kicker">숙소 · Accommodation</div>
      <h3>DoubleTree by Hilton Hotel<br>Newark – Fremont</h3>
      <p class="c-sub">39900 Balentine Dr, Newark, CA 94560 · Tel +1-510-490-8390</p>
      <ul class="facts">
        <li><b>9박</b><small>전 일정 · 9 nights</small></li>
        <li><b>315실</b><small>7층 대형 호텔 · 315 rooms</small></li>
        <li><b>회의실 14개</b><small>14 meeting rooms</small></li>
      </ul>
      <p class="c-note">실리콘밸리와 샌프란시스코 사이, 방문 기관으로 이동하기 편한 곳이에요.<br><span>Between Silicon Valley and San Francisco, close to all visit sites.</span></p>
      <p class="c-hint">아래 날짜를 누르면 그날 이동 경로가 재생돼요 · Tap a date to play that day's drive</p>`;
    card.classList.add('show');
    fitAll(true);
  }

  function renderDay(i) {
    const d = DAYS[i], legs = legsOf(d);
    const mins = legs.reduce((s, l) => s + l.min, 0), km = legs.reduce((s, l) => s + l.km, 0);
    const rows = [];
    // 일정 항목과 이동 구간을 순서대로 섞어서 · interleave visits and drives
    const legRow = (k) => { const l = legs[k];
      return `<li class="leg" data-leg="${k}"><span class="car">🚗</span><div><b>${esc(P[l.a].ko)} → ${esc(P[l.b].ko)}</b><small>약 ${fmtKo(l.min)} · ${l.km.toFixed(1)}km<span> · about ${fmtEn(l.min)}, ${(l.km * 0.621).toFixed(1)} mi</span></small></div></li>`; };
    let next = 0;
    d.items.forEach(it => {
      if (it.at) {
        const k = legs.findIndex((l, j) => j >= next && l.b === it.at);
        if (k >= 0) for (; next <= k; next++) rows.push(legRow(next));
      }
      rows.push(`<li class="it" data-at="${it.at || ''}"><span class="when">${esc(it.t)}<small>${esc(it.te)}</small></span><div><em>${esc(it.tag)}</em><b>${esc(it.name)}</b>${it.desc ? `<p>${esc(it.desc)}</p>` : ''}<small>${esc(it.en)}</small></div></li>`);
    });
    for (; next < legs.length; next++) rows.push(legRow(next));
    card.innerHTML = `
      <div class="c-kicker">Day ${i + 1} · ${d.d}(${d.w}) ${d.we}${d.stay ? ` · ${esc(d.stay)}` : ''}</div>
      <h3>${esc(d.title)}<span>${esc(d.en)}</span></h3>
      ${mins ? `<div class="tot"><div><b>${fmtKo(mins)}</b><small>총 차량 이동 · Total drive ${fmtEn(mins)}</small></div><div><b>${km.toFixed(1)}km</b><small>총 거리 · ${(km * 0.621).toFixed(0)} mi</small></div></div>` : `<div class="tot none">이날은 차량 이동이 없어요 · No driving this day</div>`}
      <ol class="tl">${rows.join('')}</ol>
      ${mins ? '<p class="c-foot">이동 시간은 교통 체증이 없을 때 기준이에요. 출퇴근 시간에는 더 걸릴 수 있어요.<br><span>Drive times assume free-flowing traffic.</span></p>' : ''}`;
    card.classList.add('show');
  }

  function dimStops(active) {
    Object.entries(stopMk).forEach(([k, m]) => {
      const el = m.getElement()?.querySelector('.stop'); if (!el) return;
      el.classList.toggle('dim', !!active && !active.has(k));
      el.classList.toggle('act', !!active && active.has(k));
      el.classList.remove('arrived');
    });
  }

  // 모바일: 카드 윗부분을 누르면 펼치기/접기 · tap the card top to expand on phones
  card.addEventListener('click', e => {
    if (innerWidth >= 720) return;
    if (e.target.closest('.c-kicker, h3, .tot, .m-tog')) card.classList.toggle('open');
  });

  /* ── 차량 애니메이션 · Car animation ───────────── */
  let token = 0;
  const pad = () => {
    const m = innerWidth < 720;
    if (!m) return { tl: [140, 150], br: [470, 150] };
    // 모바일: 위 제목 상자와 아래 카드 사이 빈 공간에 지도를 맞춤
    const head = document.querySelector('.sch-head')?.getBoundingClientRect();
    const days = daysEl.getBoundingClientRect();
    const c = card.classList.contains('show') ? card.getBoundingClientRect() : null;
    const top = (head ? head.bottom : 120) + 16;
    const bottomEdge = Math.min(days.top, c ? c.top : days.top);
    return { tl: [26, top], br: [26, Math.max(40, innerHeight - bottomEdge + 24)] };
  };
  // 전체 지도 한 화면 (줌 최소화) · one whole-area view, no per-day zoom
  const ALL = L.latLngBounds(Object.values(P).map(x => x.ll));
  let lastFit = 0;
  function fitAll(force) {
    if (!force && Date.now() - lastFit < 400) return;
    lastFit = Date.now();
    const p = pad();
    map.flyToBounds(ALL, { paddingTopLeft: p.tl, paddingBottomRight: p.br, duration: 0.6 });
  }
  const atAll = () => {
    const p = pad(), sz = map.getSize();
    const z = map.getBoundsZoom(ALL, false, L.point(p.tl[0] + p.br[0], p.tl[1] + p.br[1]));
    const view = L.latLngBounds(map.containerPointToLatLng([p.tl[0], sz.y - p.br[1]]), map.containerPointToLatLng([sz.x - p.br[0], p.tl[1]]));
    return Math.abs(map.getZoom() - z) < 0.3 && view.contains(ALL);
  };


  async function playDay(i) {
    const my = ++token;
    const d = DAYS[i];
    daysEl.querySelectorAll('.day').forEach((b, j) => b.classList.toggle('on', j === i));
    daysEl.querySelector(`.day[data-i="${i}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    renderDay(i);
    routeLayer.clearLayers();
    const legs = legsOf(d);
    dimStops(new Set(d.route.filter(k => k !== 'hotel')));
    if (DAYS[i + 1]) prefetch(DAYS[i + 1]);
    if (!atAll()) fitAll(true);
    if (!legs.length) { await sleep(1400); return my === token; }
    const geoms = await Promise.all(legs.map(l => geom(l.a, l.b)));
    await sleep(250);
    for (let k = 0; k < legs.length; k++) {
      if (my !== token) return false;
      await driveLeg(legs[k], geoms[k], k, my);
    }
    return my === token;
  }

  const COLORS = ['#e5383b', '#2f6fed', '#0f9d58', '#f29d0b', '#8e44ef'];
  function driveLeg(l, pts, k, my) {
    return new Promise(resolve => {
      const row = card.querySelector(`.leg[data-leg="${k}"]`);
      row?.classList.add('active');
      row?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      const color = COLORS[k % COLORS.length];
      const casing = L.polyline([pts[0]], { color: '#fff', weight: 9, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(routeLayer);
      const line = L.polyline([pts[0]], { color, weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(routeLayer);
      const car = L.marker(pts[0], { zIndexOffset: 3000, icon: L.divIcon({ className: 'stop-wrap', iconSize: [0, 0],
        html: `<div class="carmk" style="--c:${color}"><span>🚗</span><em>약 ${fmtKo(l.min)} · ${l.km.toFixed(1)}km</em></div>` }) }).addTo(routeLayer);
      // 누적 거리 · cumulative distance
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], (pts[i][1] - pts[i - 1][1]) * 0.79));
      const total = cum[cum.length - 1] || 1;
      const T = Math.max(1000, Math.min(2400, l.min * 38));
      const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      let start = null, idx = 1;
      function frame(ts) {
        if (my !== token) { resolve(); return; }
        if (!start) start = ts;
        const f = Math.min(1, (ts - start) / T), dist = ease(f) * total;
        while (idx < pts.length - 1 && cum[idx] < dist) idx++;
        const seg = cum[idx] - cum[idx - 1] || 1, t = Math.max(0, Math.min(1, (dist - cum[idx - 1]) / seg));
        const cur = [pts[idx - 1][0] + (pts[idx][0] - pts[idx - 1][0]) * t, pts[idx - 1][1] + (pts[idx][1] - pts[idx - 1][1]) * t];
        const drawn = pts.slice(0, idx); drawn.push(cur);
        line.setLatLngs(drawn); casing.setLatLngs(drawn); car.setLatLng(cur);
        if (f < 1) requestAnimationFrame(frame);
        else {
          routeLayer.removeLayer(car);
          // 구간 가운데에 소요시간 남기기 · leave a time label mid-route
          const mid = pts[Math.max(0, cum.findIndex(c => c >= total / 2))];
          if (l.min >= 10) L.marker(mid, { interactive: false, icon: L.divIcon({ className: 'stop-wrap', iconSize: [0, 0],
            html: `<div class="leglbl" style="--c:${color}">🚗 ${fmtKo(l.min)} · ${Math.round(l.km)}km</div>` }) }).addTo(routeLayer);
          line.setStyle({ opacity: 0.8 });
          row?.classList.remove('active'); row?.classList.add('done');
          const el = stopMk[l.b]?.getElement()?.querySelector('.stop');
          if (el) { el.classList.remove('arrived'); void el.offsetWidth; el.classList.add('arrived'); }
          if (l.b === 'hotel') { const h = hotelMk.getElement()?.querySelector('.hotel'); if (h) { h.classList.remove('arrived'); void h.offsetWidth; h.classList.add('arrived'); } }
          setTimeout(resolve, 260);
        }
      }
      requestAnimationFrame(frame);
    });
  }

  /* ── 전체 재생 · Play all ─────────────────────── */
  const playBtn = $('#schPlay');
  let playingAll = false;
  function stopAll() {
    if (playingAll) { playingAll = false; playBtn.classList.remove('on'); playBtn.innerHTML = '▶ 전체 일정 재생 <small>Play all</small>'; }
  }
  playBtn.addEventListener('click', async () => {
    if (playingAll) { stopAll(); token++; return; }
    playingAll = true; playBtn.classList.add('on'); playBtn.innerHTML = '■ 멈춤 <small>Stop</small>';
    for (let i = 0; i < DAYS.length && playingAll; i++) {
      const ok = await playDay(i);
      if (!ok || !playingAll) break;
      await sleep(1100);
    }
    stopAll();
  });

  /* ── 모드 전환 · Mode switching (modes.js가 부름) ── */
  const body = document.body;
  function enter() {
    if (Q.isOpen()) Q.close();
    body.classList.add('mode-schedule');
    Q.satLayers.forEach(l => map.removeLayer(l));
    road.addTo(map);
    Object.values(Q.markers).forEach(m => map.removeLayer(m));
    layer.addTo(map); routeLayer.addTo(map);
    // 일정 화면은 패널이 많아서 조금 더 여유 있게 · a little more room around the panels
    map.setMaxBounds(null);
    map.setMinZoom(Q.homeZoom() - (innerWidth < 720 ? 1.75 : 0.75));
    map.setMaxBounds(innerWidth < 720 ? L.latLngBounds([[36.5, -123.4], [38.6, -120.9]]) : L.latLngBounds([[37.12, -122.78], [38.02, -121.55]]));
    showHotel();
    DAYS.slice(0, 3).forEach(prefetch);
  }
  function exit() {
    token++; stopAll();
    body.classList.remove('mode-schedule');
    map.removeLayer(road); map.removeLayer(layer); map.removeLayer(routeLayer);
    Q.satLayers.forEach(l => l.addTo(map));
    Object.values(Q.markers).forEach(m => m.addTo(map));
    card.classList.remove('show');
    Q.lockRegion();
    Q.overview(true);
    window.dispatchEvent(new Event('qmap:redraw'));
  }
  window.QSCHED = { enter, exit };
  addEventListener('keydown', e => {
    if (!body.classList.contains('mode-schedule')) return;
    const on = [...daysEl.querySelectorAll('.day')].findIndex(b => b.classList.contains('on'));
    if (e.key === 'ArrowRight') { stopAll(); playDay(Math.min(DAYS.length - 1, on + 1)); }
    if (e.key === 'ArrowLeft') { stopAll(); playDay(Math.max(0, on - 1)); }
  });
})();
