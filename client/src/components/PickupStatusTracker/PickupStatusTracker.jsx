import React from 'react';
import { LIFECYCLE_STEPS, STATUS_CONFIG, normalizeStatus } from '../../config/api';
import './PickupStatusTracker.css';

const SHORT_LABELS = {
  PENDING: 'Requested',
  ACCEPTED: 'Accepted',
  ARRIVING: 'Arriving',
  ARRIVED: 'Arrived',
  PICKUP_IN_PROGRESS: 'Loading',
  COLLECTED: 'Collected',
  DELIVERED_TO_RECYCLING_CENTER: 'At Center',
  COMPLETED: 'Completed',
};

const PickupStatusTracker = ({ status }) => {
  const normalized = normalizeStatus(status);
  const currentMeta = STATUS_CONFIG[normalized] || STATUS_CONFIG.PENDING;

  if (currentMeta.step === -1) {
    return (
      <div className="tracker-terminal">
        <span className={`eco-status-pill eco-status-pill--${currentMeta.color}`}>
          <i className={`fas ${currentMeta.icon}`} />
          {currentMeta.label}
        </span>
      </div>
    );
  }

  return (
    <div className="pickup-stepper" role="progressbar" aria-valuenow={currentMeta.step} aria-valuemax={7}>
      {LIFECYCLE_STEPS.map((stepKey, idx) => {
        const isDone = idx < currentMeta.step;
        const isCurrent = idx === currentMeta.step;
        const meta = STATUS_CONFIG[stepKey];

        return (
          <div
            key={stepKey}
            className={`stepper-node ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
          >
            <div className="stepper-dot">
              <i className={`fas ${isDone ? 'fa-check' : meta.icon}`} />
            </div>
            <span className="stepper-label">{SHORT_LABELS[stepKey]}</span>
            {idx < LIFECYCLE_STEPS.length - 1 && (
              <div className={`stepper-line ${isDone ? 'is-done' : ''}`} />
            )}
          </div>
        );
      })}
    </div>
  );
};

export default PickupStatusTracker;
