'use client'

import { useEffect, useRef } from 'react'
import type { Servico } from '@/lib/oferta'
import { criarQuadro, descarregarQuadro, type QuadroDual } from '../pixel/buffer'
import { lerPaletaPixel } from '../pixel/paleta'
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

function medirPosicoes(canvas: HTMLCanvasElement, grade: HTMLDivElement | null): PosicoesTrilhos {
  if (typeof window === 'undefined' || window.innerWidth < BREAKPOINT_CARTOES_PX || grade === null) {
    return POSICOES_TRILHOS_PADRAO
  }
  const caixa = canvas.getBoundingClientRect()
  if (caixa.width <= 0) return POSICOES_TRILHOS_PADRAO

  const fracoes: number[] = []
  for (const id of SERVICOS_ORDEM) {
    const el = grade.querySelector<HTMLElement>(`.sinapse-servico[data-servico="${id}"]`)
    if (el === null) return POSICOES_TRILHOS_PADRAO
    const r = el.getBoundingClientRect()
    const fracao = (r.left + r.width / 2 - caixa.left) / caixa.width
    if (!Number.isFinite(fracao)) return POSICOES_TRILHOS_PADRAO
    fracoes.push(Math.min(0.92, Math.max(0.08, fracao)))
  }
  const f0 = fracoes[0]
  const f1 = fracoes[1]
  const f2 = fracoes[2]
  if (f0 === undefined || f1 === undefined || f2 === undefined) return POSICOES_TRILHOS_PADRAO
  return [f0, f1, f2]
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
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const paleta = lerPaletaPixel(document.documentElement)
    let quadro: QuadroDual = criarQuadro(LARGURA_ESCADA, ALTURA_ESCADA)
    let imgData = ctx.createImageData(quadro.w, quadro.h)
    canvas.width = quadro.w
    canvas.height = quadro.h

    let montado = true
    let rafId = 0
    let resizeRaf = 0
    let inicioRajada = 0

    const ajustarDimensoes = () => {
      const caixa = canvas.getBoundingClientRect()
      if (caixa.width <= 0 || caixa.height <= 0) return
      const wLogico = Math.max(120, Math.min(720, Math.round(caixa.width / ESCALA_ESCADA)))
      const hLogico = Math.max(12, Math.min(44, Math.round(caixa.height / ESCALA_ESCADA)))
      if (wLogico === quadro.w && hLogico === quadro.h) return
      quadro = criarQuadro(wLogico, hLogico)
      imgData = ctx.createImageData(quadro.w, quadro.h)
      canvas.width = quadro.w
      canvas.height = quadro.h
    }

    const pintar = (progressoArco: number | null, agora: number) => {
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
      if (!montado) return
      ajustarDimensoes()
      posicoesRef.current = medirPosicoes(canvas, gradeRef.current)
      if (rafId === 0) pintar(null, performance.now())
    }

    const agendarMedir = () => {
      if (!montado || resizeRaf !== 0) return
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0
        atualizarPosicoes()
      })
    }

    desenharEstaticoRef.current = () => {
      pararRajada()
      if (montado) pintar(null, performance.now())
    }

    iniciarRajadaRef.current = () => {
      if (!montado) return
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

    let observador: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observador = new ResizeObserver(agendarMedir)
      observador.observe(canvas)
      if (gradeRef.current !== null) observador.observe(gradeRef.current)
    }

    const aoVisibilidade = () => {
      if (document.hidden) {
        pararRajada()
      } else if (montado) {
        pintar(null, performance.now())
      }
    }
    document.addEventListener('visibilitychange', aoVisibilidade)

    atualizarPosicoes()

    return () => {
      montado = false
      desenharEstaticoRef.current = null
      iniciarRajadaRef.current = null
      pararRajada()
      if (resizeRaf !== 0) cancelAnimationFrame(resizeRaf)
      observador?.disconnect()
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
