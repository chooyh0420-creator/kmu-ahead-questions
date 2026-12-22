/* 짐 체크리스트 · 캐리어에 담긴 공통 짐 + 사람별 개인 짐칸 (체크 상태는 이름별로 시트에 저장) */
(() => {
  'use strict';
  const S = window.QSHARE, esc = S.esc, $ = (s) => document.querySelector(s);
  const POLL_MS = 30000;

  // [id, 이름, 메모]  ※ id는 바꾸지 마세요 (체크 기록이 id로 저장돼요)
  const COMMON = [
    { id: 'doc', ico: '📄', t: '서류 · 결제', items: [
      ['passport', '여권', '유효기간을 꼭 확인하세요'],
      ['esta', 'ESTA 승인 확인', '승인 화면을 캡처해 두면 편해요'],
      ['ticket', '항공권 e-티켓 (왕복)', '캡처해 두고, 인쇄본도 있으면 든든해요'],
      ['hotel', '숙소 예약 확인서', 'DoubleTree by Hilton'],
      ['insure', '여행자보험 증서', '보험사 긴급 연락처도 함께'],
      ['card', '해외 결제되는 카드', '1~2장은 짐을 나눠서 보관'],
      ['cash', '현금 (달러 소액)', '팁으로 쓸 1달러·5달러 지폐가 있으면 편해요'],
      ['order', '출장 관련 서류', '출장명령서, 초청 메일 등 (학교 안내에 따라)'],
      ['namecard', '명함 · 소개 자료', '방문 기관에 드릴 용도'],
      ['idl', '국제운전면허증 + 국내 면허증', '현지에서 운전하는 분만']
    ] },
    { id: 'elec', ico: '🔌', t: '전자기기', items: [
      ['phone', '스마트폰 + 충전기', ''],
      ['laptop', '노트북 + 충전기', ''],
      ['bank', '보조배터리', '기내에 들고 타야 해요 (위탁 수하물에는 넣지 마세요)'],
      ['adapter', '멀티 어댑터 (미국 A·B형)', '미국은 120V에 플러그 모양이 달라요. 충전기에 100–240V 표기가 있는지 확인하세요'],
      ['tap', '멀티탭 · USB 충전기', '호텔 콘센트가 모자랄 때'],
      ['cable', '충전 케이블 여분', ''],
      ['ear', '이어폰', '비행기에서도 유용해요'],
      ['sim', '로밍 · eSIM · 포켓 와이파이', '출발 전에 미리 개통·설치']
    ] },
    { id: 'cloth', ico: '🧥', t: '옷 · 신발', note: '1월 샌프란시스코는 낮 14℃, 아침저녁 8℃ 안팎이고 비가 자주 오는 계절이에요. 겹쳐 입는 게 좋아요.', items: [
      ['jacket', '방수 되는 겉옷', '바람막이나 가벼운 패딩'],
      ['layer', '겹쳐 입을 옷', '니트, 후드티 등'],
      ['biz', '방문 기관용 단정한 옷', '비즈니스 캐주얼'],
      ['shoes', '오래 걸어도 편한 신발', '방문지마다 많이 걸어요'],
      ['umb', '접이식 우산', ''],
      ['under', '속옷 · 양말', '9박 + 여분'],
      ['sleep', '잠옷 · 슬리퍼', ''],
      ['scarf', '얇은 목도리 · 모자', '바닷바람이 찰 때']
    ] },
    { id: 'hyg', ico: '🧴', t: '세면 · 위생', note: '기내에 들고 타는 액체류는 100ml 이하 용기에 담아 투명 지퍼백에 넣어야 해요.', items: [
      ['tooth', '칫솔 · 치약', '호텔에 없는 경우가 많아요'],
      ['skin', '스킨케어 · 화장품', ''],
      ['shave', '면도기', ''],
      ['sun', '선크림 · 립밤 · 핸드크림', ''],
      ['mask', '마스크 · 손 소독제', '']
    ] },
    { id: 'med', ico: '💊', t: '약 · 건강', items: [
      ['kit', '상비약', '감기약, 소화제, 진통제, 밴드'],
      ['rx', '개인 처방약', '원래 용기 그대로, 영문 약 이름 메모를 함께'],
      ['eye', '안경 · 렌즈 · 렌즈액', '']
    ] },
    { id: 'work', ico: '💼', t: '현지 · 업무', items: [
      ['note', '메모장 · 필기구', '방문 기관 인터뷰 기록용'],
      ['gift', '방문 기관 답례품', '작은 한국 기념품'],
      ['bottle', '텀블러', ''],
      ['bag', '접이식 장바구니', '캘리포니아 마트는 봉투가 유료인 곳이 많아요'],
      ['day', '가벼운 보조 가방', '하루 일정용'],
      ['offmap', '구글맵 오프라인 지도', '신호가 약한 곳 대비'],
      ['ride', '우버·리프트 앱 설치', '결제 카드도 미리 등록'],
      ['site', '이 사이트를 홈 화면에 추가', '질문과 일정을 바로 열 수 있어요']
    ] },
    { id: 'last', ico: '✅', t: '출국 전 마지막 점검', items: [
      ['l-weight', '캐리어 무게 확인', '항공사 무료 수하물 한도는 항공사에서 확인'],
      ['l-carry', '보조배터리 · 노트북 · 귀중품은 기내 가방에', ''],
      ['l-liquid', '액체류 100ml 이하 + 투명 지퍼백', ''],
      ['l-tag', '캐리어 이름표 붙이기', ''],
      ['l-checkin', '온라인 체크인 · 좌석 지정', ''],
      ['l-home', '집 단속', '가스, 전기, 창문']
    ] }
  ];
  const ALL_IDS = COMMON.flatMap(c => c.items.map(i => i[0]));
  const QUICK = ['개인 약', '안경 · 렌즈', '화장품', '면도기', '운동복', '슬리퍼', '간식', '목베개', '태블릿', '카메라', '선물'];

  /* ── 상태 ── */
  let mine = { c: [], p: [] }, others = {}, built = false, timer = null, saveT = null, lastEdit = 0;
  const key = () => 'qa_pack_' + S.getName();
  const norm = (d) => ({ c: Array.isArray(d && d.c) ? d.c.filter(x => ALL_IDS.includes(x)) : [], p: Array.isArray(d && d.p) ? d.p.filter(x => x && x.t).map(x => ({ t: String(x.t).slice(0, 40), d: x.d ? 1 : 0 })).slice(0, 60) : [] });
  const loadLocal = () => { try { return norm(JSON.parse(S.store.get(key()) || '{}')); } catch (e) { return norm({}); } };
  const union = (a, b) => ({ c: [...new Set([...a.c, ...b.c])], p: [...a.p, ...b.p.filter(x => !a.p.some(y => y.t === x.t))] });

  // 아직 시트에 못 올린 내용이 있는지 이름별로 기억해요 → 인터넷이 끊긴 동안 체크한 것도 잃어버리지 않아요
  const dkey = (n) => 'qa_pack_dirty_' + n, isDirty = () => !!S.getName() && S.store.get(dkey(S.getName())) === '1';
  let told = false;
  function persist() {
    lastEdit = Date.now();
    S.store.set(key(), JSON.stringify(mine));
    if (!S.getName()) return;
    S.store.set(dkey(S.getName()), '1');
    clearTimeout(saveT); saveT = setTimeout(push, 1200);
  }
  async function push() {
    const n = S.getName(), sent = JSON.stringify(mine); saveT = null; if (!n) return;
    const r = await S.call({ action: 'pack', name: n, data: JSON.parse(sent) }, 40000);
    if (r && r.ok) { if (S.store.get('qa_pack_' + n) === sent) S.store.set(dkey(n), ''); told = false; }
    else if (!told) { told = true; S.toast('지금은 이 기기에만 저장했어요. 인터넷이 연결되면 자동으로 올릴게요'); }
  }

  async function refresh() {
    const rows = await S.read(S.TAB.pack);
    S.live($('#kLive'), rows); if (!rows) return;
    const o = {}; const me = S.getName();
    rows.forEach(r => { if (!r[0]) return; let d; try { d = norm(JSON.parse(r[1] || '{}')); } catch (e) { return; } o[r[0]] = { d, at: r[2] || '' }; });
    others = Object.fromEntries(Object.entries(o).filter(([n]) => n !== me));
    if (rows.stale) return paintOthers();
    if (isDirty()) { if (!saveT && Date.now() - lastEdit > 5000) push(); }      // 못 올린 내용이 있으면 덮어쓰지 않고 다시 올려요
    else if (me && o[me] && !saveT && Date.now() - lastEdit > 10000) {
      const sj = JSON.stringify(o[me].d);
      if (sj !== JSON.stringify(mine)) { mine = o[me].d; S.store.set(key(), JSON.stringify(mine)); paintMine(); }
    }
    paintOthers();
  }

  /* ── 그리기 ── */
  const bar = (a, b) => `${a}/${b}`;
  function catHtml(c, open) {
    const done = c.items.filter(i => mine.c.includes(i[0])).length;
    return `<details class="cat" data-cat="${c.id}" ${open ? 'open' : ''}>
      <summary><span class="ci">${c.ico}</span><b>${esc(c.t)}</b><em data-cnt>${bar(done, c.items.length)}</em></summary>
      ${c.note ? `<p class="cnote">${esc(c.note)}</p>` : ''}
      <ul>${c.items.map(i => `<li><label class="it${mine.c.includes(i[0]) ? ' on' : ''}"><input type="checkbox" data-c="${i[0]}" ${mine.c.includes(i[0]) ? 'checked' : ''}><span class="bx"></span><span class="tx">${esc(i[1])}${i[2] ? `<small>${esc(i[2])}</small>` : ''}</span></label></li>`).join('')}</ul>
    </details>`;
  }
  function paintCommon() {
    document.querySelectorAll('.cat').forEach(d => {
      const c = COMMON.find(x => x.id === d.dataset.cat); let n = 0;
      d.querySelectorAll('input[data-c]').forEach(i => { const on = mine.c.includes(i.dataset.c); i.checked = on; i.closest('.it').classList.toggle('on', on); if (on) n++; });
      d.querySelector('[data-cnt]').textContent = bar(n, c.items.length); d.classList.toggle('full', n === c.items.length);
    });
    paintProgress();
  }
  function paintProgress() {
    const a = mine.c.length, b = ALL_IDS.length, pd = mine.p.filter(x => x.d).length, pt = mine.p.length;
    const pct = Math.round(a / b * 100);
    const ring = $('#kRing'); if (ring) { ring.style.setProperty('--p', pct); ring.querySelector('b').textContent = pct + '%'; }
    const sum = $('#kSum'); if (sum) sum.innerHTML = `공통 <b>${a}</b> / ${b}` + (S.getName() ? ` · 내 짐칸 <b>${pd}</b> / ${pt}` : '');
    const msg = $('#kMsg'); if (msg) msg.textContent = pct === 100 && (!pt || pd === pt) ? '다 쌌어요! 즐거운 여행 되세요 ✈️' : pct >= 70 ? '거의 다 왔어요!' : pct > 0 ? '하나씩 챙겨 봐요' : '체크하면서 캐리어를 채워 보세요';
    const nm = $('#kTagName'); if (nm) nm.textContent = S.getName() || '이름 미정';
  }
  function paintMine() {
    paintCommon();
    const n = S.getName(), box = $('#kMine');
    if (!n) {
      box.innerHTML = `<div class="me-empty"><p>이름을 적으면 <b>나만의 짐칸</b>이 생겨요.<br>다른 기기에서도 이어서 볼 수 있어요.</p><button type="button" data-name class="btn-main">이름 정하고 시작하기</button></div>`;
      paintProgress(); return;
    }
    const done = mine.p.filter(x => x.d).length;
    // 적고 있던 글과 커서는 다시 그려도 그대로 두기
    const was = box.querySelector('[data-padd] input'), typing = was && { v: was.value, f: document.activeElement === was };
    box.innerHTML = `
      <div class="mine-hd"><h4>🎒 ${esc(n)}님의 짐칸</h4><em>${bar(done, mine.p.length)}</em><button type="button" class="lnk" data-name>이름 바꾸기</button></div>
      <ul class="plist">${mine.p.map((x, i) => `<li><label class="it${x.d ? ' on' : ''}"><input type="checkbox" data-p="${i}" ${x.d ? 'checked' : ''}><span class="bx"></span><span class="tx">${esc(x.t)}</span></label><button type="button" class="del" data-del="${i}" aria-label="삭제">✕</button></li>`).join('') || '<li class="empty">아직 비어 있어요. 아래에 챙길 것을 적어 보세요</li>'}</ul>
      <form class="padd" data-padd><input type="text" maxlength="40" placeholder="내 짐 추가 (예: 개인 약)" aria-label="내 짐 추가" autocomplete="off"><button type="submit">추가</button></form>
      <div class="quick">${QUICK.filter(q => !mine.p.some(x => x.t === q)).map(q => `<button type="button" data-q="${esc(q)}">＋ ${esc(q)}</button>`).join('')}</div>`;
    if (typing) { const i = box.querySelector('[data-padd] input'); i.value = typing.v; if (typing.f) i.focus({ preventScroll: true }); }
    paintProgress();
  }
  // 이름 카드를 눌러 그 사람의 짐칸 열기 → 바로 적을 수 있게
  function openAs(n) {
    S.setName(n); paintOthers();
    const box = $('#kMine');
    box.querySelector('[data-padd] input')?.focus({ preventScroll: true });
    box.closest('.mine').scrollIntoView({ behavior: 'smooth', block: 'center' });
    S.toast(`${n}님의 짐칸을 열었어요. 바로 적어 보세요 🎒`);
  }
  function paintOthers() {
    const box = $('#kOthers'); if (!box) return;
    const me = S.getName(), open = new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.n));
    const list = Object.entries(others).filter(([n]) => n !== me).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at)));
    if (!list.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<h4>👥 ${me ? '다른 분들의 짐칸 <small>누르면 볼 수 있어요</small>' : '저장된 짐칸 <small>내 이름을 누르면 바로 이어서 적을 수 있어요</small>'}</h4><div class="ogrid">${list.map(([n, o]) => {
      const a = o.d.c.length, b = ALL_IDS.length, pd = o.d.p.filter(x => x.d).length;
      const top = `<b>${esc(n)}</b><span>공통 ${a}/${b}${o.d.p.length ? ` · 개인 ${pd}/${o.d.p.length}` : ''}</span><i style="--p:${Math.round(a / b * 100)}%"></i>`;
      if (!me) return `<button type="button" class="ocard pick" data-as="${esc(n)}">${top}<em>✏️ 이어서 적기</em></button>`;
      return `<details class="ocard" data-n="${esc(n)}" ${open.has(n) ? 'open' : ''}><summary>${top}</summary>
        ${o.d.p.length ? `<ul>${o.d.p.map(x => `<li class="${x.d ? 'on' : ''}">${x.d ? '✔' : '○'} ${esc(x.t)}</li>`).join('')}</ul>` : '<p class="empty">개인 짐을 아직 적지 않았어요</p>'}
        <button type="button" class="oas" data-as="${esc(n)}">✏️ ${esc(n)}님으로 이어서 적기</button></details>`;
    }).join('')}</div>`;
  }

  function build() {
    mine = loadLocal();
    const root = $('#pack');
    root.innerHTML = `
      <div class="pack-wrap">
        <header class="pack-top">
          <div class="brand-kicker">KMU AHEAD 2027 · 체크리스트</div>
          <h1>캐리어 싸기 <span>Packing checklist</span></h1>
          <p class="feed-sub">공통 짐은 모두 같은 목록이고, 체크는 <b>사람마다 따로</b> 저장돼요. 아래 개인 짐칸에는 내가 챙길 것을 직접 적을 수 있어요.</p>
          <div class="feed-meta"><div class="live"><i></i><b id="kLive">불러오는 중 · Loading</b></div><button class="me-chip" id="kMe" type="button"></button></div>
        </header>
        <div class="case">
          <div class="handle"><i></i></div>
          <div class="ctag"><span class="hole"></span><div><small>KMU AHEAD 2027 ✈ SFO</small><b id="kTagName"></b></div></div>
          <div class="shell">
            <span class="latch l"></span><span class="latch r"></span>
            <span class="stk s1">✈️</span><span class="stk s2">🌉</span><span class="stk s3">📸</span><span class="stk s4">☕</span>
            <div class="lid">
              <div class="ring" id="kRing"><b>0%</b></div>
              <div class="lid-tx"><h2>2027. 1. 19. ~ 1. 30.</h2><p id="kSum"></p><p class="lid-msg" id="kMsg"></p></div>
            </div>
            <div class="lining">
              <section class="sec"><h3>🧳 공통 짐 <small>모두가 챙겨요</small></h3>
                <div id="kCats">${COMMON.map((c, i) => catHtml(c, i === 0 || window.innerWidth > 900)).join('')}</div>
                <button type="button" class="lnk reset" data-reset>공통 체크 모두 해제</button>
              </section>
              <section class="sec mine"><h3>🎒 개인 짐칸 <small>내가 직접 적어요</small></h3><div id="kMine"></div><div id="kOthers"></div></section>
            </div>
          </div>
          <div class="wheels"><i></i><i></i></div>
        </div>
        <p class="feed-foot">체크 상태는 이름과 함께 시트에 저장돼요. 이름 없이 체크하면 이 기기에만 저장돼요.</p>
      </div>`;
    paintMine(); paintMe(); paintOthers();

    root.addEventListener('change', (e) => {
      const c = e.target.closest('[data-c]'); const p = e.target.closest('[data-p]');
      if (c) { const id = c.dataset.c; mine.c = c.checked ? [...new Set([...mine.c, id])] : mine.c.filter(x => x !== id); paintCommon(); persist(); }
      else if (p) { const i = +p.dataset.p; if (mine.p[i]) { mine.p[i].d = p.checked ? 1 : 0; paintMine(); persist(); } }
    });
    root.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('[data-name]') || t.closest('#kMe')) return S.askName();
      const as = t.closest('[data-as]'); if (as) return openAs(as.dataset.as);
      const del = t.closest('[data-del]'); if (del) { mine.p.splice(+del.dataset.del, 1); paintMine(); persist(); return; }
      const q = t.closest('[data-q]'); if (q) { addItem(q.dataset.q); return; }
      if (t.closest('[data-reset]')) { if (confirm('공통 체크를 모두 해제할까요?')) { mine.c = []; paintCommon(); persist(); } }
    });
    root.addEventListener('submit', (e) => { const f = e.target.closest('[data-padd]'); if (!f) return; e.preventDefault(); const i = f.querySelector('input'); if (addItem(i.value)) { i.value = ''; root.querySelector('[data-padd] input')?.focus(); } });
    S.onName(onNameChange);
  }
  function addItem(txt) {
    const t = String(txt || '').trim().slice(0, 40); if (!t) return false;
    if (mine.p.some(x => x.t === t)) { S.toast('이미 있어요'); return false; }
    mine.p.push({ t, d: 0 }); paintMine(); persist();
    const inp = document.querySelector('[data-padd] input'); if (inp) inp.focus();
    return true;
  }
  function paintMe() {
    const n = S.getName(), b = $('#kMe'); if (!b) return;
    b.innerHTML = n ? `<span>나</span><b>${esc(n)}</b><i>✎</i>` : '<span>이름 정하기</span><i>✎</i>';
  }
  let prevName = S.getName();
  async function onNameChange(n) {
    const wasAnon = !prevName; prevName = n; paintMe();
    const local = loadLocal();
    let anon = null;
    if (wasAnon && n) { /* 이름 없이 체크해 둔 것을 새 이름으로 이어받기 */ try { anon = norm(JSON.parse(S.store.get('qa_pack_') || '{}')); } catch (e) {} if (anon && !anon.c.length && !anon.p.length) anon = null; }
    mine = anon ? union(local, anon) : local;
    paintMine(); paintOthers();
    if (!n) return refresh();
    const rows = await S.read(S.TAB.pack);
    if (S.getName() !== n) return;      // 그사이 이름을 또 바꿨으면 그만
    const r = rows && !rows.stale && rows.find(x => x[0] === n);
    // 시트에 있는 내용이 기준이에요. 이 기기에서 못 올린 것이나 이름 없이 체크한 것이 있을 때만 합쳐요 (예전 기록 때문에 지운 짐이 되살아나지 않게)
    let up = !!anon || isDirty();
    if (r) { try { const sv = norm(JSON.parse(r[1] || '{}')); mine = up ? union(sv, mine) : sv; } catch (e) {} } else if (rows && !rows.stale && (mine.c.length || mine.p.length)) up = true;
    if (anon) S.store.set('qa_pack_', '');
    S.store.set(key(), JSON.stringify(mine)); paintMine(); if (up) persist();
    refresh();
  }

  function enter() {
    document.body.classList.add('mode-packing');
    if (!built) { build(); built = true; }
    $('#pack').scrollTop = 0;
    refresh(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
  }
  addEventListener('online', () => { if (isDirty()) push(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && saveT && S.getName()) S.beacon({ action: 'pack', name: S.getName(), data: mine }); });
  function exit() { document.body.classList.remove('mode-packing'); clearInterval(timer); }
  window.QPACK = { enter, exit };
})();
