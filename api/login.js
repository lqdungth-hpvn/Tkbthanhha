const { makeToken, samePassword, readBody } = require('./_auth');

/* POST /api/login  {password}  ->  {token}. Mật khẩu nằm trong biến môi trường ADMIN_PASSWORD. */
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Chỉ nhận POST' });
  const secret = process.env.TOKEN_SECRET, pw = process.env.ADMIN_PASSWORD;
  if (!secret || !pw) return res.status(500).json({ error: 'Máy chủ chưa cấu hình ADMIN_PASSWORD / TOKEN_SECRET' });
  const { password } = readBody(req);
  if (!samePassword(password, pw)) return res.status(401).json({ error: 'Sai mật khẩu' });
  return res.status(200).json({ token: makeToken(secret) });
};
