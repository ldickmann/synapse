'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { criarQuadro, descarregarQuadro } from './buffer'
import { ALTURA_FENDA, LARGURA_FENDA, desenharFendaPrisma, type CorFendaPrisma } from './fenda'
import { lerPaletaPixel } from './paleta'

const PASSO_QUADRO_MS = 33
const DURACAO_VARREDURA_FOCO_MS = 950

/** Coordenada normalizada (`0..1`) do ponteiro sobre a prévia 4:3 do cartão. */
export type PonteiroFenda = {
  readonly x: number
  readonly y: number
}

/** Propriedades da camada transparente de Fenda de Prisma 32-bit sobre cada trabalho. */
export type PropsFendaPrisma = {
  readonly cor: CorFendaPrisma
  readonly ativo: boolean
  readonly movimento: boolean
  readonly ponteiroRef: RefObject<PonteiroFenda | null>
}

/**
 * Camada Canvas 2D dual-buffer 32-bit (`120x90`, `mix-blend-mode: screen`, `pointer-events: none`,
 * `aria-hidden="true"`) que projeta uma fenda diagonal prismática Bayer 4x4 na cor da categoria.
 * - Com ponteiro ativo: acompanha suavemente a posição sobre a imagem e para o `rAF` ao sair.
 * - Com foco de teclado (sem ponteiro): executa uma varredura finita (~950 ms), limpa e encerra o `rAF`.
 * - Com movimento reduzido (`movimento === false`): permanece limpa e sem `rAF` (G7/X4).
 */
export function FendaPrisma({ cor, ativo, movimento, ponteiroRef }: PropsFendaPrisma) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const desenhouRef = useRef(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (!ativo || !movimento) {
      if (desenhouRef.current) {
        const ctxLimpar = canvas.getContext('2d')
        ctxLimpar?.clearRect(0, 0, canvas.width, canvas.height)
        desenhouRef.current = false
      }
      return
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const paleta = lerPaletaPixel(document.documentElement)
    const quadro = criarQuadro(LARGURA_FENDA, ALTURA_FENDA)
    const imgData = ctx.createImageData(quadro.w, quadro.h)
    if (canvas.width !== quadro.w) canvas.width = quadro.w
    if (canvas.height !== quadro.h) canvas.height = quadro.h

    const inicioMs = performance.now()
    let rafId = 0
    let ultimoDesenhoMs = 0
    let modoPonteiro = ponteiroRef.current !== null
    let atualX = ponteiroRef.current ? ponteiroRef.current.x : -0.18
    let atualY = ponteiroRef.current ? ponteiroRef.current.y : 0.48
    let intensidade = 0.25

    const limpar = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      desenhouRef.current = false
    }

    const cancelar = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const passo = (agoraMs: number) => {
      rafId = 0
      if (document.hidden) {
        limpar()
        return
      }

      if (ultimoDesenhoMs === 0 || agoraMs - ultimoDesenhoMs >= PASSO_QUADRO_MS) {
        ultimoDesenhoMs = agoraMs
        const alvoPonteiro = ponteiroRef.current
        if (alvoPonteiro !== null) modoPonteiro = true

        if (modoPonteiro && alvoPonteiro !== null) {
          atualX += (alvoPonteiro.x - atualX) * 0.24
          atualY += (alvoPonteiro.y - atualY) * 0.24
          intensidade = Math.min(1, intensidade + 0.16)
        } else {
          // Foco por teclado sem ponteiro: varredura diagonal finita que encerra o rAF ao terminar.
          const progresso = Math.min(1, (agoraMs - inicioMs) / DURACAO_VARREDURA_FOCO_MS)
          if (progresso >= 1) {
            limpar()
            return
          }
          atualX = -0.2 + progresso * 1.4
          atualY = 0.52 - Math.sin(progresso * Math.PI) * 0.12
          intensidade = Math.sin(progresso * Math.PI)
        }

        desenharFendaPrisma(quadro, paleta, {
          cor,
          progressoX: atualX,
          progressoY: atualY,
          intensidade,
          tempoMs: agoraMs,
        })
        descarregarQuadro(quadro, imgData.data)
        ctx.putImageData(imgData, 0, 0)
        desenhouRef.current = true
      }

      rafId = requestAnimationFrame(passo)
    }

    const aoVisibilidade = () => {
      if (document.hidden) {
        cancelar()
        limpar()
      } else if (rafId === 0 && modoPonteiro) {
        ultimoDesenhoMs = 0
        rafId = requestAnimationFrame(passo)
      }
    }

    document.addEventListener('visibilitychange', aoVisibilidade)
    rafId = requestAnimationFrame(passo)

    return () => {
      cancelar()
      document.removeEventListener('visibilitychange', aoVisibilidade)
      limpar()
    }
  }, [ativo, movimento, cor, ponteiroRef])

  return (
    <canvas
      ref={canvasRef}
      className="sinapse-trabalho-fenda"
      width={LARGURA_FENDA}
      height={ALTURA_FENDA}
      aria-hidden="true"
    />
  )
}
