/* FormPilot Help and support: window.FPSupport.
 * #/support: a short FAQ, a contact form that POSTs /api/support, and a plain mailto link.
 * In the static edition (config.js, no server yet) there is no form: the FAQ and the email address only.
 * Touches FPApp / FPAccount only at call time and copes when either is missing.
 * Never blocks or touches workout screens. */
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : null;
  const EMAIL = 'support@metasysltd.com';
  const MAILTO = 'mailto:support@metasysltd.com?subject=FormPilot%20help';
  const DRAFT_KEY = 'formpilot.supportDraft';
  const MIN = 10;
  const MAX = 4000;
  const TOPICS = [
    ['account', 'Account and sign-in'],
    ['billing', 'Billing and Pro'],
    ['bug', 'Something is not working'],
    ['workout', 'Workouts and exercises'],
    ['idea', 'Idea or request'],
    ['other', 'Something else'],
  ];
  const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

  const MSG = {
    sent: 'Thanks, we got your message. We usually reply within 2 working days.',
    sentNoEmail: 'Thanks, we got your message. You did not leave an email, so we cannot reply, but we read every message.',
    offline: `You are offline. Your message is saved on this phone. Send it when you have signal, or email ${EMAIL}.`,
    limited: 'That is a lot of messages in a short time. Please try again later or email us.',
    failed: `Something went wrong. Please email ${EMAIL}.`,
    topic: 'Pick a topic first.',
    short: `Please write a little more (at least ${MIN} characters).`,
    long: `That is too long. Please keep it under ${MAX} characters.`,
    email: 'That email address does not look right. Check it, or leave it empty.',
  };

  const FAQ = [
    ['Does it work offline?', 'Yes. Once FormPilot has opened with signal, your plan, logging, timers and drawings work without signal. Video demos need signal the first time they play.'],
    ['How do I cancel Pro?', 'Go to Settings, then Account, then Manage billing. If you bought Pro in the Android app, the button there says Manage or cancel in Google Play. You can cancel at any time. Pro keeps working until the end of the period you paid for.'],
    ['How do I move to a new phone?', 'With Pro, sign in on the new phone with the same email and your data comes back from the backup. Without Pro, use Settings, then Export backup on the old phone, and Import on the new one.'],
    ['How do I change my plan?', 'Open the Plan tab. You can switch to another plan, build your own, or edit one you made. Your logged workouts stay.'],
    ['Is this medical advice?', 'No. FormPilot is a training guide, not medical advice. Stop if you feel sharp pain, numbness or tingling, and tap Something hurts. Ask a doctor or physio if pain keeps coming back.'],
    ['How do I delete my account?', 'Go to Settings, then Account, then Delete account. This cancels any subscription and deletes your account, cloud backup and support messages from our server. A short record of admin actions about your account is kept for up to 2 years (see the privacy policy). Data on your phone stays until you clear it.'],
  ];

  const app = () => (W && W.FPApp) || null;
  const acct = () => (W && W.FPAccount) || null;
  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const esc = (s) => { const A = app(); return A && typeof A.esc === 'function' ? A.esc(s) : escH(s); };
  function toast(t) { const A = app(); if (A && typeof A.toast === 'function') A.toast(t); }
  const staticEdition = () => { try { const c = W && W.FP_CONFIG; return !!c && typeof c.staticEdition === 'function' && c.staticEdition() === true; } catch (e) { return false; } };
  /** The FAQ, without the answers about accounts and Pro in the static edition. */
  function faqList() {
    if (!staticEdition()) return FAQ;
    return FAQ.filter(([q]) => q !== 'How do I cancel Pro?' && q !== 'How do I delete my account?')
      .map(([q, a]) => (q === 'How do I move to a new phone?' ? [q, 'Use Settings, then Export backup on the old phone, and Import on the new one.'] : [q, a]));
  }

  function signedInUser() {
    try { const A = acct(); return A && typeof A.user === 'function' ? A.user() : null; } catch (e) { return null; }
  }
  function planName() {
    try {
      const A = acct();
      const e = A && typeof A.entitlement === 'function' ? A.entitlement() : null;
      return (e && e.plan) || 'free';
    } catch (e) { return 'free'; }
  }
  function appVersion() {
    const fp = W && W.FP;
    return fp && fp.version != null ? String(fp.version) : '';
  }

  // The draft lives in localStorage, so it survives closing the app (iOS closes home-screen apps
  // often). It is cleared after a successful send. An older sessionStorage draft is still read.
  function readDraft() {
    const get = (store) => { try { const v = store && store.getItem(DRAFT_KEY); const d = v ? JSON.parse(v) : null; return d && typeof d === 'object' ? d : null; } catch (e) { return null; } };
    return get(W.localStorage) || get(W.sessionStorage) || {};
  }
  function writeDraft(d) {
    try {
      if (!d) { W.localStorage.removeItem(DRAFT_KEY); try { W.sessionStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ } }
      else W.localStorage.setItem(DRAFT_KEY, JSON.stringify({ topic: String(d.topic || ''), message: String(d.message || '').slice(0, MAX), email: String(d.email || '').slice(0, 254) }));
    } catch (e) { /* private mode */ }
  }

  function mailtoHref() { return MAILTO; }

  /** Which field a check() message is about (for aria-invalid and focus). */
  function fieldOf(problem) {
    if (problem === MSG.topic) return 'topic';
    if (problem === MSG.short || problem === MSG.long) return 'message';
    if (problem === MSG.email) return 'email';
    return '';
  }
  /** Client checks that mirror the server. Returns an error message or ''. */
  function check({ topic, message, email, signedIn }) {
    if (!TOPICS.some(([id]) => id === topic)) return MSG.topic;
    const m = String(message || '').trim();
    if (m.length < MIN) return MSG.short;
    if (m.length > MAX) return MSG.long;
    const e = String(email || '').trim();
    if (!signedIn && e && (e.length > 254 || !EMAIL_RE.test(e))) return MSG.email;
    return '';
  }

  function viewSupport() {
    const faq = faqList().map(([q, a]) => `<details class="fps-faq"><summary>${esc(q)}</summary><p class="small">${esc(a)}</p></details>`).join('');
    if (staticEdition()) {
      return `<div class="top"><a class="back" href="#/settings">‹ Settings</a></div><h1>Help and support</h1>
      <p class="mute">Quick answers first. If you are stuck, email us.</p>
      <div class="card fps-faqs"><h3>Common questions</h3>${faq}</div>
      <div class="card"><h3>Contact us</h3><p class="small" style="margin-bottom:0">Email us at <a href="${MAILTO}">${esc(EMAIL)}</a>. We usually reply within 2 working days.</p></div>`;
    }
    const user = signedInUser();
    const d = readDraft();
    const topic = TOPICS.some(([id]) => id === d.topic) ? d.topic : '';
    const message = typeof d.message === 'string' ? d.message : '';
    const options = [`<option value=""${topic ? '' : ' selected'}>Choose a topic</option>`]
      .concat(TOPICS.map(([id, label]) => `<option value="${esc(id)}"${id === topic ? ' selected' : ''}>${esc(label)}</option>`))
      .join('');
    const emailField = user
      ? `<p class="small mute fps-who">We will reply to ${esc(user.email)}.</p>`
      : `<label class="f" for="fps-email">Your email (optional, so we can reply)</label>
         <input type="email" id="fps-email" name="email" autocomplete="email" inputmode="email" maxlength="254" value="${esc(d.email || '')}" placeholder="you@example.com">`;
    return `<div class="top"><a class="back" href="#/settings">‹ Settings</a></div><h1>Help and support</h1>
      <p class="mute">Quick answers first. If you are stuck, send us a message.</p>
      <div class="card fps-faqs"><h3>Common questions</h3>${faq}</div>
      <form class="card fps-form" id="fps-form" novalidate>
        <h3>Send us a message</h3>
        <label class="f" for="fps-topic">Topic</label>
        <select id="fps-topic" name="topic">${options}</select>
        <label class="f" for="fps-message">Message</label>
        <textarea id="fps-message" name="message" class="fps-text" rows="6" maxlength="${MAX}" placeholder="Tell us what happened or what you need. Do not include passwords or card numbers.">${esc(message)}</textarea>
        <div class="row between small mute"><span id="fps-hint"></span><span id="fps-count">${message.length} / ${MAX}</span></div>
        ${emailField}
        <div class="fps-hp" aria-hidden="true"><label for="fps-website">Leave this empty</label><input type="text" id="fps-website" name="website" tabindex="-1" autocomplete="off"></div>
        <div id="fps-status" class="fps-status" role="status" aria-live="polite"></div>
        <button type="submit" class="btn pri block" id="fps-send">Send</button>
      </form>
      <p class="small mute fps-mail">Or email us at <a href="${MAILTO}">${esc(EMAIL)}</a></p>`;
  }

  function mountSupport(root) {
    const doc = W && W.document;
    if (!doc || staticEdition()) return;
    const scope = root || doc;
    const form = scope.querySelector ? scope.querySelector('#fps-form') : null;
    if (!form) return;
    const $ = (sel) => form.querySelector(sel);
    const topicEl = $('#fps-topic'), msgEl = $('#fps-message'), emailEl = $('#fps-email'), hpEl = $('#fps-website');
    const countEl = $('#fps-count'), statusEl = $('#fps-status'), sendEl = $('#fps-send');
    let busy = false;

    const values = () => ({ topic: topicEl.value, message: msgEl.value, email: emailEl ? emailEl.value : '' });
    // The status region is always in the page (empty when there is nothing to say), so screen
    // readers announce each new message.
    const show = (text, kind) => {
      statusEl.textContent = text || '';
      statusEl.className = text ? `fps-status ${kind === 'ok' ? 'infocard' : 'yellowcard'}` : 'fps-status';
    };
    const fields = { topic: topicEl, message: msgEl, email: emailEl };
    const markInvalid = (name) => {
      Object.keys(fields).forEach((k) => { const el = fields[k]; if (!el) return; if (k === name) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); });
      const el = fields[name];
      if (el) { el.setAttribute('aria-describedby', 'fps-status'); try { el.focus(); } catch (e) { /* ignore */ } }
    };
    const save = () => { writeDraft(values()); countEl.textContent = `${msgEl.value.length} / ${MAX}`; };
    ['input', 'change'].forEach((ev) => {
      topicEl.addEventListener(ev, save);
      msgEl.addEventListener(ev, save);
      if (emailEl) emailEl.addEventListener(ev, save);
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const v = values();
      const user = signedInUser();
      const problem = check({ ...v, signedIn: !!user });
      if (problem) { show(problem, 'warn'); markInvalid(fieldOf(problem)); return; }
      markInvalid('');
      save();
      if (W.navigator && W.navigator.onLine === false) { show(MSG.offline, 'warn'); return; }
      busy = true;
      sendEl.disabled = true;
      const label = sendEl.textContent;
      sendEl.textContent = 'Sending...';
      const body = {
        topic: v.topic,
        message: v.message.trim(),
        website: hpEl ? hpEl.value : '',
        meta: { appVersion: appVersion(), route: String(W.location.hash || '').slice(0, 60), plan: planName() },
      };
      const gaveEmail = !!user || !!v.email.trim();
      if (!user && v.email.trim()) body.email = v.email.trim();
      let status = 0;
      try {
        const res = await fetch('/api/support', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-FP': '1', Accept: 'application/json' },
          body: JSON.stringify(body),
        });
        status = res.status;
      } catch (err) {
        status = W.navigator && W.navigator.onLine === false ? -1 : 0;
      }
      busy = false;
      sendEl.disabled = false;
      sendEl.textContent = label;
      if (status === 200) {
        writeDraft(null);
        form.reset();
        topicEl.value = '';
        msgEl.value = '';
        if (emailEl) emailEl.value = '';
        countEl.textContent = `0 / ${MAX}`;
        show(gaveEmail ? MSG.sent : MSG.sentNoEmail, 'ok');
        toast('Message sent');
      } else if (status === -1) show(MSG.offline, 'warn');
      else if (status === 429) show(MSG.limited, 'warn');
      else show(MSG.failed, 'warn');
    });
  }

  const api = { EMAIL, TOPICS, viewSupport, mountSupport, mailtoHref, _check: check, _faq: FAQ, _msg: MSG };
  if (W) W.FPSupport = api;
  if (typeof module !== 'undefined' && module && module.exports) module.exports = api;
})();
