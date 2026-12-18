import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../components/context/ThemeContext';
import { usePickup } from '../../components/context/PickupContext';
import NotificationInbox from '../../components/NotificationInbox/NotificationInbox';
import './Home.css';
import Dashboard from './Dashboard/Dashboard';
import Profile from './Profile/Profile';
import RiderOrders from '../Orders/RiderOrders';
import Footer from '../../User/Footer/Footer';

const Home = () => {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState('dashboard');
  const { isDarkTheme, toggleTheme } = useTheme();
  const {
    notifications,
    unreadCount,
    livePickups,
    showCompletionModal,
    setCurrentPickup,
    setShowNotificationModal,
    markNotificationRead,
    markAllNotificationsRead,
    disconnectRiderSocket,
  } = usePickup();

  useEffect(() => {
    if (!localStorage.getItem('riderToken')) {
      navigate('/rider/login');
    }
  }, [navigate]);

  useEffect(() => {
    if (showCompletionModal) setActiveSection('dashboard');
  }, [showCompletionModal]);
  const handleLogout = () => {
    localStorage.removeItem('riderToken');
    localStorage.removeItem('rider');
    disconnectRiderSocket();
    navigate('/');
  };

  const handleSelectNotification = (notif) => {
    const pid = notif.pickup?._id || notif.pickup || notif.metadata?.pickupId;
    const matchedPending = livePickups.find((p) => p._id === pid);
    if (matchedPending) {
      setCurrentPickup(matchedPending);
      setShowNotificationModal(true);
      setActiveSection('dashboard');
      return;
    }
    setActiveSection('orders');
  };

  return (
    <div className={`rider-home ${isDarkTheme ? 'dark-theme' : ''}`}>
      <nav className="rider-nav">
        <div
          className="nav-brand"
          onClick={() => setActiveSection('dashboard')}
          style={{ cursor: 'pointer' }}
        >
          <h1>EcoSaathi Rider</h1>
        </div>
        <div className="nav-links">
          <button
            className={`nav-button ${activeSection === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveSection('dashboard')}
          >
            <i className="fas fa-home" />
            Dashboard
            {livePickups.length > 0 && <span className="nav-count-pill">{livePickups.length}</span>}
          </button>
          <button
            className={`nav-button ${activeSection === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveSection('orders')}
          >
            <i className="fas fa-clipboard-list" />
            Pickups & History
          </button>
          <button
            className={`nav-button ${activeSection === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveSection('profile')}
          >
            <i className="fas fa-user" />
            Profile
          </button>

          <NotificationInbox
            notifications={notifications}
            unreadCount={unreadCount}
            onMarkRead={markNotificationRead}
            onMarkAllRead={markAllNotificationsRead}
            onSelectNotification={handleSelectNotification}
          />

          <button
            className="nav-button theme"
            onClick={toggleTheme}
            title={isDarkTheme ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            <i className={`fas fa-${isDarkTheme ? 'sun' : 'moon'}`} />
          </button>
          <button className="nav-button logout-nav-btn" onClick={handleLogout} title="Logout">
            <i className="fas fa-sign-out-alt" />
          </button>
        </div>
      </nav>

      <main className="rider-main">
        {activeSection === 'dashboard' && <Dashboard />}
        {activeSection === 'orders' && <RiderOrders />}
        {activeSection === 'profile' && <Profile />}
      </main>

      <Footer />
    </div>
  );
};

export default Home;
