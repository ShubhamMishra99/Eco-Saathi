const router = require('express').Router();
const User = require('../models/User'),
  Rider = require('../models/Rider'),
  Pickup = require('../models/Pickup');
const { protectUser } = require('../middleware/userMiddleware');
const { getIO } = require('../socket/socketManager');
const admins = () => (process.env.ADMIN_USER_IDS || '').split(',').map((s) => s.trim());
router.use(protectUser, (req, res, next) =>
  admins().includes(req.user.id)
    ? next()
    : res.status(403).json({ message: 'Administrator access required.' }),
);
router.get('/', async (req, res) => {
  const page = Math.max(0, parseInt(req.query.page) || 0);
  const list = (model, fields) =>
    model
      .find()
      .select(fields)
      .sort({ _id: -1 })
      .skip(page * 25)
      .limit(25);
  const [customers, riders, collections, counts, users, partners, pickups] = await Promise.all([
    User.countDocuments(),
    Rider.countDocuments(),
    Pickup.countDocuments(),
    Pickup.aggregate([{ $group: { _id: { $toUpper: '$status' }, total: { $sum: 1 } } }]),
    list(User, 'name email disabled'),
    list(Rider, 'name email disabled'),
    list(Pickup, 'scrapType status preferredDate address rider user'),
  ]);
  const count = (status) => counts.find((c) => c._id === status)?.total || 0;
  res.json({
    stats: {
      customers,
      riders,
      collections,
      pending: count('PENDING'),
      completed: count('COMPLETED'),
      cancelled: count('CANCELLED'),
    },
    users,
    partners,
    pickups,
  });
});
router.patch('/:role/:id', async (req, res) => {
  const { role, id } = req.params;
  if (
    !['user', 'rider'].includes(role) ||
    typeof req.body.disabled !== 'boolean' ||
    admins().includes(id.toLowerCase())
  )
    return res.status(400).json({ message: 'Invalid action or protected account.' });
  const Model = role === 'user' ? User : Rider;
  const account = await Model.findByIdAndUpdate(id, {
    $set: { disabled: req.body.disabled },
    $inc: { version: 1 },
  });
  if (!account) return res.sendStatus(404);
  getIO()
    .in(role + ':' + id)
    .disconnectSockets(true);
  res.json({ ok: true });
});
router.put('/pickups/:id/cancel', async (req, res) => {
  const p = await Pickup.findById(req.params.id);
  if (!p) return res.sendStatus(404);
  req.user = { _id: p.user };
  req.body.reason = 'Cancelled by administrator';
  return require('../controllers/userController').cancelPickup(req, res);
});
module.exports = router;
