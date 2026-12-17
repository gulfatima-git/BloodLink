export function getHealth(_req, res) {
  res.set('Cache-Control', 'no-store');
  return res.json({ success: true, status: 'ok', time: new Date().toISOString() });
}
