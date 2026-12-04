import type { MetadataRoute } from 'next'
import { SITE_URL, ehAmbientePreview } from '@/lib/metadados'

export const dynamic = 'force-static'

/**
 * Gera `out/robots.txt` estático.
 * Nunca bloqueia previews com `Disallow: /`, pois o Googlebot precisa rastrear a página
 * para ler `X-Robots-Tag: noindex` (Cloudflare Pages) e `<meta name="robots" content="noindex">`.
 */
export default function robots(): MetadataRoute.Robots {
  if (ehAmbientePreview()) {
    return { rules: { userAgent: '*', allow: '/' } }
  }
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
