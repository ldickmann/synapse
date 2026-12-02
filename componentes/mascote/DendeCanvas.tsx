'use client'

import { useEffect, useRef } from 'react'
import { criarQuadro, descarregarQuadro, type QuadroDual } from '../pixel/buffer'
import { lerPaletaPixel, type PaletaPixel } from '../pixel/paleta'
import type { EstadoDende } from './dende'
import { assinarPonteiro, calcularOlhar, lerPonteiro } from './ponteiro'

const PASSO_NORMAL_MS = 60
const CICLO_PADRAO_MS = 3800

/** Contexto passado ao callback `desenhar` a cada quadro discreto de `DendeCanvas`. */
export type ContextoQuadroDende = {
  readonly tempoMs: number
  readonly quadro: number
  readonly movimento: boolean
  readonly estado: EstadoDende
  readonly lookX: -1 | 0 | 1
  readonly lookY: -1 | 0 | 1
  readonly cicloMs: number
  readonly ociosidadeMs: number
}

/** Propriedades do canvas reutilizável do mascote Dendê 16-bit. */
export type PropsDendeCanvas = {
  readonly largura: number
  readonly altura: number
  readonly className?: string
  readonly movimento: boolean
  readonly estado: EstadoDende
  readonly desenhar: (quadro: QuadroDual, paleta: PaletaPixel, contexto: ContextoQuadroDende) => void
  readonly cicloMs?: number
}

/**
 * Canvas reutilizável do mascote Dendê 16-bit sobre `QuadroDual` (G26).
 * - Marca `className="sinapse-mascote ..."` e `data-mascote=""` para integrar o mascaramento do G7
 *   e a exceção do X4 (`data-ciclo-ms` expõe a duração real do ciclo de poses).
 * - Pausa completamente quando sai da viewport (`IntersectionObserver`) ou quando `document.hidden`.
 * - No modo normal atualiza em acumulador discreto (~60 ms / ~16 fps); em movimento reduzido
 *   avança poses discretas lentas (>= 1 s) sem `rAF` contínuo.
 */
export function DendeCanvas({
  largura,
  altura,
  className = '',
  movimento,
  estado,
  desenhar,
  cicloMs = CICLO_PADRAO_MS,
}: PropsDendeCanvas) {
  const ref = useRef<HTMLCanvasElement>(null)
  const desenhoRef = useRef(desenhar)
  const estadoRef = useRef(estado)
  const movimentoRef = useRef(movimento)
  const cicloRef = useRef(cicloMs)
  const redesenharRef = useRef<(() => void) | null>(null)

  const larguraSegura = Number.isFinite(largura) ? Math.max(1, Math.floor(largura)) : 1
  const alturaSegura = Number.isFinite(altura) ? Math.max(1, Math.floor(altura)) : 1
  const cicloSeguro = Number.isFinite(cicloMs) ? Math.max(1000, Math.round(cicloMs)) : CICLO_PADRAO_MS

  useEffect(() => {
    desenhoRef.current = desenhar
    estadoRef.current = estado
    movimentoRef.current = movimento
    cicloRef.current = cicloSeguro
    redesenharRef.current?.()
  }, [desenhar, estado, movimento, cicloSeguro])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const paleta = lerPaletaPixel(document.documentElement)
    const quadroDual = criarQuadro(larguraSegura, alturaSegura)
    const imgData = ctx.createImageData(quadroDual.w, quadroDual.h)
    canvas.width = quadroDual.w
    canvas.height = quadroDual.h

    let visivel = true
    let rafId = 0
    let timerReduzido = 0
    let ultimoPasso = 0
    let contadorQuadros = 0

    function pintar(agoraMs: number) {
      if (!canvas || !ctx) return
      const ponteiro = lerPonteiro()
      const olhar = movimentoRef.current ? calcularOlhar(canvas) : { lookX: 0 as const, lookY: 0 as const }
      const ociosidadeMs = ponteiro.ultimaAtividadeMs > 0 ? Math.max(0, agoraMs - ponteiro.ultimaAtividadeMs) : 0

      desenhoRef.current(quadroDual, paleta, {
        tempoMs: agoraMs,
        quadro: contadorQuadros,
        movimento: movimentoRef.current,
        estado: estadoRef.current,
        lookX: olhar.lookX,
        lookY: olhar.lookY,
        cicloMs: cicloRef.current,
        ociosidadeMs,
      })
      descarregarQuadro(quadroDual, imgData.data)
      ctx.putImageData(imgData, 0, 0)
    }

    function pararAgendamentos() {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
      if (timerReduzido !== 0) {
        window.clearInterval(timerReduzido)
        timerReduzido = 0
      }
    }

    function tique(agora: number) {
      rafId = 0
      if (!visivel || document.hidden || !movimentoRef.current) return
      if (ultimoPasso === 0 || agora - ultimoPasso >= PASSO_NORMAL_MS) {
        ultimoPasso = agora
        contadorQuadros += 1
        pintar(agora)
      }
      rafId = requestAnimationFrame(tique)
    }

    function sincronizarCiclo() {
      pararAgendamentos()
      if (!visivel || document.hidden) return

      pintar(performance.now())
      if (movimentoRef.current) {
        ultimoPasso = performance.now()
        rafId = requestAnimationFrame(tique)
      } else {
        // Exceção X4: mantém cadência discreta de poses >= 1 s sem laço rAF ocioso.
        const passoLento = Math.max(1000, Math.round(cicloRef.current / 2))
        timerReduzido = window.setInterval(() => {
          if (!visivel || document.hidden) return
          contadorQuadros += 1
          pintar(performance.now())
        }, passoLento)
      }
    }

    redesenharRef.current = () => {
      if (visivel && !document.hidden) pintar(performance.now())
    }

    const desassinarPonteiro = assinarPonteiro()

    let observador: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      observador = new IntersectionObserver(
        (entradas) => {
          const primeira = entradas[0]
          if (!primeira) return
          visivel = primeira.isIntersecting
          sincronizarCiclo()
        },
        { threshold: 0 },
      )
      observador.observe(canvas)
    }

    const aoVisibilidade = () => {
      sincronizarCiclo()
    }
    document.addEventListener('visibilitychange', aoVisibilidade)

    sincronizarCiclo()

    return () => {
      redesenharRef.current = null
      pararAgendamentos()
      desassinarPonteiro()
      observador?.disconnect()
      document.removeEventListener('visibilitychange', aoVisibilidade)
    }
  }, [larguraSegura, alturaSegura, movimento, cicloSeguro])

  const classes = `sinapse-mascote sinapse-mascote-canvas${className ? ` ${className}` : ''}`
  return (
    <canvas
      ref={ref}
      className={classes}
      width={larguraSegura}
      height={alturaSegura}
      data-mascote=""
      data-estado={estado}
      data-ciclo-ms={cicloSeguro}
      aria-hidden="true"
    />
  )
}
