// crao/js/main.js
console.log('Script main.js carregado!');

import { 
    initAuthModule, 
    authenticate, 
    isAuthenticated, 
    getCurrentUser, 
    logout,
    updateUserPassword,
    getUsers,
    updateUsers
} from './auth.js';

// Dados iniciais (simulando um banco de dados)
const initialUsers = [
    { id: 1, username: 'admin', password: '123', role: 'admin', displayName: 'Administrador', avatar: '', bio: '' },
    { id: 2, username: 'escritor1', password: '123', role: 'escritor', displayName: 'Escritor 1', avatar: '', bio: '' }
];

// Inicializa o módulo de autenticação com os dados de usuários
initAuthModule(initialUsers);

// Mantém uma cópia local dos usuários para outras partes do sistema
let users = [...initialUsers];
let obras = [
    { 
        id: 1, 
        titulo: 'Minha Primeira LN', 
        tipo: 'LN', 
        descricao: 'Uma light novel incrível sobre aventuras fantásticas.', 
        capa: 'https://via.placeholder.com/300x200', 
        tags: ['fantasia', 'aventura'], 
        autorId: 2,
        capitulos: [
            { id: 1, titulo: 'Capítulo 1: O Começo', conteudo: 'Conteúdo do capítulo 1...', imagens: [] },
            { id: 2, titulo: 'Capítulo 2: A Jornada', conteudo: 'Conteúdo do capítulo 2...', imagens: [] }
        ]
    }
];

let currentUser = null;
let activityLog = [
    { id: 1, type: 'login', userId: 1, timestamp: new Date(), message: 'Admin fez login no sistema' },
    { id: 2, type: 'obra', userId: 2, timestamp: new Date(), message: 'Escritor 1 publicou uma nova obra: Minha Primeira LN' },
    { id: 3, type: 'capitulo', userId: 2, timestamp: new Date(), message: 'Escritor 1 adicionou um novo capítulo à obra Minha Primeira LN' }
];

// Função para sincronizar usuários entre módulos
function syncUsers() {
    updateUsers(users);
}


// Adicione após as outras importações
import { saveObraFiles } from './generator.js';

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

// crao/js/main.js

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

function loadDashboard() {
    // Atualiza estatísticas
    totalObras.textContent = obras.length;
    
    let totalCaps = 0;
    obras.forEach(obra => {
        totalCaps += obra.capitulos.length;
    });
    totalCapitulos.textContent = totalCaps;
    
    // Atividade recente
    activityList.innerHTML = '';
    const recentActivities = [...activityLog].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 5);
    
    recentActivities.forEach(activity => {
        const user = users.find(u => u.id === activity.userId);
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
}

function loadObras() {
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
}

function openCapitulosModal(obraId) {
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
}

function editObra(obraId) {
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
}

function saveObraChanges(obraId) {
    const obraIndex = obras.findIndex(o => o.id === obraId);
    if (obraIndex === -1) return;
    
    const obra = obras[obraIndex];
    
    // Atualiza os dados da obra
    obra.titulo = document.getElementById('obra-titulo').value;
    obra.tipo = document.getElementById('obra-tipo').value;
    obra.descricao = document.getElementById('obra-descricao').value;
    obra.capa = document.getElementById('obra-capa').value;
    obra.tags = document.getElementById('obra-tags').value.split(',').map(tag => tag.trim());
    
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'obra',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} atualizou a obra ${obra.titulo}`
    });

    // Chama o generator para atualizar os arquivos
    saveObraFiles(obra).then(success => {
        if (!success) {
            alert('Obra atualizada, mas houve um erro ao gerar os arquivos.');
        }
    });
    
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
}

function editCapitulo(obraId, capId) {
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
}

function saveCapituloChanges(obraId, capId) {
    const obra = obras.find(o => o.id === obraId);
    if (!obra) return;
    
    const capituloIndex = obra.capitulos.findIndex(c => c.id === capId);
    if (capituloIndex === -1) return;
    
    // Atualiza os dados do capítulo
    obra.capitulos[capituloIndex].titulo = document.getElementById('capitulo-titulo').value;
    obra.capitulos[capituloIndex].conteudo = document.getElementById('capitulo-conteudo').value;
    
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'capitulo',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} atualizou um capítulo da obra ${obra.titulo}`
    });

    // Chama o generator para atualizar os arquivos
    saveObraFiles(obra).then(success => {
        if (!success) {
            alert('Capítulo atualizado, mas houve um erro ao gerar os arquivos.');
        }
    });
    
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
}

function deleteCapitulo(obraId, capId) {
    if (!confirm('Tem certeza que deseja excluir este capítulo?')) return;
    
    const obra = obras.find(o => o.id === obraId);
    if (!obra) return;
    
    const capituloIndex = obra.capitulos.findIndex(c => c.id === capId);
    if (capituloIndex === -1) return;
    
    // Remove o capítulo
    const deletedCapitulo = obra.capitulos.splice(capituloIndex, 1)[0];
    
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'capitulo',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} excluiu o capítulo "${deletedCapitulo.titulo}" da obra ${obra.titulo}`
    });

    // Chama o generator para atualizar os arquivos
    saveObraFiles(obra).then(success => {
        if (!success) {
            alert('Capítulo excluído, mas houve um erro ao gerar os arquivos.');
        }
    });
    
    // Recarrega a lista de capítulos
    openCapitulosModal(obraId);
}

function loadUsers() {
    usersTableBody.innerHTML = '';
    
    users.forEach(user => {
        // Admin só pode ver outros admins e escritores que ele criou (se aplicável)
        if (currentUser.role === 'admin') {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${user.displayName}</td>
                <td>${user.role === 'admin' ? 'Administrador' : 'Escritor'}</td>
                <td>${formatDate(new Date())}</td>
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
}

function editUser(userId) {
    const user = users.find(u => u.id === userId);
    if (!user) return;
    
    // Preenche o formulário com os dados do usuário
    document.getElementById('new-user-username').value = user.username;
    document.getElementById('new-user-password').value = user.password;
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
}

function saveUserChanges(userId) {
    const userIndex = users.findIndex(u => u.id === userId);
    if (userIndex === -1) return;
    
    // Atualiza os dados do usuário
    users[userIndex].username = document.getElementById('new-user-username').value;
    users[userIndex].password = document.getElementById('new-user-password').value;
    users[userIndex].role = document.getElementById('new-user-role').value;
    users[userIndex].displayName = document.getElementById('new-user-displayname').value;
    
    // Se for o usuário atual, atualiza também a exibição
    if (users[userIndex].id === currentUser.id) {
        currentUser = users[userIndex];
        updateUserDisplay();
    }
    
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'user',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} atualizou o usuário ${users[userIndex].displayName}`
    });
    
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
}

function deleteUser(userId) {
    if (!confirm('Tem certeza que deseja excluir este usuário?')) return;
    
    const userIndex = users.findIndex(u => u.id === userId);
    if (userIndex === -1) return;
    
    // Não permite excluir a si mesmo
    if (users[userIndex].id === currentUser.id) {
        alert('Você não pode excluir a si mesmo!');
        return;
    }
    
    // Verifica se o usuário tem obras
    const userObras = obras.filter(o => o.autorId === userId);
    if (userObras.length > 0) {
        alert('Este usuário possui obras associadas e não pode ser excluído!');
        return;
    }
    
    // Remove o usuário
    const deletedUser = users.splice(userIndex, 1)[0];
    
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'user',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} excluiu o usuário ${deletedUser.displayName}`
    });
    
    // Recarrega a lista de usuários
    loadUsers();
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
loginForm.addEventListener('submit', function(e) {
    e.preventDefault();
    
    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    
    if (authenticate(username, password)) {
        currentUser = getCurrentUser();
        
        // Registra a atividade
        activityLog.push({
            id: generateId(),
            type: 'login',
            userId: currentUser.id,
            timestamp: new Date(),
            message: `${currentUser.displayName} fez login no sistema`
        });
        
        // Atualiza a exibição do usuário
        updateUserDisplay();
        
        // Mostra o dashboard
        loginContainer.style.display = 'none';
        dashboardContainer.style.display = 'flex';
        
        // Mostra a seção inicial
        showSection('dashboard');
    } else {
        alert('Credenciais inválidas!');
    }
});

logoutBtn.addEventListener('click', function() {
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'logout',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} saiu do sistema`
    });
    
    // Limpa o usuário atual e faz logout
    currentUser = null;
    logout();
    
    // Reseta o formulário de login
    loginForm.reset();
    
    // Mostra a tela de login
    dashboardContainer.style.display = 'none';
    loginContainer.style.display = 'flex';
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

function createNewObra() {
    const titulo = document.getElementById('obra-titulo').value.trim();
    const tipo = document.getElementById('obra-tipo').value;
    const descricao = document.getElementById('obra-descricao').value.trim();
    const capaInput = document.getElementById('obra-capa-file');
    const capaUrl = document.getElementById('obra-capa-url').value.trim();
    const tags = document.getElementById('obra-tags').value.split(',').map(tag => tag.trim());
    
    if (!titulo || !descricao) {
        alert('Título e descrição são obrigatórios!');
        return;
    }
    
    const novaObra = {
        id: generateId(),
        titulo,
        tipo,
        descricao,
        capa: capaInput.files.length > 0 ? '' : capaUrl,
        capaFile: capaInput.files.length > 0 ? capaInput.files[0] : null,
        tags,
        autorId: currentUser.id,
        autor: currentUser.displayName,
        status: 'em-andamento',
        capitulos: []
    };
    
    obras.push(novaObra);
    
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'obra',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} criou uma nova obra: ${titulo}`
    });

    // Chama o generator para salvar os arquivos
    saveObraFiles(novaObra).then(success => {
        if (success) {
            alert('Obra criada com sucesso!');
            loadObras();
            showSection('obras');
            novaObraForm.reset();
        } else {
            alert('Erro ao criar obra. Verifique o console para detalhes.');
        }
    });
}
    
     // Reseta o formulário
    novaObraForm.reset();
    
    // Volta para a lista de obras
    showSection('obras');

    

    
   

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

function createNewUser() {
    const username = document.getElementById('new-user-username').value.trim();
    const password = document.getElementById('new-user-password').value;
    const role = document.getElementById('new-user-role').value;
    const displayName = document.getElementById('new-user-displayname').value.trim();
    
    if (!username || !password || !displayName) {
        alert('Todos os campos são obrigatórios!');
        return;
    }
    
    // Verifica se o nome de usuário já existe
    if (users.some(u => u.username === username)) {
        alert('Nome de usuário já está em uso!');
        return;
    }
    
    const newUser = {
        id: generateId(),
        username,
        password,
        role,
        displayName,
        avatar: '',
        bio: ''
    };
    
    users.push(newUser);
    
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'user',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} criou um novo usuário: ${displayName} (${role})`
    });
    
    // Fecha o modal e recarrega a lista de usuários
    addUserModal.style.display = 'none';
    loadUsers();
    
    // Reseta o formulário
    addUserForm.reset();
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

function addNewCapitulo(obraId) {
    const obra = obras.find(o => o.id === obraId);
    if (!obra) return;
    
    const titulo = document.getElementById('capitulo-titulo').value.trim();
    const conteudo = document.getElementById('capitulo-conteudo').value.trim();
    const imageFiles = capituloImagensInput.files;
    
    if (!titulo || !conteudo) {
        alert('Título e conteúdo são obrigatórios!');
        return;
    }
    
    const novoCapitulo = {
        id: generateId(),
        titulo,
        conteudo,
        imagens: Array.from(imageFiles).map(file => ({
            file, // Objeto File que será processado no saveObraFiles
            name: file.name,
            alt: `Ilustração do capítulo ${titulo}`
        })),
        isNew: true
    };
    
    obra.capitulos.push(novoCapitulo);
    
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'capitulo',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} adicionou um novo capítulo à obra ${obra.titulo}`
    });

    // Chama o generator para atualizar os arquivos
    saveObraFiles(obra).then(success => {
        if (success) {
            alert('Capítulo adicionado com sucesso!');
            // Fecha o modal e recarrega a lista de capítulos
            addCapituloModal.style.display = 'none';
            openCapitulosModal(obraId);
            addCapituloForm.reset();
            imagePreview.innerHTML = '';
        } else {
            alert('Erro ao adicionar capítulo. Verifique o console para detalhes.');
        }
    });
}
    
    // Fecha o modal e recarrega a lista de capítulos
    addCapituloModal.style.display = 'none';
    openCapitulosModal(obraId);
    
    // Reseta o formulário
    addCapituloForm.reset();
    imagePreview.innerHTML = '';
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
    
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'profile',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} atualizou seu perfil`
    });
    
    alert('Perfil atualizado com sucesso!');
});

// No formulário de alteração de senha (substitua o existente)
passwordForm.addEventListener('submit', function(e) {
    e.preventDefault();
    
    const currentPassword = document.getElementById('current-password').value;
    const newPassword = document.getElementById('new-password').value;
    const confirmPassword = document.getElementById('confirm-password').value;
    
    if (currentPassword !== currentUser.password) {
        alert('Senha atual incorreta!');
        return;
    }
    
    if (newPassword !== confirmPassword) {
        alert('As novas senhas não coincidem!');
        return;
    }
    
    // Atualiza a senha localmente
    const userIndex = users.findIndex(u => u.id === currentUser.id);
    if (userIndex !== -1) {
        users[userIndex].password = newPassword;
    }
    
    // Atualiza no módulo de autenticação
    updateUserPassword(currentUser.id, newPassword);
    
    // Atualiza o usuário atual
    currentUser.password = newPassword;
    
    // Registra a atividade
    activityLog.push({
        id: generateId(),
        type: 'password',
        userId: currentUser.id,
        timestamp: new Date(),
        message: `${currentUser.displayName} alterou sua senha`
    });
    
    alert('Senha alterada com sucesso!');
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

// Inicialização corrigida
if (loginContainer && dashboardContainer) {
    // Verifica se o usuário já está autenticado
    if (isAuthenticated()) {
        currentUser = getCurrentUser();
        if (currentUser) {
            // Atualiza a cópia local do usuário
            const authUser = getUsers().find(u => u.id === currentUser.id);
            if (authUser) {
                currentUser = {...authUser};
            }
            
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
