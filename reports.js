/* 개인 · 모듈별 보고서 · personal & module report notebooks
   질문은 '2027 KMU AHEAD 사전질문 통합본'(①기존질문·②합친질문·③인터넷조사·④현장질문)과
   '사전질문지'의 '질문 입력' 탭에서 읽고, 작성한 내용은 사전질문지의 '보고서' 탭에 칸별로 저장해요. */
(() => {
  'use strict';
  const S = window.QSHARE;
  const esc = S.esc;
  const $ = (q, r = document) => r.querySelector(q);
  const MERGED_ID = '1uKp4isPGqiZSr0HOPTajyXAbAL3gTqFtXPJTODulEjE';
  const MODULES = [['교육', '🎓', 'Education'], ['행정', '🗂️', 'Administration'], ['재정', '💰', 'Finance']];
  const ORG_ORDER = ['Stanford', 'UC Berkeley', 'Minerva', 'OpenAI', 'Google', 'Plug and Play', '전 기관 공통'];
  const SUMS = [
    ['sum:intro', 'Ⅰ. 연구 배경 및 목적', '왜 이 주제를 골랐는지, 우리 대학의 현재 상황과 문제의식을 적어요.'],
    ['sum:insight', 'Ⅲ. 종합 시사점', '여러 기관에서 공통으로 본 점, 가장 인상 깊었던 점을 적어요.'],
    ['sum:apply', 'Ⅳ. 우리 대학 적용 방안', '바로 해 볼 수 있는 것 / 중장기로 검토할 것을 나눠 적으면 좋아요.'],
    ['sum:plan', 'Ⅴ. 향후 계획 및 제언', '후속 과제, 필요한 협조, 예산·조직 제언 등을 적어요.']];
  const POLL_MS = 45000, SAVE_MS = 1200;

  let Q = null;            // 질문 데이터 { orig: [...], merged: {S-1: {...}}, extra: [...] }
  let rep = {};            // rep[key][item] = { text, name, time }
  let view = { tab: 'person', key: null };   // tab: person | module
  let active = false, built = false, timer = 0;
  // 아직 시트에 못 올린 칸 `${key}|${item}` -> { text, name, t }. 기기에도 적어 두어서 인터넷이 끊기거나 창을 닫아도 잃어버리지 않아요
  const grab = (k) => { try { return Object.entries(JSON.parse(S.store.get(k) || '{}')); } catch (e) { return []; } };
  const dirty = new Map(grab('qa_rep_dirty').map(([k, v]) => [k, { ...v, old: true }]));
  // 방금 올린 칸. 시트에서 읽은 내용이 이보다 예전이면 내 것을 보여 줘요
  const recent = new Map(grab('qa_rep_recent'));
  const keepBoth = () => { S.store.set('qa_rep_dirty', JSON.stringify(Object.fromEntries(dirty))); S.store.set('qa_rep_recent', JSON.stringify(Object.fromEntries(recent))); };
  const cut = (k) => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; };

  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const orgsOf = (s) => String(s || '').split(/\s*,\s*/).filter(Boolean);
  const orgRank = (o) => { const i = ORG_ORDER.indexOf(o); return i < 0 ? 50 : i; };

  /* ── 데이터 읽기 ── */
  async function loadQuestions() {
    const [o, m, w, f, inp] = await Promise.all([
      S.read('①기존질문', MERGED_ID), S.read('②합친질문', MERGED_ID), S.read('③인터넷조사', MERGED_ID),
      S.read('④현장질문(알짜)', MERGED_ID), S.read('질문 입력')]);
    if (!o || !o.length || (Q && (!m || !w || !f))) return false;
    const merged = {};
    (m || []).forEach(r => { if (r[0]) merged[r[0]] = { no: r[0], org: r[1], field: r[2], q: r[4], verdict: r[5] }; });
    (w || []).forEach(r => { if (r[0] && merged[r[0]]) Object.assign(merged[r[0]], { web: r[2], src: r[3], verdict: r[4] || merged[r[0]].verdict }); });
    (f || []).forEach(r => { if (r[0] && merged[r[0]]) Object.assign(merged[r[0]], { field_q: r[3], owner: r[2] }); });
    const orig = o.filter(r => r[0] && r[1]).map(r => ({ id: 'q' + String(r[0]).replace(/\.0$/, ''), no: String(r[0]).replace(/\.0$/, ''), name: norm(r[1]), dept: norm(r[2]), org: norm(r[3]), field: norm(r[4]), q: r[5], prio: r[6], mno: norm(r[7]) }));
    // 번호와 이름이 같으면 같은 질문이에요 (질문 글을 고쳐도 '추가' 질문으로 겹쳐 나오지 않고, 고친 글이 보여요)
    const known = new Set(orig.map(x => norm(x.q))), byNo = new Map(orig.map(x => [x.no + '|' + x.name, x]));
    const extra = (inp || []).filter(r => {
      if (!r[1] || !r[5] || r[1] === '작성자' || known.has(norm(r[5]))) return false;
      const same = byNo.get(String(r[0]).replace(/\.0$/, '') + '|' + norm(r[1])); if (same) { same.q = r[5]; return false; }
      return true;
    }).map(r => ({ id: 'n' + String(r[0]).replace(/\.0$/, '') + '_' + norm(r[1]), no: String(r[0]).replace(/\.0$/, ''), name: norm(r[1]), dept: norm(r[2]), org: norm(r[3]), field: norm(r[4]), q: r[5], prio: r[6], mno: '', extra: true }));
    Q = { orig: orig.concat(extra), merged, at: Date.now(), stale: !!(o.stale || (m && m.stale)) };
    return true;
  }
  async function loadRep() {
    const r = await S.read(S.TAB.rep, null, '키');
    S.live($('#rpLive'), r); if (r === null) return false;
    const next = {};
    r.forEach(x => { if (!x[0] || !x[1]) return; (next[x[0]] ||= {})[x[1]] = { text: x[2], name: x[3], time: x[4] }; });
    const at = (k) => { const [key, item] = cut(k); return (next[key] || {})[item]; }, set = (k, v) => { const [key, item] = cut(k); (next[key] ||= {})[item] = v; };
    // 방금 올린 칸이 아직 시트 읽기에 안 나타났으면 내가 올린 내용으로
    recent.forEach((v, k) => { const c = at(k); if (c ? c.time >= v.time : !v.text.trim() || (!r.stale && Date.now() - v.at > 300000)) { if (!r.stale) recent.delete(k); } else set(k, { text: v.text, name: v.name, time: v.time }); });
    // 아직 못 올린 칸은 내가 쓴 내용을 우선. 그 사이 다른 사람이 같은 칸을 고쳤으면 두 글을 모두 남겨요
    dirty.forEach((v, k) => {
      const c = at(k);
      if (!r.stale && (v.old || v.fail) && c) {
        if (c.text === v.text) { dirty.delete(k); return; }
        if (c.name && c.name !== v.name && c.time > new Date(v.t).toISOString() && !k.endsWith('|meta')) {
          if (c.text.includes(v.text)) { dirty.delete(k); return; }
          v.text = `${c.text}\n\n[${v.name || '이름 없음'} · 저장되지 못했던 내용]\n${v.text}`; v.t = Date.now();
        }
      }
      if (!r.stale) v.old = false;
      set(k, { text: v.text, name: v.name, time: new Date(v.t).toISOString() });
    });
    keepBoth(); rep = next;
    return true;
  }
  const val = (key, item) => (rep[key] && rep[key][item] ? rep[key][item].text : '');
  const meta = (key) => { try { return JSON.parse(val(key, 'meta') || '{}'); } catch (e) { return {}; } };
  const people = () => Object.keys(rep).filter(k => !k.startsWith('M:') && rep[k].meta).sort((a, b) => (S.NAMES.indexOf(a) + 1 || 99) - (S.NAMES.indexOf(b) + 1 || 99));
  // 질문마다 한 칸(memo). 예전 두 칸(ans·note)에 쓴 글이 있으면 memo가 비었을 때 대신 보여 줘요
  const legacy = (key, id) => [val(key, `${id}:ans`), val(key, `${id}:note`)].filter(t => t && t.trim()).join('\n\n');
  const qtext = (key, id) => { const m = val(key, `${id}:memo`); return m && m.trim() ? m : legacy(key, id); };   // 사전 정리
  const ftext = (key, id) => val(key, `${id}:field`);                                                                  // 현장 정리
  const anyText = (key, id) => (qtext(key, id) + ftext(key, id)).trim();
  const qsOf = (name) => (Q ? Q.orig.filter(x => x.name === name) : []);
  const lastTime = (key) => Object.values(rep[key] || {}).map(v => v.time).sort().pop() || '';

  function progress(key) {
    const qs = qsOf(key); const filled = qs.filter(x => anyText(key, x.id)).length;
    const sums = SUMS.filter(s => val(key, s[0]).trim()).length;
    return { qs: qs.length, filled, sums, pct: Math.round((filled + sums) / Math.max(1, qs.length + SUMS.length) * 100) };
  }

  /* ── 저장 ── */
  function queueSave(key, item, text) {
    dirty.set(key + '|' + item, { text, name: S.getName() || '', t: Date.now() }); keepBoth();
    (rep[key] ||= {})[item] = { text, name: S.getName(), time: new Date().toISOString() };
    setStatus('saving');
    clearTimeout(pushT); pushT = setTimeout(push, SAVE_MS);
  }
  // 바뀐 칸을 하나씩 차례로 올려요. 시트에 들어갔다는 답을 받은 칸만 '저장됨'으로 봐요
  let pushing = false, pushT = 0;
  async function push() {
    if (pushing) return; pushing = true; clearTimeout(pushT); let bad = false;
    try {
      for (let e; (e = [...dirty].find(([, v]) => !v.fail && !v.old && Date.now() - v.t >= SAVE_MS - 60));) {
        const [k, cur] = e, [key, item] = cut(k);
        const r = await S.call({ action: 'rep', key, item, text: cur.text, name: cur.name }, 40000);
        if (r && r.ok) { recent.set(k, { text: cur.text, name: cur.name, time: r.time || new Date().toISOString(), at: Date.now() }); if (dirty.get(k) === cur) dirty.delete(k); keepBoth(); }
        else { cur.fail = true; bad = true; if (!r) break; }
      }
    } finally { pushing = false; }
    clearTimeout(pushT);
    if (!dirty.size) setStatus('saved');
    else if (bad || [...dirty.values()].some(v => v.fail || v.old)) { setStatus('fail'); pushT = setTimeout(resume, 25000); }
    else pushT = setTimeout(push, SAVE_MS);
  }
  // 못 올린 칸 다시 올리기: 먼저 시트의 최신 내용을 확인하고 올려요
  async function resume() {
    if (!dirty.size || pushing) return;
    const ok = navigator.onLine && await loadRep();
    if (!ok || [...dirty.values()].some(v => v.old)) { clearTimeout(pushT); pushT = setTimeout(resume, 30000); return; }
    dirty.forEach(v => { v.fail = false; }); if (active) syncFields(true); push();
  }
  addEventListener('online', resume);
  if (dirty.size) setTimeout(resume, 3500);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return resume();
    dirty.forEach((v, k) => { if (v.old || v.fail) return; const [key, item] = cut(k); S.beacon({ action: 'rep', key, item, text: v.text, name: v.name }); });
  });
  function setStatus(s) {
    const el = $('#rpSave'); if (!el) return;
    el.className = 'rp-save ' + s;
    el.textContent = s === 'saving' ? '저장 중…' : s === 'saved' ? `저장됨 ✓ ${new Date().toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}` : '이 기기에 저장했어요 · 인터넷이 연결되면 자동으로 올려요';
  }
  // 작성 화면을 다시 그리지 않고, 다른 사람이 고친 칸만 바꿔 넣어요 (내가 쓰고 있는 칸은 그대로)
  function syncFields(all) {
    if (!view.key) return;
    document.querySelectorAll('#rpBody textarea[data-k]').forEach(t => {
      const key = t.dataset.k, item = t.dataset.i, cur = val(key, item); if (!all && dirty.has(key + '|' + item)) return;
      const v = cur && cur.trim() ? cur : /:memo$/.test(item) ? legacy(key, item.slice(0, -5)) : cur;
      if (v === t.value) return;
      const at = document.activeElement === t ? t.selectionStart : -1; t.value = v;
      if (at >= 0) t.setSelectionRange(Math.min(at, v.length), Math.min(at, v.length));
      t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 640) + 'px';
    });
    if (view.key.startsWith('M:') || dirty.has(view.key + '|meta')) return;
    const m = meta(view.key), ti = $('#rpBody input[data-meta="title"]'), p = progress(view.key), pr = $('#rpBody .rp-progress');
    if (ti && ti.value !== (m.title || '')) ti.value = m.title || '';
    document.querySelectorAll('#rpBody [data-modtoggle]').forEach(b => b.classList.toggle('on', (m.modules || []).includes(b.dataset.modtoggle)));
    if (pr) { pr.firstElementChild.style.width = p.pct + '%'; pr.lastElementChild.textContent = `질문 ${p.filled}/${p.qs} 작성 · 정리 ${p.sums}/${SUMS.length}`; }
  }

  /* ── 화면: 첫 화면 (사람 카드 / 모듈 카드) ── */
  function renderHome() {
    const ps = people();
    const used = new Set(ps);
    const box = $('#rpBody');
    box.innerHTML = `
      <div class="rp-tabs" role="tablist">
        <button data-tab="person" class="${view.tab === 'person' ? 'on' : ''}">👤 개인 보고서</button>
        <button data-tab="module" class="${view.tab === 'module' ? 'on' : ''}">🧩 모듈 보고서 <small>교육·행정·재정</small></button>
      </div>
      ${view.tab === 'person' ? `
      <div class="rp-grid">
        ${ps.map(k => { const m = meta(k), p = progress(k); return `
          <button class="rp-card" data-open="${esc(k)}">
            <span class="rp-av">${esc(k.slice(-2))}</span>
            <b>${esc(k)}</b><small>${esc(m.dept || (qsOf(k)[0] || {}).dept || '')}</small>
            <span class="rp-topic">${esc(m.title || '연구 주제를 정해 주세요')}</span>
            <span class="rp-mods">${(m.modules || []).map(x => `<i>${esc(x)}</i>`).join('')}</span>
            <span class="rp-prog"><i style="width:${p.pct}%"></i></span>
            <span class="rp-meta">질문 ${p.filled}/${p.qs} 작성 · 정리 ${p.sums}/${SUMS.length} · ${p.pct}%${lastTime(k) ? ' · ' + esc(S.ago(lastTime(k))) : ''}</span>
          </button>`; }).join('')}
        <button class="rp-card rp-add" data-add><span>＋</span><b>내 보고서 만들기</b><small>이름을 고르면 내가 쓴 사전 질문이 자동으로 들어와요</small></button>
      </div>
      <div class="rp-pick" id="rpPick" hidden>
        <p>누구의 보고서를 만들까요?</p>
        <div class="idm-chips">${S.NAMES.filter(n => !used.has(n)).map(n => `<button type="button" data-new="${esc(n)}">${esc(n)} <small>${qsOf(n).length}문항</small></button>`).join('')}</div>
        <form data-newform><input maxlength="12" placeholder="목록에 없다면 이름 직접 입력"><button class="btn-main">만들기</button></form>
      </div>` : `
      <div class="rp-grid">
        ${MODULES.map(([mod, ico, en]) => { const qn = Q ? Q.orig.filter(x => x.field === mod).length : 0; const mem = ps.filter(k => (meta(k).modules || []).includes(mod)); return `
          <button class="rp-card rp-mod" data-mod="${esc(mod)}">
            <span class="rp-av">${ico}</span><b>${esc(mod)} 모듈</b><small>${en}</small>
            <span class="rp-topic">관련 질문 ${qn}개 · 참여 ${mem.length ? mem.map(esc).join(', ') : '아직 없음'}</span>
            <span class="rp-meta">${lastTime('M:' + mod) ? '최근 수정 ' + esc(S.ago(lastTime('M:' + mod))) : '공동 정리 칸이 비어 있어요'}</span>
          </button>`; }).join('')}
      </div>
      <p class="rp-hint">모듈 보고서는 그 분야로 분류된 모든 사람의 질문·정리 내용과, 그 모듈을 고른 사람들의 시사점을 자동으로 모아요. 개요·종합 시사점·적용 방안은 모듈 구성원이 함께 써요.</p>`}`;
  }

  /* ── 화면: 개인 작성 ── */
  function field(key, item, label, ph, rows = 3, fallback = '') {
    const cur = val(key, item);
    return `<label class="rp-f"><span>${label}</span><textarea data-k="${esc(key)}" data-i="${esc(item)}" rows="${rows}" placeholder="${esc(ph)}">${esc(cur && cur.trim() ? cur : fallback)}</textarea></label>`;
  }
  const webDone = (v) => { const t = String(v || ''); return /있음/.test(t) && !/일부/.test(t); };
  function verdictBadge(v) {
    const t = String(v || '');
    if (/있음/.test(t) && !/일부/.test(t)) return '<i class="vd ok">✅ 인터넷에 있음</i>';
    if (/일부/.test(t)) return '<i class="vd mid">❓ 일부만 있음</i>';
    if (/없/.test(t)) return '<i class="vd no">❌ 공개 자료 없음</i>';
    return '';
  }
  function qCard(key, x) {
    const m = Q.merged[x.mno] || null;
    return `
      <article class="rp-q" id="rq-${x.id}">
        <header><span class="rp-qno">${x.extra ? '추가' : '#' + esc(x.no)}</span>${x.prio ? `<span class="rp-prio">${esc(x.prio)}</span>` : ''}${m ? `<span class="rp-mno">${esc(m.no)}</span>${verdictBadge(m.verdict)}` : ''}</header>
        <p class="rp-qtx">${esc(x.q)}</p>
        ${m ? `<details class="rp-pre"><summary>📚 사전조사 · 현장질문 보기</summary>
          ${m.web ? `<div class="rp-web"><b>인터넷에서 찾은 내용</b><p>${esc(m.web)}</p>${m.src ? `<small>출처: ${esc(m.src)}</small>` : ''}</div>` : ''}
          ${m.field_q ? `<div class="rp-fq"><b>현장에서 물어볼 질문</b><p>${esc(m.field_q)}</p></div>` : ''}
        </details>` : ''}
        ${field(key, `${x.id}:memo`, '📚 사전 정리 <small>출국 전 · 인터넷에서 찾은 것</small>', '인터넷·자료에서 찾은 내용을 정리해요. 첫 줄에 한 문장 요약, 아래에 소제목과 - 항목으로 적으면 보고서로 깔끔하게 나와요', 4, legacy(key, x.id))}
        ${field(key, `${x.id}:field`, '🎤 현장 정리 <small>방문해서 실제로 듣고 본 것</small>', m && webDone(m.verdict)
          ? '사전 정리로 답이 된 질문이에요. 현장에서 추가로 확인하거나 달라진 점이 있으면 적어요'
          : (m && m.field_q ? '현장에서 물어볼 것: ' + trim(m.field_q, 160) : '현장에서 들은 답변, 직책·숫자·사례 위주로 적어요'), 3)}
      </article>`;
  }
  /* ── 현장질문 모아 보기 ──
     인터넷에서 답을 못 찾은 부분(④현장질문)과 내 사전 정리 속 '확인 안 된 부분'만 골라 번호순으로 정리해요 */
  const fqShown = new Set();
  const FQ_HEAD = /(확인\s*(?:안|못)|미확인|모르는|현장에서|물어볼|궁금|남은\s*공백|확인할)/;
  function memoAsks(text) {
    const out = []; let on = false;
    String(text || '').replace(/\r/g, '').split('\n').forEach(ln => {
      const t = ln.trim(); if (!t) return;
      const isItem = /^[-–·•*]\s*/.test(t), body = t.replace(/^[-–·•*]\s*/, '');
      if (!isItem) { on = FQ_HEAD.test(t) && t.length <= 40; if (!on && /\?$/.test(t)) out.push(t); return; }
      if (on || /\?$/.test(body)) out.push(body);
    });
    return out;
  }
  const splitAsk = (s) => String(s || '').replace(/\s*(?=[①-⑩])/g, '\n').replace(/\s*(?=\[[^\]\n]{1,30}\]\s)/g, '\n')
    .replace(/([?？])\s+(?=\S)/g, '$1\n').split('\n').map(x => x.trim()).filter(Boolean);
  function fieldQs(key) {
    const isMod = key.startsWith('M:');
    const qs = isMod ? Q.orig.filter(x => x.field === key.slice(2)) : qsOf(key);
    const by = new Map(); let solved = 0;
    qs.forEach(x => {
      const m = Q.merged[x.mno] || null;
      const mine = memoAsks(qtext(x.name, x.id));
      let lines = [];
      if (m && m.field_q && m.field_q.trim()) lines = splitAsk(m.field_q);
      else if (!m || !webDone(m.verdict)) lines = [x.q];           // 사전조사가 없거나 답을 못 찾은 질문은 원래 질문 그대로
      if (!lines.length && !mine.length) { solved++; return; }
      const k = x.mno || x.id;
      if (!by.has(k)) by.set(k, { mno: x.mno, org: x.org, prio: x.prio, nos: [], names: [], q: x.q, lines, mine: [] });
      const it = by.get(k);
      it.nos.push(x.extra ? '추가' : '#' + x.no); if (!it.names.includes(x.name)) it.names.push(x.name);
      mine.forEach(s => { if (!it.mine.includes(s)) it.mine.push(s); });
    });
    const items = [...by.values()].sort((a, b) => orgRank(a.org) - orgRank(b.org) || (parseInt(a.nos[0].slice(1)) || 999) - (parseInt(b.nos[0].slice(1)) || 999));
    return { items, solved, total: qs.length, isMod };
  }
  function fqPanel(key) {
    const { items, solved, total, isMod } = fieldQs(key);
    if (!items.length) return `<div class="rp-fq"><p class="rp-hint">현장에서 물어볼 질문이 없어요. 모두 사전조사로 답을 찾았어요 🎉</p></div>`;
    const groups = groupBy(items, 'org'); let n = 0;
    return `
      <details class="rp-fq">
        <summary><b>🎤 현장에서 꼭 물어볼 질문 ${items.length}개</b><span>전체 ${total}개 중 · 사전조사로 해결 ${solved}개 제외</span><i>펼치기</i></summary>
        <div class="rp-fq-act"><button type="button" data-fqcopy="${esc(key)}">📋 목록 복사</button><button type="button" data-fqclose="${esc(key)}">✕ 닫기</button></div>
        ${Object.keys(groups).sort((a, b) => orgRank(a) - orgRank(b)).map(org => `
          <div class="rp-fq-org">🏛️ ${esc(org)}</div>
          ${groups[org].map(it => `
            <div class="rp-fq-it">
              <div class="rp-fq-no"><b>${++n}</b><span>${esc(it.nos.join('·'))}</span>${it.mno ? `<span>${esc(it.mno)}</span>` : ''}${it.prio ? `<span>${esc(it.prio)}</span>` : ''}${isMod ? `<span>${esc(it.names.join('·'))}</span>` : ''}</div>
              <p class="rp-fq-orig">${esc(trim(it.q, 90))}</p>
              <ul>${it.lines.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
              ${it.mine.length ? `<p class="rp-fq-mine">📌 내 사전 정리에서 확인 안 된 부분</p><ul class="mine">${it.mine.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
            </div>`).join('')}`).join('')}
      </details>`;
  }
  function fqText(key) {
    const { items, isMod } = fieldQs(key); let n = 0;
    const groups = groupBy(items, 'org');
    return `[현장질문] ${isMod ? key.slice(2) + ' 모듈' : key} · ${items.length}개\n` + Object.keys(groups).sort((a, b) => orgRank(a) - orgRank(b)).map(org =>
      `\n■ ${org}\n` + groups[org].map(it => `${++n}. ${it.nos.join('·')}${it.mno ? ' (' + it.mno + ')' : ''}${isMod ? ' ' + it.names.join('·') : ''}\n` +
        it.lines.map(s => `   - ${s}`).join('\n') + (it.mine.length ? '\n   [확인 안 된 부분]\n' + it.mine.map(s => `   - ${s}`).join('\n') : '')).join('\n')).join('\n') + '\n';
  }
  function showFq(key) {
    fqShown.add(key);
    const box = $('#rpFq'); box.innerHTML = fqPanel(key);
    const sc = $('#reports'); try { sc.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { sc.scrollTop = 0; }
    window.scrollTo && window.scrollTo(0, 0);
    const { items } = fieldQs(key);
    S.toast(items.length ? `현장질문 ${items.length}개를 정리했어요. 「펼치기」를 눌러 보세요 🎤` : '현장에서 물어볼 질문이 없어요');
  }

  function renderPerson(key) {
    const m = meta(key), qs = qsOf(key);
    const byOrg = {}; qs.forEach(x => { (byOrg[x.org] ||= []).push(x); });
    const orgs = Object.keys(byOrg).sort((a, b) => orgRank(a) - orgRank(b));
    const p = progress(key);
    $('#rpBody').innerHTML = `
      <div class="rp-head">
        <button class="lnk rp-back" data-back>‹ 목록</button>
        <div class="rp-who"><b>${esc(key)}</b> 의 보고서 노트 <small>${esc(m.dept || (qs[0] || {}).dept || '')}</small></div>
        <span id="rpSave" class="rp-save"></span>
        <button type="button" class="rp-fqbtn" data-fq="${esc(key)}">🎤 현장질문</button>
        <button class="btn-main" data-preview="${esc(key)}">📄 보고서로 보기</button>
      </div>
      <div id="rpFq" class="rp-fqwrap">${fqShown.has(key) ? fqPanel(key) : ''}</div>
      <div class="rp-progress"><i style="width:${p.pct}%"></i><span>질문 ${p.filled}/${p.qs} 작성 · 정리 ${p.sums}/${SUMS.length}</span></div>
      <nav class="rp-toc">${['기본 정보', ...orgs, '정리'].map((o, i) => `<a href="#" data-jump="${i}">${esc(o)}${byOrg[o] ? ` <small>${byOrg[o].length}</small>` : ''}</a>`).join('')}</nav>
      <section class="rp-sec" data-sec="0">
        <h3>기본 정보</h3>
        <label class="rp-f"><span>📌 연구 주제</span><input data-meta="title" value="${esc(m.title || '')}" placeholder="예: AI 기반 장학 행정 자동화 방안"></label>
        <div class="rp-f"><span>🧩 참여 모듈 <small>(여러 개 선택 가능)</small></span><div class="rp-modsel">${MODULES.map(([mod, ico]) => `<button type="button" data-modtoggle="${esc(mod)}" class="${(m.modules || []).includes(mod) ? 'on' : ''}">${ico} ${esc(mod)}</button>`).join('')}</div></div>
        ${field(key, SUMS[0][0], '📝 ' + SUMS[0][1], SUMS[0][2], 4)}
      </section>
      ${orgs.map((o, i) => `
      <section class="rp-sec" data-sec="${i + 1}">
        <h3>${esc(o)} <small>질문 ${byOrg[o].length}개</small></h3>
        ${byOrg[o].map(x => qCard(key, x)).join('')}
        ${field(key, `org:${o}`, '👀 그 밖에 현장에서 보고 들은 것 <small>질문 외</small>', '질문 외에 인상 깊었던 시설·제도·대화 내용', 2)}
      </section>`).join('')}
      ${!qs.length ? `<section class="rp-sec"><h3>기관별 메모</h3><p class="rp-hint">사전질문지에 이 이름으로 쓴 질문이 없어요. 아래 칸에 기관별로 자유롭게 적어 주세요.</p>${['Stanford', 'UC Berkeley', 'Minerva', 'OpenAI', 'Google'].map(o => field(key, `org:${o}`, '🏛️ ' + o, '보고 들은 것, 시사점', 3)).join('')}</section>` : ''}
      <section class="rp-sec" data-sec="${orgs.length + 1}">
        <h3>정리</h3>
        ${SUMS.slice(1).map(s => field(key, s[0], '✍️ ' + s[1], s[2], 5)).join('')}
        ${outBtn(key)}
        <button class="lnk rp-del" data-delrep="${esc(key)}">이 보고서 노트 지우기</button>
      </section>`;
  }

  /* ── 화면: 모듈 ── */
  function renderModule(mod) {
    const key = 'M:' + mod;
    const qs = Q ? Q.orig.filter(x => x.field === mod) : [];
    const mem = people().filter(k => (meta(k).modules || []).includes(mod));
    const answered = qs.filter(x => anyText(x.name, x.id)).length;
    $('#rpBody').innerHTML = `
      <div class="rp-head">
        <button class="lnk rp-back" data-back>‹ 목록</button>
        <div class="rp-who"><b>${esc(mod)} 모듈</b> 공동 노트 <small>참여: ${mem.length ? mem.map(esc).join(', ') : '아직 없음 (개인 보고서에서 모듈을 골라 주세요)'}</small></div>
        <span id="rpSave" class="rp-save"></span>
        <button type="button" class="rp-fqbtn" data-fq="${esc(key)}">🎤 현장질문</button>
        <button class="btn-main" data-preview="${esc(key)}">📄 보고서로 보기</button>
      </div>
      <div id="rpFq" class="rp-fqwrap">${fqShown.has(key) ? fqPanel(key) : ''}</div>
      <p class="rp-hint">아래 개요·시사점·적용 방안은 모듈 구성원이 함께 쓰는 칸이에요. 기관별 질문과 각자의 정리(${answered}/${qs.length})은 각자의 개인 노트에서 자동으로 모여요.</p>
      <section class="rp-sec">
        <h3>공동 정리</h3>
        ${field(key, 'sum:intro', '📝 Ⅰ. 모듈 개요 및 목적', '이 모듈이 다루는 범위와 연구 질문', 4)}
        ${field(key, 'sum:insight', '✍️ Ⅲ. 종합 시사점', '구성원들의 시사점을 묶어 공통점을 정리해요', 5)}
        ${field(key, 'sum:apply', '✍️ Ⅳ. 우리 대학 적용 방안', '단기 / 중장기로 나눠 적어요', 5)}
        ${field(key, 'sum:plan', '✍️ Ⅴ. 향후 과제 및 제언', '예산·조직·협조가 필요한 것', 4)}
        ${outBtn(key)}
      </section>
      <section class="rp-sec">
        <h3>자동으로 모이는 내용 <small>미리보기</small></h3>
        ${qs.length ? Object.entries(groupBy(qs, 'org')).sort((a, b) => orgRank(a[0]) - orgRank(b[0])).map(([o, xs]) => `
          <div class="rp-agg"><b>${esc(o)}</b>${xs.map(x => `<p><span>${esc(x.name)}</span> ${esc(trim(x.q, 70))} ${anyText(x.name, x.id) ? '<i class="vd ok">작성함</i>' : '<i class="vd">작성 전</i>'}</p>`).join('')}</div>`).join('') : '<p class="rp-hint">이 분야로 분류된 질문이 없어요.</p>'}
      </section>`;
  }
  const groupBy = (xs, k) => xs.reduce((a, x) => ((a[x[k]] ||= []).push(x), a), {});
  const trim = (s, n) => { s = norm(s); return s.length > n ? s.slice(0, n) + '…' : s; };

  /* ── 보고서 문서 만들기 ── */
  const para = (t) => esc(t).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>');
  const block = (t, empty = '(작성 전)') => t && t.trim() ? `<p>${para(t)}</p>` : `<p class="doc-empty">${empty}</p>`;
  function docPerson(key, onlyFilled) {
    const m = meta(key), qs = qsOf(key);
    const byOrg = groupBy(qs, 'org');
    const orgs = Object.keys(byOrg).sort((a, b) => orgRank(a) - orgRank(b));
    const extraOrgs = Object.keys(rep[key] || {}).filter(i => i.startsWith('org:')).map(i => i.slice(4)).filter(o => !byOrg[o]);
    let n = 0;
    const orgHtml = orgs.concat(extraOrgs).map(o => {
      const xs = (byOrg[o] || []).filter(x => !onlyFilled || anyText(key, x.id));
      const other = val(key, `org:${o}`);
      if (onlyFilled && !xs.length && !other.trim()) return '';
      n++;
      return `<h3>${n}. ${esc(o)}</h3>` + xs.map((x, i) => {
        const mm = Q.merged[x.mno];
        return `<div class="doc-q"><h4>${n}-${i + 1}. ${esc(trim(x.q, 140))}</h4>
          ${mm && mm.web ? `<p class="doc-lab">사전조사</p><p class="doc-pre">${para(trim(mm.web, 600))}</p>` : ''}
          <p class="doc-lab">사전 정리</p>${block(qtext(key, x.id))}
          <p class="doc-lab">현장 정리</p>${block(ftext(key, x.id))}</div>`;
      }).join('') + (other.trim() ? `<p class="doc-lab">기타 관찰</p>${block(other)}` : '');
    }).join('');
    return `
      <h1>KMU AHEAD 2027 해외 벤치마킹 연수<br>개인 결과보고서</h1>
      <table class="doc-info"><tr><th>작성자</th><td>${esc(key)}</td><th>소속</th><td>${esc(m.dept || (qs[0] || {}).dept || '')}</td></tr>
        <tr><th>연구 주제</th><td colspan="3">${esc(m.title || '')}</td></tr>
        <tr><th>참여 모듈</th><td>${esc((m.modules || []).join(', '))}</td><th>연수 기간</th><td>2027. 1. 19. ~ 1. 30.</td></tr></table>
      <h2>${SUMS[0][1]}</h2>${block(val(key, SUMS[0][0]))}
      <h2>Ⅱ. 기관별 방문 결과</h2>${orgHtml || '<p class="doc-empty">(작성 전)</p>'}
      ${SUMS.slice(1).map(s => `<h2>${s[1]}</h2>${block(val(key, s[0]))}`).join('')}`;
  }
  function docModule(mod, onlyFilled) {
    const key = 'M:' + mod;
    const qs = Q.orig.filter(x => x.field === mod);
    const mem = people().filter(k => (meta(k).modules || []).includes(mod));
    const byOrg = groupBy(qs, 'org');
    let n = 0;
    const orgHtml = Object.keys(byOrg).sort((a, b) => orgRank(a) - orgRank(b)).map(o => {
      const xs = byOrg[o].filter(x => !onlyFilled || anyText(x.name, x.id));
      if (!xs.length) return ''; n++;
      return `<h3>${n}. ${esc(o)}</h3>` + xs.map((x, i) => `<div class="doc-q"><h4>${n}-${i + 1}. ${esc(trim(x.q, 140))} <span class="doc-by">(${esc(x.name)})</span></h4>
        <p class="doc-lab">사전 정리</p>${block(qtext(x.name, x.id))}
        <p class="doc-lab">현장 정리</p>${block(ftext(x.name, x.id))}</div>`).join('');
    }).join('');
    const memIns = mem.filter(k => !onlyFilled || val(k, 'sum:insight').trim()).map(k => `<h4>${esc(k)} ${meta(k).title ? `— ${esc(meta(k).title)}` : ''}</h4>${block(val(k, 'sum:insight'))}`).join('');
    return `
      <h1>KMU AHEAD 2027 해외 벤치마킹 연수<br>${esc(mod)} 모듈 결과보고서</h1>
      <table class="doc-info"><tr><th>모듈</th><td>${esc(mod)}</td><th>연수 기간</th><td>2027. 1. 19. ~ 1. 30.</td></tr>
        <tr><th>참여자</th><td colspan="3">${esc(mem.join(', ') || '')}</td></tr></table>
      <h2>Ⅰ. 모듈 개요 및 목적</h2>${block(val(key, 'sum:intro'))}
      <h2>Ⅱ. 기관별 주요 내용</h2>${orgHtml || '<p class="doc-empty">(작성 전)</p>'}
      <h2>Ⅲ. 종합 시사점</h2>${block(val(key, 'sum:insight'))}
      ${memIns ? `<h3>참여자별 시사점</h3>${memIns}` : ''}
      <h2>Ⅳ. 우리 대학 적용 방안</h2>${block(val(key, 'sum:apply'))}
      <h2>Ⅴ. 향후 과제 및 제언</h2>${block(val(key, 'sum:plan'))}`;
  }
  /* ── 한글(HWP) 붙여넣기용 개조식 보고서 ── */
  const outBtn = (key) => `<button type="button" class="rp-out" data-preview="${esc(key)}">📄 보고서 형태로 출력하기<small>적은 내용을 보고서 문체(□ ○ - · ~함/~임)로 다듬어 한글(HWP)에 바로 붙여 넣을 수 있게 만들어요</small></button>`;
  const P = window.QPOLISH;
  // 메모 → 블록 (base: 이 메모의 큰 항목 단계, 1=□ 2=○ 3=-)
  const memoLis = (raw, base) => P.items(raw).map(it => ({ t: 'li', lv: Math.min(4, base + it.lv), s: it.s }));
  const TODO = { t: 'todo', s: '(작성 예정)' };
  // 질문 하나 → ○ 사전조사 결과 / ○ 현장 확인 결과
  function qBlocks(B, key, x, o, maxWeb) {
    const pre = qtext(key, x.id), fld = ftext(key, x.id);
    if (o.pre) {
      let L = memoLis(pre, 3);
      if (!L.length) { const mm = Q.merged[x.mno]; if (mm && mm.web) L = P.research(mm.web, maxWeb).map(s => ({ t: 'li', lv: 3, s })); }
      if (L.length) { B.push({ t: 'li', lv: 2, s: '사전조사 결과' }); B.push(...L); }
    }
    const F = memoLis(fld, 3);
    if (F.length) { B.push({ t: 'li', lv: 2, s: '현장 확인 결과' }); B.push(...F); }
    else if (!o.pre || !pre.trim()) B.push({ t: 'todo', s: '(현장 확인 예정)', lv: 2 });
  }
  function hwpPerson(key, o) {
    const m = meta(key), qs = qsOf(key), B = [];
    const byOrg = groupBy(qs, 'org');
    const orgs = Object.keys(byOrg).sort((a, b) => orgRank(a) - orgRank(b));
    const extraOrgs = Object.keys(rep[key] || {}).filter(i => i.startsWith('org:')).map(i => i.slice(4)).filter(x => !byOrg[x]);
    B.push({ t: 'title', s: 'KMU AHEAD 2027 해외 벤치마킹 연수 개인 결과보고서' });
    B.push({ t: 'info', rows: [['작 성 자', key, '소 속', m.dept || (qs[0] || {}).dept || ''], ['연구 주제', m.title || '', null], ['참여 모듈', (m.modules || []).join(', '), '연수 기간', '2027. 1. 19. ~ 1. 30.']] });
    const sec = (title, raw) => { B.push({ t: 'h1', s: title }); const L = memoLis(raw, 1); B.push(...(L.length ? L : [TODO])); };
    sec(SUMS[0][1], val(key, SUMS[0][0]));
    B.push({ t: 'h1', s: 'Ⅱ. 기관별 방문 결과' });
    let n = 0;
    orgs.concat(extraOrgs).forEach(org => {
      const xs = (byOrg[org] || []).filter(x => !o.only || anyText(key, x.id));
      const other = val(key, `org:${org}`);
      if (o.only && !xs.length && !other.trim()) return;
      B.push({ t: 'h2', s: `${++n}. ${org}` });
      xs.forEach(x => {
        B.push({ t: 'li', lv: 1, s: '질의: ' + P.question(x.q) });
        qBlocks(B, key, x, o, 3);
      });
      if (other.trim()) { B.push({ t: 'li', lv: 1, s: '기타 관찰 사항' }); B.push(...memoLis(other, 2)); }
    });
    if (!n) B.push(TODO);
    SUMS.slice(1).forEach(s => sec(s[1], val(key, s[0])));
    return B;
  }
  function hwpModule(mod, o) {
    const key = 'M:' + mod, B = [];
    const qs = Q.orig.filter(x => x.field === mod);
    const mem = people().filter(k => (meta(k).modules || []).includes(mod));
    B.push({ t: 'title', s: `KMU AHEAD 2027 해외 벤치마킹 연수 ${mod} 모듈 결과보고서` });
    B.push({ t: 'info', rows: [['모 듈', mod, '연수 기간', '2027. 1. 19. ~ 1. 30.'], ['참 여 자', mem.join(', '), null]] });
    const sec = (title, raw) => { B.push({ t: 'h1', s: title }); const L = memoLis(raw, 1); B.push(...(L.length ? L : [TODO])); };
    sec('Ⅰ. 모듈 개요 및 목적', val(key, 'sum:intro'));
    B.push({ t: 'h1', s: 'Ⅱ. 기관별 주요 내용' });
    const byOrg = groupBy(qs, 'org'); let n = 0;
    Object.keys(byOrg).sort((a, b) => orgRank(a) - orgRank(b)).forEach(org => {
      const xs = byOrg[org].filter(x => !o.only || anyText(x.name, x.id));
      if (!xs.length) return;
      B.push({ t: 'h2', s: `${++n}. ${org}` });
      xs.forEach(x => {
        B.push({ t: 'li', lv: 1, s: `질의: ${P.question(x.q)} (${x.name})` });
        qBlocks(B, x.name, x, o, 2);
      });
    });
    if (!n) B.push(TODO);
    sec('Ⅲ. 종합 시사점', val(key, 'sum:insight'));
    const ins = mem.filter(k => val(k, 'sum:insight').trim());
    if (ins.length) {
      B.push({ t: 'li', lv: 1, s: '참여자별 시사점' });
      ins.forEach(k => { B.push({ t: 'li', lv: 2, s: k + (meta(k).title ? ` (${meta(k).title})` : '') }); B.push(...memoLis(val(k, 'sum:insight'), 3)); });
    }
    sec('Ⅳ. 우리 대학 적용 방안', val(key, 'sum:apply'));
    sec('Ⅴ. 향후 과제 및 제언', val(key, 'sum:plan'));
    return B;
  }
  // 한글에 붙였을 때도 모양이 살도록 글꼴·여백을 태그마다 직접 적어요
  const F_BODY = "font-family:'휴먼명조','HCR Batang','바탕',Batang,serif;", F_HEAD = "font-family:'HY헤드라인M','HYHeadLine-Medium','맑은 고딕','Malgun Gothic',sans-serif;";
  const BUL = { 1: '□', 2: '○', 3: '-', 4: '·' }, IND = { 1: 0, 2: 15, 3: 30, 4: 45 }, PT = { 1: 15, 2: 15, 3: 14, 4: 14 };
  function hwpRender(B) {
    let html = '', text = '';
    for (const b of B) {
      if (b.t === 'title') {
        html += `<p style="${F_HEAD}font-size:20pt;font-weight:bold;text-align:center;margin:0 0 16pt;line-height:140%">${esc(b.s)}</p>`;
        text += b.s + '\n\n';
      } else if (b.t === 'info') {
        html += `<table style="border-collapse:collapse;width:100%;margin:0 0 14pt" border="1" cellspacing="0" cellpadding="5">` + b.rows.map(r => `<tr>` + (r[2] === null
          ? `<td style="${F_BODY}font-size:12pt;font-weight:bold;background:#e8edf5;border:1px solid #777;width:16%;text-align:center">${esc(r[0])}</td><td colspan="3" style="${F_BODY}font-size:12pt;border:1px solid #777">${esc(r[1])}</td>`
          : `<td style="${F_BODY}font-size:12pt;font-weight:bold;background:#e8edf5;border:1px solid #777;width:16%;text-align:center">${esc(r[0])}</td><td style="${F_BODY}font-size:12pt;border:1px solid #777;width:34%">${esc(r[1])}</td><td style="${F_BODY}font-size:12pt;font-weight:bold;background:#e8edf5;border:1px solid #777;width:16%;text-align:center">${esc(r[2])}</td><td style="${F_BODY}font-size:12pt;border:1px solid #777">${esc(r[3])}</td>`) + `</tr>`).join('') + `</table>`;
        text += b.rows.map(r => r[2] === null ? `${r[0]} : ${r[1]}` : `${r[0]} : ${r[1]}    ${r[2]} : ${r[3]}`).join('\n') + '\n\n';
      } else if (b.t === 'h1') {
        html += `<p style="${F_HEAD}font-size:16pt;font-weight:bold;margin:18pt 0 6pt;line-height:150%">${esc(b.s)}</p>`;
        text += b.s + '\n';
      } else if (b.t === 'h2') {
        html += `<p style="${F_HEAD}font-size:15pt;margin:12pt 0 4pt;line-height:150%">${esc(b.s)}</p>`;
        text += ' ' + b.s + '\n';
      } else if (b.t === 'li') {
        const lv = b.lv, mark = BUL[lv];
        html += `<p style="${F_BODY}font-size:${PT[lv]}pt;margin:0 0 3pt ${IND[lv] + 14}pt;text-indent:-14pt;line-height:160%;text-align:left">${mark} ${esc(b.s)}</p>`;
        text += ' '.repeat(1 + (lv - 1) * 2) + mark + ' ' + b.s + '\n';
      } else if (b.t === 'todo') {
        const lv = b.lv || 1;
        html += `<p style="${F_BODY}font-size:13pt;color:#999;margin:0 0 3pt ${IND[lv] + 14}pt;line-height:160%">${esc(b.s)}</p>`;
        text += ' '.repeat(1 + (lv - 1) * 2) + b.s + '\n';
      }
    }
    return { html, text: text.replace(/\n{3,}/g, '\n\n').trim() + '\n' };
  }

  let docKey = null, docOut = null;
  function openDoc(key) {
    docKey = key;
    const only = $('#rpOnly').checked, polish = $('#rpPolish').checked, pre = $('#rpPre').checked;
    $('#rpPreLab').hidden = !polish;
    $('#rpDocWrap').classList.toggle('hwp', polish);
    if (polish) {
      docOut = hwpRender(key.startsWith('M:') ? hwpModule(key.slice(2), { only, pre }) : hwpPerson(key, { only, pre }));
      $('#rpDoc').innerHTML = docOut.html;
    } else {
      docOut = null;
      $('#rpDoc').innerHTML = key.startsWith('M:') ? docModule(key.slice(2), only) : docPerson(key, only);
    }
    if (!$('#rpDocWrap').classList.contains('show')) $('#rpDocWrap').scrollTop = 0;
    $('#rpDocWrap').classList.add('show'); document.body.classList.add('rp-doc-open');
  }
  const closeDoc = () => { $('#rpDocWrap').classList.remove('show'); document.body.classList.remove('rp-doc-open'); docKey = null; };
  const DOC_CSS = `body{font-family:'맑은 고딕','Malgun Gothic',sans-serif;font-size:11pt;line-height:1.6;color:#111}h1{font-size:18pt;text-align:center;line-height:1.35}h2{font-size:14pt;border-bottom:2px solid #1f3864;padding-bottom:3px;margin-top:22pt}h3{font-size:12pt;color:#1f3864;margin-top:14pt}h4{font-size:11pt;margin:10pt 0 4pt}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:5px 8px;font-size:10.5pt;text-align:left}th{background:#eef2f8;width:14%}.doc-lab{font-weight:bold;color:#555;margin:6pt 0 2pt;font-size:10pt}.doc-pre{color:#555;font-size:10pt}.doc-empty{color:#999}.doc-by{font-weight:normal;color:#666}`;
  function docName() { return (docKey.startsWith('M:') ? `KMU_AHEAD_2027_${docKey.slice(2)}모듈_결과보고서` : `KMU_AHEAD_2027_개인결과보고서_${docKey}`); }
  function downloadDoc() {
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(docName())}</title><style>${DOC_CSS}</style></head><body>${$('#rpDoc').innerHTML}</body></html>`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + html], { type: 'application/msword' }));
    a.download = docName() + '.doc'; document.body.appendChild(a); a.click(); a.remove();
    S.toast('워드 파일로 내려받았어요 📄');
  }
  async function copyDoc() {
    const html = $('#rpDoc').innerHTML, text = docOut ? docOut.text : $('#rpDoc').innerText;
    const wrapped = docOut ? `<html><head><meta charset="utf-8"></head><body>${html}</body></html>` : `<style>${DOC_CSS}</style>` + html;
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([wrapped], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]); }
    catch (e) { if (!fallbackCopy(html, true)) { try { await navigator.clipboard.writeText(text); } catch (e2) { return S.toast('복사하지 못했어요. 내용을 직접 선택해 복사해 주세요'); } } }
    S.toast('복사했어요! 한글(HWP)에서 Ctrl+V 하세요 📋');
  }
  async function copyText() {
    const text = docOut ? docOut.text : $('#rpDoc').innerText;
    try { await navigator.clipboard.writeText(text); }
    catch (e) { if (!fallbackCopy(text, false)) return S.toast('복사하지 못했어요. 내용을 직접 선택해 복사해 주세요'); }
    S.toast('글자만 복사했어요! 한글 서식에 맞춰 붙여 넣으세요 📝');
  }
  // 클립보드 권한이 막힌 브라우저용
  function fallbackCopy(content, rich) {
    const box = document.createElement(rich ? 'div' : 'textarea');
    box.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    if (rich) { box.contentEditable = 'true'; box.innerHTML = content; } else box.value = content;
    document.body.appendChild(box);
    let ok = false;
    try {
      if (rich) { const r = document.createRange(); r.selectNodeContents(box); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      else box.select();
      ok = document.execCommand('copy');
    } catch (e) {}
    box.remove(); return ok;
  }

  /* ── 공통 렌더 ── */
  function render() {
    if (!Q) return;
    if (view.key && view.key.startsWith('M:')) renderModule(view.key.slice(2));
    else if (view.key) renderPerson(view.key);
    else renderHome();
    document.querySelectorAll('#rpBody textarea').forEach(t => { if (t.value) t.style.height = Math.min(t.scrollHeight + 2, 640) + 'px'; });
    if (dirty.size) setStatus([...dirty.values()].some(v => v.fail || v.old) ? 'fail' : 'saving');
  }
  function go(key) { view.key = key; $('#reports').classList.toggle('rp-editing', !!key); render(); $('#reports').scrollTop = 0; }

  async function refresh(first) {
    if (!Q || Q.stale || (first && Date.now() - Q.at > 600000)) { const had = !!Q, ok = await loadQuestions(); if (!Q) { $('#rpBody').innerHTML = '<p class="muted center">질문 시트를 불러오지 못했어요. 인터넷이 연결되면 자동으로 다시 불러올게요.</p>'; return; } if (ok && !had) first = true; }
    if (!await loadRep() && !first) return;
    // 입력 중인 화면은 다시 그리지 않아요 (커서가 튀지 않게). 목록 화면은 새로 고치고, 작성 화면은 달라진 칸만 바꿔요
    if (first || (!view.key && !($('#rpPick') && !$('#rpPick').hidden))) render(); else syncFields();
  }

  function build() {
    const root = $('#reports');
    root.innerHTML = `
      <div class="rp-col">
        <header class="feed-top">
          <div class="brand-kicker">KMU AHEAD 2027 · 결과보고서 노트</div>
          <h1>개인 · 모듈별 보고서 <span>Report notebooks</span></h1>
          <p class="feed-sub">연수가 끝나면 <b>개인 보고서</b>와 <b>교육·행정·재정 모듈 보고서</b>를 내야 해요. 생각날 때마다 여기에 적어 두면, 버튼 하나로 보고서 형태로 정리돼요.<br>
            <span>내 이름으로 만들면 사전질문지에 쓴 질문과 사전조사·현장질문이 자동으로 들어와요. 적는 즉시 저장되고, 팀원 모두 볼 수 있어요.</span></p>
          <div class="feed-meta"><div class="live"><i></i><b id="rpLive">불러오는 중 · Loading</b></div><button class="me-chip" id="rpMe" type="button"></button></div>
        </header>
        <div id="rpBody"><p class="muted center">질문을 불러오는 중이에요…</p></div>
      </div>
      <div class="rp-docwrap" id="rpDocWrap">
        <div class="rp-docbar">
          <button class="lnk" data-closedoc>‹ 돌아가기</button>
          <label class="rp-only"><input type="checkbox" id="rpPolish" checked> ✨ 보고서 문체로 다듬기</label>
          <label class="rp-only" id="rpPreLab"><input type="checkbox" id="rpPre" checked> 사전조사 넣기</label>
          <label class="rp-only"><input type="checkbox" id="rpOnly" checked> 작성한 것만</label>
          <span class="sp"></span>
          <button type="button" class="hot" data-copy>📋 한글에 붙여넣기용 복사</button>
          <button type="button" data-copytxt>📝 글자만 복사</button>
          <button type="button" data-dl>⬇ 파일(.doc)</button>
          <button type="button" data-print>🖨 인쇄 · PDF</button>
        </div>
        <p class="rp-dochint">한글(HWP)을 열고 <b>Ctrl+V</b> 하면 □ ○ - 단계와 휴먼명조 글꼴이 그대로 붙어요. 모양이 어긋나면 「📝 글자만 복사」로 붙인 뒤 기관 양식에 맞춰 주세요. 다듬기는 말끝·군말만 바꾸는 자동 정리라 <b>꼭 한 번 읽어 보고</b> 고쳐 주세요. 원래 적은 글은 그대로 남아 있어요.</p>
        <article class="rp-doc" id="rpDoc"></article>
      </div>`;
    const paintMe = () => { const n = S.getName(); $('#rpMe').innerHTML = n ? `나 <b>${esc(n)}</b> <i>✎</i>` : '이름 정하기 <i>✎</i>'; };
    S.onName(paintMe); paintMe();

    root.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('#rpMe')) return S.askName();
      const tb = t.closest('[data-tab]'); if (tb) { view.tab = tb.dataset.tab; return render(); }
      if (t.closest('[data-add]')) { const pk = $('#rpPick'); pk.hidden = !pk.hidden; return; }
      const nw = t.closest('[data-new]'); if (nw) return createFor(nw.dataset.new);
      const op = t.closest('[data-open]'); if (op) return go(op.dataset.open);
      const md = t.closest('[data-mod]'); if (md) return go('M:' + md.dataset.mod);
      if (t.closest('[data-back]')) return go(null);
      const pv = t.closest('[data-preview]'); if (pv) return openDoc(pv.dataset.preview);
      if (t.closest('[data-closedoc]')) return closeDoc();
      if (t.closest('[data-print]')) return window.print();
      if (t.closest('[data-dl]')) return downloadDoc();
      if (t.closest('[data-copy]')) return copyDoc();
      if (t.closest('[data-copytxt]')) return copyText();
      const fqb = t.closest('[data-fq]'); if (fqb) return showFq(fqb.dataset.fq);
      const fqc = t.closest('[data-fqclose]'); if (fqc) { fqShown.delete(fqc.dataset.fqclose); $('#rpFq').innerHTML = ''; return; }
      const fqp = t.closest('[data-fqcopy]'); if (fqp) {
        const txt = fqText(fqp.dataset.fqcopy);
        try { await navigator.clipboard.writeText(txt); } catch (e2) { if (!fallbackCopy(txt, false)) return S.toast('복사하지 못했어요'); }
        return S.toast('현장질문 목록을 복사했어요 📋');
      }
      const jp = t.closest('[data-jump]'); if (jp) { e.preventDefault(); const s = root.querySelector(`.rp-sec[data-sec="${jp.dataset.jump}"]`); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      const mt = t.closest('[data-modtoggle]'); if (mt) {
        const key = view.key, m = meta(key), mod = mt.dataset.modtoggle;
        m.modules = (m.modules || []).includes(mod) ? m.modules.filter(x => x !== mod) : [...(m.modules || []), mod];
        mt.classList.toggle('on'); return queueSave(key, 'meta', JSON.stringify(m));
      }
      const dl = t.closest('[data-delrep]'); if (dl) {
        if (!confirm(`${dl.dataset.delrep} 님의 보고서 노트를 모두 지울까요? 되돌릴 수 없어요.`)) return;
        dl.disabled = true; const key = dl.dataset.delrep, r = await S.call({ action: 'repdel', key }, 40000);
        if (!r || !r.ok) { dl.disabled = false; return S.toast('지우지 못했어요. 인터넷을 확인하고 다시 해 주세요'); }
        [dirty, recent].forEach(mp => [...mp.keys()].forEach(k => { if (cut(k)[0] === key) mp.delete(k); })); keepBoth();
        delete rep[key]; go(null); S.toast('지웠어요');
      }
    });
    root.addEventListener('submit', (e) => {
      const f = e.target.closest('[data-newform]'); if (!f) return; e.preventDefault();
      const v = S.cleanName(f.querySelector('input').value); if (v) createFor(v);
    });
    root.addEventListener('change', (e) => {
      if (e.target.closest('#rpPolish, #rpPre, #rpOnly') && docKey) openDoc(docKey);
    });
    root.addEventListener('input', (e) => {
      const t = e.target;
      if (t.matches('textarea[data-k]')) {
        queueSave(t.dataset.k, t.dataset.i, t.value);
        t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 640) + 'px';
      } else if (t.matches('input[data-meta]')) {
        const key = view.key, m = meta(key); m[t.dataset.meta] = t.value.slice(0, 200); queueSave(key, 'meta', JSON.stringify(m));
      }
    });
  }

  function createFor(name) {
    if (!name) return;
    if (!rep[name] || !rep[name].meta) {
      const dept = (qsOf(name)[0] || {}).dept || '';
      const field = (qsOf(name)[0] || {}).field;
      queueSave(name, 'meta', JSON.stringify({ title: '', dept, modules: field ? [field] : [] }));
    }
    if (!S.getName()) S.setName(name);
    go(name);
  }

  async function enter() {
    document.body.classList.add('mode-reports'); active = true;
    if (!built) { build(); built = true; }
    clearInterval(timer); timer = setInterval(() => { if (!document.hidden) refresh(false); }, POLL_MS);
    await refresh(true);
  }
  function exit() { document.body.classList.remove('mode-reports'); active = false; clearInterval(timer); closeDoc(); }
  // 뒤로 가기: 보고서 미리보기 → 작성 화면 → 목록 순서로
  const back = () => { if (docKey) { closeDoc(); return true; } if (view.key) { go(null); return true; } return false; };
  window.QREPORTS = { enter, exit, back };
})();
