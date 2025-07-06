document.addEventListener('DOMContentLoaded', function() {
    // Menu mobile
    const menuToggle = document.querySelector('.menu-toggle');
    const nav = document.querySelector('.nav');
    
    menuToggle.addEventListener('click', function() {
        nav.classList.toggle('active');
        this.setAttribute('aria-expanded', nav.classList.contains('active'));
    });

    // Carrega obras do arquivo JSON ou fallback estático
    fetch('/assets/data/obras.json')
        .then(response => {
            if (!response.ok) throw new Error('Erro ao carregar obras');
            return response.json();
        })
        .then(obras => {
            renderObras(obras);
            renderFiltros(obras);
            setupSearch(obras);
            setupRatingSystem();
            setupFavorites();
            setupChapterReadStatus();
        })
        .catch(error => {
            console.error('Falha ao carregar obras:', error);
            // Fallback para obras estáticas
            const staticObras = [
                {
                    id: 'MUNH',
                    titulo: 'Monstros que Usam Nomes Humanos',
                    capa: 'assets/novels/MUNH/Capa.png',
                    descricao: 'Num mundo onde os impérios são erguidos sobre pinhas quebradas, onde o ouro é moldado com sangue...',
                    tags: ['Dark Fantasy', 'Drama Psicológico', 'Mistério'],
                    status: 'em-andamento',
                    isNew: true,
                    rating: 4.5
                }
                // Adicione outras obras estáticas conforme necessário
            ];
            renderObras(staticObras);
            renderFiltros(staticObras);
        });

    // ===== FUNÇÕES DE RENDERIZAÇÃO =====
    function renderObras(obras) {
    const container = document.querySelector('.cards-container');
    if (!container) return;
    
    container.innerHTML = obras.map(obra => `
        <div class="card" data-genero="${obra.tags.join(',')}" data-obra-id="${obra.id}">
            <div class="card-img">
                <img src="${obra.capa}" alt="${obra.titulo}" loading="lazy">
                ${obra.isNew ? '<span class="badge novo">NOVO</span>' : ''}
                <button class="favorite-btn" data-obra="${obra.id}">♥</button>
            </div>
            <div class="card-content">
                <h3>${obra.titulo}</h3>
                <div class="generos">
                    ${obra.tags.map(tag => `<span>${tag}</span>`).join('')}
                </div>
                <p class="sinopse">${obra.descricao.substring(0, 150)}...</p>
                <div class="rating" data-obra-id="${obra.id}">
                    ${[1, 2, 3, 4, 5].map(i => `
                        <span class="star ${i <= Math.round(obra.rating || 0) ? '' : 'empty'}" 
                              data-rating="${i}">★</span>
                    `).join('')}
                </div>
                <div class="card-footer">
                    <span class="status ${obra.status === 'completo' ? 'completo' : 'em-andamento'}">
                        ${obra.status === 'completo' ? 'Completo' : 'Em andamento'}
                    </span>
                    <a href="/assets/novels/${obra.id}/index.html" class="btn-ler">Ler Agora</a>
                </div>
            </div>
        </div>
    `).join('');
}

    function renderFiltros(obras) {
        const filtrosContainer = document.querySelector('.filtros');
        if (!filtrosContainer) return;
        
        // Extrai todos os gêneros únicos das obras
        const generos = [...new Set(obras.flatMap(obra => obra.tags))];
        
        filtrosContainer.innerHTML = `
            <button class="filtro-btn active" data-genero="todos">Todos</button>
            ${generos.map(genero => `
                <button class="filtro-btn" data-genero="${genero}">${genero}</button>
            `).join('')}
        `;
        
        // Configura eventos dos filtros
        document.querySelectorAll('.filtro-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                document.querySelectorAll('.filtro-btn').forEach(b => b.classList.remove('active'));
                this.classList.add('active');
                
                const genero = this.dataset.genero;
                filterObras(genero);
            });
        });
    }

    function filterObras(genero) {
        const cards = document.querySelectorAll('.card');
        cards.forEach(card => {
            if (genero === 'todos') {
                card.style.display = 'block';
            } else {
                const generosCard = card.dataset.genero.split(',');
                card.style.display = generosCard.includes(genero) ? 'block' : 'none';
            }
        });
    }

    function setupSearch(obras) {
        const searchInput = document.querySelector('.search-bar input');
        if (!searchInput) return;
        
        // Adicionar ícone de busca se não existir
        if (!document.querySelector('.search-icon')) {
            const searchIcon = document.createElement('span');
            searchIcon.className = 'search-icon';
            searchIcon.innerHTML = `
                <svg viewBox="0 0 24 24" width="18" height="18">
                    <path fill="currentColor" d="M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z" />
                </svg>
            `;
            searchInput.parentNode.insertBefore(searchIcon, searchInput);
        }
        
        searchInput.addEventListener('input', function() {
            const termo = this.value.toLowerCase();
            const cards = document.querySelectorAll('.card');
            
            cards.forEach(card => {
                const titulo = card.querySelector('h3').textContent.toLowerCase();
                const generos = card.querySelector('.generos').textContent.toLowerCase();
                const sinopse = card.querySelector('.sinopse').textContent.toLowerCase();
                
                const match = titulo.includes(termo) || 
                             generos.includes(termo) || 
                             sinopse.includes(termo);
                
                card.style.display = match ? 'block' : 'none';
            });
        });
    }

    function slugify(text) {
        return text.toString().toLowerCase()
            .replace(/\s+/g, '_')
            .replace(/[^\w\-]+/g, '')
            .replace(/\-\-+/g, '_')
            .replace(/^-+/, '')
            .replace(/-+$/, '');
    }

    // ===== SISTEMA DE AVALIAÇÃO =====
    function setupRatingSystem() {
        document.addEventListener('click', function(e) {
            if (e.target.classList.contains('star')) {
                const star = e.target;
                const rating = parseInt(star.dataset.rating);
                const ratingContainer = star.closest('.rating');
                const obraId = ratingContainer.dataset.obraId;
                
                // Atualiza visualmente
                ratingContainer.querySelectorAll('.star').forEach((s, i) => {
                    s.classList.toggle('empty', i >= rating);
                });
                
                // Salva no localStorage
                localStorage.setItem(`rating-${obraId}`, rating);
            }
        });
        
        // Carrega avaliações salvas
        document.querySelectorAll('.rating').forEach(ratingContainer => {
            const obraId = ratingContainer.dataset.obraId;
            const savedRating = localStorage.getItem(`rating-${obraId}`);
            
            if (savedRating) {
                ratingContainer.querySelectorAll('.star').forEach((star, i) => {
                    star.classList.toggle('empty', i >= parseInt(savedRating));
                });
            }
        });
    }

    // ===== SISTEMA DE FAVORITOS =====
    function setupFavorites() {
        document.addEventListener('click', function(e) {
            if (e.target.classList.contains('favorite-btn')) {
                const btn = e.target;
                const obraId = btn.dataset.obra;
                
                btn.classList.toggle('active');
                
                if (btn.classList.contains('active')) {
                    localStorage.setItem(`favorite-${obraId}`, 'true');
                } else {
                    localStorage.removeItem(`favorite-${obraId}`);
                }
            }
        });
        
        // Carrega favoritos salvos
        document.querySelectorAll('.favorite-btn').forEach(btn => {
            const obraId = btn.dataset.obra;
            if (localStorage.getItem(`favorite-${obraId}`)) {
                btn.classList.add('active');
            }
        });
    }

    // ===== FUNCIONALIDADES EXISTENTES MANTIDAS =====
    
    function setupChapterReadStatus() {
        // Marcar capítulos lidos
        const linksCapitulos = document.querySelectorAll('a[href*="capitulo"]');
        
        linksCapitulos.forEach(link => {
            const capituloId = link.getAttribute('href');
            if (localStorage.getItem(capituloId)) {
                link.classList.add('lido');
                link.insertAdjacentHTML('beforeend', '<span class="check">✓</span>');
            }
            
            link.addEventListener('click', function() {
                localStorage.setItem(capituloId, 'true');
            });
        });
    }

    // Marcar novos capítulos
    const hoje = new Date();
    const seteDiasAtras = new Date(hoje);
    seteDiasAtras.setDate(hoje.getDate() - 7);
    
    document.querySelectorAll('.data-capitulo').forEach(elemento => {
        const dataCapitulo = new Date(elemento.dataset.data);
        if (dataCapitulo > seteDiasAtras) {
            elemento.classList.add('novo');
            elemento.innerHTML += ' <span class="badge-novo">NOVO</span>';
        }
    });

    // Toggle modo claro/escuro
    const themeToggle = document.querySelector('.theme-toggle');
    if (themeToggle) {
        // Ícone do tema
        const themeIcon = `
            <svg viewBox="0 0 24 24" width="20" height="20">
                <path fill="currentColor" d="M12,18C11.11,18 10.26,17.8 9.5,17.45C11.56,16.5 13,14.42 13,12C13,9.58 11.56,7.5 9.5,6.55C10.26,6.2 11.11,6 12,6A6,6 0 0,1 18,12A6,6 0 0,1 12,18M20,8.69V4H15.31L12,0.69L8.69,4H4V8.69L0.69,12L4,15.31V20H8.69L12,23.31L15.31,20H20V15.31L23.31,12L20,8.69Z" />
            </svg>
        `;
        themeToggle.innerHTML = themeIcon + '<span>Tema</span>';
        
        themeToggle.addEventListener('click', function() {
            document.body.classList.toggle('light-mode');
            const isLightMode = document.body.classList.contains('light-mode');
            localStorage.setItem('theme', isLightMode ? 'light' : 'dark');
            
            // Atualizar ícone
            const path = themeToggle.querySelector('path');
            if (isLightMode) {
                path.setAttribute('d', 'M12,2A7,7 0 0,1 19,9C19,11.38 17.81,13.47 16,14.74V17A1,1 0 0,1 15,18H9A1,1 0 0,1 8,17V14.74C6.19,13.47 5,11.38 5,9A7,7 0 0,1 12,2M9,21V20H15V21A1,1 0 0,1 14,22H10A1,1 0 0,1 9,21M12,4A5,5 0 0,0 7,9C7,11.05 8.23,12.81 10,13.58V16H14V13.58C15.77,12.81 17,11.05 17,9A5,5 0 0,0 12,4Z');
            } else {
                path.setAttribute('d', 'M12,18C11.11,18 10.26,17.8 9.5,17.45C11.56,16.5 13,14.42 13,12C13,9.58 11.56,7.5 9.5,6.55C10.26,6.2 11.11,6 12,6A6,6 0 0,1 18,12A6,6 0 0,1 12,18M20,8.69V4H15.31L12,0.69L8.69,4H4V8.69L0.69,12L4,15.31V20H8.69L12,23.31L15.31,20H20V15.31L23.31,12L20,8.69Z');
            }
        });
        
        // Verificar preferência salva
        if (localStorage.getItem('theme') === 'light') {
            document.body.classList.add('light-mode');
            const path = themeToggle.querySelector('path');
            path.setAttribute('d', 'M12,2A7,7 0 0,1 19,9C19,11.38 17.81,13.47 16,14.74V17A1,1 0 0,1 15,18H9A1,1 0 0,1 8,17V14.74C6.19,13.47 5,11.38 5,9A7,7 0 0,1 12,2M9,21V20H15V21A1,1 0 0,1 14,22H10A1,1 0 0,1 9,21M12,4A5,5 0 0,0 7,9C7,11.05 8.23,12.81 10,13.58V16H14V13.58C15.77,12.81 17,11.05 17,9A5,5 0 0,0 12,4Z');
        }
    }

    // Barra de progresso de leitura
    if (document.querySelector('.conteudo-capitulo')) {
        const progressBar = document.createElement('div');
        progressBar.className = 'progress-bar';
        const progressContainer = document.createElement('div');
        progressContainer.className = 'progress-container';
        progressContainer.appendChild(progressBar);
        document.body.appendChild(progressContainer);
        
        window.addEventListener('scroll', function() {
            const content = document.querySelector('.conteudo-capitulo');
            if (!content) return;
            
            const contentHeight = content.offsetHeight;
            const windowHeight = window.innerHeight;
            const scrollPosition = window.scrollY;
            const progress = (scrollPosition / (contentHeight - windowHeight)) * 100;
            progressBar.style.width = Math.min(100, progress) + '%';
        });
    }

    // Seguir autor
    const btnSeguir = document.querySelector('.btn-seguir');
    if (btnSeguir) {
        const autorId = 'joao-francisco';
        if (localStorage.getItem('seguindo-' + autorId)) {
            btnSeguir.textContent = 'Seguindo';
            btnSeguir.style.background = 'var(--success-color)';
        }
        
        btnSeguir.addEventListener('click', function() {
            if (localStorage.getItem('seguindo-' + autorId)) {
                localStorage.removeItem('seguindo-' + autorId);
                this.textContent = 'Seguir Autor';
                this.style.background = 'var(--primary-color)';
            } else {
                localStorage.setItem('seguindo-' + autorId, 'true');
                this.textContent = 'Seguindo';
                this.style.background = 'var(--success-color)';
            }
        });
    }
});

// Formulário de contato com envio por email
const formContato = document.getElementById('form-contato');
if (formContato) {
    formContato.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const nome = document.getElementById('nome').value;
        const email = document.getElementById('email').value;
        const assunto = document.getElementById('assunto').value;
        const mensagem = document.getElementById('mensagem').value;
        
        if (!nome || !email || !assunto || !mensagem) {
            alert('Por favor, preencha todos os campos obrigatórios.');
            return;
        }
        
        // Mostrar loading
        const btnEnviar = formContato.querySelector('.btn-enviar');
        const btnText = btnEnviar.textContent;
        btnEnviar.innerHTML = '<span class="loading">Enviando...</span>';
        btnEnviar.disabled = true;
        
        try {
            // Usando EmailJS
            await emailjs.send('service_yweun98', 'template_r801wzc', {
                from_name: nome,
                from_email: email,
                assunto: assunto,
                mensagem: mensagem,
                date: new Date().toLocaleString('pt-BR')
            });
            
            alert('Mensagem enviada com sucesso! Entrarei em contato em breve.');
            formContato.reset();
        } catch (error) {
            console.error('Erro ao enviar:', error);
            alert('Ocorreu um erro ao enviar a mensagem. Por favor, tente novamente mais tarde.');
        } finally {
            btnEnviar.textContent = btnText;
            btnEnviar.disabled = false;
        }
    });
}

// Carregar estatísticas do autor
async function carregarEstatisticasAutor() {
    try {
        // Substitua por uma chamada real à sua API ou banco de dados
        const response = await fetch('/api/autor/estatisticas');
        const data = await response.json();
        
        document.getElementById('total-obras').textContent = data.totalObras;
        document.getElementById('total-seguidores').textContent = data.totalSeguidores;
        document.getElementById('media-avaliacao').textContent = data.mediaAvaliacao.toFixed(1);
    } catch (error) {
        console.error('Erro ao carregar estatísticas:', error);
        // Valores padrão caso ocorra erro
        document.getElementById('total-obras').textContent = '2';
        document.getElementById('total-seguidores').textContent = '1.2k';
        document.getElementById('media-avaliacao').textContent = '4.7';
    }
}

// Chame a função quando a página carregar
document.addEventListener('DOMContentLoaded', carregarEstatisticasAutor);