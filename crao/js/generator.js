// generator.js - Atualizado para usar o backend em vez de chamadas diretas ao GitHub
// @author João Francisco Vica Paulo

const API_BASE_URL = 'https://craob.onrender.com/api'; 

/**
 * Gera HTML da página principal da obra
 */
export const generateObraHTML = (obra) => {
    // Caminho absoluto para a capa
    const capaPath = obra.capa.startsWith('http') ? obra.capa : 
                     obra.capa.startsWith('/') ? obra.capa : 
                     `/assets/novels/${obra.id}/${obra.capa}`;
    
    return `<!DOCTYPE html>
<html lang="pt">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${obra.titulo} | CriativoAo</title>
    <link rel="stylesheet" href="/assets/css/obra.css">
    <meta name="description" content="${obra.descricao.substring(0, 150)}...">
</head>
<body>
    <header class="obra-header">
        <a href="/" class="voltar">← Voltar ao site</a>
        <h1>${obra.titulo}</h1>
        <div class="obra-meta">
            <span>Autor: ${obra.autor}</span>
            <span>${obra.status === 'completo' ? 'Completo' : 'Em andamento'}</span>
        </div>
    </header>

    <main class="obra-container">
        <section class="obra-capa">
            <img src="${capaPath}" alt="Capa de ${obra.titulo}" loading="lazy">
        </section>

        <section class="obra-info">
            <div class="sinopse">
                <h2>Sinopse</h2>
                <p>${obra.descricao}</p>
            </div>

            <div class="tags">
                ${obra.tags.map(tag => `<span class="tag">${tag}</span>`).join('')}
            </div>
        </section>

        <section class="capitulos-list">
            <h2>Capítulos</h2>
            <ol>
                ${obra.capitulos.map(cap => `
                <li>
                    <a href="capitulo-${cap.id}.html" class="capitulo-link">
                        ${cap.titulo}
                        ${cap.isNew ? '<span class="badge-novo">NOVO</span>' : ''}
                    </a>
                </li>
                `).join('')}
            </ol>
        </section>
    </main>

    <footer class="obra-footer">
        <p>&copy; ${new Date().getFullYear()} CriativoAo - Todos os direitos reservados</p>
    </footer>
</body>
</html>`;
};

/**
 * Gera HTML de um capítulo individual
 */
export const generateCapituloHTML = (obra, capitulo) => {
    return `<!DOCTYPE html>
<html lang="pt">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${capitulo.titulo} | ${obra.titulo}</title>
    <link rel="stylesheet" href="/assets/css/capitulo.css">
</head>
<body>
    <header class="capitulo-header">
        <a href="index.html" class="voltar">← Voltar à obra</a>
        <h1>${obra.titulo}</h1>
        <h2>${capitulo.titulo}</h2>
    </header>

    <main class="capitulo-container">
        <article class="conteudo-capitulo">
            ${capitulo.conteudo}
            
            ${capitulo.imagens.map(img => `
            <figure class="imagem-capitulo">
                <img src="${img.url}" alt="${img.alt || img.name}" loading="lazy">
                ${img.legenda ? `<figcaption>${img.legenda}</figcaption>` : ''}
            </figure>
            `).join('')}
        </article>

        <nav class="capitulo-navegacao">
            ${capitulo.anterior ? 
                `<a href="capitulo-${capitulo.anterior}.html" class="anterior">← Capítulo Anterior</a>` : ''}
            ${capitulo.proximo ? 
                `<a href="capitulo-${capitulo.proximo}.html" class="proximo">Próximo Capítulo →</a>` : ''}
        </nav>
    </main>
</body>
</html>`;
};

/**
 * Salva um arquivo via API do backend
 */
const saveFile = async (path, content, message) => {
    try {
        const response = await fetch(`${API_BASE_URL}/github/save-file`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            },
            body: JSON.stringify({
                path,
                content,
                message
            })
        });

        if (!response.ok) {
            throw new Error('Erro ao salvar arquivo');
        }

        return await response.json();
    } catch (error) {
        console.error('Erro ao salvar arquivo:', error);
        throw error;
    }
};

/**
 * Faz upload de uma imagem via API do backend
 */
const uploadImage = async (file, obraId) => {
    try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('obraId', obraId);

        const response = await fetch(`${API_BASE_URL}/github/upload-image`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            },
            body: formData
        });

        if (!response.ok) {
            throw new Error('Erro ao enviar imagem');
        }

        const data = await response.json();
        return data.url;
    } catch (error) {
        console.error('Erro ao enviar imagem:', error);
        throw error;
    }
};

/**
 * Função principal para salvar todos os arquivos de uma obra
 */
export const saveObraFiles = async (obra) => {
    try {
        // 1. Processa a capa se for um arquivo novo
        if (obra.capaFile) {
            const capaUrl = await uploadImage(obra.capaFile, obra.id);
            obra.capa = capaUrl;
        }

        // 2. Processa imagens dos capítulos
        for (const capitulo of obra.capitulos) {
            const imagensProcessadas = [];
            for (const img of capitulo.imagens) {
                if (img.file) {
                    const imgUrl = await uploadImage(img.file, obra.id);
                    imagensProcessadas.push({
                        url: imgUrl,
                        alt: img.alt || `Imagem do capítulo ${capitulo.titulo}`
                    });
                } else {
                    imagensProcessadas.push(img);
                }
            }
            capitulo.imagens = imagensProcessadas;
        }

        // 3. Gera links entre capítulos
        linkCapitulos(obra);

        // 4. Salva os arquivos HTML
        await saveFile(
            `/assets/novels/${obra.id}/index.html`,
            generateObraHTML(obra),
            `Publicação da obra "${obra.titulo}"`
        );

        for (const capitulo of obra.capitulos) {
            await saveFile(
                `/assets/novels/${obra.id}/capitulo-${capitulo.id}.html`,
                generateCapituloHTML(obra, capitulo),
                `Capítulo "${capitulo.titulo}" da obra "${obra.titulo}"`
            );
        }

        // 5. Atualiza o índice público
        await updateObrasIndex();

        return true;
    } catch (error) {
        console.error('Erro ao salvar obra:', error);
        return false;
    }
};

// Função auxiliar atualizada
async function updateObrasIndex() {
    try {
        // Busca dados atualizados do backend
        const response = await fetch(`${API_BASE_URL}/obras/public`);
        if (!response.ok) throw new Error('Erro ao buscar obras públicas');
        
        const obrasPublicas = await response.json();
        
        // Salva no repositório do GitHub Pages
        await saveFile(
            '/assets/data/obras.json',
            JSON.stringify(obrasPublicas, null, 2),
            'Atualização do índice de obras'
        );
    } catch (error) {
        console.error('Erro ao atualizar índice:', error);
        throw error;
    }
}

// ===== FUNÇÕES AUXILIARES =====

// Cria links entre capítulos
function linkCapitulos(obra) {
    obra.capitulos.forEach((cap, index) => {
        cap.anterior = index > 0 ? obra.capitulos[index-1].id : null;
        cap.proximo = index < obra.capitulos.length-1 ? obra.capitulos[index+1].id : null;
    });
}

// Atualiza o índice global de obras
async function updateObrasIndex(obra) {
    const path = '/assets/data/obras.json';
    let obras = [];
    
    try {
        // Tenta carregar obras existentes
        const response = await fetch(`${API_BASE_URL}/github/save-file`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            },
            body: JSON.stringify({
                path,
                content: '',
                message: 'Carregando obras existentes'
            })
        });

        if (response.ok) {
            const data = await response.json();
            if (data.content) {
                obras = JSON.parse(data.content);
            }
        }
    } catch (e) {
        console.log('Criando novo arquivo obras.json');
    }
    
    // Remove obra existente (se houver)
    obras = obras.filter(o => o.id !== obra.id);
    
    // Cria objeto com estrutura compatível
    const obraIndex = {
        id: obra.id,
        titulo: obra.titulo,
        capa: obra.capa.startsWith('http') ? obra.capa : 
              obra.capa.startsWith('/') ? obra.capa : 
              `/assets/novels/${obra.id}/${obra.capa}`,
        descricao: obra.descricao.substring(0, 200) + '...',
        tags: obra.tags,
        status: obra.status,
        autor: obra.autor || "Autor Desconhecido",
        isNew: true,
        rating: 0,
        data_publicacao: new Date().toISOString().split('T')[0],
        ultimo_capitulo: obra.capitulos.length
    };
    
    obras.push(obraIndex);
    await saveFile(path, JSON.stringify(obras, null, 2), 'Atualização do índice de obras');
}

// @uthor João Francisco Vica Paulo