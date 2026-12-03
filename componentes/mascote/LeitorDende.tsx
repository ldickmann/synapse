'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { SOBRE_DENDE_FALA_ESCRITA, SOBRE_DENDE_FALA_LEITURA, SOBRE_DENDE_ROTULO } from '@/lib/texto'
import { useAtivo } from '../ativo'
import type { ModoRam } from '../Memoria'
import {
  MATRIZ_BAYER_4,
  desenharLinha,
  limparQuadro,
  porPixel,
  somarBrilho,
  somarLuz,
  type QuadroDual,
} from '../pixel/buffer'
import { misturarRgb, sombrearRgb, type PaletaPixel } from '../pixel/paleta'
import { desenharDende, type EstadoDende, type ExpressaoDende } from './dende'
import { DendeCanvas, type ContextoQuadroDende } from './DendeCanvas'

const CICLO_LEITOR_MS = 3400
const DURACAO_SALTO_LASER_MS = 820
const DURACAO_BALAO_MS = 2400

/** Propriedades do Dendê Leitor Rosa 32-bit montado sobre a borda da RAM em Quem faz. */
export type PropsLeitorDende = {
  readonly movimento: boolean
  readonly modo: ModoRam
  readonly aoAcionar: () => void
}

function bayerPassa(x: number, y: number, intensidade: number): boolean {
  if (intensidade <= 0) return false
  if (intensidade >= 1) return true
  const linha = MATRIZ_BAYER_4[((y % 4) + 4) % 4]
  const limiar = linha ? (linha[((x % 4) + 4) % 4] ?? 0) : 0
  return intensidade * 16 > limiar
}

/** Desenha o feixe laser descendente 32-bit varrendo os chips da RAM abaixo do Dendê leitor. */
function desenharFeixeLaser(
  quadro: QuadroDual,
  paleta: PaletaPixel,
  modo: ModoRam,
  origemY: number,
  progresso: number,
): void {
  const cor = modo === 'escrita' ? paleta.rosa : paleta.azul
  const corClara = misturarRgb(cor, paleta.estrela, 0.58)
  const origemX = 24
  const alvoX = Math.round(24 + Math.sin(progresso * Math.PI * 2.5) * 14)
  const yFim = quadro.h - 1
  const alturaFeixe = Math.max(1, yFim - origemY)
  const pulso = Math.sin(progresso * Math.PI)

  // Cone holográfico do laser em dithering Bayer 4x4 ao redor do eixo principal.
  for (let y = origemY; y <= yFim; y++) {
    const t = (y - origemY) / alturaFeixe
    const eixoX = origemX + (alvoX - origemX) * t
    const meiaLargura = 1.4 + t * 5.2
    const xMin = Math.max(1, Math.floor(eixoX - meiaLargura))
    const xMax = Math.min(quadro.w - 2, Math.ceil(eixoX + meiaLargura))
    for (let x = xMin; x <= xMax; x++) {
      const dist = Math.abs(x - eixoX) / Math.max(0.5, meiaLargura)
      if (dist > 1) continue
      const forca = (1 - dist) * (0.35 + t * 0.45) * pulso
      if (!bayerPassa(x, y, forca)) continue
      porPixel(quadro, x, y, dist < 0.35 ? corClara : cor, Math.round(185 * forca))
      somarLuz(quadro, x, y, cor, 0.55 * forca)
    }
  }

  // Raio central luminoso e impacto na borda inferior (encontro com os chips DIMM).
  desenharLinha(quadro, origemX, origemY, alvoX, yFim, paleta.estrela, cor, 0.78 * pulso)
  somarBrilho(quadro, alvoX, yFim - 1, 5.5, cor, 0.72 * pulso)
  porPixel(quadro, alvoX, yFim, paleta.estrela)
  porPixel(quadro, alvoX - 2, yFim - 1, corClara)
  porPixel(quadro, alvoX + 2, yFim - 1, corClara)
}

/**
 * Dendê Leitor Rosa 32-bit interativo (`26x28` em canvas `48x48`, botão `64x64` no celular e
 * `72x72` no desktop): ao clicar/ativar, executa salto com squash & stretch e feixe laser
 * descendente na cor do modo (`azul` leitura / `rosa` escrita), aciona o próximo chip da RAM
 * e mostra mini-balão via `content: attr(data-fala)` em `<span>` vazio `aria-hidden="true"` (X3).
 */
export function LeitorDende({ movimento, modo, aoAcionar }: PropsLeitorDende) {
  const { ativo, props } = useAtivo()
  const [falaForcada, setFalaForcada] = useState(false)
  const modoRef = useRef<ModoRam>(modo)
  const ativoRef = useRef(ativo)
  const saltoInicioRef = useRef(-DURACAO_SALTO_LASER_MS)
  const timerBalaoRef = useRef(0)

  useEffect(() => {
    modoRef.current = modo
    ativoRef.current = ativo
  }, [modo, ativo])

  useEffect(() => {
    return () => {
      if (timerBalaoRef.current !== 0) {
        window.clearTimeout(timerBalaoRef.current)
        timerBalaoRef.current = 0
      }
    }
  }, [])

  const aoClicar = () => {
    saltoInicioRef.current = performance.now()
    setFalaForcada(true)
    if (timerBalaoRef.current !== 0) window.clearTimeout(timerBalaoRef.current)
    timerBalaoRef.current = window.setTimeout(() => {
      timerBalaoRef.current = 0
      setFalaForcada(false)
    }, DURACAO_BALAO_MS)
    aoAcionar()
  }

  const desenharLeitor = useCallback((quadro: QuadroDual, paleta: PaletaPixel, ctx: ContextoQuadroDende) => {
    limparQuadro(quadro, paleta.fundoBaixo, 0)
    const modoAtual = modoRef.current
    const sombraRosa = sombrearRgb(paleta.rosa, 0.52)
    const luzRosa = misturarRgb(paleta.rosa, paleta.estrela, 0.45)
    const tip = modoAtual === 'escrita' ? paleta.estrela : paleta.azul
    const core = modoAtual === 'escrita' ? paleta.rosa : paleta.azul

    if (!ctx.movimento) {
      const passo = ctx.quadro % 4
      const sway: -1 | 0 | 1 = passo === 1 ? 1 : passo === 3 ? -1 : 0
      desenharDende(quadro, 11, 14, {
        body: paleta.rosa,
        shadow: sombraRosa,
        hi: luzRosa,
        tip,
        core,
        fundo: paleta.fundoBaixo,
        estrela: paleta.estrela,
        estado: modoAtual === 'escrita' ? 'focus' : 'idle',
        crownSway: sway,
        blink: passo === 2,
        lookY: 1,
        spark: modoAtual === 'escrita' ? 0.52 : 0.28,
        groundShadow: true,
      })
      return
    }

    const decorridoSalto = ctx.tempoMs - saltoInicioRef.current
    const emSalto = decorridoSalto >= 0 && decorridoSalto < DURACAO_SALTO_LASER_MS

    let oy = 14
    let crouch: -1 | 0 | 1 = 0
    let crownLag: -1 | 0 | 1 = 0
    let crownSway: -1 | 0 | 1 = 0
    let expr: ExpressaoDende = 'normal'
    let estado: EstadoDende = 'idle'
    let spark = modoAtual === 'escrita' ? 0.52 : 0.3
    let pulseY: number | undefined
    let blink = false
    let lookX = ctx.lookX
    let lookY = ctx.lookY
    let progressoLaser: number | null = null

    if (emSalto) {
      const p = decorridoSalto / DURACAO_SALTO_LASER_MS
      if (p < 0.18) {
        oy = 15
        crouch = 1
        estado = 'charging'
        expr = 'focus'
        spark = 0.85
        lookX = 0
        lookY = 1
      } else if (p < 0.78) {
        const progressoAr = (p - 0.18) / 0.6
        const arco = Math.sin(progressoAr * Math.PI)
        oy = Math.round(14 - arco * 9)
        crouch = -1
        crownLag = 1
        estado = 'firing'
        expr = 'surprised'
        spark = 1
        pulseY = 22 - progressoAr * 22
        lookX = 0
        lookY = 1
        progressoLaser = progressoAr
      } else {
        oy = 15
        crouch = 1
        crownLag = -1
        estado = 'happy'
        expr = 'happy'
        spark = 0.68
      }
    } else {
      const fase = (ctx.tempoMs % ctx.cicloMs) / ctx.cicloMs
      crownSway = fase < 0.25 ? 0 : fase < 0.5 ? 1 : fase < 0.75 ? 0 : -1
      blink = fase > 0.92
      if (ativoRef.current) {
        estado = 'attention'
        expr = 'focus'
        spark = 0.74
        lookY = 1
      } else if (fase > 0.56 && fase < 0.72) {
        pulseY = 22 - ((fase - 0.56) / 0.16) * 22
        spark = 0.68
      }
    }

    // Feixe laser descendente atrás da silhueta para nascer da base do núcleo até o pente DIMM.
    if (progressoLaser !== null) {
      desenharFeixeLaser(quadro, paleta, modoAtual, oy + 20, progressoLaser)
    }

    desenharDende(quadro, 11, oy, {
      body: paleta.rosa,
      shadow: sombraRosa,
      hi: luzRosa,
      tip,
      core,
      fundo: paleta.fundoBaixo,
      estrela: paleta.estrela,
      estado,
      crouch,
      crownLag,
      crownSway,
      blink,
      expr,
      lookX,
      lookY,
      spark,
      pulseY,
      groundShadow: oy >= 12,
    })
  }, [])

  const falaAtual = modo === 'escrita' ? SOBRE_DENDE_FALA_ESCRITA : SOBRE_DENDE_FALA_LEITURA
  const estadoAttr: EstadoDende = ativo ? 'attention' : modo === 'escrita' ? 'focus' : 'idle'

  return (
    <span className="sinapse-ram-mascote">
      <button
        type="button"
        className="sinapse-ram-mascote-btn"
        aria-label={SOBRE_DENDE_ROTULO}
        data-efeito=""
        data-ativo={ativo ? 'true' : 'false'}
        onClick={aoClicar}
        {...props}
      >
        <DendeCanvas
          largura={48}
          altura={48}
          className="sinapse-mascote-leitor-32"
          movimento={movimento}
          estado={estadoAttr}
          cicloMs={CICLO_LEITOR_MS}
          desenhar={desenharLeitor}
        />
      </button>
      <span
        className="sinapse-ram-balao"
        data-fala={falaAtual}
        data-visivel={falaForcada || ativo ? 'true' : 'false'}
        aria-hidden="true"
      />
    </span>
  )
}
