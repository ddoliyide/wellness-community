// GET /api/ics?id=<event id>&on=<YYYY-MM-DD>&t=<member's sign-in token>
// Returns a calendar file so "Apple Calendar" (and other calendar apps) can add the event.
// Events are members-only, so the request carries the member's short-lived sign-in token
// and the database checks it like any other request.
const URL_ = process.env.VITE_SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_ANON_KEY;

const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const fold = (line) => line.match(/.{1,73}/gu)?.join('\r\n ') ?? line;
const stamp = (d, t) => d.replace(/-/g, '') + 'T' + t.slice(0, 5).replace(':', '') + '00';
const addHour = (t) => { const [h, m] = t.split(':').map(Number); return `${String(Math.min(h + 1, 23)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };

export default async function handler(req, res) {
  const id = String(req.query.id || '');
  const on = String(req.query.on || '');
  const token = String(req.query.t || '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return res.status(400).send('Bad event id');
  if (!token) return res.status(401).send('Please open this from the app while signed in.');
  const r = await fetch(`${URL_}/rest/v1/events?id=eq.${id}&select=*`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
  if (r.status === 401) return res.status(401).send('Your sign-in expired. Open the app and try again.');
  const [e] = r.ok ? await r.json() : [];
  if (!e) return res.status(404).send('Event not found');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(on) ? on : e.date;
  const start = e.start_time.slice(0, 5), end = (e.end_time || addHour(start)).slice(0, 5);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wellness Community//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.id}${e.repeat ? '' : '-' + day}@wellness-community`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART:${stamp(day, start)}`,
    `DTEND:${stamp(day, end)}`,
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(e.location)}`,
    `DESCRIPTION:${esc([e.description, e.mode === 'online' ? e.location : ''].filter(Boolean).join('\n\n'))}`,
    ...(e.mode === 'online' && /^https:\/\//.test(e.location) ? [`URL:${e.location}`] : []),
    ...(e.repeat === 'weekly' ? ['RRULE:FREQ=WEEKLY', ...(e.skip || []).map((d) => `EXDATE:${stamp(d, start)}`)] : []),
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `inline; filename="${e.title.replace(/[^\w -]/g, '').slice(0, 40) || 'event'}.ics"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(lines.map(fold).join('\r\n') + '\r\n');
}
