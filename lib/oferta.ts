// Fatos da oferta (docs/especificacao.md §1). O tom fica nos textos da página, em lib/texto.ts.
import { MUNICIPIO } from './marca'

export type Servico = 'site' | 'sistema' | 'manutencao'

export const SERVICOS: readonly { id: Servico; nome: string }[] = [
  { id: 'site', nome: 'Site institucional ou landing page' },
  { id: 'sistema', nome: 'Sistema ou painel sob medida' },
  { id: 'manutencao', nome: 'Manutenção e evolução de site que já existe' },
]

/** Etapa factual exibida na bandeja "Como funciona na prática" de cada serviço. */
export type EtapaPratica = {
  readonly titulo: string
  readonly texto: string
}

/** Fluxo geral de atendimento exibido em `#servicos` (sem preços, prazos numéricos ou promessas fixas — §1/G22). */
export const PROCESSO_ATENDIMENTO: readonly [EtapaPratica, EtapaPratica, EtapaPratica, EtapaPratica] = [
  {
    titulo: 'Conversa inicial',
    texto: 'Você me conta pelo WhatsApp o que o seu negócio precisa e tiramos as primeiras dúvidas, sem compromisso.',
  },
  {
    titulo: 'Proposta sob medida',
    texto: 'Avalio o caso e envio uma proposta individual com o escopo e as condições do projeto.',
  },
  {
    titulo: 'Construção acompanhada',
    texto: 'Eu desenvolvo falando direto com você, alinhando cada etapa em português claro.',
  },
  {
    titulo: 'Publicação e entrega',
    texto: 'Coloco no ar, testo no celular e entrego tudo configurado para você usar e compartilhar.',
  },
]

/** Fluxo prático em 3 etapas por serviço (sem numeração artificial, preços ou prazos — §1/G22). */
export const SERVICOS_PRATICA: Readonly<Record<Servico, readonly [EtapaPratica, EtapaPratica, EtapaPratica]>> = {
  site: [
    {
      titulo: 'Conversa e proposta',
      texto: 'Entendo o seu negócio pelo WhatsApp e monto uma proposta individual para o objetivo da página.',
    },
    {
      titulo: 'Construção para o celular',
      texto: 'Desenho e desenvolvo pensando no celular primeiro, alinhando cada avanço direto com você.',
    },
    {
      titulo: 'Publicação pronta',
      texto: 'Coloco no ar, configurado e pronto para levar clientes direto para o seu WhatsApp.',
    },
  ],
  sistema: [
    {
      titulo: 'Mapeamento e proposta',
      texto: 'Entendo a rotina da equipe para reduzir controles soltos e envio uma proposta sob medida.',
    },
    {
      titulo: 'Telas claras com acompanhamento',
      texto: 'Construo telas objetivas para quem usa todo dia, alinhando cada etapa direto com você.',
    },
    {
      titulo: 'Entrega testável',
      texto: 'Publico e valido o funcionamento no dia a dia, pronto para acompanhar o crescimento do negócio.',
    },
  ],
  manutencao: [
    {
      titulo: 'Diagnóstico e proposta',
      texto:
        'Avalio o site atual no celular, a velocidade e os pontos de melhoria para enviar uma proposta individual.',
    },
    {
      titulo: 'Ajustes diretos',
      texto: 'Corrijo falhas e crio novas páginas sem refazer o que já funciona bem.',
    },
    {
      titulo: 'Acompanhamento direto',
      texto: 'Você conversa e valida cada mudança direto com quem mexe no código, sem intermediário.',
    },
  ],
}

/** Municípios vizinhos atendidos com reunião presencial a combinar além de Blumenau. */
export const CIDADES_REGIAO: readonly string[] = ['Indaial', 'Timbó']

/** Formata lista de cidades em português natural ("A, B e C") com acessos indexados checados. */
export function formatarListaCidades(cidades: readonly string[] = CIDADES_REGIAO): string {
  if (cidades.length === 0) return ''
  if (cidades.length === 1) return cidades[0] ?? ''
  const ultima = cidades[cidades.length - 1] ?? ''
  return `${cidades.slice(0, -1).join(', ')} e ${ultima}`
}

export const REGIAO = {
  presencial: `${MUNICIPIO} e região`,
  vale: 'Vale do Itajaí',
  distancia: 'todo o Brasil',
} as const

export const ATENDIMENTO = 'Direto, sem intermediário: quem conversa é quem constrói'
/** Horário confirmado de atendimento direto pelo WhatsApp (docs/especificacao.md §1). */
export const HORARIO_ATENDIMENTO = 'segunda a sexta, das 9h às 12h e das 14h às 17h'
export const REUNIAO_PRESENCIAL = true

/** Perfil público verificado no LinkedIn (fonte única usada em `#quem` e `sameAs` do JSON-LD). */
export const PERFIL_LINKEDIN = 'https://linkedin.com/in/lucasdickmann'

/** Marco factual da trajetória exibido em `#quem` (dados puros, sem visual — G21). */
export type MarcoTrajetoria = {
  readonly id: string
  readonly periodo: string
  readonly titulo: string
  readonly resumo: string
}

/** Trajetória verificada de Lucas Elias Dickmann, sem jargão técnico nem dados inventados. */
export const TRAJETORIA: readonly MarcoTrajetoria[] = [
  {
    id: 'belezuura',
    periodo: 'Desde nov/2025',
    titulo: `Cofundador da Belezuura (${MUNICIPIO})`,
    resumo:
      'Loja virtual de moda e beleza. Conduzi a migração de Wix para Shopify sob medida em 9 meses, sem tirar a loja do ar.',
  },
  {
    id: 'tecnologia-regiao',
    periodo: 'Dez/2023 a ago/2025',
    titulo: 'Experiência em tecnologia na região',
    resumo:
      'Lesco Revestimentos em Itajaí (entrei como estagiário e fui promovido a Desenvolvedor de Sistemas Jr em 26 dias, jun a ago/2025), estágio em front-end na Roos Corporation em Blumenau (out/2024 a jan/2025) e portal de saúde mental do Centro Esperança em Imbituba (feito em dupla, dez/2023 a mai/2024).',
  },
  {
    id: 'negocios-locais',
    periodo: '2015 a 2022',
    titulo: `Cerca de 8 anos com negócios locais em ${MUNICIPIO}`,
    resumo:
      'Atuação como despachante e assessor imobiliário autônomo, atendendo loteadoras e imobiliárias de terrenos.',
  },
]

// PENDENTE (docs/especificacao.md §6): anos de experiência em tecnologia. Enquanto for null, a frase não aparece.
export const ANOS_EXPERIENCIA: number | null = null

/** Formação acadêmica confirmada pela UNIVALI (sem afirmar "formado" antes da colação). */
export const FORMACAO: string =
  'Formação Acadêmica: Superior em Tecnologia em Análise e Desenvolvimento de Sistemas pela UNIVALI (Universidade do Vale do Itajaí)'

/** Linhas condicionais do "Sobre mim", só com os dados confirmados. */
export function linhasCondicionais(): string[] {
  const linhas: string[] = []
  if (ANOS_EXPERIENCIA !== null) linhas.push(`Trabalho com sites há ${ANOS_EXPERIENCIA} anos.`)
  if (FORMACAO.trim() !== '') linhas.push(FORMACAO)
  return linhas
}

/** Categoria temática usada no filtro progressivo das perguntas frequentes. */
export type CategoriaPergunta = 'comecar' | 'atendimento' | 'tecnico'

/** Item factual de pergunta e resposta da seção de dúvidas frequentes (§6). */
export type Pergunta = {
  readonly pergunta: string
  readonly resposta: string
  readonly categoria: CategoriaPergunta
  readonly ponteContato?: boolean
}

/** Perguntas frequentes factuais exibidas na seção de dúvidas. */
export const PERGUNTAS: readonly Pergunta[] = [
  {
    pergunta: 'Não entendo de tecnologia. Tem problema?',
    resposta:
      'Não. Você me conta do seu negócio e eu cuido da parte técnica. A gente conversa em português claro, sem termos difíceis.',
    categoria: 'comecar',
    ponteContato: true,
  },
  {
    pergunta: 'Quanto custa?',
    resposta:
      'Cada projeto é avaliado na conversa pelo WhatsApp, de acordo com o que o seu negócio precisa — como o tipo de entrega, os recursos e se é um site novo ou melhoria de um que já existe. Sem compromisso: eu entendo o caso e envio uma proposta individual detalhando o escopo e as condições.',
    categoria: 'comecar',
    ponteContato: true,
  },
  {
    pergunta: `Você atende fora de ${MUNICIPIO}?`,
    resposta: `Sim. Em ${formatarListaCidades([MUNICIPIO, ...CIDADES_REGIAO])}, reunião presencial a combinar. Para outras cidades de Santa Catarina e de ${REGIAO.distancia}, atendo à distância.`,
    categoria: 'atendimento',
  },
  {
    pergunta: 'Como funciona depois que eu chamo no WhatsApp?',
    resposta: `A conversa abre direto comigo, sem intermediário. Atendo de ${HORARIO_ATENDIMENTO}: você conta o que o seu negócio precisa e, se fizer sentido avançar, eu preparo uma proposta individual com o escopo e as condições.`,
    categoria: 'atendimento',
    ponteContato: true,
  },
  {
    pergunta: 'O site funciona bem no celular?',
    resposta: 'Sim. Eu faço pensando no celular primeiro, porque é onde a maioria dos clientes abre.',
    categoria: 'tecnico',
  },
  {
    pergunta: 'Preciso ter domínio e hospedagem antes?',
    resposta: 'Não precisa ter antes. Eu oriento o que contratar e deixo tudo configurado.',
    categoria: 'tecnico',
  },
  {
    pergunta: 'Posso mudar textos e fotos depois?',
    resposta: 'Sim. No começo definimos o que você vai precisar alterar sozinho e eu preparo o site para isso.',
    categoria: 'tecnico',
  },
]
