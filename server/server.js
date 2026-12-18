const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const userRoutes = require('./routes/userRoutes');
const riderRoutes = require('./routes/riderRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const { initSocket } = require('./socket/socketManager');

dotenv.config();
if (!process.env.JWT_SECRET) throw Error('Set JWT_SECRET before starting EcoSaathi.');

mongoose.set('transactionAsyncLocalStorage', true);
const app = express();
app.disable('x-powered-by');
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  },
});

initSocket(io);
app.set('io', io);

// Middleware
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '32kb' }));

if (process.env.RENDER) app.set('trust proxy', 1);
app.use((req, res, next) => {
  const send = res.json.bind(res);
  res.json = (data) =>
    send(
      res.statusCode >= 500
        ? {
            message:
              res.statusCode === 503 ? data.message : 'Service unavailable. Please try again.',
          }
        : data,
    );
  req.body ??= {};
  if (
    typeof req.body !== 'object' ||
    Array.isArray(req.body) ||
    Object.entries(req.body).some(([key, v]) =>
      key === 'coordinates'
        ? !v || !require('./utils/location').valid(v) || Object.keys(v).length !== 2
        : typeof v === 'object' || (typeof v === 'string' && v.length > 4096),
    )
  )
    return res.status(400).json({ message: 'Invalid form fields.' });
  if (
    /\/schedule-pickup\/?$/i.test(req.path) &&
    (!Object.hasOwn(require('./utils/pickupLifecycle').SCRAP_RATES_PER_KG, req.body.scrapType) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(req.body.preferredDate) ||
      !Number.isFinite(Date.parse(req.body.preferredDate)) ||
      new Date(req.body.preferredDate).toISOString().slice(0, 10) !== req.body.preferredDate ||
      req.body.preferredDate < new Date(Date.now() + 19800000).toISOString().slice(0, 10) ||
      !['address', 'preferredTime', 'preferredDate', 'quantity'].every(
        (k) => typeof req.body[k] === 'string' && req.body[k].trim(),
      ))
  )
    return res.status(400).json({ message: 'Choose a category, address, quantity and time.' });
  if (req.body.pickupId && !mongoose.isObjectIdOrHexString(req.body.pickupId))
    return res.status(400).json({ message: 'Invalid pickup ID.' });
  next();
});
app.use('/api/admin', require('./routes/admin'));
app.get('/api/rates', (req, res) =>
  res.json(require('./utils/pickupLifecycle').SCRAP_RATES_PER_KG),
);
// Health check
app.get('/api/health', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res
    .status(ready ? 200 : 503)
    .json({
      status: ready ? 'ok' : 'offline',
      message: ready ? 'Ready' : 'Database unavailable',
      timestamp: new Date().toISOString(),
    });
});

// Routes
app.use('/api/users', userRoutes);
app.use('/api/riders', riderRoutes);
app.use('/api/notifications', notificationRoutes);

app.use((err, req, res, next) => {
  if (err.code === 11000)
    return res.status(409).json({ message: 'This account is already registered. Try signing in.' });
  res
    .status(err.status === 400 || err.name === 'CastError' ? 400 : 500)
    .json({ message: 'Invalid request. Check your entries.' });
});
// MongoDB connection
const mongoUri =
  process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ecosaathi';
mongoose
  .connect(mongoUri)
  .then(() => {
    console.log('MongoDB connected');
  })
  .catch((err) => {
    console.error('Database connection failed:', err.name);
    process.exit(1);
  });

const PORT = process.env.PORT || 5000;
mongoose.connection.once('open', () =>
  server.listen(PORT, () => console.log(`Server running on port ${PORT}`)),
);
