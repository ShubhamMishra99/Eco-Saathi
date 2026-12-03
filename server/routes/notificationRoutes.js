const express = require('express');
const router = express.Router();
const { protectAny } = require('../middleware/userMiddleware');
const notificationController = require('../controllers/notificationController');

router.use(protectAny);
router.get('/', notificationController.getNotifications);
router.patch('/read-all', notificationController.markAllAsRead);
router.patch('/:id/read', notificationController.markAsRead);

module.exports = router;
