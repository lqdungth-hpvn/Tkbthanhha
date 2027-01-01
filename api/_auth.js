const crypto = require('crypto');

/* Token đăng nhập admin: "<hạn hết (giây Unix)>.<HMAC-SHA256 của hạn>", khoá bằng TOKEN_SECRET. */
const TTL_SECONDS = 12 * 3600;

function sign(exp, secret) {
  return crypto.createHmac('sha256', secret).update(String(exp)).digest('hex');
}

function makeToken(secret) {
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  return exp + '.' + sign(exp, secret);
}

function checkToken(token, secret) {
  if (typeof token !== 'string' || !secret) return false;
  const [expStr, mac] = token.split('.');
  const exp = Number(expStr);
  if (!Number.isInteger(exp) || exp * 1000 < Date.now() || !mac) return false;
  const want = Buffer.from(sign(exp, secret), 'hex');
  const got = Buffer.from(mac, 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

function samePassword(given, real) {
  if (typeof given !== 'string' || !real) return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(real).digest();
  return crypto.timingSafeEqual(a, b);
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; } }
  return {};
}

module.exports = { makeToken, checkToken, samePassword, readBody };
