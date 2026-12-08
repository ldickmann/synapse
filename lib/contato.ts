// PENDENTE (docs/especificacao.md §6): número definitivo do WhatsApp, com 55 + DDD + número.
export const NUMERO_WHATSAPP = '5547988420692'

export const MENSAGEM_WHATSAPP = 'Oi Lucas, vi seu site e quero conversar sobre um site para meu negócio.'

/** Assunto selecionado no Montador em 2 toques da seção Contato. */
export type AssuntoWhatsApp = 'site' | 'sistema' | 'manutencao'

/** Preferência de atendimento selecionada no Montador em 2 toques da seção Contato. */
export type FormatoWhatsApp = 'qualquer' | 'presencial' | 'distancia'

/** Opção pura de assunto do Montador de mensagem de WhatsApp. */
export type OpcaoAssuntoWhatsApp = {
  readonly id: AssuntoWhatsApp
  readonly rotulo: string
  readonly trecho: string
}

/** Opção pura de formato de conversa do Montador de mensagem de WhatsApp. */
export type OpcaoFormatoWhatsApp = {
  readonly id: FormatoWhatsApp
  readonly rotulo: string
  readonly sufixo: string
}

/** Opções de assunto do Montador (o primeiro item compõe exatamente `MENSAGEM_WHATSAPP` para preservar G4). */
export const OPCOES_ASSUNTO_WHATSAPP: readonly OpcaoAssuntoWhatsApp[] = [
  { id: 'site', rotulo: 'Site novo', trecho: 'um site para meu negócio' },
  { id: 'sistema', rotulo: 'Sistema sob medida', trecho: 'um sistema sob medida' },
  { id: 'manutencao', rotulo: 'Melhorar site atual', trecho: 'melhorar um site que já existe' },
]

/** Opções de formato do Montador (`qualquer` mantém sufixo vazio para preservar G4 na carga inicial). */
export const OPCOES_FORMATO_WHATSAPP: readonly OpcaoFormatoWhatsApp[] = [
  { id: 'qualquer', rotulo: 'Tanto faz', sufixo: '' },
  {
    id: 'presencial',
    rotulo: 'Presencial a combinar (Blumenau, Indaial e Timbó)',
    sufixo: ' Podemos combinar uma reunião presencial em Blumenau, Indaial ou Timbó.',
  },
  { id: 'distancia', rotulo: 'À distância', sufixo: ' Prefiro atendimento à distância.' },
]

/**
 * Monta a mensagem inicial do WhatsApp a partir do assunto e do formato escolhidos.
 * Com os padrões (`'site'`, `'qualquer'`), devolve literalmente `MENSAGEM_WHATSAPP` (preserva G4).
 */
export function montarMensagemWhatsApp(
  assunto: AssuntoWhatsApp = 'site',
  formato: FormatoWhatsApp = 'qualquer',
): string {
  const itemAssunto = OPCOES_ASSUNTO_WHATSAPP.find((opcao) => opcao.id === assunto) ?? OPCOES_ASSUNTO_WHATSAPP[0]
  const itemFormato = OPCOES_FORMATO_WHATSAPP.find((opcao) => opcao.id === formato) ?? OPCOES_FORMATO_WHATSAPP[0]
  const trecho = itemAssunto?.trecho ?? 'um site para meu negócio'
  const sufixo = itemFormato?.sufixo ?? ''
  return `Oi Lucas, vi seu site e quero conversar sobre ${trecho}.${sufixo}`
}

/**
 * Monta o link oficial `https://wa.me/...` com a mensagem codificada.
 * Sem argumento (ou com string vazia), usa `MENSAGEM_WHATSAPP` (G4).
 */
export function linkWhatsApp(mensagem: string = MENSAGEM_WHATSAPP): string {
  const texto = mensagem.trim() === '' ? MENSAGEM_WHATSAPP : mensagem
  return `https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(texto)}`
}
