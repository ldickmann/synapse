'use client'

import { useEffect, useRef } from 'react'
import { criarQuadro, descarregarQuadro } from './buffer'
import {
  ALTURA_HOLOGRAMA,
  LARGURA_HOLOGRAMA,
  desenharHologramaRam,
  type LetraHolograma,
  type ModoHolograma,
} from './holograma'
import { lerPaletaPixel } from './paleta'

const PASSO_QUADRO_MS = 45
const CICLO_VARREDURA_MS = 780

/** Propriedades do canvas holográfico 32-bit `"DLK"` montado sobre os 8 chips DIMM da RAM. */
export type PropsHologramaRam = {
  readonly letra: LetraHolograma
  readonly modo: ModoHolograma
  readonly animando: boolean
  readonly movimento: boolean
}

/**
 * Canvas 2D dual-buffer 32-bit (`120x27`, `aspect-ratio: 120 / 27`, `aria-hidden="true"`)
 * que projeta os glifos `"D"`, `"L"` e `"K"` em cone Bayer 4x4 na cor do modo da RAM.
 * - Anima a linha de varredura somente enquanto `animando && movimento` (rajadas finitas).
 * - Assenta em um quadro estático nítido sem `rAF` ocioso quando a rajada termina ou em movimento reduzido (G7/X4).
 */
export function HologramaRam({ letra, modo, animando, movimento }: PropsHologramaRam) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const estadoRef = useRef({ letra, modo, animando, movimento })
  const redesenharRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    estadoRef.current = { letra, modo, animando, movimento }
    redesenharRef.current?.()
  }, [letra, modo, animando, movimento])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const paleta = lerPaletaPixel(document.documentElement)
    const quadro = criarQuadro(LARGURA_HOLOGRAMA, ALTURA_HOLOGRAMA)
    const imgData = ctx.createImageData(quadro.w, quadro.h)
    canvas.width = quadro.w
    canvas.height = quadro.h

    let rafId = 0
    let ultimoDesenhoMs = 0
    let inicioRajadaMs = performance.now()

    const cancelar = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const pintar = (varredura?: number, tempoMs = 0) => {
      const atual = estadoRef.current
      desenharHologramaRam(quadro, paleta, {
        letra: atual.letra,
        modo: atual.modo,
        varredura,
        intensidade: varredura !== undefined ? 1 : 0.86,
        tempoMs,
      })
      descarregarQuadro(quadro, imgData.data)
      ctx.putImageData(imgData, 0, 0)
    }

    const tique = (agoraMs: number) => {
      rafId = 0
      const atual = estadoRef.current
      if (!atual.animando || !atual.movimento || document.hidden) {
        pintar(undefined, 0)
        return
      }
      if (ultimoDesenhoMs === 0 || agoraMs - ultimoDesenhoMs >= PASSO_QUADRO_MS) {
        ultimoDesenhoMs = agoraMs
        const progresso = ((agoraMs - inicioRajadaMs) % CICLO_VARREDURA_MS) / CICLO_VARREDURA_MS
        pintar(progresso, agoraMs)
      }
      rafId = requestAnimationFrame(tique)
    }

    const sincronizar = () => {
      const atual = estadoRef.current
      if (atual.animando && atual.movimento && !document.hidden) {
        if (rafId === 0) {
          inicioRajadaMs = performance.now()
          ultimoDesenhoMs = 0
          rafId = requestAnimationFrame(tique)
        } else {
          const agoraMs = performance.now()
          const progresso = ((agoraMs - inicioRajadaMs) % CICLO_VARREDURA_MS) / CICLO_VARREDURA_MS
          pintar(progresso, agoraMs)
        }
      } else {
        cancelar()
        pintar(undefined, 0)
      }
    }

    redesenharRef.current = sincronizar

    const aoVisibilidade = () => {
      sincronizar()
    }
    document.addEventListener('visibilitychange', aoVisibilidade)

    sincronizar()

    return () => {
      redesenharRef.current = null
      cancelar()
      document.removeEventListener('visibilitychange', aoVisibilidade)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="sinapse-ram-holograma"
      width={LARGURA_HOLOGRAMA}
      height={ALTURA_HOLOGRAMA}
      data-letra={letra}
      data-modo={modo}
      aria-hidden="true"
    />
  )
}
