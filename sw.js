/* 인터넷이 없어도 사이트가 열리게 해 주는 파일 · offline support
   - 사이트 파일: 언제나 인터넷에서 새 것을 먼저 받고, 안 되면(4초 넘게 걸리면) 기기에 담아 둔 것을 써요
   - index.html에 적힌 파일을 모두 받아 둔 뒤에만 담아 둔 화면을 새 것으로 바꿔서, 새 파일과 옛 파일이 섞이지 않아요
   - 질문·일정 같은 시트 내용은 여기서 다루지 않아요 (shared.js가 따로 기억해요) */
const SITE = 'ahead-site', KEEP = 'ahead-keep', HOME = new URL('./', self.location).href, WAIT = 4000;
const CDN = /^https:\/\/cdn\.jsdelivr\.net\/(npm\/(@[\w.-]+\/)?[\w.-]+@\d+\.\d+|gh\/orioncactus\/pretendard@v\d)/;      // 버전이 적힌 파일만 (내용이 바뀌지 않아요)

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(fetch(HOME, { cache: 'no-cache' }).then(adopt).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const filesIn = (html) => [...html.matchAll(/(?:src|href)="([^"#?:]+\.(?:js|css|png|webmanifest)(?:\?[^"]*)?)"/g)].map(m => new URL(m[1], HOME).href);
async function adopt(res) {
  if (!res || !res.ok || !/text\/html/.test(res.headers.get('content-type') || '')) return;
  const c = await caches.open(SITE), html = await res.clone().text(), list = [...new Set(filesIn(html))].concat(new URL('asr-worker.js', HOME).href);
  const old = await c.match(HOME); if (old && await old.text() === html && (await Promise.all(list.map(u => c.match(u)))).every(Boolean)) return;
  await Promise.all(list.map(async (u) => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u); await c.put(u, r); }));
  await c.put(HOME, res);
  const ok = new Set(list.concat(HOME)); for (const k of await c.keys()) if (!ok.has(k.url)) await c.delete(k);
}
// 인터넷 먼저, 늦거나 끊기면 담아 둔 것
async function netFirst(req, key, got) {
  const c = await caches.open(SITE);
  const net = fetch(req).then(r => { if (r.ok) got && got(r.clone()); return r; });
  const slow = new Promise(r => setTimeout(r, WAIT)).then(() => c.match(key)).then(r => r || net); slow.catch(() => {});
  try { const r = await Promise.race([net, slow]); if (r.status >= 500) return (await c.match(key)) || r; return r; }
  catch (e) { const r = await c.match(key); if (r) return r; throw e; }
}
async function keepFirst(req, fresh) {
  const c = await caches.open(KEEP), hit = await c.match(req.url); if (hit) return hit;
  const r = await fetch(fresh || req); if (r.ok && r.status === 200) c.put(req.url, r.clone()).catch(() => {}); return r;
}
self.addEventListener('fetch', (e) => {
  const req = e.request, u = new URL(req.url); if (req.method !== 'GET' || req.headers.has('range')) return;
  if (u.origin === location.origin) {
    if (u.pathname.startsWith('/cdn-cgi/')) return;
    if (req.mode === 'navigate') return e.respondWith(netFirst(req, HOME, (r) => { if (u.pathname === new URL(HOME).pathname) e.waitUntil(adopt(r).catch(() => {})); }));
    if (/\/voice-\d+\.bin$/.test(u.pathname)) return e.respondWith(keepFirst(req));
    return e.respondWith(netFirst(req, req.url, (r) => { const s = r.clone(); caches.open(SITE).then(async c => { if (await c.match(req.url)) c.put(req.url, s); }); }));
  }
  if (CDN.test(req.url)) e.respondWith(keepFirst(req, new Request(req.url, { mode: 'cors', credentials: 'omit' })).catch(() => fetch(req)));
});
