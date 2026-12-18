const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const mail = require('nodemailer');
const sign = require('../utils/jwt');
const bcrypt = require('bcryptjs');
const { getIO } = require('../socket/socketManager');
const User = require('../models/User'),
  Rider = require('../models/Rider');
const digest = (token) => crypto.createHash('sha256').update(token).digest('hex');
const strong = (p) =>
  typeof p === 'string' &&
  p.length >= 8 &&
  Buffer.byteLength(p) <= 72 &&
  /[A-Za-z]/.test(p) &&
  /\d/.test(p);
const badPassword = 'Use at least 8 characters including a letter and a number (maximum 72 bytes).';
const emailPattern = /^[^\s@.]+(?:\.[^\s@.]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i;
const attempts = new Map();
const cleanup = setInterval(() => {
  for (const [key, v] of attempts) if (v.until < Date.now()) attempts.delete(key);
}, 60000);
cleanup.unref();
function limit(req, res, next) {
  const key = req.ip + req.path.toLowerCase().replace(/\/+$/, '');
  let bucket = attempts.get(key);
  if (!bucket || bucket.until < Date.now())
    attempts.set(key, (bucket = { count: 0, until: Date.now() + 900000 }));
  if (++bucket.count > 20)
    return res.status(429).json({ message: 'Too many attempts. Try again in 15 minutes.' });
  next();
}
function validate(req, res, next) {
  const b = req.body || {};
  const path = req.path.toLowerCase().replace(/\/+$/, '');
  const fail = (message) => res.status(400).json({ message });
  for (const key of [
    'name',
    'vehicleNumber',
    'licenseNumber',
    'vehicleType',
    'password',
    'currentPassword',
  ]) {
    if (key in b && (typeof b[key] !== 'string' || !b[key].trim() || b[key].length > 256))
      return fail('Check your ' + key + ' field.');
  }
  if (b.vehicleType && !Rider.schema.path('vehicleType').enumValues.includes(b.vehicleType))
    return fail('Choose a supported vehicle.');
  if (['login', 'signup', 'forgot'].includes(path.slice(1)) || 'email' in b) {
    if (typeof b.email !== 'string' || b.email.length > 254 || !emailPattern.test(b.email.trim()))
      return fail('Enter a valid email such as name@example.com.');
    b.email = b.email.trim().toLowerCase();
  }
  if (path === '/signup' || 'phone' in b) {
    if (typeof b.phone !== 'string' || !/^\d{10}$/.test(b.phone.trim()))
      return fail('Please enter a valid 10-digit Indian mobile number.');
    b.phone = b.phone.trim();
  }
  if (
    (path === '/signup' && !strong(b.password)) ||
    (['/reset', '/change-password'].includes(path) && !strong(b.newPassword))
  )
    return fail(badPassword);
  next();
}
let keys = [],
  expires = 0;
async function googleIdentity(token) {
  if (!process.env.GOOGLE_CLIENT_ID) throw Error();
  if (Date.now() > expires) {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', {
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw Error();
    keys = (await response.json()).keys;
    expires = Date.now() + 300000;
  }
  const key = keys.find((k) => k.kid === jwt.decode(token, { complete: true })?.header.kid);
  const claims = jwt.verify(token, crypto.createPublicKey({ key, format: 'jwk' }), {
    algorithms: ['RS256'],
    audience: process.env.GOOGLE_CLIENT_ID,
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
  });
  if (!claims.email_verified || !claims.exp || !claims.sub || !emailPattern.test(claims.email))
    throw Error();
  return claims;
}
const findEmail = (Model, email) =>
  Model.findOne({ email }).collation({ locale: 'en', strength: 2 });
function accounts(router, role) {
  const Model = role === 'user' ? User : Rider;
  router.post(['/signup', '/login', '/forgot', '/reset', '/google'], limit);
  router.put('/change-password', limit);
  router.put(['/profile', '/change-password'], validate);
  router.post(['/signup', '/login', '/forgot', '/reset'], validate);
  router.post('/google', async (req, res) => {
    if (!process.env.GOOGLE_CLIENT_ID)
      return res.status(503).json({ message: 'Google sign-in is not configured.' });
    let claims;
    try {
      claims = await googleIdentity(req.body.credential);
    } catch {
      return res.status(401).json({ message: 'Google verification failed. Sign in again.' });
    }
    const account = await findEmail(Model, claims.email.toLowerCase()).select('+googleId');
    if (!account || account.disabled || account.googleId !== claims.sub)
      return res
        .status(403)
        .json({
          message: 'Register or sign in with your password first. Link Google from your dashboard.',
        });

    const { _id, name, email, phone, version, vehicleNumber, vehicleType, isAvailable } = account;
    res.json({
      token: sign(_id, role, version),
      [role]: { _id, name, email, phone, vehicleNumber, vehicleType, isAvailable },
    });
  });
  router.post(
    '/link-google',
    limit,
    require('../middleware/userMiddleware').protectAny,
    async (req, res) => {
      if (req.actor.role !== role) return res.sendStatus(403);
      try {
        const claims = await googleIdentity(req.body.credential);
        const account = req.actor.doc;
        if (claims.email.toLowerCase() !== account.email.toLowerCase()) throw Error();
        await Model.updateOne(
          { _id: account._id, email: account.email },
          { $set: { googleId: claims.sub, isEmailVerified: true } },
        );
        res.json({ message: 'Google account linked.' });
      } catch {
        res.status(400).json({ message: 'Choose the Google account matching your profile email.' });
      }
    },
  );
  router.post('/forgot', async (req, res) => {
    const { EMAIL_USER, EMAIL_PASS, CLIENT_URL, SMTP_HOST, SMTP_PORT } = process.env;
    if (!EMAIL_USER || !EMAIL_PASS || !CLIENT_URL)
      return res
        .status(503)
        .json({ message: 'Email recovery is not configured. Contact support.' });
    res.json({
      message: 'If an account matches, check your email for a link valid for 20 minutes.',
    });
    try {
      const token = crypto.randomBytes(32).toString('hex');
      const account = await Model.findOneAndUpdate(
        { email: req.body.email, disabled: { $ne: true } },
        { $set: { resetHash: digest(token), resetUntil: new Date(Date.now() + 1200000) } },
        { collation: { locale: 'en', strength: 2 } },
      );
      if (!account) return;
      const port = Number(SMTP_PORT || 465);
      await mail
        .createTransport({
          host: SMTP_HOST || 'smtp.gmail.com',
          port,
          secure: port === 465,
          requireTLS: true,
          auth: { user: EMAIL_USER, pass: EMAIL_PASS },
        })
        .sendMail({
          from: EMAIL_USER,
          to: account.email,
          subject: 'Reset your EcoSaathi password',
          text:
            'Reset your password within 20 minutes: ' +
            CLIENT_URL +
            '/' +
            role +
            '/login#reset=' +
            token,
        });
    } catch {
      console.error('Password recovery email failed');
    }
  });
  router.post('/reset', async (req, res) => {
    const { token, newPassword } = req.body;
    if (typeof token !== 'string' || !/^([a-f0-9]{64})$/.test(token))
      return res.status(400).json({ message: 'Request a fresh reset link.' });
    const password = await bcrypt.hash(newPassword, 12);
    const account = await Model.findOneAndUpdate(
      { resetHash: digest(token), resetUntil: { $gt: new Date() }, disabled: { $ne: true } },
      { $set: { password }, $unset: { resetHash: 1, resetUntil: 1 }, $inc: { version: 1 } },
    );
    if (!account)
      return res.status(400).json({ message: 'This link expired or was used. Request another.' });
    getIO()
      .in(role + ':' + account.id)
      .disconnectSockets(true);
    res.json({ message: 'Password reset. Sign in with your new password.' });
  });
}
module.exports = { accounts, findEmail };
