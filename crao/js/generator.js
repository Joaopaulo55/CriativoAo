// generator.js - Versão Refatorada e Compatível
import { CRAApiClient } from './main.js';

/**
 * Gera HTML da página principal da obra
 * @param {Object} obra - Dados da obra
 * @param {Object} autor - Dados do autor
 * @returns {string} HTML gerado
 */
export const generateObraHTML = (obra, autor) => {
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
            <span>Autor: ${autor?.displayName || 'Autor Desconhecido'}</span>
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
 * @param {Object} obra - Dados da obra
 * @param {Object} capitulo - Dados do capítulo
 * @returns {string} HTML gerado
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
            
            ${capitulo.imagens?.map(img => `
            <figure class="imagem-capitulo">
                <img src="${img.url}" alt="${img.alt || img.name}" loading="lazy">
                ${img.legenda ? `<figcaption>${img.legenda}</figcaption>` : ''}
            </figure>
            `).join('') || ''}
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

class CRAGenerator {
    constructor() {
        this.api = new CRAApiClient();
    }

    /**
     * Salva um arquivo via API do backend
     * @param {string} path - Caminho do arquivo
     * @param {string} content - Conteúdo do arquivo
     * @param {string} message - Mensagem de commit
     * @returns {Promise<Object>} Resposta da API
     */
    async saveFile(path, content, message) {
        try {
            const response = await this.api._fetch('/github/save-file', 'POST', {
                path,
                content,
                message
            });

            return response;
        } catch (error) {
            console.error('Erro ao salvar arquivo:', error);
            throw error;
        }
    }

    /**
     * Faz upload de uma imagem via API do backend
     * @param {File} file - Arquivo de imagem
     * @param {number} obraId - ID da obra
     * @returns {Promise<string>} URL da imagem
     */
    async uploadImage(file, obraId) {
        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('obraId', obraId);

            const response = await fetch(`${this.api.API_BASE_URL}/github/upload-image`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.api.authToken || localStorage.getItem('authToken')}`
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
    }

    /**
     * Cria links entre capítulos
     * @param {Object} obra - Dados da obra
     */
    linkCapitulos(obra) {
        obra.capitulos.forEach((cap, index) => {
            cap.anterior = index > 0 ? obra.capitulos[index-1].id : null;
            cap.proximo = index < obra.capitulos.length-1 ? obra.capitulos[index+1].id : null;
        });
    }

    /**
     * Atualiza o índice global de obras
     * @param {Object} obra - Dados da obra
     * @returns {Promise<void>}
     */
    async updateObrasIndex(obra) {
        try {
            // Busca obras públicas existentes
            const obrasPublicas = await this.api.fetchPublicObras();
            
            // Remove obra existente (se houver)
            const obrasAtualizadas = obrasPublicas.filter(o => o.id !== obra.id);
            
            // Adiciona/atualiza a obra
            const obraIndex = {
                id: obra.id,
                titulo: obra.titulo,
                capa: obra.capa.startsWith('http') ? obra.capa : 
                      obra.capa.startsWith('/') ? obra.capa : 
                      `/assets/novels/${obra.id}/${obra.capa}`,
                descricao: obra.descricao.substring(0, 200) + '...',
                tags: obra.tags,
                status: obra.status || 'em_andamento',
                autor: obra.autor || "Autor Desconhecido",
                isNew: true,
                rating: 0,
                data_publicacao: new Date().toISOString().split('T')[0],
                ultimo_capitulo: obra.capitulos.length
            };
            
            obrasAtualizadas.push(obraIndex);
            
            // Salva o índice atualizado
            await this.saveFile(
                '/assets/data/obras.json',
                JSON.stringify(obrasAtualizadas, null, 2),
                'Atualização do índice de obras'
            );
        } catch (error) {
            console.error('Erro ao atualizar índice:', error);
            throw error;
        }
    }

    /**
     * Função principal para salvar todos os arquivos de uma obra
     * @param {Object} obra - Dados da obra
     * @returns {Promise<boolean>} Indica se a operação foi bem-sucedida
     */
    async saveObraFiles(obra) {
        try {
            // 1. Processa a capa se for um arquivo novo
            if (obra.capaFile) {
                const capaUrl = await this.uploadImage(obra.capaFile, obra.id);
                obra.capa = capaUrl;
            }

            // 2. Processa imagens dos capítulos
            for (const capitulo of obra.capitulos) {
                const imagensProcessadas = [];
                
                if (capitulo.imagens) {
                    for (const img of capitulo.imagens) {
                        if (img.file) {
                            const imgUrl = await this.uploadImage(img.file, obra.id);
                            imagensProcessadas.push({
                                url: imgUrl,
                                alt: img.alt || `Imagem do capítulo ${capitulo.titulo}`,
                                legenda: img.legenda
                            });
                        } else {
                            imagensProcessadas.push(img);
                        }
                    }
                    capitulo.imagens = imagensProcessadas;
                }
            }

            // 3. Gera links entre capítulos
            this.linkCapitulos(obra);

            // 4. Busca dados do autor
            const autor = await this.getAutor(obra.autorId);

            // 5. Salva os arquivos HTML
            await this.saveFile(
                `/assets/novels/${obra.id}/index.html`,
                generateObraHTML(obra, autor),
                `Publicação da obra "${obra.titulo}"`
            );

            for (const capitulo of obra.capitulos) {
                await this.saveFile(
                    `/assets/novels/${obra.id}/capitulo-${capitulo.id}.html`,
                    generateCapituloHTML(obra, capitulo),
                    `Capítulo "${capitulo.titulo}" da obra "${obra.titulo}"`
                );
            }

            // 6. Atualiza o índice público
            await this.updateObrasIndex(obra);

            return true;
        } catch (error) {
            console.error('Erro ao salvar obra:', error);
            return false;
        }
    }

    /**
     * Obtém dados do autor
     * @param {number} autorId - ID do autor
     * @returns {Promise<Object>} Dados do autor
     */
    async getAutor(autorId) {
        try {
            const users = await this.api.fetchUsers();
            return users.find(u => u.id === autorId) || null;
        } catch (error) {
            console.error('Erro ao buscar autor:', error);
            return null;
        }
    }
}

// Exporta uma instância do gerador para uso geral
export const generator = new CRAGenerator();

// Exporta a função saveObraFiles para compatibilidade com o código existente
export const saveObraFiles = async (obra) => {
    return await generator.saveObraFiles(obra);
};