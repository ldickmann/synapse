'use client'

import { useEffect, useRef } from 'react'
import type { Servico } from '@/lib/oferta'
import { criarQuadro, descarregarQuadro, type QuadroDual } from '../pixel/buffer'
import { lerPaletaPixel, type PaletaPixel } from '../pixel/paleta'
import {
  ALTURA_ESCADA,
  desenharTrilhosEscadaJaco,
  DURACAO_ESCADA_MS,
  LARGURA_ESCADA,
  POSICOES_TRILHOS_PADRAO,
  type PosicoesTrilhos,
} from './escada'
import { SERVICOS_ORDEM } from './modelo'

const BREAKPOINT_CARTOES_PX = 900
const ESCALA_ESCADA = 2

type MedidasEscada = {
  readonly wLogico: number | null
  readonly hLogico: number | null
  readonly posicoes: PosicoesTrilhos
}

/** Lê todas as geometrias do canvas e dos cartões numa única fase antes de qualquer escrita DOM (evita forced reflow). */
function lerMedidasEscada(canvas: HTMLCanvasElement, grade: HTMLDivElement | null): MedidasEscada {
  const caixa = canvas.getBoundingClientRect()
  const wLogico =
    caixa.width > 0 && caixa.height > 0 ? Math.max(120, Math.min(720, Math.round(caixa.width / ESCALA_ESCADA))) : null
  const hLogico =
    caixa.width > 0 && caixa.height > 0 ? Math.max(12, Math.min(44, Math.round(caixa.height / ESCALA_ESCADA))) : null

  if (
    typeof window === 'undefined' ||
    window.innerWidth < BREAKPOINT_CARTOES_PX ||
    grade === null ||
    caixa.width <= 0
  ) {
    return { wLogico, hLogico, posicoes: POSICOES_TRILHOS_PADRAO }
  }

  const fracoes: number[] = []
  for (const id of SERVICOS_ORDEM) {
    const el = grade.querySelector<HTMLElement>(`.sinapse-servico[data-servico="${id}"]`)
    if (el === null) return { wLogico, hLogico, posicoes: POSICOES_TRILHOS_PADRAO }
    const r = el.getBoundingClientRect()
    const fracao = (r.left + r.width / 2 - caixa.left) / caixa.width
    if (!Number.isFinite(fracao)) return { wLogico, hLogico, posicoes: POSICOES_TRILHOS_PADRAO }
    fracoes.push(Math.min(0.92, Math.max(0.08, fracao)))
  }
  const f0 = fracoes[0]
  const f1 = fracoes[1]
  const f2 = fracoes[2]
  if (f0 === undefined || f1 === undefined || f2 === undefined) {
    return { wLogico, hLogico, posicoes: POSICOES_TRILHOS_PADRAO }
  }
  return { wLogico, hLogico, posicoes: [f0, f1, f2] }
}

/**
 * Canvas 2D dual-buffer 32-bit (`320x44` lógico, `aria-hidden="true"`) ligando a moldura da rede
 * neural aos 3 cartões de serviço com 3 pares de trilhos verticais e rajada finita (~1,4 s) de
 * Escada de Jacó na saída vencedora. Encerra o `rAF` ao concluir (§2) e fica estático em movimento
 * reduzido (G7/X4).
 */
export function TrilhosEscadaJaco({
  ativo,
  vencedora,
  disparoId,
  gradeRef,
}: {
  readonly ativo: boolean
  readonly vencedora: Servico
  readonly disparoId: number
  readonly gradeRef: React.RefObject<HTMLDivElement | null>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const posicoesRef = useRef<PosicoesTrilhos>(POSICOES_TRILHOS_PADRAO)
  const vencedoraRef = useRef<Servico>(vencedora)
  const desenharEstaticoRef = useRef<(() => void) | null>(null)
  const iniciarRajadaRef = useRef<(() => void) | null>(null)
  const ultimoDisparoRef = useRef(0)

  useEffect(() => {
    vencedoraRef.current = vencedora
  }, [vencedora])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let ctx: CanvasRenderingContext2D | null = null
    let paleta: PaletaPixel | null = null
    let quadro: QuadroDual | null = null
    let imgData: ImageData | null = null
    let observadorResize: ResizeObserver | null = null
    let montado = true
    let pronto = false
    let rafId = 0
    let resizeRaf = 0
    let inicioRajada = 0

    const pintar = (progressoArco: number | null, agora: number) => {
      if (!ctx || !paleta || !quadro || !imgData) return
      desenharTrilhosEscadaJaco(quadro, paleta, {
        vencedora: vencedoraRef.current,
        progressoArco,
        tempoMs: agora,
        posicoes: posicoesRef.current,
      })
      descarregarQuadro(quadro, imgData.data)
      ctx.putImageData(imgData, 0, 0)
    }

    const pararRajada = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const atualizarPosicoes = () => {
      if (!montado || !ctx) return
      const { wLogico, hLogico, posicoes } = lerMedidasEscada(canvas, gradeRef.current)
      posicoesRef.current = posicoes

      const alvoW = wLogico ?? LARGURA_ESCADA
      const alvoH = hLogico ?? ALTURA_ESCADA
      if (quadro === null || imgData === null || quadro.w !== alvoW || quadro.h !== alvoH) {
        quadro = criarQuadro(alvoW, alvoH)
        imgData = ctx.createImageData(quadro.w, quadro.h)
        if (canvas.width !== quadro.w) canvas.width = quadro.w
        if (canvas.height !== quadro.h) canvas.height = quadro.h
      }

      if (rafId === 0) pintar(null, performance.now())
    }

    const agendarMedir = () => {
      if (!montado || !pronto || resizeRaf !== 0) return
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0
        atualizarPosicoes()
      })
    }

    const garantirPronto = (): boolean => {
      if (!montado) return false
      if (pronto) return true
      ctx = canvas.getContext('2d')
      if (!ctx) return false
      pronto = true
      paleta = lerPaletaPixel(document.documentElement)

      if (typeof ResizeObserver !== 'undefined') {
        observadorResize = new ResizeObserver(agendarMedir)
        observadorResize.observe(canvas)
        if (gradeRef.current !== null) observadorResize.observe(gradeRef.current)
      }

      atualizarPosicoes()
      return true
    }

    desenharEstaticoRef.current = () => {
      pararRajada()
      if (montado && pronto) pintar(null, performance.now())
    }

    iniciarRajadaRef.current = () => {
      if (!montado || !garantirPronto()) return
      if (!ativo || document.hidden) {
        pararRajada()
        pintar(null, performance.now())
        return
      }
      pararRajada()
      inicioRajada = performance.now()
      const tique = (agora: number) => {
        rafId = 0
        if (!montado || document.hidden) {
          if (montado) pintar(null, agora)
          return
        }
        const progresso = (agora - inicioRajada) / DURACAO_ESCADA_MS
        if (progresso >= 1) {
          pintar(null, agora)
          return
        }
        pintar(progresso, agora)
        rafId = requestAnimationFrame(tique)
      }
      pintar(0, inicioRajada)
      rafId = requestAnimationFrame(tique)
    }

    let observadorProximidade: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      observadorProximidade = new IntersectionObserver(
        (entradas) => {
          if (entradas.some((e) => e.isIntersecting)) {
            observadorProximidade?.disconnect()
            garantirPronto()
          }
        },
        { rootMargin: '60px 0px' },
      )
      observadorProximidade.observe(canvas)
    } else {
      garantirPronto()
    }

    const aoVisibilidade = () => {
      if (document.hidden) {
        pararRajada()
      } else if (montado && pronto) {
        pintar(null, performance.now())
      }
    }
    document.addEventListener('visibilitychange', aoVisibilidade)

    return () => {
      montado = false
      desenharEstaticoRef.current = null
      iniciarRajadaRef.current = null
      pararRajada()
      if (resizeRaf !== 0) cancelAnimationFrame(resizeRaf)
      observadorProximidade?.disconnect()
      observadorResize?.disconnect()
      document.removeEventListener('visibilitychange', aoVisibilidade)
    }
  }, [ativo, gradeRef])

  useEffect(() => {
    if (disparoId > 0 && disparoId !== ultimoDisparoRef.current) {
      ultimoDisparoRef.current = disparoId
      iniciarRajadaRef.current?.()
    } else {
      desenharEstaticoRef.current?.()
    }
  }, [vencedora, disparoId])

  return (
    <canvas
      ref={canvasRef}
      className="sinapse-trilhos-jaco"
      width={LARGURA_ESCADA}
      height={ALTURA_ESCADA}
      data-vencedora={vencedora}
      aria-hidden="true"
    />
  )
}
