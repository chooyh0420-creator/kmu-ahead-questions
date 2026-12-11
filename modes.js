(() => {
  'use strict';
  // 왼쪽 메뉴 전환 · left-menu mode switching
  const MODES = ['questions', 'schedule', 'meetings'];
  let mode = 'questions';
  function setMode(next) {
    if (!MODES.includes(next) || next === mode) return;
    if (window.QMAP?.isOpen()) window.QMAP.close();
    if (mode === 'schedule') window.QSCHED?.exit();
    if (mode === 'meetings') window.QMEET?.exit();
    if (next === 'schedule') window.QSCHED?.enter();
    if (next === 'meetings') window.QMEET?.enter();
    mode = next;
    document.querySelectorAll('.rail-btn').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    try { history.replaceState(null, '', mode === 'questions' ? location.pathname : '#' + mode); } catch (e) {}
  }
  document.querySelectorAll('.rail-btn').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  const h = location.hash.slice(1);
  if (MODES.includes(h) && h !== 'questions') setTimeout(() => setMode(h), 300);
  window.QMODE = { setMode, get: () => mode };
})();
