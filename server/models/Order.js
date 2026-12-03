const mongoose = require('mongoose');
const { PICKUP_STATUSES } = require('../utils/pickupLifecycle');

const orderSchema = new mongoose.Schema(
  {
    pickup: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pickup',
      required: true,
      unique: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    rider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Rider',
      required: true,
    },
    status: {
      type: String,
      enum: [
        ...PICKUP_STATUSES,
        'accepted',
        'in_progress',
        'completed',
        'cancelled',
      ],
      default: 'ACCEPTED',
    },
    scrapType: String,
    quantity: String,
    address: String,
    preferredDate: String,
    preferredTime: String,
    notes: String,
    actualWeight: {
      type: Number,
      default: null,
    },
    amount: {
      type: Number,
      default: 0,
    },
    riderFee: {
      type: Number,
      default: 0,
    },
    rewardPoints: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ rider: 1, createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);
