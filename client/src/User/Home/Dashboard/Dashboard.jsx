import React, { useState } from 'react';
import { useUserSocket } from '../../../components/context/UserSocketContext';
import { getStatusMeta, normalizeStatus } from '../../../config/api';
import PickupStatusTracker from '../../../components/PickupStatusTracker/PickupStatusTracker';
import './Dashboard.css';

const ACTIVE_OR_PENDING = [
  'PENDING',
  'ACCEPTED',
  'ARRIVING',
  'ARRIVED',
  'PICKUP_IN_PROGRESS',
  'COLLECTED',
  'DELIVERED_TO_RECYCLING_CENTER',
];

const CANCELLABLE = ['PENDING', 'ACCEPTED', 'ARRIVING', 'ARRIVED'];

const Dashboard = ({ setActiveTab }) => {
  const { pickups, statistics, cancelPickup, isConnected } = useUserSocket();
  const [cancellingId, setCancellingId] = useState(null);
  const [error, setError] = useState(null);

  const userInfo = (() => {
    try {
      return JSON.parse(localStorage.getItem('userInfo') || '{}');
    } catch {
      return {};
    }
  })();

  const activePickups = pickups.filter((p) =>
    ACTIVE_OR_PENDING.includes(normalizeStatus(p.status)),
  );

  const handleCancel = async (pickupId) => {
    try {
      setCancellingId(pickupId);
      setError(null);
      await cancelPickup(pickupId);
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="dashboard-content">
      {/* Hero Banner with Primary CTA */}
      <div className="welcome-section eco-hero-card">
        <div>
          <div className="eco-live-indicator">
            <span className={`live-dot ${isConnected ? 'online' : 'offline'}`} />
            {isConnected ? 'Live Tracking Connected' : 'Connecting...'}
          </div>
          <h2>Welcome back, {userInfo.name || 'Eco-Warrior'}!</h2>
          <p>Schedule a collection and earn wallet credit for your recyclables.</p>
        </div>
        <div className="quick-actions">
          <button
            className="action-button primary eco-schedule-cta"
            onClick={() => setActiveTab('request')}
          >
            <i className="fas fa-truck" />
            Schedule Pickup
          </button>
          <button className="action-button secondary" onClick={() => setActiveTab('prices')}>
            <i className="fas fa-tags" />
            View Scrap Rates
          </button>
        </div>
      </div>

      {/* Stats Grid */}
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
            <i className="fas fa-clock" />
          </div>
          <div className="stat-content">
            <h3>Active / Pending</h3>
            <p className="stat-value">{activePickups.length}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">
            <i className="fas fa-check-circle" />
          </div>
          <div className="stat-content">
            <h3>Completed</h3>
            <p className="stat-value">{statistics.completed}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">
            <i className="fas fa-wallet" />
          </div>
          <div className="stat-content">
            <h3>Wallet Balance</h3>
            <p className="stat-value">₹{(statistics.walletBalance || 0).toFixed(0)}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">
            <i className="fas fa-leaf" />
          </div>
          <div className="stat-content">
            <h3>Reward Points</h3>
            <p className="stat-value">{statistics.rewardPoints}</p>
          </div>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {/* Live Active Pickup Tracking Section */}
      <div className="active-tracking-section">
        <div className="section-header">
          <h3>
            <i className="fas fa-satellite-dish" /> Live Pickup Tracking
          </h3>
          <button className="link-btn" onClick={() => setActiveTab('history')}>
            View All History <i className="fas fa-arrow-right" />
          </button>
        </div>

        {activePickups.length === 0 ? (
          <div className="empty-tracking-card">
            <i className="fas fa-recycle" />
            <h4>No active pickups right now</h4>
            <p>Schedule a doorstep pickup and track your rider in real time.</p>
            <button className="action-button primary" onClick={() => setActiveTab('request')}>
              Schedule Your Next Pickup
            </button>
          </div>
        ) : (
          <div className="active-pickups-list">
            {activePickups.map((pickup) => {
              const status = normalizeStatus(pickup.status);
              const meta = getStatusMeta(status);
              const canCancel = CANCELLABLE.includes(status);

              return (
                <div key={pickup._id} className="live-track-card">
                  <div className="live-track-card__top">
                    <div>
                      <span className="pickup-id-tag">
                        ID #{pickup._id.slice(-6).toUpperCase()}
                      </span>
                      <h4>
                        {pickup.scrapType} • {pickup.quantity}
                      </h4>
                    </div>
                    <span className={`eco-status-pill eco-status-pill--${meta.color}`}>
                      <i className={`fas ${meta.icon}`} />
                      {meta.label}
                    </span>
                  </div>

                  <PickupStatusTracker status={status} />

                  <div className="live-track-card__meta">
                    <div>
                      <i className="fas fa-map-marker-alt" />
                      <span>{pickup.address}</span>
                    </div>
                    <div>
                      <i className="fas fa-calendar" />
                      <span>
                        {new Date(pickup.preferredDate).toLocaleDateString()} •{' '}
                        {pickup.preferredTime}
                      </span>
                    </div>
                    {pickup.estimatedPickupTime && (
                      <div>
                        <i className="fas fa-clock" />
                        <span>Est. Pickup: {pickup.estimatedPickupTime}</span>
                      </div>
                    )}
                    {pickup.rider ? (
                      <div className="assigned-rider-chip">
                        <i className="fas fa-id-badge" />
                        <span>
                          Rider: <strong>{pickup.rider.name}</strong> ({pickup.rider.phone})
                          {pickup.rider.vehicleNumber ? ` • ${pickup.rider.vehicleNumber}` : ''}
                        </span>
                      </div>
                    ) : (
                      <div className="searching-rider-chip">
                        <i className="fas fa-spinner fa-spin" />
                        <span>Notifying nearby available riders...</span>
                      </div>
                    )}
                  </div>

                  {canCancel && (
                    <div className="live-track-card__actions">
                      <button
                        type="button"
                        className="cancel-pickup-btn"
                        disabled={cancellingId === pickup._id}
                        onClick={() => handleCancel(pickup._id)}
                      >
                        <i className="fas fa-times-circle" />
                        {cancellingId === pickup._id ? 'Cancelling...' : 'Cancel Pickup'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Info Section */}
      <div className="about-section">
        <div className="about-grid">
          <div className="about-card">
            <div className="about-icon">
              <i className="fas fa-leaf" />
            </div>
            <h3>Our Mission</h3>
            <p>
              Creating a sustainable ecosystem where recyclable waste is collected at your doorstep
              and routed directly to authorized recycling centers.
            </p>
          </div>
          <div className="about-card">
            <div className="about-icon">
              <i className="fas fa-handshake" />
            </div>
            <h3>How It Works</h3>
            <p>
              Schedule a pickup in seconds, get matched with an available Eco-Saathi rider, track
              every step live, and earn cash + reward points.
            </p>
          </div>
          <div className="about-card">
            <div className="about-icon">
              <i className="fas fa-award" />
            </div>
            <h3>Instant Valuation</h3>
            <p>
              Transparent per-kg rates for paper, plastic, metal, electronics, and more—credited
              directly upon recycling center delivery.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
