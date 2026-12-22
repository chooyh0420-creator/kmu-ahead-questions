/* 공용 도우미 · shared helpers (이름 기억, 시트 읽기, 저장 보내기) */
(() => {
  'use strict';
  const SHEET_ID = '1PwcnxWwf6DCnAaDzhMqLhebVmp-qepsUyfjW_r1KV1c';
  const SAVE_URL = 'https://script.google.com/macros/s/AKfycbw1rWoRfCSISmSWSCn0eiF7guFd5La7dC_LnWzje73ynuQufL5lyTUyYqcN6SBGT4SQ/exec';
  const TAB = { like: '좋아요', cmt: '댓글', pack: '짐체크', photo: '사진', rep: '보고서', exp: '경비' };
  const NAMES = ['추윤호', '주성현', '김진명', '정철종', '권재환', '안정훈', '황대관'];

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const cleanName = (s) => String(s || '').replace(/[|\n\r\t]/g, ' ').trim().slice(0, 12);

  let name = cleanName(store.get('qa_name'));
  const listeners = [];
  const getName = () => name;
  const setName = (n) => { name = cleanName(n); store.set('qa_name', name); listeners.forEach(f => f(name)); };
  const onName = (f) => listeners.push(f);

  /* ── 시트 읽기 · read a tab (JSONP). 탭이 아직 없으면 빈 목록 ──
     구글은 없는 탭 이름을 주면 첫 번째 탭을 대신 돌려줘요 → head(첫 칸 제목)로 맞는 탭인지 확인 */
  // 누가 시트에서 '필터'를 걸면 JSONP로는 걸러진 줄만 와요 → 사람이 자주 걸러 보는 탭은 필터와 상관없이 전부 오는 CSV로 먼저 읽고, 안 되면 JSONP로
  const GID = { '①기존질문': 918804384, '②합친질문': 2094038432, '③인터넷조사': 570353913, '④현장질문(알짜)': 1330926757, '질문 입력': 111101106, '경비': 509726307, '보고서': 1475019517, '사진': 50905437 };
  function csv(t) {
    const out = [[]]; let f = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { out[out.length - 1].push(f); f = ''; }
      else if (c === '\n') { out[out.length - 1].push(f); f = ''; out.push([]); }
      else if (c !== '\r') f += c;
    }
    out[out.length - 1].push(f); return out;
  }
  async function readAll(sheet, sheetId, head) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 9000);
    try {
      const r = await fetch(`https://docs.google.com/spreadsheets/d/${sheetId || SHEET_ID}/export?format=csv&gid=${GID[sheet]}&_=${Date.now()}`, { signal: ac.signal });
      if (!r.ok || !/csv/.test(r.headers.get('content-type') || 'csv')) return null;
      const rows = csv((await r.text()).replace(/^\ufeff/, '')), h = (rows.shift() || [''])[0].trim();
      if (head && h !== head) return null;
      return rows.filter(x => x.some(c => c !== ''));
    } catch (e) { return null; } finally { clearTimeout(t); }
  }
  async function read(sheet, sheetId, head) {
    return (GID[sheet] ? await readAll(sheet, sheetId, head) : null) || readQ(sheet, sheetId, head);
  }
  function readQ(sheet, sheetId, head) {
    return new Promise((resolve) => {
      const cb = '__q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const s = document.createElement('script');
      const done = (rows) => { clearTimeout(t); delete window[cb]; s.remove(); resolve(rows); };
      const t = setTimeout(() => done(null), 15000);
      window[cb] = (r) => {
        if (!r || r.status !== 'ok') return done([]);
        if (head) {
          const h = (((r.table.cols || [])[0] || {}).label || '').trim();
          if (h !== head) return done([]);
        }
        done((r.table.rows || []).map(x => (x.c || []).map(c => (c && c.v != null) ? String(c.v) : '')));
      };
      s.onerror = () => done(null);
      s.src = `https://docs.google.com/spreadsheets/d/${sheetId || SHEET_ID}/gviz/tq?sheet=${encodeURIComponent(sheet)}&headers=1&tqx=out:json;responseHandler:${cb}&_=${Date.now()}`;
      document.head.appendChild(s);
    });
  }

  /* ── 저장 보내기 · fire-and-forget POST (응답은 못 읽으니 시트에서 다시 확인) ── */
  async function post(data) {
    try {
      await fetch(SAVE_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) });
      return { ok: true };
    } catch (e) { return { ok: false, error: String(e) }; }
  }

  /* ── 보내고 결과까지 받기 · POST and read the reply (영수증 인식 결과) ── */
  async function call(data, ms = 90000) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await fetch(SAVE_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data), signal: ac.signal });
      return await r.json();
    } catch (e) { return null; } finally { clearTimeout(t); }
  }

  /* ── 저장 프로그램에 물어보기 · JSONP GET (용량 조회 등) ── */
  function ask(action) {
    return new Promise((resolve) => {
      const cb = '__a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const s = document.createElement('script');
      const done = (v) => { clearTimeout(t); delete window[cb]; s.remove(); resolve(v); };
      const t = setTimeout(() => done(null), 20000);
      window[cb] = (r) => done(r || null);
      s.onerror = () => done(null);
      s.src = `${SAVE_URL}?action=${encodeURIComponent(action)}&cb=${cb}&_=${Date.now()}`;
      document.head.appendChild(s);
    });
  }

  /* ── 작은 알림 · toast ── */
  let toastEl, toastT;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'qa-toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  /* ── 이름 정하기 창 · "누구신가요?" ── */
  let modal, pending = null;
  function buildModal() {
    modal = document.createElement('div');
    modal.className = 'idm'; modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
      <div class="idm-card" role="dialog" aria-modal="true" aria-labelledby="idmT">
        <h3 id="idmT">누구신가요? <small>Who are you?</small></h3>
        <p>좋아요 · 댓글 · 짐 체크에 쓰는 이름이에요.<br>한 번만 정하면 이 기기에 기억돼요.</p>
        <div class="idm-chips">${NAMES.map(n => `<button type="button" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>
        <form class="idm-form"><input type="text" maxlength="12" placeholder="목록에 없다면 직접 입력" autocomplete="off"><button type="submit">확인</button></form>
        <button type="button" class="idm-x">닫기</button>
      </div>`;
    document.body.appendChild(modal);
    const input = modal.querySelector('input');
    const finish = (v) => {
      modal.classList.remove('show'); modal.setAttribute('aria-hidden', 'true');
      const r = pending; pending = null; if (r) r(v);
    };
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('.idm-x')) return finish(null);
      const b = e.target.closest('.idm-chips button'); if (b) { setName(b.dataset.n); finish(getName()); }
    });
    modal.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault(); const v = cleanName(input.value); if (!v) return input.focus();
      setName(v); finish(getName());
    });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('show')) finish(null); });
  }
  function askName() {
    if (!modal) buildModal();
    modal.querySelectorAll('.idm-chips button').forEach(b => b.classList.toggle('on', b.dataset.n === name));
    modal.querySelector('input').value = NAMES.includes(name) ? '' : name;
    modal.classList.add('show'); modal.setAttribute('aria-hidden', 'false');
    return new Promise(r => { pending = r; });
  }
  const ensureName = async () => getName() || await askName();

  const ago = (iso) => {
    const t = Date.parse(iso); if (!t) return '';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return '방금 전';
    if (s < 3600) return Math.floor(s / 60) + '분 전';
    if (s < 86400) return Math.floor(s / 3600) + '시간 전';
    if (s < 86400 * 7) return Math.floor(s / 86400) + '일 전';
    const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate();
  };

  window.QSHARE = { SHEET_ID, TAB, NAMES, esc, store, getName, setName, onName, read, post, call, ask, toast, askName, ensureName, ago, cleanName };
})();
