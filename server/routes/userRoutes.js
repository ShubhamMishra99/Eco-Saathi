const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { protectUser } = require('../middleware/userMiddleware');

require('./accounts').accounts(router, 'user');
router.post('/signup', userController.signup);
router.post('/login', userController.login);

// Protected routes
router.use(protectUser);
router.post('/schedule-pickup', userController.schedulePickup);
router.get('/pickups', userController.getPickups);
router.put('/pickups/:id/cancel', userController.cancelPickup);
router.get('/statistics', userController.getStatistics);

// Address routes
router.get('/addresses', userController.getAddresses);
router.post('/addresses', userController.addAddress);
router.delete('/addresses/:addressId', userController.deleteAddress);

// Profile routes
router.get('/profile', userController.getProfile);
router.put('/profile', userController.updateProfile);
router.put('/change-password', userController.changePassword);

module.exports = router;
