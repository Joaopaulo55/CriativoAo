// crao/js/auth.js
const AUTH_KEY = 'crao_auth';

// Mantenha uma referência aos usuários
let users = [];

export const initAuthModule = (usersData) => {
    users = usersData;
};

// Adicione esta função para sincronizar usuários
export const syncUsers = (newUsers) => {
    users = newUsers;
};

export const authenticate = (username, password) => {
    console.log('Usuários disponíveis para autenticação:', users); // Debug
    const user = users.find(u => u.username === username && u.password === password);
    
    if (user) {
        localStorage.setItem(AUTH_KEY, JSON.stringify({
            id: user.id,
            token: btoa(`${username}:${password}`),
            expires: Date.now() + 86400000 // 1 dia
        }));
        return true;
    }
    return false;
};


export const isAuthenticated = () => {
    const authData = localStorage.getItem(AUTH_KEY);
    if (!authData) return false;
    
    try {
        const parsedData = JSON.parse(authData);
        return parsedData && parsedData.expires > Date.now();
    } catch (e) {
        return false;
    }
};

export const getCurrentUser = () => {
    if (isAuthenticated()) {
        const authData = JSON.parse(localStorage.getItem(AUTH_KEY));
        return users.find(u => u.id === authData.id);
    }
    return null;
};

export const logout = () => {
    localStorage.removeItem(AUTH_KEY);
};