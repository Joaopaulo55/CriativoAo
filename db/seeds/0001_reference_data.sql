-- seeds/0001_reference_data.sql — dados de referência (não são dados fictícios de obras/utilizadores).
-- Idempotente: pode ser re-executado. NÃO EXECUTADO ainda.

INSERT INTO roles (key, description) VALUES
  ('reader',    'Leitor: lê, avalia, comenta, segue autores, gere a biblioteca.'),
  ('author',    'Escritor: tudo o que o leitor faz + gere as suas obras no CRAO.'),
  ('moderator', 'Moderador: aprova obras, modera conteúdo e denúncias.'),
  ('admin',     'Administrador: gestão total, incluindo utilizadores, papéis e acessos.')
ON CONFLICT (key) DO NOTHING;

INSERT INTO permissions (key, description) VALUES
  ('works.approve',      'Aprovar/rejeitar obras em revisão'),
  ('works.moderate',     'Despublicar/arquivar obras de outros autores'),
  ('chapters.moderate',  'Despublicar capítulos de outros autores'),
  ('comments.moderate',  'Ocultar/remover comentários'),
  ('reports.review',     'Analisar e resolver denúncias'),
  ('users.view',         'Consultar utilizadores e escritores'),
  ('users.suspend',      'Suspender/banir contas'),
  ('users.manage_roles', 'Atribuir e retirar papéis'),
  ('access.grant',       'Conceder direitos de acesso a capítulos (desbloqueio manual)'),
  ('access.revoke',      'Revogar direitos de acesso'),
  ('genres.manage',      'Gerir géneros, tags e formatos'),
  ('featured.manage',    'Gerir destaques'),
  ('stats.view',         'Ver estatísticas globais'),
  ('admin_logs.view',    'Consultar o registo administrativo')
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (role_key, permission_key)
SELECT 'moderator', p FROM unnest(ARRAY[
  'works.approve','works.moderate','chapters.moderate','comments.moderate','reports.review','users.view','stats.view','featured.manage'
]) AS p
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_key, permission_key)
SELECT 'admin', key FROM permissions
ON CONFLICT DO NOTHING;

-- Formatos. authoring_enabled=true só onde o editor da v1 funciona (texto com imagens incorporadas).
INSERT INTO formats (slug, name, reading_mode, authoring_enabled, sort_order) VALUES
  ('web-novel',     'Web Novel',     'text',            true,  10),
  ('light-novel',   'Light Novel',   'text',            true,  20),
  ('romance',       'Romance',       'text',            true,  30),
  ('contos',        'Contos',        'text',            true,  40),
  ('webtoon',       'Webtoon',       'vertical_scroll', false, 50),
  ('manhwa',        'Manhwa',        'vertical_scroll', false, 60),
  ('manhua',        'Manhua',        'vertical_scroll', false, 70),
  ('manga',         'Mangá',         'paged_rtl',       false, 80),
  ('comics',        'Comics',        'paged_ltr',       false, 90),
  ('graphic-novel', 'Graphic Novel', 'paged_ltr',       false, 100),
  ('cartoon',       'Cartoon',       'paged_ltr',       false, 110),
  ('outros',        'Outros',        'text',            false, 999)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO genres (slug, name, sort_order) VALUES
  ('drama','Drama',10),('romance','Romance',20),('confissoes','Confissões',30),('suspense','Suspense',40),
  ('misterio','Mistério',50),('fantasia','Fantasia',60),('ficcao','Ficção',70),('terror','Terror',80),
  ('slice-of-life','Slice of Life',90),('historias-escolares','Histórias Escolares',100),
  ('experiencias-pessoais','Experiências Pessoais Ficcionalizadas',110),
  ('aventura','Aventura',120),('acao','Ação',130),('comedia','Comédia',140),('ficcao-cientifica','Ficção Científica',150)
ON CONFLICT (slug) DO NOTHING;
