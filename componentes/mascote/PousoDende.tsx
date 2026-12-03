'use client'

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { HERO_DENDE_FALAS, HERO_DENDE_ROTULO } from '@/lib/texto'
import { useAtivo } from '../ativo'
import { limparQuadro, somarLuz, type QuadroDual } from '../pixel/buffer'
import { emitirFx } from '../pixel/fx'
import type { PaletaPixel } from '../pixel/paleta'
import { desenharDende, type EstadoDende, type ExpressaoDende } from './dende'
import { DendeCanvas, type ContextoQuadroDende } from './DendeCanvas'

const CICLO_POUSO_MS = 3800
const OCIOSIDADE_SONO_MS = 7000
const DURACAO_ALEGRIA_MS = 1800

/** Propriedades do Dendê 16-bit pousado na primeira palavra do nome gigante no Hero. */
export type PropsPousoDende = {
  readonly movimento: boolean
  readonly heroAtivo: boolean
  readonly pulsoExterno: number
}

/**
 * Dendê 16-bit interativo pousado sobre a primeira linha do Hero:
 * - Eye-tracking para o ponteiro via `DendeCanvas` (`ponteiro.ts`).
 * - Entra em estado `happy` (pulinhos + faíscas orbitais) quando o botão de WhatsApp do Hero está ativo
 *   ou ao clicar no Dendê / re-decodificar uma palavra.
 * - Entra em estado `sleepy` (`zZ`) após 7 s de ociosidade do ponteiro.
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
      desenharDende(quadro, 5, 8, {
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

    let oy = 8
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
      spark = 0.92
      const cicloPulo = (ctx.tempoMs % 640) / 640
      if (cicloPulo < 0.22) {
        crouch = 1
      } else if (cicloPulo < 0.64) {
        oy = 5
        crouch = -1
        crownLag = 1
        pulseY = 10 - ((cicloPulo - 0.22) / 0.42) * 10
      } else if (cicloPulo < 0.82) {
        crouch = 1
        crownLag = -1
      }

      // Faíscas orbitais em luz aditiva ao redor da copa no estado happy.
      const angBase = (ctx.tempoMs / 480) * Math.PI
      for (let k = 0; k < 3; k++) {
        const ang = angBase + (k * Math.PI * 2) / 3
        const sx = Math.round(11 + Math.cos(ang) * 8)
        const sy = Math.round(oy + 2 + Math.sin(ang) * 4)
        somarLuz(quadro, sx, sy, k === 0 ? paleta.estrela : paleta.dourado, 0.85)
      }
    } else if (sonolento) {
      estado = 'sleepy'
      expr = 'sleepy'
      spark = 0.08
      const faseSono = (ctx.tempoMs % 2800) / 2800
      crownSway = faseSono < 0.5 ? 0 : 1
      crouch = faseSono > 0.4 && faseSono < 0.85 ? 1 : 0
      // Partícula flutuante de "zZ" acima da copa.
      const subida = Math.floor(faseSono * 4)
      somarLuz(quadro, 18, Math.max(1, 6 - subida), paleta.estrela, 0.65 * (1 - faseSono))
      somarLuz(quadro, 20, Math.max(1, 4 - subida), paleta.azul, 0.5 * (1 - faseSono))
    } else {
      const fase = (ctx.tempoMs % ctx.cicloMs) / ctx.cicloMs
      crownSway = fase < 0.25 ? 0 : fase < 0.5 ? 1 : fase < 0.75 ? 0 : -1
      blink = fase > 0.92
      flip = fase > 0.72 && fase < 0.86
      if (fase > 0.58 && fase < 0.72) {
        pulseY = 11 - ((fase - 0.58) / 0.14) * 11
        spark = 0.72
      }
    }

    desenharDende(quadro, 5, oy, {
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
      groundShadow: oy >= 7,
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
          largura={24}
          altura={24}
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
