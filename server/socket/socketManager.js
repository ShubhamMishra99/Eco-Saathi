let ioInstance = null;

const initSocket = (io) => {
  ioInstance = io;

  io.use(async (socket, next) => {
    try {
      const { id, role, exp } = await require('../middleware/userMiddleware').authenticate(
        socket.handshake.auth?.token,
      );
      socket.actor = { id, role };
      const timer = setTimeout(() => socket.disconnect(true), Math.max(0, exp * 1000 - Date.now()));
      socket.once('disconnect', () => clearTimeout(timer));
      next();
    } catch {
      next(new Error('Please sign in again.'));
    }
  });
  io.on('connection', async (socket) => {
    const { id, role } = socket.actor;

    if (role === 'user') {
      socket.join(`user:${id}`);
    } else if (role === 'rider') {
      socket.join(`rider:${id}`);
      // Fetch fresh availability from DB on connect/reconnect
      const rider = await require('../models/Rider').findById(id).select('isAvailable');
      if (rider?.isAvailable) {
        socket.join('riders:available');
      }
    }

    socket.emit('socket:ready', { id, role });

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
