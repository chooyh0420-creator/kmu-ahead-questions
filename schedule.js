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
    pier39:   { ll: [37.80985, -122.41035], ko: '피어 39 · 피셔맨스 워프', en: "Pier 39 · Fisherman's Wharf" },
    lombard:  { ll: [37.80211, -122.41880], ko: '롬바드 스트리트', en: 'Lombard Street' },
    openai:   { ll: [37.77005, -122.38879], ko: '오픈AI', en: 'OpenAI' },
    sfsu:     { ll: [37.72452, -122.48000], ko: '샌프란시스코 주립대', en: 'SF State University' },
    google:   { ll: [37.42192, -122.08033], ko: '구글 (본사·방문자센터)', en: 'Google · Visitor Experience' },
    sjsu:     { ll: [37.33519, -121.88123], ko: '산호세 주립대', en: 'San José State University' },
    pnp:      { ll: [37.38354, -122.01319], ko: '플러그앤플레이', en: 'Plug and Play' },
    nasa:     { ll: [37.81846, -122.18069], ko: 'NASA 에임스 방문자센터', en: 'NASA Ames Visitor Center · Chabot' },
    henry:    { ll: [37.04060, -122.06270], ko: '헨리 코웰 레드우즈 주립공원', en: 'Henry Cowell Redwoods SP' },
    boardwalk:{ ll: [36.96456, -122.01538], ko: '산타크루즈 비치 보드워크', en: 'Santa Cruz Beach Boardwalk' },
    ggpark:   { ll: [37.76937, -122.48218], ko: '골든게이트 공원', en: 'Golden Gate Park' },
    twin:     { ll: [37.75241, -122.44759], ko: '트윈 픽스', en: 'Twin Peaks' },
  };

  // 차량 이동 시간(분)·거리(km) — 경로 계산 서비스(OSRM) 기준, 교통 체증 미반영
  // driving minutes / km from OSRM, free-flow (no traffic)
  const LEG = {
    'sfo-ggb': [29, 28.4], 'ggb-pier39': [13, 7.2], 'pier39-hotel': [52, 59.8],
    'hotel-stanford': [34, 28.7], 'stanford-google': [17, 12.2], 'google-hotel': [28, 31.4],
    'hotel-minerva': [49, 59.3], 'minerva-nasa': [30, 27.3], 'nasa-apple': [64, 72.9], 'apple-hotel': [29, 31.2],
    'hotel-scet': [45, 50.1], 'scet-intel': [61, 69.8], 'intel-hotel': [21, 22.1],
    'hotel-openai': [51, 60.2], 'openai-sfsu': [16, 15.1], 'sfsu-hotel': [56, 68.7],
    'hotel-google': [25, 29.7], 'google-pnp': [11, 9.4], 'pnp-sjsu': [17, 16.5], 'sjsu-hotel': [25, 25.7],
    'hotel-henry': [64, 69.4], 'henry-boardwalk': [18, 11.8], 'boardwalk-hotel': [61, 73.7],
    'hotel-lombard': [54, 61.2], 'lombard-twin': [20, 11.2], 'twin-ggpark': [11, 7.2],
    'ggpark-pier39': [18, 10.9], 'pier39-sausalito': [20, 13.8], 'sausalito-sfo': [40, 37.1],
  };

  /* ── 일정 · Days (여행사 상세일정표 12/15 기준) ─────────── */
  const DAYS = [
    { d: '1/19', w: '화', we: 'Tue', stay: '1박', title: '출국 · 금문교 · 피어39', en: 'Departure · Golden Gate · Pier 39', route: ['sfo', 'ggb', 'pier39', 'hotel'], items: [
      { t: '18:00', te: 'ICN', tag: '집결', name: '인천공항 집결 · 출국 수속', en: 'Meet at Incheon Airport' },
      { t: '21:00', te: 'KE027', tag: '출국', name: '대한항공 KE027 · 인천 21:00 → 샌프란시스코 14:30', en: 'Korean Air KE027 · ICN 21:00 → SFO 14:30', desc: '도착 후 입국 수속 · 가이드 미팅', at: 'sfo' },
      { t: '15:30', te: '~17:00', tag: '이문화 체험', name: '금문교 · 피어39', en: 'Golden Gate Bridge & Pier 39', at: 'pier39' },
      { t: '17:30', te: 'Dinner', tag: '석식', name: '참가자 네트워킹 석식', en: 'Networking dinner' },
      { t: '19:00', te: 'Hotel', tag: '숙소', name: '호텔 체크인 · 휴식', en: 'Hotel check-in', at: 'hotel' }] },
    { d: '1/20', w: '수', we: 'Wed', stay: '2박', title: '스탠퍼드 · 구글 방문자센터', en: 'Stanford · Google Visitor Experience', route: ['hotel', 'stanford', 'google', 'hotel'], items: [
      { t: '10:00', te: '~11:30', tag: '벤치마킹', name: 'Stanford HAI', en: 'Stanford Institute for Human-Centered AI', desc: '인간중심 AI 기술의 발전 및 글로벌 연구·교육 혁신 방향', at: 'stanford' },
      { t: '14:00', te: '~16:00', tag: '인프라 체험', name: '스탠퍼드대 캠퍼스 탐방', en: 'Stanford campus tour', desc: '실리콘밸리를 탄생시킨 혁신과 기업가정신의 산실', at: 'stanford' },
      { t: '16:30', te: '~18:00', tag: '인프라 체험', name: 'Google Visitor Experience', en: 'Google Visitor Experience', desc: '구글의 창의적인 아이디어 엿보기', at: 'google' }] },
    { d: '1/21', w: '목', we: 'Thu', stay: '3박', title: '미네르바 · NASA · 애플 파크', en: 'Minerva · NASA Ames · Apple Park', route: ['hotel', 'minerva', 'nasa', 'apple', 'hotel'], items: [
      { t: '10:00', te: '~11:30', tag: '벤치마킹', name: 'Minerva University', en: 'Digital-based future university innovation', desc: '디지털 기반 미래대학의 혁신', at: 'minerva' },
      { t: '14:00', te: '~16:00', tag: '인프라 체험', name: 'NASA Ames Visitor Center', en: 'NASA Ames Visitor Center', desc: '인류의 한계를 넘어, 미래를 개척하는 첨단 과학기술', at: 'nasa' },
      { t: '16:30', te: '~18:00', tag: '인프라 체험', name: 'Apple Park Visitor Center', en: 'Apple Park Visitor Center', desc: '애플의 혁신과 창의', at: 'apple' }] },
    { d: '1/22', w: '금', we: 'Fri', stay: '4박', title: 'UC 버클리 · 인텔 박물관', en: 'UC Berkeley · Intel Museum', route: ['hotel', 'scet', 'intel', 'hotel'], items: [
      { t: '10:00', te: '~11:30', tag: '벤치마킹', name: 'UC Berkeley SCET', en: 'AI-based university administration innovation', desc: 'AI 기반 대학행정 혁신', at: 'scet' },
      { t: '14:00', te: '~16:00', tag: '인프라 체험', name: 'Intel Museum', en: 'Intel Museum', desc: '인텔의 역사와 발자취', at: 'intel' },
      { t: '17:00', te: 'Dinner', tag: '석식', name: '석식 후 호텔 이동 (18:00)', en: 'Dinner, back to hotel at 18:00' }] },
    { d: '1/23', w: '토', we: 'Sat', stay: '5박', title: '자체 워크숍 (자체활동)', en: 'Self-led workshop', route: [], items: [
      { t: '종일', te: 'All day', tag: '자체 워크숍', name: '연수 참가자 자체 Review', en: 'Participant review workshop', desc: '중식·석식 자율', at: 'hotel' }] },
    { d: '1/24', w: '일', we: 'Sun', stay: '6박', title: '자체 워크숍 (자체활동)', en: 'Self-led workshop', route: [], items: [
      { t: '종일', te: 'All day', tag: '자체 워크숍', name: '연수 참가자 자체 Review', en: 'Participant review workshop', desc: '중식·석식 자율', at: 'hotel' }] },
    { d: '1/25', w: '월', we: 'Mon', stay: '7박', title: 'OpenAI · SF State', en: 'OpenAI · SF State', route: ['hotel', 'openai', 'sfsu', 'hotel'], items: [
      { t: '10:00', te: '~11:30', tag: '벤치마킹', name: 'OpenAI', en: 'AI agents & the future of work', desc: 'AI Agent와 미래 업무 혁신', at: 'openai' },
      { t: '14:00', te: '~16:30', tag: '인프라 체험', name: '샌프란시스코 주립대 캠퍼스 탐방', en: 'SF State campus tour', desc: '다양성과 포용성을 기반으로 한 글로벌 인재 양성의 현장', at: 'sfsu' }] },
    { d: '1/26', w: '화', we: 'Tue', stay: '8박', title: 'Google · Plug and Play · 산호세 주립대', en: 'Google · Plug and Play · SJSU', route: ['hotel', 'google', 'pnp', 'sjsu', 'hotel'], items: [
      { t: '10:00', te: '~11:30', tag: '벤치마킹', name: 'Google', en: 'AI-driven ways of working', desc: 'AI 기반 일하는 방식 혁신', at: 'google' },
      { t: '14:00', te: '~15:30', tag: '벤치마킹', name: 'Plug and Play', en: 'Silicon Valley AI innovation ecosystem', desc: '실리콘밸리 AI 혁신생태계', at: 'pnp' },
      { t: '16:00', te: '~17:30', tag: '인프라 체험', name: '산호세 주립대 캠퍼스 탐방', en: 'San José State campus tour', desc: '실리콘밸리 산업과 대학을 연결하는 실무형 인재 양성의 현장', at: 'sjsu' }] },
    { d: '1/27', w: '수', we: 'Wed', stay: '9박', title: '레드우즈 · 산타크루즈', en: 'Redwoods · Santa Cruz', route: ['hotel', 'henry', 'boardwalk', 'hotel'], items: [
      { t: '9:30', te: '~11:30', tag: '이문화 체험', name: '헨리 코웰 레드우즈 주립공원', en: 'Henry Cowell Redwoods State Park', at: 'henry' },
      { t: '14:00', te: '~17:00', tag: '이문화 체험', name: '산타크루즈 비치 보드워크', en: 'Santa Cruz Beach Boardwalk', at: 'boardwalk' }] },
    { d: '1/28', w: '목', we: 'Thu', stay: '기내 1박', title: 'SF 시티투어 · 귀국', en: 'SF city tour · Departure', route: ['hotel', 'lombard', 'twin', 'ggpark', 'pier39', 'sausalito', 'sfo'], items: [
      { t: '9:00', te: 'Check-out', tag: '체크아웃', name: '호텔 체크아웃 · 이동', en: 'Hotel check-out', at: 'hotel' },
      { t: '10:00', te: '~11:10', tag: '이문화 체험', name: '롬바드 스트리트 · 케이블카 시티투어 · 트윈 픽스', en: 'Lombard St · cable car · Twin Peaks', at: 'twin' },
      { t: '14:00', te: '~16:00', tag: '이문화 체험', name: '골든게이트 공원 · 피셔맨스 워프 · 소살리토', en: "Golden Gate Park · Fisherman's Wharf · Sausalito", at: 'sausalito' },
      { t: '20:00', te: 'SFO', tag: '공항', name: '석식(18:00) 후 공항 도착 · 출국 수속', en: 'Dinner, then SFO check-in', at: 'sfo' },
      { t: '23:00', te: 'KE028', tag: '귀국', name: '대한항공 KE028 귀국편 탑승', en: 'Korean Air KE028 · SFO 23:00 →', at: 'sfo' }] },
    { d: '1/29', w: '금', we: 'Fri', stay: '', title: '기내 · 날짜변경선 통과', en: 'In flight · crossing the date line', route: [], items: [
      { t: '기내', te: 'In flight', tag: '이동', name: '날짜변경선 통과', en: 'Crossing the International Date Line' }] },
    { d: '1/30', w: '토', we: 'Sat', stay: '', title: '인천 도착', en: 'Arrive in Incheon', route: [], items: [
      { t: '5:10', te: 'ICN T2', tag: '귀국', name: '인천공항 제2터미널 도착 · 해산', en: 'Arrive ICN Terminal 2' }] },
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
    const html = `<div class="stop" data-k="${k}"><u class="ld"></u><i></i><span><b>${esc(p.ko)}</b><small>${esc(p.en)}</small></span></div>`;
    stopMk[k] = L.marker(p.ll, { icon: L.divIcon({ className: 'stop-wrap', html, iconSize: [0, 0] }) }).addTo(layer);
  });
  const hotelMk = L.marker(P.hotel.ll, {
    zIndexOffset: 2000,
    icon: L.divIcon({ className: 'stop-wrap', iconSize: [0, 0], html:
      `<div class="hotel"><u class="ld"></u><div class="h-ic">🏨</div><div class="h-tag"><em>우리 숙소 · Our hotel</em><b>DoubleTree by Hilton</b><small>Newark–Fremont · 9박 · 9 nights</small></div></div>` })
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
    routeLayer.clearLayers(); scene = null; dimStops(null);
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

  function dimStops(active, order = []) {
    const h = hotelMk.getElement()?.querySelector('.hotel');
    if (h) { h.classList.toggle('mini', order.length > 0); h.classList.remove('placed', 'ghost'); clearPos(h.querySelector('.h-tag')); }
    Object.entries(stopMk).forEach(([k, m]) => {
      const el = m.getElement()?.querySelector('.stop'); if (!el) return;
      el.classList.remove('placed', 'ghost'); clearPos(el.querySelector('span'));
      m.setZIndexOffset(active && active.has(k) ? 1000 : 0);      // 오늘 가는 곳이 항상 위로
      el.querySelector('i').textContent = active && active.has(k) ? order.indexOf(k) + 1 : '';
      el.querySelector('b').dataset.n = el.querySelector('i').textContent;
      el.classList.toggle('dim', !!active && !active.has(k));
      el.classList.toggle('act', !!active && active.has(k));
      el.classList.remove('arrived');
    });
  }

  /* ── 말풍선 자리 잡기 · label placement ──────────
     경로 선, 다른 말풍선, 장소 점, 화면 상자들과 겹치지 않는 가장 가까운 빈자리를 찾아요.
     멀리 놓이면 가는 선으로 원래 위치와 이어 줘요. */
  let scene = null;   // { legs:[{px,mk,min}], keys:[장소], boxes:[놓인 말풍선] }
  const clearPos = (el) => { if (el) { el.style.left = el.style.top = el.style.right = ''; } };
  const hit = (a, b, m = 0) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + m) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + m);
  const near = (r, p) => ({ x: Math.max(r.x, Math.min(r.x + r.w, p.x)), y: Math.max(r.y, Math.min(r.y + r.h, p.y)) });
  function segHits(p, q, r) {            // 연결선이 다른 말풍선을 지나가는지
    for (let t = 0.1; t < 1; t += 0.1) { const x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t; if (x > r.x - 3 && x < r.x + r.w + 3 && y > r.y - 3 && y < r.y + r.h + 3) return true; }
    return false;
  }
  function place() {
    const s = scene; if (!s) return;
    const size = map.getSize(), px = (ll) => map.latLngToContainerPoint(ll), phone = innerWidth < 720;
    // 경로를 7px 간격 점으로 · sample the routes
    const road7 = [], lines = s.legs.map(l => {
      const pts = l.pts.map(px), out = [pts[0]];
      for (let i = 1; i < pts.length; i++) { const a = out[out.length - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.y - a.y); if (d < 7) continue; const n = Math.ceil(d / 7); for (let j = 1; j <= n; j++) out.push({ x: a.x + (b.x - a.x) * j / n, y: a.y + (b.y - a.y) * j / n }); }
      road7.push(...out); return out;
    });
    const walls = ['.sch-head', '#schCard', '#schDays', '#rail'].map(q => document.querySelector(q)).filter(e => e && e.offsetWidth).map(e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
    const dots = s.keys.map(k => { const p = px(P[k].ll), r = k === 'hotel' ? (phone ? 20 : 25) : 13; return { x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r }; });
    // 놓을 말풍선: 장소 이름 먼저, 소요시간은 그다음
    const labs = [];
    s.keys.forEach(k => {
      const root = (k === 'hotel' ? hotelMk : stopMk[k]).getElement()?.querySelector(k === 'hotel' ? '.hotel' : '.stop'); if (!root) return;
      const el = root.querySelector(k === 'hotel' ? '.h-tag' : 'span');
      labs.push({ root, el, w: el.offsetWidth, h: el.offsetHeight, at: [px(P[k].ll)], r: k === 'hotel' ? (phone ? 20 : 25) : 11 });
    });
    s.legs.forEach((l, i) => {
      const root = l.mk?.getElement()?.querySelector('.leg-w'); if (!root) return;
      const el = root.querySelector('.leglbl'), L7 = lines[i];
      labs.push({ root, el, mk: l.mk, w: el.offsetWidth, h: el.offsetHeight, at: [0.5, 0.38, 0.62, 0.26, 0.74].map(f => L7[Math.min(L7.length - 1, Math.floor(L7.length * f))]), r: 4, leg: true });
    });
    // 후보 자리마다 '가리는 정도'를 미리 계산 (경로·점·화면 상자·거리)
    labs.forEach(lab => {
      lab.cand = [];
      lab.at.forEach((a, ai) => {
        for (const gap of [6, 16, 28, 42, 60, 82, 108, 138, 172]) for (let k = 0; k < 16; k++) {
          const th = k * Math.PI / 8, cx = a.x + Math.cos(th) * (lab.w / 2 + lab.r + gap), cy = a.y + Math.sin(th) * (lab.h / 2 + lab.r + gap);
          const box = { x: cx - lab.w / 2, y: cy - lab.h / 2, w: lab.w, h: lab.h }, end = near(box, a), wide = { x: box.x - 5, y: box.y - 5, w: box.w + 10, h: box.h + 10 };
          let c = Math.hypot(end.x - a.x, end.y - a.y) * 1.2 + ai * 8, bad = 0;
          for (const p of road7) if (p.x > wide.x && p.x < wide.x + wide.w && p.y > wide.y && p.y < wide.y + wide.h) c += 70;
          for (const o of dots) { if (hit(wide, o)) bad += 600; else if (gap > 16 && segHits(a, end, o)) c += (o.x < a.x && o.x + o.w > a.x && o.y < a.y && o.y + o.h > a.y) ? 0 : 30; }
          for (const w of walls) if (hit(wide, w)) bad += 900 + hit(box, w) / 10;
          if (box.x < 6 || box.y < 6 || box.x + box.w > size.x - 6 || box.y + box.h > size.y - 6) bad += 1500;
          lab.cand.push({ a, end, box, wide, base: c + bad, bad });
        }
      });
      lab.cand.sort((m, n) => m.base - n.base);
    });
    const clash = (m, n) => (hit(m.wide, n.box) ? 700 + hit(m.box, n.box) / 5 : 0) + (segHits(m.a, m.end, n.box) ? 500 : 0) + (segHits(n.a, n.end, m.box) ? 500 : 0);
    const pick = (lab, rest) => {
      let b = null, bc = Infinity;
      for (const m of lab.cand) { if (m.base >= bc) break; let c = m.base; for (const o of rest) if (o !== lab && o.now) { c += clash(m, o.now); if (c >= bc) break; } if (c < bc) { b = m; bc = c; } }
      lab.now = b; lab.c = bc; return bc;
    };
    // 장소 이름: 놓는 순서를 바꿔 가며 가장 깔끔한 조합을 고르기
    const names = labs.filter(l => !l.leg), times = labs.filter(l => l.leg);
    let win = null;
    for (let t = 0; t < Math.min(8, names.length * 2); t++) {
      const ord = names.map((_, n) => names[(n + t) % names.length]); if (t % 2) ord.reverse();
      names.forEach(l => { l.now = null; });
      let sum = 0;
      for (let n = 0; n < 4; n++) { sum = 0; ord.forEach(l => { sum += pick(l, names); }); }
      if (!win || sum < win.sum) win = { sum, now: names.map(l => l.now) };
    }
    names.forEach((l, n) => { l.now = win.now[n]; });
    // 소요시간: 남은 자리에. 멀리 놓이면 달리는 동안만 보이므로 서로는 겹쳐도 괜찮아요
    times.forEach(l => { pick(l, names.concat(times)); });
    labs.forEach(l => {
      Object.assign(l, { a: l.now.a, end: l.now.end, box: l.now.box });
      l.bad = l.now.bad + labs.reduce((s, o) => s + (o !== l && o.now && !(o.leg && l.leg) && hit(l.box, o.now.box) ? 1 : 0), 0);
    });
    labs.forEach(l => {
      if (l.mk) l.mk.setLatLng(map.containerPointToLatLng([l.a.x, l.a.y]));
      l.el.style.left = (l.box.x - l.a.x).toFixed(1) + 'px'; l.el.style.top = (l.box.y - l.a.y).toFixed(1) + 'px'; l.el.style.right = 'auto';
      const dx = l.end.x - l.a.x, dy = l.end.y - l.a.y, len = Math.hypot(dx, dy), ld = l.root.querySelector('.ld');
      ld.style.width = (len > l.r + 9 ? len : 0) + 'px'; ld.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      l.root.classList.add('placed');
      l.root.classList.toggle('brief', !!l.leg && len > 48);      // 멀리 놓인 소요시간은 달리는 동안만 보여 줘요
      l.root.classList.toggle('nofit', !!l.leg && l.bad > 0);   // 빈자리가 없으면 소요시간은 숨겨요(오른쪽 카드에 있음)
    });
    s.labs = labs;
  }
  // 차가 말풍선 위를 지나는 순간만 투명하게 · fade a label while the car passes it
  function ghost(ll) {
    if (!scene?.labs) return;
    const p = ll && map.latLngToContainerPoint(ll);
    scene.labs.forEach(l => l.root.classList.toggle('ghost', !!p && p.x > l.box.x - 22 && p.x < l.box.x + l.box.w + 22 && p.y > l.box.y - 22 && p.y < l.box.y + l.box.h + 22));
  }
  let placeT = 0;
  map.on('moveend zoomend resize', () => { clearTimeout(placeT); placeT = setTimeout(place, 60); });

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
    routeLayer.clearLayers(); scene = null;
    const legs = legsOf(d), order = [...new Set(d.route.filter(k => k !== 'hotel'))];
    dimStops(new Set(order), order);
    if (DAYS[i + 1]) prefetch(DAYS[i + 1]);
    const moved = atAll() ? null : new Promise(r => { map.once('moveend', r); setTimeout(r, 1000); });
    if (moved) fitAll(true);
    if (!legs.length) { await sleep(1400); return my === token; }
    const geoms = await Promise.all(legs.map(l => geom(l.a, l.b)));
    await moved;
    if (my !== token) return false;
    // 소요시간 말풍선까지 미리 자리를 잡아 두고, 그 구간을 달릴 때 보여 줘요
    scene = { keys: [...new Set(d.route)], legs: legs.map((l, k) => ({ pts: geoms[k], mk: l.min < 10 ? null :
      L.marker(geoms[k][0], { interactive: false, zIndexOffset: 500, icon: L.divIcon({ className: 'stop-wrap', iconSize: [0, 0],
        html: `<div class="leg-w" style="--c:${COLORS[k % COLORS.length]}"><u class="ld"></u><div class="leglbl">🚗 ${fmtKo(l.min)} · ${Math.round(l.km)}km</div></div>` }) }).addTo(routeLayer) })) };
    place();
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
        html: `<div class="carmk" style="--c:${color}"><span>🚗</span></div>` }) }).addTo(routeLayer);
      const lbl = scene?.legs[k]?.mk?.getElement()?.querySelector('.leg-w');
      lbl?.classList.add('show', 'on');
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
        line.setLatLngs(drawn); casing.setLatLngs(drawn); car.setLatLng(cur); ghost(cur);
        if (f < 1) requestAnimationFrame(frame);
        else {
          routeLayer.removeLayer(car);
          ghost(null); lbl?.classList.remove('on');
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
  function bounds() {
    // 일정 화면은 패널이 많아서 조금 더 여유 있게 · a little more room around the panels
    map.setMaxBounds(null);
    map.setMinZoom(Q.homeZoom() - (innerWidth < 720 ? 2.5 : 1.5));
    map.setMaxBounds(innerWidth < 720 ? L.latLngBounds([[36.5, -123.4], [38.6, -120.9]]) : L.latLngBounds([[36.80, -122.85], [38.05, -121.50]]));
  }
  let lastW = innerWidth;
  addEventListener('qmap:resized', () => { if (innerWidth === lastW) return; lastW = innerWidth; bounds(); fitAll(true); });   // 주소창이 접히는 정도로는 지도를 움직이지 않아요
  // 연수 기간에는 오늘 일정을 바로 보여 줘요
  const todayIx = () => { const n = new Date(); return n.getFullYear() === 2027 && n.getMonth() === 0 ? DAYS.findIndex(d => d.d === `1/${n.getDate()}`) : -1; };
  function enter() {
    if (Q.isOpen()) Q.close();
    body.classList.add('mode-schedule'); lastW = innerWidth;
    Q.satLayers.forEach(l => map.removeLayer(l));
    road.addTo(map);
    Object.values(Q.markers).forEach(m => map.removeLayer(m));
    layer.addTo(map); routeLayer.addTo(map);
    bounds();
    const ti = todayIx(); if (ti >= 0) playDay(ti); else showHotel();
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
  window.QSCHED = { enter, exit, P, DAYS, geom, legsOf };
  $('#schFilm').addEventListener('click', () => { stopAll(); token++; window.QFILM?.open(); });
  addEventListener('keydown', e => {
    if (!body.classList.contains('mode-schedule') || body.classList.contains('fm-open')) return;
    const on = [...daysEl.querySelectorAll('.day')].findIndex(b => b.classList.contains('on'));
    if (e.key === 'ArrowRight') { stopAll(); playDay(Math.min(DAYS.length - 1, on + 1)); }
    if (e.key === 'ArrowLeft') { stopAll(); playDay(Math.max(0, on - 1)); }
  });
})();
