const express = require('express');
const router = express.Router();
const RiderController = require('../controllers/riderController');
const Pickup = require('../models/Pickup');
const Order = require('../models/Order');
const User = require('../models/User');
const Rider = require('../models/Rider');
const Notification = require('../models/Notification');
const { protectRider } = require('../middleware/userMiddleware');
const {
  ACTIVE_PICKUP_STATUSES,
  normalizeStatus,
  canTransition,
  calculateValuationAndRewards,
} = require('../utils/pickupLifecycle');
const {
  emitToUser,
  emitToRider,
  emitToAvailableRiders,
} = require('../socket/socketManager');
const {
  createNotification,
  markPickupRequestNotificationsHandled,
  getUnreadCount,
} = require('../services/notificationService');

// Public routes
router.post('/signup', RiderController.signup);
router.post('/login', RiderController.login);

// Protected routes
router.use(protectRider);

// Fetch persisted pending pickups for this rider (excluding already rejected by this rider)
router.get('/pending-pickups', async (req, res) => {
  try {
    const riderId = req.rider._id;
    const now = new Date();

    const pickups = await Pickup.find({
      status: { $in: ['PENDING', 'pending'] },
      'rejectedBy.rider': { $ne: riderId },
      $or: [{ expiresAt: { $gt: now } }, { expiresAt: null }, { expiresAt: { $exists: false } }],
    })
      .populate('user', 'name phone')
      .sort({ createdAt: -1 });

    const normalized = pickups.map((p) => {
      const obj = p.toObject();
      obj.status = normalizeStatus(obj.status);
      return obj;
    });

    res.json(normalized);
  } catch (error) {
    console.error('Error fetching pending pickups:', error);
    res.status(500).json({ message: 'Failed to fetch pending pickups' });
  }
});

// Atomic accept pickup request (prevents race condition between multiple riders)
router.post('/accept-pickup', async (req, res) => {
  try {
    const { pickupId } = req.body;
    const riderId = req.rider._id;

    if (!pickupId) {
      return res.status(400).json({ message: 'pickupId is required' });
    }

    const pickup = await Pickup.findOneAndUpdate(
      {
        _id: pickupId,
        status: { $in: ['PENDING', 'pending'] },
      },
      {
        $set: {
          status: 'ACCEPTED',
          rider: riderId,
        },
        $push: {
          statusHistory: {
            status: 'ACCEPTED',
            timestamp: new Date(),
            updatedBy: riderId,
            actorRole: 'rider',
            note: `Accepted by ${req.rider.name}`,
          },
        },
      },
      { new: true }
    )
      .populate('user', 'name phone email')
      .populate('rider', 'name phone vehicleNumber vehicleType rating');

    if (!pickup) {
      const existing = await Pickup.findById(pickupId);
      if (!existing) {
        return res.status(404).json({ message: 'Pickup request not found' });
      }
      return res.status(409).json({
        message: `Pickup request is no longer available (current status: ${normalizeStatus(existing.status)})`,
      });
    }

    const order = await Order.findOneAndUpdate(
      { pickup: pickup._id },
      {
        $setOnInsert: {
          pickup: pickup._id,
          user: pickup.user._id,
          rider: riderId,
          scrapType: pickup.scrapType,
          quantity: pickup.quantity,
          address: pickup.address,
          preferredDate: pickup.preferredDate,
          preferredTime: pickup.preferredTime,
          notes: pickup.notes,
        },
        $set: { status: 'ACCEPTED', rider: riderId },
      },
      { upsert: true, new: true }
    );

    await Rider.findByIdAndUpdate(riderId, { $inc: { totalPickups: 1 } });

    // Mark NEW_PICKUP_REQUEST notifications as handled for all riders
    await markPickupRequestNotificationsHandled(pickup._id);

    const payload = {
      pickupId: pickup._id.toString(),
      status: 'ACCEPTED',
      riderId: riderId.toString(),
      rider: pickup.rider,
      orderId: order._id.toString(),
      pickup,
    };

    // Notify customer immediately
    emitToUser(pickup.user._id, 'pickup:accepted', payload);
    emitToUser(pickup.user._id, 'pickup:status_updated', payload);

    // Notify available riders so incoming request card is removed everywhere
    emitToAvailableRiders('pickup:accepted', payload);

    // Persist notification for customer
    await createNotification({
      recipientId: pickup.user._id,
      recipientRole: 'user',
      type: 'PICKUP_ACCEPTED',
      title: 'Rider Assigned!',
      message: `${req.rider.name} (${req.rider.vehicleType.replace('_', ' ')}) accepted your ${pickup.scrapType} pickup.`,
      pickupId: pickup._id,
      metadata: {
        status: 'ACCEPTED',
        riderName: req.rider.name,
        riderPhone: req.rider.phone,
        scrapType: pickup.scrapType,
      },
    });

    res.json({
      message: 'Pickup request accepted successfully',
      pickup,
      order,
    });
  } catch (error) {
    console.error('Error accepting pickup:', error);
    res.status(500).json({
      message: 'Failed to accept pickup request',
      error: error.message,
    });
  }
});

// Per-rider reject pickup (does NOT cancel the customer's request)
const handleRejectPickup = async (req, res) => {
  try {
    const { pickupId, reason } = req.body;
    const riderId = req.rider._id;

    if (!pickupId) {
      return res.status(400).json({ message: 'pickupId is required' });
    }

    const pickup = await Pickup.findById(pickupId);
    if (!pickup) {
      return res.status(404).json({ message: 'Pickup request not found' });
    }

    const currentStatus = normalizeStatus(pickup.status);
    if (currentStatus !== 'PENDING') {
      return res.status(400).json({
        message: `Pickup request is already ${currentStatus}`,
      });
    }

    const alreadyRejected = (pickup.rejectedBy || []).some(
      (r) => r.rider.toString() === riderId.toString()
    );
    if (!alreadyRejected) {
      pickup.rejectedBy.push({
        rider: riderId,
        rejectedAt: new Date(),
        reason: reason || 'Rider declined',
      });
      await pickup.save();
    }

    // Mark this rider's NEW_PICKUP_REQUEST notification as read
    await Notification.updateMany(
      {
        recipientId: riderId,
        recipientRole: 'rider',
        pickup: pickup._id,
        type: 'NEW_PICKUP_REQUEST',
        isRead: false,
      },
      { $set: { isRead: true, readAt: new Date() } }
    );

    const unreadCount = await getUnreadCount(riderId, 'rider');
    emitToRider(riderId, 'notification:read', {
      pickupId: pickup._id.toString(),
      unreadCount,
    });
    emitToRider(riderId, 'pickup:rejected', {
      pickupId: pickup._id.toString(),
      riderId: riderId.toString(),
    });

    res.json({
      message: 'Pickup request declined. It remains available for other riders.',
      pickupId: pickup._id,
    });
  } catch (error) {
    console.error('Error rejecting pickup:', error);
    res.status(500).json({
      message: 'Failed to reject pickup request',
      error: error.message,
    });
  }
};

router.post('/reject-pickup', handleRejectPickup);
router.post('/decline-pickup', handleRejectPickup);

// Helper to execute a validated status transition
const applyLifecycleTransition = async ({ pickupId, rider, nextStatus, actualWeight, notes }) => {
  const pickup = await Pickup.findById(pickupId).populate('user', 'name phone');
  if (!pickup) {
    return { statusCode: 404, error: 'Pickup request not found' };
  }

  if (!pickup.rider || pickup.rider.toString() !== rider._id.toString()) {
    return { statusCode: 403, error: 'Not authorized to update this pickup' };
  }

  const currentStatus = normalizeStatus(pickup.status);
  const targetStatus = normalizeStatus(nextStatus);

  if (!canTransition(currentStatus, targetStatus)) {
    return {
      statusCode: 400,
      error: `Invalid status transition from ${currentStatus} to ${targetStatus}`,
    };
  }

  let valuation = null;
  if (targetStatus === 'COMPLETED') {
    const weightNum = Number(actualWeight);
    if (!weightNum || weightNum <= 0) {
      return {
        statusCode: 400,
        error: 'Valid actualWeight (kg) greater than 0 is required to complete pickup',
      };
    }
    valuation = calculateValuationAndRewards(pickup.scrapType, weightNum);
    pickup.actualWeight = weightNum;
    pickup.amount = valuation.customerAmount;
    pickup.riderFee = valuation.riderFee;
    pickup.rewardPoints = valuation.totalPoints;
  }

  if (notes !== undefined && notes !== '') {
    pickup.notes = notes;
  }

  pickup.status = targetStatus;
  pickup.statusHistory.push({
    status: targetStatus,
    timestamp: new Date(),
    updatedBy: rider._id,
    actorRole: 'rider',
    note: notes || `Status updated to ${targetStatus.replace(/_/g, ' ')}`,
  });

  await pickup.save();

  const orderUpdate = { status: targetStatus };
  if (notes !== undefined && notes !== '') orderUpdate.notes = notes;
  if (valuation) {
    orderUpdate.actualWeight = pickup.actualWeight;
    orderUpdate.amount = valuation.customerAmount;
    orderUpdate.riderFee = valuation.riderFee;
    orderUpdate.rewardPoints = valuation.totalPoints;
  }

  const order = await Order.findOneAndUpdate(
    { pickup: pickup._id },
    { $set: orderUpdate },
    { new: true }
  );

  if (targetStatus === 'COMPLETED' && valuation) {
    await Promise.all([
      User.findByIdAndUpdate(pickup.user._id, {
        $inc: {
          walletBalance: valuation.customerAmount,
          rewardPoints: valuation.totalPoints,
        },
      }),
      Rider.findByIdAndUpdate(rider._id, {
        $inc: {
          completedPickups: 1,
          rewardPoints: valuation.totalPoints,
        },
      }),
    ]);
  }

  const populatedPickup = await Pickup.findById(pickup._id)
    .populate('user', 'name phone')
    .populate('rider', 'name phone vehicleNumber vehicleType rating');

  const eventPayload = {
    pickupId: pickup._id.toString(),
    status: targetStatus,
    pickup: populatedPickup,
    order,
    valuation,
  };

  emitToUser(pickup.user._id, 'pickup:status_updated', eventPayload);
  emitToRider(rider._id, 'pickup:status_updated', eventPayload);

  const statusLabels = {
    ARRIVING: `${rider.name} is on the way to your pickup location.`,
    ARRIVED: `${rider.name} has arrived at your pickup location.`,
    PICKUP_IN_PROGRESS: `Waste inspection and loading is in progress.`,
    COLLECTED: `Your recyclable waste has been collected by ${rider.name}.`,
    DELIVERED_TO_RECYCLING_CENTER: `Your recyclables have been delivered to the recycling center.`,
    COMPLETED: `Pickup completed! ₹${pickup.amount} & ${pickup.rewardPoints} pts credited to your account.`,
  };

  await createNotification({
    recipientId: pickup.user._id,
    recipientRole: 'user',
    type: targetStatus === 'COMPLETED' ? 'PICKUP_COMPLETED' : 'PICKUP_STATUS_UPDATED',
    title: `Pickup ${targetStatus.replace(/_/g, ' ')}`,
    message: statusLabels[targetStatus] || `Pickup status updated to ${targetStatus}`,
    pickupId: pickup._id,
    metadata: {
      status: targetStatus,
      scrapType: pickup.scrapType,
      amount: pickup.amount,
      rewardPoints: pickup.rewardPoints,
    },
  });

  return { statusCode: 200, pickup: populatedPickup, order, valuation };
};

// Update pickup lifecycle status
router.patch('/pickups/:pickupId/status', async (req, res) => {
  try {
    const { status, actualWeight, notes } = req.body;
    if (!status) {
      return res.status(400).json({ message: 'status is required' });
    }

    const result = await applyLifecycleTransition({
      pickupId: req.params.pickupId,
      rider: req.rider,
      nextStatus: status,
      actualWeight,
      notes,
    });

    if (result.error) {
      return res.status(result.statusCode).json({ message: result.error });
    }

    res.json({
      message: `Pickup status updated to ${normalizeStatus(status)}`,
      pickup: result.pickup,
      order: result.order,
      valuation: result.valuation,
    });
  } catch (error) {
    console.error('Error updating pickup status:', error);
    res.status(500).json({ message: 'Failed to update pickup status', error: error.message });
  }
});

// Complete pickup request (validates transition from DELIVERED_TO_RECYCLING_CENTER -> COMPLETED)
router.post('/complete-pickup', async (req, res) => {
  try {
    const { pickupId, actualQuantity, actualWeight, notes } = req.body;
    const result = await applyLifecycleTransition({
      pickupId,
      rider: req.rider,
      nextStatus: 'COMPLETED',
      actualWeight: actualWeight ?? actualQuantity,
      notes,
    });

    if (result.error) {
      return res.status(result.statusCode).json({ message: result.error });
    }

    res.json({
      message: 'Pickup completed successfully',
      pickup: result.pickup,
      order: result.order,
      rewardPoints: result.valuation?.totalPoints || 0,
      rewardBreakdown: result.valuation?.breakdown,
    });
  } catch (error) {
    console.error('Error completing pickup:', error);
    res.status(500).json({ message: 'Failed to complete pickup', error: error.message });
  }
});

// Get rider's orders
router.get('/orders', async (req, res) => {
  try {
    const riderId = req.rider._id;
    const orders = await Order.find({ rider: riderId })
      .sort({ createdAt: -1 })
      .populate({
        path: 'pickup',
        select:
          '_id status scrapType quantity address preferredDate preferredTime notes actualWeight amount riderFee rewardPoints statusHistory estimatedPickupTime createdAt',
      })
      .populate('user', 'name phone');

    const normalized = orders.map((o) => {
      const obj = o.toObject();
      obj.status = normalizeStatus(obj.status);
      if (obj.pickup) {
        obj.pickup.status = normalizeStatus(obj.pickup.status);
      }
      return obj;
    });

    res.json(normalized);
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ message: 'Failed to fetch orders', error: error.message });
  }
});

// Get rider statistics
router.get('/statistics', async (req, res) => {
  try {
    const riderId = req.rider._id;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [rider, allOrders, allPickups] = await Promise.all([
      Rider.findById(riderId).select('isAvailable rating rewardPoints'),
      Order.find({ rider: riderId }),
      Pickup.find({ rider: riderId }),
    ]);

    const completedOrders = allOrders.filter((o) => normalizeStatus(o.status) === 'COMPLETED');
    const todayCompletedOrders = completedOrders.filter(
      (o) => new Date(o.updatedAt || o.createdAt) >= today
    );

    const calcFee = (o) => o.riderFee || (o.actualWeight ? Math.max(20, Math.round(o.actualWeight * 3)) : 20);

    const todayEarnings = todayCompletedOrders.reduce((sum, o) => sum + calcFee(o), 0);
    const totalEarnings = completedOrders.reduce((sum, o) => sum + calcFee(o), 0);
    const totalWeight = completedOrders.reduce((sum, o) => sum + (o.actualWeight || 0), 0);
    const activePickups = allPickups.filter((p) =>
      ACTIVE_PICKUP_STATUSES.includes(normalizeStatus(p.status))
    ).length;

    res.json({
      totalPickups: allPickups.length,
      completedPickups: completedOrders.length,
      pendingPickups: activePickups,
      completedToday: todayCompletedOrders.length,
      todayEarnings,
      totalEarnings,
      rewardPoints: rider?.rewardPoints || 0,
      totalWeight,
      isAvailable: rider?.isAvailable ?? true,
      rating: rider?.rating || 0,
    });
  } catch (error) {
    console.error('Error fetching statistics:', error);
    res.status(500).json({ message: 'Failed to fetch statistics', error: error.message });
  }
});

// Profile routes
router.get('/profile', RiderController.getProfile);
router.put('/profile', RiderController.updateProfile);
router.put('/change-password', RiderController.changePassword);
router.put('/availability', RiderController.updateAvailability);

module.exports = router;
