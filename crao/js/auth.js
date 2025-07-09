// crao/js/auth.js
const AUTH_KEY = 'crao_auth';
const API_URL = 'https://craob.onrender.com'; // Ou seu URL do Render

export const initAuthModule = () => {
  // Inicialização se necessária
};

export const authenticate = async (username, password) => {
  try {
    const res = await fetch(`${API_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });

    if (!res.ok) {
      console.error('Login failed:', res.status);
      return false;
    }

    const data = await res.json();
    
    if (!data.token || !data.user) {
      console.error('Invalid response data:', data);
      return false;
    }

    localStorage.setItem(AUTH_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error('Authentication error:', error);
    return false;
  }
};

export const isAuthenticated = () => {
  const authData = localStorage.getItem(AUTH_KEY);
  if (!authData) return false;

  try {
    const { token, user } = JSON.parse(authData);
    return !!token && !!user;
  } catch (error) {
    console.error('Error parsing auth data:', error);
    return false;
  }
};

export const getCurrentUser = () => {
  if (!isAuthenticated()) return null;
  
  try {
    const { user } = JSON.parse(localStorage.getItem(AUTH_KEY));
    return user;
  } catch (error) {
    console.error('Error getting current user:', error);
    return null;
  }
};

export const logout = () => {
  localStorage.removeItem(AUTH_KEY);
};

export const updateUserPassword = async (userId, currentPassword, newPassword) => {
  try {
    const res = await fetch(`${API_URL}/update-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: userId, currentPassword, newPassword })
    });

    if (!res.ok) {
      console.error('Password update failed:', res.status);
      return false;
    }

    // Atualiza localmente
    const authData = localStorage.getItem(AUTH_KEY);
    if (authData) {
      const data = JSON.parse(authData);
      if (data.user && data.user.id === userId) {
        data.user.password = newPassword; // Nota: Em produção, isso não seria seguro
        localStorage.setItem(AUTH_KEY, JSON.stringify(data));
      }
    }

    return true;
  } catch (error) {
    console.error('Password update error:', error);
    return false;
  }
};

export const getUsers = async () => {
  try {
    const res = await fetch(`${API_URL}/users`);
    if (!res.ok) throw new Error('Failed to fetch users');
    return await res.json();
  } catch (error) {
    console.error('Error fetching users:', error);
    return [];
  }
};

export const updateUsers = async (updatedUsers) => {
  try {
    const res = await fetch(`${API_URL}/update-users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedUsers)
    });
    return res.ok;
  } catch (error) {
    console.error('Error updating users:', error);
    return false;
  }
};

export const updateProfile = async (userId, profileData) => {
  try {
    const res = await fetch(`${API_URL}/update-profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: userId, ...profileData })
    });

    if (!res.ok) {
      console.error('Profile update failed:', res.status);
      return null;
    }

    const data = await res.json();
    
    // Atualiza localmente
    const authData = localStorage.getItem(AUTH_KEY);
    if (authData) {
      const storedData = JSON.parse(authData);
      if (storedData.user && storedData.user.id === userId) {
        storedData.user = { ...storedData.user, ...profileData };
        localStorage.setItem(AUTH_KEY, JSON.stringify(storedData));
      }
    }

    return data.user;
  } catch (error) {
    console.error('Profile update error:', error);
    return null;
  }
};