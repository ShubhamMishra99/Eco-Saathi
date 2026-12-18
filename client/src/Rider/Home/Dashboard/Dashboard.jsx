import React, { useState } from 'react';
import { usePickup } from '../../../components/context/PickupContext';
import { RIDER_NEXT_STATUS, getStatusMeta, normalizeStatus } from '../../../config/api';
import PickupStatusTracker from '../../../components/PickupStatusTracker/PickupStatusTracker';
import './Dashboard.css';

const ACTIVE_LIST = [
  'ACCEPTED',
  'ARRIVING',
  'ARRIVED',
  'PICKUP_IN_PROGRESS',
  'COLLECTED',
  'DELIVERED_TO_RECYCLING_CENTER',
];

const Dashboard = () => {
  const {
    livePickups,
    orders,
    statistics,
    isAvailable,
    toggleAvailability,
    handleAcceptPickup,
    handleDeclinePickup,
    updatePickupStatus,
    handleCompletePickup,
    isLoading,
    processingPickupId,
    error,
    setError,
    showCompletionModal,
    setShowCompletionModal,
    selectedPickup,
    setSelectedPickup,
    isConnected,
  } = usePickup();

  const [completionData, setCompletionData] = useState({
    actualQuantity: '',
    notes: '',
  });

  const activeOrders = orders.filter((o) => ACTIVE_LIST.includes(normalizeStatus(o.status)));
  const completedOrders = orders.filter((o) => normalizeStatus(o.status) === 'COMPLETED');

  const handleOpenCompleteModal = (order) => {
    setSelectedPickup(order);
    setCompletionData({ actualQuantity: '', notes: '' });
    setError(null);
    setShowCompletionModal(true);
  };

  const handleCompletionSubmit = async (e) => {
    e.preventDefault();
    const weight = parseFloat(completionData.actualQuantity);
    if (isNaN(weight) || weight <= 0) {
      setError('Please enter a valid positive weight in kg');
      return;
    }
    await handleCompletePickup(selectedPickup, {
      actualQuantity: weight,
      notes: completionData.notes,
    });
  };

  const handleLifecycleAdvance = async (order) => {
    const status = normalizeStatus(order.status);
    const nextInfo = RIDER_NEXT_STATUS[status];
    if (!nextInfo) return;

    if (nextInfo.next === 'COMPLETED') {
      handleOpenCompleteModal(order);
      return;
    }

    const pickupId = order.pickup?._id || order.pickup;
    await updatePickupStatus(pickupId, nextInfo.next);
  };

  return (
    <div className="dashboard-content">
      {/* Completion Modal */}
      {showCompletionModal && selectedPickup && (
        <div className="notification-modal-overlay">
          <div className="notification-modal">
            <div className="notification-header">
              <h3>✅ Complete & Settle Pickup</h3>
            </div>
            <div className="notification-body">
              <form onSubmit={handleCompletionSubmit}>
                <div className="pickup-details">
                  <p>
                    <strong>Category:</strong> {selectedPickup.scrapType}
                  </p>
                  <p>
                    <strong>Estimated Quantity:</strong> {selectedPickup.quantity}
                  </p>
                  <div className="form-group">
                    <label htmlFor="actualQuantity">Actual Collected Weight (kg) *</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      id="actualQuantity"
                      value={completionData.actualQuantity}
                      onChange={(e) =>
                        setCompletionData((prev) => ({
                          ...prev,
                          actualQuantity: e.target.value,
                        }))
                      }
                      placeholder="e.g., 12.5"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="completionNotes">Recycling Center Notes</label>
                    <textarea
                      id="completionNotes"
                      value={completionData.notes}
                      onChange={(e) =>
                        setCompletionData((prev) => ({
                          ...prev,
                          notes: e.target.value,
                        }))
                      }
                      rows={3}
                      placeholder="Optional delivery or material quality notes"
                    />
                  </div>
                </div>
                {error && <div className="error-message">{error}</div>}
                <div className="notification-actions">
                  <button
                    type="button"
                    className="decline-btn"
                    onClick={() => setShowCompletionModal(false)}
                    disabled={isLoading}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="accept-btn" disabled={isLoading}>
                    {isLoading ? 'Completing...' : 'Confirm Completion'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Availability & Connection Status Header */}
      <div className="status-card rider-hero-bar">
        <div>
          <div className="eco-live-indicator rider-conn-pill">
            <span className={`live-dot ${isConnected ? 'online' : 'offline'}`} />
            {isConnected ? 'Real-Time Dispatch Connected' : 'Reconnecting...'}
          </div>
          <h2>Rider Dispatch Console</h2>
        </div>
        <div className="status-item">
          <span className={`avail-text ${isAvailable ? 'is-on' : 'is-off'}`}>
            {isAvailable ? 'Online • Accepting Requests' : 'Offline • Paused'}
          </span>
          <label className="switch">
            <input
              type="checkbox"
              aria-label="Available for pickups"
              checked={isAvailable}
              onChange={toggleAvailability}
            />
            <span className="slider round" />
          </label>
        </div>
      </div>

      {/* Prominent Incoming Pickup Requests */}
      <section className="incoming-requests-section">
        <div className="section-header">
          <h2>
            <i className="fas fa-bell" /> Incoming Pickup Requests
            {livePickups.length > 0 && <span className="count-badge">{livePickups.length}</span>}
          </h2>
        </div>

        {livePickups.length === 0 ? (
          <div className="empty-incoming-card">
            <i className="fas fa-satellite-dish" />
            <p>
              {isAvailable
                ? 'No pending pickup requests right now. New requests will appear here instantly.'
                : 'You are currently offline. Toggle availability above to receive new requests.'}
            </p>
          </div>
        ) : (
          <div className="incoming-cards-grid">
            {livePickups.map((pickup) => {
              const busy = processingPickupId === pickup._id;
              return (
                <div key={pickup._id} className="incoming-request-card">
                  <div className="incoming-card__top">
                    <span className="eco-status-pill eco-status-pill--amber">
                      <i className="fas fa-clock" /> Pending Request
                    </span>
                    <span className="incoming-card__time">
                      {new Date(pickup.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <h3 className="incoming-card__title">
                    {pickup.scrapType} • {pickup.quantity}
                  </h3>

                  <div className="incoming-card__details">
                    <div>
                      <i className="fas fa-user" />
                      <span>{pickup.user?.name || 'Customer'}</span>
                    </div>
                    <div>
                      <i className="fas fa-map-marker-alt" />
                      <span>{pickup.address}</span>
                    </div>
                    <div>
                      <i className="fas fa-calendar-alt" />
                      <span>
                        {new Date(pickup.preferredDate).toLocaleDateString()} •{' '}
                        {pickup.preferredTime}
                      </span>
                    </div>
                    {pickup.notes && (
                      <div>
                        <i className="fas fa-sticky-note" />
                        <span>{pickup.notes}</span>
                      </div>
                    )}
                  </div>

                  <div className="incoming-card__actions">
                    <button
                      type="button"
                      className="accept-btn"
                      disabled={busy}
                      onClick={() => handleAcceptPickup(pickup._id)}
                    >
                      <i className={`fas ${busy ? 'fa-spinner fa-spin' : 'fa-check'}`} />
                      Accept
                    </button>
                    <button
                      type="button"
                      className="decline-btn"
                      disabled={busy}
                      onClick={() => handleDeclinePickup(pickup._id)}
                    >
                      <i className="fas fa-times" />
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Pickups with Lifecycle Stepper & Action Buttons */}
      <section className="active-orders-section">
        <div className="section-header">
          <h2>
            <i className="fas fa-truck-loading" /> Active Pickups ({activeOrders.length})
          </h2>
        </div>

        {activeOrders.length === 0 ? (
          <div className="no-orders">
            <i className="fas fa-box-open" />
            <p>No active pickups assigned. Accept an incoming request to get started.</p>
          </div>
        ) : (
          <div className="active-orders-grid">
            {activeOrders.map((order) => {
              const status = normalizeStatus(order.status);
              const meta = getStatusMeta(status);
              const nextAction = RIDER_NEXT_STATUS[status];
              const pickupId = order.pickup?._id || order.pickup;
              const busy = processingPickupId === pickupId;

              return (
                <div key={order._id} className="active-order-card">
                  <div className="active-order-card__top">
                    <div>
                      <span className="pickup-id-tag">
                        Order #{order._id.slice(-6).toUpperCase()}
                      </span>
                      <h3>
                        {order.scrapType} • {order.quantity}
                      </h3>
                    </div>
                    <span className={`eco-status-pill eco-status-pill--${meta.color}`}>
                      <i className={`fas ${meta.icon}`} />
                      {meta.label}
                    </span>
                  </div>

                  <PickupStatusTracker status={status} />

                  <div className="active-order-card__meta">
                    <div>
                      <i className="fas fa-user" />
                      <span>
                        {order.user?.name || 'Customer'} ({order.user?.phone || 'N/A'})
                      </span>
                    </div>
                    <div>
                      <i className="fas fa-map-marker-alt" />
                      <a
                        href={
                          'https://www.google.com/maps/dir/?api=1&destination=' +
                          encodeURIComponent(order.address)
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        {order.address} &middot; Directions
                      </a>
                    </div>
                    <div>
                      <i className="fas fa-calendar" />
                      <span>
                        {new Date(order.preferredDate).toLocaleDateString()} • {order.preferredTime}
                      </span>
                    </div>
                  </div>

                  {nextAction && (
                    <div className="active-order-card__actions">
                      <button
                        type="button"
                        className="lifecycle-advance-btn"
                        disabled={busy}
                        onClick={() => handleLifecycleAdvance(order)}
                      >
                        <i className={`fas ${busy ? 'fa-spinner fa-spin' : nextAction.icon}`} />
                        {nextAction.label}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Statistics & Earnings */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">
            <i className="fas fa-box" />
          </div>
          <div className="stat-content">
            <h3>Total Pickups</h3>
            <p className="stat-value">{statistics.totalPickups}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">
            <i className="fas fa-truck" />
          </div>
          <div className="stat-content">
            <h3>Active Pickups</h3>
            <p className="stat-value">{activeOrders.length}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">
            <i className="fas fa-check-circle" />
          </div>
          <div className="stat-content">
            <h3>Completed</h3>
            <p className="stat-value">{statistics.completedPickups}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">
            <i className="fas fa-star" />
          </div>
          <div className="stat-content">
            <h3>Reward Points</h3>
            <p className="stat-value">{statistics.rewardPoints}</p>
          </div>
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-card">
          <div className="card-icon">
            <i className="fas fa-rupee-sign" />
          </div>
          <div className="card-content">
            <h3>Today's Earnings</h3>
            <p className="amount">₹{(statistics.todayEarnings || 0).toFixed(2)}</p>
          </div>
        </div>
        <div className="dashboard-card">
          <div className="card-icon">
            <i className="fas fa-check-double" />
          </div>
          <div className="card-content">
            <h3>Completed Today</h3>
            <p className="count">{statistics.completedToday || 0}</p>
          </div>
        </div>
        <div className="dashboard-card">
          <div className="card-icon">
            <i className="fas fa-wallet" />
          </div>
          <div className="card-content">
            <h3>Total Earnings</h3>
            <p className="amount">₹{(statistics.totalEarnings || 0).toFixed(2)}</p>
          </div>
        </div>
      </div>

      {/* Recent Completed Pickups */}
      {completedOrders.length > 0 && (
        <div className="recent-orders">
          <div className="section-header">
            <h2>Recent Completed Pickups</h2>
          </div>
          <div className="recent-order-list">
            {completedOrders.slice(0, 5).map((order) => (
              <div key={order._id} className="recent-order-row">
                <div className="order-info">
                  <h3>
                    Order #{order._id.slice(-6).toUpperCase()} • {order.scrapType}
                  </h3>
                  <p className="order-address">{order.address}</p>
                  <p className="order-time">
                    Weight: {order.actualWeight || 0} kg •{' '}
                    {new Date(order.updatedAt || order.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="order-status">
                  <span className="eco-status-pill eco-status-pill--green">
                    <i className="fas fa-check-double" /> Completed
                  </span>
                  <p className="order-amount">Fee: ₹{(order.riderFee || 20).toFixed(2)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
