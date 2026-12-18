const jwt = require('jsonwebtoken');

const generateToken = (id, role = 'user', version = 0) => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not defined in env');
  }
  return jwt.sign({ id, role, version }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
};

module.exports = generateToken;
