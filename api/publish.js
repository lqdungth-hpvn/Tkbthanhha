const { checkToken, readBody } = require('./_auth');

/*
 * POST /api/publish  (Authorization: Bearer <token>)  body: {entry}
 * Ghép entry (một tuần TKB) vào tkb-data.json trên GitHub, bỏ các mục trùng ngày, rồi commit.
 * Vercel tự triển khai lại trang Xem TKB sau khi có commit.
 * Biến môi trường: TOKEN_SECRET, GITHUB_TOKEN (quyền Contents: read/write), GITHUB_REPO ("chủ/tên-repo"),
 * GITHUB_BRANCH (mặc định main), DATA_PATH (mặc định tkb-data.json).
 */
const API = 'https://api.github.com';
const DATA_PATH = () => process.env.DATA_PATH || 'tkb-data.json';
const BRANCH = () => process.env.GITHUB_BRANCH || 'main';

const isEntry = e => e && typeof e === 'object' && typeof e.TITLE === 'string' && Array.isArray(e.CLASSES)
  && typeof e.RAW !== 'undefined' && /^\d{4}-\d{2}-\d{2}$/.test(e.START || '') && /^\d{4}-\d{2}-\d{2}$/.test(e.END || '');

const ghHeaders = token => ({ Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'tkb-admin' });
const key = t => String(t || '').split(' (')[0];

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Chỉ nhận POST' });
  const auth = String(req.headers.authorization || '');
  if (!checkToken(auth.replace(/^Bearer /, ''), process.env.TOKEN_SECRET)) return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết' });

  const repo = process.env.GITHUB_REPO, gh = process.env.GITHUB_TOKEN;
  if (!repo || !gh) return res.status(500).json({ error: 'Máy chủ chưa cấu hình GITHUB_REPO / GITHUB_TOKEN' });

  const { entry } = readBody(req);
  if (!isEntry(entry)) return res.status(400).json({ error: 'Dữ liệu tuần không đúng định dạng' });

  const url = `${API}/repos/${repo}/contents/${encodeURIComponent(DATA_PATH()).replace(/%2F/g, '/')}?ref=${encodeURIComponent(BRANCH())}`;
  const cur = await fetch(url, { headers: ghHeaders(gh) });
  if (!cur.ok) return res.status(502).json({ error: 'Không đọc được tkb-data.json trên GitHub (mã ' + cur.status + ')' });
  const file = await cur.json();
  let data;
  try { data = JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')); } catch (e) { return res.status(502).json({ error: 'tkb-data.json trên GitHub không đọc được' }); }
  const old = Array.isArray(data.list) ? data.list : [];

  // bỏ mục cùng tuần hoặc trùng khoảng ngày với entry mới, giữ các mục khác
  const kept = old.filter(x => key(x.TITLE) !== key(entry.TITLE) && (x.END < entry.START || x.START > entry.END));
  const list = kept.concat([entry]).sort((a, b) => (a.START < b.START ? -1 : a.START > b.START ? 1 : 0));
  const body = JSON.stringify({ list });

  const put = await fetch(`${API}/repos/${repo}/contents/${encodeURIComponent(DATA_PATH()).replace(/%2F/g, '/')}`, {
    method: 'PUT',
    headers: { ...ghHeaders(gh), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `TKB: đẩy ${key(entry.TITLE)} (admin)`, content: Buffer.from(body, 'utf8').toString('base64'), sha: file.sha, branch: BRANCH() }),
  });
  if (put.status === 409) return res.status(409).json({ error: 'tkb-data.json vừa bị đổi ở nơi khác. Bấm đẩy lại.' });
  if (!put.ok) return res.status(502).json({ error: 'GitHub từ chối ghi tkb-data.json (mã ' + put.status + ')' });
  return res.status(200).json({ ok: true, title: entry.TITLE, count: list.length });
};
