import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Input from './Pages/Input';
import Access from './Pages/Access';
import Admin from './Pages/Admin';
import { Navigate } from 'react-router-dom';
import { API_BASE_URL } from './config/api';
import RiderHome from './Rider/Home/Home';
import UserHome from './User/Home/Home';
import { ThemeProvider } from './components/context/ThemeContext';
import { PickupProvider } from './components/context/PickupContext';
import { UserSocketProvider } from './components/context/UserSocketContext';
import PickupNotification from './components/PickupNotification/PickupNotification';
import './components/styles/global.css';

const RiderRouteWrapper = ({ children }) => {
  return (
    <PickupProvider>
      {children}
      <PickupNotification />
    </PickupProvider>
  );
};

const UserRouteWrapper = ({ children }) => {
  return <UserSocketProvider>{children}</UserSocketProvider>;
};

function Guard({ role, children }) {
  const [status, set] = React.useState('loading');
  React.useEffect(() => {
    const ctrl = new AbortController();
    const check = async () => {
      const token = localStorage.getItem(role + 'Token');
      if (!token) return set('login');
      try {
        const response = await fetch(API_BASE_URL + '/api/' + role + 's/profile', {
          headers: { Authorization: 'Bearer ' + token },
          signal: ctrl.signal,
        });
        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem(role + 'Token');
          set('login');
        } else set(response.ok ? 'ready' : 'error');
      } catch {
        if (!ctrl.signal.aborted) set('error');
      }
    };
    check();
    window.addEventListener('focus', check);
    const timer = setInterval(check, 300000);
    return () => {
      clearInterval(timer);
      ctrl.abort();
      window.removeEventListener('focus', check);
    };
  }, [role]);
  if (status === 'login') return <Navigate replace to={'/' + role + '/login'} />;
  if (status === 'error')
    return (
      <main className="access">
        Cannot reach your account. <button onClick={() => location.reload()}>Retry</button>
      </main>
    );
  return status === 'ready' ? (
    children
  ) : (
    <main className="access">
      <div className="skeleton" role="status">
        Loading account?
      </div>
    </main>
  );
}
const AppContent = () => (
  <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes>
      <Route path="/" element={<Input />} />
      <Route path="/user/login" element={<Access role="user" />} />
      <Route path="/rider/login" element={<Access role="rider" />} />
      <Route
        path="/admin"
        element={
          <Guard role="user">
            <Admin />
          </Guard>
        }
      />
      <Route
        path="/user/dashboard"
        element={
          <Guard role="user">
            <UserRouteWrapper>
              <UserHome />
            </UserRouteWrapper>
          </Guard>
        }
      />
      <Route
        path="/rider/dashboard"
        element={
          <Guard role="rider">
            <RiderRouteWrapper>
              <RiderHome />
            </RiderRouteWrapper>
          </Guard>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Router>
);
const App = () => {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
};

export default App;
