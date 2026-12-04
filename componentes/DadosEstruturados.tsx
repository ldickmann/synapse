import { serializarJsonLd } from '@/lib/dados-estruturados'

/**
 * Bloco JSON-LD Schema.org renderizado no servidor.
 * Usa filho string direto em `<script type="application/ld+json">`, reconhecido como script data
 * block no React 19 (sem `dangerouslySetInnerHTML` e com 0 bytes no JS do cliente).
 */
export function DadosEstruturados() {
  return <script type="application/ld+json">{serializarJsonLd()}</script>
}
