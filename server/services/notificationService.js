const Notification = require('../models/Notification');
const Rider = require('../models/Rider');
const { emitToUser, emitToRider } = require('../socket/socketManager');

const getUnreadCount = async (recipientId, recipientRole) => {
  return Notification.countDocuments({
    recipientId,
    recipientRole,
    isRead: false,
  });
};

const createNotification = async ({
  recipientId,
  recipientRole,
  type,
  title,
  message,
  pickupId = null,
  metadata = {},
  dedupe = false,
}) => {
  if (dedupe && pickupId) {
    const existing = await Notification.findOne({
      recipientId,
      recipientRole,
      type,
      pickup: pickupId,
      isRead: false,
    });
    if (existing) {
      return existing;
    }
  }

  const notification = await Notification.create({
    recipientId,
    recipientRole,
    type,
    title,
    message,
    pickup: pickupId,
    metadata,
  });

  const unreadCount = await getUnreadCount(recipientId, recipientRole);
  const payload = { notification, unreadCount };

  if (recipientRole === 'user') {
    emitToUser(recipientId, 'notification:new', payload);
  } else if (recipientRole === 'rider') {
    emitToRider(recipientId, 'notification:new', payload);
  }

  return notification;
};

const notifyEligibleRidersForPickup = async (pickup) => {
  const rejectedIds = (pickup.rejectedBy || []).map((r) => r.rider);
  const eligibleRiders = await Rider.find({
    isAvailable: true,
    _id: { $nin: rejectedIds },
  }).select('_id name');

  const customerName = pickup.user?.name || 'Customer';
  const metadata = {
    pickupId: pickup._id.toString(),
    scrapType: pickup.scrapType,
    quantity: pickup.quantity,
    address: pickup.address,
    preferredDate: pickup.preferredDate,
    preferredTime: pickup.preferredTime,
    customerName,
    status: pickup.status,
  };

  await Promise.all(
    eligibleRiders.map(async (rider) => {
      await createNotification({
        recipientId: rider._id,
        recipientRole: 'rider',
        type: 'NEW_PICKUP_REQUEST',
        title: 'New Pickup Request',
        message: `${customerName} requested a ${pickup.scrapType} pickup (${pickup.quantity}) at ${pickup.address}`,
        pickupId: pickup._id,
        metadata,
        dedupe: true,
      });

      emitToRider(rider._id, 'pickup:new_request', pickup);
    })
  );

  return eligibleRiders.length;
};

const markPickupRequestNotificationsHandled = async (pickupId, handledByRiderId = null) => {
  const query = {
    recipientRole: 'rider',
    type: 'NEW_PICKUP_REQUEST',
    pickup: pickupId,
    isRead: false,
  };
  if (handledByRiderId) {
    query.recipientId = { $ne: handledByRiderId };
  }

  const affected = await Notification.find(query).select('recipientId');
  if (affected.length === 0) return;

  await Notification.updateMany(query, {
    $set: { isRead: true, readAt: new Date() },
  });

  const uniqueRiderIds = [...new Set(affected.map((n) => n.recipientId.toString()))];
  await Promise.all(
    uniqueRiderIds.map(async (rid) => {
      const unreadCount = await getUnreadCount(rid, 'rider');
      emitToRider(rid, 'notification:read', { pickupId: pickupId.toString(), unreadCount });
    })
  );
};

module.exports = {
  getUnreadCount,
  createNotification,
  notifyEligibleRidersForPickup,
  markPickupRequestNotificationsHandled,
};
