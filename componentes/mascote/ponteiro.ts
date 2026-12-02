// Rastreador singleton leve do ponteiro com contagem de assinantes para eye-tracking do Dendê.
// Registra `pointermove` e `pointerdown` passivos em `window` só enquanto houver >= 1 assinante (StrictMode-safe).

/** Fotografia imutável da posição mais recente do ponteiro e do instante da última interação. */
export type EstadoPonteiro = {
  readonly x: number
  readonly y: number
  readonly ultimaAtividadeMs: number
}

/** Direção discreta do olhar do mascote para o ponteiro. */
export type DirecaoOlhar = {
  readonly lookX: -1 | 0 | 1
  readonly lookY: -1 | 0 | 1
}

const ZONA_MORTA_PX = 28

let assinantes = 0
let temPosicao = false
let posX = -1
let posY = -1
let ultimaAtividadeMs = 0

function aoPonteiro(e: PointerEvent): void {
  posX = e.clientX
  posY = e.clientY
  ultimaAtividadeMs = performance.now()
  temPosicao = true
}

/**
 * Inscreve um consumidor no rastreador global de ponteiro.
 * Devolve a função de cancelamento idempotente (segura contra dupla chamada no StrictMode).
 */
export function assinarPonteiro(): () => void {
  if (typeof window === 'undefined') return () => undefined

  assinantes += 1
  if (assinantes === 1) {
    if (ultimaAtividadeMs === 0) ultimaAtividadeMs = performance.now()
    window.addEventListener('pointermove', aoPonteiro, { passive: true })
    window.addEventListener('pointerdown', aoPonteiro, { passive: true })
  }

  let ativo = true
  return () => {
    if (!ativo) return
    ativo = false
    assinantes = Math.max(0, assinantes - 1)
    if (assinantes === 0) {
      window.removeEventListener('pointermove', aoPonteiro)
      window.removeEventListener('pointerdown', aoPonteiro)
    }
  }
}

/** Retorna a última posição conhecida do ponteiro e o timestamp da atividade mais recente. */
export function lerPonteiro(): EstadoPonteiro {
  return {
    x: posX,
    y: posY,
    ultimaAtividadeMs,
  }
}

/** Calcula a direção discreta (`-1 | 0 | 1`) do olhar de `el` em direção ao ponteiro atual. */
export function calcularOlhar(el: HTMLElement | null): DirecaoOlhar {
  if (!el || !temPosicao) return { lookX: 0, lookY: 0 }
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return { lookX: 0, lookY: 0 }

  const dx = posX - (rect.left + rect.width / 2)
  const dy = posY - (rect.top + rect.height / 2)
  const lookX: -1 | 0 | 1 = dx < -ZONA_MORTA_PX ? -1 : dx > ZONA_MORTA_PX ? 1 : 0
  const lookY: -1 | 0 | 1 = dy < -ZONA_MORTA_PX ? -1 : dy > ZONA_MORTA_PX ? 1 : 0
  return { lookX, lookY }
}
