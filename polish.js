/* 보고서 문장 다듬기 · turn casual notes into Korean report style (개조식)
   인터넷·AI 없이 브라우저 안에서 규칙으로만 다듬어요. 원래 적은 글은 바뀌지 않아요. */
(() => {
  'use strict';

  /* ── 한글 받침 다루기 ── */
  const H0 = 0xAC00, H1 = 0xD7A3;
  const isHan = (c) => c && c.charCodeAt(0) >= H0 && c.charCodeAt(0) <= H1;
  const jong = (c) => isHan(c) ? (c.charCodeAt(0) - H0) % 28 : -1;       // 0이면 받침 없음
  const setJong = (c, j) => String.fromCharCode(c.charCodeAt(0) - jong(c) + j);
  const J_M = 16, J_B = 17, J_N = 4;                                      // ㅁ, ㅂ, ㄴ

  /* ── 말끝 바꾸기 (긴 것부터) ── */
  const ENDS = [
    // ~해야 한다 → ~ 필요 / ~하면 좋겠다 → ~ 검토 필요
    [/([가-힣]+)(?:해야|하여야)\s*(?:한다|함|합니다|해요|하겠다|할\s*것\s*같다|할\s*것\s*같아요|할\s*듯|될\s*듯|된다)$/, '$1 필요'],
    [/([가-힣]+)하면\s*좋(?:겠다|겠음|겠어요|겠습니다|을\s*것\s*같다|을\s*것\s*같아요|을\s*듯)$/, '$1 검토 필요'],
    [/(어야|아야|여야)\s*(?:할\s*것\s*같(?:다|아요|습니다|음)|할\s*듯|하겠다|한다|합니다|해요|하고)$/, '$1 함'],
    [/것\s*같(?:다|아요|습니다|음)$/, '것으로 보임'],
    [/(\S)\s*듯(?:하다|함|합니다|해요)?$/, '$1 것으로 보임'],
    [/(?:하였습니다|했습니다|하였다|했다|했어요|했음|했고)$/, '함'],
    [/(?:합니다|한다|해요|하다|하고요)$/, '함'],
    [/(?:되었습니다|됐습니다|되었다|됐다|됐어요|되었어요|됩니다|된다|돼요|되다)$/, '됨'],
    [/(?:보였습니다|보였다|보였어요)$/, '보였음'],
    [/(?:보입니다|보인다|보여요|보이다)$/, '보임'],
    [/있었(?:습니다|다|어요)$/, '있었음'],
    [/(?:있습니다|있다|있어요|있고요)$/, '있음'],
    [/없었(?:습니다|다|어요)$/, '없었음'],
    [/(?:없습니다|없다|없어요)$/, '없음'],
    [/않(?:습니다|는다|다|아요)$/, '않음'],
    [/같(?:습니다|다|아요)$/, '같음'],
    [/겠(?:습니다|다|어요)$/, '겠음'],
    [/(?:봤습니다|봤다|봤어요|보았다|보았습니다)$/, '봄'],
    [/들었(?:습니다|다|어요)$/, '들음'],
    [/(이었|였|았|었)(?:습니다|다|어요)$/, '$1음'],
    [/(?:입니다|이다|이에요|이야)$/, '임'],
    [/예요$/, '임'],
    [/는다$/, '음'],
    [/([가-힣])습니다$/, '$1음']
  ];
  function endForm(s) {
    let t = s.trim();
    const q = /\?$/.test(t);
    t = t.replace(/[.!。…~]+$/, '').replace(/\s+$/, '');
    if (q) return t;                                   // 물음은 그대로
    for (const [re, to] of ENDS) { if (re.test(t)) return t.replace(re, to); }
    const a = t.slice(-2, -1), b = t.slice(-1);
    // ~ㅂ니다 (갑니다 → 감)
    if (/니다$/.test(t) && jong(t.slice(-3, -2)) === J_B) return t.slice(0, -3) + setJong(t.slice(-3, -2), J_M);
    // ~다 (좋다 → 좋음, 크다 → 큼)
    if (b === '다' && isHan(a)) {
      if (jong(a) === 0) return t.slice(0, -2) + setJong(a, J_M);
      // ㅂ 불규칙 (어렵다 → 어려움, 새롭다 → 새로움). 좁다·잡다·입다 같은 건 그대로 규칙
      if (jong(a) === J_B && !/[좁잡입씹뽑접업집]/.test(a)) return t.slice(0, -2) + setJong(a, 0) + '움';
      if (jong(a) !== J_N) return t.slice(0, -1) + '음';
    }
    // ~아요/어요 (좋아요 → 좋음)
    if (/[아어]요$/.test(t) && jong(t.slice(-3, -2)) > 0) return t.slice(0, -2) + '음';
    return t;
  }

  /* ── 군말 덜기 ── */
  function tidy(s) {
    return String(s || '')
      .replace(/[ㅋㅎㅠㅜ]{2,}/g, '')
      .replace(/^(?:근데|그런데|그리고|암튼|아무튼|무튼|일단|아니)\s+/, '')
      .replace(/^그래서\s+/, '이에 ')
      .replace(/(^|\s)(?:너무|되게|엄청|진짜|정말|완전히)\s+(?=\S)/g, '$1매우 ')
      .replace(/(^|\s)좀\s+/g, '$1')
      .replace(/!{2,}/g, '!').replace(/\?{2,}/g, '?')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /* 문장 나누기: 마침표·물음표 뒤 공백, 그리고 '~다 ' '~요 ' 뒤에서 */
  function splitSent(line) {
    return line
      .replace(/([.!?。])\s+/g, '$1\n')
      .replace(/((?:다|요|함|음|됨|임))\s+(?=(?:그리고|또|또한|특히|다만|하지만|그래서|이에)\s)/g, '$1\n')
      .split('\n').map(x => x.trim()).filter(Boolean);
  }

  const MARK_TOP = /^\s*(?:[•*▪■●□○◆▶►]|\d{1,2}[.)]|[①-⑳]|\(\d{1,2}\))\s*/;
  const MARK_SUB = /^\s*(?:[-–—·◦∙ㆍ>]|[가-하][.)])\s*/;

  /* 메모 → [{lv:0|1, s}] (lv 0 = 큰 항목, 1 = 딸린 항목) */
  function items(raw) {
    const out = [];
    const lines = String(raw || '').replace(/\r/g, '').split('\n');
    let headOpen = false, subMarked = false;           // "단기:" 같은 소제목 다음 줄은 딸린 항목
    for (const ln of lines) {
      if (!ln.trim()) { headOpen = false; subMarked = false; continue; }
      const ind = (ln.match(/^\s*/)[0].replace(/\t/g, '  ')).length;
      let lv = 0, body = ln;
      if (MARK_SUB.test(ln)) { lv = 1; body = ln.replace(MARK_SUB, ''); if (headOpen) subMarked = true; }
      else if (MARK_TOP.test(ln)) { lv = 0; body = ln.replace(MARK_TOP, ''); headOpen = subMarked = false; }
      else if (ind >= 2) lv = 1;
      else if (headOpen && !subMarked) lv = 1;          // 소제목 아래 표시 없이 이어 쓴 줄
      else { headOpen = subMarked = false; }
      if (lv === 1 && !out.length) lv = 0;
      body = body.trim();
      if (/[:：]$/.test(body) && body.length <= 30) {   // 소제목
        out.push({ lv: 0, s: body.replace(/\s*[:：]$/, '') }); headOpen = true; continue;
      }
      for (const s of splitSent(body)) {
        const t = endForm(tidy(s));
        if (t) out.push({ lv, s: t });
      }
    }
    return out;
  }

  /* 질문 → "~인지" 꼴 */
  function question(q) {
    let t = tidy(String(q || '').replace(/^\s*\d{1,2}[.)]\s*/, '').replace(/\s+/g, ' '));
    t = t.replace(/\s*\?+\s*$/, '?');
    const rules = [
      [/있습니까\?$/, '있는지'], [/없습니까\?$/, '없는지'], [/합니까\?$/, '하는지'], [/됩니까\?$/, '되는지'],
      [/입니까\?$/, '인지'], [/인가요\?$/, '인지'], [/(?:나요|는가요|는지요)\?$/, '는지'],
      [/([가-힣])습니까\?$/, '$1는지']
    ];
    for (const [re, to] of rules) if (re.test(t)) return t.replace(re, to);
    const m = t.match(/([가-힣])니까\?$/);
    if (m && jong(m[1]) === J_B) return t.slice(0, -4) + setJong(m[1], 0) + '는지';
    return t;
  }

  /* 사전조사 글 → 짧은 항목 몇 개 */
  function research(web, max = 3, len = 150) {
    const parts = String(web || '').replace(/\r/g, '').split(/\s*[•\n]\s*/).map(x => x.trim()).filter(Boolean)
      .filter(x => !/^(?:이런 내용이 있었습니다|찾은 내용|요약)[.:]?$/.test(x));
    return parts.slice(0, max).map(p => {
      let t = splitSent(p).map(s => endForm(tidy(s))).filter(Boolean).join(', ');
      if (t.length > len) { t = t.slice(0, len); t = t.slice(0, Math.max(t.lastIndexOf(' '), len - 20)) + '…'; }
      return t;
    });
  }

  window.QPOLISH = { items, question, research, endForm, tidy };
})();
