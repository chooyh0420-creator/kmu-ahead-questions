(() => {
  'use strict';
  /* ── 설정 · Config ─────────────────────────────── */
  const SHEET_ID = '1PwcnxWwf6DCnAaDzhMqLhebVmp-qepsUyfjW_r1KV1c';
  const MEET_GID = '1508476224';           // 「회의내용」 탭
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

  function renderList() {
    if (!rows.length) { listEl.innerHTML = `<div class="m-empty">아직 올라온 회의가 없어요<br><small>No meeting notes yet</small></div>`; return; }
    listEl.innerHTML = rows.map((r, i) => {
      const d = fmtDate(r.date);
      return `<button class="m-item ${sel === r.id ? 'on' : ''}" data-id="${esc(r.id)}">
        <span class="m-no">${i + 1}차<small>#${i + 1}</small></span>
        <span class="m-meta"><b>${esc(r.title)}</b><small>${esc(d.ko)}${r.s ? ` · ${esc(r.s)}${r.e ? '–' + esc(r.e) : ''}` : ''}</small><small class="en">${esc(d.en)}</small></span>
      </button>`;
    }).reverse().join('');
  }
  function renderDoc() {
    const i = rows.findIndex(r => r.id === sel); const r = rows[i];
    if (!r) { docEl.innerHTML = ''; return; }
    const d = fmtDate(r.date), t = dur(r.s, r.e);
    const ko = `<div class="m-col" lang="ko"><div class="m-colhd">한국어</div>${render(r.ko, true)}</div>`;
    const en = r.en ? `<div class="m-col en" lang="en"><div class="m-colhd">English · machine-translated</div>${render(r.en, true)}</div>`
                    : `<div class="m-col en wait" lang="en"><div class="m-colhd">English</div><p>Translating… 영어 번역을 준비하고 있어요 (시트에서 자동 번역 중)</p></div>`;
    docEl.innerHTML = `
      <header class="m-head">
        <div class="m-kicker">${i + 1}차 회의 · Meeting #${i + 1}</div>
        <h2>${esc(r.title)}</h2>
        <div class="m-when">
          <span>📅 ${esc(d.ko)} <small>${esc(d.en)}</small></span>
          ${r.s ? `<span>🕓 ${esc(r.s)}${r.e ? ' – ' + esc(r.e) : ''}${t ? ` <small>${t.ko} · ${t.en}</small>` : ''}</span>` : ''}
        </div>
        <div class="m-lang" role="tablist">
          ${[['ko', '한국어'], ['both', '함께 보기 · Both'], ['en', 'English']].map(([k, l]) => `<button data-lang="${k}" class="${lang === k ? 'on' : ''}">${l}</button>`).join('')}
        </div>
      </header>
      <div class="m-body lang-${lang}">${ko}${en}</div>`;
  }
  listEl.addEventListener('click', e => {
    const b = e.target.closest('.m-item'); if (!b) return;
    sel = b.dataset.id; renderList(); renderDoc(); docEl.scrollTop = 0;
  });
  docEl.addEventListener('click', e => {
    const b = e.target.closest('[data-lang]'); if (!b) return;
    lang = b.dataset.lang; renderDoc();
  });

  async function refresh() {
    try {
      const next = parse(await load());
      const changed = JSON.stringify(next) !== JSON.stringify(rows);
      rows = next;
      if (!sel || !rows.some(r => r.id === sel)) sel = rows.length ? rows[rows.length - 1].id : null;
      if (changed || !loaded) { renderList(); renderDoc(); }
      loaded = true;
      $('#mSync').textContent = `실시간 연동 · Live sync ${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`;
      $('#mSync').parentElement.classList.remove('err');
    } catch (e) {
      $('#mSync').textContent = '시트 연결을 다시 시도하는 중 · Reconnecting…';
      $('#mSync').parentElement.classList.add('err');
    }
  }

  function enter() {
    document.body.classList.add('mode-meetings');
    refresh();
    clearInterval(timer); timer = setInterval(refresh, REFRESH_MS);
  }
  function exit() {
    document.body.classList.remove('mode-meetings');
    clearInterval(timer); timer = null;
  }
  window.QMEET = { enter, exit };
})();
