/* 사진 모음 · shared photo album (사진은 구글 드라이브 폴더, 목록은 시트 '사진' 탭) */
(() => {
  'use strict';
  const S = window.QSHARE;
  const esc = S.esc;
  const $ = (q, r = document) => r.querySelector(q);
  const POLL_MS = 30000;
  const MAX_EDGE = 2048, QUALITY = 0.85, AVG_MB = 0.6;

  // 앨범: 출국 전 + 일정 날짜별 + 기타
  const ALBUMS = [['pre', '출국 전', 'Before'],
    ['1/19', '1/19(화) 출국·금문교'], ['1/20', '1/20(수) 스탠퍼드'], ['1/21', '1/21(목) 미네르바·NASA·애플'],
    ['1/22', '1/22(금) 버클리·인텔'], ['1/23', '1/23(토) 자유일'], ['1/24', '1/24(일) 자유일'],
    ['1/25', '1/25(월) OpenAI·SF State'], ['1/26', '1/26(화) 구글·PnP·SJSU'], ['1/27', '1/27(수) 레드우즈·산타크루즈'],
    ['1/28', '1/28(목) SF 시티투어·귀국'], ['etc', '기타']];
  const albumName = (k) => (ALBUMS.find(a => a[0] === k) || [k, k])[1];
  const defaultAlbum = () => {
    const d = new Date(); const m = d.getMonth() + 1, day = d.getDate();
    if (d.getFullYear() === 2027 && m === 1 && day >= 19 && day <= 28) return `1/${day}`;
    if (d.getFullYear() < 2027 || (m === 1 && day < 19)) return 'pre';
    return 'etc';
  };
  const thumb = (id, w = 600) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`;
  const big = (id) => `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w2000`;
  const down = (id) => `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;

  let rows = [], album = 'all', who = 'all', active = false, timer = 0, built = false, quota = null;
  let pending = [];   // 올리는 중인 사진 {tmp, url, album, name, caption, state}
  let lbIndex = -1, viewList = [];

  function list() {
    return rows.filter(p => (album === 'all' || p.album === album) && (who === 'all' || p.name === who));
  }

  async function refresh() {
    const r = await S.read(S.TAB.photo, null, '파일ID');
    if (r === null) { $('#phLive').textContent = '연결이 잠시 불안정해요 · Retrying'; $('#phLive').parentElement.classList.add('err'); return; }
    $('#phLive').parentElement.classList.remove('err');
    rows = r.filter(x => x[0]).map(x => ({ id: x[0], album: x[1], name: x[2], caption: x[3], time: x[4], w: +x[5] || 0, h: +x[6] || 0, bytes: +x[7] || 0, place: x[8] || '', taken: x[9] || '' }))
      .sort((a, b) => String(b.time).localeCompare(String(a.time)));
    // 시트에 들어온 사진은 '올리는 중' 목록에서 빼기
    const done = new Set(rows.map(p => p.name + '|' + p.album + '|' + p.bytes));
    pending = pending.filter(p => !(p.state === 'sent' && done.has(p.name + '|' + p.album + '|' + p.bytes)) && Date.now() - p.t < 180000);
    const t = new Date();
    $('#phLive').textContent = `실시간 연동 · Live ${t.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}`;
    paint();
  }

  async function loadQuota() {
    const q = await S.ask('quota');
    if (q && q.ok && q.limit) { quota = q; paintQuota(); }
    else { $('#phQuota').innerHTML = '<span class="muted">저장 공간 정보를 불러오지 못했어요</span>'; }
  }
  const gb = (b) => (b / 1024 ** 3).toFixed(1);
  function paintQuota() {
    if (!quota) return;
    const left = Math.max(0, quota.limit - quota.used), pct = Math.min(100, quota.used / quota.limit * 100);
    const ours = rows.reduce((s, p) => s + p.bytes, 0);
    $('#phQuota').innerHTML = `
      <div class="q-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
      <div class="q-tx"><b>남은 공간 약 ${gb(left)}GB</b> / 전체 ${gb(quota.limit)}GB · 사진 약 <b>${Math.floor(left / (AVG_MB * 1024 ** 2)).toLocaleString()}장</b> 더 올릴 수 있어요
        <small>${quota.all ? '구글 계정 전체(드라이브·지메일·포토 합산) 기준 · ' : ''}우리 앨범 ${rows.length}장 · ${(ours / 1024 ** 2).toFixed(1)}MB 사용 · 사진은 올릴 때 자동으로 줄여서(긴 변 2048px) 한 장에 평균 0.3~1MB예요</small></div>`;
  }

  function paint() {
    // 앨범 칩 (사진 수)
    const cnt = {}; rows.forEach(p => { cnt[p.album] = (cnt[p.album] || 0) + 1; });
    $('#phAlbums').innerHTML = `<button data-al="all" class="${album === 'all' ? 'on' : ''}">전체 <em>${rows.length}</em></button>` +
      ALBUMS.map(([k, ko]) => `<button data-al="${esc(k)}" class="${album === k ? 'on' : ''}">${esc(ko)}${cnt[k] ? ` <em>${cnt[k]}</em>` : ''}</button>`).join('');
    const names = [...new Set(rows.map(p => p.name))];
    $('#phWho').innerHTML = `<option value="all">모두가 올린 사진</option>` + names.map(n => `<option value="${esc(n)}" ${who === n ? 'selected' : ''}>${esc(n)}</option>`).join('');
    viewList = list();
    const pend = pending.filter(p => album === 'all' || p.album === album);
    const html = pend.map(p => `
      <figure class="ph pend ${p.state === 'fail' ? 'fail' : ''}"><img src="${p.url}" alt=""><figcaption>${p.state === 'fail' ? '올리지 못했어요 · 다시 시도해 주세요' : (p.state === 'sent' ? '시트에 반영 중…' : '올리는 중…')}</figcaption><span class="spin"></span></figure>`).join('') +
      viewList.map((p, i) => `
      <figure class="ph" data-i="${i}">
        <img src="${thumb(p.id)}" alt="${esc(p.caption || albumName(p.album))}" loading="lazy" referrerpolicy="no-referrer">
        <figcaption><b>${esc(p.name)}</b>${p.caption ? ' · ' + esc(p.caption) : ''}</figcaption>
      </figure>`).join('');
    $('#phGrid').innerHTML = html || `<div class="ph-empty">📷<p>${album === 'all' ? '아직 올린 사진이 없어요. 첫 사진을 올려 주세요!' : '이 앨범에는 아직 사진이 없어요'}</p><button class="btn-main" type="button" data-up>+ 사진 올리기</button></div>`;
    paintQuota();
  }

  /* ── 올리기 · upload ── */
  async function shrink(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { bmp = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); }); }
    const w0 = bmp.width, h0 = bmp.height, k = Math.min(1, MAX_EDGE / Math.max(w0, h0));
    const w = Math.round(w0 * k), h = Math.round(h0 * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', QUALITY));
    const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    return { b64, w, h, bytes: blob.size, url: URL.createObjectURL(blob) };
  }

  /* 사진 속 정보(찍은 시각·위치)로 방문지를 찾아요. 위치 좌표 자체는 저장하지 않고 '스탠퍼드' 같은 장소 이름만 남겨요 */
  async function exif(file) {
    try {
      const u = new Uint8Array(await file.slice(0, 1500000).arrayBuffer()); let p = -1;
      for (let i = 0; i < u.length - 14; i++) if (u[i] === 69 && u[i + 1] === 120 && u[i + 2] === 105 && u[i + 3] === 102 && !u[i + 4] && !u[i + 5] && (u[i + 6] === 73 || u[i + 6] === 77) && u[i + 6] === u[i + 7]) { p = i + 6; break; }
      if (p < 0) return {};
      const v = new DataView(u.buffer, p), le = u[p] === 73, g2 = (o) => v.getUint16(o, le), g4 = (o) => v.getUint32(o, le);
      const ifd = (o) => { const m = {}; for (let i = 0, n = g2(o); i < n; i++) { const e = o + 2 + i * 12; m[g2(e)] = e; } return m; };
      const str = (e) => { const n = g4(e + 4), o = n > 4 ? g4(e + 8) : e + 8; let s = ''; for (let i = 0; i < n - 1; i++) s += String.fromCharCode(v.getUint8(o + i)); return s; };
      const deg = (e) => { const o = g4(e + 8), r = (k) => g4(o + k * 8) / (g4(o + k * 8 + 4) || 1); return r(0) + r(1) / 60 + r(2) / 3600; };
      const a = ifd(g4(4)), out = {};
      if (a[0x8769]) { const x = ifd(g4(a[0x8769] + 8)), e = x[0x9003] || x[0x9004]; if (e) { const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(str(e)); if (m) out.t = { y: +m[1], m: +m[2], d: +m[3], min: +m[4] * 60 + +m[5], s: `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}` }; } }
      if (a[0x8825]) { const x = ifd(g4(a[0x8825] + 8)); if (x[2] && x[4]) { const la = deg(x[2]) * (x[1] && str(x[1])[0] === 'S' ? -1 : 1), lo = deg(x[4]) * (x[3] && str(x[3])[0] === 'W' ? -1 : 1); if (la || lo) out.ll = [la, lo]; } }
      return out;
    } catch (e) { return {}; }
  }
  const dayOf = (al) => window.QSCHED?.DAYS?.find(d => d.d === al);
  const stopsOf = (al) => { const d = dayOf(al); return d ? [...new Set([...d.route, ...d.items.map(i => i.at)].filter(Boolean))] : []; };
  const tripDay = (t) => t && t.y === 2027 && t.m === 1 && t.d >= 19 && t.d <= 28 ? `1/${t.d}` : '';
  function guess(al, x) {
    const d = dayOf(al), P = window.QSCHED?.P; if (!d || !P) return '';
    if (x.ll) {
      const near = stopsOf(al).map(k => [k, Math.hypot(P[k].ll[0] - x.ll[0], (P[k].ll[1] - x.ll[1]) * 0.79) * 111]).sort((a, b) => a[1] - b[1])[0];
      return near && near[1] < 4 ? near[0] : '';
    }
    if (x.t && tripDay(x.t) === al) {          // 위치가 없으면 그 시각의 일정으로
      const at = d.items.filter(i => i.at && /^\d/.test(i.t)).map(i => { const m = (s) => { const q = /(\d+):(\d+)/.exec(s); return q ? +q[1] * 60 + +q[2] : 0; }; const s = m(i.t); return { k: i.at, s, e: /^~/.test(i.te) ? m(i.te) : s + 60 }; }).find(i => x.t.min >= i.s - 20 && x.t.min <= i.e + 30);
      return at ? at.k : '';
    }
    return '';
  }
  function placeOpts() {
    const box = $('#phUp'), al = box.querySelector('[name=al]').value, ks = stopsOf(al), P = window.QSCHED?.P || {};
    box.querySelector('[data-plw]').hidden = !ks.length;
    box.querySelector('[name=pl]').innerHTML = '<option value="auto">자동으로 찾기 (사진 정보 이용)</option>' + ks.map(k => `<option value="${k}">${esc(P[k].ko)}</option>`).join('') + '<option value="">정하지 않음</option>';
  }

  function openUpload(files) {
    const box = $('#phUp');
    box.querySelector('[data-files]').textContent = `${files.length}장 선택됨`;
    box.querySelector('[name=al]').value = album !== 'all' ? album : defaultAlbum(); placeOpts();
    if (album === 'all') exif(files[0]).then(x => { const d = tripDay(x.t); if (d && box._files === files) { box.querySelector('[name=al]').value = d; placeOpts(); } });
    box.querySelector('input[name=cap]').value = '';
    box._files = files; box.classList.add('show');
  }

  async function doUpload() {
    const box = $('#phUp'); const files = box._files || [];
    const nm = await S.ensureName(); if (!nm) return;
    const al = box.querySelector('[name=al]').value, pl = stopsOf(al).length ? box.querySelector('[name=pl]').value : '', cap = box.querySelector('input[name=cap]').value.trim().slice(0, 300);
    box.classList.remove('show');
    let okN = 0, bad = 0;
    for (const f of files) {
      if (!/^image\//.test(f.type) && !/\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)) { bad++; continue; }
      let s; const x = await exif(f), place = pl === 'auto' ? guess(al, x) : pl;
      try { s = await shrink(f); } catch (e) { bad++; continue; }
      const p = { tmp: Math.random(), url: s.url, album: al, name: nm, caption: cap, bytes: s.bytes, state: 'up', t: Date.now() };
      pending.unshift(p); paint();
      const r = await S.post({ action: 'photo', name: nm, album: al, caption: cap, mime: 'image/jpeg', data: s.b64, w: s.w, h: s.h, place, taken: x.t ? x.t.s : '' });
      p.state = r.ok ? 'sent' : 'fail'; if (r.ok) okN++; paint();
    }
    if (bad) S.toast(`${bad}장은 이 기기에서 열 수 없는 형식이라 건너뛰었어요 (JPG로 바꿔 올려 주세요)`);
    else if (okN) S.toast(`${okN}장을 보냈어요! 잠시 뒤 앨범에 보여요 📸`);
    if (okN) { album = al; setTimeout(refresh, 4000); setTimeout(refresh, 12000); setTimeout(loadQuota, 15000); }
  }

  /* ── 크게 보기 · lightbox ── */
  function openLb(i) {
    lbIndex = i; const p = viewList[i]; if (!p) return;
    const lb = $('#phLb');
    lb.querySelector('img').src = big(p.id);
    lb.querySelector('.lb-cap').innerHTML = `<b>${esc(p.name)}</b> · ${esc(albumName(p.album))}${p.place && window.QSCHED?.P?.[p.place] ? ' · 📍' + esc(window.QSCHED.P[p.place].ko) : ''}${p.caption ? `<br>${esc(p.caption)}` : ''}<small>${esc(S.ago(p.time))}</small>`;
    lb.querySelector('[data-dl]').href = down(p.id);
    lb.querySelector('[data-del]').hidden = p.name !== S.getName();
    lb.querySelector('.lb-n').textContent = `${i + 1} / ${viewList.length}`;
    lb.classList.add('show');
  }
  const closeLb = () => { $('#phLb').classList.remove('show'); lbIndex = -1; };
  const stepLb = (d) => { if (lbIndex < 0 || !viewList.length) return; openLb((lbIndex + d + viewList.length) % viewList.length); };
  async function delCur() {
    const p = viewList[lbIndex]; if (!p) return;
    if (!confirm('이 사진을 지울까요? 드라이브 휴지통으로 옮겨져요.')) return;
    await S.post({ action: 'photodel', id: p.id, name: S.getName() });
    rows = rows.filter(x => x.id !== p.id); closeLb(); paint(); S.toast('지웠어요');
    setTimeout(refresh, 5000);
  }

  function build() {
    const root = $('#photos');
    root.innerHTML = `
      <div class="ph-col">
        <header class="feed-top">
          <div class="brand-kicker">KMU AHEAD 2027 · 사진 모음</div>
          <h1>우리 사진첩 <span>Shared photo album</span></h1>
          <p class="feed-sub">연수에서 찍은 사진을 여기에 모아요. 날짜별 앨범으로 나눠지고, 누구나 크게 보고 내려받을 수 있어요.<br>
            <span>사진은 추윤호 님 구글 드라이브의 'KMU AHEAD 2027 사진모음' 폴더에 저장돼요. 링크가 있는 사람만 볼 수 있는 공개 방식이라, 민감한 사진은 올리지 말아 주세요.</span></p>
          <div class="feed-meta">
            <div class="live"><i></i><b id="phLive">불러오는 중 · Loading</b></div>
            <button class="me-chip" id="phMe" type="button"></button>
          </div>
          <div class="ph-quota" id="phQuota"><span class="muted">저장 공간 확인 중…</span></div>
        </header>
        <div class="feed-bar ph-bar">
          <div class="chips" id="phAlbums"></div>
          <div class="ph-tools">
            <select id="phWho" aria-label="올린 사람"></select>
            <button class="btn-film" type="button" data-film>🎬 여정 영상</button>
            <button class="btn-main" type="button" data-up>+ 사진 올리기</button>
          </div>
        </div>
        <div class="ph-grid" id="phGrid"></div>
        <p class="feed-foot">사진은 올릴 때 긴 변 2048px JPG로 줄여서 저장해요(원본 화질이 꼭 필요하면 드라이브 폴더에 직접 올려 주세요). 지우기는 올린 사람만 할 수 있어요.</p>
        <input type="file" id="phFile" accept="image/*" multiple hidden>
      </div>
      <div class="ph-up" id="phUp" role="dialog" aria-modal="true">
        <div class="ph-up-card">
          <h3>사진 올리기 <small data-files></small></h3>
          <label>앨범<select name="al">${ALBUMS.map(([k, ko]) => `<option value="${esc(k)}">${esc(ko)}</option>`).join('')}</select></label>
          <label data-plw>장소 <small>(여정 영상에서 이 장소에 도착하면 펼쳐져요)</small><select name="pl"></select></label>
          <label>한 줄 설명 <small>(선택)</small><input name="cap" maxlength="300" placeholder="예: 스탠퍼드 HAI 세미나실"></label>
          <div class="ph-up-btns"><button type="button" class="lnk" data-cancel>취소</button><button type="button" class="btn-main" data-go>올리기</button></div>
        </div>
      </div>
      <div class="ph-lb" id="phLb" role="dialog" aria-modal="true">
        <button class="lb-x" type="button" data-x aria-label="닫기">✕</button>
        <button class="lb-nav l" type="button" data-prev aria-label="이전">‹</button>
        <img alt="" referrerpolicy="no-referrer">
        <button class="lb-nav r" type="button" data-next aria-label="다음">›</button>
        <div class="lb-bot"><div class="lb-cap"></div><div class="lb-act"><span class="lb-n"></span><a data-dl target="_blank" rel="noopener">⬇ 내려받기</a><button type="button" data-del>🗑 지우기</button></div></div>
      </div>`;
    const paintMe = () => { const n = S.getName(); $('#phMe').innerHTML = n ? `나 <b>${esc(n)}</b> <i>✎</i>` : '이름 정하기 <i>✎</i>'; };
    root.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('[data-film]')) return window.QFILM?.open();
      if (t.closest('[data-up]')) { if (!(await S.ensureName())) return; return $('#phFile').click(); }
      const a = t.closest('#phAlbums button'); if (a) { album = a.dataset.al; return paint(); }
      const f = t.closest('.ph[data-i]'); if (f) return openLb(+f.dataset.i);
      if (t.closest('#phMe')) return S.askName();
      if (t.closest('[data-cancel]') || t === $('#phUp')) return $('#phUp').classList.remove('show');
      if (t.closest('[data-go]')) return doUpload();
      if (t.closest('[data-x]') || t === $('#phLb')) return closeLb();
      if (t.closest('[data-prev]')) return stepLb(-1);
      if (t.closest('[data-next]')) return stepLb(1);
      if (t.closest('[data-del]')) return delCur();
    });
    $('#phUp [name=al]').addEventListener('change', placeOpts);
    $('#phWho').addEventListener('change', (e) => { who = e.target.value; paint(); });
    $('#phFile').addEventListener('change', (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) openUpload(fs); });
    addEventListener('keydown', (e) => {
      if (!active || lbIndex < 0) return;
      if (e.key === 'Escape') closeLb(); if (e.key === 'ArrowLeft') stepLb(-1); if (e.key === 'ArrowRight') stepLb(1);
    });
    let sx = 0; const lbImg = $('#phLb img');
    lbImg.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    lbImg.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) stepLb(dx < 0 ? 1 : -1); });
    S.onName(paintMe); paintMe(); paint();
  }

  function enter() {
    document.body.classList.add('mode-photos'); active = true;
    if (!built) { build(); built = true; }
    refresh(); loadQuota();
    clearInterval(timer); timer = setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
  }
  function exit() { document.body.classList.remove('mode-photos'); active = false; clearInterval(timer); closeLb(); }
  window.QPHOTOS = { enter, exit };
})();
