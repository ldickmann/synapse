import type { MetadataRoute } from 'next'
import { SITE_URL, ULTIMA_ATUALIZACAO_CONTEUDO } from '@/lib/metadados'

export const dynamic = 'force-static'

/**
 * Gera `out/sitemap.xml` estático apenas com a rota canônica do site.
 * Omite `changeFrequency` e `priority` (ignorados pelo Google) e usa data explícita de conteúdo
 * em vez de `new Date()` para manter `lastmod` verificável.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${SITE_URL}/`,
      lastModified: ULTIMA_ATUALIZACAO_CONTEUDO,
    },
  ]
}
