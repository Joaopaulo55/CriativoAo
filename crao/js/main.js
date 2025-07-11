// crao/js/main.js - Versão Completa Integrada
// Adicione esta linha no TOPO do main.js
import { saveObraFiles } from './generator.js';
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

class CRAApp {
    constructor() {
        this.api = new CRAApiClient();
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
        this.novaObraLi = document.getElementById('nova-obra-li');
        this.usuariosLi = document.getElementById('usuarios-li');
        
        // Dashboard Stats
        this.totalObras = document.getElementById('total-obras');
        this.totalCapitulos = document.getElementById('total-capitulos');
        this.totalVisitas = document.getElementById('total-visitas');
        this.activityList = document.getElementById('activity-list');
        
        // Obras
        this.obrasGrid = document.getElementById('obras-grid');
        this.addObraBtn = document.getElementById('add-obra-btn');
        this.novaObraForm = document.getElementById('nova-obra-form');
        this.cancelObraBtn = document.getElementById('cancel-obra-btn');
        
        // Users
        this.usersTableBody = document.getElementById('users-table-body');
        this.addUserBtn = document.getElementById('add-user-btn');
        this.addUserModal = document.getElementById('add-user-modal');
        this.addUserForm = document.getElementById('add-user-form');
        this.cancelUserBtn = document.getElementById('cancel-user-btn');
        
        // Capítulos
        this.capitulosModal = document.getElementById('capitulos-modal');
        this.modalObraTitle = document.getElementById('modal-obra-title');
        this.capitulosList = document.getElementById('capitulos-list');
        this.addCapituloBtn = document.getElementById('add-capitulo-btn');
        this.addCapituloModal = document.getElementById('add-capitulo-modal');
        this.addCapituloForm = document.getElementById('add-capitulo-form');
        this.cancelCapituloBtn = document.getElementById('cancel-capitulo-btn');
        this.imagePreview = document.getElementById('image-preview');
        this.capituloImagensInput = document.getElementById('capitulo-imagens');
        
        // Modals
        this.closeModalBtns = document.querySelectorAll('.close-modal');
        
        // Profile
        this.profileForm = document.getElementById('profile-form');
        this.passwordForm = document.getElementById('password-form');
        this.saveSettingsBtn = document.getElementById('save-settings-btn');
        this.profileNameInput = document.getElementById('profile-name');
        this.profileAvatarInput = document.getElementById('profile-avatar');
        this.profileBioInput = document.getElementById('profile-bio');
    }

    bindEvents() {
        // Login
        if (this.loginForm) {
            this.loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleLogin();
            });
        }

        // Logout
        if (this.logoutBtn) {
            this.logoutBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.handleLogout();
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

        // Obras
        if (this.addObraBtn) {
            this.addObraBtn.addEventListener('click', () => this.showSection('nova-obra'));
        }

        if (this.novaObraForm) {
            this.novaObraForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.createNewObra();
            });
        }

        if (this.cancelObraBtn) {
            this.cancelObraBtn.addEventListener('click', () => {
                this.novaObraForm.reset();
                this.showSection('obras');
            });
        }

        // Users
        if (this.addUserBtn) {
            this.addUserBtn.addEventListener('click', () => {
                this.addUserForm.reset();
                this.addUserModal.style.display = 'flex';
            });
        }

        if (this.addUserForm) {
            this.addUserForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.createNewUser();
            });
        }

        if (this.cancelUserBtn) {
            this.cancelUserBtn.addEventListener('click', () => {
                this.addUserForm.reset();
                this.addUserModal.style.display = 'none';
            });
        }

        // Capítulos
        if (this.addCapituloBtn) {
            this.addCapituloBtn.addEventListener('click', () => {
                const obraId = parseInt(this.capitulosModal.dataset.obraId);
                if (!obraId) return;
                
                this.addCapituloForm.reset();
                this.imagePreview.innerHTML = '';
                this.addCapituloModal.style.display = 'flex';
            });
        }

        if (this.addCapituloForm) {
            this.addCapituloForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const obraId = parseInt(this.capitulosModal.dataset.obraId);
                if (!obraId) return;
                
                this.addNewCapitulo(obraId);
            });
        }

        if (this.cancelCapituloBtn) {
            this.cancelCapituloBtn.addEventListener('click', () => {
                this.addCapituloForm.reset();
                this.imagePreview.innerHTML = '';
                this.addCapituloModal.style.display = 'none';
            });
        }

        if (this.capituloImagensInput) {
            this.capituloImagensInput.addEventListener('change', () => this.handleImagePreview());
        }

        // Profile
        if (this.profileForm) {
            this.profileForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.updateProfile();
            });
        }

        if (this.passwordForm) {
            this.passwordForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.updatePassword();
            });
        }

        if (this.saveSettingsBtn) {
            this.saveSettingsBtn.addEventListener('click', () => this.saveSettings());
        }

        // Close modals
        this.closeModalBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                btn.closest('.modal').style.display = 'none';
            });
        });

        // Close modals when clicking outside
        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                e.target.style.display = 'none';
            }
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
        this.novaObraLi.style.display = 'block';
        this.usuariosLi.style.display = user.role === 'admin' ? 'block' : 'none';
        
        // Update profile form
        if (this.profileForm) {
            this.profileNameInput.value = user.displayName;
            this.profileAvatarInput.value = user.avatar || '';
            this.profileBioInput.value = user.bio || '';
        }
    }

    showSection(sectionId) {
        this.contentSections.forEach(section => {
            section.style.display = 'none';
        });
        
        const sectionElement = document.getElementById(`${sectionId}-section`);
        if (sectionElement) {
            sectionElement.style.display = 'block';
        }
        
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

    formatDate(dateString) {
        return new Date(dateString).toLocaleString();
    }

    // ========== Data Loading ==========
    async loadDashboard() {
        try {
            const [obras, activities] = await Promise.all([
                this.api.fetchObras(),
                this.api.fetchActivities()
            ]);
            
            // Update stats
            this.totalObras.textContent = obras.length;
            
            const totalCaps = obras.reduce((sum, obra) => sum + obra.capitulos.length, 0);
            this.totalCapitulos.textContent = totalCaps;
            
            // Recent activity
            this.activityList.innerHTML = '';
            activities.slice(0, 5).forEach(activity => {
                const li = document.createElement('li');
                li.innerHTML = `
                    <i class="fas fa-${this.getActivityIcon(activity.type)}"></i>
                    <div>
                        <p>${activity.message}</p>
                        <small>${this.formatDate(activity.timestamp)}</small>
                    </div>
                `;
                this.activityList.appendChild(li);
            });
        } catch (error) {
            this.showError('Erro no Dashboard', error.message);
        }
    }

    async loadObras() {
        try {
            const obras = await this.api.fetchObras();
            const users = await this.api.fetchUsers();
            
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

    async openCapitulosModal(obraId) {
        try {
            const obras = await this.api.fetchObras();
            const obra = obras.find(o => o.id === obraId);
            
            if (!obra) return;
            
            this.modalObraTitle.textContent = `Gerenciar Capítulos: ${obra.titulo}`;
            this.capitulosList.innerHTML = '';
            
            obra.capitulos.forEach(capitulo => {
                const capItem = document.createElement('div');
                capItem.className = 'capitulo-item';
                capItem.innerHTML = `
                    <span>${capitulo.titulo}</span>
                    <div>
                        <button class="action-btn edit-btn" data-cap-id="${capitulo.id}">Editar</button>
                        <button class="action-btn delete-btn" data-cap-id="${capitulo.id}">Excluir</button>
                    </div>
                `;
                this.capitulosList.appendChild(capItem);
            });
            
            // Store obra ID in modal
            this.capitulosModal.dataset.obraId = obraId;
            this.capitulosModal.style.display = 'flex';
            
            // Add event listeners to edit/delete buttons
            document.querySelectorAll('.edit-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const capId = parseInt(btn.dataset.capId);
                    this.editCapitulo(obraId, capId);
                });
            });
            
            document.querySelectorAll('.delete-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const capId = parseInt(btn.dataset.capId);
                    this.deleteCapitulo(obraId, capId);
                });
            });
        } catch (error) {
            this.showError('Erro ao abrir modal', error.message);
        }
    }

    async editObra(obraId) {
        try {
            const obras = await this.api.fetchObras();
            const obra = obras.find(o => o.id === obraId);
            
            if (!obra) return;
            
            // Fill form with obra data
            document.getElementById('obra-titulo').value = obra.titulo;
            document.getElementById('obra-tipo').value = obra.tipo;
            document.getElementById('obra-descricao').value = obra.descricao;
            document.getElementById('obra-capa').value = obra.capa;
            document.getElementById('obra-tags').value = obra.tags.join(', ');
            
            // Show nova-obra section for editing
            this.showSection('nova-obra');
            
            // Change button text
            const submitBtn = this.novaObraForm.querySelector('.btn-primary');
            submitBtn.textContent = 'Salvar Alterações';
            
            // Update form submit handler
            this.novaObraForm.onsubmit = (e) => {
                e.preventDefault();
                this.saveObraChanges(obraId);
            };
        } catch (error) {
            this.showError('Erro ao editar obra', error.message);
        }
    }

    async saveObraChanges(obraId) {
        try {
            const titulo = document.getElementById('obra-titulo').value.trim();
            const tipo = document.getElementById('obra-tipo').value;
            const descricao = document.getElementById('obra-descricao').value.trim();
            const capaUrl = document.getElementById('obra-capa-url').value.trim();
            const capaFile = document.getElementById('obra-capa-file').files[0];
            const tags = document.getElementById('obra-tags').value.split(',').map(tag => tag.trim());
            
            const obraData = {
                titulo,
                tipo,
                descricao,
                capa: capaUrl,
                tags
            };

            if (capaFile) {
                obraData.capaFile = capaFile;
            }
            
            const updatedObra = await this.api.updateObra(obraId, obraData);
            
            if (!updatedObra) {
                throw new Error('Erro ao atualizar obra');
            }
            
            // Call generator to update files
            const success = await saveObraFiles(updatedObra);
            if (!success) {
                alert('Obra atualizada, mas houve um erro ao gerar os arquivos.');
            }
            
            alert('Obra atualizada com sucesso!');
            this.loadObras();
            this.showSection('obras');
            this.novaObraForm.reset();
            
            // Restore original form state
            const submitBtn = this.novaObraForm.querySelector('.btn-primary');
            submitBtn.textContent = 'Criar Obra';
            this.novaObraForm.onsubmit = (e) => {
                e.preventDefault();
                this.createNewObra();
            };
        } catch (error) {
            this.showError('Erro ao salvar obra', error.message);
        }
    }

    async createNewObra() {
        try {
            const titulo = document.getElementById('obra-titulo').value.trim();
            const tipo = document.getElementById('obra-tipo').value;
            const descricao = document.getElementById('obra-descricao').value.trim();
            const capaUrl = document.getElementById('obra-capa-url').value.trim();
            const capaFile = document.getElementById('obra-capa-file').files[0];
            const tags = document.getElementById('obra-tags').value.split(',').map(tag => tag.trim());
            
            if (!titulo || !descricao) {
                alert('Título e descrição são obrigatórios!');
                return;
            }
            
            const obraData = {
                titulo,
                tipo,
                descricao,
                capa: capaUrl,
                tags
            };

            if (capaFile) {
                obraData.capaFile = capaFile;
            }
            
            const novaObra = await this.api.createObra(obraData);
            
            if (!novaObra) {
                throw new Error('Erro ao criar obra - resposta vazia da API');
            }
            
            // Call generator to save files
            const success = await saveObraFiles(novaObra);
            
            if (success) {
                alert('Obra criada com sucesso!');
                this.loadObras();
                this.showSection('obras');
                this.novaObraForm.reset();
            } else {
                alert('Erro ao criar obra. Verifique o console para detalhes.');
            }
        } catch (error) {
            this.showError('Erro ao criar obra', error.message);
        }
    }

    async editCapitulo(obraId, capId) {
        try {
            const obras = await this.api.fetchObras();
            const obra = obras.find(o => o.id === obraId);
            
            if (!obra) return;
            
            const capitulo = obra.capitulos.find(c => c.id === capId);
            if (!capitulo) return;
            
            // Fill form with capitulo data
            document.getElementById('capitulo-titulo').value = capitulo.titulo;
            document.getElementById('capitulo-conteudo').value = capitulo.conteudo;
            
            // Show add capitulo modal for editing
            this.capitulosModal.style.display = 'none';
            this.addCapituloModal.style.display = 'flex';
            
            // Change button text
            const submitBtn = this.addCapituloForm.querySelector('.btn-primary');
            submitBtn.textContent = 'Salvar Alterações';
            
            // Update form submit handler
            this.addCapituloForm.onsubmit = (e) => {
                e.preventDefault();
                this.saveCapituloChanges(obraId, capId);
            };
        } catch (error) {
            this.showError('Erro ao editar capítulo', error.message);
        }
    }

    async saveCapituloChanges(obraId, capId) {
        try {
            const titulo = document.getElementById('capitulo-titulo').value.trim();
            const conteudo = document.getElementById('capitulo-conteudo').value.trim();
            
            const capituloData = {
                titulo,
                conteudo
            };
            
            // Update capitulo in API
            const updatedCapitulo = await this.api.updateCapitulo(obraId, capId, capituloData);
            
            if (!updatedCapitulo) {
                throw new Error('Erro ao atualizar capítulo');
            }
            
            // Update obra locally to include images
            const obras = await this.api.fetchObras();
            const obra = obras.find(o => o.id === obraId);
            
            if (!obra) return;
            
            const capituloIndex = obra.capitulos.findIndex(c => c.id === capId);
            if (capituloIndex === -1) return;
            
            // Call generator to update files
            const success = await saveObraFiles(obra);
            if (!success) {
                alert('Capítulo atualizado, mas houve um erro ao gerar os arquivos.');
            }
            
            // Close modal and reload capitulos list
            this.addCapituloModal.style.display = 'none';
            this.openCapitulosModal(obraId);
            
            // Reset form
            this.addCapituloForm.reset();
            this.imagePreview.innerHTML = '';
            
            // Restore button text
            const submitBtn = this.addCapituloForm.querySelector('.btn-primary');
            submitBtn.textContent = 'Publicar Capítulo';
            
            // Restore original form handler
            this.addCapituloForm.onsubmit = (e) => {
                e.preventDefault();
                this.addNewCapitulo(obraId);
            };
        } catch (error) {
            this.showError('Erro ao salvar capítulo', error.message);
        }
    }

    async deleteCapitulo(obraId, capId) {
        if (!confirm('Tem certeza que deseja excluir este capítulo?')) return;
        
        try {
            const success = await this.api.deleteCapitulo(obraId, capId);
            
            if (!success) {
                throw new Error('Erro ao excluir capítulo');
            }
            
            // Update obra locally
            const obras = await this.api.fetchObras();
            const obra = obras.find(o => o.id === obraId);
            
            if (!obra) return;
            
            // Call generator to update files
            const saveSuccess = await saveObraFiles(obra);
            if (!saveSuccess) {
                alert('Capítulo excluído, mas houve um erro ao gerar os arquivos.');
            }
            
            // Reload capitulos list
            this.openCapitulosModal(obraId);
        } catch (error) {
            this.showError('Erro ao excluir capítulo', error.message);
        }
    }

    async addNewCapitulo(obraId) {
        try {
            const titulo = document.getElementById('capitulo-titulo').value.trim();
            const conteudo = document.getElementById('capitulo-conteudo').value.trim();
            const imageFiles = this.capituloImagensInput.files;
            
            if (!titulo || !conteudo) {
                alert('Título e conteúdo são obrigatórios!');
                return;
            }
            
            const capituloData = {
                titulo,
                conteudo
            };
            
            const novoCapitulo = await this.api.addCapitulo(obraId, capituloData);
            
            if (!novoCapitulo) {
                throw new Error('Erro ao adicionar capítulo');
            }
            
            // Process images
            if (imageFiles.length > 0) {
                const obras = await this.api.fetchObras();
                const obra = obras.find(o => o.id === obraId);
                
                if (obra) {
                    const capituloIndex = obra.capitulos.findIndex(c => c.id === novoCapitulo.id);
                    if (capituloIndex !== -1) {
                        // Add images to capitulo
                        obra.capitulos[capituloIndex].imagens = Array.from(imageFiles).map(file => ({
                            file, // File object to be processed in saveObraFiles
                            name: file.name,
                            alt: `Ilustração do capítulo ${titulo}`
                        }));
                        
                        // Call generator to update files
                        const success = await saveObraFiles(obra);
                        if (!success) {
                            alert('Capítulo adicionado, mas houve um erro ao processar as imagens.');
                        }
                    }
                }
            }
            
            alert('Capítulo adicionado com sucesso!');
            // Close modal and reload capitulos list
            this.addCapituloModal.style.display = 'none';
            this.openCapitulosModal(obraId);
            this.addCapituloForm.reset();
            this.imagePreview.innerHTML = '';
        } catch (error) {
            this.showError('Erro ao adicionar capítulo', error.message);
        }
    }

    async loadUsers() {
        try {
            const users = await this.api.fetchUsers();
            
            this.usersTableBody.innerHTML = '';
            
            users.forEach(user => {
                // Admin can only see other admins and writers they created
                if (this.api.currentUser.role === 'admin') {
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td>${user.displayName}</td>
                        <td>${user.role === 'admin' ? 'Administrador' : 'Escritor'}</td>
                        <td>${this.formatDate(user.createdAt)}</td>
                        <td>
                            <button class="action-btn edit-btn" data-user-id="${user.id}">Editar</button>
                            ${user.id !== this.api.currentUser.id ? 
                                `<button class="action-btn delete-btn" data-user-id="${user.id}">Excluir</button>` : ''}
                        </td>
                    `;
                    this.usersTableBody.appendChild(tr);
                }
            });
            
            // Add event listeners to buttons
            document.querySelectorAll('.edit-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const userId = parseInt(btn.dataset.userId);
                    this.editUser(userId);
                });
            });
            
            document.querySelectorAll('.delete-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const userId = parseInt(btn.dataset.userId);
                    this.deleteUser(userId);
                });
            });
        } catch (error) {
            this.showError('Erro ao carregar usuários', error.message);
        }
    }

    async editUser(userId) {
        try {
            const users = await this.api.fetchUsers();
            const user = users.find(u => u.id === userId);
            
            if (!user) return;
            
            // Fill form with user data
            document.getElementById('new-user-username').value = user.username;
            document.getElementById('new-user-password').value = '';
            document.getElementById('new-user-role').value = user.role;
            document.getElementById('new-user-displayname').value = user.displayName;
            
            // Show add user modal for editing
            this.addUserModal.style.display = 'flex';
            
            // Change button text
            const submitBtn = this.addUserForm.querySelector('.btn-primary');
            submitBtn.textContent = 'Salvar Alterações';
            
            // Update form submit handler
            this.addUserForm.onsubmit = (e) => {
                e.preventDefault();
                this.saveUserChanges(userId);
            };
        } catch (error) {
            this.showError('Erro ao editar usuário', error.message);
        }
    }

    async saveUserChanges(userId) {
        try {
            const username = document.getElementById('new-user-username').value.trim();
            const password = document.getElementById('new-user-password').value;
            const role = document.getElementById('new-user-role').value;
            const displayName = document.getElementById('new-user-displayname').value.trim();
            
            const userData = {
                username,
                role,
                displayName
            };
            
            // If password was provided, add to object
            if (password) {
                userData.password = password;
            }
            
            const updatedUser = await this.api.updateUser(userId, userData);
            
            if (!updatedUser) {
                throw new Error('Erro ao atualizar usuário');
            }
            
            // If it's the current user, update display
            if (updatedUser.id === this.api.currentUser.id) {
                this.api.currentUser = updatedUser;
                this.updateUserDisplay();
            }
            
            // Close modal and reload users list
            this.addUserModal.style.display = 'none';
            this.loadUsers();
            
            // Reset form
            this.addUserForm.reset();
            
            // Restore button text
            const submitBtn = this.addUserForm.querySelector('.btn-primary');
            submitBtn.textContent = 'Criar Usuário';
            
            // Restore original form handler
            this.addUserForm.onsubmit = (e) => {
                e.preventDefault();
                this.createNewUser();
            };
        } catch (error) {
            this.showError('Erro ao salvar usuário', error.message);
        }
    }

    async deleteUser(userId) {
        if (!confirm('Tem certeza que deseja excluir este usuário?')) return;
        
        try {
            // Don't allow deleting yourself
            if (userId === this.api.currentUser.id) {
                alert('Você não pode excluir a si mesmo!');
                return;
            }
            
            const success = await this.api.deleteUser(userId);
            
            if (!success) {
                throw new Error('Erro ao excluir usuário');
            }
            
            // Reload users list
            this.loadUsers();
        } catch (error) {
            this.showError('Erro ao excluir usuário', error.message);
        }
    }

    async createNewUser() {
        try {
            const username = document.getElementById('new-user-username').value.trim();
            const password = document.getElementById('new-user-password').value;
            const role = document.getElementById('new-user-role').value;
            const displayName = document.getElementById('new-user-displayname').value.trim();
            
            if (!username || !password || !displayName) {
                alert('Todos os campos são obrigatórios!');
                return;
            }
            
            const userData = {
                username,
                password,
                role,
                displayName
            };
            
            const newUser = await this.api.createUser(userData);
            
            if (!newUser) {
                throw new Error('Erro ao criar usuário');
            }
            
            // Close modal and reload users list
            this.addUserModal.style.display = 'none';
            this.loadUsers();
            
            // Reset form
            this.addUserForm.reset();
        } catch (error) {
            this.showError('Erro ao criar usuário', error.message);
        }
    }

    // ========== Profile Methods ==========
    updateProfile() {
        const displayName = this.profileNameInput.value.trim();
        const avatar = this.profileAvatarInput.value.trim();
        const bio = this.profileBioInput.value.trim();
        
        if (!displayName) {
            alert('Nome de exibição é obrigatório!');
            return;
        }
        
        // Update user data
        this.api.currentUser.displayName = displayName;
        this.api.currentUser.avatar = avatar;
        this.api.currentUser.bio = bio;
        
        // Update display
        this.updateUserDisplay();
        
        // Here you could add an API call to update the user on the server
        alert('Perfil atualizado com sucesso! (Nota: alterações não persistidas no servidor)');
    }

    updatePassword() {
        const currentPassword = document.getElementById('current-password').value;
        const newPassword = document.getElementById('new-password').value;
        const confirmPassword = document.getElementById('confirm-password').value;
        
        if (newPassword !== confirmPassword) {
            alert('As novas senhas não coincidem!');
            return;
        }
        
        // Here you could add an API call to update the password on the server
        alert('Senha alterada com sucesso! (Nota: alterações não persistidas no servidor)');
        this.passwordForm.reset();
    }

    saveSettings() {
        const theme = document.getElementById('theme-select').value;
        const notifications = document.getElementById('email-notifications').checked;
        
        // Here you could save these settings (in a real system, it would be in localStorage or on the server)
        alert('Configurações salvas com sucesso!');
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

    handleImagePreview() {
        this.imagePreview.innerHTML = '';
        
        const files = this.capituloImagensInput.files;
        if (!files || files.length === 0) return;
        
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const reader = new FileReader();
            
            reader.onload = (e) => {
                const imgContainer = document.createElement('div');
                imgContainer.className = 'image-preview-item';
                imgContainer.innerHTML = `
                    <img src="${e.target.result}" alt="${file.name}">
                    <span class="remove-image" data-index="${i}">&times;</span>
                `;
                this.imagePreview.appendChild(imgContainer);
                
                // Add event listener to remove image
                imgContainer.querySelector('.remove-image').addEventListener('click', () => {
                    this.removeImageFromPreview(parseInt(imgContainer.querySelector('.remove-image').dataset.index));
                });
            };
            
            reader.readAsDataURL(file);
        }
    }

    removeImageFromPreview(index) {
        // Create new FileList without the removed image
        const dt = new DataTransfer();
        const files = this.capituloImagensInput.files;
        
        for (let i = 0; i < files.length; i++) {
            if (i !== index) {
                dt.items.add(files[i]);
            }
        }
        
        this.capituloImagensInput.files = dt.files;
        
        // Trigger change event to update preview
        const event = new Event('change');
        this.capituloImagensInput.dispatchEvent(event);
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    new CRAApp();
});