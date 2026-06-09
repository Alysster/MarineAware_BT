import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/LoginPage.css';

const LoginPage = () => {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const accounts = [
    { username: 'admin',     password: '1234', role: 'Administrator',  port: '',              access: 'Full',       zone: null },
    { username: 'leharve91', password: '1111', role: 'VTS Operator',   port: 'Le Havre VTS',  access: 'VTS',        zone: 'lehavre' },
  ];

  const handleLogin = (e) => {
    e.preventDefault();
    const match = accounts.find(a => a.username === username && a.password === password);
    if (match) {
      localStorage.setItem('auth', 'true');
      localStorage.setItem('user', JSON.stringify(match));
      navigate('/dashboard');
    } else {
      setError('Incorrect login or password.');
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-title">MarineAware</h1>
        <form className="login-form" onSubmit={handleLogin}>
          <input
            className="login-input"
            type="text"
            placeholder="Username"
            value={username}
            onChange={(e) => { setUsername(e.target.value); setError(''); }}
            required
          />
          <input
            className="login-input"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError(''); }}
            required
          />
          {error && <p className="login-error">{error}</p>}
          <button className="login-btn" type="submit">Login</button>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;
