import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './components/LoginPage';
import MainPage from './components/MainPage';
import LibraryPage from './components/LibraryPage';
import ShipDetailsPage from './components/ShipDetailsPage';

const PrivateRoute = ({ element }) => {
  return localStorage.getItem('auth') === 'true' ? element : <Navigate to="/" />;
};

const App = () => {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/dashboard" element={<PrivateRoute element={<MainPage />} />} />
        <Route path="/library" element={<PrivateRoute element={<LibraryPage />} />} />
        <Route path="/ship/:id" element={<PrivateRoute element={<ShipDetailsPage />} />} />
      </Routes>
    </Router>
  );
};

export default App;
