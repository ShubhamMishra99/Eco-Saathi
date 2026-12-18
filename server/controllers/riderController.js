const Rider = require('../models/Rider');
const bcrypt = require('bcryptjs');
const generateToken = require('../utils/jwt');
const Pickup = require('../models/Pickup');
const { normalizeStatus } = require('../utils/pickupLifecycle');
const { updateRiderAvailabilityRoom } = require('../socket/socketManager');

const signup = async (req, res) => {
  try {
    const { name, email, phone, password, vehicleNumber, vehicleType, licenseNumber } = req.body;

    if (
      !name ||
      !email ||
      !phone ||
      !password ||
      !vehicleNumber ||
      !vehicleType ||
      !licenseNumber
    ) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    const riderExists = await Rider.findOne({ $or: [{ email }, { phone }] }).collation({
      locale: 'en',
      strength: 2,
    });
    if (riderExists) {
      return res.status(400).json({ message: 'Rider with this email or phone already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const rider = await Rider.create({
      name,
      email,
      phone,
      password: hashedPassword,
      vehicleNumber,
      vehicleType,
      licenseNumber,
    });

    const riderData = {
      _id: rider._id,
      name: rider.name,
      email: rider.email,
      phone: rider.phone,
      vehicleNumber: rider.vehicleNumber,
      vehicleType: rider.vehicleType,
      isAvailable: rider.isAvailable,
    };

    res.status(201).json({
      ...riderData,
      rider: riderData,
      token: generateToken(rider._id, 'rider', rider.version),
    });
  } catch (error) {
    console.error('Error in signup:', error);
    res.status(500).json({ message: 'Failed to create rider account' });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const rider = await require('../routes/accounts').findEmail(Rider, email);
    if (!rider || rider.disabled) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, rider.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const riderData = {
      _id: rider._id,
      name: rider.name,
      email: rider.email,
      phone: rider.phone,
      vehicleNumber: rider.vehicleNumber,
      vehicleType: rider.vehicleType,
      isAvailable: rider.isAvailable,
    };

    res.json({
      ...riderData,
      rider: riderData,
      token: generateToken(rider._id, 'rider', rider.version),
    });
  } catch (error) {
    console.error('Error in login:', error);
    res.status(500).json({ message: 'Login failed' });
  }
};

const getProfile = async (req, res) => {
  try {
    const rider = await Rider.findById(req.rider._id).select('-password');
    if (!rider) {
      return res.status(404).json({ message: 'Rider not found' });
    }

    const pickups = await Pickup.find({ rider: rider._id });
    const completedCount = pickups.filter((p) => normalizeStatus(p.status) === 'COMPLETED').length;

    res.json({
      _id: rider._id,
      name: rider.name,
      email: rider.email,
      phone: rider.phone,
      vehicleNumber: rider.vehicleNumber,
      vehicleType: rider.vehicleType,
      licenseNumber: rider.licenseNumber,
      isEmailVerified: rider.isEmailVerified || false,
      isPhoneVerified: rider.isPhoneVerified || false,
      isAvailable: rider.isAvailable,
      rating: rider.rating,
      totalPickups: Math.max(rider.totalPickups || 0, pickups.length),
      completedPickups: Math.max(rider.completedPickups || 0, completedCount),
      rewardPoints: rider.rewardPoints || 0,
      joinedDate: rider.createdAt,
      pickupHistory: {
        completed: completedCount,
        cancelled: pickups.filter((p) => normalizeStatus(p.status) === 'CANCELLED').length,
        inProgress: pickups.filter((p) =>
          require('../utils/pickupLifecycle').ACTIVE_PICKUP_STATUSES.includes(
            normalizeStatus(p.status),
          ),
        ).length,
        recentPickups: pickups
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, 10)
          .map((p) => ({
            id: p.id,
            address: p.address,
            status: p.status,
            date: p.preferredDate,
            time: p.preferredTime,
            amount: p.riderFee,
          })),
      },
    });
  } catch (error) {
    console.error('Error in getProfile:', error);
    res.status(500).json({ message: 'Failed to fetch profile' });
  }
};

const updateProfile = async (req, res) => {
  try {
    const rider = await Rider.findById(req.rider._id).select('+resetHash +googleId');
    if (!rider) {
      return res.status(404).json({ message: 'Rider not found' });
    }

    const { name, email, phone, vehicleNumber, vehicleType } = req.body;

    if (email && email !== rider.email) {
      const emailExists = await require('../routes/accounts').findEmail(Rider, email);
      if (emailExists) {
        return res.status(400).json({ message: 'Email already in use' });
      }
      rider.isEmailVerified = false;
      rider.googleId = undefined;
      rider.resetHash = undefined;
    }

    if (phone && phone !== rider.phone) {
      const phoneExists = await Rider.findOne({ phone });
      if (phoneExists) {
        return res.status(400).json({ message: 'Phone number already in use' });
      }
      rider.isPhoneVerified = false;
    }

    rider.name = name || rider.name;
    rider.email = email || rider.email;
    rider.phone = phone || rider.phone;
    rider.vehicleNumber = vehicleNumber || rider.vehicleNumber;
    rider.vehicleType = vehicleType || rider.vehicleType;

    const updatedRider = await rider.save();

    res.json({
      name: updatedRider.name,
      email: updatedRider.email,
      phone: updatedRider.phone,
      vehicleNumber: updatedRider.vehicleNumber,
      vehicleType: updatedRider.vehicleType,
      isEmailVerified: updatedRider.isEmailVerified,
      isPhoneVerified: updatedRider.isPhoneVerified,
    });
  } catch (error) {
    console.error('Error in updateProfile:', error);
    res.status(500).json({ message: 'Failed to update profile' });
  }
};

const changePassword = async (req, res) => {
  try {
    const rider = await Rider.findById(req.rider._id).select('+resetHash');
    if (!rider) {
      return res.status(404).json({ message: 'Rider not found' });
    }

    const { currentPassword, newPassword } = req.body;
    const isMatch = await bcrypt.compare(currentPassword, rider.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    rider.password = await bcrypt.hash(newPassword, salt);
    rider.version++;
    rider.resetHash = undefined;
    await rider.save();
    require('../socket/socketManager')
      .getIO()
      .in('rider:' + rider.id)
      .disconnectSockets(true);
    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    console.error('Error in changePassword:', error);
    res.status(500).json({ message: 'Failed to change password' });
  }
};

const updateAvailability = async (req, res) => {
  try {
    const { isAvailable } = req.body;
    if (typeof isAvailable !== 'boolean') {
      return res.status(400).json({ message: 'isAvailable must be a boolean' });
    }

    const rider = await Rider.findOneAndUpdate(
      { _id: req.rider._id, disabled: { $ne: true } },
      {
        $set: {
          isAvailable,
          ...(isAvailable && req.body.coordinates ? { coordinates: req.body.coordinates } : {}),
        },
        ...(!isAvailable || !req.body.coordinates ? { $unset: { coordinates: 1 } } : {}),
      },
      { new: true },
    );
    if (!rider) return res.status(403).json({ message: 'Account not available.' });

    await updateRiderAvailabilityRoom(rider._id, rider.isAvailable);

    res.json({ isAvailable: rider.isAvailable });
  } catch (error) {
    console.error('Error in updateAvailability:', error);
    res.status(500).json({ message: 'Failed to update availability' });
  }
};

module.exports = {
  signup,
  login,
  getProfile,
  updateProfile,
  changePassword,
  updateAvailability,
};
