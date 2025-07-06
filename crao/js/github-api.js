// crao/js/github-api.js

// No início do arquivo (github-api.js)
import dotenv from 'dotenv';
dotenv.config(); // Carrega variáveis do .env

const config = {
  user: process.env.GITHUB_USER,
  token: process.env.GITHUB_TOKEN,
  repo: process.env.REPO,
  branch: process.env.BRANCH
};

// Exemplo de uso:
const BASE_URL = `https://api.github.com/repos/${config.user}/${config.repo}/contents`;
/**
 * Função para salvar arquivos no repositório GitHub
 * @param {string} path - Caminho do arquivo no repositório (ex: /assets/novels/1/index.html)
 * @param {string} content - Conteúdo do arquivo
 * @param {string} [message='Auto-save from CMS'] - Mensagem de commit
 * @returns {Promise<boolean>} - True se bem-sucedido
 */
export async function saveFile(path, content, message = 'Auto-save from CMS') {
    try {
        // Verifica se o arquivo já existe para obter o SHA (necessário para atualização)
        let sha = null;
        try {
            const existingFile = await fetchFile(path);
            sha = existingFile.sha;
        } catch (e) {
            // Arquivo não existe ainda, sha permanece null
        }

        const url = `${BASE_URL}${path.startsWith('/') ? path : '/' + path}`;
        const response = await fetch(url, {
            method: 'PUT',
            headers: {
                'Authorization': `token ${GITHUB_TOKEN}`,
                'Content-Type': 'application/json',
                'Accept': 'application/vnd.github.v3+json'
            },
            body: JSON.stringify({
                message,
                content: btoa(unescape(encodeURIComponent(content))),
                branch: BRANCH,
                sha: sha // Se null, cria novo arquivo; se existir, atualiza
            })
        });

        if (!response.ok) {
            const errorData = await response.json();
            console.error('GitHub API Error:', errorData);
            return false;
        }

        return true;
    } catch (error) {
        console.error('Error saving file to GitHub:', error);
        return false;
    }
}

/**
 * Função para buscar um arquivo do repositório
 * @param {string} path - Caminho do arquivo
 * @returns {Promise<Object>} - Dados do arquivo
 */
async function fetchFile(path) {
    const url = `${BASE_URL}${path.startsWith('/') ? path : '/' + path}`;
    const response = await fetch(url, {
        headers: {
            'Authorization': `token ${GITHUB_TOKEN}`,
            'Accept': 'application/vnd.github.v3+json'
        }
    });

    if (!response.ok) {
        throw new Error(`Failed to fetch file: ${response.status}`);
    }

    return await response.json();
}

/**
 * Função para upload de imagens
 * @param {File} file - Objeto File da imagem
 * @param {string} obraId - ID da obra
 * @returns {Promise<string>} - URL pública da imagem
 */
export async function uploadImage(file, obraId) {
    try {
        // Lê o arquivo como base64
        const base64Content = await readFileAsBase64(file);
        
        // Define o caminho no repositório
        const fileName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]/g, '-')}`;
        const imagePath = `/assets/novels/${obraId}/images/${fileName}`;
        
        // Envia para o GitHub
        const success = await saveFile(
            imagePath, 
            base64Content.split(',')[1], // Remove o prefixo data:image/...
            `Upload de imagem para obra ${obraId}`
        );
        
        if (!success) {
            throw new Error('Failed to upload image to GitHub');
        }
        
        // Retorna a URL pública da imagem (assumindo que o Netlify serve do GitHub)
        return `https://raw.githubusercontent.com/${GITHUB_USER}/${REPO}/${BRANCH}${imagePath}`;
    } catch (error) {
        console.error('Error uploading image:', error);
        throw error;
    }
}

/**
 * Função auxiliar para ler arquivo como base64
 * @param {File} file 
 * @returns {Promise<string>}
 */
function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

