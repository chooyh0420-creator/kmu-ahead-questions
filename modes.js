(() => {
  'use strict';
  // 왼쪽 메뉴 전환 · left-menu mode switching
  const MODES = ['questions', 'schedule', 'talk', 'meetings', 'places', 'packing', 'photos', 'expense', 'reports'];
  let mode = 'questions';
  function setMode(next) {
    if (!MODES.includes(next) || next === mode) return;
    if (window.QMAP?.isOpen()) window.QMAP.close();
    if (mode === 'schedule') window.QSCHED?.exit();
    if (mode === 'talk') window.QTALK?.exit();
    if (mode === 'meetings') window.QMEET?.exit();
    if (mode === 'places') window.QPLACES?.exit();
    if (mode === 'packing') window.QPACK?.exit();
    if (mode === 'photos') window.QPHOTOS?.exit();
    if (mode === 'expense') window.QEXPENSE?.exit();
    if (mode === 'reports') window.QREPORTS?.exit();
    if (next === 'schedule') window.QSCHED?.enter();
    if (next === 'talk') window.QTALK?.enter();
    if (next === 'meetings') window.QMEET?.enter();
    if (next === 'places') window.QPLACES?.enter();
    if (next === 'packing') window.QPACK?.enter();
    if (next === 'photos') window.QPHOTOS?.enter();
    if (next === 'expense') window.QEXPENSE?.enter();
    if (next === 'reports') window.QREPORTS?.enter();
    mode = next;
    document.querySelectorAll('.rail-btn').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    try { history.replaceState(null, '', mode === 'questions' ? location.pathname : '#' + mode); } catch (e) {}
  }
  document.querySelectorAll('.rail-btn').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  const h = location.hash.slice(1);
  if (MODES.includes(h) && h !== 'questions') setTimeout(() => setMode(h), 300);
  window.QMODE = { setMode, get: () => mode };
})();
