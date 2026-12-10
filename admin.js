/* FormPilot admin page (admin.html). No globals, no inline handlers (the CSP allows none).
 * Every server call is POST /api/admin { op, ... }; the server checks ADMIN_EMAILS on each one,
 * so nothing here is trusted. Every server value is escaped with esc() before it reaches HTML. */
(function () {
  'use strict';

  // Theme from the system setting, before first paint (style.css is dark by default).
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  const applyTheme = () => { document.documentElement.dataset.theme = mq && mq.matches ? 'light' : 'dark'; };
  applyTheme();
  if (mq && mq.addEventListener) mq.addEventListener('change', applyTheme);

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STRICT_EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/;
  const SOURCE = { comp_env: 'Free Pro (from COMP_EMAILS)', comp: 'Free Pro (waiver)', lifetime: 'Founders lifetime', yearly: 'Pro yearly', monthly: 'Pro monthly', trial: 'Free trial' };
  const TOPIC = { account: 'Account and sign-in', billing: 'Billing and Pro', bug: 'Something is not working', workout: 'Workouts and exercises', idea: 'Idea or request', other: 'Something else' };
  const ACTION = {
    'comp.grant': 'Waived Pro', 'comp.extend': 'Changed waiver', 'comp.revoke': 'Removed waiver',
    'sub.cancel_at_period_end': 'Set subscription to end', 'ticket.resolve': 'Resolved ticket',
    'ticket.reopen': 'Reopened ticket', 'user.view': 'Viewed user',
  };
  const ERR = {
    signed_out: 'You are signed out. Sign in again.',
    not_admin: 'This account is not an admin.',
    rate_limited: 'Too many requests. Wait a little and try again.',
    invalid_email: 'That email address does not look right.',
    invalid_until: 'Pick a date from today up to 10 years ahead.',
    invalid_note: 'The note is too long (200 characters at most).',
    invalid_q: 'Type at least 3 characters.',
    no_user: 'No account with that email yet.',
    no_comp: 'There is no waiver for that email.',
    not_comped: 'This person does not have free Pro, so their subscription was left alone.',
    no_subscription: 'They have no running subscription to stop.',
    payments_not_configured: 'Stripe is not set up on the server.',
    payments_error: 'Stripe did not answer. Try again in a minute.',
    no_ticket: 'That ticket no longer exists.',
    invalid_code: 'That code did not work. Check it, or ask for a new one.',
    code_locked: 'Too many wrong codes today. Use the link in the email instead.',
    email_failed: 'The sign-in email could not be sent. Try again.',
    email_not_configured: 'Email is not set up on the server.',
  };
  const errText = (r) => ERR[r && r.data && r.data.error] || (r && r.status === 0 ? 'No connection. Check your signal.' : 'Something went wrong. Try again.');

  const st = {
    email: '',
    tab: 'stats',
    signinEmail: '',
    codeSent: false,
    devCode: '',
    stats: null,
    search: { q: '', users: null, detail: null, busy: false },
    waive: { email: '', length: 'forever', date: '', note: '', result: null },
    comps: { list: null, env: [], showRevoked: false },
    inbox: { status: 'open', tickets: null, more: false },
    audit: { entries: null, more: false },
  };

  let root = null;
  let toastT = null;

  // ---------------------------------------------------------------------------
  // Network

  async function post(path, body) {
    try {
      const res = await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-FP': '1', Accept: 'application/json' },
        body: JSON.stringify(body || {}),
      });
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      return { ok: res.ok, status: res.status, data };
    } catch (e) {
      return { ok: false, status: 0, data: null };
    }
  }

  async function op(name, args) {
    const r = await post('/api/admin', Object.assign({ op: name }, args || {}));
    if (r.status === 401) { st.email = ''; renderSignIn(); }
    else if (r.status === 403 && r.data && r.data.error === 'not_admin') renderNotAdmin();
    return r;
  }

  // ---------------------------------------------------------------------------
  // Small helpers

  // #fpad-toast is a role=status region that stays in the page (never hidden), so screen readers
  // announce each message. It is only made invisible when empty.
  function toast(text) {
    const el = document.getElementById('fpad-toast');
    if (!el) return;
    el.hidden = false;
    el.textContent = '';
    el.classList.add('on');
    setTimeout(() => { el.textContent = text; }, 30);
    clearTimeout(toastT);
    toastT = setTimeout(() => { el.textContent = ''; el.classList.remove('on'); }, 3200);
  }
  const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
  // Waiver end dates are stored as the end of that day in UTC: show that calendar day.
  const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '');
  const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const utcToday = () => new Date().toISOString().slice(0, 10);
  function addUtc(months) {
    const d = new Date();
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + months);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
    return d.toISOString().slice(0, 10);
  }
  function untilFromForm(w) {
    if (w.length === 'forever') return null;
    if (w.length === '1m') return addUtc(1);
    if (w.length === '3m') return addUtc(3);
    if (w.length === '1y') return addUtc(12);
    return w.date || '';
  }
  const replyHref = (email) => (STRICT_EMAIL.test(String(email || '')) ? `mailto:${encodeURIComponent(email)}?subject=Re%3A%20FormPilot%20support` : '');
  const sourceLabel = (s) => SOURCE[s] || 'Free';
  const untilLabel = (c) => (c.until ? `until ${fmtDay(c.until)}` : 'forever');
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function busy(btn, text) {
    if (!btn) return () => {};
    const old = btn.textContent;
    btn.disabled = true;
    btn.textContent = text || 'Working...';
    return () => { btn.disabled = false; btn.textContent = old; };
  }

  // ---------------------------------------------------------------------------
  // Screens

  function shell(inner) {
    root.innerHTML = inner;
  }

  function renderLoading() {
    shell('<div class="card"><p class="mute">Loading...</p></div>');
  }

  function renderSignIn() {
    const who = document.getElementById('fpad-who');
    if (who) who.textContent = '';
    const out = document.getElementById('fpad-signout');
    if (out) out.hidden = true;
    shell(`<div class="card fpad-narrow">
      <h1>Admin sign in</h1>
      <p class="mute small">Use the same email code as the app. Only emails listed in ADMIN_EMAILS can use this page.</p>
      ${st.codeSent ? `
        <form data-form="code">
          <p class="small">We sent a 6-digit code to <b>${esc(st.signinEmail)}</b>.</p>
          ${st.devCode ? `<p class="small mute">Dev mode code: ${esc(st.devCode)}</p>` : ''}
          <label class="f" for="fpad-code">Code</label>
          <input type="text" id="fpad-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required>
          <div class="row fpad-gap"><button class="btn pri" type="submit">Sign in</button><button class="btn ghost" type="button" data-act="restart">Use another email</button></div>
        </form>` : `
        <form data-form="start">
          <label class="f" for="fpad-email">Email</label>
          <input type="email" id="fpad-email" name="email" autocomplete="email" value="${esc(st.signinEmail)}" required>
          <div class="row fpad-gap"><button class="btn pri" type="submit">Email me a code</button></div>
        </form>`}
      <p class="small mute" id="fpad-msg" role="status"></p>
    </div>`);
  }

  function renderNotAdmin() {
    const out = document.getElementById('fpad-signout');
    if (out) out.hidden = false;
    shell(`<div class="card fpad-narrow">
      <h1>Not an admin</h1>
      <p>This account is not an admin.</p>
      <p class="small mute">Admins are set with ADMIN_EMAILS in Vercel. Sign out and use an admin email.</p>
      <button class="btn" data-act="signout">Sign out</button>
    </div>`);
  }

  const TABS = [['stats', 'Stats'], ['users', 'Find a user'], ['waive', 'Waive Pro'], ['comps', 'Waivers'], ['inbox', 'Support inbox'], ['audit', 'Audit log']];

  function renderMain() {
    const who = document.getElementById('fpad-who');
    if (who) who.textContent = st.email;
    const out = document.getElementById('fpad-signout');
    if (out) out.hidden = false;
    const tabs = TABS.map(([id, label]) => `<button type="button" data-act="tab" data-tab="${id}" class="${st.tab === id ? 'on' : ''}" aria-pressed="${st.tab === id}">${esc(label)}</button>`).join('');
    shell(`<nav class="seg fpad-tabs" aria-label="Sections">${tabs}</nav><div id="fpad-section">${section()}</div>`);
  }

  function rerenderSection() {
    const el = document.getElementById('fpad-section');
    if (el) el.innerHTML = section();
    else renderMain();
  }

  function section() {
    switch (st.tab) {
      case 'users': return viewUsers();
      case 'waive': return viewWaive();
      case 'comps': return viewComps();
      case 'inbox': return viewInbox();
      case 'audit': return viewAudit();
      default: return viewStats();
    }
  }

  // Stats ----------------------------------------------------------------------

  function viewStats() {
    const s = st.stats;
    if (!s) return '<div class="card"><p class="mute">Loading stats...</p></div>';
    const tile = (n, label, warn) => `<div class="fpad-tile${warn ? ' warn' : ''}"><b>${esc(n)}</b><span>${esc(label)}</span></div>`;
    return `<div class="card">
      <div class="row between"><h2>Stats</h2><button class="btn sm ghost" data-act="refresh-stats">Refresh</button></div>
      <div class="fpad-tiles">
        ${tile(s.users, 'Accounts')}
        ${tile(s.pro.total, 'Pro in total')}
        ${tile(s.pro.monthly, 'Monthly')}
        ${tile(s.pro.yearly, 'Yearly')}
        ${tile(s.pro.lifetime, 'Lifetime')}
        ${tile(s.pro.comp, 'Free Pro (waived)')}
        ${tile(s.pro.trial, 'In free trial')}
        ${tile(`${s.foundersLeft} of ${s.foundersLimit}`, 'Founders seats left')}
        ${tile(s.compsPending, 'Waivers waiting for sign-up')}
        ${tile(s.compPaying, 'Waived but still paying', s.compPaying > 0)}
        ${tile(s.tickets.open, 'Open support tickets', s.tickets.open > 0)}
      </div>
      ${s.compPaying > 0 ? '<p class="small mute">Someone with free Pro still has a paid subscription. Find them under Find a user and stop the subscription at period end.</p>' : ''}
    </div>`;
  }

  async function loadStats() {
    const r = await op('stats');
    if (r.ok) { st.stats = r.data; if (st.tab === 'stats') rerenderSection(); }
    else if (r.status !== 401 && r.status !== 403) toast(errText(r));
  }

  // Users ----------------------------------------------------------------------

  function waiverLine(u) {
    if (u.compEnv) return 'Free Pro from COMP_EMAILS';
    if (!u.comp) return 'None';
    const c = u.comp;
    return `${c.active ? 'Free Pro' : 'Ended'}, ${untilLabel(c)}${c.note ? ` (${c.note})` : ''}`;
  }

  function userRow(u) {
    return `<button type="button" class="fpad-item" data-act="detail" data-email="${esc(u.email)}">
      <span class="grow"><b>${esc(u.email)}</b><span class="small mute"> ${esc(u.name)}</span></span>
      <span class="chip${u.pro ? ' acc' : ''}">${esc(sourceLabel(u.source))}</span>
    </button>`;
  }

  function doubleBillingCard(email, until) {
    const after = until
      ? `It stops renewing, and they keep Pro until the later of the waiver end (${fmtDay(until)}) and the end of the period they paid for.`
      : 'They keep free Pro after that.';
    return `<div class="yellowcard">
      <h3>They have free Pro and a paid subscription</h3>
      <p class="small">Their next renewal would be charged while the waiver still covers them. Stop the subscription at the end of the period they already paid for. ${esc(after)}</p>
      <button class="btn sm" data-act="cancel-sub" data-email="${esc(email)}">Cancel their subscription at period end</button>
    </div>`;
  }

  function viewDetail(d) {
    const u = d.user;
    const s = u.stripe;
    const live = d.stripeLive;
    const rows = [
      ['Email', u.email],
      ['Name', u.name || 'Not set'],
      ['Plan', u.entitlement.pro ? `Pro (${u.entitlement.plan})` : 'Free'],
      ['Where Pro comes from', sourceLabel(u.source)],
      ['Pro until', u.entitlement.pro ? (u.entitlement.until ? (u.entitlement.plan === 'comp' ? fmtDay(u.entitlement.until) : fmtDate(u.entitlement.until)) : 'No end date') : ''],
      ['Stripe', live ? `${live.status}${live.cancelAtPeriodEnd ? ', ends at period end' : ''}` : s && s.status ? `${s.status} (our record)` : 'No subscription'],
      ['Period ends', live ? fmtDate(live.currentPeriodEnd) : s ? fmtDate(s.currentPeriodEnd) : ''],
      ['Stripe customer', s && s.customerId ? s.customerId : ''],
      ['Account created', fmtTime(u.createdAt)],
      ['Last sync', u.lastSyncAt ? `${fmtTime(u.lastSyncAt)} (version ${u.syncRev})` : 'Never'],
      ['Waiver', waiverLine(u)],
    ].filter(([, v]) => v !== '');
    return `<div class="card">
      <div class="row between"><h2>${esc(u.email)}</h2><button class="btn sm ghost" data-act="close-detail">Close</button></div>
      ${d.stripeError ? '<p class="small fp-danger">Could not reach Stripe. Showing our own record.</p>' : ''}
      ${d.doubleBilling ? doubleBillingCard(u.email, u.comp && u.comp.active ? u.comp.until : null) : ''}
      <dl class="fpad-dl">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="row fpad-gap"><button class="btn sm" data-act="waive-for" data-email="${esc(u.email)}">${u.comp && u.comp.active ? 'Change waiver' : 'Waive Pro'}</button>
      ${u.comp && !u.comp.revokedAt ? `<button class="btn sm ghost fp-danger" data-act="revoke" data-email="${esc(u.email)}">Remove waiver</button>` : ''}</div>
    </div>`;
  }

  function viewUsers() {
    const s = st.search;
    const list = s.users === null ? '' : s.users.length ? s.users.map(userRow).join('') : '<p class="mute small">No accounts match.</p>';
    return `<form class="card" data-form="search">
        <h2>Find a user</h2>
        <label class="f" for="fpad-q">Email contains</label>
        <div class="row"><input type="text" id="fpad-q" name="q" minlength="3" maxlength="254" value="${esc(s.q)}" placeholder="at least 3 characters" autocomplete="off"><button class="btn pri" type="submit">Search</button></div>
        <div class="fpad-list">${list}</div>
      </form>
      ${s.detail ? viewDetail(s.detail) : ''}`;
  }

  async function openDetail(email) {
    const r = await op('userDetail', { email });
    if (!r.ok) { if (r.status !== 401 && r.status !== 403) toast(errText(r)); return; }
    st.search.detail = r.data;
    st.tab = 'users';
    renderMain();
    const card = document.querySelector('#fpad-section .card:last-child');
    if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Waive ----------------------------------------------------------------------

  function viewWaive() {
    const w = st.waive;
    const opt = (v, label) => `<option value="${v}"${w.length === v ? ' selected' : ''}>${label}</option>`;
    const res = w.result;
    return `<form class="card" data-form="waive">
        <h2>Waive Pro</h2>
        <p class="small mute">Gives free Pro to an email. It works even before they sign up: they get Pro the moment they sign in.</p>
        <label class="f" for="fpad-wemail">Email</label>
        <input type="email" id="fpad-wemail" name="email" required maxlength="254" value="${esc(w.email)}" autocomplete="off">
        <label class="f" for="fpad-wlen">How long</label>
        <select id="fpad-wlen" name="length">${opt('forever', 'Forever')}${opt('1m', '1 month')}${opt('3m', '3 months')}${opt('1y', '1 year')}${opt('date', 'Until a date')}</select>
        <div id="fpad-wdate-wrap"${w.length === 'date' ? '' : ' hidden'}>
          <label class="f" for="fpad-wdate">Last day of free Pro</label>
          <input type="date" id="fpad-wdate" name="date" min="${utcToday()}" value="${esc(w.date)}">
        </div>
        <label class="f" for="fpad-wnote">Note (optional)</label>
        <input type="text" id="fpad-wnote" name="note" maxlength="200" value="${esc(w.note)}" placeholder="family">
        <div class="row fpad-gap"><button class="btn pri" type="submit">Save</button></div>
      </form>
      ${res ? `<div class="card">
        <p><b>${esc(res.comp.email)}</b> has free Pro, ${esc(untilLabel(res.comp))}.${res.comp.signedUp ? '' : ' They have not signed up yet; it applies when they sign in.'}</p>
        ${res.doubleBilling ? doubleBillingCard(res.comp.email, res.comp.until) : ''}
      </div>` : ''}`;
  }

  async function saveWaive(form, btn) {
    const w = st.waive;
    w.email = form.email.value.trim();
    w.length = form.length.value;
    w.date = form.date ? form.date.value : '';
    w.note = form.note.value;
    const until = untilFromForm(w);
    if (until === '') { toast('Pick the last day first.'); return; }
    const done = busy(btn, 'Saving...');
    const r = await op('grantComp', { email: w.email, until, note: w.note });
    done();
    if (!r.ok) { if (r.status !== 401 && r.status !== 403) toast(errText(r)); return; }
    w.result = r.data;
    w.email = ''; w.note = ''; w.length = 'forever'; w.date = '';
    toast('Saved');
    st.comps.list = null;
    st.stats = null; // refreshed when the Stats tab opens
    rerenderSection();
  }

  // Waivers --------------------------------------------------------------------

  function viewComps() {
    const c = st.comps;
    if (!c.list) return '<div class="card"><p class="mute">Loading waivers...</p></div>';
    const sorted = c.list.slice().sort((a, b) => (Number(b.active) - Number(a.active)) || String(b.createdAt).localeCompare(String(a.createdAt)));
    const row = (x) => `<div class="fpad-row${x.active ? '' : ' off'}">
        <div class="grow">
          <b>${esc(x.email)}</b>
          <div class="small mute">${x.revokedAt ? `Removed ${esc(fmtDate(x.revokedAt))} by ${esc(x.revokedBy)}` : x.active ? esc(cap(untilLabel(x))) : `Ended ${esc(fmtDay(x.until))}`}${x.note ? ` · ${esc(x.note)}` : ''}</div>
          <div class="small mute">Given by ${esc(x.grantedBy)} on ${esc(fmtDate(x.createdAt))} · Signed up: ${x.signedUp ? 'yes' : 'no'}</div>
        </div>
        ${x.revokedAt ? '' : `<button class="btn sm ghost fp-danger" data-act="revoke" data-email="${esc(x.email)}">Remove</button>`}
      </div>`;
    return `<div class="card">
        <div class="row between"><h2>Waivers</h2>
          <label class="small fpad-check"><input type="checkbox" data-act="show-revoked"${c.showRevoked ? ' checked' : ''}> Show removed</label></div>
        ${sorted.length ? sorted.map(row).join('') : '<p class="mute small">No waivers yet.</p>'}
      </div>
      <div class="card">
        <h3>From COMP_EMAILS (edit in Vercel)</h3>
        ${c.env.length ? `<ul class="fpad-env">${c.env.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : '<p class="mute small">None.</p>'}
      </div>`;
  }

  async function loadComps() {
    const r = await op('listComps', { includeRevoked: st.comps.showRevoked });
    if (!r.ok) { if (r.status !== 401 && r.status !== 403) toast(errText(r)); return; }
    st.comps.list = r.data.comps;
    st.comps.env = r.data.env;
    if (st.tab === 'comps') rerenderSection();
  }

  async function revoke(email, btn) {
    if (!window.confirm(`Remove free Pro for ${email}? They go back to the free plan unless they pay. If you stopped their subscription earlier, it stays set to end: they can turn renewal back on in Manage billing.`)) return;
    const done = busy(btn, 'Removing...');
    const r = await op('revokeComp', { email });
    done();
    if (!r.ok) {
      if (r.status === 404 && r.data && r.data.envComp) toast('This email is in COMP_EMAILS. Remove it there in Vercel.');
      else if (r.status !== 401 && r.status !== 403) toast(errText(r));
      return;
    }
    toast(r.data.envComp ? 'Removed. Also remove it from COMP_EMAILS in Vercel.' : 'Waiver removed');
    // Update what is on screen from the answer instead of reloading (each reload is another call).
    const comp = r.data.comp;
    const d = st.search.detail;
    if (d && d.user.email === email) { d.user.comp = comp; d.doubleBilling = false; }
    if (st.comps.list) {
      st.comps.list = st.comps.showRevoked
        ? st.comps.list.map((x) => (x.email === email && !x.revokedAt ? comp : x))
        : st.comps.list.filter((x) => x.email !== email);
    }
    if (st.waive.result && st.waive.result.comp.email === email) st.waive.result = null;
    st.stats = null;
    rerenderSection();
  }

  async function cancelSub(email, btn) {
    if (!window.confirm(`Stop ${email}'s paid subscription at the end of the current period? They will not be charged again. Their free Pro waiver keeps Pro on.`)) return;
    const done = busy(btn, 'Stopping...');
    const r = await op('cancelSubAtPeriodEnd', { email });
    done();
    if (!r.ok) { if (r.status !== 401 && r.status !== 403) toast(errText(r)); return; }
    const ends = r.data.subscriptions.map((s) => fmtDate(s.currentPeriodEnd)).filter(Boolean).join(', ');
    toast(ends ? `Done. The subscription ends on ${ends}.` : 'Done. The subscription ends at period end.');
    if (st.waive.result && st.waive.result.comp.email === email) st.waive.result.doubleBilling = false;
    const d = st.search.detail;
    if (d && d.user.email === email) {
      d.doubleBilling = false;
      if (d.stripeLive) d.stripeLive.cancelAtPeriodEnd = true;
      if (d.user.stripe) d.user.stripe.cancelAtPeriodEnd = true;
    }
    st.stats = null;
    rerenderSection();
  }

  // Inbox ----------------------------------------------------------------------

  function ticketCard(t) {
    const reply = replyHref(t.email);
    const meta = t.meta || {};
    // Only a signed-in sender's email is checked. A signed-out sender can type anyone's address,
    // and their plan is only what the app claimed.
    const verified = !!t.userId;
    const plan = meta.plan ? `plan ${meta.plan}` : meta.clientPlan ? `plan ${meta.clientPlan} (claimed, not checked)` : '';
    const metaLine = [plan, meta.appVersion && `app ${meta.appVersion}`, meta.route && `screen ${meta.route}`, meta.signedIn ? 'signed in' : 'signed out', t.emailed ? 'emailed' : 'not emailed']
      .filter(Boolean).join(' · ');
    const who = !t.email ? 'No email given' : verified ? t.email : `Typed email, not verified: ${t.email}`;
    return `<div class="card fpad-ticket${t.status === 'resolved' ? ' off' : ''}">
      <div class="row between"><b>${esc(TOPIC[t.topic] || t.topic)}</b><span class="chip${t.status === 'open' ? ' warn' : ' good'}">${esc(t.status === 'open' ? 'Open' : 'Resolved')}</span></div>
      <div class="small ${verified ? 'mute' : 'fp-danger'}">${esc(who)}</div>
      <div class="small mute">${esc(fmtTime(t.createdAt))} · #${esc(String(t.id).slice(0, 8))}</div>
      <div class="fpad-msg">${esc(t.message)}</div>
      <div class="small mute">${esc(metaLine)}${meta.ua ? `<br>${esc(meta.ua)}` : ''}</div>
      ${t.status === 'resolved' && t.resolvedAt ? `<div class="small mute">Resolved ${esc(fmtTime(t.resolvedAt))} by ${esc(t.resolvedBy)}</div>` : ''}
      <div class="row fpad-gap">
        ${reply ? `<a class="btn sm" href="${esc(reply)}">Reply</a>` : ''}
        ${t.status === 'open' ? `<button class="btn sm" data-act="ticket" data-id="${esc(t.id)}" data-status="resolved">Mark resolved</button>` : `<button class="btn sm ghost" data-act="ticket" data-id="${esc(t.id)}" data-status="open">Reopen</button>`}
      </div>
    </div>`;
  }

  function viewInbox() {
    const i = st.inbox;
    const f = (v, label) => `<button type="button" data-act="inbox-filter" data-status="${v}" class="${i.status === v ? 'on' : ''}" aria-pressed="${i.status === v}">${label}</button>`;
    return `<div class="row between fpad-head"><h2>Support inbox</h2><div class="seg">${f('open', 'Open')}${f('resolved', 'Resolved')}${f('all', 'All')}</div></div>
      ${i.tickets === null ? '<p class="mute">Loading...</p>' : i.tickets.length ? i.tickets.map(ticketCard).join('') : '<div class="card"><p class="mute small">Nothing here.</p></div>'}
      ${i.more ? '<button class="btn block" data-act="inbox-more">Load more</button>' : ''}`;
  }

  async function loadInbox(more) {
    const i = st.inbox;
    const before = more && i.tickets && i.tickets.length ? i.tickets[i.tickets.length - 1].createdAt : undefined;
    const r = await op('listTickets', { status: i.status, limit: 50, before });
    if (!r.ok) { if (r.status !== 401 && r.status !== 403) toast(errText(r)); return; }
    i.tickets = more ? (i.tickets || []).concat(r.data.tickets) : r.data.tickets;
    i.more = r.data.tickets.length === 50;
    if (st.tab === 'inbox') rerenderSection();
  }

  async function setTicket(id, status, btn) {
    const done = busy(btn, 'Saving...');
    const r = await op('setTicket', { id, status });
    done();
    if (!r.ok) { if (r.status !== 401 && r.status !== 403) toast(errText(r)); return; }
    toast(status === 'resolved' ? 'Marked resolved' : 'Reopened');
    // Update the list from the answer instead of reloading it (and the stats) every time.
    const i = st.inbox, t = r.data.ticket;
    if (i.tickets) i.tickets = i.tickets.map((x) => (x.id === id ? t : x)).filter((x) => i.status === 'all' || x.status === i.status);
    if (st.stats && st.stats.tickets) st.stats.tickets.open = Math.max(0, st.stats.tickets.open + (status === 'resolved' ? -1 : 1));
    rerenderSection();
  }

  // Audit ----------------------------------------------------------------------

  function detailText(d) {
    if (!d || typeof d !== 'object') return '';
    const part = (x) => (x ? `${x.until ? `until ${fmtDay(x.until)}` : 'forever'}${x.note ? `, ${x.note}` : ''}` : 'none');
    if (d.before !== undefined || d.after !== undefined) {
      if (d.after === undefined) return `was ${part(d.before)}`;
      return d.before === undefined ? part(d.after) : `${part(d.before)} → ${part(d.after)}`;
    }
    if (Array.isArray(d.subscriptions)) return `${d.subscriptions.join(', ')}${d.failed ? ' (stopped part way, check Stripe)' : ''}`;
    if (d.topic) return `${TOPIC[d.topic] || d.topic}${d.email ? `, ${d.email}` : ''}`;
    return '';
  }

  function viewAudit() {
    const a = st.audit;
    if (!a.entries) return '<div class="card"><p class="mute">Loading...</p></div>';
    const rows = a.entries.map((e) => `<tr><td class="small mute">${esc(fmtTime(e.createdAt))}</td><td>${esc(ACTION[e.action] || e.action)}</td><td>${esc(e.target || '')}</td><td class="small mute">${esc(detailText(e.detail))}</td><td class="small mute">${esc(e.adminEmail)}</td></tr>`).join('');
    // On a phone the same entries show as stacked cards, so nothing hides off to the right.
    const cards = a.entries.map((e) => {
      const d = detailText(e.detail);
      return `<li class="fpad-acard"><div class="row between"><b>${esc(ACTION[e.action] || e.action)}</b><span class="small mute">${esc(fmtTime(e.createdAt))}</span></div>
        ${e.target ? `<div class="fpad-atarget">${esc(e.target)}</div>` : ''}${d ? `<div class="small mute">${esc(d)}</div>` : ''}<div class="small mute">by ${esc(e.adminEmail)}</div></li>`;
    }).join('');
    return `<div class="card">
        <h2>Audit log</h2>
        ${a.entries.length ? `<div class="fpad-scroll fpad-wide"><table class="fpad-table"><thead><tr><th>When</th><th>What</th><th>Who it was about</th><th>Details</th><th>Admin</th></tr></thead><tbody>${rows}</tbody></table></div><ul class="fpad-acards">${cards}</ul>` : '<p class="mute small">No actions yet.</p>'}
      </div>
      ${a.more ? '<button class="btn block" data-act="audit-more">Load more</button>' : ''}`;
  }

  async function loadAudit(more) {
    const a = st.audit;
    const before = more && a.entries && a.entries.length ? a.entries[a.entries.length - 1].createdAt : undefined;
    const r = await op('audit', { limit: 100, before });
    if (!r.ok) { if (r.status !== 401 && r.status !== 403) toast(errText(r)); return; }
    a.entries = more ? (a.entries || []).concat(r.data.entries) : r.data.entries;
    a.more = r.data.entries.length === 100;
    if (st.tab === 'audit') rerenderSection();
  }

  // ---------------------------------------------------------------------------
  // Events

  function openTab(tab) {
    st.tab = tab;
    renderMain();
    if (tab === 'stats') loadStats();
    if (tab === 'comps') loadComps();
    if (tab === 'inbox') loadInbox(false);
    if (tab === 'audit') loadAudit(false);
  }

  async function signOut() {
    if (!window.confirm('This signs this account out on every device, including your phone.')) return;
    await post('/api/auth/logout', {});
    st.email = ''; st.codeSent = false; st.devCode = '';
    renderSignIn();
  }

  async function onClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'INPUT') return;
    const act = el.dataset.act;
    if (act === 'tab') return openTab(el.dataset.tab);
    if (act === 'signout') return signOut();
    if (act === 'restart') { st.codeSent = false; st.devCode = ''; return renderSignIn(); }
    if (act === 'refresh-stats') return loadStats();
    if (act === 'detail') return openDetail(el.dataset.email);
    if (act === 'close-detail') { st.search.detail = null; return rerenderSection(); }
    if (act === 'waive-for') { st.waive.email = el.dataset.email; st.waive.result = null; return openTab('waive'); }
    if (act === 'revoke') return revoke(el.dataset.email, el);
    if (act === 'cancel-sub') return cancelSub(el.dataset.email, el);
    if (act === 'inbox-filter') { st.inbox.status = el.dataset.status; st.inbox.tickets = null; rerenderSection(); return loadInbox(false); }
    if (act === 'inbox-more') return loadInbox(true);
    if (act === 'ticket') return setTicket(el.dataset.id, el.dataset.status, el);
    if (act === 'audit-more') return loadAudit(true);
    return undefined;
  }

  function onChange(e) {
    const t = e.target;
    if (t.dataset && t.dataset.act === 'show-revoked') { st.comps.showRevoked = t.checked; loadComps(); return; }
    if (t.id === 'fpad-wlen') {
      st.waive.length = t.value;
      const wrap = document.getElementById('fpad-wdate-wrap');
      if (wrap) wrap.hidden = t.value !== 'date';
    }
  }

  async function onSubmit(e) {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    const msg = document.getElementById('fpad-msg');
    const kind = form.dataset.form;
    if (kind === 'start') {
      st.signinEmail = form.email.value.trim();
      const done = busy(btn, 'Sending...');
      const r = await post('/api/auth/start', { email: st.signinEmail });
      done();
      if (!r.ok) { if (msg) msg.textContent = errText(r); return; }
      st.codeSent = true;
      st.devCode = (r.data && r.data.devCode) || '';
      renderSignIn();
      const c = document.getElementById('fpad-code');
      if (c) c.focus();
      return;
    }
    if (kind === 'code') {
      const done = busy(btn, 'Checking...');
      const r = await post('/api/auth/code', { email: st.signinEmail, code: form.code.value.trim() });
      done();
      if (!r.ok) { if (msg) msg.textContent = errText(r); return; }
      st.codeSent = false; st.devCode = '';
      return start();
    }
    if (kind === 'search') {
      const q = form.q.value.trim();
      st.search.q = q;
      if (q.length < 3) { toast(ERR.invalid_q); return; }
      const done = busy(btn, 'Searching...');
      const r = await op('searchUsers', { q });
      done();
      if (!r.ok) { if (r.status !== 401 && r.status !== 403) toast(errText(r)); return; }
      st.search.users = r.data.users;
      rerenderSection();
      return;
    }
    if (kind === 'waive') return saveWaive(form, btn);
    return undefined;
  }

  async function start() {
    renderLoading();
    const r = await post('/api/admin', { op: 'whoami' });
    if (r.status === 401) return renderSignIn();
    if (r.status === 403 && r.data && r.data.error === 'not_admin') return renderNotAdmin();
    if (!r.ok) {
      shell(`<div class="card fpad-narrow"><p>${esc(errText(r))}</p><button class="btn" data-act="tab" data-tab="stats">Try again</button></div>`);
      return undefined;
    }
    st.email = r.data.email;
    st.tab = 'stats';
    renderMain();
    loadStats();
    return undefined;
  }

  function boot() {
    root = document.getElementById('fpad-root');
    if (!root) return;
    root.addEventListener('click', (e) => { if (!st.email && e.target.closest('[data-act="tab"]')) { e.preventDefault(); start(); return; } onClick(e); });
    root.addEventListener('change', onChange);
    root.addEventListener('submit', onSubmit);
    const out = document.getElementById('fpad-signout');
    if (out) out.addEventListener('click', signOut);
    start();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
