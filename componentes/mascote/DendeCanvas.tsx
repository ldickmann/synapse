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

/** Propriedades do canvas reutilizável do mascote Dendê 32-bit. */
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
 * Canvas reutilizável do mascote Dendê 32-bit sobre `QuadroDual` (G26).
 * - Marca `className="sinapse-mascote ..."` e `data-mascote=""`.
 * - Pausa completamente quando sai da viewport (`IntersectionObserver`) ou quando `document.hidden`.
 * - No modo normal atualiza em acumulador discreto (~60 ms / ~16 fps); em movimento reduzido ou
 *   quando o usuário pausa animações (D-05 / WCAG 2.2.2), renderiza um quadro estático sem `rAF` nem timer.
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

    let ctx: CanvasRenderingContext2D | null = null
    let paleta: PaletaPixel | null = null
    let quadroDual: QuadroDual | null = null
    let imgData: ImageData | null = null
    let desassinarPonteiro: (() => void) | null = null
    let visivel = typeof IntersectionObserver === 'undefined'
    let rafId = 0
    let ultimoPasso = 0
    let contadorQuadros = 0

    function garantirPronto(): boolean {
      if (!canvas) return false
      if (ctx !== null && paleta !== null && quadroDual !== null && imgData !== null) return true
      ctx = canvas.getContext('2d')
      if (!ctx) return false
      paleta = lerPaletaPixel(document.documentElement)
      quadroDual = criarQuadro(larguraSegura, alturaSegura)
      imgData = ctx.createImageData(quadroDual.w, quadroDual.h)
      if (canvas.width !== quadroDual.w) canvas.width = quadroDual.w
      if (canvas.height !== quadroDual.h) canvas.height = quadroDual.h
      if (desassinarPonteiro === null) desassinarPonteiro = assinarPonteiro()
      return true
    }

    function pintar(agoraMs: number) {
      if (!canvas || !garantirPronto() || !ctx || !paleta || !quadroDual || !imgData) return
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

      if (!movimentoRef.current) {
        contadorQuadros = 0
      }
      pintar(performance.now())
      if (movimentoRef.current) {
        ultimoPasso = performance.now()
        rafId = requestAnimationFrame(tique)
      }
    }

    redesenharRef.current = () => {
      if (visivel && !document.hidden) pintar(performance.now())
    }

    let observador: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      observador = new IntersectionObserver(
        (entradas) => {
          const primeira = entradas[0]
          if (!primeira) return
          visivel = primeira.isIntersecting
          sincronizarCiclo()
        },
        { rootMargin: '250px 0px', threshold: 0 },
      )
      observador.observe(canvas)
    } else {
      sincronizarCiclo()
    }

    const aoVisibilidade = () => {
      sincronizarCiclo()
    }
    document.addEventListener('visibilitychange', aoVisibilidade)

    return () => {
      redesenharRef.current = null
      pararAgendamentos()
      desassinarPonteiro?.()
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
