import type { NextConfig } from 'next';

// API_PROXY_TARGET (ex.: https://api-criativoao.onrender.com): o browser fala sempre com o domínio do site em /api/*
// e o Next reencaminha para a API. Assim o cookie de sessão é de 1.ª parte mesmo com domínios diferentes
// (sem isto, SameSite=Lax impede o envio do cookie em pedidos cross-site). Usar NEXT_PUBLIC_API_BASE_URL=/api.
const target = process.env['API_PROXY_TARGET']?.replace(/\/+$/, '');

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@criativoao/shared'],
  async rewrites() {
    return target ? [{ source: '/api/:path*', destination: `${target}/:path*` }] : [];
  },
};
export default config;
