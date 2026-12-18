import React, { useState } from 'react';
import { useUserSocket } from '../../../components/context/UserSocketContext';
import { getStatusMeta, normalizeStatus } from '../../../config/api';
import PickupStatusTracker from '../../../components/PickupStatusTracker/PickupStatusTracker';
import './History.css';

const IN_PROGRESS_GROUP = [
  'ACCEPTED',
  'ARRIVING',
  'ARRIVED',
  'PICKUP_IN_PROGRESS',
  'COLLECTED',
  'DELIVERED_TO_RECYCLING_CENTER',
];
const CANCELLABLE = ['PENDING', 'ACCEPTED', 'ARRIVING', 'ARRIVED'];

const History = () => {
  const { pickups, selectedPickupId, setSelectedPickupId, addToast, cancelPickup } =
    useUserSocket();
  const [filter, setFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cancellingId, setCancellingId] = useState(null);

  const filteredPickups = pickups.filter((pickup) => {
    const status = normalizeStatus(pickup.status);
    const matchesFilter =
      filter === 'all' ||
      (filter === 'active' && IN_PROGRESS_GROUP.includes(status)) ||
      (filter === 'pending' && status === 'PENDING') ||
      (filter === 'completed' && status === 'COMPLETED') ||
      (filter === 'cancelled' && ['CANCELLED', 'EXPIRED', 'REJECTED'].includes(status));

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      pickup._id.toLowerCase().includes(q) ||
      (pickup.scrapType || '').toLowerCase().includes(q) ||
      (pickup.address || '').toLowerCase().includes(q) ||
      status.toLowerCase().includes(q);

    return matchesFilter && matchesSearch;
  });

  const handleCancel = async (pickupId) => {
    try {
      setCancellingId(pickupId);
      await cancelPickup(pickupId);
    } catch (err) {
      addToast({ type: 'error', title: 'Cannot cancel pickup', message: err.message });
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="history-container">
      <div className="history-header">
        <h2>Pickup History & Tracking</h2>
        <div className="search-bar">
          <i className="fas fa-search" />
          <input
            type="text"
            placeholder="Search by ID, category, or address..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="history-tabs">
        {[
          { key: 'all', label: `All (${pickups.length})` },
          { key: 'pending', label: 'Pending' },
          { key: 'active', label: 'In Progress' },
          { key: 'completed', label: 'Completed' },
          { key: 'cancelled', label: 'Cancelled' },
        ].map((t) => (
          <button
            key={t.key}
            className={`tab-button ${filter === t.key ? 'active' : ''}`}
            onClick={() => setFilter(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filteredPickups.length === 0 ? (
        <div className="no-history">
          <i className="fas fa-inbox" />
          <p>No pickup requests match this filter</p>
        </div>
      ) : (
        <div className="history-list">
          {filteredPickups.map((pickup) => {
            const status = normalizeStatus(pickup.status);
            const meta = getStatusMeta(status);
            const isHighlighted = selectedPickupId === pickup._id;

            return (
              <div
                key={pickup._id}
                className={`history-item ${isHighlighted ? 'is-highlighted' : ''}`}
                onClick={() => isHighlighted && setSelectedPickupId(null)}
              >
                <div className="history-item-header">
                  <div>
                    <span className="pickup-id-tag">#{pickup._id.slice(-6).toUpperCase()}</span>
                    <div className="pickup-type">
                      <i className="fas fa-recycle" />
                      {pickup.scrapType}
                    </div>
                  </div>
                  <span className={`eco-status-pill eco-status-pill--${meta.color}`}>
                    <i className={`fas ${meta.icon}`} />
                    {meta.label}
                  </span>
                </div>

                <PickupStatusTracker status={status} />

                <div className="history-item-details">
                  <div className="detail-group">
                    <i className="fas fa-map-marker-alt" />
                    <span>{pickup.address}</span>
                  </div>
                  <div className="detail-group">
                    <i className="fas fa-calendar" />
                    <span>
                      {new Date(pickup.preferredDate).toLocaleDateString()} • {pickup.preferredTime}
                    </span>
                  </div>
                  <div className="detail-group">
                    <i className="fas fa-weight" />
                    <span>
                      Est: {pickup.quantity}
                      {pickup.actualWeight ? ` • Actual: ${pickup.actualWeight} kg` : ''}
                    </span>
                  </div>
                  {pickup.rider && (
                    <div className="detail-group rider-info">
                      <i className="fas fa-user-check" />
                      <span>
                        Rider: {pickup.rider.name} ({pickup.rider.phone})
                      </span>
                    </div>
                  )}
                  {status === 'COMPLETED' && (
                    <div className="detail-group payout-info">
                      <i className="fas fa-rupee-sign" />
                      <span>
                        Earned: ₹{pickup.amount || 0} • {pickup.rewardPoints || 0} pts
                      </span>
                    </div>
                  )}
                </div>

                {pickup.statusHistory && pickup.statusHistory.length > 0 && (
                  <details className="status-timeline-details">
                    <summary>Status Timeline ({pickup.statusHistory.length} updates)</summary>
                    <ul className="status-timeline-list">
                      {pickup.statusHistory.map((h, i) => (
                        <li key={i}>
                          <strong>{normalizeStatus(h.status).replace(/_/g, ' ')}</strong>
                          <span>{new Date(h.timestamp).toLocaleString()}</span>
                          {h.note && <em> — {h.note}</em>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                {CANCELLABLE.includes(status) && (
                  <div className="history-item-actions">
                    <button
                      type="button"
                      className="cancel-pickup-btn"
                      disabled={cancellingId === pickup._id}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCancel(pickup._id);
                      }}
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
  );
};

export default History;
