const mongoose = require('mongoose');

const savedAddressSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true },
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    version: { type: Number, default: 0 },
    disabled: { type: Boolean, default: false },
    googleId: { type: String, select: false },
    resetHash: { type: String, select: false },
    resetUntil: { type: Date, select: false },
    email: { type: String, required: true, unique: true },
    phone: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    isEmailVerified: { type: Boolean, default: false },
    isPhoneVerified: { type: Boolean, default: false },
    walletBalance: { type: Number, default: 0 },
    rewardPoints: { type: Number, default: 0 },
    savedAddresses: { type: [savedAddressSchema], default: [] },
  },
  {
    timestamps: true,
  },
);

module.exports = mongoose.model('User', userSchema);
