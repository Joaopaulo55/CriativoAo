document.addEventListener('DOMContentLoaded', function() {
    // Menu mobile
    const menuToggle = document.querySelector('.menu-toggle');
    const nav = document.querySelector('.nav');
    
    menuToggle.addEventListener('click', function() {
        nav.classList.toggle('active');
        this.setAttribute('aria-expanded', nav.classList.contains('active'));
    });

    // Carrega obras do arquivo JSON gerado pelo CrAo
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
        })
        .catch(error => {
            console.error('Falha ao carregar obras:', error);
            // Fallback para obras estáticas se o JSON não carregar
            const staticObras = [
                {
                    id: 'MUNH',
                    titulo: 'Monstros que Usam Nomes Humanos',
                    capa: 'novels/MUNH/Capa.png',
                    descricao: 'Num mundo onde os impérios são erguidos sobre pinhas quebradas, onde o ouro é moldado com sangue...',
                    tags: ['Dark Fantasy', 'Drama Psicológico', 'Mistério'],
                    status: 'em-andamento',
                    isNew: true,
                    rating: 4.5
                },
                // Adicione outras obras estáticas conforme necessário
            ];
            renderObras(staticObras);
            renderFiltros(staticObras);
        });

    // ===== SISTEMA DE OBRAS DINÂMICAS =====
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
                        <a href="/assets/novels/${slugify(obra.titulo)}/index.html" class="btn-ler">Ler Agora</a>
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
                
                // Aqui você pode adicionar uma chamada API para salvar no servidor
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

    // ===== FUNCIONALIDADES EXISTENTES =====
    // (Mantidas do seu código original)
    
    // Toggle modo claro/escuro
    const themeToggle = document.querySelector('.theme-toggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', function() {
            document.body.classList.toggle('light-mode');
            localStorage.setItem('theme', document.body.classList.contains('light-mode') ? 'light' : 'dark');
        });
        
        if (localStorage.getItem('theme') === 'light') {
            document.body.classList.add('light-mode');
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

    // Formulário de contato
    const formContato = document.getElementById('form-contato');
    if (formContato) {
        formContato.addEventListener('submit', function(e) {
            e.preventDefault();
            const nome = document.getElementById('nome').value;
            const email = document.getElementById('email').value;
            const mensagem = document.getElementById('mensagem').value;
            
            if (nome && email && mensagem) {
                alert('Mensagem enviada com sucesso! Em breve entraremos em contato.');
                formContato.reset();
            } else {
                alert('Por favor, preencha todos os campos.');
            }
        });
    }
});

// CSS adicional que você deve adicionar ao style.css
/*

*/

