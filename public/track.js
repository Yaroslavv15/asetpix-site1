// Advertising data: Meta Pixel after a clear "Разрешить", the ad marks of the visit, and the request sent to the CRM.
//
// leadWebhook: куда форма шлёт заявку. '/api/lead' подходит, когда сайт отдаёт app.py. Если сайт стоит отдельно от него,
// впишите полный адрес: 'https://адрес-сервера/api/lead'. Пустая строка: форма только открывает WhatsApp.
// Номер пикселя и номер WhatsApp приходят с сервера из .env. metaPixelId ниже запасной: он работает, только если сервер не ответил.
// Ключ CRM и токен Meta сюда не вставлять: этот файл видят все. Их место в .env или в переменных хостинга.
export const CONFIG = Object.freeze({
  leadWebhook: '/api/lead',
  metaPixelId: '1624640842472569',   // the same Pixel as on the main site (scripts/config.js)
  consentVersion: '2026-11-01',      // the main site's; a new version asks everyone again
});

const KEY = 'asetpix-privacy-consent';   // the main site's key: on one domain the choice is asked once
const CLICK_KEY = 'asetpix-fbclid';
const CLICK_DAYS = 90;
// on this computer and in the home network the real Pixel is never loaded, so tests do not spoil the client's numbers
const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(location.hostname);

/** The server's public settings (.env): {pixel, whatsapp}. No server or a slow one: null, and the page's own values stay. */
export const settings = CONFIG.leadWebhook
  ? fetch(CONFIG.leadWebhook.replace(/lead$/, 'settings'), { credentials: 'omit', signal: AbortSignal.timeout?.(4000) })
    .then(r => (r.ok ? r.json() : null)).then(s => (typeof s?.pixel === 'string' ? s : null)).catch(() => null)
  : Promise.resolve(null);

const store = (box, key, value) => { try { value === null ? box().removeItem(key) : box().setItem(key, value); } catch {} };
const load = (box, key) => { try { return JSON.parse(box().getItem(key)); } catch { return null; } };
const tab = () => sessionStorage, browser = () => localStorage;
const cookie = name => {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  if (!m) return '';
  try { return decodeURIComponent(m[1]); } catch { return m[1]; }
};

let allowed = false;

// ---- fbclid: from the ad's link. Kept for this tab only; with "Разрешить" also in the browser for 90 days, so a
// person who comes back later is still counted to the ad.
const fromLink = new URLSearchParams(location.search).get('fbclid');
let click = fromLink ? { id: fromLink.slice(0, 500), at: Date.now() } : load(tab, CLICK_KEY);
if (fromLink) store(tab, CLICK_KEY, JSON.stringify(click));
const keepClick = () => {
  if (!click) {
    const old = load(browser, CLICK_KEY);
    if (old?.id && Date.now() - old.at < CLICK_DAYS * 864e5) click = old;
  }
  if (click) store(browser, CLICK_KEY, JSON.stringify(click));
};

export function adData() {
  const fbclid = click?.id || '';
  return {
    ads: allowed ? 'yes' : 'no',   // the server tells Meta about the request only after "Разрешить"
    fbclid,
    fbp: allowed ? cookie('_fbp') : '',
    // Meta's own format, for the case when the visitor allowed the Pixel but its cookie was not written
    fbc: allowed ? cookie('_fbc') || (fbclid ? `fb.1.${click.at}.${fbclid}` : '') : '',
  };
}

// ---- Meta Pixel
let viewed = false;
async function allow() {
  allowed = true;
  keepClick();
  const own = await settings, pixel = own ? own.pixel : CONFIG.metaPixelId;
  if (!allowed || !pixel) return;   // refused in the meantime, or no Pixel in .env
  if (!window.fbq) {
    const n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    window._fbq ||= n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    if (local) console.info('Meta Pixel: local address, not loaded');
    else {
      const s = document.createElement('script');
      s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.append(s);
    }
    window.fbq('init', pixel);
    window.fbq('set', 'autoConfig', false, pixel);
  }
  window.fbq('consent', 'grant');
  if (!viewed) { viewed = true; window.fbq('track', 'PageView'); }
}
function refuse() {
  allowed = false;
  store(browser, CLICK_KEY, null);
  window.fbq?.('consent', 'revoke');
}

/** The Pixel's Lead; the id is the request's own, so Meta counts it and the server's event as one. */
export function trackLead(id) {
  if (allowed) try { window.fbq('track', 'Lead', {}, { eventID: id }); } catch {}
}

// ---- the request to the server (server/app.py), which passes it to the CRM and Meta. A plain form post: no preflight, and it outlives the page (keepalive), so
// going to WhatsApp does not cut it. A failure never stops the visitor: WhatsApp opens anyway with the same data.
export async function sendLead(lead, to = CONFIG.leadWebhook) {
  if (!to) return 'off';
  try {
    const res = await fetch(to, { method: 'POST', body: new URLSearchParams({ ...lead, ...adData() }), keepalive: true, credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return 'sent';
  } catch (e) {
    console.warn('Заявка не подтверждена вебхуком:', e.message);
    return 'failed';
  }
}

// ---- the bar with the choice: after the opening, until a button is pressed; the footer's button brings it back
const bar = document.getElementById('pp-bar');
if (bar) {
  const root = document.documentElement;
  const show = () => {
    clearTimeout(bar.off);
    bar.hidden = false; bar.classList.remove('is-out');
    // room under the page's end, so the footer's last line never stays under the bar
    document.body.style.paddingBottom = `${bar.offsetHeight + 24}px`;
  };
  const hide = () => {
    bar.classList.add('is-out');
    document.body.style.paddingBottom = '';
    bar.off = setTimeout(() => { bar.hidden = true; }, 360);
  };
  bar.addEventListener('click', e => {
    const pick = e.target.closest('[data-pp]')?.dataset.pp;
    if (!pick) return;
    const marketing = pick === 'yes';
    store(browser, KEY, JSON.stringify({ version: CONFIG.consentVersion, marketing, decidedAt: new Date().toISOString() }));
    marketing ? allow() : refuse();
    hide();
  });
  document.getElementById('privacy-settings')?.addEventListener('click', () => {
    show();
    bar.querySelector(`[data-pp="${allowed ? 'no' : 'yes'}"]`).focus();
  });

  const saved = load(browser, KEY);
  if (saved?.version === CONFIG.consentVersion && typeof saved.marketing === 'boolean') {
    if (saved.marketing) allow();
  } else if (root.classList.contains('intro-on')) {
    const watch = new MutationObserver(() => { if (!root.classList.contains('intro-on')) { watch.disconnect(); show(); } });
    watch.observe(root, { attributes: true, attributeFilter: ['class'] });
  } else show();
}
