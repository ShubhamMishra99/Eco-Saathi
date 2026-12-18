import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { API_BASE_URL, normalizeStatus } from '../../config/api';
import { playNotificationSound } from '../../utils/sound';
import ToastContainer from '../ToastContainer/ToastContainer';

const UserSocketContext = createContext();

export const useUserSocket = () => {
  const ctx = useContext(UserSocketContext);
  if (!ctx) {
    throw new Error('useUserSocket must be used within UserSocketProvider');
  }
  return ctx;
};

export const UserSocketProvider = ({ children }) => {
  const [pickups, setPickups] = useState([]);
  const [statistics, setStatistics] = useState({
    totalPickups: 0,
    pendingRequests: 0,
    activePickups: 0,
    completed: 0,
    rewardPoints: 0,
    walletBalance: 0,
    totalWeightRecycled: 0,
  });
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [selectedPickupId, setSelectedPickupId] = useState(null);
  const [isConnected, setIsConnected] = useState(false);

  const socketRef = useRef(null);

  const addToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchUserData = useCallback(async () => {
    const token = localStorage.getItem('userToken');
    if (!token) return;

    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'x-role': 'user',
    };

    try {
      const [pickupsRes, statsRes, notifRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/users/pickups`, { headers }),
        fetch(`${API_BASE_URL}/api/users/statistics`, { headers }),
        fetch(`${API_BASE_URL}/api/notifications?role=user`, { headers }),
      ]);

      if (pickupsRes.ok) {
        const pData = await pickupsRes.json();
        setPickups(Array.isArray(pData) ? pData : []);
      }
      if (statsRes.ok) {
        const sData = await statsRes.json();
        setStatistics(sData);
      }
      if (notifRes.ok) {
        const nData = await notifRes.json();
        setNotifications(nData.notifications || []);
        setUnreadCount(nData.unreadCount || 0);
      }
    } catch {
      if (document.visibilityState === 'visible')
        addToast({
          type: 'error',
          title: 'Sync interrupted',
          message: 'Check your connection and refresh.',
        });
    }
  }, [addToast]);

  const connectUserSocket = useCallback(() => {
    const token = localStorage.getItem('userToken');
    if (!token) return;

    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    const socket = io(API_BASE_URL, {
      auth: { token, role: 'user' },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
    });

    socket.on('connect', () => {
      setIsConnected(true);
      fetchUserData();
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('pickup:new_request', (newPickup) => {
      setPickups((prev) => {
        if (prev.some((p) => p._id === newPickup._id)) return prev;
        return [newPickup, ...prev];
      });
      fetchUserData();
    });

    socket.on('pickup:accepted', (payload) => {
      const updated = payload.pickup;
      if (updated) {
        setPickups((prev) => prev.map((p) => (p._id === updated._id ? updated : p)));
      }
      playNotificationSound();
      addToast({
        type: 'success',
        title: 'Rider Assigned!',
        message: `${payload.rider?.name || 'A rider'} accepted your pickup request.`,
      });
      fetchUserData();
    });

    socket.on('pickup:status_updated', (payload) => {
      const updated = payload.pickup;
      const status = normalizeStatus(payload.status);
      if (updated) {
        setPickups((prev) => prev.map((p) => (p._id === updated._id ? updated : p)));
      }
      playNotificationSound();
      addToast({
        type: status === 'CANCELLED' ? 'error' : status === 'COMPLETED' ? 'success' : 'info',
        title: `Pickup ${status.replace(/_/g, ' ')}`,
        message: `Your pickup status is now ${status.replace(/_/g, ' ').toLowerCase()}.`,
      });
      fetchUserData();
    });

    socket.on('notification:new', ({ notification, unreadCount: count }) => {
      setNotifications((prev) => {
        if (prev.some((n) => n._id === notification._id)) return prev;
        return [notification, ...prev];
      });
      if (typeof count === 'number') setUnreadCount(count);
    });

    socket.on('notification:read', ({ notificationId, all, unreadCount: count }) => {
      if (all) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      } else if (notificationId) {
        setNotifications((prev) =>
          prev.map((n) => (n._id === notificationId ? { ...n, isRead: true } : n)),
        );
        if (typeof count === 'number') setUnreadCount(count);
      }
    });

    socketRef.current = socket;
  }, [addToast, fetchUserData]);

  const disconnectUserSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setIsConnected(false);
    setPickups([]);
    setNotifications([]);
    setUnreadCount(0);
  }, []);

  useEffect(() => {
    if (localStorage.getItem('userToken')) {
      fetchUserData();
      connectUserSocket();
    }
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [connectUserSocket, fetchUserData]);

  const markNotificationRead = async (notificationId) => {
    const token = localStorage.getItem('userToken');
    if (!token) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/notifications/${notificationId}/read?role=user`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'x-role': 'user' },
        },
      );
      if (res.ok) {
        const data = await res.json();
        setNotifications((prev) =>
          prev.map((n) => (n._id === notificationId ? { ...n, isRead: true } : n)),
        );
        setUnreadCount(data.unreadCount);
      }
    } catch (err) {
      console.error('Error marking notification read:', err);
    }
  };

  const markAllNotificationsRead = async () => {
    const token = localStorage.getItem('userToken');
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/notifications/read-all?role=user`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'x-role': 'user' },
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch (err) {
      console.error('Error marking all notifications read:', err);
    }
  };

  const cancelPickup = async (pickupId, reason = 'Cancelled by customer') => {
    const token = localStorage.getItem('userToken');
    if (!token) throw new Error('Authentication required');

    const res = await fetch(`${API_BASE_URL}/api/users/pickups/${pickupId}/cancel`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reason }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to cancel pickup');
    }

    setPickups((prev) => prev.map((p) => (p._id === pickupId ? data.pickup : p)));
    addToast({
      type: 'info',
      title: 'Pickup Cancelled',
      message: 'Your pickup request was cancelled.',
    });
    fetchUserData();
    return data;
  };

  return (
    <UserSocketContext.Provider
      value={{
        pickups,
        statistics,
        notifications,
        unreadCount,
        isConnected,
        selectedPickupId,
        setSelectedPickupId,
        fetchUserData,
        connectUserSocket,
        disconnectUserSocket,
        markNotificationRead,
        markAllNotificationsRead,
        cancelPickup,
        addToast,
      }}
    >
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </UserSocketContext.Provider>
  );
};
