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

/** Fluxo prático em 3 etapas por serviço (sem numeração artificial nem preços ou prazos inventados — §1/G22). */
export const SERVICOS_PRATICA: Readonly<Record<Servico, readonly [EtapaPratica, EtapaPratica, EtapaPratica]>> = {
  site: [
    {
      titulo: 'Conversa direta',
      texto: 'Entendo o seu negócio e o objetivo principal da página.',
    },
    {
      titulo: 'Celular primeiro',
      texto: 'Desenho leve que abre rápido no celular e leva direto ao WhatsApp.',
    },
    {
      titulo: 'No ar',
      texto: 'Entrego publicado, configurado e pronto para compartilhar.',
    },
  ],
  sistema: [
    {
      titulo: 'Mapeamento',
      texto: 'Entendo a rotina da equipe para reduzir controles soltos e retrabalho.',
    },
    {
      titulo: 'Interface clara',
      texto: 'Telas objetivas e rápidas para quem usa todo dia.',
    },
    {
      titulo: 'Evolução contínua',
      texto: 'Entregas testáveis acompanhando o crescimento do negócio.',
    },
  ],
  manutencao: [
    {
      titulo: 'Diagnóstico',
      texto: 'Avalio velocidade no celular, acessibilidade e problemas visuais.',
    },
    {
      titulo: 'Ajustes diretos',
      texto: 'Corrijo falhas e crio novas páginas sem refazer o que funciona.',
    },
    {
      titulo: 'Contato direto',
      texto: 'Você fala direto com quem mexe no código, sem intermediário.',
    },
  ],
}

/** Municípios do Vale do Itajaí atendidos presencialmente além de Blumenau (alinhado ao Google Business Profile). */
export const CIDADES_REGIAO: readonly string[] = ['Gaspar', 'Indaial', 'Pomerode', 'Timbó', 'Brusque']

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
export const REUNIAO_PRESENCIAL = true

// PENDENTES (docs/especificacao.md §6). Enquanto forem null, a frase correspondente não é renderizada.
export const ANOS_EXPERIENCIA: number | null = null
export const FORMACAO: string | null = null

/** Linhas condicionais do "Sobre mim", só com os dados que existem. */
export function linhasCondicionais(): string[] {
  const linhas: string[] = []
  if (ANOS_EXPERIENCIA !== null) linhas.push(`Trabalho com sites há ${ANOS_EXPERIENCIA} anos.`)
  if (FORMACAO !== null) linhas.push(`${FORMACAO}.`)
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
    resposta: 'Depende do que o seu negócio precisa. Me chama no WhatsApp, eu entendo o caso e te passo um orçamento.',
    categoria: 'comecar',
    ponteContato: true,
  },
  {
    pergunta: `Você atende fora de ${MUNICIPIO}?`,
    resposta: `Sim. Em ${MUNICIPIO} e no ${REGIAO.vale} (${formatarListaCidades()}) eu vou até você. Para outras cidades de Santa Catarina e de ${REGIAO.distancia}, atendo à distância.`,
    categoria: 'atendimento',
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
