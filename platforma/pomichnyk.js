/* Чат-помічник платформи. Підключення: <script src="pomichnyk.js" data-api="https://…/api/chat" defer></script> */
(() => {
const API = document.currentScript.dataset.api;
const KEY = 'mzt-pomichnyk-kod';
const store = { get: () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } }, set: v => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY) } catch {} } };
let code = store.get(), history = [], busy = false;
const css = `
.pm-open{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:50;background:var(--deep);color:#f4efe6;border:0;border-radius:14px;min-height:52px;padding:12px 20px;font-weight:600;box-shadow:0 12px 28px -12px rgba(0,0,0,.55)}
.pm{position:fixed;right:16px;bottom:16px;z-index:60;width:min(420px,calc(100vw - 32px));height:min(640px,calc(100dvh - 32px));background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:18px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px -20px rgba(0,0,0,.5)}
.pm[hidden],.pm-open[hidden],.pm [hidden]{display:none}
.pm-h{background:var(--deep);color:#f4efe6;padding:12px 8px 12px 18px;display:flex;justify-content:space-between;align-items:center;gap:8px}
.pm-h h2{font-size:17px}.pm-h button{background:transparent;color:inherit;border:0;min-width:44px;min-height:44px;font-size:24px;line-height:1}
.pm-b{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px 18px;display:flex;flex-direction:column;gap:12px}
.pm-m{max-width:92%;overflow-wrap:anywhere}.pm-m p{margin:0 0 8px}.pm-m p:last-child,.pm-m ul:last-child{margin-bottom:0}.pm-m ul{margin:0 0 8px;padding-left:20px}.pm-m li{margin:3px 0}
.pm-m a{color:var(--acc);font-weight:600;text-underline-offset:3px}
.pm-u{align-self:flex-end;background:var(--soft);border-radius:14px;padding:10px 14px;white-space:pre-wrap}
.pm-w{color:var(--muted)}
.pm-ex{display:grid;gap:8px}.pm-ex button{text-align:left;background:transparent;border:1.5px solid var(--line);border-radius:12px;padding:10px 14px;min-height:44px;color:var(--ink)}.pm-ex button:hover{background:var(--soft)}
.pm-f{border-top:1px solid var(--line);padding:12px;display:flex;gap:8px;align-items:flex-end}
.pm-f textarea,.pm-f input{flex:1;font:inherit;font-size:16px;color:var(--ink);background:var(--bg);border:1.5px solid var(--line);border-radius:12px;padding:10px 12px;min-height:46px;max-height:140px;resize:none}
.pm-f button{background:var(--deep);color:#f4efe6;border:0;border-radius:12px;min-height:46px;padding:0 16px;font-weight:600}.pm-f button:disabled{opacity:.5;cursor:default}
.pm-n{font-size:13px;color:var(--muted);margin:0;padding:0 14px 12px}
@media(max-width:560px){.pm{right:0;bottom:0;width:100vw;height:100dvh;border:0;border-radius:0}}`;
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
document.body.insertAdjacentHTML('beforeend', `
<button class="pm-open" type="button">Запитати помічника «Промінчика»</button>
<section class="pm" role="dialog" aria-labelledby="pm-t" hidden>
  <div class="pm-h"><h2 id="pm-t">Помічник «Промінчик»</h2><button type="button" class="pm-x" aria-label="Закрити чат">×</button></div>
  <div class="pm-b" aria-live="polite"></div>
  <form class="pm-f pm-code"><input type="text" autocomplete="off" autocapitalize="none" aria-label="Код доступу" placeholder="Код доступу" required><button>Увійти</button></form>
  <form class="pm-f pm-ask" hidden><textarea rows="1" maxlength="1500" aria-label="Ваше запитання" placeholder="Ваше запитання" required></textarea><button>Надіслати</button></form>
  <p class="pm-n">Відповідає штучний інтелект за матеріалами модулів 1–5, він може помилятися. Не надсилайте сюди ім’я та аналізи. Особисті питання пишіть у ваш чат у Telegram. Запитання зберігаються, щоб покращувати курс.</p>
</section>`);
const $ = s => document.querySelector(s), box = $('.pm'), open = $('.pm-open'), log = $('.pm-b'), fc = $('.pm-code'), fa = $('.pm-ask'), ta = fa.querySelector('textarea'), inp = fc.querySelector('input');
const ERR = { limit: 'На сьогодні ліміт запитань вичерпано. Спробуйте завтра або напишіть у ваш чат у Telegram.', long: 'Запитання задовге. Скоротіть його, будь ласка.', refusal: 'На це запитання помічник не може відповісти. Напишіть, будь ласка, у ваш чат у Telegram.', cut: 'Відповідь обірвалася. Спробуйте поставити запитання вужче.', setup: 'Помічник ще налаштовується.' };
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inline = s => esc(s).replace(/\[([^\]]+)\]\((https:\/\/strokova\.info\/platforma\/[\w\-./#]*)\)/g, (_, t, u) => u.includes('#urok-') ? `<a href="${u.slice(u.indexOf('#'))}" data-l>${t}</a>` : `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
function md(s) {
  let out = '', ul = false;
  for (const l of s.split('\n')) {
    const m = l.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)/);
    if (m) { if (!ul) { out += '<ul>'; ul = true } out += `<li>${inline(m[1])}</li>`; continue }
    if (!l.trim()) continue; // порожній рядок не розриває список
    if (ul) { out += '</ul>'; ul = false }
    out += `<p>${inline(l.replace(/^#+\s*/, ''))}</p>`;
  }
  return out + (ul ? '</ul>' : '');
}
const add = (cls, html) => { const d = document.createElement('div'); d.className = 'pm-m ' + cls; d.innerHTML = html; log.append(d); log.scrollTop = log.scrollHeight; return d };
function start() {
  log.textContent = '';
  fc.hidden = !!code; fa.hidden = !code;
  if (!code) { add('', '<p>Вітаю! Я Промінчик. Тут можна запитати про будь-що з уроків і посібників курсу.</p><p>Введіть код доступу з вашого чату в Telegram. Це потрібно один раз.</p>'); return }
  add('', '<p>Вітаю! Я Промінчик. Запитайте про будь-що з уроків і посібників. Наприклад:</p>');
  const ex = add('pm-ex', '');
  for (const q of ['Скільки білка потрібно на день?', 'Чому мене здуває після бобових?', 'Що робити при печії?']) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = q; b.onclick = () => ask(q); ex.append(b);
  }
}
const post = b => fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, ...b }) });
const lock = () => { store.set(''); start(); add('pm-w', '<p>Код не підійшов. Перевірте його у вашому чаті в Telegram.</p>') };
fc.onsubmit = async e => {
  e.preventDefault(); const b = fc.querySelector('button'); b.disabled = true; code = inp.value.trim();
  try {
    const r = await post({ check: true });
    if (r.ok) { store.set(code); inp.value = ''; start(); ta.focus() }
    else { code = ''; if (r.status === 401) lock(); else add('pm-w', '<p>' + (ERR[(await r.json().catch(() => ({}))).error] || 'Не вдалося увійти. Спробуйте за хвилину.') + '</p>') }
  } catch { code = ''; add('pm-w', '<p>Немає зв’язку. Перевірте інтернет і спробуйте ще раз.</p>') }
  b.disabled = false;
};
async function ask(q) {
  if (busy || !q.trim()) return;
  busy = true; const btn = fa.querySelector('button'); btn.disabled = true;
  log.querySelector('.pm-ex')?.remove();
  add('pm-u', esc(q)); ta.value = ''; ta.style.height = '';
  const d = add('pm-w', '<p>Шукаю в матеріалах курсу…</p>');
  let text = '', fail = '', done = false;
  try {
    const r = await post({ question: q, history, zapys: true });
    if (r.status === 401) { code = ''; busy = false; btn.disabled = false; lock(); return }
    if (!r.ok) fail = (await r.json().catch(() => ({}))).error || (r.status === 429 ? 'fast' : 'server');
    else {
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done: end } = await rd.read(); if (end) break;
        buf += dec.decode(value, { stream: true }); const ls = buf.split('\n'); buf = ls.pop();
        for (const l of ls) {
          if (!l) continue; const o = JSON.parse(l);
          if (o.t) text += o.t; if (o.reset) text = ''; if (o.error) fail = o.error; if (o.done) done = true;
        }
        const stick = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
        if (text) { d.className = 'pm-m'; d.innerHTML = md(text) } else { d.className = 'pm-m pm-w'; d.innerHTML = '<p>Шукаю в матеріалах курсу…</p>' }
        if (stick) log.scrollTop = log.scrollHeight;
      }
      if (!done && !fail) fail = 'server';
    }
  } catch { fail = fail || 'server' }
  if (fail) {
    if (!text) d.remove();
    add('pm-w', '<p>' + (ERR[fail] || (fail === 'fast' ? 'Забагато запитань поспіль. Зачекайте хвилину.' : 'Не вдалося отримати відповідь. Спробуйте ще раз за хвилину.')) + '</p>');
    if (fail !== 'cut') ta.value = q;
  } else history = [...history, { role: 'user', text: q }, { role: 'assistant', text }].slice(-6);
  busy = false; btn.disabled = false;
}
fa.onsubmit = e => { e.preventDefault(); ask(ta.value) };
ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); ask(ta.value) } };
ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 3, 140) + 'px' };
const show = v => { box.hidden = !v; open.hidden = v; if (v) (code ? ta : inp).focus(); else open.focus() };
open.onclick = () => { if (!log.childElementCount) start(); show(true) };
$('.pm-x').onclick = () => show(false);
box.onkeydown = e => { if (e.key === 'Escape') show(false) };
log.onclick = e => { if (e.target.closest('a[data-l]') && innerWidth <= 560) show(false) };
})();
