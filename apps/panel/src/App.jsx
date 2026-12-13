import { useState } from 'react';
import Login from './components/Login';
import Workspace from './components/Workspace';
import './styles.css';
const TOKEN_KEY = 'dehaat.service.accessToken';
export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) || '');
  function login(value) { sessionStorage.setItem(TOKEN_KEY, value); setToken(value); }
  function logout() { sessionStorage.removeItem(TOKEN_KEY); setToken(''); }
  return token ? <Workspace token={token} onLogout={logout}/> : <Login onLogin={login}/>;
}
