import React, { useState } from 'react';
import { usePickup } from '../../components/context/PickupContext';
import { RIDER_NEXT_STATUS, getStatusMeta, normalizeStatus } from '../../config/api';
import PickupStatusTracker from '../../components/PickupStatusTracker/PickupStatusTracker';
import './RiderOrders.css';

const ACTIVE_LIST = [
  'ACCEPTED',
  'ARRIVING',
  'ARRIVED',
  'PICKUP_IN_PROGRESS',
  'COLLECTED',
  'DELIVERED_TO_RECYCLING_CENTER',
];

const RiderOrders = () => {
  const [activeTab, setActiveTab] = useState('live');
  const {
    livePickups,
    orders,
    processingPickupId,
    handleAcceptPickup,
    handleDeclinePickup,
    updatePickupStatus,
    setSelectedPickup,
    setShowCompletionModal,
  } = usePickup();

  const activeOrders = orders.filter((o) => ACTIVE_LIST.includes(normalizeStatus(o.status)));
  const completedOrders = orders.filter((o) => normalizeStatus(o.status) === 'COMPLETED');
  const cancelledOrders = orders.filter((o) =>
    ['CANCELLED', 'EXPIRED', 'REJECTED'].includes(normalizeStatus(o.status)),
  );

  const displayedOrders =
    activeTab === 'assigned'
      ? activeOrders
      : activeTab === 'completed'
        ? completedOrders
        : cancelledOrders;

  const handleLifecycleAdvance = async (order) => {
    const status = normalizeStatus(order.status);
    const nextInfo = RIDER_NEXT_STATUS[status];
    if (!nextInfo) return;
    if (nextInfo.next === 'COMPLETED') {
      setSelectedPickup(order);
      setShowCompletionModal(true);
      return;
    }
    const pickupId = order.pickup?._id || order.pickup;
    await updatePickupStatus(pickupId, nextInfo.next);
  };

  return (
    <div className="rider-orders">
      <div className="orders-header">
        <h2>Pickups & Order History</h2>
        <div className="order-tabs">
          <button
            className={`tab-button ${activeTab === 'live' ? 'active' : ''}`}
            onClick={() => setActiveTab('live')}
          >
            Incoming ({livePickups.length})
          </button>
          <button
            className={`tab-button ${activeTab === 'assigned' ? 'active' : ''}`}
            onClick={() => setActiveTab('assigned')}
          >
            Active ({activeOrders.length})
          </button>
          <button
            className={`tab-button ${activeTab === 'completed' ? 'active' : ''}`}
            onClick={() => setActiveTab('completed')}
          >
            Completed ({completedOrders.length})
          </button>
          <button
            className={`tab-button ${activeTab === 'cancelled' ? 'active' : ''}`}
            onClick={() => setActiveTab('cancelled')}
          >
            Cancelled ({cancelledOrders.length})
          </button>
        </div>
      </div>

      <div className="orders-list">
        {activeTab === 'live' ? (
          livePickups.length > 0 ? (
            livePickups.map((pickup) => {
              const busy = processingPickupId === pickup._id;
              return (
                <div key={pickup._id} className="order-card">
                  <div className="order-header">
                    <div className="order-type">
                      <i className="fas fa-recycle" />
                      <span>{pickup.scrapType}</span>
                    </div>
                    <span className="eco-status-pill eco-status-pill--amber">
                      <i className="fas fa-clock" /> Pending
                    </span>
                  </div>

                  <div className="order-details">
                    <div className="detail-item">
                      <i className="fas fa-user" />
                      <span>Customer: {pickup.user?.name || 'Customer'}</span>
                    </div>
                    <div className="detail-item">
                      <i className="fas fa-map-marker-alt" />
                      <span>{pickup.address}</span>
                    </div>
                    <div className="detail-item">
                      <i className="fas fa-calendar" />
                      <span>
                        {new Date(pickup.preferredDate).toLocaleDateString()} •{' '}
                        {pickup.preferredTime}
                      </span>
                    </div>
                    <div className="detail-item">
                      <i className="fas fa-weight" />
                      <span>Estimated: {pickup.quantity}</span>
                    </div>
                  </div>

                  <div className="order-actions">
                    <button
                      className="accept-btn"
                      disabled={busy}
                      onClick={async () => {
                        if (await handleAcceptPickup(pickup._id)) setActiveTab('assigned');
                      }}
                    >
                      <i className="fas fa-check" /> Accept
                    </button>
                    <button
                      className="cancel-btn"
                      disabled={busy}
                      onClick={() => handleDeclinePickup(pickup._id)}
                    >
                      <i className="fas fa-times" /> Reject
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="no-orders-message">
              <i className="fas fa-inbox" />
              <p>No incoming pickup requests right now</p>
            </div>
          )
        ) : displayedOrders.length > 0 ? (
          displayedOrders.map((order) => {
            const status = normalizeStatus(order.status);
            const meta = getStatusMeta(status);
            const nextAction = RIDER_NEXT_STATUS[status];
            const pickupId = order.pickup?._id || order.pickup;
            const busy = processingPickupId === pickupId;

            return (
              <div key={order._id} className="order-card">
                <div className="order-header">
                  <div className="order-type">
                    <i className="fas fa-recycle" />
                    <span>
                      #{order._id.slice(-6).toUpperCase()} • {order.scrapType}
                    </span>
                  </div>
                  <span className={`eco-status-pill eco-status-pill--${meta.color}`}>
                    <i className={`fas ${meta.icon}`} />
                    {meta.label}
                  </span>
                </div>

                <PickupStatusTracker status={status} />

                <div className="order-details">
                  <div className="detail-item">
                    <i className="fas fa-user" />
                    <span>
                      {order.user?.name || 'Customer'} ({order.user?.phone || 'N/A'})
                    </span>
                  </div>
                  <div className="detail-item">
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
                  <div className="detail-item">
                    <i className="fas fa-calendar" />
                    <span>
                      {new Date(order.preferredDate).toLocaleDateString()} • {order.preferredTime}
                    </span>
                  </div>
                  <div className="detail-item">
                    <i className="fas fa-weight" />
                    <span>
                      Est: {order.quantity}
                      {order.actualWeight ? ` • Actual: ${order.actualWeight} kg` : ''}
                    </span>
                  </div>
                </div>

                {nextAction && (
                  <div className="order-actions">
                    <button
                      className="complete-btn"
                      disabled={busy}
                      onClick={() => handleLifecycleAdvance(order)}
                    >
                      <i className={`fas ${nextAction.icon}`} /> {nextAction.label}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="no-orders-message">
            <i className="fas fa-inbox" />
            <p>No orders in this category</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default RiderOrders;
