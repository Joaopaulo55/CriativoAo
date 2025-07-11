// crao/js/main.js - Versão Refatorada
class CRAApiClient {
    constructor(baseUrl) {
        this.API_BASE_URL = baseUrl || 'https://craob.onrender.com/api';
        this.authToken = null;
        this.currentUser = null;
    }

    // ========== Métodos de Autenticação ==========
    async login(username, password) {
        try {
            const response = await fetch(`${this.API_BASE_URL}/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password }),
                credentials: 'include'
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Credenciais inválidas');
            }

            const data = await response.json();
            this.authToken = data.token;
            this.currentUser = data.user;
            
            localStorage.setItem('authToken', this.authToken);
            localStorage.setItem('currentUser', JSON.stringify(this.currentUser));
            
            return this.currentUser;
        } catch (error) {
            console.error('Login error:', error);
            throw error;
        }
    }

    async logout() {
        try {
            await fetch(`${this.API_BASE_URL}/logout`, {
                method: 'POST',
                headers: this._getAuthHeaders()
            });
            
            this._clearAuth();
            return true;
        } catch (error) {
            console.error('Logout error:', error);
            throw error;
        }
    }

    isAuthenticated() {
        return !!this.authToken || !!localStorage.getItem('authToken');
    }

    loadSession() {
        const storedToken = localStorage.getItem('authToken');
        const storedUser = localStorage.getItem('currentUser');
        
        if (storedToken && storedUser) {
            this.authToken = storedToken;
            this.currentUser = JSON.parse(storedUser);
            return this.currentUser;
        }
        return null;
    }

    // ========== Métodos de Obras ==========
    async fetchObras() {
        return this._fetch('/obras');
    }

    async fetchPublicObras() {
        return this._fetch('/obras/public');
    }

    async createObra(obraData) {
        return this._fetch('/obras', 'POST', obraData);
    }

    async updateObra(obraId, obraData) {
        return this._fetch(`/obras/${obraId}`, 'PUT', obraData);
    }

    async deleteObra(obraId) {
        return this._fetch(`/obras/${obraId}`, 'DELETE');
    }

    // ========== Métodos de Capítulos ==========
    async addCapitulo(obraId, capituloData) {
        return this._fetch(`/obras/${obraId}/capitulos`, 'POST', capituloData);
    }

    async updateCapitulo(obraId, capId, capituloData) {
        return this._fetch(`/obras/${obraId}/capitulos/${capId}`, 'PUT', capituloData);
    }

    async deleteCapitulo(obraId, capId) {
        return this._fetch(`/obras/${obraId}/capitulos/${capId}`, 'DELETE');
    }

    // ========== Métodos de Usuários ==========
    async fetchUsers() {
        return this._fetch('/users');
    }

    async createUser(userData) {
        return this._fetch('/users', 'POST', userData);
    }

    async updateUser(userId, userData) {
        return this._fetch(`/users/${userId}`, 'PUT', userData);
    }

    async deleteUser(userId) {
        return this._fetch(`/users/${userId}`, 'DELETE');
    }

    // ========== Métodos de Atividades ==========
    async fetchActivities() {
        return this._fetch('/activities');
    }

    // ========== Métodos Auxiliares Privados ==========
    async _fetch(endpoint, method = 'GET', body = null) {
        const options = {
            method,
            headers: this._getAuthHeaders()
        };

        if (body) {
            options.headers['Content-Type'] = 'application/json';
            options.body = JSON.stringify(body);
        }

        try {
            const response = await fetch(`${this.API_BASE_URL}${endpoint}`, options);
            
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || `Erro na requisição: ${response.status}`);
            }

            // Para DELETE que não retorna conteúdo
            if (response.status === 204) return true;

            return await response.json();
        } catch (error) {
            console.error(`API Error [${method} ${endpoint}]:`, error);
            throw error;
        }
    }

    _getAuthHeaders() {
        const headers = {};
        if (this.authToken) {
            headers['Authorization'] = `Bearer ${this.authToken}`;
        }
        return headers;
    }

    _clearAuth() {
        this.authToken = null;
        this.currentUser = null;
        localStorage.removeItem('authToken');
        localStorage.removeItem('currentUser');
    }
}

// ========== UI Manager ==========
class CRAUIManager {
    constructor(apiClient) {
        this.api = apiClient;
        this.initElements();
        this.bindEvents();
        this.initSession();
    }

    initElements() {
        // Containers
        this.loginContainer = document.getElementById('login-container');
        this.dashboardContainer = document.getElementById('dashboard-container');
        
        // Login
        this.loginForm = document.getElementById('login-form');
        this.usernameInput = document.getElementById('username');
        this.passwordInput = document.getElementById('password');
        
        // Dashboard
        this.userRoleDisplay = document.getElementById('user-role-display');
        this.usernameDisplay = document.getElementById('username-display');
        this.logoutBtn = document.getElementById('logout-btn');
        
        // Menu
        this.menuItems = document.querySelectorAll('.sidebar-menu li');
        this.contentSections = document.querySelectorAll('.content-section');
        
        // Obras
        this.obrasGrid = document.getElementById('obras-grid');
        this.novaObraForm = document.getElementById('nova-obra-form');
        
        // Users
        this.usersTableBody = document.getElementById('users-table-body');
        
        // Modals
        this.modals = {
            capitulos: document.getElementById('capitulos-modal'),
            addCapitulo: document.getElementById('add-capitulo-modal'),
            addUser: document.getElementById('add-user-modal')
        };
    }

    bindEvents() {
        // Login
        if (this.loginForm) {
            this.loginForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.handleLogin();
            });
        }

        // Logout
        if (this.logoutBtn) {
            this.logoutBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                await this.handleLogout();
            });
        }

        // Menu navigation
        this.menuItems.forEach(item => {
            if (!item.id.includes('logout')) {
                item.addEventListener('click', (e) => {
                    e.preventDefault();
                    const section = item.dataset.section;
                    this.showSection(section);
                });
            }
        });

        // Close modals
        document.querySelectorAll('.close-modal, .modal').forEach(el => {
            el.addEventListener('click', (e) => {
                if (e.target.classList.contains('modal') || e.target.classList.contains('close-modal')) {
                    e.target.closest('.modal').style.display = 'none';
                }
            });
        });
    }

    initSession() {
        if (this.loginContainer && this.dashboardContainer) {
            if (this.api.isAuthenticated()) {
                this.api.loadSession();
                if (this.api.currentUser) {
                    this.updateUIAfterLogin();
                } else {
                    this.api._clearAuth();
                    this.showLogin();
                }
            } else {
                this.showLogin();
            }
        }
    }

    // ========== UI Handlers ==========
    async handleLogin() {
        try {
            const username = this.usernameInput.value.trim();
            const password = this.passwordInput.value;
            
            await this.api.login(username, password);
            this.updateUIAfterLogin();
        } catch (error) {
            this.showError('Login falhou', error.message);
        }
    }

    async handleLogout() {
        try {
            await this.api.logout();
            this.showLogin();
        } catch (error) {
            this.showError('Logout falhou', error.message);
        }
    }

    // ========== UI Updates ==========
    updateUIAfterLogin() {
        this.updateUserDisplay();
        this.loginContainer.style.display = 'none';
        this.dashboardContainer.style.display = 'flex';
        this.showSection('dashboard');
        this.loadDashboard();
    }

    updateUserDisplay() {
        if (!this.api.currentUser) return;
        
        const user = this.api.currentUser;
        this.userRoleDisplay.textContent = user.role === 'admin' ? 'Administrador' : 'Escritor';
        this.usernameDisplay.textContent = user.displayName;
        
        // Update menu based on role
        document.getElementById('nova-obra-li').style.display = 'block';
        document.getElementById('usuarios-li').style.display = user.role === 'admin' ? 'block' : 'none';
    }

    showSection(sectionId) {
        this.contentSections.forEach(section => {
            section.style.display = 'none';
        });
        
        document.getElementById(`${sectionId}-section`).style.display = 'block';
        
        this.menuItems.forEach(item => {
            item.classList.remove('active');
            if (item.dataset.section === sectionId) {
                item.classList.add('active');
            }
        });
        
        // Load section data
        if (sectionId === 'dashboard') {
            this.loadDashboard();
        } else if (sectionId === 'obras') {
            this.loadObras();
        } else if (sectionId === 'usuarios') {
            this.loadUsers();
        }
    }

    showLogin() {
        if (this.loginContainer) {
            this.loginContainer.style.display = 'flex';
            this.dashboardContainer.style.display = 'none';
            if (this.loginForm) this.loginForm.reset();
        }
    }

    showError(title, message) {
        alert(`${title}: ${message}`);
    }

    // ========== Data Loading ==========
    async loadDashboard() {
        try {
            const [obras, activities] = await Promise.all([
                this.api.fetchObras(),
                this.api.fetchActivities()
            ]);
            
            // Update stats
            document.getElementById('total-obras').textContent = obras.length;
            
            const totalCaps = obras.reduce((sum, obra) => sum + obra.capitulos.length, 0);
            document.getElementById('total-capitulos').textContent = totalCaps;
            
            // Recent activity
            const activityList = document.getElementById('activity-list');
            if (activityList) {
                activityList.innerHTML = '';
                activities.slice(0, 5).forEach(activity => {
                    const li = document.createElement('li');
                    li.innerHTML = `
                        <i class="fas fa-${this.getActivityIcon(activity.type)}"></i>
                        <div>
                            <p>${activity.message}</p>
                            <small>${this.formatDate(activity.timestamp)}</small>
                        </div>
                    `;
                    activityList.appendChild(li);
                });
            }
        } catch (error) {
            this.showError('Erro no Dashboard', error.message);
        }
    }

    async loadObras() {
        try {
            const obras = await this.api.fetchObras();
            const users = await this.api.fetchUsers();
            
            if (!this.obrasGrid) return;
            this.obrasGrid.innerHTML = '';
            
            // Filter obras based on user role
            const obrasToShow = this.api.currentUser.role === 'escritor' 
                ? obras.filter(obra => obra.autorId === this.api.currentUser.id)
                : [...obras];
            
            obrasToShow.forEach(obra => {
                const autor = users.find(u => u.id === obra.autorId);
                const obraCard = this.createObraCard(obra, autor);
                this.obrasGrid.appendChild(obraCard);
            });
            
            this.bindObraCardEvents();
        } catch (error) {
            this.showError('Erro ao carregar obras', error.message);
        }
    }

    createObraCard(obra, autor) {
        const obraCard = document.createElement('div');
        obraCard.className = 'obra-card';
        obraCard.innerHTML = `
            <img src="${obra.capa || 'https://via.placeholder.com/300x200'}" alt="${obra.titulo}">
            <div class="obra-card-content">
                <h3>${obra.titulo}</h3>
                <p>${obra.descricao.substring(0, 100)}...</p>
                <small>Tipo: ${obra.tipo} | Autor: ${autor?.displayName || 'Desconhecido'}</small>
                <div class="obra-card-actions">
                    <button class="btn-secondary manage-capitulos" data-obra-id="${obra.id}">Gerenciar Capítulos</button>
                    ${this.canEditObra(obra) ? 
                        `<button class="btn-secondary edit-obra" data-obra-id="${obra.id}">Editar</button>` : ''}
                </div>
            </div>
        `;
        return obraCard;
    }

    canEditObra(obra) {
        return this.api.currentUser.role === 'admin' || obra.autorId === this.api.currentUser.id;
    }

    bindObraCardEvents() {
        document.querySelectorAll('.manage-capitulos').forEach(btn => {
            btn.addEventListener('click', () => {
                const obraId = parseInt(btn.dataset.obraId);
                this.openCapitulosModal(obraId);
            });
        });
        
        document.querySelectorAll('.edit-obra').forEach(btn => {
            btn.addEventListener('click', () => {
                const obraId = parseInt(btn.dataset.obraId);
                this.editObra(obraId);
            });
        });
    }

    // ========== Utility Methods ==========
    getActivityIcon(activityType) {
        const icons = {
            'login': 'sign-in-alt',
            'obra': 'book',
            'capitulo': 'file-alt',
            'user': 'user'
        };
        return icons[activityType] || 'info-circle';
    }

    formatDate(dateString) {
        return new Date(dateString).toLocaleString();
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    const apiClient = new CRAApiClient();
    new CRAUIManager(apiClient);
});