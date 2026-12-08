'use client'

import { useEffect, useRef, useState } from 'react'
import type { Servico } from '@/lib/oferta'
import { assinarPonteiro, calcularOlhar } from './mascote/ponteiro'
import { criarQuadro, descarregarQuadro, type QuadroDual } from './pixel/buffer'
import { lerPaletaPixel, type PaletaPixel } from './pixel/paleta'
import { ALTURA_OPERADOR, desenharAtuacaoOperador, LARGURA_OPERADOR, type EstagioOperador } from './rede/atuacao'

// O Dendê Operador 32-bit na pista superior da rede: caminha até o conector de 3 pinos
// (--leitor-inicio, --leitor-x, --leitor-y publicados pela Rede), agacha carregando energia,
// dispara com hit-stop + micro-tremor + arco elétrico bifurcado e retorna à doca.

/** Comando de acionamento do Dendê Operador, identificado por `id` crescente para permitir preempção. */
export type PedidoOperador = {
  readonly id: number
  readonly rapido: boolean
  readonly servico: Servico
  readonly aoEncostar: () => void
}

const ANDAR_CICLO_MS = 1600
const ANDAR_RAPIDO_MS = 650
const VOLTAR_CICLO_MS = 1400
const VOLTAR_RAPIDO_MS = 650
const CARREGAR_MS = 180
const DISPARAR_MS = 340
const CICLO_OPERADOR_MS = 3600
const PASSO_ATUACAO_MS = 33
const PASSO_REPOUSO_MS = 80

/**
 * Controla o Dendê Operador 32-bit em canvas (`76x46` lógico) que liga a rede no conector de 3 pinos.
 * - `ativo` controla a hidratação do canvas; com `movimento === false` (movimento reduzido ou pausa
 *   manual — D-05 / WCAG 2.2.2), mantém quadro estático sem timer/rAF e chama `aoEncostar()` de imediato.
 * - `movimento` habilita os 5 estágios de acting completos com preempção sem trava para cumprir
 *   o prazo de `5 s` do X5 (~2,4 s no caminho frio).
 */
export function Operador({
  ativo,
  movimento,
  pedido,
}: {
  readonly ativo: boolean
  readonly movimento: boolean
  readonly pedido: PedidoOperador | null
}) {
  const [estagio, setEstagio] = useState<EstagioOperador>('parado')
  const [rapido, setRapido] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const estagioRef = useRef<EstagioOperador>('parado')
  const inicioEstagioRef = useRef(0)
  const duracaoEstagioRef = useRef(1)
  const servicoRef = useRef<Servico>('site')
  const fimCaminhadaRef = useRef(0)
  const movimentoRef = useRef(movimento)
  const redesenharRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    movimentoRef.current = movimento
  }, [movimento])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !ativo) return

    let ctx: CanvasRenderingContext2D | null = null
    let paleta: PaletaPixel | null = null
    let quadro: QuadroDual | null = null
    let imgData: ImageData | null = null
    let desassinarPonteiro: (() => void) | null = null
    let visivel = typeof IntersectionObserver === 'undefined'
    let rafId = 0
    let ultimoPasso = 0

    const garantirPronto = (): boolean => {
      if (ctx !== null && paleta !== null && quadro !== null && imgData !== null) return true
      ctx = canvas.getContext('2d')
      if (!ctx) return false
      paleta = lerPaletaPixel(document.documentElement)
      quadro = criarQuadro(LARGURA_OPERADOR, ALTURA_OPERADOR)
      imgData = ctx.createImageData(quadro.w, quadro.h)
      if (canvas.width !== quadro.w) canvas.width = quadro.w
      if (canvas.height !== quadro.h) canvas.height = quadro.h
      if (desassinarPonteiro === null) desassinarPonteiro = assinarPonteiro()
      return true
    }

    const pintar = (agora: number) => {
      if (!garantirPronto() || !ctx || !paleta || !quadro || !imgData) return
      const dur = Math.max(1, duracaoEstagioRef.current)
      const progresso =
        estagioRef.current === 'parado' ? 0 : Math.min(1, Math.max(0, (agora - inicioEstagioRef.current) / dur))
      const olhar =
        movimentoRef.current && estagioRef.current === 'parado'
          ? calcularOlhar(canvas)
          : { lookX: 0 as const, lookY: 0 as const }

      desenharAtuacaoOperador(quadro, paleta, {
        estagio: estagioRef.current,
        progresso,
        tempoMs: agora,
        servico: servicoRef.current,
        lookX: olhar.lookX,
        lookY: olhar.lookY,
        movimento: movimentoRef.current,
        quadroDiscreto: 0,
      })
      descarregarQuadro(quadro, imgData.data)
      ctx.putImageData(imgData, 0, 0)
    }

    const parar = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const tique = (agora: number) => {
      rafId = 0
      if (!visivel || document.hidden || !movimentoRef.current) return
      const intervalo = estagioRef.current === 'parado' ? PASSO_REPOUSO_MS : PASSO_ATUACAO_MS
      if (ultimoPasso === 0 || agora - ultimoPasso >= intervalo) {
        ultimoPasso = agora
        pintar(agora)
      }
      rafId = requestAnimationFrame(tique)
    }

    const sincronizar = () => {
      parar()
      if (!visivel || document.hidden) return
      const agora = performance.now()
      pintar(agora)
      if (movimentoRef.current) {
        ultimoPasso = agora
        rafId = requestAnimationFrame(tique)
      }
    }

    redesenharRef.current = () => {
      if (visivel && !document.hidden) pintar(performance.now())
    }

    let observador: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      observador = new IntersectionObserver(
        (entradas) => {
          const primeira = entradas[0]
          if (!primeira) return
          visivel = primeira.isIntersecting
          sincronizar()
        },
        { rootMargin: '60px 0px', threshold: 0 },
      )
      observador.observe(canvas)
    } else {
      sincronizar()
    }

    const aoVisibilidade = () => sincronizar()
    document.addEventListener('visibilitychange', aoVisibilidade)

    return () => {
      redesenharRef.current = null
      parar()
      desassinarPonteiro?.()
      observador?.disconnect()
      document.removeEventListener('visibilitychange', aoVisibilidade)
    }
  }, [ativo, movimento])

  useEffect(() => {
    let vivo = true
    let timer = 0

    const definirEstagio = (proximo: EstagioOperador, duracaoMs: number) => {
      estagioRef.current = proximo
      inicioEstagioRef.current = performance.now()
      duracaoEstagioRef.current = Math.max(1, duracaoMs)
      setEstagio(proximo)
      redesenharRef.current?.()
    }

    if (!ativo || !movimento) {
      if (pedido !== null) {
        servicoRef.current = pedido.servico
        timer = window.setTimeout(() => {
          if (!vivo) return
          if (estagioRef.current !== 'parado') definirEstagio('parado', 1)
          pedido.aoEncostar()
        }, 0)
      } else if (estagioRef.current !== 'parado') {
        timer = window.setTimeout(() => {
          if (vivo && estagioRef.current !== 'parado') definirEstagio('parado', 1)
        }, 0)
      }
      return () => {
        vivo = false
        window.clearTimeout(timer)
      }
    }

    if (pedido === null) return

    const esperar = (ms: number) =>
      new Promise<void>((resolver) => {
        timer = window.setTimeout(resolver, ms)
      })

    const tempoAndar = pedido.rapido ? ANDAR_RAPIDO_MS : ANDAR_CICLO_MS
    const tempoVoltar = pedido.rapido ? VOLTAR_RAPIDO_MS : VOLTAR_CICLO_MS
    servicoRef.current = pedido.servico

    const executar = async () => {
      await esperar(0)
      if (!vivo) return

      const atual = estagioRef.current
      if (atual === 'carregando' || atual === 'disparando') {
        // Já encostado no conector: recarrega imediatamente sem caminhar parado.
      } else if (atual === 'andando') {
        const restante = Math.max(60, Math.min(tempoAndar, fimCaminhadaRef.current - performance.now()))
        await esperar(restante)
      } else {
        setRapido(pedido.rapido)
        fimCaminhadaRef.current = performance.now() + tempoAndar
        definirEstagio('andando', tempoAndar)
        await esperar(tempoAndar)
      }
      if (!vivo) return

      definirEstagio('carregando', CARREGAR_MS)
      await esperar(CARREGAR_MS)
      if (!vivo) return

      definirEstagio('disparando', DISPARAR_MS)
      const metadeDisparo = Math.round(DISPARAR_MS * 0.5)
      await esperar(metadeDisparo)
      if (!vivo) return
      pedido.aoEncostar()
      await esperar(DISPARAR_MS - metadeDisparo)
      if (!vivo) return

      setRapido(pedido.rapido)
      definirEstagio('voltando', tempoVoltar)
      await esperar(tempoVoltar)
      if (!vivo) return
      definirEstagio('parado', 1)
    }

    void executar()
    return () => {
      vivo = false
      window.clearTimeout(timer)
    }
  }, [ativo, movimento, pedido])

  return (
    <span
      className="sinapse-operador"
      data-estado={estagio}
      data-rapido={rapido ? 'true' : 'false'}
      data-mascote=""
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        className="sinapse-mascote sinapse-operador-canvas"
        width={LARGURA_OPERADOR}
        height={ALTURA_OPERADOR}
        data-mascote=""
        data-estado={estagio}
        data-ciclo-ms={CICLO_OPERADOR_MS}
        aria-hidden="true"
      />
    </span>
  )
}
