import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { API_BASE_URL, normalizeStatus } from '../../config/api';
import { playNotificationSound } from '../../utils/sound';
import ToastContainer from '../ToastContainer/ToastContainer';

const PickupContext = createContext();

export const usePickup = () => {
  const context = useContext(PickupContext);
  if (!context) {
    throw new Error('usePickup must be used within a PickupProvider');
  }
  return context;
};

export const PickupProvider = ({ children }) => {
  const [livePickups, setLivePickups] = useState([]);
  const [orders, setOrders] = useState([]);
  const [statistics, setStatistics] = useState({
    todayEarnings: 0,
    pendingPickups: 0,
    completedToday: 0,
    totalEarnings: 0,
    totalPickups: 0,
    completedPickups: 0,
    rewardPoints: 0,
    totalWeight: 0,
    isAvailable: true,
  });
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [currentPickup, setCurrentPickup] = useState(null);
  const [isAvailable, setIsAvailable] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [processingPickupId, setProcessingPickupId] = useState(null);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [selectedPickup, setSelectedPickup] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [isConnected, setIsConnected] = useState(false);

  const socketRef = useRef(null);
  const isAvailableRef = useRef(isAvailable);
  isAvailableRef.current = isAvailable;

  const addToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchRiderData = useCallback(async () => {
    const token = localStorage.getItem('riderToken');
    if (!token) return;

    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'x-role': 'rider',
    };

    try {
      const [pendingRes, ordersRes, statsRes, notifRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/riders/pending-pickups`, { headers }),
        fetch(`${API_BASE_URL}/api/riders/orders`, { headers }),
        fetch(`${API_BASE_URL}/api/riders/statistics`, { headers }),
        fetch(`${API_BASE_URL}/api/notifications?role=rider`, { headers }),
      ]);

      if (pendingRes.ok) {
        const pendingData = await pendingRes.json();
        setLivePickups(Array.isArray(pendingData) ? pendingData : []);
      }
      if (ordersRes.ok) {
        const ordersData = await ordersRes.json();
        setOrders(Array.isArray(ordersData) ? ordersData : []);
      }
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStatistics(statsData);
        if (typeof statsData.isAvailable === 'boolean') {
          setIsAvailable(statsData.isAvailable);
        }
      }
      if (notifRes.ok) {
        const notifData = await notifRes.json();
        setNotifications(notifData.notifications || []);
        setUnreadCount(notifData.unreadCount || 0);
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

  const connectRiderSocket = useCallback(() => {
    const token = localStorage.getItem('riderToken');
    if (!token) return;

    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    const socket = io(API_BASE_URL, {
      auth: { token, role: 'rider' },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
    });

    socket.on('connect', () => {
      setIsConnected(true);
      fetchRiderData();
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('pickup:new_request', (pickupData) => {
      if (!isAvailableRef.current) return;

      setLivePickups((prev) => {
        if (prev.some((p) => p._id === pickupData._id)) return prev;
        return [pickupData, ...prev];
      });

      playNotificationSound();
      addToast({
        type: 'warning',
        title: 'New Pickup Request!',
        message: `${pickupData.user?.name || 'Customer'} • ${pickupData.scrapType} (${pickupData.quantity})`,
      });

      setCurrentPickup((prev) => prev || pickupData);
      setShowNotificationModal(true);
    });

    socket.on('pickup:accepted', ({ pickupId }) => {
      setLivePickups((prev) => prev.filter((p) => p._id !== pickupId));
      setCurrentPickup((prev) => {
        if (prev && prev._id === pickupId) {
          setShowNotificationModal(false);
          return null;
        }
        return prev;
      });
      fetchRiderData();
    });

    socket.on('pickup:rejected', ({ pickupId }) => {
      setLivePickups((prev) => prev.filter((p) => p._id !== pickupId));
      setCurrentPickup((prev) => {
        if (prev && prev._id === pickupId) {
          setShowNotificationModal(false);
          return null;
        }
        return prev;
      });
    });

    socket.on('pickup:cancelled', ({ pickupId }) => {
      setLivePickups((prev) => prev.filter((p) => p._id !== pickupId));
      setCurrentPickup((prev) => {
        if (prev && prev._id === pickupId) {
          setShowNotificationModal(false);
          return null;
        }
        return prev;
      });
      fetchRiderData();
    });

    socket.on('pickup:status_updated', () => {
      fetchRiderData();
    });

    socket.on('rider:availability_updated', ({ isAvailable: nextAvail }) => {
      setIsAvailable(nextAvail);
      if (!nextAvail) {
        setLivePickups([]);
        setCurrentPickup(null);
        setShowNotificationModal(false);
      } else fetchRiderData();
    });

    socket.on('notification:new', ({ notification, unreadCount: count }) => {
      setNotifications((prev) => {
        if (prev.some((n) => n._id === notification._id)) return prev;
        return [notification, ...prev];
      });
      if (typeof count === 'number') setUnreadCount(count);
    });

    socket.on('notification:read', ({ notificationId, pickupId, all, unreadCount: count }) => {
      if (all) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      } else {
        setNotifications((prev) =>
          prev.map((n) => {
            if (notificationId && n._id === notificationId) return { ...n, isRead: true };
            if (pickupId && (n.pickup?._id === pickupId || n.pickup === pickupId)) {
              return { ...n, isRead: true };
            }
            return n;
          }),
        );
        if (typeof count === 'number') setUnreadCount(count);
      }
    });

    socketRef.current = socket;
  }, [addToast, fetchRiderData]);

  const disconnectRiderSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setIsConnected(false);
    setLivePickups([]);
    setOrders([]);
    setNotifications([]);
    setUnreadCount(0);
    setCurrentPickup(null);
    setShowNotificationModal(false);
  }, []);

  useEffect(() => {
    if (localStorage.getItem('riderToken')) {
      fetchRiderData();
      connectRiderSocket();
    }
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [connectRiderSocket, fetchRiderData]);

  const toggleAvailability = async () => {
    const token = localStorage.getItem('riderToken');
    if (!token) return;
    const nextValue = !isAvailable;
    const coordinates =
      nextValue && navigator.geolocation
        ? await new Promise((resolve) =>
            navigator.geolocation.getCurrentPosition(
              ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
              () => resolve(undefined),
              { timeout: 6000 },
            ),
          )
        : undefined;
    setIsAvailable(nextValue);

    try {
      const res = await fetch(`${API_BASE_URL}/api/riders/availability`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isAvailable: nextValue, coordinates }),
      });

      if (!res.ok) throw new Error('Failed to update availability');
      const data = await res.json();
      setIsAvailable(data.isAvailable);

      if (!data.isAvailable) {
        setLivePickups([]);
        setCurrentPickup(null);
        setShowNotificationModal(false);
      }
      addToast({
        type: data.isAvailable ? 'success' : 'info',
        title: data.isAvailable ? 'You are Online' : 'You are Offline',
        message: data.isAvailable
          ? 'You will receive new pickup requests in real time.'
          : 'You will not receive new pickup alerts while offline.',
      });
      if (data.isAvailable) {
        fetchRiderData();
      }
    } catch (err) {
      setIsAvailable(!nextValue);
      addToast({ type: 'error', title: 'Error', message: err.message });
    }
  };

  const handleAcceptPickup = async (pickupIdArg) => {
    const targetId = pickupIdArg || currentPickup?._id;
    if (!targetId) return;

    try {
      if (processingPickupId === targetId) return;
      setIsLoading(true);
      setError(null);
      setProcessingPickupId(targetId);

      const token = localStorage.getItem('riderToken');
      if (!token) throw new Error('Authentication required');

      const response = await fetch(`${API_BASE_URL}/api/riders/accept-pickup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pickupId: targetId }),
      });

      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          setLivePickups((prev) => prev.filter((p) => p._id !== targetId));
          setShowNotificationModal(false);
          setCurrentPickup(null);
        }
        throw new Error(data.message || 'Failed to accept pickup');
      }

      setLivePickups((prev) => prev.filter((p) => p._id !== targetId));
      setShowNotificationModal(false);
      setCurrentPickup(null);
      addToast({
        type: 'success',
        title: 'Pickup Accepted!',
        message: 'Added to your active pickups.',
      });
      await fetchRiderData();
      return data;
    } catch (err) {
      setError(err.message);
      addToast({ type: 'error', title: 'Could not accept', message: err.message });
      return null;
    } finally {
      setIsLoading(false);
      setProcessingPickupId(null);
    }
  };

  const handleDeclinePickup = async (pickupIdArg, reason = 'Rider declined') => {
    const targetId = pickupIdArg || currentPickup?._id;
    if (!targetId) return;

    try {
      if (processingPickupId === targetId) return;
      setIsLoading(true);
      setError(null);
      setProcessingPickupId(targetId);

      const token = localStorage.getItem('riderToken');
      if (!token) throw new Error('Authentication required');

      const response = await fetch(`${API_BASE_URL}/api/riders/reject-pickup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pickupId: targetId, reason }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Failed to reject pickup');
      }

      setLivePickups((prev) => prev.filter((p) => p._id !== targetId));
      if (currentPickup?._id === targetId) {
        setShowNotificationModal(false);
        setCurrentPickup(null);
      }
      addToast({
        type: 'info',
        title: 'Request Declined',
        message: 'The request remains available for other riders.',
      });
    } catch (err) {
      setError(err.message);
      addToast({ type: 'error', title: 'Error', message: err.message });
      return null;
    } finally {
      setIsLoading(false);
      setProcessingPickupId(null);
    }
  };

  const updatePickupStatus = async (pickupId, nextStatus, extra = {}) => {
    try {
      setIsLoading(true);
      setError(null);
      setProcessingPickupId(pickupId);

      const token = localStorage.getItem('riderToken');
      if (!token) throw new Error('Authentication required');

      const res = await fetch(`${API_BASE_URL}/api/riders/pickups/${pickupId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus, ...extra }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to update status');
      }

      addToast({
        type: normalizeStatus(nextStatus) === 'COMPLETED' ? 'success' : 'info',
        title: 'Status Updated',
        message: `Pickup is now ${normalizeStatus(nextStatus).replace(/_/g, ' ').toLowerCase()}.`,
      });
      await fetchRiderData();
      return data;
    } catch (err) {
      setError(err.message);
      addToast({ type: 'error', title: 'Update Failed', message: err.message });
      return null;
    } finally {
      setIsLoading(false);
      setProcessingPickupId(null);
    }
  };

  const handleCompletePickup = async (order, completionData) => {
    const pickupId = order?.pickup?._id || order?.pickup || order?._id;
    const data = await updatePickupStatus(pickupId, 'COMPLETED', {
      actualWeight: Number(completionData.actualQuantity),
      notes: completionData.notes,
    });
    if (!data) return;
    setShowCompletionModal(false);
    setSelectedPickup(null);
    return data;
  };

  const markNotificationRead = async (notificationId) => {
    const token = localStorage.getItem('riderToken');
    if (!token) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/notifications/${notificationId}/read?role=rider`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'x-role': 'rider' },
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
    const token = localStorage.getItem('riderToken');
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/notifications/read-all?role=rider`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'x-role': 'rider' },
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch (err) {
      console.error('Error marking all notifications read:', err);
    }
  };

  const value = {
    livePickups,
    orders,
    statistics,
    notifications,
    unreadCount,
    showNotificationModal,
    setShowNotificationModal,
    currentPickup,
    setCurrentPickup,
    isAvailable,
    setIsAvailable,
    toggleAvailability,
    isLoading,
    error,
    setError,
    processingPickupId,
    handleAcceptPickup,
    handleDeclinePickup,
    updatePickupStatus,
    handleCompletePickup,
    showCompletionModal,
    setShowCompletionModal,
    selectedPickup,
    setSelectedPickup,
    fetchRiderData,
    connectRiderSocket,
    disconnectRiderSocket,
    markNotificationRead,
    markAllNotificationsRead,
    isConnected,
  };

  return (
    <PickupContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </PickupContext.Provider>
  );
};
