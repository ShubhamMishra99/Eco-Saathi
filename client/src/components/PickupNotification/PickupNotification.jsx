import React from 'react';
import { usePickup } from '../context/PickupContext';
import './PickupNotification.css';

const PickupNotification = () => {
  const {
    showNotificationModal,
    setShowNotificationModal,
    currentPickup,
    handleAcceptPickup,
    handleDeclinePickup,
    isLoading,
    error,
  } = usePickup();

  if (!showNotificationModal || !currentPickup) return null;

  return (
    <div className="incoming-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Incoming Pickup Request">
      <div className="notification-content">
        <div className="notification-badge-row">
          <span className="live-pulse-pill">
            <span className="pulse-dot" /> Live Request
          </span>
          {currentPickup.createdAt && (
            <span className="req-time">
              {new Date(currentPickup.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>
        <h3>New Pickup Request!</h3>
        <div className="pickup-details">
          <div className="detail-item">
            <i className="fas fa-user" />
            <span>Customer: {currentPickup.user?.name || 'Eco-Saathi User'}</span>
          </div>
          <div className="detail-item">
            <i className="fas fa-map-marker-alt" />
            <span>Location: {currentPickup.address}</span>
          </div>
          <div className="detail-item">
            <i className="fas fa-recycle" />
            <span>Category: {currentPickup.scrapType}</span>
          </div>
          <div className="detail-item">
            <i className="fas fa-weight" />
            <span>Est. Quantity: {currentPickup.quantity}</span>
          </div>
          <div className="detail-item">
            <i className="fas fa-calendar" />
            <span>
              Scheduled:{' '}
              {currentPickup.preferredDate
                ? new Date(currentPickup.preferredDate).toLocaleDateString()
                : 'Today'}{' '}
              • {currentPickup.preferredTime}
            </span>
          </div>
          {currentPickup.notes && (
            <div className="detail-item">
              <i className="fas fa-sticky-note" />
              <span>Notes: {currentPickup.notes}</span>
            </div>
          )}
        </div>

        {error && (
          <div className="error-message">
            <i className="fas fa-exclamation-circle" />
            <span>{error}</span>
          </div>
        )}

        <div className="notification-actions">
          <button
            type="button"
            className="accept-btn"
            onClick={() => handleAcceptPickup(currentPickup._id)}
            disabled={isLoading}
          >
            <i className={`fas ${isLoading ? 'fa-spinner fa-spin' : 'fa-check'}`} />
            Accept
          </button>
          <button
            type="button"
            className="decline-btn"
            onClick={() => handleDeclinePickup(currentPickup._id)}
            disabled={isLoading}
          >
            <i className="fas fa-times" />
            Reject
          </button>
          <button
            type="button"
            className="later-btn"
            onClick={() => setShowNotificationModal(false)}
            disabled={isLoading}
          >
            <i className="fas fa-clock" />
            Keep in Queue
          </button>
        </div>
      </div>
    </div>
  );
};

export default PickupNotification;
