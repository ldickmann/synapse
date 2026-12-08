// Todas as strings do site. Os fatos vêm dos outros arquivos de lib/.
import { NUMERO_WHATSAPP } from './contato'
import { CIDADE, MUNICIPIO, NOME_COMPLETO } from './marca'
import {
  ATENDIMENTO,
  CIDADES_REGIAO,
  HORARIO_ATENDIMENTO,
  REGIAO,
  formatarListaCidades,
  type CategoriaPergunta,
  type Servico,
} from './oferta'
import type { CategoriaTrabalho, NaturezaTrabalho } from './trabalhos'

/** Atalho clicável do marquee do Hero (puro, sem visual — G21). */
export type AtalhoPapel = {
  readonly rotulo: string
  readonly href: string
  readonly servico?: Servico
}

/** O nome gigante do hero, uma palavra por linha. */
export const NOME_GIGANTE: readonly string[] = NOME_COMPLETO.split(' ')

/** Papéis do marquee com âncora de destino e serviço opcional para pré-seleção na rede. */
export const PAPEIS_ATALHOS: readonly AtalhoPapel[] = [
  { rotulo: 'Front-end', href: '#quem' },
  { rotulo: 'Sites', href: '#servicos', servico: 'site' },
  { rotulo: 'Sistemas', href: '#servicos', servico: 'sistema' },
  { rotulo: 'Manutenção', href: '#servicos', servico: 'manutencao' },
  { rotulo: MUNICIPIO, href: '#quem' },
]

export const PAPEIS: readonly string[] = PAPEIS_ATALHOS.map((p) => p.rotulo)

/** Falas curtas do mini-balão decorativo do Dendê pousado no Hero (renderizadas via `content: attr(data-fala)`). */
export const HERO_DENDE_FALAS: readonly string[] = ['oi', 'clique em LUCAS', 'chama no WhatsApp', 'sinapse ativa']

export const HERO_DENDE_ROTULO = 'Dendê pousado no nome: toque para reagir'
export const HERO_PALAVRA_ACAO = 'ativar efeito visual de decodificação'
export const HERO_PAUSAR_CURTO = 'Pausar'
export const HERO_PAUSAR_COMPLEMENTO = ' animações'
export const HERO_XRAY_TEXTO = 'Hero: decodificação binária sob demanda, brasas PixelFX e Dendê 32-bit'

export const H1 = `Faço o site do seu negócio em ${MUNICIPIO}.`
export const APOIO = `Sites, sistemas e manutenção direto com quem constrói. Experiência com negócios locais: presencial a combinar em ${formatarListaCidades([MUNICIPIO, ...CIDADES_REGIAO])}, ou à distância.`
export const BOTAO_WHATSAPP = 'Chamar no WhatsApp'

export const NAV: readonly { href: string; rotulo: string }[] = [
  { href: '#servicos', rotulo: 'Serviços' },
  { href: '#trabalhos', rotulo: 'Trabalhos' },
  { href: '#quem', rotulo: 'Quem' },
  { href: '#perguntas', rotulo: 'Perguntas' },
  { href: '#contato', rotulo: 'Contato' },
]

/** Subtítulos curtos exibidos na gaveta de navegação do celular. */
export const NAV_DESCRICOES: Readonly<Record<string, string>> = {
  '#servicos': 'Rede neural interativa e frentes de trabalho',
  '#trabalhos': 'Projetos publicados para abrir agora',
  '#quem': 'Quem constrói e placa de contato em Blumenau',
  '#perguntas': 'Dúvidas comuns antes de começar',
  '#contato': 'Conversa direta pelo WhatsApp',
}

export const CABECALHO_MENU_ABRIR = 'Abrir menu de seções'
export const CABECALHO_MENU_FECHAR = 'Fechar menu de seções'
export const PULAR_CONTEUDO = 'Pular para o conteúdo'
export const CABECALHO_DENDE_ROTULO = 'Dendê na barra: ver dica desta seção'
export const CABECALHO_WHATSAPP = 'WhatsApp'
export const CABECALHO_WHATSAPP_ROTULO = 'Chamar no WhatsApp'

/** Dicas contextuais curtas exibidas pelo Dendê da barra conforme a seção ativa. */
export const DICAS_DENDE_SECAO: Readonly<Record<string, string>> = {
  topo: 'explore as sinapses',
  servicos: 'arraste no sensor 12×12',
  trabalhos: 'espie os 3 projetos',
  quem: 'toque nos 8 chips da RAM',
  perguntas: 'filtre e abra suas dúvidas',
  contato: 'monte sua mensagem no WhatsApp',
}

export const BOOT_TEXTO = 'iniciando sinapses'

export const SOBRE_TITULO = 'Quem faz'
export const SOBRE_LIDE = `${NOME_COMPLETO}, desenvolvedor front-end em ${CIDADE}.`
export const SOBRE_ATENDIMENTO = `${ATENDIMENTO}.`
export const SOBRE_ROTAS = {
  perto: `Em ${formatarListaCidades([MUNICIPIO, ...CIDADES_REGIAO])}, reunião presencial a combinar.`,
  longe: `Para Santa Catarina e ${REGIAO.distancia}, atendo à distância.`,
} as const
export const SOBRE_TRAJETORIA_TITULO = 'Trajetória na prática'
export const SOBRE_LINKEDIN_ROTULO = 'Ver perfil no LinkedIn'
export const AVISO_NOVA_ABA = '(abre em nova aba)'
export const SOBRE_DENDE_ROTULO = 'Acionar Dendê leitor nos chips da RAM'
export const SOBRE_DENDE_FALA_LEITURA = 'lendo DLK'
export const SOBRE_DENDE_FALA_ESCRITA = 'gravando DLK'
export const SOBRE_BOTAO_COPIAR = 'Copiar número'
export const SOBRE_COPIADO_STATUS = 'Número copiado para a área de transferência.'
export const SOBRE_COPIAR_INDISPONIVEL = 'Selecione o número acima para copiar.'
export const SOBRE_DIP_RAIO_X = 'Bastidores técnicos'
export const SOBRE_DIP_DESCRICAO =
  'Mostra detalhes técnicos de como cada seção foi construída (para quem avalia o código).'
export const SOBRE_XRAY_TEXTO =
  'Quem faz: placa PCB em CSS, RAM DIMM 128b com holograma 32-bit, Dendê leitor com laser e chave DIP'

/** Blumenau, SC: as coordenadas mostradas na placa de Quem faz. */
export const COORDENADAS = { lat: '-26.9189', lon: '-49.0658' } as const

/**
 * Converte COORDENADAS em graus com vírgula e hemisfério ("26,9189° S" e "49,0658° O").
 * Valida faixa geográfica e finitude para falhar explicitamente em build caso os dados fiquem inválidos.
 */
export function coordenadaFormatada(coordenadas: { readonly lat: string; readonly lon: string } = COORDENADAS): {
  readonly lat: string
  readonly lon: string
} {
  const formatar = (bruto: string, positivo: string, negativo: string, limite: number) => {
    const limpo = bruto.trim()
    if (limpo === '') throw new RangeError('Coordenada vazia não pode ser formatada')
    const numero = Number(limpo)
    if (!Number.isFinite(numero) || Math.abs(numero) > limite) {
      throw new RangeError(`Coordenada fora da faixa válida: ${bruto}`)
    }
    const absoluto = Math.abs(numero).toFixed(4).replace('.', ',')
    return `${absoluto}° ${numero < 0 ? negativo : positivo}`
  }
  return {
    lat: formatar(coordenadas.lat, 'N', 'S', 90),
    lon: formatar(coordenadas.lon, 'L', 'O', 180),
  }
}

/**
 * Formata telefone brasileiro com DDI+DDD: aceita 13 dígitos (celular `5-4`, ex.: `+55 (47) 98842-0692`)
 * ou 12 dígitos (fixo `4-4`), ignorando caracteres não numéricos; devolve o valor original se fora do padrão.
 */
export function numeroFormatado(numero: string = NUMERO_WHATSAPP): string {
  const digitos = numero.replace(/\D/g, '')
  if (digitos.length !== 13 && digitos.length !== 12) return numero
  const pais = digitos.slice(0, 2)
  const ddd = digitos.slice(2, 4)
  const resto = digitos.slice(4)
  const corte = digitos.length === 13 ? 5 : 4
  return `+${pais} (${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`
}

export const SERVICOS_TITULO = 'Serviços'
export const SERVICOS_APOIO =
  'Escolha o que o seu negócio precisa hoje. Cada projeto é feito direto comigo, do planejamento até ir ao ar.'
export const SERVICOS_PRATICA_TITULO = 'Como funciona na prática'
export const SERVICOS_PROCESSO_TITULO = 'Como funciona do primeiro contato até ir ao ar'
export const SERVICOS_PROCESSO_SUBTITULO =
  'Cada etapa acontece direto comigo pelo WhatsApp, sem intermediário e sem compromisso no orçamento.'
export const REDE_DEMONSTRACAO_ROTULO = 'Demonstração interativa da rede neural'
export const REDE_BOTAO_RUIDO = 'Testar ruído'
export const REDE_BOTAO_RESTAURAR = 'Restaurar'
export const REDE_TELEMETRIA_PADRAO =
  'Demonstração interativa: toque ou arraste nos pixels do sensor 12×12 para testar a rede.'
export const SERVICOS_XRAY_TEXTO =
  'Rede 16-28-28-3: pintura contínua 12×12, Operador 32-bit com acting e Escada de Jacó dual-buffer'

/** Rótulos curtos compartilhados pelas chaves táteis e pelas saídas da rede neural. */
export const ROTULOS_SERVICOS_CURTOS: Readonly<Record<Servico, string>> = {
  site: 'Site',
  sistema: 'Sistema',
  manutencao: 'Manutenção',
}

export const SERVICOS_LINHAS: Readonly<Record<Servico, string>> = {
  site: 'Carrega rápido, funciona no celular e diz o que você faz e como falar com você.',
  sistema: 'Um painel ou sistema feito para o jeito que o seu negócio trabalha.',
  manutencao: 'Se o site já existe, eu cuido dele: correções, melhorias e novas páginas.',
}

export const FRASE_GIGANTE = `${ATENDIMENTO}.`

export const TRABALHOS_TITULO = 'Trabalhos'
export const TRABALHOS_APOIO = 'Sites e sistemas que já estão no ar. Toque para abrir numa aba nova.'
export const TRABALHOS_FILTRO_ROTULO = 'Filtrar trabalhos por categoria'
export const TRABALHOS_LINK_CODIGO = 'Ver código'
export const TRABALHOS_BOTAO_DETALHES = 'Detalhes'
export const TRABALHOS_CTA_TEXTO = 'Quer um site ou sistema parecido para o seu negócio?'
export const TRABALHOS_XRAY_TEXTO =
  'Trabalhos: grade 4:3 responsiva, filtros progressivos, Fenda de Prisma 32-bit, Belezuura em Shopify Headless com CI/CD GitHub Actions e Docker em VPS, e Smash Burger em Vue 3'

/** Selos transparentes diferenciando caso real em produção de projetos demonstrativos (CDC art. 37). */
export const TRABALHOS_NATUREZA_ROTULO: Readonly<Record<NaturezaTrabalho, string>> = {
  real: 'Loja real em Blumenau',
  demonstrativo: 'Projeto demonstrativo',
}

/** Texto do link principal de cada trabalho conforme a categoria da entrega. */
export const TRABALHOS_LINK_POR_CATEGORIA: Readonly<Record<CategoriaTrabalho, string>> = {
  site: 'Abrir o site',
  sistema: 'Abrir o sistema',
  loja: 'Abrir a loja',
}

/** Rótulos curtos das categorias usados nos cartões de trabalhos. */
export const TRABALHOS_CATEGORIAS_ROTULO: Readonly<Record<CategoriaTrabalho, string>> = {
  site: 'Site',
  sistema: 'Sistema',
  loja: 'Loja',
}

/** Opções do filtro progressivo da seção de Trabalhos (sempre começa em `todos` para paridade X3). */
export const TRABALHOS_FILTROS: readonly { readonly id: 'todos' | CategoriaTrabalho; readonly rotulo: string }[] = [
  { id: 'todos', rotulo: 'Todos' },
  { id: 'site', rotulo: 'Site' },
  { id: 'sistema', rotulo: 'Sistema' },
  { id: 'loja', rotulo: 'Loja' },
]

export const PERGUNTAS_TITULO = 'Perguntas que sempre aparecem'
export const PERGUNTAS_FILTRO_ROTULO = 'Filtrar perguntas por assunto'
export const PERGUNTAS_PONTE_CONTATO = 'Montar mensagem no WhatsApp'
export const PERGUNTAS_XRAY_TEXTO =
  'Perguntas: filtros progressivos, acordeões nativos com PixelFX feixe e ponte direta ao montador'

/** Opções do filtro progressivo de perguntas (inicia em `todas` para paridade X3 sem JS). */
export const PERGUNTAS_FILTROS: readonly { readonly id: 'todas' | CategoriaPergunta; readonly rotulo: string }[] = [
  { id: 'todas', rotulo: 'Todas' },
  { id: 'comecar', rotulo: 'Começar' },
  { id: 'atendimento', rotulo: 'Atendimento' },
  { id: 'tecnico', rotulo: 'Técnico' },
]

export const CONTATO_TITULO = 'Contato'
export const CONTATO_TEXTO = 'Me conta o que o seu negócio precisa, sem compromisso. Eu respondo direto pelo WhatsApp.'
export const CONTATO_MONTADOR_ASSUNTO = 'Sobre o que vamos conversar (opcional):'
export const CONTATO_MONTADOR_FORMATO = 'Formato da conversa:'
export const CONTATO_MONTADOR_PREVIA_ROTULO = 'Mensagem pronta para o WhatsApp:'
export const CONTATO_CARGA_DICA = `Atendimento direto com Lucas pelo WhatsApp, de ${HORARIO_ATENDIMENTO}.`
export const CONTATO_DENDE_ROTULO = 'Dendê acenando no contato: toque para reagir'
export const CONTATO_DENDE_FALAS: readonly string[] = ['chama aí', 'mensagem pronta', 'vamos conversar']
export const CONTATO_XRAY_TEXTO =
  'Contato: montador em 2 toques com link dinâmico wa.me, Farol WhatsApp e Dendê acenando 32-bit'
export const RODAPE_TOPO = 'Voltar ao topo'
export const RODAPE_REVER_ABERTURA = 'Rever abertura'

export const NAO_ENCONTRADA_CODIGO = 'Erro 404'
export const NAO_ENCONTRADA_TITULO = 'Página não encontrada'
export const NAO_ENCONTRADA_TEXTO =
  'O endereço que você tentou abrir não existe ou foi movido. Volte para a página inicial ou fale direto comigo pelo WhatsApp.'
export const NAO_ENCONTRADA_VOLTAR = 'Voltar para o início'

/** Trechos de script que flutuam atrás do texto (decorativos, aria-hidden). "01000100 01001100 01001011" é DLK em ASCII. */
export const TRECHOS: readonly (readonly string[])[] = [
  ['const disparar = (x) =>', '  x > limiar ? x : 0', 'rede.camadas.map(disparar)'],
  ['01000100 01001100 01001011', 'peso += taxa * erro', 'while (erro > 0.01) treinar()'],
  ['fetch("/orcamento")', '  .then(ler)', '  .then(responder)'],
]
