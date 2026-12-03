'use client'

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { HERO_DENDE_FALAS, HERO_DENDE_ROTULO } from '@/lib/texto'
import { useAtivo } from '../ativo'
import { limparQuadro, porPixel, somarBrilho, somarLuz, type QuadroDual } from '../pixel/buffer'
import { emitirFx } from '../pixel/fx'
import type { PaletaPixel } from '../pixel/paleta'
import { desenharDende, type EstadoDende, type ExpressaoDende } from './dende'
import { DendeCanvas, type ContextoQuadroDende } from './DendeCanvas'

const CICLO_POUSO_MS = 3800
const OCIOSIDADE_SONO_MS = 7000
const DURACAO_ALEGRIA_MS = 1800

/** Propriedades do Dendê 32-bit pousado na primeira palavra do nome gigante no Hero. */
export type PropsPousoDende = {
  readonly movimento: boolean
  readonly heroAtivo: boolean
  readonly pulsoExterno: number
}

/** Desenha um glifo compacto de "z" pixelado em luz aditiva para o estado sonolento 32-bit. */
function desenharZetaSono(
  quadro: QuadroDual,
  x: number,
  y: number,
  tamanho: 3 | 4,
  cor: readonly [number, number, number],
  forca: number,
): void {
  if (forca <= 0.05) return
  for (let i = 0; i < tamanho; i++) {
    somarLuz(quadro, x + i, y, cor, forca)
    somarLuz(quadro, x + i, y + tamanho - 1, cor, forca)
    somarLuz(quadro, x + (tamanho - 1 - i), y + i, cor, forca * 0.9)
  }
}

/**
 * Dendê 32-bit interativo (`26x28` em canvas `48x48`) pousado sobre a primeira linha do Hero:
 * - Eye-tracking para o ponteiro via `DendeCanvas` (`ponteiro.ts`).
 * - Entra em estado `happy` (pulinhos + faíscas orbitais 32-bit) quando o botão de WhatsApp do Hero está ativo
 *   ou ao clicar no Dendê / re-decodificar uma palavra.
 * - Entra em estado `sleepy` (`zZ` suave) após 7 s de ociosidade do ponteiro.
 * - Mini-balão decorativo usa `content: attr(data-fala)` em `<span>` vazio `aria-hidden="true"` (X3).
 */
export function PousoDende({ movimento, heroAtivo, pulsoExterno }: PropsPousoDende) {
  const { ativo, props } = useAtivo()
  const [indiceFala, setIndiceFala] = useState(0)
  const [falaForcada, setFalaForcada] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const heroAtivoRef = useRef(heroAtivo)
  const ativoRef = useRef(ativo)
  const alegreAteRef = useRef(0)
  const timerFalaRef = useRef(0)
  const ultimoPulsoRef = useRef(pulsoExterno)

  useEffect(() => {
    heroAtivoRef.current = heroAtivo
    ativoRef.current = ativo
  }, [heroAtivo, ativo])

  useEffect(() => {
    if (pulsoExterno === ultimoPulsoRef.current) return
    ultimoPulsoRef.current = pulsoExterno
    alegreAteRef.current = performance.now() + DURACAO_ALEGRIA_MS
  }, [pulsoExterno])

  useEffect(() => {
    return () => {
      if (timerFalaRef.current !== 0) {
        window.clearTimeout(timerFalaRef.current)
        timerFalaRef.current = 0
      }
    }
  }, [])

  const aoClicar = (e: MouseEvent<HTMLButtonElement>) => {
    alegreAteRef.current = performance.now() + DURACAO_ALEGRIA_MS
    setIndiceFala((n) => (n + 1) % HERO_DENDE_FALAS.length)
    setFalaForcada(true)
    if (timerFalaRef.current !== 0) window.clearTimeout(timerFalaRef.current)
    timerFalaRef.current = window.setTimeout(() => {
      timerFalaRef.current = 0
      setFalaForcada(false)
    }, 2600)

    if (movimento) {
      const rect = btnRef.current?.getBoundingClientRect()
      const x = e.clientX > 0 ? e.clientX : rect ? rect.left + rect.width / 2 : 0
      const y = e.clientY > 0 ? e.clientY : rect ? rect.top + rect.height / 2 : 0
      if (x > 0 && y > 0) emitirFx({ tipo: 'ondas', x, y, cor: 'acento' })
    }
  }

  const desenharPouso = useCallback((quadro: QuadroDual, paleta: PaletaPixel, ctx: ContextoQuadroDende) => {
    limparQuadro(quadro, paleta.fundoBaixo, 0)

    if (!ctx.movimento) {
      const passo = ctx.quadro % 4
      const sway: -1 | 0 | 1 = passo === 1 ? 1 : passo === 3 ? -1 : 0
      desenharDende(quadro, 11, 16, {
        body: paleta.acento,
        shadow: paleta.brasa,
        hi: paleta.pessego,
        tip: paleta.dourado,
        core: paleta.dourado,
        fundo: paleta.fundoBaixo,
        estrela: paleta.estrela,
        estado: heroAtivoRef.current ? 'happy' : 'idle',
        crownSway: sway,
        blink: passo === 2,
        spark: heroAtivoRef.current ? 0.5 : 0.22,
        groundShadow: true,
      })
      return
    }

    const alegre = heroAtivoRef.current || ativoRef.current || ctx.tempoMs < alegreAteRef.current
    const sonolento = !alegre && ctx.ociosidadeMs >= OCIOSIDADE_SONO_MS

    let oy = 16
    let crouch: -1 | 0 | 1 = 0
    let crownLag: -1 | 0 | 1 = 0
    let crownSway: -1 | 0 | 1 = 0
    let expr: ExpressaoDende = 'normal'
    let estado: EstadoDende = 'idle'
    let spark = 0.28
    let pulseY: number | undefined
    let blink = false
    let flip = false

    if (alegre) {
      estado = 'happy'
      expr = 'happy'
      spark = 0.94
      const cicloPulo = (ctx.tempoMs % 640) / 640
      if (cicloPulo < 0.22) {
        crouch = 1
      } else if (cicloPulo < 0.64) {
        oy = 10
        crouch = -1
        crownLag = 1
        pulseY = 21 - ((cicloPulo - 0.22) / 0.42) * 21
      } else if (cicloPulo < 0.82) {
        crouch = 1
        crownLag = -1
      }

      // Faíscas orbitais 32-bit com halo suave e cauda ao redor da copa no estado happy.
      const angBase = (ctx.tempoMs / 460) * Math.PI
      for (let k = 0; k < 3; k++) {
        const ang = angBase + (k * Math.PI * 2) / 3
        const sx = 24 + Math.cos(ang) * 16
        const sy = oy + 5 + Math.sin(ang) * 7
        const corOrbita = k === 0 ? paleta.estrela : k === 1 ? paleta.dourado : paleta.pessego
        porPixel(quadro, Math.round(sx), Math.round(sy), paleta.estrela)
        somarBrilho(quadro, sx, sy, 2.6, corOrbita, 0.72)

        const angCauda = ang - 0.36
        const tx = Math.round(24 + Math.cos(angCauda) * 16)
        const ty = Math.round(oy + 5 + Math.sin(angCauda) * 7)
        somarLuz(quadro, tx, ty, corOrbita, 0.5)
      }
    } else if (sonolento) {
      estado = 'sleepy'
      expr = 'sleepy'
      spark = 0.08
      const faseSono = (ctx.tempoMs % 2800) / 2800
      crownSway = faseSono < 0.5 ? 0 : 1
      crouch = faseSono > 0.4 && faseSono < 0.85 ? 1 : 0
      // Partículas pixeladas "zZ" subindo suavemente acima da copa.
      const subida = Math.floor(faseSono * 8)
      const forcaZ = (1 - faseSono) * 0.82
      desenharZetaSono(quadro, 34, Math.max(2, 12 - subida), 3, paleta.estrela, forcaZ)
      desenharZetaSono(quadro, 39, Math.max(1, 8 - subida), 4, paleta.azul, forcaZ * 0.75)
    } else {
      const fase = (ctx.tempoMs % ctx.cicloMs) / ctx.cicloMs
      crownSway = fase < 0.25 ? 0 : fase < 0.5 ? 1 : fase < 0.75 ? 0 : -1
      blink = fase > 0.92
      flip = fase > 0.72 && fase < 0.86
      if (fase > 0.58 && fase < 0.72) {
        pulseY = 22 - ((fase - 0.58) / 0.14) * 22
        spark = 0.74
      }
    }

    desenharDende(quadro, 11, oy, {
      body: paleta.acento,
      shadow: paleta.brasa,
      hi: paleta.pessego,
      tip: paleta.dourado,
      core: paleta.dourado,
      fundo: paleta.fundoBaixo,
      estrela: paleta.estrela,
      estado,
      crouch,
      crownLag,
      crownSway,
      blink,
      expr,
      lookX: sonolento ? 0 : ctx.lookX,
      lookY: sonolento ? 1 : ctx.lookY,
      spark,
      pulseY,
      flip,
      groundShadow: oy >= 14,
    })
  }, [])

  const falaAtual = heroAtivo
    ? (HERO_DENDE_FALAS[2] ?? 'oi')
    : (HERO_DENDE_FALAS[indiceFala] ?? HERO_DENDE_FALAS[0] ?? 'oi')
  const estadoAttr: EstadoDende = heroAtivo || ativo ? 'happy' : 'idle'

  return (
    <span className="sinapse-pouso">
      <button
        ref={btnRef}
        type="button"
        className="sinapse-pouso-btn"
        aria-label={HERO_DENDE_ROTULO}
        data-efeito=""
        data-ativo={ativo ? 'true' : 'false'}
        onClick={aoClicar}
        {...props}
      >
        <DendeCanvas
          largura={48}
          altura={48}
          className="sinapse-mascote-pousado"
          movimento={movimento}
          estado={estadoAttr}
          cicloMs={CICLO_POUSO_MS}
          desenhar={desenharPouso}
        />
      </button>
      <span
        className="sinapse-balao"
        data-fala={falaAtual}
        data-forcado={falaForcada || heroAtivo || ativo ? 'true' : 'false'}
        aria-hidden="true"
      />
    </span>
  )
}
