(() => {
  'use strict';

  /* ── 설정 · Config ─────────────────────────────── */
  const SHEET_ID = '1PwcnxWwf6DCnAaDzhMqLhebVmp-qepsUyfjW_r1KV1c';
  const SHEET_GID = '629144996';          // 「웹연동(자동)」 탭
  const REFRESH_MS = 45000;

  const INST = [
    { key: 'stanford', name: 'Stanford University', ko: '스탠퍼드대학교', place: '스탠퍼드 · Stanford, CA',
      ll: [37.4275, -122.1697], side: 'left', match: /stanford|스탠/i },
    { key: 'berkeley', name: 'UC Berkeley', ko: 'UC 버클리', place: '버클리 · Berkeley, CA',
      ll: [37.8719, -122.2585], side: 'center', match: /berkeley|버클리/i },
    { key: 'minerva', name: 'Minerva University', ko: '미네르바대학교', place: '샌프란시스코 · San Francisco, CA',
      ll: [37.7826, -122.4075], side: 'left', match: /minerva|미네르바/i },
    { key: 'openai', name: 'OpenAI', ko: '오픈AI', place: '샌프란시스코 미션베이 · Mission Bay, San Francisco',
      ll: [37.7695, -122.3890], side: 'right', match: /openai|오픈/i },
    { key: 'google', name: 'Google', ko: '구글', place: '마운틴뷰 · Mountain View, CA',
      ll: [37.4220, -122.0841], side: 'right', match: /google|구글/i },
  ];
  const COMMON = /공통|common|all/i;
  const CAT = {
    '교육': { en: 'Education', cls: 'edu' },
    '행정': { en: 'Administration', cls: 'adm' },
    '재정': { en: 'Finance', cls: 'bud' },
    '예산': { en: 'Budget', cls: 'bud' },
  };

  /* ── 상태 · State ─────────────────────────────── */
  let rows = [];            // 정리된 질문
  let current = null;       // 열린 기관 key
  let filter = 'all';
  let seen = new Set();
  let firstLoad = true;
  const markers = {};

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const stripNo = (s) => String(s ?? '').replace(/^\s*\d+\s*[.)]\s*/, '').trim();

  /* ── 지도 · Map ───────────────────────────────── */
  // 지도 범위: SF·버클리·스탠퍼드·구글 일대로 고정 · locked to the visit area only
  const CORE = L.latLngBounds([[37.315, -122.56], [37.965, -121.86]]);
  const CENTER = CORE.getCenter();
  const MAX_Z = 18;
  const map = L.map('map', {
    zoomControl: true, attributionControl: true, zoomSnap: 0.25, zoomDelta: 0.5,
    wheelPxPerZoomLevel: 110, worldCopyJump: false, maxZoom: MAX_Z,
    maxBoundsViscosity: 1.0, bounceAtZoomLimits: false,
    fadeAnimation: true, inertia: true, inertiaDeceleration: 3200
  }).setView(CENTER, 10);
  const tileOpts = { updateWhenZooming: false, updateWhenIdle: true, keepBuffer: 2 };
  const satImg = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    ...tileOpts, maxZoom: MAX_Z, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics'
  }).addTo(map);
  const satLbl = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
    ...tileOpts, maxZoom: 13, opacity: 0.85
  }).addTo(map);
  map.zoomControl.setPosition('topright');

  // 가장 축소했을 때 = 이 지역이 화면에 꽉 차고, 옆으로 움직이지 않음
  // fully zoomed out the area fills the screen and cannot be dragged at all
  let HOME_Z = 10;
  function lockRegion() {
    map.setMaxBounds(null);
    map.options.minZoom = 0;
    const z = map.getBoundsZoom(CORE, false);
    HOME_Z = Math.floor(z * 4) / 4;
    map.setMinZoom(HOME_Z);
    const size = map.getSize();
    const c = map.project(CENTER, HOME_Z);
    const sw = map.unproject(c.add([-size.x / 2, size.y / 2]), HOME_Z);
    const ne = map.unproject(c.add([size.x / 2, -size.y / 2]), HOME_Z);
    map.setMaxBounds(L.latLngBounds(sw, ne));
  }
  lockRegion();
  map.setView(CENTER, HOME_Z, { animate: false });

  // 애플식 고무줄 바운스 · Apple-style rubber-band bounce at the zoom limits
  const mapEl = document.getElementById('map');
  let rubber = 0, rubberTimer = null;
  const SPRING = 'transform .55s cubic-bezier(.34,1.56,.64,1)';
  function stretch(dir, amount, origin) {
    // dir: -1 = 더 축소하려 함, +1 = 더 확대하려 함
    rubber = Math.min(1, rubber + amount);
    const k = 1 - Math.exp(-rubber * 2.2);          // 당길수록 덜 늘어남
    const scale = dir < 0 ? 1 - 0.09 * k : 1 + 0.07 * k;
    mapEl.style.transition = 'none';
    if (origin) mapEl.style.transformOrigin = `${origin.x}px ${origin.y}px`;
    mapEl.style.transform = `scale(${scale})`;
    clearTimeout(rubberTimer);
    rubberTimer = setTimeout(release, 140);
  }
  function release() {
    rubber = 0;
    mapEl.style.transition = SPRING;
    mapEl.style.transform = 'scale(1)';
  }
  const atMin = () => map.getZoom() <= map.getMinZoom() + 0.01;
  const atMax = () => map.getZoom() >= map.getMaxZoom() - 0.01;
  mapEl.addEventListener('wheel', e => {
    const out = e.deltaY > 0;
    if ((out && atMin()) || (!out && atMax())) {
      e.preventDefault(); e.stopPropagation();
      stretch(out ? -1 : 1, Math.min(0.35, Math.abs(e.deltaY) / 600), { x: e.clientX, y: e.clientY });
    }
  }, { capture: true, passive: false });
  // 두 손가락 핀치 · pinch on touch screens
  let pinch0 = 0;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  mapEl.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch0 = dist(e.touches); }, { passive: true });
  mapEl.addEventListener('touchmove', e => {
    if (e.touches.length !== 2 || !pinch0) return;
    const r = dist(e.touches) / pinch0;
    const mid = { x: (e.touches[0].clientX + e.touches[1].clientX) / 2, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 };
    if (r < 1 && atMin()) { rubber = 0; stretch(-1, (1 - r) * 1.5, mid); }
    else if (r > 1 && atMax()) { rubber = 0; stretch(1, (r - 1) * 1.5, mid); }
  }, { passive: true });
  mapEl.addEventListener('touchend', () => { pinch0 = 0; if (mapEl.style.transform && mapEl.style.transform !== 'scale(1)') release(); }, { passive: true });
  // 줌 버튼(−)을 끝에서 더 누를 때도 살짝 튕기기
  map.zoomControl.getContainer().addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a) return;
    if (a.classList.contains('leaflet-control-zoom-out') && atMin()) stretch(-1, 0.4);
    if (a.classList.contains('leaflet-control-zoom-in') && atMax()) stretch(1, 0.4);
  });

  // 움직이는 동안 무거운 효과 끄기 · drop heavy effects while the map moves
  let moveT;
  map.on('movestart zoomstart', () => { clearTimeout(moveT); document.body.classList.add('moving'); });
  map.on('moveend zoomend', () => { clearTimeout(moveT); moveT = setTimeout(() => document.body.classList.remove('moving'), 120); });

  const overview = (animate = true) => {
    if (animate) map.flyTo(CENTER, HOME_Z, { duration: 0.75, easeLinearity: 0.35 });
    else map.setView(CENTER, HOME_Z, { animate: false });
  };

  INST.forEach((inst, idx) => {
    const html = `<div class="pin ${inst.side}" data-key="${inst.key}">
        <div class="tag"><b>${esc(inst.name)}</b><small>${esc(inst.place.split(' · ')[0])}</small><span class="cnt zero">0</span></div>
        <div class="dot"></div></div>`;
    const m = L.marker(inst.ll, {
      icon: L.divIcon({ className: 'pin-wrap', html, iconSize: [0, 0] }),
      riseOnHover: true, keyboard: true, title: `${inst.name} · ${inst.ko}`
    }).addTo(map);
    m.on('click', () => open(inst.key));
    markers[inst.key] = m;
  });

  // 이름표가 왼쪽 위 안내 카드에 가려지면 점 아래로 내려요
  function dodge() {
    const c = $('.brand').getBoundingClientRect(); if (!c.width || innerWidth <= 720) return;
    INST.forEach(i => {
      const p = markers[i.key].getElement()?.querySelector('.pin'); if (!p) return; p.classList.remove('low');
      const r = p.querySelector('.tag').getBoundingClientRect(); p.classList.toggle('low', !document.body.classList.contains('open') && r.left < c.right + 6 && r.right > c.left && r.top < c.bottom + 6 && r.bottom > c.top);
    });
  }
  map.on('moveend zoomend', dodge); addEventListener('load', dodge); document.fonts?.ready.then(dodge);

  /* ── 하단 독 · Dock ───────────────────────────── */
  const dock = $('#dock');
  const renderDock = () => {
    const c = counts();
    dock.innerHTML =
      `<button class="chip ${current ? '' : 'on'}" data-k="">
         <b>전체 지도</b><small>Overview</small></button>` +
      INST.map(i => `<button class="chip ${current === i.key ? 'on' : ''}" data-k="${i.key}">
         <b>${esc(i.name)} <em>${c[i.key]}</em></b><small>${esc(i.ko)}</small></button>`).join('');
    INST.forEach(i => {
      const el = markers[i.key].getElement();
      if (!el) return;
      const cnt = el.querySelector('.cnt');
      cnt.textContent = c[i.key];
      cnt.classList.toggle('zero', c[i.key] === 0);
      el.querySelector('.pin').classList.toggle('active', current === i.key);
    });
    const tot = rows.length;
    $('#total').innerHTML = `<div class="n">${tot}</div><div class="l">등록된 질문 · Questions</div>`;
  };
  dock.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    b.dataset.k ? open(b.dataset.k) : close();
  });

  /* ── 데이터 · Data (Google Sheets JSONP) ───────── */
  const KEEP = 'qa_last_web';
  function load() {
    return new Promise((resolve, reject) => {
      const cb = '__q' + Date.now();
      const s = document.createElement('script');
      const t = setTimeout(() => { cleanup(); reject(new Error('timeout')); }, 15000);
      function cleanup() { clearTimeout(t); delete window[cb]; s.remove(); }
      window[cb] = (res) => { cleanup(); res && res.status === 'ok' ? resolve(res.table) : reject(new Error('sheet')); };
      s.onerror = () => { cleanup(); reject(new Error('network')); };
      s.src = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?gid=${SHEET_GID}&tqx=out:json;responseHandler:${cb}&_=${Date.now()}`;
      document.head.appendChild(s);
    });
  }

  function parse(table) {
    const labels = table.cols.map(c => (c.label || '').trim());
    const find = (...names) => labels.findIndex(l => names.some(n => l === n)) ;
    const ix = {
      no: find('번호'), who: find('작성자'), dept: find('부서'), inst: find('기관'), cat: find('분야'),
      ko: find('질문'), pri: find('우선순위'), en: find('질문_EN'), deptEn: find('부서_EN'),
    };
    const val = (r, i) => (i < 0 || !r.c[i]) ? '' : (r.c[i].f ?? r.c[i].v ?? '');
    return table.rows.map(r => {
      const ko = String(val(r, ix.ko)).trim();
      if (!ko) return null;
      const instRaw = String(val(r, ix.inst)).trim();
      // 여러 기관을 고른 경우(쉼표로 구분) 모두 반영 · multi-select: "Stanford, Google"
      const insts = INST.filter(i => i.match.test(instRaw)).map(i => i.key);
      const isCommon = COMMON.test(instRaw);
      const en = String(val(r, ix.en)).trim();
      return {
        no: Number(String(val(r, ix.no)).replace(/[^\d.]/g, '')) || 0,
        who: String(val(r, ix.who)).trim(), dept: String(val(r, ix.dept)).trim(), deptEn: String(val(r, ix.deptEn)).trim(),
        insts, inst: isCommon ? 'common' : (insts[0] || 'none'), instRaw,
        cat: String(val(r, ix.cat)).trim(), pri: String(val(r, ix.pri)).trim(),
        ko: stripNo(ko), en: /^#|loading/i.test(en) ? '' : stripNo(en),
        id: `${val(r, ix.no)}|${ko.slice(0, 40)}`,
      };
    }).filter(Boolean);
  }

  const counts = () => {
    const c = Object.fromEntries(INST.map(i => [i.key, 0]));
    rows.forEach(r => { if (r.inst !== 'common') r.insts.forEach(k => { if (c[k] !== undefined) c[k]++; }); });
    c.common = rows.filter(r => r.inst === 'common').length;
    return c;
  };

  async function refresh() {
    const live = $('#live');
    try {
      const table = await load();
      const next = parse(table);
      try { if (next.length) localStorage.setItem(KEEP, JSON.stringify(next)); } catch (e) {}
      const fresh = next.filter(r => !seen.has(r.id));
      rows = next;
      if (!firstLoad && fresh.length) toast(`새 질문 ${fresh.length}개가 올라왔어요 ✨ · ${fresh.length} new question${fresh.length > 1 ? 's' : ''}`);
      renderDock();
      if (current) renderList(firstLoad ? null : new Set(fresh.map(f => f.id)), !firstLoad);
      fresh.forEach(f => seen.add(f.id));
      const now = new Date();
      const hm = now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      live.classList.remove('err');
      $('#liveText').textContent = `실시간 연동 · Live sync  ${hm}`;
      firstLoad = false;
    } catch (e) {
      live.classList.add('err');
      $('#liveText').textContent = '시트 연결을 다시 시도하는 중 · Reconnecting…';
      // 인터넷이 없을 때는 이 기기에 저장해 둔 질문을 보여 줘요
      if (!rows.length) { try { const old = JSON.parse(localStorage.getItem(KEEP) || '[]'); if (old.length) { rows = old; old.forEach(f => seen.add(f.id)); firstLoad = false; renderDock(); if (current) renderList(); } } catch (e2) {} }
      if (rows.length && !navigator.onLine) $('#liveText').textContent = '인터넷이 없어서 저장해 둔 질문이에요 · Offline';
    }
  }

  /* ── 패널 · Panel ─────────────────────────────── */
  const body = document.body;
  function open(key) {
    const inst = INST.find(i => i.key === key); if (!inst) return;
    const same = current === key;
    current = key; filter = 'all';
    body.classList.add('open');
    $('#panel').setAttribute('aria-hidden', 'false');
    renderDock();
    if (!same) {
      flyTo(inst);
      // 지도가 당겨진 뒤 질문이 올라오도록 · questions rise after the fly-in
      $('#qList').innerHTML = '';
      let done = false;
      const go = () => { if (done) return; done = true; map.off('moveend', go); current === key && renderList(); };
      map.once('moveend', go);
      setTimeout(go, 1100);
    }
    renderHead(inst);
  }
  function close() {
    current = null;
    body.classList.remove('open');
    $('#panel').setAttribute('aria-hidden', 'true');
    renderDock();
    overview(true);
  }
  function step(d) {
    const i = INST.findIndex(x => x.key === current);
    open(INST[(i + d + INST.length) % INST.length].key);
  }

  function flyTo(inst) {
    const zoom = Math.min(HOME_Z + 2, 13);
    const H = map.getSize().y;
    const panelH = $('#panel').offsetHeight || H * 0.7;
    const targetY = Math.max(90, (H - panelH) * 0.62);     // 핀이 패널 위쪽에 보이도록
    const p = map.project(inst.ll, zoom);
    const center = map.unproject(p.add([0, H / 2 - targetY]), zoom);
    map.flyTo(center, zoom, { duration: 0.85, easeLinearity: 0.35 });
  }

  function listFor(key) {
    return rows.filter(r => r.inst === 'common' || r.insts.includes(key))
      .sort((a, b) => (pr(a.pri) - pr(b.pri)) || ((a.inst === 'common') - (b.inst === 'common')) || (a.no - b.no));
  }
  const pr = (p) => { const m = String(p).match(/\d/); return m ? +m[0] : 9; };

  function renderHead(inst) {
    const list = listFor(inst.key);
    const common = list.filter(r => r.inst === 'common').length;
    $('#pKicker').textContent = inst.place;
    $('#pTitle').innerHTML = `${esc(inst.name)}<span>${esc(inst.ko)}</span>`;
    $('#pMeta').innerHTML = `<span class="m-ko">${esc(inst.ko)} · </span>질문 ${list.length}개${common ? ` (공통 ${common}개 포함)` : ''}<span class="m-en"> · ${list.length} question${list.length === 1 ? '' : 's'}${common ? ` incl. ${common} common` : ''}</span>`;
    const cats = [...new Set(list.map(r => r.cat).filter(Boolean))];
    const order = ['교육', '행정', '재정', '예산'];
    cats.sort((a, b) => (order.indexOf(a) + 1 || 9) - (order.indexOf(b) + 1 || 9));
    $('#filters').innerHTML = [['all', '전체', 'All']].concat(cats.map(c => [c, c, CAT[c]?.en || '']))
      .map(([k, ko, en]) => {
        const n = k === 'all' ? list.length : list.filter(r => r.cat === k).length;
        return `<button role="tab" class="${filter === k ? 'on' : ''}" data-f="${esc(k)}">${esc(ko)} ${en ? `<small>${esc(en)}</small>` : ''} · ${n}</button>`;
      }).join('');
  }
  $('#filters').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    filter = b.dataset.f; renderHead(INST.find(i => i.key === current)); renderList();
  });

  function renderList(freshIds = null, keepScroll = false) {
    const inst = INST.find(i => i.key === current); if (!inst) return;
    renderHead(inst);
    const box = $('#qList');
    const scroll = box.scrollTop;
    const list = listFor(current).filter(r => filter === 'all' || r.cat === filter);
    if (!list.length) {
      box.innerHTML = `<div class="empty"><div class="big">📝</div>
        <p>아직 ${esc(inst.ko)}에 드릴 질문이 없어요</p>
        <small>No questions for ${esc(inst.name)} yet — they will appear here as soon as they are added to the sheet.</small></div>`;
      return;
    }
    box.innerHTML = list.map((r, i) => {
      const c = CAT[r.cat];
      const tags = [
        r.cat ? `<span class="t ${c ? c.cls : 'etc'}">${esc(r.cat)}${c ? ' · ' + c.en : ''}</span>` : '',
        r.pri ? `<span class="t pri">${esc(r.pri)} · Priority ${pr(r.pri) < 9 ? pr(r.pri) : ''}</span>` : '',
        r.inst === 'common' ? `<span class="t com">전 기관 공통 · All institutions</span>` : '',
        r.inst !== 'common' && r.insts.length > 1 ? `<span class="t com">${r.insts.length}개 기관 공통 · ${r.insts.length} institutions</span>` : '',
      ].join('');
      const by = [r.who, r.dept].filter(Boolean).join(' · ');
      return `<article class="q ${pr(r.pri) === 1 ? 'p1' : ''}" data-id="${esc(r.id)}">
        <div class="no">${i + 1}</div>
        <div>
          <div class="q-tags">${tags}</div>
          <p class="ko" lang="ko">${esc(r.ko)}</p>
          <p class="en ${r.en ? '' : 'wait'}" lang="en">${r.en ? esc(r.en) : 'Translating… (영어 번역을 준비하고 있어요)'}</p>
          ${by ? `<div class="by">작성 <b>${esc(by)}</b>${r.deptEn ? ` · ${esc(r.deptEn)}` : ''}</div>` : ''}
        </div></article>`;
    }).join('');
    const cards = [...box.children];
    if (freshIds) {
      cards.forEach(el => { el.classList.add('in'); if (!freshIds.has(el.dataset.id)) el.style.animationDuration = '0s'; });
      if (keepScroll) box.scrollTop = scroll;
    } else {
      box.scrollTop = 0;
      cards.forEach((el, i) => setTimeout(() => el.classList.add('in'), 45 * i));
    }
  }

  $('#closeBtn').onclick = close;
  $('#prevBtn').onclick = () => step(-1);
  $('#nextBtn').onclick = () => step(1);
  addEventListener('keydown', e => {
    // 질문 지도 화면에서만, 그리고 글자를 적고 있지 않을 때만
    if ((window.QMODE && QMODE.get() !== 'questions') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && current) close();
    if (e.key === 'ArrowRight') current ? step(1) : open(INST[0].key);
    if (e.key === 'ArrowLeft') current ? step(-1) : open(INST[INST.length - 1].key);
  });

  let tt;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), 4200);
  }

  // 일정 화면에서 쓰도록 공개 · shared with schedule.js
  window.QMAP = {
    map, satLayers: [satImg, satLbl], markers, close, overview, CENTER, lockRegion,
    homeZoom: () => HOME_Z, isOpen: () => !!current
  };

  addEventListener('qmap:redraw', () => renderDock());

  // 시작 · Start
  refresh();
  setInterval(refresh, REFRESH_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => {
    if (document.body.classList.contains('mode-schedule')) return dispatchEvent(new Event('qmap:resized'));   // 일정 지도는 범위가 달라서 따로 맞춰요
    lockRegion(); if (!current) overview(false);
  }, 150); });
})();
