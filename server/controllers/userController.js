const User = require('../models/User');
const Pickup = require('../models/Pickup');
const Order = require('../models/Order');
const bcrypt = require('bcryptjs');
const generateToken = require('../utils/jwt');
const {
  normalizeStatus,
  canTransition,
  ACTIVE_PICKUP_STATUSES,
} = require('../utils/pickupLifecycle');
const {
  emitToUser,
  emitToRider,
  emitToAvailableRiders,
} = require('../socket/socketManager');
const {
  createNotification,
  notifyEligibleRidersForPickup,
  markPickupRequestNotificationsHandled,
} = require('../services/notificationService');

// Keep setSocketInstance as a no-op for backward compatibility if imported anywhere
exports.setSocketInstance = () => {};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: 'User not found' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' });

    const token = generateToken(user._id, 'user');

    res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        isEmailVerified: user.isEmailVerified,
        isPhoneVerified: user.isPhoneVerified,
        walletBalance: user.walletBalance || 0,
        rewardPoints: user.rewardPoints || 0,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error during login' });
  }
};

exports.signup = async (req, res) => {
  const { name, email, phone, password } = req.body;
  if (!name || !email || !phone || !password) {
    return res.status(400).json({ message: 'All fields are required' });
  }

  try {
    const existingEmail = await User.findOne({ email });
    if (existingEmail) return res.status(409).json({ message: 'Email already registered' });

    const existingPhone = await User.findOne({ phone });
    if (existingPhone) return res.status(409).json({ message: 'Phone number already registered' });

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = await User.create({
      name,
      email,
      phone,
      password: hashedPassword,
      isEmailVerified: false,
      isPhoneVerified: false,
    });

    const token = generateToken(newUser._id, 'user');

    res.status(201).json({
      token,
      user: {
        _id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        phone: newUser.phone,
        isEmailVerified: newUser.isEmailVerified,
        isPhoneVerified: newUser.isPhoneVerified,
        walletBalance: 0,
        rewardPoints: 0,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Registration failed' });
  }
};

exports.schedulePickup = async (req, res) => {
  try {
    const userId = req.user._id;
    const { address, scrapType, quantity, preferredDate, preferredTime, notes } = req.body;

    if (!address || !scrapType || !quantity || !preferredDate || !preferredTime) {
      return res.status(400).json({
        message: 'Address, scrap type, quantity, preferred date, and preferred time are required',
      });
    }

    const newPickup = await Pickup.create({
      user: userId,
      address: address.trim(),
      scrapType: scrapType.trim(),
      quantity: quantity.trim(),
      preferredDate,
      preferredTime,
      notes: notes ? notes.trim() : '',
      status: 'PENDING',
      statusHistory: [
        {
          status: 'PENDING',
          timestamp: new Date(),
          updatedBy: userId,
          actorRole: 'user',
          note: 'Pickup request scheduled by customer',
        },
      ],
    });

    const populatedPickup = await Pickup.findById(newPickup._id)
      .populate('user', 'name phone email')
      .populate('rider', 'name phone vehicleNumber vehicleType rating');

    // Notify all eligible available riders in real-time and persist in their Notification Inbox
    const notifiedRidersCount = await notifyEligibleRidersForPickup(populatedPickup);

    // Emit to customer's own devices so all tabs stay in sync
    emitToUser(userId, 'pickup:new_request', populatedPickup);

    res.status(201).json({
      message: 'Pickup scheduled successfully',
      pickup: populatedPickup,
      notifiedRidersCount,
    });
  } catch (err) {
    console.error('Error scheduling pickup:', err);
    res.status(500).json({
      message: 'Failed to schedule pickup',
      error: err.message,
    });
  }
};

exports.getPickups = async (req, res) => {
  try {
    const userId = req.user._id;
    const pickups = await Pickup.find({ user: userId })
      .populate('rider', 'name phone vehicleNumber vehicleType rating')
      .sort({ createdAt: -1 });

    const normalized = pickups.map((p) => {
      const obj = p.toObject();
      obj.status = normalizeStatus(obj.status);
      return obj;
    });

    res.json(normalized);
  } catch (err) {
    console.error('Error fetching pickups:', err);
    res.status(500).json({
      message: 'Failed to fetch pickups',
      error: err.message,
    });
  }
};

exports.cancelPickup = async (req, res) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const { reason } = req.body || {};

    const pickup = await Pickup.findOne({ _id: id, user: userId });
    if (!pickup) {
      return res.status(404).json({ message: 'Pickup request not found' });
    }

    const currentStatus = normalizeStatus(pickup.status);
    if (!canTransition(currentStatus, 'CANCELLED')) {
      return res.status(400).json({
        message: `Cannot cancel a pickup that is currently ${currentStatus}`,
      });
    }

    const previousRiderId = pickup.rider ? pickup.rider.toString() : null;

    pickup.status = 'CANCELLED';
    pickup.cancellationReason = reason || 'Cancelled by customer';
    pickup.statusHistory.push({
      status: 'CANCELLED',
      timestamp: new Date(),
      updatedBy: userId,
      actorRole: 'user',
      note: pickup.cancellationReason,
    });
    await pickup.save();

    if (previousRiderId) {
      await Order.findOneAndUpdate(
        { pickup: pickup._id },
        { $set: { status: 'CANCELLED' } }
      );
    }

    const populated = await Pickup.findById(pickup._id)
      .populate('user', 'name phone')
      .populate('rider', 'name phone vehicleNumber vehicleType rating');

    await markPickupRequestNotificationsHandled(pickup._id);

    const payload = {
      pickupId: pickup._id.toString(),
      status: 'CANCELLED',
      pickup: populated,
    };

    emitToUser(userId, 'pickup:status_updated', payload);
    emitToAvailableRiders('pickup:cancelled', payload);

    if (previousRiderId) {
      emitToRider(previousRiderId, 'pickup:cancelled', payload);
      await createNotification({
        recipientId: previousRiderId,
        recipientRole: 'rider',
        type: 'PICKUP_CANCELLED',
        title: 'Pickup Cancelled',
        message: `Customer ${populated.user?.name || ''} cancelled the ${pickup.scrapType} pickup.`,
        pickupId: pickup._id,
        metadata: { status: 'CANCELLED', scrapType: pickup.scrapType, address: pickup.address },
      });
    }

    res.json({ message: 'Pickup cancelled successfully', pickup: populated });
  } catch (err) {
    console.error('Error cancelling pickup:', err);
    res.status(500).json({ message: 'Failed to cancel pickup' });
  }
};

exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const pickups = await Pickup.find({ user: user._id });
    const completedPickups = pickups.filter((p) => normalizeStatus(p.status) === 'COMPLETED');

    const calculatedPoints = completedPickups.reduce(
      (sum, p) => sum + (p.rewardPoints || 0),
      0
    );

    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified,
      joinedDate: user.createdAt,
      totalPickups: pickups.length,
      rewardPoints: Math.max(user.rewardPoints || 0, calculatedPoints),
      walletBalance: user.walletBalance || 0,
      savedAddresses: user.savedAddresses || [],
    });
  } catch (error) {
    console.error('Error in getProfile:', error);
    res.status(500).json({ message: 'Failed to fetch profile' });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { name, email, phone } = req.body;

    if (email && email !== user.email) {
      const emailExists = await User.findOne({ email });
      if (emailExists) {
        return res.status(400).json({ message: 'Email already in use' });
      }
      user.isEmailVerified = false;
    }

    if (phone && phone !== user.phone) {
      const phoneExists = await User.findOne({ phone });
      if (phoneExists) {
        return res.status(400).json({ message: 'Phone number already in use' });
      }
      user.isPhoneVerified = false;
    }

    user.name = name || user.name;
    user.email = email || user.email;
    user.phone = phone || user.phone;

    const updatedUser = await user.save();

    res.json({
      name: updatedUser.name,
      email: updatedUser.email,
      phone: updatedUser.phone,
      isEmailVerified: updatedUser.isEmailVerified,
      isPhoneVerified: updatedUser.isPhoneVerified,
    });
  } catch (error) {
    console.error('Error in updateProfile:', error);
    res.status(500).json({ message: 'Failed to update profile' });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { currentPassword, newPassword } = req.body;
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    console.error('Error in changePassword:', error);
    res.status(500).json({ message: 'Failed to change password' });
  }
};

exports.getAddresses = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('savedAddresses');
    res.json(user?.savedAddresses || []);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch addresses' });
  }
};

exports.addAddress = async (req, res) => {
  try {
    const { label, address, isDefault } = req.body;
    if (!label || !address) {
      return res.status(400).json({ message: 'Label and address are required' });
    }

    const user = await User.findById(req.user._id);
    if (isDefault) {
      user.savedAddresses.forEach((a) => {
        a.isDefault = false;
      });
    }
    user.savedAddresses.push({
      label: label.trim(),
      address: address.trim(),
      isDefault: Boolean(isDefault) || user.savedAddresses.length === 0,
    });
    await user.save();

    res.status(201).json(user.savedAddresses);
  } catch (error) {
    res.status(500).json({ message: 'Failed to save address' });
  }
};

exports.deleteAddress = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    user.savedAddresses = user.savedAddresses.filter(
      (a) => a._id.toString() !== req.params.addressId
    );
    await user.save();
    res.json(user.savedAddresses);
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete address' });
  }
};

exports.getStatistics = async (req, res) => {
  try {
    const userId = req.user._id;
    const [user, pickups] = await Promise.all([
      User.findById(userId).select('walletBalance rewardPoints'),
      Pickup.find({ user: userId }),
    ]);

    const completed = pickups.filter((p) => normalizeStatus(p.status) === 'COMPLETED');
    const pendingRequests = pickups.filter((p) => normalizeStatus(p.status) === 'PENDING').length;
    const activePickups = pickups.filter((p) =>
      ACTIVE_PICKUP_STATUSES.includes(normalizeStatus(p.status))
    ).length;

    const totalWeightRecycled = completed.reduce((sum, p) => sum + (p.actualWeight || 0), 0);
    const totalEarned = completed.reduce((sum, p) => sum + (p.amount || 0), 0);
    const calculatedPoints = completed.reduce((sum, p) => sum + (p.rewardPoints || 0), 0);

    res.json({
      totalPickups: pickups.length,
      pendingRequests,
      activePickups,
      completed: completed.length,
      rewardPoints: Math.max(user?.rewardPoints || 0, calculatedPoints),
      walletBalance: Math.max(user?.walletBalance || 0, totalEarned),
      totalWeightRecycled,
    });
  } catch (error) {
    console.error('Error fetching user statistics:', error);
    res.status(500).json({
      message: 'Failed to fetch statistics',
      error: error.message,
    });
  }
};
