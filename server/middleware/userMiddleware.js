const jwt = require('jsonwebtoken');
const Rider = require('../models/Rider');
const User = require('../models/User');

const extractToken = (req) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    return req.headers.authorization.split(' ')[1];
  }
  return null;
};

const protectUser = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('-password');
    if (!req.user) {
      return res.status(401).json({ message: 'Not authorized, user not found' });
    }
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

const protectRider = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.rider = await Rider.findById(decoded.id).select('-password');
    if (!req.rider) {
      return res.status(401).json({ message: 'Not authorized, rider not found' });
    }
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

const protectAny = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const roleHint = req.headers['x-role'] || req.query.role || decoded.role;

    if (roleHint === 'rider') {
      const rider = await Rider.findById(decoded.id).select('-password');
      if (!rider) {
        return res.status(401).json({ message: 'Not authorized, rider not found' });
      }
      req.actor = { id: rider._id.toString(), role: 'rider', doc: rider };
      return next();
    }

    if (roleHint === 'user') {
      const user = await User.findById(decoded.id).select('-password');
      if (!user) {
        return res.status(401).json({ message: 'Not authorized, user not found' });
      }
      req.actor = { id: user._id.toString(), role: 'user', doc: user };
      return next();
    }

    const user = await User.findById(decoded.id).select('-password');
    if (user) {
      req.actor = { id: user._id.toString(), role: 'user', doc: user };
      return next();
    }

    const rider = await Rider.findById(decoded.id).select('-password');
    if (rider) {
      req.actor = { id: rider._id.toString(), role: 'rider', doc: rider };
      return next();
    }

    return res.status(401).json({ message: 'Not authorized, account not found' });
  } catch (error) {
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

module.exports = { protectRider, protectUser, protectAny };
