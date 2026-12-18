import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../components/context/ThemeContext';
import { useUserSocket } from '../../components/context/UserSocketContext';
import NotificationInbox from '../../components/NotificationInbox/NotificationInbox';
import './Home.css';

import Dashboard from './Dashboard/Dashboard';
import RequestPickup from './RequestPickup/RequestPickup';
import History from './History/History';
import Rewards from './Rewards/Rewards';
import Profile from './Profile/Profile';
import PriceChart from './PriceChart/PriceChart';
import Footer from '../Footer/Footer';

const Home = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('dashboard');
  const { isDarkTheme, toggleTheme } = useTheme();
  const {
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    setSelectedPickupId,
    disconnectUserSocket,
  } = useUserSocket();

  useEffect(() => {
    if (!localStorage.getItem('userToken')) {
      navigate('/user/login');
    }
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem('userToken');
    localStorage.removeItem('userInfo');
    disconnectUserSocket();
    navigate('/');
  };

  const handleSelectNotification = (notif) => {
    const pid = notif.pickup?._id || notif.pickup || notif.metadata?.pickupId;
    if (pid) {
      setSelectedPickupId(pid);
    }
    setActiveTab('history');
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <Dashboard setActiveTab={setActiveTab} />;
      case 'request':
        return <RequestPickup onSuccess={() => setActiveTab('dashboard')} />;
      case 'prices':
        return <PriceChart />;
      case 'history':
        return <History />;
      case 'rewards':
        return <Rewards />;
      case 'profile':
        return <Profile onLogout={handleLogout} />;
      default:
        return <Dashboard setActiveTab={setActiveTab} />;
    }
  };

  return (
    <div className={`user-home ${isDarkTheme ? 'dark-theme' : ''}`}>
      <nav className="user-nav">
        <div
          className="nav-brand"
          onClick={() => setActiveTab('dashboard')}
          style={{ cursor: 'pointer' }}
        >
          <h1>EcoSaathi</h1>
        </div>
        <div className="nav-links">
          <button
            className={`nav-button ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            Dashboard
          </button>
          <button
            className={`nav-button nav-cta ${activeTab === 'request' ? 'active' : ''}`}
            onClick={() => setActiveTab('request')}
          >
            <i className="fas fa-plus-circle" /> Schedule Pickup
          </button>
          <button
            className={`nav-button ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            Pickups
          </button>
          <button
            className={`nav-button ${activeTab === 'prices' ? 'active' : ''}`}
            onClick={() => setActiveTab('prices')}
          >
            Rates
          </button>
          <button
            className={`nav-button ${activeTab === 'rewards' ? 'active' : ''}`}
            onClick={() => setActiveTab('rewards')}
          >
            Rewards
          </button>
          <button
            className={`nav-button ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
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
        </div>
      </nav>

      <main className="user-main">{renderContent()}</main>

      <Footer />
    </div>
  );
};

export default Home;
