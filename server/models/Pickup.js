const mongoose = require('mongoose');
const { PICKUP_STATUSES } = require('../utils/pickupLifecycle');

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    actorRole: {
      type: String,
      enum: ['user', 'rider', 'system'],
      default: 'system',
    },
    note: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const rejectedBySchema = new mongoose.Schema(
  {
    rider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Rider',
      required: true,
    },
    rejectedAt: {
      type: Date,
      default: Date.now,
    },
    reason: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const pickupSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    scrapType: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: String,
      required: true,
      trim: true,
    },
    preferredDate: {
      type: String,
      required: true,
    },
    preferredTime: {
      type: String,
      required: true,
    },
    notes: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: [
        ...PICKUP_STATUSES,
        'pending',
        'accepted',
        'declined',
        'completed',
        'cancelled',
      ],
      default: 'PENDING',
    },
    rider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Rider',
      default: null,
    },
    rejectedBy: {
      type: [rejectedBySchema],
      default: [],
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    estimatedPickupTime: {
      type: String,
      default: '30-45 mins after rider acceptance',
    },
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
    cancellationReason: {
      type: String,
      default: '',
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  },
  {
    timestamps: true,
  }
);

pickupSchema.index({ status: 1, createdAt: -1 });
pickupSchema.index({ user: 1, createdAt: -1 });
pickupSchema.index({ rider: 1, status: 1 });

module.exports = mongoose.model('Pickup', pickupSchema);
