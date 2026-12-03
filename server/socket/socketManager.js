const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Rider = require('../models/Rider');

let ioInstance = null;

const initSocket = (io) => {
  ioInstance = io;

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const roleHint = socket.handshake.auth?.role || decoded.role;

      if (roleHint === 'rider') {
        const rider = await Rider.findById(decoded.id).select('-password');
        if (!rider) return next(new Error('Rider not found'));
        socket.actor = {
          id: rider._id.toString(),
          role: 'rider',
          isAvailable: rider.isAvailable,
          name: rider.name,
        };
        return next();
      }

      if (roleHint === 'user') {
        const user = await User.findById(decoded.id).select('-password');
        if (!user) return next(new Error('User not found'));
        socket.actor = {
          id: user._id.toString(),
          role: 'user',
          name: user.name,
        };
        return next();
      }

      // Fallback if role not specified in token
      const user = await User.findById(decoded.id).select('-password');
      if (user) {
        socket.actor = { id: user._id.toString(), role: 'user', name: user.name };
        return next();
      }

      const rider = await Rider.findById(decoded.id).select('-password');
      if (rider) {
        socket.actor = {
          id: rider._id.toString(),
          role: 'rider',
          isAvailable: rider.isAvailable,
          name: rider.name,
        };
        return next();
      }

      return next(new Error('Account not found'));
    } catch (err) {
      return next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', async (socket) => {
    const { id, role } = socket.actor;

    if (role === 'user') {
      socket.join(`user:${id}`);
    } else if (role === 'rider') {
      socket.join(`rider:${id}`);
      // Fetch fresh availability from DB on connect/reconnect
      const rider = await Rider.findById(id).select('isAvailable');
      if (rider?.isAvailable) {
        socket.join('riders:available');
      }
    }

    socket.emit('socket:ready', { id, role });

    socket.on('rider:availability_updated', async ({ isAvailable }) => {
      if (role !== 'rider') return;
      if (isAvailable) {
        socket.join('riders:available');
      } else {
        socket.leave('riders:available');
      }
    });

    socket.on('disconnect', () => {
      // Rooms are automatically cleaned up by Socket.IO
    });
  });

  return io;
};

const getIO = () => ioInstance;

const emitToUser = (userId, event, payload) => {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId.toString()}`).emit(event, payload);
};

const emitToRider = (riderId, event, payload) => {
  if (!ioInstance || !riderId) return;
  ioInstance.to(`rider:${riderId.toString()}`).emit(event, payload);
};

const emitToAvailableRiders = (event, payload) => {
  if (!ioInstance) return;
  ioInstance.to('riders:available').emit(event, payload);
};

const updateRiderAvailabilityRoom = async (riderId, isAvailable) => {
  if (!ioInstance || !riderId) return;
  const sockets = await ioInstance.in(`rider:${riderId.toString()}`).fetchSockets();
  for (const s of sockets) {
    if (isAvailable) {
      s.join('riders:available');
    } else {
      s.leave('riders:available');
    }
  }
  emitToRider(riderId, 'rider:availability_updated', { isAvailable });
};

module.exports = {
  initSocket,
  getIO,
  emitToUser,
  emitToRider,
  emitToAvailableRiders,
  updateRiderAvailabilityRoom,
};
