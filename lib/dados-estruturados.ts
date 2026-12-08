// Grafo JSON-LD Schema.org puro a partir dos fatos verificados em `lib/` (sem visual — G21).
import { NUMERO_WHATSAPP } from './contato'
import { MUNICIPIO, NOME_COMPLETO, NOME_CURTO } from './marca'
import {
  DESCRICAO,
  OG_ALT,
  OG_ALTURA,
  OG_IMAGEM_CAMINHO,
  OG_LARGURA,
  SITE_URL,
  TITULO,
  ULTIMA_ATUALIZACAO_CONTEUDO,
} from './metadados'
import { CIDADES_REGIAO, PERFIL_LINKEDIN, SERVICOS } from './oferta'
import { SERVICOS_LINHAS } from './texto'
import { TRABALHOS_REAIS } from './trabalhos'

const PERFIS_MESMA_PESSOA: readonly string[] = ['https://github.com/ldickmann', PERFIL_LINKEDIN]

const COMPETENCIAS_CONHECIDAS: readonly string[] = [
  'Desenvolvimento front-end',
  'Criação de sites institucionais',
  'Landing pages',
  'Sistemas web sob medida',
  'Manutenção e evolução de sites',
]

/**
 * Converte telefone brasileiro com DDI+DDD para formato internacional E.164 (`+<digitos>`).
 * Aceita 12 dígitos (fixo) ou 13 dígitos (celular) e lança `RangeError` se inválido.
 */
export function telefoneE164(numero: string = NUMERO_WHATSAPP): string {
  const digitos = numero.replace(/\D/g, '')
  if (digitos.length !== 12 && digitos.length !== 13) {
    throw new RangeError(`Telefone fora do padrão brasileiro com DDI+DDD (12 ou 13 dígitos): "${numero}"`)
  }
  return `+${digitos}`
}

/**
 * Valida URLs externas aceitando exclusivamente o protocolo `https:`.
 * Retorna `null` para entradas ausentes, malformadas ou com protocolos não seguros.
 */
export function urlHttpsSegura(bruta: string | null | undefined): string | null {
  if (!bruta) return null
  try {
    const url = new URL(bruta)
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

/**
 * Constrói o grafo Schema.org (`@graph`) interligado por `@id` com `WebSite`, `ProfilePage`,
 * `Person`, 3 `Service` com `areaServed` e `CreativeWork` dos trabalhos reais visíveis.
 * Omite `LocalBusiness`/`ProfessionalService` (sem endereço físico público) e qualquer dado pendente (§6).
 */
export function construirGrafoJsonLd(): Record<string, unknown> {
  const base = `${SITE_URL}/`
  const idWebSite = `${base}#website`
  const idWebPage = `${base}#webpage`
  const idPerson = `${base}#person`
  const imagemOg = `${SITE_URL}${OG_IMAGEM_CAMINHO}`

  const perfisValidados = PERFIS_MESMA_PESSOA.flatMap((bruta) => {
    const segura = urlHttpsSegura(bruta)
    return segura ? [segura] : []
  })

  const areaAtendida: Record<string, string>[] = [
    { '@type': 'City', name: MUNICIPIO },
    ...CIDADES_REGIAO.map((cidade) => ({ '@type': 'City', name: cidade })),
    { '@type': 'AdministrativeArea', name: 'Santa Catarina' },
    { '@type': 'Country', name: 'Brasil' },
  ]

  const nosServicos = SERVICOS.map((servico) => ({
    '@type': 'Service',
    '@id': `${base}#servico-${servico.id}`,
    name: servico.nome,
    description: SERVICOS_LINHAS[servico.id],
    provider: { '@id': idPerson },
    areaServed: areaAtendida,
  }))

  const nosTrabalhos = TRABALHOS_REAIS.flatMap((trabalho) => {
    const url = urlHttpsSegura(trabalho.link)
    if (!url) return []
    const item: Record<string, unknown> = {
      '@type': 'CreativeWork',
      '@id': `${base}#trabalho-${trabalho.id}`,
      name: trabalho.nome,
      url,
      description: trabalho.detalhe,
      inLanguage: 'pt-BR',
      creator: { '@id': idPerson },
    }
    if (trabalho.imagem && trabalho.imagem.startsWith('/')) {
      item.image = `${SITE_URL}${trabalho.imagem}`
    }
    return [item]
  })

  const noPessoa: Record<string, unknown> = {
    '@type': 'Person',
    '@id': idPerson,
    name: NOME_COMPLETO,
    alternateName: NOME_CURTO,
    jobTitle: 'Desenvolvedor front-end',
    description: DESCRICAO,
    url: base,
    image: imagemOg,
    telephone: telefoneE164(),
    address: {
      '@type': 'PostalAddress',
      addressLocality: MUNICIPIO,
      addressRegion: 'SC',
      addressCountry: 'BR',
    },
    knowsAbout: COMPETENCIAS_CONHECIDAS,
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Serviços de desenvolvimento web',
      itemListElement: SERVICOS.map((servico) => ({
        '@type': 'Offer',
        itemOffered: { '@id': `${base}#servico-${servico.id}` },
      })),
    },
  }

  if (perfisValidados.length > 0) {
    noPessoa.sameAs = perfisValidados
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': idWebSite,
        url: base,
        name: NOME_COMPLETO,
        alternateName: [NOME_CURTO, 'DLK'],
        description: DESCRICAO,
        inLanguage: 'pt-BR',
        publisher: { '@id': idPerson },
      },
      {
        '@type': 'ProfilePage',
        '@id': idWebPage,
        url: base,
        name: TITULO,
        description: DESCRICAO,
        inLanguage: 'pt-BR',
        dateModified: ULTIMA_ATUALIZACAO_CONTEUDO,
        isPartOf: { '@id': idWebSite },
        mainEntity: { '@id': idPerson },
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: imagemOg,
          width: OG_LARGURA,
          height: OG_ALTURA,
          caption: OG_ALT,
        },
      },
      noPessoa,
      ...nosServicos,
      ...nosTrabalhos,
    ],
  }
}

/**
 * Serializa o grafo JSON-LD escapando caracteres que poderiam encerrar ou quebrar `<script>`
 * (`<`, `>`, `&`, `\u2028` e `\u2029`), garantindo defesa em profundidade sem `dangerouslySetInnerHTML`.
 */
export function serializarJsonLd(grafo: Record<string, unknown> = construirGrafoJsonLd()): string {
  return JSON.stringify(grafo)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
