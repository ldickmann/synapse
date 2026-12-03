'use client'

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { CONTATO_DENDE_FALAS, CONTATO_DENDE_ROTULO } from '@/lib/texto'
import { useAtivo } from '../ativo'
import { limparQuadro, porPixel, somarBrilho, somarLuz, type QuadroDual } from '../pixel/buffer'
import { emitirFx } from '../pixel/fx'
import { sombrearRgb, type PaletaPixel } from '../pixel/paleta'
import { desenharDende, type EstadoDende, type ExpressaoDende } from './dende'
import { DendeCanvas, type ContextoQuadroDende } from './DendeCanvas'

const CICLO_ACENO_MS = 3200
const DURACAO_REACAO_MS = 1800
const DURACAO_BALAO_MS = 2400

/** Propriedades do Dendê Acenando 32-bit na seção de Contato. */
export type PropsAcenoDende = {
  readonly movimento: boolean
  readonly botaoAtivo: boolean
  readonly pulsoExterno: number
}

/**
 * Dendê Acenando 32-bit (`26x28` em canvas `48x48`):
 * - Acena continuamente em 3 quadros articulados (`wave: 1 | 2 | 3`) com eye-tracking.
 * - Reage aos chips do Montador (`pulsoExterno`) e ao clique direto com `happy`, nod e mini-balão
 *   renderizado via `content: attr(data-fala)` em `<span>` vazio `aria-hidden="true"` (X3).
 * - Quando o botão principal de WhatsApp fica ativo (`botaoAtivo`), ilumina pontas e núcleo com
 *   `--color-sinapse-whatsapp` e faíscas orbitais.
 */
export function AcenoDende({ movimento, botaoAtivo, pulsoExterno }: PropsAcenoDende) {
  const { ativo, props } = useAtivo()
  const [indiceFala, setIndiceFala] = useState(0)
  const [falaVisivel, setFalaVisivel] = useState(false)
  const botaoAtivoRef = useRef(botaoAtivo)
  const ativoRef = useRef(ativo)
  const reacaoInicioRef = useRef(-DURACAO_REACAO_MS)
  const ultimoPulsoRef = useRef(pulsoExterno)
  const timerBalaoRef = useRef(0)

  useEffect(() => {
    botaoAtivoRef.current = botaoAtivo
    ativoRef.current = ativo
  }, [botaoAtivo, ativo])

  useEffect(() => {
    if (pulsoExterno === ultimoPulsoRef.current) return
    ultimoPulsoRef.current = pulsoExterno
    reacaoInicioRef.current = performance.now()
    if (timerBalaoRef.current !== 0) window.clearTimeout(timerBalaoRef.current)
    const timerEntrada = window.setTimeout(() => {
      setIndiceFala(1)
      setFalaVisivel(true)
      timerBalaoRef.current = window.setTimeout(() => {
        timerBalaoRef.current = 0
        setFalaVisivel(false)
      }, DURACAO_BALAO_MS)
    }, 0)
    return () => {
      window.clearTimeout(timerEntrada)
    }
  }, [pulsoExterno])

  useEffect(() => {
    return () => {
      if (timerBalaoRef.current !== 0) {
        window.clearTimeout(timerBalaoRef.current)
        timerBalaoRef.current = 0
      }
    }
  }, [])

  const aoClicar = (e: MouseEvent<HTMLButtonElement>) => {
    reacaoInicioRef.current = performance.now()
    setIndiceFala((n) => (n + 1) % CONTATO_DENDE_FALAS.length)
    setFalaVisivel(true)
    if (timerBalaoRef.current !== 0) window.clearTimeout(timerBalaoRef.current)
    timerBalaoRef.current = window.setTimeout(() => {
      timerBalaoRef.current = 0
      setFalaVisivel(false)
    }, DURACAO_BALAO_MS)

    if (movimento) {
      const rect = e.currentTarget.getBoundingClientRect()
      const x = e.clientX > 0 ? e.clientX : rect.left + rect.width / 2
      const y = e.clientY > 0 ? e.clientY : rect.top + rect.height / 2
      if (x > 0 && y > 0) emitirFx({ tipo: 'ondas', x, y, cor: 'whatsapp' })
    }
  }

  const desenharAceno = useCallback((quadro: QuadroDual, paleta: PaletaPixel, ctx: ContextoQuadroDende) => {
    limparQuadro(quadro, paleta.marrom, 0)
    const ctaAtivo = botaoAtivoRef.current
    const sombraPessego = sombrearRgb(paleta.pessego, 0.56)
    const tip = ctaAtivo ? paleta.whatsapp : paleta.dourado
    const core = ctaAtivo ? paleta.whatsapp : paleta.acento

    if (!ctx.movimento) {
      const ondasReduzidas: readonly (1 | 2 | 3)[] = [1, 2, 3, 2]
      const wave = ondasReduzidas[ctx.quadro % ondasReduzidas.length] ?? 2
      desenharDende(quadro, 10, 15, {
        body: paleta.pessego,
        shadow: sombraPessego,
        hi: paleta.estrela,
        tip,
        core,
        fundo: paleta.marrom,
        estrela: paleta.estrela,
        estado: ctaAtivo ? 'happy' : 'idle',
        wave,
        blink: ctx.quadro % 4 === 3,
        spark: ctaAtivo ? 0.72 : 0.3,
        groundShadow: true,
      })
      return
    }

    const decorridoReacao = ctx.tempoMs - reacaoInicioRef.current
    const emReacao = decorridoReacao >= 0 && decorridoReacao < DURACAO_REACAO_MS
    const alegre = ctaAtivo || ativoRef.current || emReacao

    const sequenciaWave: readonly (1 | 2 | 3)[] = [1, 2, 3, 2]
    const passoWaveMs = alegre ? 170 : 320
    const wave = sequenciaWave[Math.floor(ctx.tempoMs / passoWaveMs) % sequenciaWave.length] ?? 2

    let oy = 15
    let crouch: -1 | 0 | 1 = 0
    let crownLag: -1 | 0 | 1 = 0
    let crownSway: -1 | 0 | 1 = 0
    let expr: ExpressaoDende = 'normal'
    let estado: EstadoDende = 'idle'
    let spark = 0.34
    let pulseY: number | undefined
    let blink = false

    if (alegre) {
      estado = 'happy'
      expr = 'happy'
      spark = ctaAtivo ? 0.96 : 0.82
      if (emReacao && decorridoReacao < 260) {
        // Nod curto e imediato ao trocar chips do Montador.
        crouch = 1
        crownLag = -1
      } else {
        const cicloPulo = (ctx.tempoMs % 660) / 660
        if (cicloPulo < 0.22) {
          crouch = 1
        } else if (cicloPulo < 0.62) {
          oy = 10
          crouch = -1
          crownLag = 1
          pulseY = 20 - ((cicloPulo - 0.22) / 0.4) * 20
        } else if (cicloPulo < 0.82) {
          crouch = 1
          crownLag = -1
        }
      }

      // Faíscas orbitais em verde WhatsApp quando o CTA está ativo ou douradas na reação dos chips.
      const corOrbita = ctaAtivo ? paleta.whatsapp : paleta.dourado
      const angBase = (ctx.tempoMs / 440) * Math.PI
      for (let k = 0; k < 3; k++) {
        const ang = angBase + (k * Math.PI * 2) / 3
        const sx = 23 + Math.cos(ang) * 16
        const sy = oy + 5 + Math.sin(ang) * 6
        porPixel(quadro, Math.round(sx), Math.round(sy), paleta.estrela)
        somarBrilho(quadro, sx, sy, 2.5, k === 0 ? paleta.estrela : corOrbita, 0.72)
        somarLuz(
          quadro,
          Math.round(23 + Math.cos(ang - 0.35) * 16),
          Math.round(oy + 5 + Math.sin(ang - 0.35) * 6),
          corOrbita,
          0.45,
        )
      }
    } else {
      const fase = (ctx.tempoMs % ctx.cicloMs) / ctx.cicloMs
      crownSway = fase < 0.25 ? 0 : fase < 0.5 ? 1 : fase < 0.75 ? 0 : -1
      blink = fase > 0.92
      if (fase > 0.54 && fase < 0.7) {
        pulseY = 22 - ((fase - 0.54) / 0.16) * 22
        spark = 0.7
      }
    }

    desenharDende(quadro, 10, oy, {
      body: paleta.pessego,
      shadow: sombraPessego,
      hi: paleta.estrela,
      tip,
      core,
      fundo: paleta.marrom,
      estrela: paleta.estrela,
      estado,
      crouch,
      crownLag,
      crownSway,
      blink,
      expr,
      lookX: ctx.lookX,
      lookY: ctx.lookY,
      wave,
      spark,
      pulseY,
      groundShadow: oy >= 13,
    })
  }, [])

  const falaAtual = botaoAtivo
    ? (CONTATO_DENDE_FALAS[0] ?? 'chama aí')
    : (CONTATO_DENDE_FALAS[indiceFala] ?? CONTATO_DENDE_FALAS[0] ?? 'chama aí')
  const estadoAttr: EstadoDende = botaoAtivo || ativo ? 'happy' : 'idle'

  return (
    <span className="sinapse-aceno">
      <button
        type="button"
        className="sinapse-aceno-btn"
        aria-label={CONTATO_DENDE_ROTULO}
        data-efeito=""
        data-ativo={ativo ? 'true' : 'false'}
        onClick={aoClicar}
        {...props}
      >
        <DendeCanvas
          largura={48}
          altura={48}
          className="sinapse-mascote-acenando-32"
          movimento={movimento}
          estado={estadoAttr}
          cicloMs={CICLO_ACENO_MS}
          desenhar={desenharAceno}
        />
      </button>
      <span
        className="sinapse-aceno-balao"
        data-fala={falaAtual}
        data-visivel={falaVisivel || botaoAtivo || ativo ? 'true' : 'false'}
        aria-hidden="true"
      />
    </span>
  )
}
