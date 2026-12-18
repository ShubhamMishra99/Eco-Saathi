const Notification = require('../models/Notification');
const { getUnreadCount } = require('../services/notificationService');
const { emitToUser, emitToRider } = require('../socket/socketManager');

const emitReadEvent = (actor, payload) => {
  if (actor.role === 'user') {
    emitToUser(actor.id, 'notification:read', payload);
  } else {
    emitToRider(actor.id, 'notification:read', payload);
  }
};

exports.getNotifications = async (req, res) => {
  try {
    const { id, role } = req.actor;
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipientId: id, recipientRole: role })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate({
          path: 'pickup',
          select:
            '_id status scrapType quantity address preferredDate preferredTime actualWeight amount rewardPoints rider',
          ...(role === 'user'
            ? { populate: { path: 'rider', select: 'name phone vehicleNumber vehicleType' } }
            : {}),
        }),
      getUnreadCount(id, role),
    ]);

    res.json({ notifications, unreadCount });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ message: 'Failed to fetch notifications' });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const { id, role } = req.actor;
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: id, recipientRole: role },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true },
    );

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    const unreadCount = await getUnreadCount(id, role);
    emitReadEvent(req.actor, { notificationId: notification._id.toString(), unreadCount });

    res.json({ notification, unreadCount });
  } catch (error) {
    console.error('Error marking notification as read:', error);
    res.status(500).json({ message: 'Failed to mark notification as read' });
  }
};

exports.markAllAsRead = async (req, res) => {
  try {
    const { id, role } = req.actor;
    await Notification.updateMany(
      { recipientId: id, recipientRole: role, isRead: false },
      { $set: { isRead: true, readAt: new Date() } },
    );

    emitReadEvent(req.actor, { all: true, unreadCount: 0 });
    res.json({ unreadCount: 0 });
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    res.status(500).json({ message: 'Failed to mark all notifications as read' });
  }
};
