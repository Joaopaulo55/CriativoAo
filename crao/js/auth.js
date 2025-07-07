// crao/js/auth.js
const AUTH_KEY = 'crao_auth';
const API_URL = 'https://craob.onrender.com'; // link do Render

export const authenticate = async (username, password) => {
  const res = await fetch(`${API_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });

  if (!res.ok) return false;
  const data = await res.json();
  localStorage.setItem(AUTH_KEY, JSON.stringify(data));
  return true;
};

export const isAuthenticated = () => {
  const authData = localStorage.getItem(AUTH_KEY);
  if (!authData) return false;

  try {
    const parsed = JSON.parse(authData);
    return parsed && parsed.token;
  } catch {
    return false;
  }
};

export const getCurrentUser = () => {
  if (!isAuthenticated()) return null;
  const { user } = JSON.parse(localStorage.getItem(AUTH_KEY));
  return user || null;
};

export const logout = () => {
  localStorage.removeItem(AUTH_KEY);
};

export const updateUserPassword = async (userId, newPassword) => {
  const res = await fetch(`${API_URL}/update-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: userId, newPassword })
  });

  return res.ok;
};
