const PICKUP_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'ARRIVING',
  'ARRIVED',
  'PICKUP_IN_PROGRESS',
  'COLLECTED',
  'DELIVERED_TO_RECYCLING_CENTER',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
];

const ACTIVE_PICKUP_STATUSES = [
  'ACCEPTED',
  'ARRIVING',
  'ARRIVED',
  'PICKUP_IN_PROGRESS',
  'COLLECTED',
  'DELIVERED_TO_RECYCLING_CENTER',
];

const VALID_TRANSITIONS = {
  PENDING: ['ACCEPTED', 'CANCELLED', 'EXPIRED'],
  ACCEPTED: ['ARRIVING', 'CANCELLED'],
  ARRIVING: ['ARRIVED', 'CANCELLED'],
  ARRIVED: ['PICKUP_IN_PROGRESS', 'CANCELLED'],
  PICKUP_IN_PROGRESS: ['COLLECTED', 'CANCELLED'],
  COLLECTED: ['DELIVERED_TO_RECYCLING_CENTER'],
  DELIVERED_TO_RECYCLING_CENTER: ['COMPLETED'],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
};

// Rate per kg in INR by scrap category
const SCRAP_RATES_PER_KG = {
  paper: 14,
  plastic: 18,
  metal: 35,
  electronics: 45,
  glass: 8,
  textiles: 12,
  rubber: 15,
  wood: 10,
  mixed: 12,
};

const normalizeStatus = (status) => {
  if (!status) return 'PENDING';
  const upper = String(status).toUpperCase();
  if (upper === 'DECLINED') return 'REJECTED';
  return upper;
};

const canTransition = (fromStatus, toStatus) => {
  const from = normalizeStatus(fromStatus);
  const to = normalizeStatus(toStatus);
  return (VALID_TRANSITIONS[from] || []).includes(to);
};

const calculateValuationAndRewards = (scrapType, actualWeight) => {
  const weight = Number(actualWeight) || 0;
  const categoryKey = String(scrapType || 'mixed').toLowerCase();
  const ratePerKg = SCRAP_RATES_PER_KG[categoryKey] || SCRAP_RATES_PER_KG.mixed;
  const customerAmount = Math.round(weight * ratePerKg * 100) / 100;
  const riderFee = Math.max(20, Math.round(weight * 3));
  const basePoints = Math.floor(weight * 10);
  const bonusPoints = Math.floor(weight / 10) * 50;
  const totalPoints = basePoints + bonusPoints;

  return {
    ratePerKg,
    customerAmount,
    riderFee,
    basePoints,
    bonusPoints,
    totalPoints,
    breakdown: {
      perKgPoints: `${weight} kg × 10 points = ${basePoints} points`,
      tenKgBonus:
        weight >= 10
          ? `${Math.floor(weight / 10)} × 50 bonus points = ${bonusPoints} points`
          : 'No bonus (less than 10kg)',
    },
  };
};

module.exports = {
  PICKUP_STATUSES,
  ACTIVE_PICKUP_STATUSES,
  VALID_TRANSITIONS,
  SCRAP_RATES_PER_KG,
  normalizeStatus,
  canTransition,
  calculateValuationAndRewards,
};
