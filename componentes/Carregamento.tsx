'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { BOOT_TEXTO } from '@/lib/texto'
import { Mascote } from './Mascote'
import { criarQuadro, descarregarQuadro } from './pixel/buffer'
import { ALTURA_CORTINA, desenharCortinaAbertura, DURACAO_CORTINA_MS, LARGURA_CORTINA } from './pixel/cortina'
import { lerPaletaPixel } from './pixel/paleta'

const BITS = ['0110', '1001', '0011', '1100', '0101', '1010', '1111', '0001'] as const
const PASSO_QUADRO_MS = 28

/** Propriedades da abertura animada (cortina em losangos 32-bit + fallback CSS sem JS). */
export type PropsCarregamento = {
  readonly ativo: boolean
  readonly sequenciaReplay: number
}

/**
 * Abertura em duas camadas complementares:
 * - Sem JS (`ativo === false` no SSR): mantém a sequência CSS finita `.sinapse-boot` (≤ 400 ms) que sai sozinha
 *   e fica oculta em `prefers-reduced-motion: reduce` (G7/X4).
 * - Com JS no modo normal (`ativo === true`): substitui o recorte linear pela cortina Canvas 2D
 *   dual-buffer 240x135 em losangos suaves (≤ 400 ms, sem glitch agressivo, preservando LCP em G8/G23),
 *   encerra o `rAF` e desmonta ao concluir, reexecutando quando `sequenciaReplay` incrementa.
 */
export function Carregamento({ ativo, sequenciaReplay }: PropsCarregamento) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [concluidaSeq, setConcluidaSeq] = useState(-1)
  const mostrarCortina = ativo && concluidaSeq !== sequenciaReplay

  useEffect(() => {
    if (!mostrarCortina) return
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const paleta = lerPaletaPixel(document.documentElement)
    const quadro = criarQuadro(LARGURA_CORTINA, ALTURA_CORTINA)
    const imgData = ctx.createImageData(quadro.w, quadro.h)
    if (canvas.width !== quadro.w) canvas.width = quadro.w
    if (canvas.height !== quadro.h) canvas.height = quadro.h

    const inicioMs = performance.now()
    const semente = (sequenciaReplay + 1) * 7919
    let ultimoDesenho = 0
    let rafId = 0
    let encerrado = false

    function pintar(progresso: number) {
      if (!ctx) return
      desenharCortinaAbertura(quadro, progresso, paleta, semente)
      descarregarQuadro(quadro, imgData.data)
      ctx.putImageData(imgData, 0, 0)
    }

    function tique(agora: number) {
      rafId = 0
      if (encerrado) return
      const decorrido = agora - inicioMs
      const p = decorrido / DURACAO_CORTINA_MS

      if (document.hidden || p >= 1) {
        ctx?.clearRect(0, 0, quadro.w, quadro.h)
        encerrado = true
        setConcluidaSeq(sequenciaReplay)
        return
      }

      if (ultimoDesenho === 0 || agora - ultimoDesenho >= PASSO_QUADRO_MS) {
        ultimoDesenho = agora
        pintar(p)
      }
      rafId = requestAnimationFrame(tique)
    }

    // Desenha o primeiro quadro opaco imediatamente para evitar piscar entre o fallback CSS e o canvas.
    pintar(0)
    rafId = requestAnimationFrame(tique)

    return () => {
      encerrado = true
      if (rafId !== 0) cancelAnimationFrame(rafId)
    }
  }, [mostrarCortina, sequenciaReplay])

  if (ativo) {
    if (!mostrarCortina) return null
    return (
      <canvas
        ref={ref}
        className="sinapse-boot-canvas"
        width={LARGURA_CORTINA}
        height={ALTURA_CORTINA}
        data-cortina-seq={sequenciaReplay}
        aria-hidden="true"
      />
    )
  }

  return (
    <div className="sinapse-boot" aria-hidden="true">
      <div className="sinapse-boot-centro">
        <Mascote variante="boot" />
        <div className="sinapse-boot-barra">
          {BITS.map((grupo, i) => (
            <span key={grupo} className="sinapse-boot-bit" style={{ '--i': i } as CSSProperties}>
              {grupo}
            </span>
          ))}
        </div>
        <span className="sinapse-boot-texto">{BOOT_TEXTO}</span>
      </div>
    </div>
  )
}
