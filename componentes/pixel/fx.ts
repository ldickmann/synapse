// Barramento pub/sub tipado para os 6 PixelFX semânticos e as brasas do Hero.
// Sem dependência de DOM: qualquer componente ou teste pode emitir e assinar eventos com segurança.

/** Retângulo em coordenadas de viewport (`getBoundingClientRect`) usado por efeitos ancorados. */
export type RetanguloFx = {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Tokens da paleta Carina + WhatsApp aceitos pelos PixelFX (mapeados em runtime via G26). */
export type CorTokenFx = 'azul' | 'acento' | 'dourado' | 'pessego' | 'rosa' | 'estrela' | 'whatsapp'

/** Selos textuais pixelados permitidos no efeito `selo` (fechados para manter bitmap compacto). */
export type TextoSeloFx = '+WHATSAPP' | '+COPIADO'

/** União discriminada dos 6 efeitos semânticos globais e das brasas do Hero. */
export type EventoFx =
  | { readonly tipo: 'mira'; readonly rect: RetanguloFx; readonly cor?: CorTokenFx }
  | { readonly tipo: 'ondas'; readonly x: number; readonly y: number; readonly cor?: CorTokenFx }
  | { readonly tipo: 'feixe'; readonly rect: RetanguloFx; readonly cor?: CorTokenFx }
  | { readonly tipo: 'pcb'; readonly x: number; readonly y: number; readonly cor?: CorTokenFx }
  | {
      readonly tipo: 'selo'
      readonly x: number
      readonly y: number
      readonly texto: TextoSeloFx
      readonly cor?: CorTokenFx
    }
  | { readonly tipo: 'ignicao'; readonly y: number; readonly cor?: CorTokenFx }
  | { readonly tipo: 'brasas'; readonly rect: RetanguloFx; readonly cor?: CorTokenFx }

/** Assinatura de um ouvinte registrado no barramento de PixelFX. */
export type OuvinteFx = (evento: EventoFx) => void

const ouvintes = new Set<OuvinteFx>()

/** Emite um evento de PixelFX para todos os ouvintes atualmente inscritos. */
export function emitirFx(evento: EventoFx): void {
  if (ouvintes.size === 0) return
  for (const ouvinte of Array.from(ouvintes)) {
    ouvinte(evento)
  }
}

/** Registra um ouvinte de PixelFX e devolve a função de remoção (segura no StrictMode). */
export function assinarFx(ouvinte: OuvinteFx): () => void {
  ouvintes.add(ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
  }
}
