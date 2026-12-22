// POST /api/photo-delete  { id, member, token, passcode }
// Checks permission in the database, then deletes the image file with the service key
// (the public key can't delete files, so nobody can remove other people's photos directly).
const URL_ = process.env.VITE_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).send('POST only');
  if (!SERVICE) return res.status(500).send('SUPABASE_SERVICE_ROLE_KEY is not set in Vercel');
  const { id, member, token, passcode } = req.body || {};
  const h = { apikey: SERVICE, 'Content-Type': 'application/json' };
  const r = await fetch(`${URL_}/rest/v1/rpc/delete_photo`, {
    method: 'POST', headers: h,
    body: JSON.stringify({ p_id: id, p_member: member || null, p_token: token || '', p_passcode: passcode || null }),
  });
  if (!r.ok) return res.status(400).send(await r.text());
  const path = await r.json();
  if (path === '') return res.status(403).send('Not allowed');
  if (path) await fetch(`${URL_}/storage/v1/object/photos/${encodeURIComponent(path)}`, { method: 'DELETE', headers: h });
  res.status(200).json({ ok: true });
}
