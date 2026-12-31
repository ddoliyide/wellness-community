import { createClient } from '@supabase/supabase-js';
import './style.css';

/* ---------- small helpers ---------- */
const $ = (i) => document.getElementById(i);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = (n, c = '') => `<svg class="${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = new Date(); today.setHours(0, 0, 0, 0);
const DAY = 864e5;
const toast = (t) => { const e = $('toast'); e.innerHTML = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3000); };
const fmtT = (t) => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; return m ? `${h}:${pad(m)} ${ap}` : `${h} ${ap}`; };
const dayName = (s) => { if (s === ymd(today)) return 'Today'; if (s === ymd(addD(today, 1))) return 'Tomorrow'; return parse(s).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }); };
const ago = (t) => { const m = Math.round((Date.now() - t) / 6e4); return m < 60 ? `${Math.max(1, m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };
const digits = (p) => String(p || '').replace(/\D/g, '').replace(/^(\d{10})$/, '1$1');
const waLink = (phone, text) => `https://wa.me/${digits(phone)}?text=${encodeURIComponent(text)}`;
const safeUrl = (u) => (/^https:\/\//i.test(u || '') ? u : '');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/* ---------- reference data ---------- */
const INTERESTS = [['fitness', 'Fitness', '#3f9a5c'], ['outdoors', 'Hiking & outdoors', '#2f7f6f'], ['nutrition', 'Nutrition & cooking', '#b7791f'], ['mental', 'Mental health', '#3b6fb6'], ['prayer', 'Prayer', '#c767bd'], ['bible', 'Bible study', '#7a5bc7'], ['evangelism', 'Evangelism', '#d0553b'], ['worship', 'Worship & music', '#9b3b5a'], ['serving', 'Serving & outreach', '#0f7a8a'], ['careers', 'Careers', '#1d286a'], ['business', 'Business & side hustles', '#6b7570'], ['creative', 'Creative & arts', '#c2477a']];
const INT = Object.fromEntries(INTERESTS.map(([id, n, c]) => [id, { n, c }]));
const COLORS = ['#1d286a', '#c767bd', '#2f7f6f', '#9b3b5a', '#7a5bc7', '#b7791f', '#0f7a8a', '#d0553b', '#3b6fb6'];
const colorOf = (id) => COLORS[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const initials = (n) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const BCATS = [['sale', 'For sale', '#b7791f'], ['jobs', 'Jobs & opportunities', '#1d286a'], ['need', 'Need help', '#d0553b'], ['offer', 'Offering help', '#2f7f6f']];
const BCAT = Object.fromEntries(BCATS.map(([id, n, c]) => [id, { n, c }]));
const AURAS = [['#cefe51', '#2f7f6f', '#0f0c10'], ['#f2a24b', '#c767bd', '#1a1220'], ['#c767bd', '#1d286a', '#0b0a12'], ['#cefe51', '#1d286a', '#0f0c10'], ['#f2a24b', '#9b3b5a', '#160f12'], ['#c767bd', '#2f7f6f', '#0f0c10']];
const aura = (i) => { const [a, b, c] = AURAS[i % 6]; return `background:radial-gradient(55% 55% at 72% 78%,${a},transparent 70%),radial-gradient(60% 65% at 22% 18%,${b},transparent 70%),${c}`; };

/* ---------- backend ---------- */
const FROM_LINK = /access_token=|error_description=/.test(location.hash);
const LINK_ERR = new URLSearchParams(location.hash.slice(1)).get('error_description');
const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  ...(import.meta.env.DEV && import.meta.env.VITE_TEST_JWT ? { accessToken: async () => import.meta.env.VITE_TEST_JWT } : {}),
});
const TEST_UID = import.meta.env.DEV ? import.meta.env.VITE_TEST_UID : null;

const S = { uid: null, email: '', me: null, members: [], pending: [], invites: [], events: [], prayers: [], posts: [], photos: [], fu: {}, week: [], loaded: false, ready: false };
const mem = (id) => S.members.find((m) => m.id === id) || S.pending.find((m) => m.id === id);
const nm = (m) => (m ? `${m.first} ${m.last}` : 'A member');
const ME = () => S.uid;
const me = () => S.me;
const isLeader = () => S.me?.status === 'active' && S.me?.role === 'leader';
const isMember = () => S.me?.status === 'active';
const active = () => S.members;
const pending = () => S.pending;
const av = (id, c = '') => { const m = mem(id); if (!m) return `<span class="av ${c}" style="background:#8d8791">?</span>`; return `<span class="av ${c}" style="background:${colorOf(id)}" title="${esc(nm(m))}">${esc(initials(nm(m)))}</span>`; };
const intChip = (id) => (INT[id] ? `<span><i class="dot" style="background:${INT[id].c}"></i>${esc(INT[id].n)}</span>` : '');
const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; };
const must = ({ data, error }) => { if (error) throw error; return data; };
const fail = (e) => { console.error(e); toast(e?.message && e.message.length < 120 ? esc(e.message) : 'Something went wrong. Check your connection and try again.'); };

const mapProfile = (p) => ({ ...p, joined: (p.approved_at || p.created_at || '').slice(0, 10) || ymd(today), show: { phone: p.show_phone, email: p.show_email }, lastSeen: p.last_seen ? Date.parse(p.last_seen) : Date.now() });

async function loadMe() {
  if (TEST_UID) { S.uid = TEST_UID; } else {
    const { data } = await sb.auth.getSession();
    S.uid = data.session?.user?.id || null; S.email = data.session?.user?.email || '';
  }
  S.me = null;
  if (S.uid) { const r = await sb.from('profiles').select('*').eq('id', S.uid).maybeSingle(); if (r.error) throw r.error; S.me = r.data ? mapProfile(r.data) : null; }
}
async function loadAll() {
  if (!isMember()) { S.loaded = true; return; }
  const since = new Date(Date.now() - 30 * DAY).toISOString();
  const [d, e, r, pf, pm, po, ph, fu, pe] = await Promise.all([
    sb.from('directory').select('*'),
    sb.from('events').select('*'),
    sb.from('rsvps').select('event_id,user_id,created_at').order('created_at'),
    sb.from('prayer_feed').select('*').order('created_at', { ascending: false }).limit(100),
    sb.from('prayer_marks').select('prayer_id,user_id'),
    sb.from('posts').select('*').gte('created_at', since).order('created_at', { ascending: false }),
    sb.from('photos').select('*').order('created_at', { ascending: false }).limit(500),
    isLeader() ? sb.from('followups').select('*') : Promise.resolve({ data: [] }),
    isLeader() ? sb.from('profiles').select('*').eq('status', 'pending').order('created_at') : Promise.resolve({ data: [] }),
  ]);
  const goingBy = {}; for (const x of must(r)) (goingBy[x.event_id] ??= []).push(x.user_id);
  const marks = {}; for (const x of must(pm)) (marks[x.prayer_id] ??= []).push(x.user_id);
  S.members = must(d).map(mapProfile);
  S.events = must(e).map((x) => ({ id: x.id, title: x.title, ints: x.ints || [], date: x.date, start: x.start_time.slice(0, 5), end: x.end_time ? x.end_time.slice(0, 5) : '', mode: x.mode, where: x.location, desc: x.description, rep: x.repeat, skip: x.skip || [], host: x.host, going: goingBy[x.id] || [] }));
  S.prayers = must(pf).map((x) => ({ id: x.id, by: x.user_id, mine: x.mine, vis: x.vis, anon: x.anon, text: x.text, at: Date.parse(x.created_at), prayed: marks[x.id] || [], answered: x.answered, answer: x.answer }));
  S.posts = must(po).map((x) => ({ ...x, by: x.user_id, at: Date.parse(x.created_at) }));
  S.photos = must(ph).map((x) => ({ id: x.id, by: x.user_id, path: x.path, album: x.album, at: Date.parse(x.created_at) }));
  S.fu = Object.fromEntries(must(fu).map((x) => [x.key, x]));
  S.pending = must(pe).map(mapProfile);
  S.invites = isLeader() ? ((await sb.from('leader_invites').select('email,created_at').order('created_at')).data || []) : [];
  S.loaded = true;
}
async function loadWeek() { try { S.week = await rpc('public_week'); } catch (e) { S.week = []; } }
const refresh = async () => { await loadAll(); render(); };
const act = (p, msg) => p.then(async (x) => { await loadAll(); render(); if (msg) toast(msg); return x; }).catch(fail);

/* ---------- events helpers ---------- */
function occ(list, from, to) { const out = []; for (const e of list) { let d = parse(e.date); if (e.rep === 'weekly') { while (d < from) d = addD(d, 7); for (; d <= to; d = addD(d, 7)) if (!(e.skip || []).includes(ymd(d))) out.push({ ...e, on: ymd(d) }); } else if (d >= from && d <= to) out.push({ ...e, on: ymd(d) }); } return out.sort((a, b) => (a.on + a.start).localeCompare(b.on + b.start)); }
const at = (on, t) => { const [h, m] = t.split(':').map(Number); const d = parse(on); d.setHours(h, m); return d; };
const upcoming = (days = 45) => occ(S.events, today, addD(today, days)).filter((e) => at(e.on, e.end || e.start) >= new Date());
const going = (e) => e.going.includes(ME());
const stamp = (on, t) => on.replace(/-/g, '') + 'T' + t.replace(':', '') + '00';
const endT = (e) => e.end || (() => { const [h, m] = e.start.split(':').map(Number); return pad(Math.min(h + 1, 23)) + ':' + pad(m); })();
const gcal = (e) => { const p = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: stamp(e.on, e.start) + '/' + stamp(e.on, endT(e)), details: [e.desc, e.mode === 'online' ? e.where : ''].filter(Boolean).join('\n\n'), location: e.where }); if (e.rep) p.set('recur', 'RRULE:FREQ=WEEKLY'); return 'https://calendar.google.com/calendar/render?' + p; };
const ocal = (e) => 'https://outlook.live.com/calendar/0/action/compose?' + new URLSearchParams({ subject: e.title, startdt: `${e.on}T${e.start}:00`, enddt: `${e.on}T${endT(e)}:00`, body: e.desc || '', location: e.where, path: '/calendar/action/compose', rru: 'addevent' });
const relDays = (s) => { const d = Math.round((parse(s) - today) / DAY); return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`; };
const forYou = (e) => e.ints.some((i) => (me()?.ints || []).includes(i));
const once = (a) => a.filter((e, i) => a.findIndex((x) => x.id === e.id) === i);

/* ---------- routing ---------- */
const APP_NAV = [['home', 'Home', 'home'], ['events', 'Events', 'cal'], ['members', 'Members', 'users'], ['prayer', 'Prayer', 'pray'], ['board', 'Board', 'board'], ['gallery', 'Gallery', 'photo']];
const LEAD_NAV = [['approvals', 'Approvals', 'check'], ['followup', 'Follow-up', 'flag']];
let route = '', sub = '';
const go = (h) => { if (location.hash === '#' + h) render(); else location.hash = h; };
function parseRoute() { const h = location.hash.replace(/^#\/?/, ''); const [a, b] = h.split('/'); route = a || ''; sub = b || ''; }
function stage() { if (!S.uid) return 'visitor'; if (!S.me) return 'noprofile'; if (S.me.status !== 'active') return 'applicant'; return 'member'; }
function guard() {
  const st = stage();
  if (route === 'app') {
    if (st === 'visitor') { go('/signin'); return false; }
    if (st === 'noprofile') { J.step = 1; go('/join'); return false; }
    if (st === 'applicant') { go('/pending'); return false; }
    if (LEAD_NAV.some((n) => n[0] === sub) && !isLeader()) { go('/app/home'); return false; }
  }
  if (route === 'pending' && st !== 'applicant') { go(st === 'member' ? '/app/home' : '/join'); return false; }
  if ((route === 'join' || route === 'signin') && st === 'member') { go('/app/home'); return false; }
  if ((route === 'join' || route === 'signin') && st === 'applicant') { go('/pending'); return false; }
  if (route === 'join' && st === 'noprofile' && J.step < 2 && J.stage !== 'details') { J.stage = 'details'; }
  return true;
}
function render() {
  parseRoute(); if (!S.ready) { $('root').innerHTML = '<div class="auth"><div class="panel" style="text-align:center"><p class="mute">Loading…</p></div></div>'; return; }
  if (!guard()) return;
  const r = route === 'app' ? vApp() : route === 'join' ? vJoin() : route === 'signin' ? vSignin() : route === 'pending' ? vPending() : vLanding();
  $('root').innerHTML = r;
  document.title = route === 'app' ? `${(APP_NAV.concat(LEAD_NAV, [['profile', 'Your profile']]).find((n) => n[0] === sub) || APP_NAV[0])[1]} · Wellness Community` : 'Wellness Community at ONE LA';
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

/* ---------- public landing ---------- */
const brand = (style = '') => `<a class="brand" href="#/" ${style}><svg class="logo"><use href="#logo"/></svg><b>Wellness<br>Community<small>at ONE Los Angeles</small></b></a>`;
function vLanding() {
  const week = occ(S.week.map((w) => ({ id: w.title + w.date, title: w.title, date: w.date, start: w.start_time.slice(0, 5), mode: w.mode, rep: w.repeat, skip: w.skip || [] })), today, addD(today, 7)).slice(0, 5);
  const signed = stage() !== 'visitor';
  return `<div class="pub">
  <header class="pnav">${brand()}<span class="sp"></span><a class="lnk" href="#about">About</a><a class="lnk" href="#rhythm">What we do</a><a class="lnk" href="#faq">FAQ</a>${signed ? '<a class="btn lime sm" href="#/app/home">Open the app</a>' : '<a class="btn wline sm" href="#/signin">Sign in</a><a class="btn lime sm" href="#/join">Join us</a>'}</header>
  <div class="wrap">
   <section class="hero"><span class="eyebrow"><i class="dot" style="background:var(--lime)"></i>A community of ONE Los Angeles</span>
    <h1 class="disp">Whole people. One family.</h1>
    <p>We're the members of ONE LA who show up for each other: body, mind and spirit. Hikes and workouts, prayer calls, honest conversations, and a table where everyone has a seat.</p>
    <div class="ctas"><a class="btn lime lg" href="#/join">Join the community ${ico('arrow')}</a><a class="btn wline lg" href="#rhythm">See what we do</a></div>
    <div class="stage" role="img" aria-label="Worship night"><i class="beam" style="left:18%;transform:rotate(14deg)"></i><i class="beam" style="left:46%;transform:rotate(-4deg)"></i><i class="beam" style="left:72%;transform:rotate(-16deg)"></i><div class="crowd"></div></div>
   </section>
   <section class="sec" id="about"><h2 class="disp">Built for the <em>whole you</em></h2>
    <p class="lead">Wellness at ONE isn't a program. It's people. Members lead what they love, and everyone's welcome to jump in.</p>
    <div class="pillars">
     <div class="pillar"><div class="ic">${ico('run')}</div><h3>Body</h3><p>Sunrise hikes, stretch sessions, workouts in the park and cook-alongs that make healthy food fun.</p><div class="tags"><span>Fitness</span><span>Outdoors</span><span>Nutrition</span></div></div>
     <div class="pillar"><div class="ic">${ico('heart')}</div><h3>Mind</h3><p>Safe circles to talk about stress, anxiety and life transitions, with members who care.</p><div class="tags"><span>Mental health</span><span>Careers</span><span>Creative</span></div></div>
     <div class="pillar"><div class="ic">${ico('book')}</div><h3>Spirit</h3><p>Morning prayer calls, Bible study, worship and taking hope to the streets of LA together.</p><div class="tags"><span>Prayer</span><span>Evangelism</span><span>Worship</span></div></div>
    </div></section>
   <section class="sec" id="rhythm"><h2 class="disp">A week with us</h2>
    <div class="rhythm"><div class="rlist">${week.length ? week.map((e) => `<div class="ritem"><div class="when">${parse(e.on).toLocaleDateString(undefined, { weekday: 'short' })}<br>${fmtT(e.start)}</div><div><b>${esc(e.title)}</b><small>${e.mode === 'online' ? 'Online' : 'In person'}${e.rep ? ' · every week' : ''}</small></div></div>`).join('') : '<div class="ritem"><div><b>New events are posted every week</b><small>Join to see them all.</small></div></div>'}
      <p class="note" style="color:#9d97a1;margin-top:4px">Members see the full calendar, RSVP and get the links.</p></div>
     <div class="quote"><p>“I moved to LA knowing nobody. A few hikes and one prayer call later, I had a family.”</p><small>A Wellness Community member</small></div></div></section>
   <section class="sec"><h2 class="disp">How to join</h2>
    <div class="steps"><div class="step"><h3>Tell us about you</h3><p>Your name, how to reach you and what you're into. It takes two minutes.</p></div>
     <div class="step"><h3>A leader says hi</h3><p>We confirm you're part of ONE LA, usually within a day or two.</p></div>
     <div class="step"><h3>Jump in</h3><p>See every event, meet members, share prayer requests and join the WhatsApp groups.</p></div></div></section>
   <section class="sec" id="faq"><h2 class="disp">Questions</h2><div class="faq">
    <details><summary>Do I need to be part of ONE LA?</summary><p>The community is for people who call ONE LA home, whether you're new or have been here for years. If you're just visiting, start with a Sunday service and come say hi.</p></details>
    <details><summary>Is it free?</summary><p>Yes. Some events, like a brunch or a class, may ask you to bring a dish or chip in, and it always says so on the event.</p></details>
    <details><summary>Who can see my details?</summary><p>Only approved members. You choose whether your phone, email and birthday show in the member directory, and you can change it any time. Leaders can see your contact details so they can check in.</p></details>
    <details><summary>What about the WhatsApp groups?</summary><p>They're still where we chat day to day. This is the home base: everything that's coming up, who's who, and prayer.</p></details>
   </div></section>
   <section class="cta"><h2 class="disp">Come as you are.</h2><a class="btn dark lg" href="#/join">Join the community ${ico('arrow')}</a></section>
   <footer class="pfoot"><span>Wellness Community is a ministry of <a href="https://one.online/" target="_blank" rel="noopener">ONE Los Angeles</a>.</span><span><a href="https://one.online/" target="_blank" rel="noopener">Plan a visit</a></span></footer>
  </div></div>`;
}

/* ---------- join / sign in / pending ---------- */
let J = { step: 1, ints: [], stage: 'details' }; // stage: details -> code -> details2 (interests)
const bdaySelect = (val = '') => { const [mm, dd] = val ? val.split('-') : ['', '']; return `<div class="g2"><select class="f" id="jBm" aria-label="Birthday month"><option value="">Month</option>${MONTHS.map((m, i) => `<option value="${pad(i + 1)}" ${mm === pad(i + 1) ? 'selected' : ''}>${m}</option>`).join('')}</select><select class="f" id="jBd" aria-label="Birthday day"><option value="">Day</option>${[...Array(31)].map((_, i) => `<option ${dd === pad(i + 1) ? 'selected' : ''}>${pad(i + 1)}</option>`).join('')}</select></div>`; };
const panelTop = (right) => `<div class="top">${brand('style="color:var(--ink)"')}${right}</div>`;
function vJoin() {
  const signed = !!S.uid;
  if (J.stage === 'code') return vCode('join');
  const s = J.step;
  return `<div class="auth"><div class="panel">
   ${panelTop(signed ? '<button class="btn ghost sm" data-signout>Sign out</button>' : '<a class="btn ghost sm" href="#/">Cancel</a>')}
   <div class="progress"><i class="on"></i><i class="${s > 1 ? 'on' : ''}"></i></div>
   <p class="note" style="margin-bottom:14px">Step ${s} of 2</p>
   ${s === 1 ? `<h1 class="disp">Join the community</h1><p class="mute">A leader will confirm you're part of ONE LA, then you're in.</p>
   <form id="j1"><div class="g2"><label class="fl">First name<input class="f" id="jF" required maxlength="40" autocomplete="given-name" value="${esc(J.first || '')}"></label><label class="fl">Last name<input class="f" id="jL" required maxlength="60" autocomplete="family-name" value="${esc(J.last || '')}"></label></div>
    ${signed ? `<p class="note">Signed in as <b>${esc(S.email)}</b></p>` : `<label class="fl">Email<input class="f" id="jE" type="email" required autocomplete="email" value="${esc(J.email || '')}"></label>`}
    <label class="fl">Mobile number<input class="f" id="jP" type="tel" required maxlength="30" autocomplete="tel" placeholder="(323) 555-0123" value="${esc(J.phone || '')}"></label>
    <div class="fl">Birthday <span class="mute" style="font-weight:400">(optional, so we can celebrate you)</span>${bdaySelect(J.bday)}</div>
    <button class="btn dark lg" id="j1Btn">${signed ? 'Continue' : 'Email me a code'}</button>
    ${signed ? '' : '<p class="note" style="text-align:center">We’ll email you a code to confirm it’s you. Already a member? <a href="#/signin">Sign in</a></p>'}</form>`
    : `<h1 class="disp">What are you into?</h1><p class="mute">Pick as many as you like. We'll show you events and people that match.</p>
   <form id="j2"><div class="ints" id="jInts">${INTERESTS.map(([id, n, c]) => `<button type="button" data-int="${id}" aria-pressed="${J.ints.includes(id)}"><i class="dot" style="background:${c}"></i>${esc(n)}</button>`).join('')}</div>
    <label class="fl">Who invited you, or how did you hear about us?<input class="f" id="jI" maxlength="120" placeholder="e.g. a friend's name, or the ONE website" value="${esc(J.inv || '')}"></label>
    <label class="fl">Anything you'd like us to know? <span class="mute" style="font-weight:400">(optional)</span><textarea class="f" id="jN" maxlength="600" placeholder="Which service you attend, what you're looking for…">${esc(J.note || '')}</textarea></label>
    <label class="check"><input type="checkbox" id="jDir" checked>Show my phone and email to other members in the directory. You can change this later.</label>
    <div class="g2"><button type="button" class="btn line lg" data-jback>Back</button><button class="btn dark lg" id="j2Btn">Send my request</button></div></form>`}
  </div></div>`;
}
function vCode(kind) {
  const email = kind === 'join' ? J.email : SI.email;
  return `<div class="auth"><div class="panel">${panelTop('<button class="btn ghost sm" data-codeback>Back</button>')}
   <h1 class="disp">Check your email</h1><p class="mute">We sent an email to <b>${esc(email)}</b>. Tap the link in it, or enter the code if it has one. It can take a minute. Check spam if you don’t see it.</p>
   <form id="code" data-kind="${kind}"><label class="fl">Code<input class="f" id="cC" inputmode="numeric" autocomplete="one-time-code" required minlength="6" maxlength="8" placeholder="••••••" style="letter-spacing:.4em;font-size:22px;text-align:center"></label>
    <button class="btn dark lg" id="cBtn">Continue</button>
    <p class="note" style="text-align:center">Didn’t get it? <button type="button" class="linkb" data-resend="${kind}" style="text-decoration:underline">Send a new code</button></p></form></div></div>`;
}
let SI = { stage: 'email', email: '' };
function vSignin() {
  if (SI.stage === 'code') return vCode('signin');
  return `<div class="auth"><div class="panel">${panelTop('<a class="btn ghost sm" href="#/">Back</a>')}
   <h1 class="disp">Welcome back</h1><p class="mute">We'll email you a code. No password to remember.</p>
   <form id="si"><label class="fl">Email<input class="f" id="siV" type="email" required autocomplete="email" value="${esc(SI.email)}"></label>
    <button class="btn dark lg" id="siBtn">Email me a code</button>
    <p class="note" style="text-align:center">New here? <a href="#/join">Join the community</a></p></form></div></div>`;
}
function vPending() {
  const a = me(); const declined = a.status === 'declined';
  return `<div class="auth"><div class="panel">${panelTop('<button class="btn ghost sm" data-signout>Sign out</button>')}
   <div class="pending-art">${ico('hourglass')}</div>
   ${declined ? `<h1 class="disp">Thanks for your interest, ${esc(a.first)}</h1><p class="mute">A leader wasn’t able to approve your request right now. If you think that’s a mistake, say hi to a Wellness leader after a Sunday service.</p>`
    : `<h1 class="disp">You're on the list, ${esc(a.first)}!</h1>
   <p class="mute">A leader will review your request, usually within a day or two. They may text you to say hi. Come back here any time to check.</p>
   <div class="tl"><div class="done"><span><b>Request sent</b><br><small class="mute">${new Date(a.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span></div><div class="now"><span><b>A leader confirms you're part of ONE LA</b><br><small class="mute">Usually within a day or two</small></span></div><div><span><b>You're in</b><br><small class="mute">Events, members, prayer and more</small></span></div></div>
   <p class="note" style="margin-bottom:16px">You picked: ${a.ints.map((i) => INT[i]?.n).filter(Boolean).join(', ') || 'no interests yet'}.</p>`}
   <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn dark" data-recheck>Check again</button><a class="btn lime" href="https://one.online/" target="_blank" rel="noopener">Plan a Sunday at ONE</a></div>
  </div></div>`;
}

/* ---------- member app ---------- */
function vApp() {
  const cur = sub || 'home';
  const pc = pending().length, fc = followups().filter((f) => !f.done).length;
  const navA = ([id, l, i]) => `<a href="#/app/${id}" ${cur === id ? 'aria-current="page"' : ''}>${ico(i)}${l}${id === 'approvals' && pc ? `<span class="n">${pc}</span>` : id === 'followup' && fc ? `<span class="n">${fc}</span>` : ''}</a>`;
  const body = ({ home: vHome, events: vEvents, members: vMembers, prayer: vPrayer, board: vBoard, gallery: vGallery, profile: vProfile, approvals: vApprovals, followup: vFollow }[cur] || vHome)();
  return `<div class="app">
   <aside class="side">${brand()}<nav>${APP_NAV.map(navA).join('')}</nav>
    ${isLeader() ? `<div class="lab">Leaders</div><nav>${LEAD_NAV.map(navA).join('')}</nav>` : ''}
    <span class="sp"></span>
    <a class="me" href="#/app/profile">${av(ME())}<span><b style="font-size:14px">${esc(nm(me()))}</b><small>${isLeader() ? 'Leader' : 'Member'} · Edit profile</small></span></a>
    <a class="one" href="https://one.online/" target="_blank" rel="noopener">ONE Los Angeles ↗</a></aside>
   <div style="min-width:0">
    <div class="mtop">${brand()}<span class="sp"></span><button class="btn icon" style="color:#fff" data-more aria-label="More">${ico('menu')}${isLeader() && pc ? `<span class="chip lime" style="padding:0 6px;margin-left:-6px">${pc}</span>` : ''}</button><a href="#/app/profile" aria-label="Your profile">${av(ME(), 'sm')}</a></div>
    <main>${body}</main>
   </div>
   <nav class="mtabs">${APP_NAV.slice(0, 5).map(([id, l, i]) => `<a href="#/app/${id}" ${cur === id ? 'aria-current="page"' : ''}>${ico(i)}${l}</a>`).join('')}</nav>
  </div>`;
}
const evRow = (e) => `<button class="row-i" data-ev="${e.id}" data-on="${e.on}"><div class="datebox"><small>${parse(e.on).toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</small><b>${parse(e.on).getDate()}</b></div>
 <div class="t"><b>${esc(e.title)}</b><small><span>${dayName(e.on)} · ${fmtT(e.start)}</span><span>${e.mode === 'online' ? 'Online' : esc(e.where.split(',')[0])}</span>${e.rep ? '<span>Weekly</span>' : ''}</small></div>
 ${going(e) ? '<span class="chip lime">Going</span>' : forYou(e) ? '<span class="chip orchid">For you</span>' : ''}<span class="stack">${e.going.slice(0, 3).map((id) => av(id, 'sm')).join('')}</span></button>`;
function nextBday(x) { if (!x.bday) return null; let d = new Date(today.getFullYear(), +x.bday.slice(0, 2) - 1, +x.bday.slice(3)); if (d < today) d.setFullYear(d.getFullYear() + 1); return d; }
function vHome() {
  const up = upcoming(), m = me(), h = new Date().getHours();
  const next = up.find(going) || up[0];
  const forU = once(up.filter((e) => e !== next && !going(e) && forYou(e) && e.id !== next?.id)).slice(0, 3);
  const mine = once(up.filter((e) => e !== next && going(e) && e.id !== next?.id)).slice(0, 3);
  const newbies = active().filter((x) => x.id !== ME() && (today - parse(x.joined)) / DAY <= 14);
  const bdays = active().map((x) => ({ x, d: nextBday(x) })).filter((o) => o.d && (o.d - today) / DAY <= 14).sort((a, b) => a.d - b.d);
  const prays = S.prayers.filter((p) => !p.answered).slice(0, 2);
  const daysAgo = (x) => Math.round((today - parse(x.joined)) / DAY);
  return `<div class="ph"><div><h1 class="disp">Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}, ${esc(m.first)}</h1><p>Here's what's happening in the community.</p></div><button class="btn dark" data-act="post-event">${ico('plus')}Post an event</button></div>
  ${isLeader() && pending().length ? `<a class="card panelc" href="#/app/approvals" style="display:flex;gap:12px;align-items:center;text-decoration:none;margin-bottom:18px;border-color:var(--black)"><span class="chip dark">${pending().length} new</span><b style="flex:1">${pending().length} ${pending().length === 1 ? 'person is' : 'people are'} waiting to join</b><span class="mute">Review ${ico('arrow')}</span></a>` : ''}
  <div class="cols"><div class="stack-y">
   ${next ? `<section class="next"><div style="display:flex;gap:8px;flex-wrap:wrap;position:relative"><span class="chip lime">${relDays(next.on)}</span><span class="chip">${going(next) ? 'You’re going' : 'Next up'}</span></div>
    <h2 class="disp">${esc(next.title)}</h2><div class="meta"><span>${dayName(next.on)}, ${fmtT(next.start)}</span><span>${next.mode === 'online' ? 'Online' : esc(next.where)}</span></div>
    <div class="row">${next.mode === 'online' && safeUrl(next.where) ? `<a class="btn lime" href="${esc(safeUrl(next.where))}" target="_blank" rel="noopener">${ico('video')}Join link</a>` : `<a class="btn lime" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(next.where)}" target="_blank" rel="noopener">${ico('pin')}Directions</a>`}
    ${going(next) ? '' : `<button class="btn wline" data-rsvp="${next.id}">I’m going</button>`}<button class="btn wline" data-ev="${next.id}" data-on="${next.on}">Details</button>
    <span style="display:inline-flex;gap:8px;align-items:center;margin-left:auto;font-size:13px;color:#d8d3db"><span class="stack">${next.going.slice(0, 4).map((id) => av(id, 'sm')).join('')}</span>${next.going.length} going</span></div></section>`
    : `<section class="next"><h2 class="disp">Nothing on the calendar yet</h2><div class="meta"><span>Be the first to post something for the community.</span></div><div class="row"><button class="btn lime" data-act="post-event">${ico('plus')}Post an event</button></div></section>`}
   <section class="card panelc"><div class="sech"><h3>Picked for you</h3><a href="#/app/events">All events</a></div><div class="list">${forU.length ? forU.map(evRow).join('') : '<p class="empty">Nothing new matches your interests this month.</p>'}</div>
    ${m.ints.length ? `<p class="note" style="margin-top:8px">Based on your interests: ${m.ints.map((i) => INT[i]?.n).filter(Boolean).join(', ')}.</p>` : '<p class="note" style="margin-top:8px"><a href="#/app/profile">Add interests</a> to get suggestions.</p>'}</section>
   <section class="card panelc"><div class="sech"><h3>Your plans</h3><a href="#/app/events" data-evtab="going">See all</a></div><div class="list">${mine.length ? mine.map(evRow).join('') : '<p class="empty">Tap “I’m going” on an event and it shows up here.</p>'}</div></section>
  </div><div class="stack-y">
   ${newbies.length ? `<section class="card panelc"><div class="sech"><h3>Say hi to our newest</h3></div>${newbies.map((x) => `<div class="bday">${av(x.id)}<div style="flex:1;min-width:0"><b style="font-weight:600">${esc(nm(x))}</b><br><small class="mute">Joined ${daysAgo(x) ? daysAgo(x) + ' days ago' : 'today'}${x.ints.length ? ' · ' + x.ints.slice(0, 2).map((i) => INT[i]?.n).join(', ') : ''}</small></div>${x.phone ? `<a class="btn line sm" href="${esc(waLink(x.phone, `Hi ${x.first}! Welcome to Wellness Community. It's ${m.first}.`))}" target="_blank" rel="noopener">Say hi</a>` : `<button class="btn line sm" data-mem="${x.id}">View</button>`}</div>`).join('')}</section>` : ''}
   <section class="card panelc"><div class="sech"><h3>Prayer requests</h3><a href="#/app/prayer">Pray</a></div>${prays.length ? prays.map((p) => `<div style="padding:8px 0;border-top:1px solid var(--line)"><p style="font-size:14px">${esc(p.text.length > 110 ? p.text.slice(0, 108) + '…' : p.text)}</p><small class="mute">${p.by && !p.anon ? esc(mem(p.by)?.first || '') : 'Anonymous'} · ${p.prayed.length} praying</small></div>`).join('') : '<p class="empty">No requests right now.</p>'}</section>
   ${bdays.length ? `<section class="card panelc"><div class="sech"><h3>Birthdays coming up</h3></div>${bdays.map((o) => `<div class="bday">${av(o.x.id, 'sm')}<span style="flex:1">${esc(nm(o.x))}</span><span class="chip">${ico('cake')}${o.d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span></div>`).join('')}</section>` : ''}
   <section class="card panelc"><div class="sech"><h3>On the board</h3><a href="#/app/board">Board</a></div>${S.posts.length ? S.posts.slice(0, 3).map((p) => `<div class="wk"><span class="dot" style="background:${BCAT[p.cat].c}"></span><span class="t">${esc(p.title)}</span><small class="mute">${ago(p.at)}</small></div>`).join('') : '<p class="empty">Nothing posted yet.</p>'}</section>
  </div></div>`;
}
let evTab = 'upcoming', evInt = '';
function vEvents() {
  let list = upcoming(60); const counts = { upcoming: list.length, going: list.filter(going).length, foryou: list.filter(forYou).length };
  if (evTab === 'going') list = list.filter(going); if (evTab === 'foryou') list = list.filter(forYou); if (evInt) list = list.filter((e) => e.ints.includes(evInt));
  const by = {}; list.forEach((e) => (by[e.on] ??= []).push(e));
  return `<div class="ph"><div><h1 class="disp">Events</h1><p>Everything coming up across the community.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn line" data-round>Weekly roundup</button><button class="btn dark" data-act="post-event">${ico('plus')}Post an event</button></div></div>
  <div class="tabs">${[['upcoming', 'All upcoming'], ['foryou', 'For you'], ['going', 'Going']].map(([k, l]) => `<button data-evtab="${k}" aria-pressed="${evTab === k}">${l} · ${counts[k]}</button>`).join('')}
   <select class="f" id="evInt" style="width:auto;border-radius:999px;padding:7px 14px;font-size:13.5px"><option value="">All interests</option>${INTERESTS.map(([id, n]) => `<option value="${id}" ${evInt === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
  <div class="card panelc">${Object.keys(by).length ? Object.entries(by).map(([k, a]) => `<div style="font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);padding:14px 4px 4px">${dayName(k)}</div><div class="list">${a.map(evRow).join('')}</div>`).join('') : `<p class="empty">${evTab === 'going' ? 'You haven’t RSVP’d to anything yet.' : 'No events match.'}</p>`}</div>`;
}
let memQ = '', memInt = '';
function vMembers() {
  let list = active().slice();
  if (memQ) list = list.filter((m) => (nm(m) + ' ' + m.ask + ' ' + m.ints.map((i) => INT[i]?.n).join(' ')).toLowerCase().includes(memQ.toLowerCase()));
  if (memInt) list = list.filter((m) => m.ints.includes(memInt));
  list.sort((a, b) => a.first.localeCompare(b.first));
  return `<div class="ph"><div><h1 class="disp">Members</h1><p>${active().length} ${active().length === 1 ? 'person' : 'people'} in the community. Search by name, skill or interest.</p></div></div>
  <div class="tools"><label class="search">${ico('search')}<input class="f" id="memQ" placeholder="Try “nurse”, “hiking” or a name" value="${esc(memQ)}"></label>
   <select class="f" id="memInt" style="width:auto"><option value="">All interests</option>${INTERESTS.map(([id, n]) => `<option value="${id}" ${memInt === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
  <div class="grid-m">${list.map((m) => `<button class="card mcard" data-mem="${m.id}"><div class="hd">${av(m.id)}<div><b>${esc(nm(m))}</b><small>${m.role === 'leader' ? 'Leader · ' : ''}Since ${parse(m.joined).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</small></div></div>
   ${m.ask ? `<div class="ask">${esc(m.ask)}</div>` : ''}<div class="ints-s">${m.ints.map(intChip).join('')}</div></button>`).join('') || '<p class="empty">Nobody matches that yet.</p>'}</div>`;
}
let curEv = null;
function memDrawer(id) {
  curEv = null;
  const m = mem(id); if (!m) return; const mine = id === ME();
  const evs = once(upcoming().filter((e) => e.going.includes(id))).slice(0, 3);
  $('dTitle').textContent = 'Member';
  $('dBody').innerHTML = `<div style="display:flex;gap:16px;align-items:center">${av(id, 'lg')}<div><h2 style="font-size:22px">${esc(nm(m))}</h2><p class="mute">${m.role === 'leader' ? 'Leader · ' : ''}Member since ${parse(m.joined).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p></div></div>
   ${m.ask ? `<div><div class="note" style="font-weight:600;margin-bottom:4px">ASK ME ABOUT</div><p>${esc(m.ask)}</p></div>` : ''}
   ${m.ints.length ? `<div><div class="note" style="font-weight:600;margin-bottom:6px">INTERESTS</div><div class="ints-s">${m.ints.map(intChip).join('')}</div></div>` : ''}
   <div class="contact">${m.phone ? `<a class="btn dark sm" href="${esc(waLink(m.phone, `Hi ${m.first}! It’s ${me().first} from Wellness Community.`))}" target="_blank" rel="noopener">${ico('chat')}WhatsApp</a><a class="btn line sm" href="tel:${esc(m.phone)}">${ico('phone')}Call</a>` : ''}${m.email ? `<a class="btn line sm" href="mailto:${esc(m.email)}">${ico('mail')}Email</a>` : ''}</div>
   ${!m.phone && !m.email ? `<p class="note">${esc(m.first)} keeps contact details private. Say hi at the next event!</p>` : ''}
   ${isLeader() && !mine && (!m.show.phone || !m.show.email) ? `<p class="note">${ico('lock')} You can see private contact details because you’re a leader.</p>` : ''}
   ${evs.length ? `<div><div class="note" style="font-weight:600;margin-bottom:4px">GOING TO</div><div class="list">${evs.map(evRow).join('')}</div></div>` : ''}
   ${isLeader() && !mine ? `<div class="card" style="padding:14px 16px;background:var(--bg)"><b style="font-size:14px">Leader tools</b><p class="note" style="margin:4px 0 10px">Last active ${ago(m.lastSeen)}.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn line sm" data-addfu="${m.id}">${ico('flag')}Add to follow-up</button><button class="btn line sm" data-role="${m.id}" data-to="${m.role === 'leader' ? 'member' : 'leader'}">${m.role === 'leader' ? 'Remove leader role' : 'Make a leader'}</button><button class="btn ghost sm" data-remove="${m.id}">Remove from community</button></div></div>` : ''}`;
  if (!$('drawer').open) $('drawer').showModal();
}
let prTab = 'open';
function vPrayer() {
  const vis = S.prayers;
  const list = vis.filter((p) => (prTab === 'answered' ? p.answered : !p.answered));
  return `<div class="ph"><div><h1 class="disp">Prayer</h1><p>Share what's on your heart. Tap “I prayed” when you pray for someone.</p></div><button class="btn dark" data-act="post-prayer">${ico('plus')}Share a request</button></div>
  <div class="tabs">${[['open', 'Praying for'], ['answered', 'Answered']].map(([k, l]) => `<button data-prtab="${k}" aria-pressed="${prTab === k}">${l} · ${vis.filter((p) => (k === 'answered' ? p.answered : !p.answered)).length}</button>`).join('')}</div>
  <div class="grid-m" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${list.map((p) => { const who = p.by ? mem(p.by) : null, prayed = p.prayed.includes(ME()), showName = who && !(p.anon && !isLeader() && !p.mine); return `<article class="card pray ${p.answered ? 'answered' : ''}">
   <div class="hd">${showName ? av(p.by, 'sm') : '<span class="av sm" style="background:#8d8791">?</span>'}<b>${showName ? esc(nm(who)) : 'Anonymous'}${p.anon && showName ? ' <span class="mute" style="font-weight:400">(posted anonymously)</span>' : ''}</b><span class="mute">${ago(p.at)}</span>${p.vis === 'leaders' ? '<span class="chip warn" style="margin-left:auto">' + ico('lock') + 'Leaders only</span>' : ''}${p.answered ? '<span class="chip lime" style="margin-left:auto">Answered</span>' : ''}</div>
   <p>${esc(p.text)}</p>${p.answered && p.answer ? `<p style="font-weight:600">🙌 ${esc(p.answer)}</p>` : ''}
   <div class="ft"><button class="pbtn" data-pray="${p.id}" aria-pressed="${prayed}">${ico('hand')}${prayed ? 'Prayed' : 'I prayed'}</button><span class="mute" style="font-size:13px">${p.prayed.length} ${p.prayed.length === 1 ? 'person' : 'people'} praying</span>
    <span style="margin-left:auto;display:flex;gap:6px">${p.mine && !p.answered ? `<button class="btn ghost sm" data-answer="${p.id}">Mark answered</button>` : ''}${isLeader() && p.vis === 'leaders' && !p.mine && p.by ? `<button class="btn line sm" data-addfu="${p.by}" data-why="prayer">Follow up</button>` : ''}${p.mine || isLeader() ? `<button class="btn ghost sm" data-delpr="${p.id}">Remove</button>` : ''}</span></div></article>`; }).join('') || '<p class="empty">Nothing here yet.</p>'}</div>`;
}
let bCat = '';
function vBoard() {
  const list = S.posts.filter((p) => !bCat || p.cat === bCat);
  return `<div class="ph"><div><h1 class="disp">Board</h1><p>Buy, sell, hire, ask for help or offer it. Posts disappear after 30 days.</p></div><button class="btn dark" data-act="post-board">${ico('plus')}New post</button></div>
  <div class="tabs"><button data-bcat="" aria-pressed="${!bCat}">All</button>${BCATS.map(([id, n]) => `<button data-bcat="${id}" aria-pressed="${bCat === id}">${esc(n)}</button>`).join('')}</div>
  <div class="grid-m" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${list.map((p) => { const who = mem(p.by); return `<article class="card post"><span class="chip" style="justify-self:start;background:${BCAT[p.cat].c}1a;color:${BCAT[p.cat].c}">${esc(BCAT[p.cat].n)}</span><h4>${esc(p.title)}</h4><p style="font-size:14px;color:var(--ink2);white-space:pre-line">${esc(p.body)}</p>${p.price ? `<div class="price">${esc(p.price)}</div>` : ''}
   <div class="ft">${av(p.by, 'sm')}<span>${esc(nm(who))} · ${ago(p.at)}</span>${p.by === ME() || isLeader() ? `<button class="btn ghost sm" style="margin-left:auto" data-delpost="${p.id}">Remove</button>` : `<button class="btn line sm" style="margin-left:auto" data-mem="${p.by}">Contact</button>`}</div></article>`; }).join('') || '<p class="empty">No posts here yet.</p>'}</div>`;
}

/* ---------- gallery ---------- */
const urlCache = {};
async function signUrls(paths) {
  const need = paths.filter((p) => !urlCache[p]); if (!need.length) return;
  const { data, error } = await sb.storage.from('hub-photos').createSignedUrls(need, 3600);
  if (error) throw error; for (const x of data) if (x.signedUrl) urlCache[x.path] = x.signedUrl;
}
const albums = () => { const by = {}; for (const p of S.photos) (by[p.album] ??= []).push(p); return Object.entries(by).sort((a, b) => b[1][0].at - a[1][0].at); };
function vGallery() {
  const al = albums();
  const covers = al.map(([, ps]) => ps[0].path); signUrls(covers).then(() => { if (sub === 'gallery' && covers.some((c) => !document.querySelector(`[data-cover="${CSS.escape(c)}"] img`))) render(); }).catch(console.error);
  return `<div class="ph"><div><h1 class="disp">Gallery</h1><p>Photos from our gatherings, grouped by event.</p></div><button class="btn dark" data-act="photos">${ico('plus')}Add photos</button></div>
  <div class="pgrid">${al.map(([t, ps], i) => `<button class="album" data-album="${esc(t)}" data-cover="${esc(ps[0].path)}"><div class="ph-img" style="${aura(i)}"></div>${urlCache[ps[0].path] ? `<img src="${esc(urlCache[ps[0].path])}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ''}<span>${esc(t)}<small>${ps.length} photo${ps.length > 1 ? 's' : ''}</small></span></button>`).join('')}</div>
  ${al.length ? '' : '<div class="card empty">No photos yet. Add some from your last gathering.</div>'}
  <p class="note" style="margin-top:14px">Only share photos the people in them are happy to have shared. Only members can see these.</p>`;
}
async function openAlbum(name) {
  const ps = S.photos.filter((p) => p.album === name);
  modal(name, '<p class="mute">Loading photos…</p>');
  try { await signUrls(ps.map((p) => p.path)); } catch (e) { fail(e); return; }
  $('mBody').innerHTML = `<div class="pgrid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${ps.map((p) => `<div style="position:relative"><a href="${esc(urlCache[p.path] || '#')}" target="_blank" rel="noopener" class="album" style="display:block"><img src="${esc(urlCache[p.path] || '')}" alt="" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></a>${p.by === ME() || isLeader() ? `<button class="btn line sm" style="position:absolute;top:6px;right:6px" data-delph="${p.id}">Remove</button>` : ''}</div>`).join('')}</div><p class="note">Added by ${[...new Set(ps.map((p) => mem(p.by)?.first).filter(Boolean))].join(', ')}</p>`;
}
async function shrink(f) {
  const img = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => null);
  if (!img) throw new Error('That file isn’t a photo we can read.');
  const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
}
async function uploadPhotos(files, album) {
  toast(`Uploading ${files.length} photo${files.length > 1 ? 's' : ''}…`); let done = 0;
  for (const f of files) {
    try {
      const blob = await shrink(f), path = `${ME()}/${crypto.randomUUID()}.jpg`;
      const up = await sb.storage.from('hub-photos').upload(path, blob, { contentType: 'image/jpeg' }); if (up.error) throw up.error;
      must(await sb.from('photos').insert({ path, album }));
      done++;
    } catch (e) { console.error(e); }
  }
  await refresh();
  toast(done === files.length ? 'Photos added. Thanks for sharing!' : `${done} of ${files.length} photos added. Try the others again.`);
}

/* ---------- profile ---------- */
function vProfile() {
  const m = me();
  return `<div class="ph"><div><h1 class="disp">Your profile</h1><p>This is what other members see in the directory.</p></div></div>
  <div class="cols"><form class="card panelc" id="profF" style="display:grid;gap:14px">
   <div style="display:flex;gap:14px;align-items:center">${av(m.id, 'lg')}<div><b style="font-size:18px">${esc(nm(m))}</b><p class="mute">${isLeader() ? 'Leader' : 'Member'} since ${parse(m.joined).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p></div></div>
   <div class="g2"><label class="fl">First name<input class="f" id="pF" required maxlength="40" value="${esc(m.first)}"></label><label class="fl">Last name<input class="f" id="pL" required maxlength="60" value="${esc(m.last)}"></label></div>
   <label class="fl">Mobile number<input class="f" id="pP" type="tel" maxlength="30" value="${esc(m.phone)}"></label>
   <div class="fl">Birthday${bdaySelect(m.bday)}</div>
   <label class="fl">Ask me about <span class="mute" style="font-weight:400">(skills, work or your business)</span><input class="f" id="pAsk" maxlength="160" value="${esc(m.ask)}" placeholder="e.g. Registered nurse, happy to answer health questions"></label>
   <div><div class="fl" style="margin-bottom:8px">Interests</div><div class="ints" id="pInts">${INTERESTS.map(([id, n, c]) => `<button type="button" data-pint="${id}" aria-pressed="${m.ints.includes(id)}"><i class="dot" style="background:${c}"></i>${esc(n)}</button>`).join('')}</div></div>
   <div class="fa"><button class="btn dark">Save profile</button></div></form>
   <div class="card panelc"><div class="sech"><h3>Privacy</h3></div>
    <div class="toggle"><span>Show my phone number<small>Members can call or WhatsApp you</small></span><input type="checkbox" class="sw" data-show="show_phone" ${m.show_phone ? 'checked' : ''}></div>
    <div class="toggle"><span>Show my email<small>Members can email you</small></span><input type="checkbox" class="sw" data-show="show_email" ${m.show_email ? 'checked' : ''}></div>
    <div class="toggle"><span>Show my birthday<small>Month and day only, on the home page</small></span><input type="checkbox" class="sw" data-show="show_bday" ${m.show_bday ? 'checked' : ''}></div>
    <p class="note" style="margin-top:10px">Leaders can always see your contact details so they can check in.</p>
    <p class="note">Signed in as ${esc(S.email || m.email)}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn line sm" data-signout>Sign out</button><button class="btn ghost sm" data-deleteme>Delete my account</button></div></div></div>`;
}

/* ---------- leaders ---------- */
function vApprovals() {
  const list = pending();
  return `<div class="ph"><div><h1 class="disp">Approvals</h1><p>People asking to join. After you approve someone, send them a welcome message.</p></div></div>
  <div class="grid-m" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${list.map((m) => `<article class="card req"><div class="hd">${av(m.id)}<div class="t"><b>${esc(nm(m))}</b><br><small class="mute">Asked ${ago(Date.parse(m.created_at))}</small></div><span class="chip warn">Waiting</span></div>
   <dl class="kv"><dt>Invited by</dt><dd>${esc(m.invited || 'Not given')}</dd><dt>Phone</dt><dd>${esc(m.phone || '—')}</dd><dt>Email</dt><dd>${esc(m.email)}</dd><dt>Interests</dt><dd><div class="ints-s">${m.ints.map(intChip).join('') || '—'}</div></dd>${m.note ? `<dt>Note</dt><dd>${esc(m.note)}</dd>` : ''}</dl>
   <div class="acts"><button class="btn ghost sm" data-decline="${m.id}">Decline</button>${m.phone ? `<a class="btn line sm" href="${esc(waLink(m.phone, `Hi ${m.first}, it’s ${me().first} from Wellness Community at ONE LA!`))}" target="_blank" rel="noopener">${ico('chat')}Say hi first</a>` : ''}<button class="btn dark sm" data-approve="${m.id}">${ico('check')}Approve</button></div></article>`).join('') || `<div class="card empty" style="grid-column:1/-1">${ico('check')}<p style="margin-top:8px">All caught up. New requests show up here.</p></div>`}</div>
  <section class="card" style="margin-top:28px;max-width:640px"><h2 style="font-size:18px;margin:0 0 4px">Pre-approved leaders</h2>
   <p class="mute" style="font-size:14px;margin:0 0 14px">People with these emails skip approval and become leaders when they sign up. Anyone already signed up with one becomes a leader right away. Only add people you trust: leaders see contact details, leaders-only prayer requests and follow-up.</p>
   <form id="fInv" style="display:flex;gap:8px;flex-wrap:wrap"><input class="f" id="invE" type="email" required placeholder="name@example.com" style="flex:1;min-width:200px"><button class="btn dark">${ico('plus')}Add</button></form>
   ${S.invites.length ? `<ul style="list-style:none;padding:0;margin:14px 0 0;display:grid;gap:6px">${S.invites.map((i) => { const m = S.members.find((x) => x.email && x.email.toLowerCase() === i.email); return `<li style="display:flex;align-items:center;gap:10px;justify-content:space-between"><span>${esc(i.email)} <small class="mute">${m ? '· signed up' : '· not signed up yet'}</small></span><button class="btn ghost sm" data-uninv="${esc(i.email)}">Remove</button></li>`; }).join('')}</ul>` : ''}
  </section>`;
}
function followups() {
  if (!isLeader()) return [];
  const out = [];
  for (const m of active()) {
    if (m.id === ME()) continue;
    const d = (today - parse(m.joined)) / DAY;
    if (d <= 14) out.push({ key: 'new-' + m.id, who: m.id, why: 'New member', detail: `Joined ${Math.round(d) ? Math.round(d) + ' days ago' : 'today'}. A welcome call helps people feel at home.`, tone: 'lime' });
    const quiet = (Date.now() - m.lastSeen) / DAY;
    if (quiet >= 42) out.push({ key: 'quiet-' + m.id, who: m.id, why: 'Gone quiet', detail: `Hasn’t opened the app in ${Math.round(quiet / 7)} weeks.`, tone: 'warn' });
  }
  for (const p of S.prayers.filter((p) => p.vis === 'leaders' && !p.answered && p.by && !p.mine)) out.push({ key: 'prayer-' + p.id, who: p.by, why: 'Asked for a leader', detail: `“${p.text}”`, tone: 'orchid' });
  for (const f of Object.values(S.fu).filter((f) => f.manual)) out.push({ key: f.key, who: f.target, why: 'Added by a leader', detail: f.why || 'Check in.', tone: '' });
  return out.filter((f) => mem(f.who)).map((f) => ({ ...f, owner: S.fu[f.key]?.owner || '', done: !!S.fu[f.key]?.done }));
}
let fuTab = 'todo';
function vFollow() {
  const all = followups(), list = all.filter((f) => (fuTab === 'done' ? f.done : !f.done)).filter((f) => fuTab !== 'mine' || f.owner === ME());
  const leaders = active().filter((m) => m.role === 'leader');
  return `<div class="ph"><div><h1 class="disp">Follow-up</h1><p>Who to check in on. Only leaders can see this page.</p></div></div>
  <div class="kpis"><div class="card kpi"><b>${all.filter((f) => !f.done).length}</b><small>To check in on</small></div><div class="card kpi"><b>${all.filter((f) => f.why === 'New member').length}</b><small>New members</small></div><div class="card kpi"><b>${all.filter((f) => f.why === 'Gone quiet').length}</b><small>Gone quiet</small></div><div class="card kpi"><b>${all.filter((f) => f.done).length}</b><small>Done</small></div></div>
  <div class="tabs">${[['todo', 'To do'], ['mine', 'Assigned to me'], ['done', 'Done']].map(([k, l]) => `<button data-futab="${k}" aria-pressed="${fuTab === k}">${l}</button>`).join('')}</div>
  <div class="card">${list.map((f) => { const m = mem(f.who); return `<div class="fu">${av(f.who)}<div class="t"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>${esc(nm(m))}</b><span class="chip ${f.tone}">${esc(f.why)}</span></div><div class="why">${esc(f.detail)}</div>
   <div class="acts"><select data-owner="${esc(f.key)}" data-who="${f.who}" data-whytext="${esc(f.why)}" aria-label="Assigned to"><option value="">Unassigned</option>${leaders.map((l) => `<option value="${l.id}" ${f.owner === l.id ? 'selected' : ''}>${esc(l.first)}</option>`).join('')}</select>
    ${m.phone ? `<a class="btn line sm" href="${esc(waLink(m.phone, `Hi ${m.first}! Just checking in on you.`))}" target="_blank" rel="noopener">${ico('chat')}Message</a><a class="btn line sm" href="tel:${esc(m.phone)}">${ico('phone')}Call</a>` : ''}
    ${f.done ? `<button class="btn ghost sm" data-undo="${esc(f.key)}" data-who="${f.who}">Undo</button>` : `<button class="btn dark sm" data-done="${esc(f.key)}" data-who="${f.who}" data-whytext="${esc(f.why)}">${ico('check')}Checked in</button>`}</div></div></div>`; }).join('') || '<p class="empty">Nothing here. Nice work.</p>'}</div>`;
}
const fuSave = (key, who, patch, why = '') => sb.from('followups').upsert({ key, target: who, why: S.fu[key]?.why || why, manual: S.fu[key]?.manual || false, owner: S.fu[key]?.owner || null, done: S.fu[key]?.done || false, ...patch, updated_at: new Date().toISOString() }).then(must);

/* ---------- drawers & modals ---------- */
function evDrawer(id, on) {
  curEv = { id, on }; const base = S.events.find((e) => e.id === id); if (!base) { $('drawer').close(); return; }
  const e = { ...base, on: on || base.date }, url = safeUrl(e.where), canEdit = e.host === ME() || isLeader();
  $('dTitle').textContent = 'Event';
  $('dBody').innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap"><span class="chip lime">${relDays(e.on)}</span>${e.ints.map((i) => INT[i] ? `<span class="chip"><i class="dot" style="background:${INT[i].c}"></i>${esc(INT[i].n)}</span>` : '').join('')}</div>
   <h2 class="disp" style="font-size:26px">${esc(e.title)}</h2>
   <div class="facts"><div class="fact">${ico('clock')}<div>${dayName(e.on)}<small>${fmtT(e.start)}${e.end ? ' – ' + fmtT(e.end) : ''}${e.rep ? ' · every week' : ''}</small></div></div>
    <div class="fact">${ico(e.mode === 'online' ? 'video' : 'pin')}<div>${e.mode === 'online' ? 'Online' : esc(e.where)}<small>${e.mode === 'online' ? (url ? esc(new URL(url).host) : '') : 'In person'}</small></div></div>
    <div class="fact">${ico('user')}<div>Hosted by ${esc(nm(mem(e.host)))}</div></div></div>
   <div class="seg"><button data-rsvp="${e.id}" aria-pressed="${going(e)}">${going(e) ? '✓ Going' : 'I’m going'}</button><button data-unrsvp="${e.id}" aria-pressed="${!going(e)}">Can’t make it</button></div>
   <div style="display:flex;gap:8px;flex-wrap:wrap">${e.mode === 'online' && url ? `<a class="btn dark" href="${esc(url)}" target="_blank" rel="noopener">${ico('video')}Open meeting link</a>` : `<a class="btn dark" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.where)}" target="_blank" rel="noopener">${ico('pin')}Directions</a>`}
    <span class="mwrap"><button class="btn line" data-calmenu>${ico('cal')}Add to calendar</button></span><a class="btn line" href="https://wa.me/?text=${encodeURIComponent(`${e.title}\n${dayName(e.on)}, ${fmtT(e.start)}\n${location.origin}/#/app/events`)}" target="_blank" rel="noopener">${ico('share')}Share</a></div>
   ${e.desc ? `<p style="white-space:pre-line">${esc(e.desc)}</p>` : ''}
   <div><div class="note" style="font-weight:600;margin-bottom:8px">${e.going.length} GOING</div><div style="display:flex;flex-wrap:wrap;gap:8px">${e.going.map((id) => (mem(id) ? `<button class="chip" data-mem="${id}" style="padding:3px 10px 3px 3px">${av(id, 'sm')}${esc(nm(mem(id)))}</button>` : '')).join('') || '<span class="mute">Be the first.</span>'}</div></div>
   ${canEdit ? `<div><div class="note" style="font-weight:600;margin-bottom:8px">MANAGE${e.host !== ME() ? ' (LEADER)' : ''}</div><div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn line sm" data-editev="${e.id}">Edit</button>${e.rep ? `<button class="btn line sm" data-skip="${e.id}" data-on="${e.on}">Cancel ${esc(parse(e.on).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))} only</button>` : ''}<button class="btn ghost sm" data-delev="${e.id}">${e.rep ? 'Delete whole series' : 'Delete event'}</button></div></div>` : ''}`;
  if (!$('drawer').open) $('drawer').showModal();
}
function modal(title, html) { $('mTitle').textContent = title; $('mBody').innerHTML = html; if (!$('modal').open) $('modal').showModal(); }
const intSelect = (sel = []) => `<div class="ints">${INTERESTS.map(([id, n, c]) => `<button type="button" data-mint="${id}" aria-pressed="${sel.includes(id)}"><i class="dot" style="background:${c}"></i>${esc(n)}</button>`).join('')}</div>`;
let editing = null;
function postEvent(e) {
  editing = e || null;
  modal(e ? 'Edit event' : 'Post an event', `<form id="fEv"><label class="fl">Title<input class="f" id="evT" required maxlength="120" placeholder="e.g. Saturday sunrise hike" value="${esc(e?.title || '')}"></label>
 <div class="g2"><label class="fl">Date<input class="f" type="date" id="evD" required value="${e?.date || ymd(addD(today, 3))}"></label><label class="fl">Repeats<select class="f" id="evR"><option value="">Just once</option><option value="weekly" ${e?.rep ? 'selected' : ''}>Every week</option></select></label></div>
 <div class="g2"><label class="fl">Starts<input class="f" type="time" id="evS" required value="${e?.start || '10:00'}"></label><label class="fl">Ends <span class="mute" style="font-weight:400">(optional)</span><input class="f" type="time" id="evE" value="${e?.end || ''}"></label></div>
 <label class="fl">Where: an address, or a meeting link for online events<input class="f" id="evW" required maxlength="500" placeholder="https://zoom.us/… or a place" value="${esc(e?.where || '')}"></label>
 <div><div class="fl" style="margin-bottom:8px">Who's it for?</div>${intSelect(e?.ints || [])}</div>
 <label class="fl">Details<textarea class="f" id="evX" maxlength="2000">${esc(e?.desc || '')}</textarea></label>${e ? `<p class="note">${e.going.length} people who RSVP’d keep their spot.</p>` : '<p class="note">Members whose interests match see it under “Picked for you”.</p>'}
 <div class="fa"><button type="button" class="btn line" data-close>Cancel</button><button class="btn dark">${e ? 'Save changes' : 'Post event'}</button></div></form>`);
}
function postPrayer() {
  modal('Share a prayer request', `<form id="fPr"><label class="fl">What can we pray for?<textarea class="f" id="prT" required maxlength="1000"></textarea></label>
 <div><div class="fl" style="margin-bottom:8px">Who can see it?</div><div class="seg" id="prVis"><button type="button" data-vis="all" aria-pressed="true">Everyone</button><button type="button" data-vis="leaders" aria-pressed="false">Leaders only</button></div></div>
 <label class="check"><input type="checkbox" id="prA">Post without my name (leaders can still see who it’s from, so they can care for you)</label>
 <div class="fa"><button type="button" class="btn line" data-close>Cancel</button><button class="btn dark">Share</button></div></form>`);
}
function postBoard() {
  modal('New board post', `<form id="fBo"><div class="seg" id="boCat">${BCATS.map(([id, n], i) => `<button type="button" data-cat="${id}" aria-pressed="${i === 0}">${esc(n.split(' ')[0])}</button>`).join('')}</div>
 <label class="fl">Title<input class="f" id="boT" required maxlength="120"></label><label class="fl">Details<textarea class="f" id="boX" required maxlength="1500"></textarea></label><label class="fl">Price <span class="mute" style="font-weight:400">(optional)</span><input class="f" id="boP" maxlength="40"></label>
 <div class="fa"><button type="button" class="btn line" data-close>Cancel</button><button class="btn dark">Post</button></div></form>`);
}
function photoModal() {
  const names = [...new Set([...albums().map(([n]) => n), ...once(occ(S.events, addD(today, -21), today)).map((e) => e.title)])];
  modal('Add photos', `<form id="fPh"><label class="fl">Album<input class="f" id="phA" list="phAl" required maxlength="80" placeholder="e.g. Saturday sunrise hike" value="${esc(names[0] || '')}"><datalist id="phAl">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></label>
 <label class="fl">Photos (up to 10)<input class="f" id="phF" type="file" accept="image/*" multiple required></label>
 <p class="note">Only share photos the people in them are happy to have shared.</p>
 <div class="fa"><button type="button" class="btn line" data-close>Cancel</button><button class="btn dark">Upload</button></div></form>`);
}
function roundup() {
  const by = {}; upcoming(6).forEach((e) => (by[e.on] ??= []).push(e));
  let t = `*Wellness Community: this week* 🌅\n`;
  for (const [k, a] of Object.entries(by)) t += `\n*${dayName(k)}*\n` + a.map((e) => `• ${fmtT(e.start)} ${e.title}${e.mode === 'online' ? '' : ' (📍 ' + e.where.split(',')[0] + ')'}`).join('\n') + '\n';
  return t + (Object.keys(by).length ? '' : '\nNothing on the calendar this week.\n') + `\nRSVP and get the links: ${location.origin}/#/app/events`;
}
function confirmTap(b) { if (b.dataset.armed) return true; const t = b.innerHTML; b.dataset.armed = 1; b.textContent = 'Tap again to confirm'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.innerHTML = t; } }, 3000); return false; }
const closeMenus = () => document.querySelectorAll('.menu').forEach((m) => m.remove());
async function icsHref(e) { const { data } = await sb.auth.getSession(); return `/api/ics?id=${encodeURIComponent(e.id)}&on=${e.on}&t=${encodeURIComponent(data.session?.access_token || '')}`; }

/* ---------- auth actions ---------- */
async function sendCode(email, create) {
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: create, emailRedirectTo: location.origin + '/' } });
  if (error) throw error;
}
async function finishSignIn(joining, email) {
  await loadMe(); if (email) S.email = email;
  SI.stage = 'email'; J.stage = 'details';
  if (!S.me) {
    const saved = JSON.parse(localStorage.getItem('wc_join') || 'null');
    if (saved && !J.first) J = { ...saved, stage: 'details' };
    J.step = J.first ? 2 : 1; go('/join'); if (!J.first) toast('Welcome! Tell us a bit about you.'); return;
  }
  localStorage.removeItem('wc_join');
  await afterSignIn(); go(isMember() ? '/app/home' : '/pending');
}
async function afterSignIn() { await loadMe(); if (isMember()) { rpc('touch').catch(() => {}); await loadAll(); } render(); }

/* ---------- interactions ---------- */
document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button,a'); if (!t?.closest('.mwrap')) closeMenus(); if (!t) return; const d = t.dataset;
  if ('close' in d) { t.closest('dialog').close(); return; }
  if (d.int) { const i = J.ints.indexOf(d.int); i < 0 ? J.ints.push(d.int) : J.ints.splice(i, 1); t.setAttribute('aria-pressed', i < 0); return; }
  if (d.mint || d.pint) { t.setAttribute('aria-pressed', t.getAttribute('aria-pressed') !== 'true'); return; }
  if (d.vis || d.cat) { t.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === t)); return; }
  if ('jback' in d) { J.step = 1; render(); return; }
  if ('codeback' in d) { J.stage = 'details'; SI.stage = 'email'; render(); return; }
  if (d.resend) { const email = d.resend === 'join' ? J.email : SI.email; sendCode(email, d.resend === 'join').then(() => toast('New code sent'), fail); return; }
  if ('recheck' in d) { await afterSignIn(); if (isMember()) { go('/app/home'); toast('You’re in! Welcome 🎉'); } else toast('Still waiting on a leader. Hang tight!'); return; }
  if ('signout' in d) { await sb.auth.signOut(); Object.assign(S, { uid: null, me: null, loaded: false }); J = { step: 1, ints: [], stage: 'details' }; SI = { stage: 'email', email: '' }; $('drawer').open && $('drawer').close(); go('/'); return; }
  if ('deleteme' in d) { if (!confirmTap(t)) return; rpc('delete_me').then(async () => { await sb.auth.signOut(); Object.assign(S, { uid: null, me: null }); go('/'); toast('Your account was deleted.'); }).catch(fail); return; }
  if (d.ev) { evDrawer(d.ev, d.on); return; }
  if (d.mem) { memDrawer(d.mem); return; }
  if (d.rsvp || d.unrsvp) {
    const id = d.rsvp || d.unrsvp, yes = !!d.rsvp, e = S.events.find((x) => x.id === id); if (!e) return;
    if (yes === going(e)) return;
    const before = e.going; e.going = yes ? [...e.going, ME()] : e.going.filter((x) => x !== ME()); render(); if ($('drawer').open && curEv) evDrawer(curEv.id, curEv.on);
    const q = yes ? sb.from('rsvps').insert({ event_id: id }) : sb.from('rsvps').delete().eq('event_id', id).eq('user_id', ME());
    q.then(must).then(() => { if (yes) toast('You’re going! Add it to your calendar.'); }).catch((err) => { e.going = before; render(); fail(err); });
    return;
  }
  if ('calmenu' in d) { const open = t.parentElement.querySelector('.menu'); closeMenus(); if (open || !curEv) return; const e = { ...S.events.find((x) => x.id === curEv.id), on: curEv.on };
    t.insertAdjacentHTML('afterend', `<div class="menu" style="top:46px;left:0"><a href="${esc(gcal(e))}" target="_blank" rel="noopener">Google Calendar</a><a href="#" data-apple="1">Apple Calendar</a><a href="${esc(ocal(e))}" target="_blank" rel="noopener">Outlook</a></div>`); return; }
  if (d.apple) { ev.preventDefault(); const e = { ...S.events.find((x) => x.id === curEv.id), on: curEv.on }; location.href = await icsHref(e); closeMenus(); return; }
  if (d.editev) { postEvent(S.events.find((x) => x.id === d.editev)); return; }
  if (d.skip) { if (!confirmTap(t)) return; const e = S.events.find((x) => x.id === d.skip); act(sb.from('events').update({ skip: [...e.skip, d.on] }).eq('id', e.id).then(must), `Cancelled for ${parse(d.on).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}. Other weeks are unchanged.`).then(() => $('drawer').close()); return; }
  if (d.delev) { if (!confirmTap(t)) return; act(sb.from('events').delete().eq('id', d.delev).then(must), 'Event deleted').then(() => $('drawer').close()); return; }
  if (d.act === 'post-event') return postEvent();
  if (d.act === 'post-prayer') return postPrayer();
  if (d.act === 'post-board') return postBoard();
  if (d.act === 'photos') return photoModal();
  if (d.album) { openAlbum(d.album); return; }
  if (d.delph) { if (!confirmTap(t)) return; const p = S.photos.find((x) => x.id === d.delph);
    act(sb.storage.from('hub-photos').remove([p.path]).then(({ error }) => { if (error) throw error; }).then(() => sb.from('photos').delete().eq('id', p.id)).then(must), 'Photo removed').then(() => { if ($('modal').open) { const left = S.photos.some((x) => x.album === p.album); left ? openAlbum(p.album) : $('modal').close(); } }); return; }
  if (d.evtab) { evTab = d.evtab; if (sub !== 'events') go('/app/events'); else render(); return; }
  if (d.prtab) { prTab = d.prtab; render(); return; }
  if (d.bcat !== undefined) { bCat = d.bcat; render(); return; }
  if (d.futab) { fuTab = d.futab; render(); return; }
  if (d.pray) { const p = S.prayers.find((x) => x.id === d.pray), has = p.prayed.includes(ME());
    p.prayed = has ? p.prayed.filter((x) => x !== ME()) : [...p.prayed, ME()]; render();
    (has ? sb.from('prayer_marks').delete().eq('prayer_id', p.id).eq('user_id', ME()) : sb.from('prayer_marks').insert({ prayer_id: p.id })).then(must).then(() => { if (!has) toast('Thank you for praying 🙏'); }).catch(fail); return; }
  if (d.answer) { modal('Mark as answered', `<form id="fAns" data-id="${d.answer}"><label class="fl">Share how it was answered (optional)<textarea class="f" id="ansT" maxlength="600" placeholder="Encourage the community!"></textarea></label><div class="fa"><button type="button" class="btn line" data-close>Cancel</button><button class="btn dark">Mark answered</button></div></form>`); return; }
  if (d.delpr) { if (!confirmTap(t)) return; act(sb.from('prayers').delete().eq('id', d.delpr).then(must), 'Request removed'); return; }
  if (d.delpost) { if (!confirmTap(t)) return; act(sb.from('posts').delete().eq('id', d.delpost).then(must), 'Post removed'); return; }
  if (d.approve) { const m = mem(d.approve); act(rpc('set_member_status', { p_id: m.id, p_status: 'active' })).then(() => {
      modal(`${m.first} is in! 🎉`, `<p>Send ${esc(m.first)} a welcome so they know they can sign in.</p>${m.phone ? `<a class="btn dark" href="${esc(waLink(m.phone, `Hi ${m.first}! You’re in 🎉 Welcome to Wellness Community at ONE LA. Sign in here with your email: ${location.origin}/#/signin`))}" target="_blank" rel="noopener">${ico('chat')}Send welcome on WhatsApp</a>` : ''}<a class="btn line" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Welcome to Wellness Community!')}&body=${encodeURIComponent(`Hi ${m.first},\n\nYou're in! Sign in here with this email address: ${location.origin}/#/signin\n\nSee you soon,\n${me().first}`)}">${ico('mail')}Send welcome email</a>`); }); return; }
  if (d.uninv) { if (!confirmTap(t)) return; act(sb.from('leader_invites').delete().eq('email', d.uninv).then(must), 'Removed from the list. Anyone already a leader stays one.'); return; }
  if (d.decline) { if (!confirmTap(t)) return; act(rpc('set_member_status', { p_id: d.decline, p_status: 'declined' }), 'Request declined'); return; }
  if (d.role) { act(rpc('set_member_role', { p_id: d.role, p_role: d.to }), d.to === 'leader' ? 'Now a leader' : 'Leader role removed').then(() => $('drawer').open && memDrawer(d.role)); return; }
  if (d.remove) { if (!confirmTap(t)) return; act(rpc('set_member_status', { p_id: d.remove, p_status: 'declined' }), 'Removed from the community').then(() => $('drawer').close()); return; }
  if (d.done || d.undo) { const k = d.done || d.undo; act(fuSave(k, d.who, { done: !!d.done }, d.whytext), d.done ? 'Marked as checked in' : 'Moved back to to-do'); return; }
  if (d.addfu) { const k = 'manual-' + d.addfu; act(sb.from('followups').upsert({ key: k, target: d.addfu, why: d.why === 'prayer' ? 'Asked for prayer support.' : 'Check in.', manual: true, owner: ME(), done: false }).then(must), `Added ${esc(mem(d.addfu).first)} to follow-up`).then(() => $('drawer').open && $('drawer').close()); return; }
  if ('round' in d) { const txt = roundup(); modal('This week’s roundup', `<p class="mute" style="font-size:14px">Ready to paste into the WhatsApp Announcements group.</p><textarea class="f" readonly style="min-height:260px">${esc(txt)}</textarea><div class="fa"><button class="btn line" data-copyround>Copy</button><a class="btn dark" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">Open in WhatsApp</a></div>`); return; }
  if ('copyround' in d) { navigator.clipboard?.writeText(roundup()).then(() => toast('Copied. Paste it into Announcements.'), () => toast('Copy isn’t allowed here. Select the text instead.')); return; }
  if ('more' in d) { modal('More', `<div style="display:grid;gap:8px">${APP_NAV.slice(5).concat(isLeader() ? LEAD_NAV : []).concat([['profile', 'Your profile', 'user']]).map(([id, l, i]) => `<a class="btn line" style="justify-content:flex-start" href="#/app/${id}" data-close>${ico(i)}${l}${id === 'approvals' && pending().length ? ` <span class="chip lime">${pending().length}</span>` : ''}</a>`).join('')}<a class="btn line" style="justify-content:flex-start" href="https://one.online/" target="_blank" rel="noopener">ONE Los Angeles ↗</a></div>`); return; }
});

const busy = (id, on, label) => { const b = $(id); if (b) { b.disabled = on; if (label) b.textContent = label; } };
document.addEventListener('submit', async (ev) => {
  const f = ev.target; ev.preventDefault();
  try {
    if (f.id === 'j1') {
      Object.assign(J, { first: $('jF').value.trim(), last: $('jL').value.trim(), phone: $('jP').value.trim(), bday: $('jBm').value && $('jBd').value ? `${$('jBm').value}-${$('jBd').value}` : '' });
      if (S.uid) { J.step = 2; render(); scrollTo(0, 0); return; }
      J.email = $('jE').value.trim().toLowerCase(); busy('j1Btn', true, 'Sending…');
      await sendCode(J.email, true); localStorage.setItem('wc_join', JSON.stringify({ ...J, stage: 'details' })); J.stage = 'code'; render(); setTimeout(() => $('cC')?.focus(), 50);
    } else if (f.id === 'code') {
      busy('cBtn', true, 'Checking…');
      const kind = f.dataset.kind, email = kind === 'join' ? J.email : SI.email;
      const { error } = await sb.auth.verifyOtp({ email, token: $('cC').value.trim(), type: 'email' });
      if (error) { busy('cBtn', false, 'Continue'); toast('That code didn’t work. Check it, or send a new one.'); return; }
      await finishSignIn(kind === 'join', email);
    } else if (f.id === 'j2') {
      if (!J.ints.length) { toast('Pick at least one interest'); return; }
      if (!J.first) { J.step = 1; render(); toast('Add your name first'); return; }
      J.inv = $('jI').value.trim(); J.note = $('jN').value.trim(); busy('j2Btn', true, 'Sending…');
      const show = $('jDir').checked;
      must(await sb.from('profiles').insert({ id: S.uid, first: J.first, last: J.last, email: S.email || J.email, phone: J.phone, bday: J.bday, ints: J.ints, invited: J.inv, note: J.note, show_phone: show, show_email: show }));
      J = { step: 1, ints: [], stage: 'details' }; localStorage.removeItem('wc_join'); await afterSignIn(); go(isMember() ? '/app/home' : '/pending'); if (isMember()) toast('Welcome, leader! 🎉');
    } else if (f.id === 'si') {
      SI.email = $('siV').value.trim().toLowerCase(); busy('siBtn', true, 'Sending…');
      await sendCode(SI.email, false).catch((e) => { if (/signups not allowed|not found|Signups/i.test(e.message)) throw new Error('We couldn’t find that email. New here? Tap “Join the community”.'); throw e; });
      SI.stage = 'code'; render(); setTimeout(() => $('cC')?.focus(), 50);
    } else if (f.id === 'fEv') {
      const ints = [...f.querySelectorAll('[data-mint][aria-pressed=true]')].map((b) => b.dataset.mint), w = $('evW').value.trim();
      const row = { title: $('evT').value.trim(), date: $('evD').value, start_time: $('evS').value, end_time: $('evE').value || null, location: w, mode: /^https?:\/\//i.test(w) ? 'online' : 'person', ints, description: $('evX').value.trim(), repeat: $('evR').value };
      if (editing) { must(await sb.from('events').update(row).eq('id', editing.id)); $('modal').close(); $('drawer').open && $('drawer').close(); await refresh(); toast('Saved'); editing = null; }
      else { const made = must(await sb.from('events').insert(row).select('id').single()); await sb.from('rsvps').insert({ event_id: made.id }); $('modal').close(); evTab = 'upcoming'; await loadAll(); go('/app/events'); toast('Posted. Members who match will see it first.'); }
    } else if (f.id === 'fInv') {
      const email = $('invE').value.trim().toLowerCase();
      must(await sb.from('leader_invites').upsert({ email }, { onConflict: 'email', ignoreDuplicates: true }));
      await refresh(); toast(`${email} will be a leader when they sign up`);
    } else if (f.id === 'fPr') {
      const vis = f.querySelector('#prVis [aria-pressed=true]').dataset.vis;
      must(await sb.from('prayers').insert({ text: $('prT').value.trim(), vis, anon: $('prA').checked }));
      $('modal').close(); prTab = 'open'; await refresh(); toast(vis === 'leaders' ? 'Shared with leaders only' : 'Shared. The community is praying with you.');
    } else if (f.id === 'fBo') {
      const cat = f.querySelector('#boCat [aria-pressed=true]').dataset.cat;
      must(await sb.from('posts').insert({ cat, title: $('boT').value.trim(), body: $('boX').value.trim(), price: $('boP').value.trim() }));
      $('modal').close(); bCat = ''; await refresh(); toast('Posted to the board');
    } else if (f.id === 'fAns') {
      must(await sb.from('prayers').update({ answered: true, answer: $('ansT').value.trim() }).eq('id', f.dataset.id));
      $('modal').close(); prTab = 'answered'; await refresh(); toast('Praise report shared 🙌');
    } else if (f.id === 'fPh') {
      const files = [...$('phF').files].filter((x) => x.type.startsWith('image/')).slice(0, 10), album = $('phA').value.trim() || 'Community';
      if (!files.length) { toast('Pick at least one photo'); return; }
      $('modal').close(); uploadPhotos(files, album);
    } else if (f.id === 'profF') {
      const ints = [...f.querySelectorAll('[data-pint][aria-pressed=true]')].map((b) => b.dataset.pint);
      must(await sb.from('profiles').update({ first: $('pF').value.trim(), last: $('pL').value.trim(), phone: $('pP').value.trim(), ask: $('pAsk').value.trim(), ints, bday: $('jBm').value && $('jBd').value ? `${$('jBm').value}-${$('jBd').value}` : '' }).eq('id', ME()));
      await loadMe(); await refresh(); toast('Profile saved');
    }
  } catch (e) { fail(e); ['j1Btn', 'j2Btn', 'siBtn', 'cBtn'].forEach((id) => { const b = $(id); if (b) b.disabled = false; }); if ($('j1Btn')) $('j1Btn').textContent = S.uid ? 'Continue' : 'Email me a code'; if ($('siBtn')) $('siBtn').textContent = 'Email me a code'; if ($('j2Btn')) $('j2Btn').textContent = 'Send my request'; if ($('cBtn')) $('cBtn').textContent = 'Continue'; }
});
document.addEventListener('input', (ev) => { const t = ev.target; if (t.id === 'memQ') { memQ = t.value; const p = t.selectionStart; render(); const i = $('memQ'); i.focus(); i.setSelectionRange(p, p); } });
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.id === 'evInt') { evInt = t.value; render(); }
  if (t.id === 'memInt') { memInt = t.value; render(); }
  if (t.dataset.owner !== undefined) act(fuSave(t.dataset.owner, t.dataset.who, { owner: t.value || null }, t.dataset.whytext), t.value ? `Assigned to ${esc(mem(t.value).first)}` : 'Unassigned');
  if (t.dataset.show) { const k = t.dataset.show; sb.from('profiles').update({ [k]: t.checked }).eq('id', ME()).then(must).then(async () => { await loadMe(); toast('Privacy updated'); }).catch(fail); }
});
$('drawer').addEventListener('close', () => { curEv = null; });
document.querySelectorAll('dialog').forEach((dl) => dl.addEventListener('click', (e) => { if (e.target === dl) dl.close(); }));

/* ---------- start ---------- */
let lastLoad = 0;
async function backgroundRefresh() { if (document.querySelector('dialog[open]') || document.activeElement?.matches('input,textarea,select') || !isMember()) return; try { await loadAll(); lastLoad = Date.now(); render(); } catch (e) { console.error(e); } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastLoad > 60e3) backgroundRefresh(); });
if (!TEST_UID) sb.auth.onAuthStateChange((evt, session) => {
  if (evt === 'SIGNED_OUT') { S.uid = null; S.me = null; }
  // Signed in by tapping the email link in another tab while this one waits on the code screen
  if (evt === 'SIGNED_IN' && S.ready && !S.uid && (J.stage === 'code' || SI.stage === 'code') && !$('cBtn')?.disabled) setTimeout(() => finishSignIn(J.stage === 'code', session?.user?.email), 0);
});
render();
(async () => {
  try { await Promise.all([loadMe(), loadWeek()]); if (isMember()) { rpc('touch').catch(() => {}); await loadAll(); } }
  catch (e) { console.error(e); }
  S.ready = true; lastLoad = Date.now();
  if (LINK_ERR) { go('/signin'); toast('That sign-in link has expired. Ask for a new code.'); return; }
  if (FROM_LINK && S.uid) { await finishSignIn(false, S.email); return; }
  render();
})();
