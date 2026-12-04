'use client'

import { useCallback, useEffect, useRef, useState, type FocusEvent, type MouseEvent } from 'react'
import { CABECALHO_DENDE_ROTULO, DICAS_DENDE_SECAO } from '@/lib/texto'
import { useAtivo } from '../ativo'
import { limparQuadro, type QuadroDual } from '../pixel/buffer'
import { emitirFx } from '../pixel/fx'
import type { PaletaPixel } from '../pixel/paleta'
import { desenharDende, type ExpressaoDende } from './dende'
import { DendeCanvas, type ContextoQuadroDende } from './DendeCanvas'

const CICLO_BARRA_MS = 2600
const DURACAO_PULO_MS = 520
const PASSO_CAMINHADA_MS = 240
const PASSO_PX = 3
const DURACAO_DICA_MS = 3800

/** Propriedades do Dendê interativo que passeia no cabeçalho desktop (>= 1024 px). */
export type PropsPasseioDende = {
  readonly movimento: boolean
  readonly secaoAtiva: string
}

/**
 * Dendê 32-bit em canvas quadrado 1:1 (40x40 px CSS sobre grade lógica 40x40) no cabeçalho desktop.
 * - Caminha em passos discretos por `translateX(Npx)` (pausando em hover/foco/pulo para não fugir do cursor).
 * - Ao clicar ou focar por teclado, executa pulo com squash & stretch + faísca e exibe a dica contextual
 *   da seção atual em região `role="status" aria-live="polite"` (dentro de `<header>`, fora de `<main>`).
 * - Em movimento reduzido (`!movimento`), fica estacionado em `translateX(0)` mas mantém o ciclo discreto
 *   de poses (>= 1 s, `data-mascote=""`, `data-ciclo-ms="2600"`) para honrar a exceção do X4.
 */
export function PasseioDende({ movimento, secaoAtiva }: PropsPasseioDende) {
  const { ativo, props } = useAtivo()
  const [dicaAberta, setDicaAberta] = useState(false)
  const trilhaRef = useRef<HTMLDivElement>(null)
  const botaoRef = useRef<HTMLButtonElement>(null)
  const ativoRef = useRef(ativo)
  const posXRef = useRef(0)
  const dirRef = useRef<1 | -1>(1)
  const passosRef = useRef(0)
  const puloInicioRef = useRef(0)
  const timerDicaRef = useRef(0)

  useEffect(() => {
    ativoRef.current = ativo
  }, [ativo])

  useEffect(() => {
    return () => {
      if (timerDicaRef.current !== 0) {
        window.clearTimeout(timerDicaRef.current)
        timerDicaRef.current = 0
      }
    }
  }, [])

  useEffect(() => {
    const trilha = trilhaRef.current
    const botao = botaoRef.current
    if (!trilha || !botao) return

    if (!movimento) {
      posXRef.current = 0
      dirRef.current = 1
      botao.style.transform = 'translateX(0px)'
      return
    }

    const ajustarLimite = () => {
      const maxX = Math.max(0, trilha.clientWidth - botao.offsetWidth)
      if (posXRef.current > maxX) {
        posXRef.current = maxX
        botao.style.transform = `translateX(${Math.round(posXRef.current)}px)`
      }
    }

    const intervalo = window.setInterval(() => {
      if (document.hidden || ativoRef.current) return
      if (puloInicioRef.current > 0 && performance.now() - puloInicioRef.current < DURACAO_PULO_MS + 60) return
      const maxX = Math.max(0, trilha.clientWidth - botao.offsetWidth)
      if (maxX < 4) {
        posXRef.current = 0
        botao.style.transform = 'translateX(0px)'
        return
      }
      let proximo = posXRef.current + dirRef.current * PASSO_PX
      if (proximo >= maxX) {
        proximo = maxX
        dirRef.current = -1
      } else if (proximo <= 0) {
        proximo = 0
        dirRef.current = 1
      }
      posXRef.current = proximo
      passosRef.current += 1
      botao.style.transform = `translateX(${Math.round(proximo)}px)`
    }, PASSO_CAMINHADA_MS)

    window.addEventListener('resize', ajustarLimite, { passive: true })
    return () => {
      window.clearInterval(intervalo)
      window.removeEventListener('resize', ajustarLimite)
    }
  }, [movimento])

  const acionarDica = useCallback(
    (emitirOnda: boolean, cx?: number, cy?: number) => {
      puloInicioRef.current = performance.now()
      setDicaAberta(true)
      if (timerDicaRef.current !== 0) window.clearTimeout(timerDicaRef.current)
      timerDicaRef.current = window.setTimeout(() => {
        timerDicaRef.current = 0
        setDicaAberta(false)
      }, DURACAO_DICA_MS)

      if (emitirOnda && movimento) {
        const rect = botaoRef.current?.getBoundingClientRect()
        const x = cx ?? (rect ? rect.left + rect.width / 2 : 0)
        const y = cy ?? (rect ? rect.top + rect.height / 2 : 0)
        if (x > 0 && y > 0) emitirFx({ tipo: 'ondas', x, y, cor: 'dourado' })
      }
    },
    [movimento],
  )

  const aoClicar = (e: MouseEvent<HTMLButtonElement>) => {
    const temCoord = e.clientX > 0 || e.clientY > 0
    acionarDica(true, temCoord ? e.clientX : undefined, temCoord ? e.clientY : undefined)
  }

  const aoFocar = (e: FocusEvent<HTMLButtonElement>) => {
    props.onFocus(e)
    if (e.currentTarget.matches(':focus-visible')) {
      acionarDica(false)
    }
  }

  const aoDesfocar = () => {
    props.onBlur()
    if (timerDicaRef.current !== 0) {
      window.clearTimeout(timerDicaRef.current)
      timerDicaRef.current = 0
    }
    setDicaAberta(false)
  }

  const desenharBarra = useCallback((quadro: QuadroDual, paleta: PaletaPixel, ctx: ContextoQuadroDende) => {
    limparQuadro(quadro, paleta.fundoBaixo, 0)

    if (!ctx.movimento) {
      const passo = ctx.quadro % 4
      const sway: -1 | 0 | 1 = passo === 1 ? 1 : passo === 3 ? -1 : 0
      desenharDende(quadro, 7, 7, {
        body: paleta.dourado,
        shadow: paleta.acento,
        hi: paleta.estrela,
        tip: paleta.estrela,
        core: paleta.acento,
        fundo: paleta.fundoBaixo,
        estrela: paleta.estrela,
        estado: 'idle',
        crownSway: sway,
        blink: passo === 2,
        spark: 0.24,
        groundShadow: true,
      })
      return
    }

    const puloMs = puloInicioRef.current > 0 ? ctx.tempoMs - puloInicioRef.current : -1
    const emPulo = puloMs >= 0 && puloMs < DURACAO_PULO_MS

    let oy = 7
    let crouch: -1 | 0 | 1 = 0
    let crownLag: -1 | 0 | 1 = 0
    let crownSway: -1 | 0 | 1 = 0
    let expr: ExpressaoDende = ativoRef.current ? 'happy' : 'normal'
    let spark = ativoRef.current ? 0.68 : 0.28
    let pulseY: number | undefined
    let step = ativoRef.current ? 0 : (passosRef.current % 2) + 1
    let blink = false

    if (emPulo) {
      const p = puloMs / DURACAO_PULO_MS
      step = 0
      if (p < 0.2) {
        crouch = 1
        expr = 'focus'
        spark = 0.72
      } else if (p < 0.68) {
        const arco = (p - 0.2) / 0.48
        oy = 3
        crouch = -1
        crownLag = 1
        expr = 'happy'
        spark = 1
        pulseY = 21 - arco * 21
      } else if (p < 0.86) {
        crouch = 1
        crownLag = -1
        expr = 'happy'
        spark = 0.65
      } else {
        expr = 'happy'
        spark = 0.45
      }
    } else {
      const fase = (ctx.tempoMs % ctx.cicloMs) / ctx.cicloMs
      crownSway = fase < 0.25 ? 0 : fase < 0.5 ? 1 : fase < 0.75 ? 0 : -1
      blink = !ativoRef.current && fase > 0.93
    }

    desenharDende(quadro, 7, oy, {
      body: paleta.dourado,
      shadow: paleta.acento,
      hi: paleta.estrela,
      tip: paleta.estrela,
      core: paleta.acento,
      fundo: paleta.fundoBaixo,
      estrela: paleta.estrela,
      estado: emPulo || ativoRef.current ? 'happy' : 'idle',
      crouch,
      crownLag,
      crownSway,
      blink,
      expr,
      lookX: ativoRef.current ? ctx.lookX : dirRef.current,
      lookY: ctx.lookY,
      step,
      spark,
      pulseY,
      flip: dirRef.current < 0,
      groundShadow: !emPulo || oy >= 5,
    })
  }, [])

  const dicaAtual = DICAS_DENDE_SECAO[secaoAtiva] ?? DICAS_DENDE_SECAO.topo ?? ''

  return (
    <div ref={trilhaRef} className="sinapse-passeio">
      <button
        ref={botaoRef}
        type="button"
        className="sinapse-passeio-btn"
        aria-label={CABECALHO_DENDE_ROTULO}
        data-efeito=""
        data-ativo={ativo ? 'true' : 'false'}
        onPointerEnter={props.onPointerEnter}
        onPointerLeave={props.onPointerLeave}
        onFocus={aoFocar}
        onBlur={aoDesfocar}
        onClick={aoClicar}
      >
        <DendeCanvas
          largura={40}
          altura={40}
          className="sinapse-mascote-dourado"
          movimento={movimento}
          estado={dicaAberta || ativo ? 'happy' : 'idle'}
          cicloMs={CICLO_BARRA_MS}
          desenhar={desenharBarra}
        />
      </button>
      <span
        className="sinapse-dende-dica"
        role="status"
        aria-live="polite"
        data-visivel={dicaAberta ? 'true' : 'false'}
      >
        {dicaAberta ? dicaAtual : ''}
      </span>
    </div>
  )
}
