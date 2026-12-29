// The order form (the brief's Blocks 3 and 4). system.js checks the three fields on submit and, when one fails,
// stops the submit and shows its error under it. When all three pass, this script takes the submit: it shows the
// thank-you in place of the form, counts five seconds and opens the studio's WhatsApp with the request typed in,
// so the request reaches the studio as a WhatsApp message. At the same moment the request, with the ad's marks
// (fbclid, fbp, fbc), goes to our server and from it to the CRM and Meta (track.js). "Открыть WhatsApp сейчас" skips the wait.
import { sendLead, settings, trackLead } from './track.js?v=12242700';

const form = document.getElementById('order-form');
const done = document.getElementById('order-done');

if (form && done) {
  // the studio's number: from the server's .env when it is there, otherwise the one in the page
  settings.then(s => {
    if (!s?.whatsapp) return;
    form.dataset.wa = s.whatsapp;
    form.action = `https://wa.me/${s.whatsapp}`;
  });
  const clean = v => String(v || '').replace(/\s+/g, ' ').trim();

  // the CRM gets one shape of number: 8 701 … and 701 … become +7701 …
  const intl = v => {
    const d = v.replace(/\D/g, '');
    if (d.length === 11 && d[0] === '8') return `+7${d.slice(1)}`;
    if (d.length === 10 && d[0] === '7') return `+7${d}`;
    return `+${d}`;
  };

  form.addEventListener('submit', e => {
    // system.js runs first and prevents the submit when a field fails
    if (e.defaultPrevented) return;
    e.preventDefault();
    const name = clean(form.elements.name.value);
    const phone = clean(form.elements.phone.value);
    const city = clean(form.elements.city.value);
    // the city goes after "г.", so a typed "г. Астана" or "город Астана" loses its own prefix
    const place = city.replace(/^(?:г\.\s*|г\s+|город\s+)/i, '') || city;
    const text = `Здравствуйте, я ${name}. Заявка на курс AI-режиссёра с сайта Aset Pix. Пишу вам из г. ${place}.`;
    const url = `https://wa.me/${form.dataset.wa}?text=${encodeURIComponent(text)}`;

    const id = crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sendLead({ name, phone: intl(phone), city, lead_id: id, consent: 'yes', page: location.origin + location.pathname, sent_at: new Date().toISOString() });
    trackLead(id);

    done.querySelector('[data-done-name]').textContent = name;
    done.querySelector('[data-done-link]').href = url;
    form.hidden = true;
    done.hidden = false;
    done.focus();

    const count = done.querySelector('[data-done-count]');
    let left = 5;
    const timer = setInterval(() => {
      left -= 1;
      count.textContent = String(Math.max(left, 0));
      if (left <= 0) { clearInterval(timer); location.href = url; }
    }, 1000);
  });
}
