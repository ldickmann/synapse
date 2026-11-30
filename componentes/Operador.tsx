'use client'

import { useEffect, useRef, useState } from 'react'
import { Mascote } from './Mascote'

// O Dendê operador na faixa de leitura da rede: caminha pela pista superior até o conector da
// câmara óptica (--leitor-inicio, --leitor-x, --leitor-y publicados pela Rede), encosta o axônio
// (3 quadros com brilho terminal) para ligar a rede e volta ao repouso.

type Estado = 'parado' | 'andando' | 'batendo' | 'voltando'

/** Comando de acionamento do Dendê operador, identificado por `id` crescente para permitir preempção. */
export type PedidoOperador = {
  readonly id: number
  readonly rapido: boolean
  readonly aoEncostar: () => void
}

const ANDAR_CICLO_MS = 2200
const ANDAR_RAPIDO_MS = 900
// Sincronizado com a duração dos keyframes `sinapse-axonio-1/2/3` em `app/estilos/rede.css`.
const BATER_MS = 700

/**
 * Controla o Dendê operador que liga a rede ao encostar o axônio no conector do sensor.
 * `ativo` segue a exceção do mascote em movimento reduzido (X4/G7), e `data-mascote` protege
 * a `transition` do reset de `app/globals.css`. Cada `pedido` recebido interrompe qualquer
 * caminhada em curso sem trava de ocupação (para cumprir o prazo do X5), escolhe a velocidade
 * conforme `rapido` e dispara `aoEncostar` na metade do estado `batendo`, sincronizado com o
 * quadro do brilho terminal do axônio.
 */
export function Operador({ ativo, pedido }: { ativo: boolean; pedido: PedidoOperador | null }) {
  const [estado, setEstado] = useState<Estado>('parado')
  const [rapido, setRapido] = useState(false)
  const estadoRef = useRef<Estado>('parado')
  const fimCaminhadaRef = useRef(0)

  const definirEstado = (proximo: Estado) => {
    estadoRef.current = proximo
    setEstado(proximo)
  }

  useEffect(() => {
    let vivo = true
    let timer = 0

    if (!ativo) {
      timer = window.setTimeout(() => {
        if (vivo && estadoRef.current !== 'parado') definirEstado('parado')
      }, 0)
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

    const executar = async () => {
      await esperar(0)
      if (!vivo) return

      // Evita correr parado se já está no conector (`batendo`) e respeita transição CSS já em curso.
      if (estadoRef.current === 'batendo') {
        definirEstado('parado')
        await esperar(20)
        if (!vivo) return
      }

      if (estadoRef.current === 'andando') {
        const restante = Math.max(80, fimCaminhadaRef.current - performance.now())
        await esperar(restante)
      } else {
        setRapido(pedido.rapido)
        fimCaminhadaRef.current = performance.now() + tempoAndar
        definirEstado('andando')
        await esperar(tempoAndar)
      }
      if (!vivo) return

      definirEstado('batendo')
      await esperar(Math.round(BATER_MS * 0.5))
      if (!vivo) return
      pedido.aoEncostar()
      await esperar(Math.round(BATER_MS * 0.5))
      if (!vivo) return

      setRapido(pedido.rapido)
      definirEstado('voltando')
      await esperar(tempoAndar)
      if (!vivo) return
      definirEstado('parado')
    }

    void executar()
    return () => {
      vivo = false
      window.clearTimeout(timer)
    }
  }, [ativo, pedido])

  return (
    <span
      className="sinapse-operador"
      data-estado={estado}
      data-rapido={rapido ? 'true' : 'false'}
      data-mascote=""
      aria-hidden="true"
    >
      <Mascote variante="operador" className="sinapse-mascote-azul" />
    </span>
  )
}
