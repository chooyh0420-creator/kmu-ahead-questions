(() => {
  'use strict';
  // 왼쪽 메뉴 전환 · left-menu mode switching
  const MODES = ['questions', 'schedule', 'talk', 'meetings', 'places', 'packing', 'photos', 'expense', 'reports'];
  const PAGE = { schedule: 'QSCHED', talk: 'QTALK', meetings: 'QMEET', places: 'QPLACES', packing: 'QPACK', photos: 'QPHOTOS', expense: 'QEXPENSE', reports: 'QREPORTS' };
  const $ = (q) => document.querySelector(q);
  const url = (m) => m === 'questions' ? location.pathname : '#' + m;
  let mode = 'questions';
  // how: 'pop' = 뒤로 가기로 옮겨 온 경우 (주소를 다시 쌓지 않아요)
  function setMode(next, how) {
    if (!MODES.includes(next) || next === mode) return;
    if (window.QMAP?.isOpen()) window.QMAP.close();
    window[PAGE[mode]]?.exit();
    window[PAGE[next]]?.enter();
    mode = next;
    document.querySelectorAll('.rail-btn').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    if (how !== 'pop') try { history[how === 'first' ? 'replaceState' : 'pushState']({ m: mode }, '', url(mode)); } catch (e) {}
  }
  document.querySelectorAll('.rail-btn').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));

  /* ── 휴대폰 '뒤로' 버튼: 열린 창을 먼저 닫고, 그다음 앞서 보던 메뉴로 ── */
  const click = (q) => () => $(q).click();
  const LAYERS = [      // 위에 뜨는 것부터 [열려 있을 때의 모양, 닫는 방법]
    ['.idm.show', click('.idm .idm-x')], ['#film.show', click('#film [data-x]')],
    ['#tkOk.show', click('#tkOk [data-okx]')], ['#tkSave.show', click('#tkSave [data-savex]')], ['#tkShow.show', click('#tkShow [data-x]')],
    ['#phLb.show', click('#phLb [data-x]')], ['#phUp.show', click('#phUp [data-cancel]')],
    ['#exEdit.show', click('#exEdit [data-close]')], ['#mModal.show', click('#mClose')]];
  function closeTop() {
    for (const [q, shut] of LAYERS) if ($(q)) { shut(); return true; }
    if (mode === 'reports' && window.QREPORTS?.back()) return true;
    if (window.QMAP?.isOpen()) { window.QMAP.close(); return true; }
    return false;
  }
  addEventListener('popstate', (e) => {
    if (closeTop()) { try { history.pushState({ m: mode }, '', url(mode)); } catch (e2) {} return; }
    if (e.state?.guard) return history.back();
    const h = location.hash.slice(1); setMode(MODES.includes(h) ? h : 'questions', 'pop');
  });
  // 맨 처음 화면에서도 '뒤로'가 열린 창부터 닫게, 처음 누를 때 자리를 하나 마련해 둬요
  addEventListener('click', () => { try { history.replaceState({ guard: 1 }, '', location.href); history.pushState({ m: mode }, '', url(mode)); } catch (e) {} }, { once: true, capture: true });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (MODES.includes(h)) setMode(h, 'pop'); });
  const h = location.hash.slice(1);
  if (MODES.includes(h) && h !== 'questions') setTimeout(() => setMode(h, 'first'), 300);
  window.QMODE = { setMode, get: () => mode };

  /* ── 인터넷이 끊겼을 때 ── */
  const pill = document.createElement('div'); pill.className = 'off-pill'; pill.setAttribute('role', 'status'); document.body.appendChild(pill);
  const net = (say) => {
    const off = !navigator.onLine; document.body.classList.toggle('off', off); pill.textContent = off ? '📴 인터넷 없음 · 저장해 둔 내용을 보여 줘요' : '';
    if (say) window.QSHARE?.toast(off ? '인터넷이 끊겼어요. 적은 내용은 이 기기에 두었다가 연결되면 올릴게요' : '인터넷이 다시 연결됐어요 📶');
  };
  addEventListener('online', () => net(true)); addEventListener('offline', () => net(true)); net(false);

  /* ── 인터넷 없이도 열리게 파일을 기기에 담아 둬요 (sw.js) ── */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => {
      if (navigator.connection?.saveData) return;
      // 준비된 질문을 읽어 주는 영어 음성(약 4MB)도 조용히 받아 둬요
      setTimeout(async () => { for (let i = 1; i <= 4 && navigator.onLine; i++) await fetch(`voice-${i}.bin?v=1`).then(r => r.arrayBuffer()).catch(() => {}); }, 9000);
    }).catch(() => {});
  });
})();
