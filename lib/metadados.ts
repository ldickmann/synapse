import type { Metadata } from 'next'
import { CIDADE, MUNICIPIO, NOME_COMPLETO } from './marca'
import { CIDADES_REGIAO, formatarListaCidades } from './oferta'

// Endereço público do site, para og:url, og:image e canonical absolutos. Entra no HTML no build.
// Ordem: NEXT_PUBLIC_SITE_URL (a produção no Cloudflare Pages, ou um domínio próprio) → CF_PAGES_URL (o endereço
// desta implantação, nos builds de preview do Pages) → servidor local.
function enderecoDoSite(): string {
  const fixo = process.env.NEXT_PUBLIC_SITE_URL
  if (fixo) return fixo
  // main é a produção (CONTRIBUTING.md). Sem o endereço fixo, o canonical apontaria para esta implantação.
  if (process.env.CF_PAGES_BRANCH === 'main') {
    throw new Error('Falta NEXT_PUBLIC_SITE_URL nas variáveis de produção do Cloudflare Pages.')
  }
  return process.env.CF_PAGES_URL || 'http://localhost:3000'
}

/** Base de URL pública do site para gerar `canonical`, `og:url`, `og:image`, `robots.txt` e `sitemap.xml` absolutos. */
export const metadataBase = new URL(enderecoDoSite())

/** Origem pública do site normalizada sem barra final. */
export const SITE_URL: string = metadataBase.origin

/**
 * Data da última alteração significativa de conteúdo (W3C `YYYY-MM-DD`).
 * Atualizada manualmente apenas quando o conteúdo visível mudar — nunca usar `new Date()` no build.
 */
export const ULTIMA_ATUALIZACAO_CONTEUDO = '2026-12-08'

/**
 * Indica se o build atual é de preview no Cloudflare Pages (`CF_PAGES_BRANCH` definido e diferente de `main`).
 * Usado para suprimir `Sitemap:` em `robots.txt` e emitir `noindex` na meta tag `robots` em previews.
 */
export function ehAmbientePreview(): boolean {
  return Boolean(process.env.CF_PAGES_BRANCH && process.env.CF_PAGES_BRANCH !== 'main')
}

/** Título canônico da página inicial (`<title>`, `og:title` e `twitter:title`). */
export const TITULO = `Criação de Sites em ${MUNICIPIO} | ${NOME_COMPLETO}`

/** Descrição canônica da página inicial, com proposta e localidade nos primeiros 80 caracteres para WhatsApp. */
export const DESCRICAO = `Criação de sites, landing pages e sistemas sob medida em ${CIDADE}. Atendimento direto pelo WhatsApp em ${formatarListaCidades([MUNICIPIO, ...CIDADES_REGIAO])}, ou à distância no Brasil.`

/** Caminho público da imagem Open Graph `1200×630` servida em `public/opengraph-image.png` (G13). */
export const OG_IMAGEM_CAMINHO = '/opengraph-image.png'

/** Largura em pixels da imagem Open Graph (padrão Meta/WhatsApp 1.91:1). */
export const OG_LARGURA = 1200

/** Altura em pixels da imagem Open Graph (padrão Meta/WhatsApp 1.91:1). */
export const OG_ALTURA = 630

/** Texto alternativo da imagem Open Graph para `og:image:alt` e `twitter:image:alt`. */
export const OG_ALT = `${NOME_COMPLETO} — Criação de sites, landing pages e sistemas sob medida em ${CIDADE}`

const IMAGEM_OG = {
  url: OG_IMAGEM_CAMINHO,
  width: OG_LARGURA,
  height: OG_ALTURA,
  type: 'image/png',
  alt: OG_ALT,
} as const

/**
 * Metadados de `/`, exportados por `app/page.tsx`.
 * O layout raiz só define o `metadataBase`; os ícones e o manifesto vêm das convenções de `app/`.
 */
export const metadadosDaPagina: Metadata = {
  title: TITULO,
  description: DESCRICAO,
  authors: [{ name: NOME_COMPLETO, url: '/' }],
  creator: NOME_COMPLETO,
  publisher: NOME_COMPLETO,
  category: 'technology',
  alternates: {
    canonical: '/',
  },
  robots: ehAmbientePreview()
    ? { index: false, follow: false }
    : {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          'max-image-preview': 'large',
          'max-snippet': -1,
        },
      },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    siteName: NOME_COMPLETO,
    url: '/',
    title: TITULO,
    description: DESCRICAO,
    images: [IMAGEM_OG],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITULO,
    description: DESCRICAO,
    images: [{ url: OG_IMAGEM_CAMINHO, alt: OG_ALT }],
  },
}
