'use client'

import { useEffect, useRef } from 'react'
import { comporFaiscasNebulosa, gerarNebulosaBase, type FaiscaNebulosa } from './pixel/nebulosa'
import { lerPaletaPixel, type Rgb } from './pixel/paleta'

// Fundo 32-bit: a nebulosa de Carina em grade fina (10 px CSS por célula lógica),
// com céu ditherizado, estrelas de cruz sutil, crista retroiluminada e sinapses com decaimento em anel.
// Canvas 2D sem laço quando não há faísca; cores lidas dos tokens em runtime (G26).

const CELULA = 10
const VIDA_MS = 920
const INTERVALO_MS = 380

/**
 * Fundo 32-bit da nebulosa de Carina em pixels com sinapses em anel (Canvas 2D).
 * Não monta em movimento reduzido (G7/X4), protege contra viewports 0x0, roda `rAF` apenas sob demanda
 * e reage de forma passiva ao rastro do mouse e a toques/cliques (`pointerdown`, G15).
 */
export function Fundo({ ativo }: { readonly ativo: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!ativo || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const paleta = lerPaletaPixel(document.documentElement)
    let colunas = 0
    let linhas = 0
    let basePixels: Uint8ClampedArray | null = null
    let imgData: ImageData | null = null
    let faiscas: FaiscaNebulosa[] = []
    let quadro = 0
    let ultimo = 0

    function desenhar() {
      if (!basePixels || !imgData || !ctx) return
      comporFaiscasNebulosa(imgData.data, basePixels, colunas, linhas, faiscas, paleta.estrela)
      ctx.putImageData(imgData, 0, 0)
    }

    function medir() {
      if (!canvas || !ctx) return
      if (window.innerWidth < 16 || window.innerHeight < 16) return
      colunas = Math.max(1, Math.round(window.innerWidth / CELULA))
      linhas = Math.max(1, Math.round(window.innerHeight / CELULA))
      canvas.width = colunas
      canvas.height = linhas
      canvas.style.width = `${window.innerWidth}px`
      canvas.style.height = `${window.innerHeight}px`
      basePixels = gerarNebulosaBase(colunas, linhas, paleta)
      imgData = ctx.createImageData(colunas, linhas)
      desenhar()
    }

    function tique(agora: number) {
      const dt = Math.min(64, agora - ultimo)
      ultimo = agora
      for (const f of faiscas) f.vida -= dt / VIDA_MS
      faiscas = faiscas.filter((f) => f.vida > 0)
      desenhar()
      quadro = faiscas.length > 0 ? requestAnimationFrame(tique) : 0
    }

    function acordar() {
      if (quadro === 0 && !document.hidden) {
        ultimo = performance.now()
        quadro = requestAnimationFrame(tique)
      }
    }

    function acender(c: number, l: number, cor: Rgb) {
      if (c < 0 || l < 0 || c >= colunas || l >= linhas) return
      const existente = faiscas.find((f) => f.c === c && f.l === l)
      if (existente) existente.vida = 1
      else faiscas.push({ c, l, vida: 1, cor })
      acordar()
    }

    // Sinapses espontâneas: uma célula e, às vezes, uma vizinha, como um sinal que passa.
    const intervalo = window.setInterval(() => {
      if (document.hidden || colunas <= 0 || linhas <= 0) return
      const c = Math.floor(Math.random() * colunas)
      const l = Math.floor(Math.random() * linhas)
      const sorteio = Math.random()
      acender(c, l, sorteio < 0.5 ? paleta.azul : sorteio < 0.8 ? paleta.dourado : paleta.rosa)
      if (Math.random() < 0.5) acender(c + (Math.random() < 0.5 ? 1 : -1), l, paleta.azul)
    }, INTERVALO_MS)

    let ultimaCelula = ''
    const aoMover = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || colunas <= 0 || linhas <= 0) return
      const c = Math.floor((e.clientX / Math.max(1, window.innerWidth)) * colunas)
      const l = Math.floor((e.clientY / Math.max(1, window.innerHeight)) * linhas)
      const chave = `${c}:${l}`
      if (chave === ultimaCelula) return
      ultimaCelula = chave
      acender(c, l, paleta.acento)
    }
    const aoTocar = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if (colunas <= 0 || linhas <= 0) return
      const c = Math.floor((e.clientX / Math.max(1, window.innerWidth)) * colunas)
      const l = Math.floor((e.clientY / Math.max(1, window.innerHeight)) * linhas)
      acender(c, l, paleta.dourado)
    }
    const aoVisibilidade = () => {
      if (document.hidden && quadro) {
        cancelAnimationFrame(quadro)
        quadro = 0
      } else if (faiscas.length > 0) {
        acordar()
      }
    }

    medir()
    window.addEventListener('resize', medir)
    window.addEventListener('pointermove', aoMover, { passive: true })
    window.addEventListener('pointerdown', aoTocar, { passive: true })
    document.addEventListener('visibilitychange', aoVisibilidade)
    return () => {
      window.clearInterval(intervalo)
      window.removeEventListener('resize', medir)
      window.removeEventListener('pointermove', aoMover)
      window.removeEventListener('pointerdown', aoTocar)
      document.removeEventListener('visibilitychange', aoVisibilidade)
      if (quadro) cancelAnimationFrame(quadro)
    }
  }, [ativo])

  if (!ativo) return null
  return <canvas ref={ref} className="sinapse-fundo" aria-hidden="true" />
}
