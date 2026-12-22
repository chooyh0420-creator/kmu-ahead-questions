(() => {
  'use strict';
  /* ── 설정 · Config ─────────────────────────────── */
  const SHEET_ID = '1PwcnxWwf6DCnAaDzhMqLhebVmp-qepsUyfjW_r1KV1c';
  const MEET_GID = '1508476224';           // 「회의내용」 탭
  const SAVE_URL = 'https://script.google.com/macros/s/AKfycbw1rWoRfCSISmSWSCn0eiF7guFd5La7dC_LnWzje73ynuQufL5lyTUyYqcN6SBGT4SQ/exec';         // 시트 저장 프로그램(Apps Script) 주소
  const REFRESH_MS = 60000;

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const W_KO = ['일', '월', '화', '수', '목', '금', '토'], W_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  let rows = [], sel = null, lang = innerWidth > 1100 ? 'both' : 'ko', timer = null, loaded = false;

  /* ── 시트 읽기 · read the sheet (JSONP) ─────────── */
  function load() {
    return new Promise((resolve, reject) => {
      const cb = '__m' + Date.now();
      const s = document.createElement('script');
      const t = setTimeout(() => { done(); reject(new Error('timeout')); }, 15000);
      function done() { clearTimeout(t); delete window[cb]; s.remove(); }
      window[cb] = (res) => { done(); res && res.status === 'ok' ? resolve(res.table) : reject(new Error('sheet')); };
      s.onerror = () => { done(); reject(new Error('network')); };
      s.src = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?gid=${MEET_GID}&tqx=out:json;responseHandler:${cb}&_=${Date.now()}`;
      document.head.appendChild(s);
    });
  }
  // 날짜·시간 칸이 날짜/시간 형식으로 바뀌어도 읽기 · accept text or real date/time cells
  const gdate = (v) => { const m = /^Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+))?/.exec(v || ''); return m ? m.slice(1).map(x => x === undefined ? 0 : +x) : null; };
  function cellDate(c) {
    if (!c) return '';
    const d = gdate(c.v); if (d) return `${d[0]}-${String(d[1] + 1).padStart(2, '0')}-${String(d[2]).padStart(2, '0')}`;
    const m = String(c.f ?? c.v ?? '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
    return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : String(c.f ?? c.v ?? '').trim();
  }
  function cellTime(c) {
    if (!c) return '';
    const d = gdate(c.v); if (d && d.length > 3) return `${String(d[3]).padStart(2, '0')}:${String(d[4]).padStart(2, '0')}`;
    const s = String(c.f ?? c.v ?? '').trim();
    const m = s.match(/(오후|PM|pm)?\s*(\d{1,2}):(\d{2})/);
    if (!m) return s;
    let h = +m[2]; if (m[1] && h < 12) h += 12;
    return `${String(h).padStart(2, '0')}:${m[3]}`;
  }
  function parse(table) {
    const L = table.cols.map(c => (c.label || '').trim());
    const ix = (...n) => L.findIndex(l => n.some(x => l.startsWith(x)));
    const I = { no: ix('번호'), date: ix('날짜'), s: ix('시작'), e: ix('종료'), title: ix('제목'), ko: ix('요약'), en: ix('영문'), memo: ix('비고') };
    const txt = (r, i) => (i < 0 || !r.c[i]) ? '' : String(r.c[i].f ?? r.c[i].v ?? '').trim();
    return table.rows.map((r, k) => {
      const ko = txt(r, I.ko); if (!ko) return null;
      const title = txt(r, I.title) || (ko.match(/^#+\s*(.+)$/m) || [, '회의'])[1];
      return {
        id: `${txt(r, I.no)}|${title}`, no: txt(r, I.no), date: cellDate(r.c[I.date]),
        s: cellTime(r.c[I.s]), e: cellTime(r.c[I.e]), title, ko, en: /^#|loading|로드/i.test(txt(r, I.en)) && !/^#+\s/.test(txt(r, I.en)) ? '' : txt(r, I.en),
        memo: txt(r, I.memo), k,
      };
    }).filter(Boolean).sort((a, b) => (a.date + a.s).localeCompare(b.date + b.s));
  }

  /* ── 마크다운 보여주기 · tiny markdown renderer ─── */
  function inline(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  function render(md, skipTitle) {
    const lines = String(md).replace(/\r/g, '').split('\n');
    let out = '', stack = [];
    const lvs = lines.map(l => (/^\s*(#{1,6})\s+/.exec(l) || [])[1]).filter(Boolean).map(x => x.length);
    const top = lvs.length ? Math.min(...lvs) : 1;
    const sec = lvs.filter(v => v > top).length ? Math.min(...lvs.filter(v => v > top)) : top;
    const closeTo = (d) => { while (stack.length > d) out += `</li></${stack.pop()}>`; };
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i], line = raw.trimEnd();
      if (!line.trim()) { closeTo(0); continue; }
      let m;
      if ((m = /^\s*(#{1,6})\s+(.*)$/.exec(line))) {
        closeTo(0);
        const lv = m[1].length;
        if (skipTitle && lv === top && lvs.filter(v => v === top).length === 1) continue;   // 맨 위 제목은 위에 이미 보여줌
        const tag = lv <= sec ? 'h3' : 'h4';
        out += `<${tag}>${inline(m[2])}</${tag}>`; continue;
      }
      if ((m = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/.exec(line))) {
        const depth = Math.floor(m[1].replace(/\t/g, '  ').length / 2) + 1;
        const type = /\d/.test(m[2]) ? 'ol' : 'ul';
        if (stack.length < depth) { while (stack.length < depth) { out += `<${type}><li>`; stack.push(type); } }
        else { closeTo(depth); out += '</li><li>'; }
        out += inline(m[3]); continue;
      }
      closeTo(0);
      const next = (lines[i + 1] || '').trim();
      // 짧은 줄 + 다음 줄이 목록이면 소제목으로 · short line before a list = sub-heading
      if (line.length <= 40 && /^([-*•]|\d+[.)])\s/.test(next) && !/[.:。]$/.test(line)) out += `<h5>${inline(line.trim())}</h5>`;
      else out += `<p>${inline(line.trim())}</p>`;
    }
    closeTo(0);
    return out;
  }

  /* ── 화면 · UI ───────────────────────────────── */
  const listEl = $('#mList'), docEl = $('#mDoc');
  const fmtDate = (d) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); if (!m) return { ko: d, en: d };
    const dt = new Date(+m[1], +m[2] - 1, +m[3]);
    return { ko: `${+m[1]}. ${+m[2]}. ${+m[3]}.(${W_KO[dt.getDay()]})`, en: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ` (${W_EN[dt.getDay()]})` };
  };
  const dur = (s, e) => {
    const a = /^(\d{2}):(\d{2})$/.exec(s), b = /^(\d{2}):(\d{2})$/.exec(e); if (!a || !b) return null;
    const m = (+b[1] * 60 + +b[2]) - (+a[1] * 60 + +a[2]); if (m <= 0) return null;
    return { ko: m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}` : `${m}분`, en: m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min` };
  };

  // 통역 메뉴에서 저장한 현장 자막([현장] …)은 회의 차수에 넣지 않아요
  const isField = (r) => /^\[현장\]/.test(r.title);
  const numOf = (r) => isField(r) ? 0 : rows.filter(x => !isField(x)).indexOf(r) + 1;
  function renderList() {
    if (!rows.length) { listEl.innerHTML = `<div class="m-empty">아직 올라온 회의가 없어요<br><small>No meeting notes yet</small></div>`; return; }
    listEl.innerHTML = rows.map((r) => {
      const d = fmtDate(r.date), n = numOf(r);
      return `<button class="m-item ${sel === r.id ? 'on' : ''}" data-id="${esc(r.id)}">
        <span class="m-no">${n ? `${n}차<small>#${n}</small>` : '🎧<small>현장</small>'}</span>
        <span class="m-meta"><b>${esc(r.title)}</b><small>${esc(d.ko)}${r.s ? ` · ${esc(r.s)}${r.e ? '–' + esc(r.e) : ''}` : ''}</small><small class="en">${esc(d.en)}</small></span>
      </button>`;
    }).reverse().join('');
  }
  function renderDoc() {
    const i = rows.findIndex(r => r.id === sel); const r = rows[i];
    if (!r) { docEl.innerHTML = ''; return; }
    const d = fmtDate(r.date), t = dur(r.s, r.e);
    const ko = `<div class="m-col" lang="ko"><div class="m-colhd">한국어</div>${render(r.ko, true)}</div>`;
    const en = isField(r) ? '' : r.en ? `<div class="m-col en" lang="en"><div class="m-colhd">English · machine-translated</div>${render(r.en, true)}</div>`
                    : `<div class="m-col en wait" lang="en"><div class="m-colhd">English</div><p>Translating… 영어 번역을 준비하고 있어요 (시트에서 자동 번역 중)</p></div>`;
    docEl.innerHTML = `
      <header class="m-head">
        <div class="m-kicker">${isField(r) ? '🎧 현장 자막 기록 · Live captions' : `${numOf(r)}차 회의 · Meeting #${numOf(r)}`}</div>
        <h2>${esc(r.title)}</h2>
        <div class="m-when">
          <span>📅 ${esc(d.ko)} <small>${esc(d.en)}</small></span>
          ${r.s ? `<span>🕓 ${esc(r.s)}${r.e ? ' – ' + esc(r.e) : ''}${t ? ` <small>${t.ko} · ${t.en}</small>` : ''}</span>` : ''}
        </div>
        <div class="m-lang" role="tablist" ${isField(r) ? 'hidden' : ''}>
          ${[['ko', '한국어'], ['both', '함께 보기 · Both'], ['en', 'English']].map(([k, l]) => `<button data-lang="${k}" class="${lang === k ? 'on' : ''}">${l}</button>`).join('')}
        </div>
      </header>
      <div class="m-body lang-${isField(r) ? 'ko' : lang}">${ko}${en}</div>`;
  }
  listEl.addEventListener('click', e => {
    const b = e.target.closest('.m-item'); if (!b) return;
    sel = b.dataset.id; renderList(); renderDoc(); docEl.scrollTop = 0;
  });
  docEl.addEventListener('click', e => {
    const b = e.target.closest('[data-lang]'); if (!b) return;
    lang = b.dataset.lang; renderDoc();
  });

  const KEEP = 'qa_last_meet';
  async function refresh() {
    try {
      const next = parse(await load());
      try { if (next.length) localStorage.setItem(KEEP, JSON.stringify(next)); } catch (e2) {}
      const changed = JSON.stringify(next) !== JSON.stringify(rows);
      rows = next;
      if (!sel || !rows.some(r => r.id === sel)) sel = rows.length ? rows[rows.length - 1].id : null;
      if (changed || !loaded) { renderList(); renderDoc(); }
      loaded = true;
      $('#mSync').textContent = `실시간 연동 · Live sync ${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`;
      $('#mSync').parentElement.classList.remove('err');
    } catch (e) {
      // 인터넷이 없을 때는 이 기기에 저장해 둔 회의내용을 보여 줘요
      if (!rows.length) { try { const old = JSON.parse(localStorage.getItem(KEEP) || '[]'); if (old.length) { rows = old; sel = rows[rows.length - 1].id; renderList(); renderDoc(); } } catch (e2) {} }
      $('#mSync').textContent = rows.length && !navigator.onLine ? '인터넷이 없어서 저장해 둔 내용이에요 · Offline' : '시트 연결을 다시 시도하는 중 · Reconnecting…';
      $('#mSync').parentElement.classList.add('err');
    }
  }


  /* ── 회의 추가 · Add meeting ─────────────────── */
  const modal = $('#mModal'), form = $('#mForm'), msg = $('#mMsg'), saveBtn = $('#mSave');
  const pad2 = (n) => String(n).padStart(2, '0');
  const PH = $('#fTitle').placeholder;
  function openAdd() {
    const t = new Date(); $('#fTitle').placeholder = PH;      // 지난번에 넣은 회의 제목이 남지 않게
    $('#fDate').value = `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
    $('#fStart').value = ''; $('#fEnd').value = ''; $('#fTitle').value = ''; $('#fSum').value = '';
    msg.textContent = ''; msg.classList.remove('err'); saveBtn.disabled = false;
    modal.classList.add('show'); modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => $('#fSum').focus(), 50);
  }
  const closeAdd = () => { modal.classList.remove('show'); modal.setAttribute('aria-hidden', 'true'); };
  $('#mAdd').addEventListener('click', openAdd);
  $('#mClose').addEventListener('click', closeAdd);
  modal.addEventListener('click', e => { if (e.target === modal) closeAdd(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('show')) closeAdd(); });
  const fillTitle = () => {
    if ($('#fTitle').value.trim()) return;
    const m = $('#fSum').value.match(/^\s*#+\s*(.+)$/m); $('#fTitle').placeholder = m ? m[1].trim() : PH;
  };
  $('#fSum').addEventListener('input', fillTitle);
  $('#mPaste').addEventListener('click', async () => {
    try { $('#fSum').value = await navigator.clipboard.readText(); fillTitle(); msg.textContent = '붙여넣었어요 · Pasted'; msg.classList.remove('err'); }
    catch (e) { msg.textContent = '요약 칸을 누르고 Ctrl+V로 붙여넣어 주세요 · Use Ctrl+V'; msg.classList.add('err'); $('#fSum').focus(); }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const summary = $('#fSum').value.trim();
    if (!summary) { msg.textContent = '요약을 붙여넣어 주세요 · Paste the summary'; msg.classList.add('err'); return; }
    const data = { date: $('#fDate').value, start: $('#fStart').value, end: $('#fEnd').value,
      title: $('#fTitle').value.trim() || $('#fTitle').placeholder.replace(/^예:.*$/, ''), summary };
    let x = 5381; for (const c of data.date + data.title + summary) x = ((x * 33) ^ c.charCodeAt(0)) >>> 0; data.cid = 'mt-' + x.toString(36) + '-' + summary.length;      // 두 번 눌러도 한 번만 저장
    saveBtn.disabled = true; msg.classList.remove('err'); msg.textContent = '저장 중… · Saving';
    try {
      const before = rows.length;
      let readable = true;
      try {
        const r = await fetch(SAVE_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) });
        const j = await r.json(); if (!j.ok) throw new Error(j.error || 'save');
      } catch (err) {
        // 응답을 못 읽은 경우(브라우저 보안 정책) 다시 보내지 않고 시트에서 확인만 · never resend; just check the sheet
        if (/Failed to fetch|NetworkError|JSON|Unexpected/i.test(String(err.message || err))) readable = false; else throw err;
      }
      msg.textContent = '저장했어요! 번역이 붙는 동안 잠시만요 ✨ · Saved';
      for (let i = 0; i < 8; i++) { await new Promise(r => setTimeout(r, 2500)); await refresh(); if (rows.length > before) break; }
      if (rows.length <= before && !readable) throw new Error('시트에서 새 회의를 찾지 못했어요');
      // 날짜가 앞선 회의를 넣어도 방금 넣은 것을 열어 줘요
      const mine = rows.filter(r => r.ko.slice(0, 60) === summary.slice(0, 60)).pop();
      sel = mine ? mine.id : rows.length ? rows[rows.length - 1].id : sel; renderList(); renderDoc();
      closeAdd();
    } catch (err) {
      msg.textContent = '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요 · Could not save (' + (err.message || err) + ')';
      msg.classList.add('err'); saveBtn.disabled = false;
    }
  });

  function enter() {
    document.body.classList.add('mode-meetings');
    refresh();
    clearInterval(timer); timer = setInterval(() => { if (!document.hidden) refresh(); }, REFRESH_MS);
  }
  function exit() {
    document.body.classList.remove('mode-meetings');
    clearInterval(timer); timer = null; closeAdd();
  }
  window.QMEET = { enter, exit };
})();
