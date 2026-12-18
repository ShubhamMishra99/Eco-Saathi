const jwt = require('jsonwebtoken');
const models = { user: require('../models/User'), rider: require('../models/Rider') };
async function authenticate(token) {
  const {
    id,
    role,
    version = 0,
    exp,
  } = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  if (!Object.hasOwn(models, role) || !exp) throw Error();
  const doc = await models[role].findById(id).select('-password');
  if (!doc || doc.disabled || doc.version !== version) throw Error();
  return { id, role, doc, exp };
}
const protect = (role) => async (req, res, next) => {
  try {
    const actor = await authenticate(req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]);
    if (role && role !== actor.role)
      return res.status(403).json({ message: 'Sign in with the correct account type.' });
    req.actor = actor;
    req[actor.role] = actor.doc;
    next();
  } catch {
    return res.status(401).json({ message: 'Session expired. Please sign in again.' });
  }
};
module.exports = {
  authenticate,
  protectAny: protect(),
  protectUser: protect('user'),
  protectRider: protect('rider'),
};
