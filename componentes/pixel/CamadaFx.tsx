'use client'

import { useEffect, useRef } from 'react'
import { criarQuadro, descarregarQuadro, limparQuadro, type QuadroDual } from './buffer'
import { criarInstanciaFx, desenharInstanciaFx, type InstanciaFx } from './efeitos'
import { assinarFx, type EventoFx } from './fx'
import { lerPaletaPixel, type PaletaPixel } from './paleta'

// Resolução lógica 32-bit em blocos de 2 px de CSS: nitidez refinada sob demanda sem pesar no celular.
const ESCALA_FX = 2
const MAX_EFEITOS = 24
const PASSO_MS = 32

/**
 * Camada fixa global 32-bit dos 6 PixelFX semânticos + brasas do Hero sobre Canvas 2D dual-buffer.
 * - Retorna `null` quando `ativo === false` (SSR e movimento reduzido -> 0% diff no G7/X4).
 * - Roda `requestAnimationFrame` estritamente sob demanda e encerra o laço assim que a fila zera.
 * - Escuta `focusin` em `document` para acionar a mira de scanner em elementos `:focus-visible`.
 */
export function CamadaFx({ ativo }: { readonly ativo: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!ativo || !canvas) return

    let ctx: CanvasRenderingContext2D | null = null
    let paleta: PaletaPixel | null = null
    let quadroDual: QuadroDual | null = null
    let imgData: ImageData | null = null
    let fila: InstanciaFx[] = []
    let sequencia = 0
    let rafId = 0
    let resizeRaf = 0
    let ultimoDesenho = 0

    function medir() {
      if (!canvas) return
      const larguraJanela = window.innerWidth
      const alturaJanela = window.innerHeight
      if (larguraJanela < 16 || alturaJanela < 16) {
        quadroDual = null
        imgData = null
        return
      }
      if (ctx === null) ctx = canvas.getContext('2d')
      if (!ctx) return
      if (paleta === null) paleta = lerPaletaPixel(document.documentElement)
      const w = Math.max(1, Math.ceil(larguraJanela / ESCALA_FX))
      const h = Math.max(1, Math.ceil(alturaJanela / ESCALA_FX))
      if (quadroDual !== null && quadroDual.w === w && quadroDual.h === h && imgData !== null) return
      canvas.width = w
      canvas.height = h
      quadroDual = criarQuadro(w, h)
      imgData = ctx.createImageData(w, h)
      ctx.clearRect(0, 0, w, h)
    }

    function agendarResize() {
      if (quadroDual === null || resizeRaf !== 0) return
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0
        medir()
      })
    }

    function encerrarLoop() {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    function tique(agora: number) {
      rafId = 0
      if (document.hidden || !quadroDual || !imgData || !ctx || !paleta) {
        fila = []
        return
      }
      if (ultimoDesenho !== 0 && agora - ultimoDesenho < PASSO_MS) {
        rafId = requestAnimationFrame(tique)
        return
      }
      ultimoDesenho = agora

      limparQuadro(quadroDual, paleta.fundoBaixo, 0)
      const restantes: InstanciaFx[] = []
      for (const inst of fila) {
        if (desenharInstanciaFx(quadroDual, inst, agora, ESCALA_FX, paleta)) {
          restantes.push(inst)
        }
      }
      fila = restantes

      if (fila.length === 0) {
        ctx.clearRect(0, 0, quadroDual.w, quadroDual.h)
        ultimoDesenho = 0
        return
      }

      descarregarQuadro(quadroDual, imgData.data)
      ctx.putImageData(imgData, 0, 0)
      rafId = requestAnimationFrame(tique)
    }

    function enfileirar(evento: EventoFx) {
      if (document.hidden) return
      if (!quadroDual) medir()
      if (!quadroDual) return
      // Mantém apenas a mira do elemento atualmente focado para evitar sobreposição em Tab rápido.
      if (evento.tipo === 'mira') {
        fila = fila.filter((item) => item.evento.tipo !== 'mira')
      }
      const inst = criarInstanciaFx(evento, performance.now(), ++sequencia)
      if (fila.length >= MAX_EFEITOS) fila.shift()
      fila.push(inst)
      if (rafId === 0) {
        ultimoDesenho = 0
        rafId = requestAnimationFrame(tique)
      }
    }

    const aoFocar = (e: FocusEvent) => {
      const alvo = e.target
      if (!(alvo instanceof HTMLElement)) return
      if (!alvo.matches(':focus-visible')) return
      const r = alvo.getBoundingClientRect()
      if (r.width <= 0 || r.height <= 0) return
      enfileirar({
        tipo: 'mira',
        rect: { left: r.left, top: r.top, width: r.width, height: r.height },
        cor: 'dourado',
      })
    }

    const aoVisibilidade = () => {
      if (document.hidden) {
        encerrarLoop()
        fila = []
        if (quadroDual && ctx) ctx.clearRect(0, 0, quadroDual.w, quadroDual.h)
      }
    }

    const desassinarFx = assinarFx(enfileirar)
    window.addEventListener('resize', agendarResize, { passive: true })
    document.addEventListener('focusin', aoFocar)
    document.addEventListener('visibilitychange', aoVisibilidade)

    return () => {
      desassinarFx()
      window.removeEventListener('resize', agendarResize)
      document.removeEventListener('focusin', aoFocar)
      document.removeEventListener('visibilitychange', aoVisibilidade)
      if (resizeRaf !== 0) cancelAnimationFrame(resizeRaf)
      encerrarLoop()
      fila = []
    }
  }, [ativo])

  if (!ativo) return null
  return <canvas ref={ref} className="sinapse-fx" aria-hidden="true" />
}
