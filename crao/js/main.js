// crao/js/main.js
console.log('Script main.js carregado!');
import { saveObraFiles } from './generator.js';

// Configurações da API
const API_BASE_URL = 'https://craob.onrender.com/api';
let currentUser = null;
let authToken = null;

// Funções de autenticação
async function login(username, password) {
    try {
        const response = await fetch(`${API_BASE_URL}/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password })
        });

        if (!response.ok) {
            throw new Error('Credenciais inválidas');
        }

        const data = await response.json();
        authToken = data.token;
        currentUser = data.user;
        
        // Armazena o token e dados do usuário no localStorage
        localStorage.setItem('authToken', authToken);
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        
        return true;
    } catch (error) {
        console.error('Login error:', error);
        return false;
    }
}

async function logout() {
    try {
        await fetch(`${API_BASE_URL}/logout`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        // Limpa os dados de autenticação
        authToken = null;
        currentUser = null;
        localStorage.removeItem('authToken');
        localStorage.removeItem('currentUser');
        
        return true;
    } catch (error) {
        console.error('Logout error:', error);
        return false;
    }
}

function isAuthenticated() {
    return !!authToken || !!localStorage.getItem('authToken');
}

function getCurrentUser() {
    if (currentUser) return currentUser;
    
    const storedUser = localStorage.getItem('currentUser');
    if (storedUser) {
        currentUser = JSON.parse(storedUser);
        authToken = localStorage.getItem('authToken');
        return currentUser;
    }
    
    return null;
}

// Funções para interagir com a API
async function fetchObras() {
    try {
        const response = await fetch(`${API_BASE_URL}/obras`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('Erro ao carregar obras');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Fetch obras error:', error);
        return [];
    }
}

async function fetchUsers() {
    try {
        const response = await fetch(`${API_BASE_URL}/users`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('Erro ao carregar usuários');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Fetch users error:', error);
        return [];
    }
}

async function fetchActivities() {
    try {
        const response = await fetch(`${API_BASE_URL}/activities`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error('Erro ao carregar atividades');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Fetch activities error:', error);
        return [];
    }
}

async function createObra(obraData) {
    try {
        const response = await fetch(`${API_BASE_URL}/obras`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(obraData)
        });
        
        if (!response.ok) {
            throw new Error('Erro ao criar obra');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Create obra error:', error);
        return null;
    }
}

async function updateObra(obraId, obraData) {
    try {
        const response = await fetch(`${API_BASE_URL}/obras/${obraId}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(obraData)
        });
        
        if (!response.ok) {
            throw new Error('Erro ao atualizar obra');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Update obra error:', error);
        return null;
    }
}

async function addCapitulo(obraId, capituloData) {
    try {
        const response = await fetch(`${API_BASE_URL}/obras/${obraId}/capitulos`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(capituloData)
        });
        
        if (!response.ok) {
            throw new Error('Erro ao adicionar capítulo');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Add capitulo error:', error);
        return null;
    }
}

async function createUser(userData) {
    try {
        const response = await fetch(`${API_BASE_URL}/users`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(userData)
        });
        
        if (!response.ok) {
            throw new Error('Erro ao criar usuário');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Create user error:', error);
        return null;
    }
}

// Elementos do DOM
const loginContainer = document.getElementById('login-container');
const dashboardContainer = document.getElementById('dashboard-container');
const loginForm = document.getElementById('login-form');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const userRoleDisplay = document.getElementById('user-role-display');
const usernameDisplay = document.getElementById('username-display');
const logoutBtn = document.getElementById('logout-btn');
const menuItems = document.querySelectorAll('.sidebar-menu li');
const contentSections = document.querySelectorAll('.content-section');
const novaObraLi = document.getElementById('nova-obra-li');
const usuariosLi = document.getElementById('usuarios-li');
const totalObras = document.getElementById('total-obras');
const totalCapitulos = document.getElementById('total-capitulos');
const totalVisitas = document.getElementById('total-visitas');
const activityList = document.getElementById('activity-list');
const obrasGrid = document.getElementById('obras-grid');
const addObraBtn = document.getElementById('add-obra-btn');
const novaObraForm = document.getElementById('nova-obra-form');
const cancelObraBtn = document.getElementById('cancel-obra-btn');
const usersTableBody = document.getElementById('users-table-body');
const addUserBtn = document.getElementById('add-user-btn');
const addUserModal = document.getElementById('add-user-modal');
const addUserForm = document.getElementById('add-user-form');
const cancelUserBtn = document.getElementById('cancel-user-btn');
const capitulosModal = document.getElementById('capitulos-modal');
const modalObraTitle = document.getElementById('modal-obra-title');
const capitulosList = document.getElementById('capitulos-list');
const addCapituloBtn = document.getElementById('add-capitulo-btn');
const addCapituloModal = document.getElementById('add-capitulo-modal');
const addCapituloForm = document.getElementById('add-capitulo-form');
const cancelCapituloBtn = document.getElementById('cancel-capitulo-btn');
const imagePreview = document.getElementById('image-preview');
const capituloImagensInput = document.getElementById('capitulo-imagens');
const closeModalBtns = document.querySelectorAll('.close-modal');
const profileForm = document.getElementById('profile-form');
const passwordForm = document.getElementById('password-form');
const saveSettingsBtn = document.getElementById('save-settings-btn');
const profileNameInput = document.getElementById('profile-name');
const profileAvatarInput = document.getElementById('profile-avatar');
const profileBioInput = document.getElementById('profile-bio');

// Funções auxiliares
function generateId() {
    return Math.floor(Math.random() * 1000000);
}

function formatDate(date) {
    return new Date(date).toLocaleString();
}

function showSection(sectionId) {
    contentSections.forEach(section => {
        section.style.display = 'none';
    });
    
    document.getElementById(`${sectionId}-section`).style.display = 'block';
    
    // Atualiza o menu ativo
    menuItems.forEach(item => {
        item.classList.remove('active');
        if (item.dataset.section === sectionId) {
            item.classList.add('active');
        }
    });
    
    // Carrega os dados da seção quando ela é exibida
    if (sectionId === 'dashboard') {
        loadDashboard();
    } else if (sectionId === 'obras') {
        loadObras();
    } else if (sectionId === 'usuarios') {
        loadUsers();
    }
}

async function loadDashboard() {
    try {
        const [obras, activities] = await Promise.all([
            fetchObras(),
            fetchActivities()
        ]);
        
        // Atualiza estatísticas
        totalObras.textContent = obras.length;
        
        let totalCaps = 0;
        obras.forEach(obra => {
            totalCaps += obra.capitulos.length;
        });
        totalCapitulos.textContent = totalCaps;
        
        // Atividade recente
        activityList.innerHTML = '';
        const recentActivities = activities.slice(0, 5);
        
        recentActivities.forEach(activity => {
            const li = document.createElement('li');
            li.innerHTML = `
                <i class="fas fa-${activity.type === 'login' ? 'sign-in-alt' : activity.type === 'obra' ? 'book' : 'file-alt'}"></i>
                <div>
                    <p>${activity.message}</p>
                    <small>${formatDate(activity.timestamp)}</small>
                </div>
            `;
            activityList.appendChild(li);
        });
    } catch (error) {
        console.error('Load dashboard error:', error);
        alert('Erro ao carregar dashboard');
    }
}

async function loadObras() {
    try {
        const obras = await fetchObras();
        const users = await fetchUsers();
        
        obrasGrid.innerHTML = '';
        
        // Filtra obras do usuário atual (se for escritor)
        let obrasToShow = [];
        if (currentUser.role === 'escritor') {
            obrasToShow = obras.filter(obra => obra.autorId === currentUser.id);
        } else {
            obrasToShow = [...obras];
        }
        
        obrasToShow.forEach(obra => {
            const autor = users.find(u => u.id === obra.autorId);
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
                        ${currentUser.role === 'admin' || obra.autorId === currentUser.id ? 
                            `<button class="btn-secondary edit-obra" data-obra-id="${obra.id}">Editar</button>` : ''}
                    </div>
                </div>
            `;
            obrasGrid.appendChild(obraCard);
        });
        
        // Adiciona event listeners aos botões
        document.querySelectorAll('.manage-capitulos').forEach(btn => {
            btn.addEventListener('click', function() {
                const obraId = parseInt(this.dataset.obraId);
                openCapitulosModal(obraId);
            });
        });
        
        document.querySelectorAll('.edit-obra').forEach(btn => {
            btn.addEventListener('click', function() {
                const obraId = parseInt(this.dataset.obraId);
                editObra(obraId);
            });
        });
    } catch (error) {
        console.error('Load obras error:', error);
        alert('Erro ao carregar obras');
    }
}

async function openCapitulosModal(obraId) {
    try {
        const obras = await fetchObras();
        const obra = obras.find(o => o.id === obraId);
        
        if (!obra) return;
        
        modalObraTitle.textContent = `Gerenciar Capítulos: ${obra.titulo}`;
        capitulosList.innerHTML = '';
        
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
            capitulosList.appendChild(capItem);
        });
        
        // Armazena o ID da obra no modal para uso posterior
        capitulosModal.dataset.obraId = obraId;
        capitulosModal.style.display = 'flex';
        
        // Adiciona event listeners aos botões de editar/excluir
        document.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const capId = parseInt(this.dataset.capId);
                editCapitulo(obraId, capId);
            });
        });
        
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const capId = parseInt(this.dataset.capId);
                deleteCapitulo(obraId, capId);
            });
        });
    } catch (error) {
        console.error('Open capitulos modal error:', error);
        alert('Erro ao abrir modal de capítulos');
    }
}

async function editObra(obraId) {
    try {
        const obras = await fetchObras();
        const obra = obras.find(o => o.id === obraId);
        
        if (!obra) return;
        
        // Preenche o formulário com os dados da obra
        document.getElementById('obra-titulo').value = obra.titulo;
        document.getElementById('obra-tipo').value = obra.tipo;
        document.getElementById('obra-descricao').value = obra.descricao;
        document.getElementById('obra-capa').value = obra.capa;
        document.getElementById('obra-tags').value = obra.tags.join(', ');
        
        // Mostra a seção de nova obra (que será usada para edição)
        showSection('nova-obra');
        
        // Altera o texto do botão para "Salvar Alterações"
        const submitBtn = novaObraForm.querySelector('.btn-primary');
        submitBtn.textContent = 'Salvar Alterações';
        
        // Remove qualquer listener anterior e adiciona um novo para salvar as alterações
        novaObraForm.onsubmit = null;
        novaObraForm.onsubmit = function(e) {
            e.preventDefault();
            saveObraChanges(obraId);
        };
    } catch (error) {
        console.error('Edit obra error:', error);
        alert('Erro ao editar obra');
    }
}

async function saveObraChanges(obraId) {
    try {
        const titulo = document.getElementById('obra-titulo').value.trim();
        const tipo = document.getElementById('obra-tipo').value;
        const descricao = document.getElementById('obra-descricao').value.trim();
        const capa = document.getElementById('obra-capa').value.trim();
        const tags = document.getElementById('obra-tags').value.split(',').map(tag => tag.trim());
        
        const obraData = {
            titulo,
            tipo,
            descricao,
            capa,
            tags
        };
        
        const updatedObra = await updateObra(obraId, obraData);
        
        if (!updatedObra) {
            throw new Error('Erro ao atualizar obra');
        }
        
        // Chama o generator para atualizar os arquivos
        const success = await saveObraFiles(updatedObra);
        if (!success) {
            alert('Obra atualizada, mas houve um erro ao gerar os arquivos.');
        }
        
        // Recarrega a lista de obras
        loadObras();
        showSection('obras');
        
        // Reseta o formulário
        novaObraForm.reset();
        
        // Restaura o texto do botão para "Criar Obra"
        const submitBtn = novaObraForm.querySelector('.btn-primary');
        submitBtn.textContent = 'Criar Obra';
        
        // Restaura o listener original
        novaObraForm.onsubmit = function(e) {
            e.preventDefault();
            createNewObra();
        };
    } catch (error) {
        console.error('Save obra changes error:', error);
        alert('Erro ao salvar alterações da obra');
    }
}

async function editCapitulo(obraId, capId) {
    try {
        const obras = await fetchObras();
        const obra = obras.find(o => o.id === obraId);
        
        if (!obra) return;
        
        const capitulo = obra.capitulos.find(c => c.id === capId);
        if (!capitulo) return;
        
        // Preenche o formulário com os dados do capítulo
        document.getElementById('capitulo-titulo').value = capitulo.titulo;
        document.getElementById('capitulo-conteudo').value = capitulo.conteudo;
        
        // Mostra o modal de adicionar capítulo (que será usado para edição)
        capitulosModal.style.display = 'none';
        addCapituloModal.style.display = 'flex';
        
        // Altera o texto do botão para "Salvar Alterações"
        const submitBtn = addCapituloForm.querySelector('.btn-primary');
        submitBtn.textContent = 'Salvar Alterações';
        
        // Remove qualquer listener anterior e adiciona um novo para salvar as alterações
        addCapituloForm.onsubmit = null;
        addCapituloForm.onsubmit = function(e) {
            e.preventDefault();
            saveCapituloChanges(obraId, capId);
        };
    } catch (error) {
        console.error('Edit capitulo error:', error);
        alert('Erro ao editar capítulo');
    }
}

async function saveCapituloChanges(obraId, capId) {
    try {
        const titulo = document.getElementById('capitulo-titulo').value.trim();
        const conteudo = document.getElementById('capitulo-conteudo').value.trim();
        
        const capituloData = {
            titulo,
            conteudo
        };
        
        // Atualiza o capítulo na API
        const updatedCapitulo = await updateCapitulo(obraId, capId, capituloData);
        
        if (!updatedCapitulo) {
            throw new Error('Erro ao atualizar capítulo');
        }
        
        // Atualiza a obra localmente para incluir as imagens
        const obras = await fetchObras();
        const obra = obras.find(o => o.id === obraId);
        
        if (!obra) return;
        
        const capituloIndex = obra.capitulos.findIndex(c => c.id === capId);
        if (capituloIndex === -1) return;
        
        // Chama o generator para atualizar os arquivos
        const success = await saveObraFiles(obra);
        if (!success) {
            alert('Capítulo atualizado, mas houve um erro ao gerar os arquivos.');
        }
        
        // Fecha o modal e recarrega a lista de capítulos
        addCapituloModal.style.display = 'none';
        openCapitulosModal(obraId);
        
        // Reseta o formulário
        addCapituloForm.reset();
        imagePreview.innerHTML = '';
        
        // Restaura o texto do botão para "Publicar Capítulo"
        const submitBtn = addCapituloForm.querySelector('.btn-primary');
        submitBtn.textContent = 'Publicar Capítulo';
        
        // Restaura o listener original
        addCapituloForm.onsubmit = function(e) {
            e.preventDefault();
            addNewCapitulo(obraId);
        };
    } catch (error) {
        console.error('Save capitulo changes error:', error);
        alert('Erro ao salvar alterações do capítulo');
    }
}

async function deleteCapitulo(obraId, capId) {
    if (!confirm('Tem certeza que deseja excluir este capítulo?')) return;
    
    try {
        const success = await deleteCapituloFromAPI(obraId, capId);
        
        if (!success) {
            throw new Error('Erro ao excluir capítulo');
        }
        
        // Atualiza a obra localmente
        const obras = await fetchObras();
        const obra = obras.find(o => o.id === obraId);
        
        if (!obra) return;
        
        // Chama o generator para atualizar os arquivos
        const saveSuccess = await saveObraFiles(obra);
        if (!saveSuccess) {
            alert('Capítulo excluído, mas houve um erro ao gerar os arquivos.');
        }
        
        // Recarrega a lista de capítulos
        openCapitulosModal(obraId);
    } catch (error) {
        console.error('Delete capitulo error:', error);
        alert('Erro ao excluir capítulo');
    }
}

async function loadUsers() {
    try {
        const users = await fetchUsers();
        
        usersTableBody.innerHTML = '';
        
        users.forEach(user => {
            // Admin só pode ver outros admins e escritores que ele criou (se aplicável)
            if (currentUser.role === 'admin') {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${user.displayName}</td>
                    <td>${user.role === 'admin' ? 'Administrador' : 'Escritor'}</td>
                    <td>${formatDate(user.createdAt)}</td>
                    <td>
                        <button class="action-btn edit-btn" data-user-id="${user.id}">Editar</button>
                        ${user.id !== currentUser.id ? `<button class="action-btn delete-btn" data-user-id="${user.id}">Excluir</button>` : ''}
                    </td>
                `;
                usersTableBody.appendChild(tr);
            }
        });
        
        // Adiciona event listeners aos botões
        document.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const userId = parseInt(this.dataset.userId);
                editUser(userId);
            });
        });
        
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const userId = parseInt(this.dataset.userId);
                deleteUser(userId);
            });
        });
    } catch (error) {
        console.error('Load users error:', error);
        alert('Erro ao carregar usuários');
    }
}

async function editUser(userId) {
    try {
        const users = await fetchUsers();
        const user = users.find(u => u.id === userId);
        
        if (!user) return;
        
        // Preenche o formulário com os dados do usuário
        document.getElementById('new-user-username').value = user.username;
        document.getElementById('new-user-password').value = '';
        document.getElementById('new-user-role').value = user.role;
        document.getElementById('new-user-displayname').value = user.displayName;
        
        // Mostra o modal de adicionar usuário (que será usado para edição)
        addUserModal.style.display = 'flex';
        
        // Altera o texto do botão para "Salvar Alterações"
        const submitBtn = addUserForm.querySelector('.btn-primary');
        submitBtn.textContent = 'Salvar Alterações';
        
        // Remove qualquer listener anterior e adiciona um novo para salvar as alterações
        addUserForm.onsubmit = null;
        addUserForm.onsubmit = function(e) {
            e.preventDefault();
            saveUserChanges(userId);
        };
    } catch (error) {
        console.error('Edit user error:', error);
        alert('Erro ao editar usuário');
    }
}

async function saveUserChanges(userId) {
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
        
        // Se a senha foi fornecida, adiciona ao objeto
        if (password) {
            userData.password = password;
        }
        
        const updatedUser = await updateUser(userId, userData);
        
        if (!updatedUser) {
            throw new Error('Erro ao atualizar usuário');
        }
        
        // Se for o usuário atual, atualiza também a exibição
        if (updatedUser.id === currentUser.id) {
            currentUser = updatedUser;
            updateUserDisplay();
        }
        
        // Fecha o modal e recarrega a lista de usuários
        addUserModal.style.display = 'none';
        loadUsers();
        
        // Reseta o formulário
        addUserForm.reset();
        
        // Restaura o texto do botão para "Criar Usuário"
        const submitBtn = addUserForm.querySelector('.btn-primary');
        submitBtn.textContent = 'Criar Usuário';
        
        // Restaura o listener original
        addUserForm.onsubmit = function(e) {
            e.preventDefault();
            createNewUser();
        };
    } catch (error) {
        console.error('Save user changes error:', error);
        alert('Erro ao salvar alterações do usuário');
    }
}

async function deleteUser(userId) {
    if (!confirm('Tem certeza que deseja excluir este usuário?')) return;
    
    try {
        // Não permite excluir a si mesmo
        if (userId === currentUser.id) {
            alert('Você não pode excluir a si mesmo!');
            return;
        }
        
        const success = await deleteUserFromAPI(userId);
        
        if (!success) {
            throw new Error('Erro ao excluir usuário');
        }
        
        // Recarrega a lista de usuários
        loadUsers();
    } catch (error) {
        console.error('Delete user error:', error);
        alert('Erro ao excluir usuário');
    }
}

function updateUserDisplay() {
    if (!currentUser) return;
    
    userRoleDisplay.textContent = currentUser.role === 'admin' ? 'Administrador' : 'Escritor';
    usernameDisplay.textContent = currentUser.displayName;
    
    // Atualiza o menu de acordo com o tipo de usuário
    novaObraLi.style.display = 'block';
    usuariosLi.style.display = currentUser.role === 'admin' ? 'block' : 'none';
    
    // Atualiza o formulário de perfil
    if (profileForm) {
        profileNameInput.value = currentUser.displayName;
        profileAvatarInput.value = currentUser.avatar || '';
        profileBioInput.value = currentUser.bio || '';
    }
}

// Event Listeners
loginForm.addEventListener('submit', async function(e) {
    e.preventDefault();
    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    const success = await login(username, password);
    if (success) {
        currentUser = getCurrentUser();
        if (!currentUser) {
            alert('Erro ao carregar dados do usuário');
            return;
        }

        updateUserDisplay();
        loginContainer.style.display = 'none';
        dashboardContainer.style.display = 'flex';
        showSection('dashboard');
    } else {
        alert('Credenciais inválidas!');
    }
});

logoutBtn.addEventListener('click', async function() {
    const success = await logout();
    
    if (success) {
        // Reseta o formulário de login
        loginForm.reset();
        
        // Mostra a tela de login
        dashboardContainer.style.display = 'none';
        loginContainer.style.display = 'flex';
    } else {
        alert('Erro ao fazer logout');
    }
});

menuItems.forEach(item => {
    if (item.id !== 'logout-btn') {
        item.addEventListener('click', function() {
            const section = this.dataset.section;
            showSection(section);
        });
    }
});

addObraBtn.addEventListener('click', function() {
    showSection('nova-obra');
});

novaObraForm.addEventListener('submit', function(e) {
    e.preventDefault();
    createNewObra();
});

async function createNewObra() {
    try {
        const titulo = document.getElementById('obra-titulo').value.trim();
        const tipo = document.getElementById('obra-tipo').value;
        const descricao = document.getElementById('obra-descricao').value.trim();
        const capa = document.getElementById('obra-capa').value.trim();
        const tags = document.getElementById('obra-tags').value.split(',').map(tag => tag.trim());
        
        if (!titulo || !descricao) {
            alert('Título e descrição são obrigatórios!');
            return;
        }
        
        const obraData = {
            titulo,
            tipo,
            descricao,
            capa,
            tags
        };
        
        const novaObra = await createObra(obraData);
        
        if (!novaObra) {
            throw new Error('Erro ao criar obra - resposta vazia da API');
        }
        
        console.log('Obra criada na API, salvando arquivos...', novaObra);
        
        // Chama o generator para salvar os arquivos
        const success = await saveObraFiles(novaObra);
        console.log('Resultado do saveObraFiles:', success);
        
        if (success) {
            alert('Obra criada com sucesso!');
            loadObras();
            showSection('obras');
            novaObraForm.reset();
        } else {
            alert('Erro ao criar obra. Verifique o console para detalhes.');
        }
    } catch (error) {
        console.error('Create new obra error:', error);
        alert(`Erro ao criar nova obra: ${error.message}`);
    }
}

cancelObraBtn.addEventListener('click', function() {
    novaObraForm.reset();
    showSection('obras');
});

addUserBtn.addEventListener('click', function() {
    addUserForm.reset();
    addUserModal.style.display = 'flex';
});

addUserForm.addEventListener('submit', function(e) {
    e.preventDefault();
    createNewUser();
});

async function createNewUser() {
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
        
        const newUser = await createUser(userData);
        
        if (!newUser) {
            throw new Error('Erro ao criar usuário');
        }
        
        // Fecha o modal e recarrega a lista de usuários
        addUserModal.style.display = 'none';
        loadUsers();
        
        // Reseta o formulário
        addUserForm.reset();
    } catch (error) {
        console.error('Create new user error:', error);
        alert('Erro ao criar novo usuário');
    }
}

cancelUserBtn.addEventListener('click', function() {
    addUserForm.reset();
    addUserModal.style.display = 'none';
});

addCapituloBtn.addEventListener('click', function() {
    const obraId = parseInt(capitulosModal.dataset.obraId);
    if (!obraId) return;
    
    addCapituloForm.reset();
    imagePreview.innerHTML = '';
    addCapituloModal.style.display = 'flex';
});

addCapituloForm.addEventListener('submit', function(e) {
    e.preventDefault();
    const obraId = parseInt(capitulosModal.dataset.obraId);
    if (!obraId) return;
    
    addNewCapitulo(obraId);
});

async function addNewCapitulo(obraId) {
    try {
        const titulo = document.getElementById('capitulo-titulo').value.trim();
        const conteudo = document.getElementById('capitulo-conteudo').value.trim();
        const imageFiles = capituloImagensInput.files;
        
        if (!titulo || !conteudo) {
            alert('Título e conteúdo são obrigatórios!');
            return;
        }
        
        const capituloData = {
            titulo,
            conteudo
        };
        
        const novoCapitulo = await addCapitulo(obraId, capituloData);
        
        if (!novoCapitulo) {
            throw new Error('Erro ao adicionar capítulo');
        }
        
        // Processa as imagens
        if (imageFiles.length > 0) {
            const obras = await fetchObras();
            const obra = obras.find(o => o.id === obraId);
            
            if (obra) {
                const capituloIndex = obra.capitulos.findIndex(c => c.id === novoCapitulo.id);
                if (capituloIndex !== -1) {
                    // Adiciona as imagens ao capítulo
                    obra.capitulos[capituloIndex].imagens = Array.from(imageFiles).map(file => ({
                        file, // Objeto File que será processado no saveObraFiles
                        name: file.name,
                        alt: `Ilustração do capítulo ${titulo}`
                    }));
                    
                    // Chama o generator para atualizar os arquivos
                    const success = await saveObraFiles(obra);
                    if (!success) {
                        alert('Capítulo adicionado, mas houve um erro ao processar as imagens.');
                    }
                }
            }
        }
        
        alert('Capítulo adicionado com sucesso!');
        // Fecha o modal e recarrega a lista de capítulos
        addCapituloModal.style.display = 'none';
        openCapitulosModal(obraId);
        addCapituloForm.reset();
        imagePreview.innerHTML = '';
    } catch (error) {
        console.error('Add new capitulo error:', error);
        alert('Erro ao adicionar novo capítulo');
    }
}

cancelCapituloBtn.addEventListener('click', function() {
    addCapituloForm.reset();
    imagePreview.innerHTML = '';
    addCapituloModal.style.display = 'none';
});

capituloImagensInput.addEventListener('change', function() {
    imagePreview.innerHTML = '';
    
    const files = this.files;
    if (!files || files.length === 0) return;
    
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const reader = new FileReader();
        
        reader.onload = function(e) {
            const imgContainer = document.createElement('div');
            imgContainer.className = 'image-preview-item';
            imgContainer.innerHTML = `
                <img src="${e.target.result}" alt="${file.name}">
                <span class="remove-image" data-index="${i}">&times;</span>
            `;
            imagePreview.appendChild(imgContainer);
            
            // Adiciona event listener para remover a imagem
            imgContainer.querySelector('.remove-image').addEventListener('click', function() {
                removeImageFromPreview(parseInt(this.dataset.index));
            });
        };
        
        reader.readAsDataURL(file);
    }
});

function removeImageFromPreview(index) {
    // Cria um novo FileList sem a imagem removida
    const dt = new DataTransfer();
    const files = capituloImagensInput.files;
    
    for (let i = 0; i < files.length; i++) {
        if (i !== index) {
            dt.items.add(files[i]);
        }
    }
    
    capituloImagensInput.files = dt.files;
    
    // Dispara o evento change para atualizar a pré-visualização
    const event = new Event('change');
    capituloImagensInput.dispatchEvent(event);
}

closeModalBtns.forEach(btn => {
    btn.addEventListener('click', function() {
        this.closest('.modal').style.display = 'none';
    });
});

// Fecha o modal quando clica fora do conteúdo
window.addEventListener('click', function(e) {
    if (e.target.classList.contains('modal')) {
        e.target.style.display = 'none';
    }
});

profileForm.addEventListener('submit', function(e) {
    e.preventDefault();
    
    const displayName = profileNameInput.value.trim();
    const avatar = profileAvatarInput.value.trim();
    const bio = profileBioInput.value.trim();
    
    if (!displayName) {
        alert('Nome de exibição é obrigatório!');
        return;
    }
    
    // Atualiza os dados do usuário
    currentUser.displayName = displayName;
    currentUser.avatar = avatar;
    currentUser.bio = bio;
    
    // Atualiza a exibição
    updateUserDisplay();
    
    // Aqui você poderia adicionar uma chamada para atualizar o usuário no servidor
    alert('Perfil atualizado com sucesso! (Nota: alterações não persistidas no servidor)');
});

passwordForm.addEventListener('submit', function(e) {
    e.preventDefault();
    
    const currentPassword = document.getElementById('current-password').value;
    const newPassword = document.getElementById('new-password').value;
    const confirmPassword = document.getElementById('confirm-password').value;
    
    if (newPassword !== confirmPassword) {
        alert('As novas senhas não coincidem!');
        return;
    }
    
    // Aqui você poderia adicionar uma chamada para atualizar a senha no servidor
    alert('Senha alterada com sucesso! (Nota: alterações não persistidas no servidor)');
    passwordForm.reset();
});

saveSettingsBtn.addEventListener('click', function() {
    const theme = document.getElementById('theme-select').value;
    const notifications = document.getElementById('email-notifications').checked;
    
    // Aqui você poderia salvar essas configurações (em um sistema real, seria no localStorage ou no servidor)
    alert('Configurações salvas com sucesso!');
});

// Tab functionality
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', function() {
        const tabId = this.dataset.tab;
        
        // Ativa a aba clicada
        document.querySelectorAll('.tab-btn').forEach(tb => tb.classList.remove('active'));
        this.classList.add('active');
        
        // Mostra o conteúdo correspondente
        document.querySelectorAll('.tab-content').forEach(tc => tc.classList.remove('active'));
        document.getElementById(`${tabId}-tab`).classList.add('active');
    });
});

// Funções auxiliares para interação com a API
async function updateCapitulo(obraId, capId, capituloData) {
    try {
        const response = await fetch(`${API_BASE_URL}/obras/${obraId}/capitulos/${capId}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(capituloData)
        });
        
        if (!response.ok) {
            throw new Error('Erro ao atualizar capítulo');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Update capitulo error:', error);
        return null;
    }
}

async function deleteCapituloFromAPI(obraId, capId) {
    try {
        const response = await fetch(`${API_BASE_URL}/obras/${obraId}/capitulos/${capId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        return response.ok;
    } catch (error) {
        console.error('Delete capitulo from API error:', error);
        return false;
    }
}

async function updateUser(userId, userData) {
    try {
        const response = await fetch(`${API_BASE_URL}/users/${userId}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(userData)
        });
        
        if (!response.ok) {
            throw new Error('Erro ao atualizar usuário');
        }
        
        return await response.json();
    } catch (error) {
        console.error('Update user error:', error);
        return null;
    }
}

async function deleteUserFromAPI(userId) {
    try {
        const response = await fetch(`${API_BASE_URL}/users/${userId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        return response.ok;
    } catch (error) {
        console.error('Delete user from API error:', error);
        return false;
    }
}

// Inicialização
if (loginContainer && dashboardContainer) {
    // Verifica se o usuário já está autenticado
    if (isAuthenticated()) {
        currentUser = getCurrentUser();
        if (currentUser) {
            updateUserDisplay();
            loginContainer.style.display = 'none';
            dashboardContainer.style.display = 'flex';
            showSection('dashboard');
        } else {
            // Dados inválidos, faz logout
            logout();
            loginContainer.style.display = 'flex';
            dashboardContainer.style.display = 'none';
        }
    } else {
        loginContainer.style.display = 'flex';
        dashboardContainer.style.display = 'none';
    }
}