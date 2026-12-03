import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Input from './Pages/Input';
import UserLogin from './User/Login/Login';
import RiderLogin from './Rider/Login/Login';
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

const AppContent = () => {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Input />} />

        {/* Customer routes wrapped with UserSocketProvider */}
        <Route
          path="/user/*"
          element={
            <UserRouteWrapper>
              <Routes>
                <Route path="login" element={<UserLogin />} />
                <Route path="dashboard" element={<UserHome />} />
              </Routes>
            </UserRouteWrapper>
          }
        />

        {/* Rider routes wrapped with PickupProvider */}
        <Route
          path="/rider/*"
          element={
            <RiderRouteWrapper>
              <Routes>
                <Route path="login" element={<RiderLogin />} />
                <Route path="dashboard" element={<RiderHome />} />
              </Routes>
            </RiderRouteWrapper>
          }
        />
      </Routes>
    </Router>
  );
};

const App = () => {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
};

export default App;
