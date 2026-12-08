'use client'

import { useEffect, useState } from 'react'

// Texto que "decodifica": por alguns instantes cada letra mostra 0 ou 1 e vai assentando da esquerda
// para a direita. O texto real fica sempre no DOM (paridade X3); a camada que cicla é aria-hidden e
// só existe durante a animação. Sem JavaScript ou com movimento reduzido, nada acontece.

const DURACAO_REDECODIFICAR_MS = 420
const PASSO_QUADRO_MS = 45

/** Propriedades do texto com decodificação binária inicial e sob demanda. */
export type PropsDecodificar = {
  readonly texto: string
  readonly ativo: boolean
  readonly atraso?: number
  readonly duracao?: number
  readonly gatilho?: number
  readonly className?: string
}

/**
 * Decodifica `texto` de 0 e 1 para as letras reais na carga inicial (`gatilho === 0`, usando `atraso` e `duracao`)
 * e re-decodifica imediatamente em 420 ms sempre que `gatilho` incrementar, mantendo `.sinapse-decod-real`
 * intacto no DOM para preservar X3 e `esperarEntrada()`.
 */
export function Decodificar({
  texto,
  ativo,
  atraso = 0,
  duracao = 700,
  gatilho = 0,
  className = '',
}: PropsDecodificar) {
  const [camada, setCamada] = useState<string | null>(null)

  useEffect(() => {
    if (!ativo) return
    let quadro = 0
    let ultimoDesenho = 0
    const atrasoEfetivo = gatilho > 0 ? 0 : atraso
    const duracaoEfetiva = gatilho > 0 ? DURACAO_REDECODIFICAR_MS : duracao
    const inicio = performance.now() + atrasoEfetivo
    const letras = [...texto]

    const passo = (agora: number) => {
      const p = (agora - inicio) / duracaoEfetiva
      if (p >= 1) {
        setCamada(null)
        return
      }
      if (p >= 0 && (ultimoDesenho === 0 || agora - ultimoDesenho >= PASSO_QUADRO_MS)) {
        ultimoDesenho = agora
        setCamada(
          letras
            .map((letra, i) => {
              if (letra === ' ') return ' '
              const limiar = (i / letras.length) * 0.8
              return p > limiar + 0.2 ? letra : Math.random() < 0.5 ? '0' : '1'
            })
            .join(''),
        )
      }
      quadro = requestAnimationFrame(passo)
    }

    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
  }, [ativo, atraso, duracao, gatilho, texto])

  const camadaVisivel = ativo ? camada : null

  return (
    <span className={`sinapse-decod ${className}`} data-decodificando={camadaVisivel !== null ? 'true' : 'false'}>
      <span className="sinapse-decod-real">{texto}</span>
      {camadaVisivel !== null && (
        <span className="sinapse-decod-camada" aria-hidden="true">
          {camadaVisivel}
        </span>
      )}
    </span>
  )
}
