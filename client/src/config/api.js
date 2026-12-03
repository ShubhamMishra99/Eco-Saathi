// Keep local development configurable while preserving the deployed API when
// the hosting provider has not supplied VITE_API_URL during the build.
export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'https://eco-saathi-2.onrender.com';

export const STATUS_CONFIG = {
  PENDING: { label: 'Pending', color: 'amber', icon: 'fa-clock', step: 0 },
  ACCEPTED: { label: 'Accepted', color: 'blue', icon: 'fa-check-circle', step: 1 },
  ARRIVING: { label: 'Arriving', color: 'purple', icon: 'fa-truck', step: 2 },
  ARRIVED: { label: 'Arrived', color: 'purple', icon: 'fa-map-pin', step: 3 },
  PICKUP_IN_PROGRESS: { label: 'Pickup In Progress', color: 'purple', icon: 'fa-box-open', step: 4 },
  COLLECTED: { label: 'Collected', color: 'purple', icon: 'fa-check', step: 5 },
  DELIVERED_TO_RECYCLING_CENTER: { label: 'At Recycling Center', color: 'purple', icon: 'fa-recycle', step: 6 },
  COMPLETED: { label: 'Completed', color: 'green', icon: 'fa-check-double', step: 7 },
  REJECTED: { label: 'Rejected', color: 'red', icon: 'fa-ban', step: -1 },
  CANCELLED: { label: 'Cancelled', color: 'red', icon: 'fa-times-circle', step: -1 },
  EXPIRED: { label: 'Expired', color: 'red', icon: 'fa-hourglass-end', step: -1 },
};

export const LIFECYCLE_STEPS = [
  'PENDING',
  'ACCEPTED',
  'ARRIVING',
  'ARRIVED',
  'PICKUP_IN_PROGRESS',
  'COLLECTED',
  'DELIVERED_TO_RECYCLING_CENTER',
  'COMPLETED',
];

export const RIDER_NEXT_STATUS = {
  ACCEPTED: { next: 'ARRIVING', label: 'Start Heading to Pickup', icon: 'fa-route' },
  ARRIVING: { next: 'ARRIVED', label: 'Mark as Arrived', icon: 'fa-map-pin' },
  ARRIVED: { next: 'PICKUP_IN_PROGRESS', label: 'Start Pickup', icon: 'fa-box-open' },
  PICKUP_IN_PROGRESS: { next: 'COLLECTED', label: 'Mark Waste Collected', icon: 'fa-check' },
  COLLECTED: { next: 'DELIVERED_TO_RECYCLING_CENTER', label: 'Delivered to Recycling Center', icon: 'fa-recycle' },
  DELIVERED_TO_RECYCLING_CENTER: { next: 'COMPLETED', label: 'Complete & Settle Payment', icon: 'fa-check-double' },
};

export const normalizeStatus = (status) => {
  if (!status) return 'PENDING';
  const upper = status.toUpperCase();
  if (upper === 'DECLINED') return 'REJECTED';
  return upper;
};

export const getStatusMeta = (status) => {
  const key = normalizeStatus(status);
  return STATUS_CONFIG[key] || { label: key, color: 'amber', icon: 'fa-question-circle', step: 0 };
};
