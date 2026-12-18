import React, { useState, useRef, useEffect } from 'react';
import './NotificationInbox.css';

const formatTimeAgo = (dateStr) => {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

const getNotificationIcon = (type) => {
  switch (type) {
    case 'NEW_PICKUP_REQUEST':
      return 'fa-bell';
    case 'PICKUP_ACCEPTED':
      return 'fa-check-circle';
    case 'PICKUP_COMPLETED':
      return 'fa-award';
    case 'PICKUP_CANCELLED':
    case 'PICKUP_REJECTED':
      return 'fa-times-circle';
    default:
      return 'fa-truck';
  }
};

const NotificationInbox = ({
  notifications = [],
  unreadCount = 0,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleItemClick = async (notif) => {
    if (!notif.isRead && onMarkRead) {
      await onMarkRead(notif._id);
    }
    if (onSelectNotification) {
      onSelectNotification(notif);
    }
    setIsOpen(false);
  };

  return (
    <div className="notif-inbox" ref={wrapperRef}>
      <button
        type="button"
        className="notif-bell-btn"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label="Notifications"
        title="Notifications"
      >
        <i className="fas fa-bell" />
        {unreadCount > 0 && (
          <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>

      {isOpen && (
        <div className="notif-dropdown">
          <div className="notif-dropdown__header">
            <div className="notif-dropdown__title">
              <span>Notifications</span>
              {unreadCount > 0 && <span className="notif-pill">{unreadCount} unread</span>}
            </div>
            {unreadCount > 0 && (
              <button type="button" className="notif-mark-all" onClick={onMarkAllRead}>
                Mark all read
              </button>
            )}
            <button
              className="inbox-close"
              type="button"
              aria-label="Close notifications"
              onClick={() => setIsOpen(false)}
            >
              <i className="fas fa-times" />
            </button>
          </div>

          <div className="notif-dropdown__list">
            {notifications.length === 0 ? (
              <div className="notif-empty">
                <i className="fas fa-inbox" />
                <p>No notifications yet</p>
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n._id}
                  type="button"
                  className={`notif-item ${n.isRead ? 'is-read' : 'is-unread'}`}
                  onClick={() => handleItemClick(n)}
                >
                  <div className={`notif-item__icon type-${n.type}`}>
                    <i className={`fas ${getNotificationIcon(n.type)}`} />
                  </div>
                  <div className="notif-item__content">
                    <div className="notif-item__top">
                      <span className="notif-item__title">{n.title}</span>
                      <span className="notif-item__time">{formatTimeAgo(n.createdAt)}</span>
                    </div>
                    <p className="notif-item__msg">{n.message}</p>
                  </div>
                  {!n.isRead && <span className="notif-item__dot" />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationInbox;
