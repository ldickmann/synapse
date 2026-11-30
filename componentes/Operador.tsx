'use client'

import { useEffect, useRef, useState } from 'react'
import { Mascote } from './Mascote'

// O Dendê operador na faixa de leitura da rede: caminha pela pista superior até o conector da
// câmara óptica (--leitor-x, --leitor-y publicados pela Rede), encosta o axônio (3 quadros com
// brilho terminal) para ligar a rede e volta ao repouso. Sem laço infinito: cada acionamento
// interrompe qualquer caminhada em curso (preempção para o hover/foco do X5 e cliques).

type Estado = 'parado' | 'andando' | 'batendo' | 'voltando'

export type PedidoOperador = {
  id: number
  rapido: boolean
  aoEncostar: () => void
}

const ANDAR_CICLO_MS = 2200
const ANDAR_RAPIDO_MS = 900
const BATER_MS = 640

export function Operador({ ativo, pedido }: { ativo: boolean; pedido: PedidoOperador | null }) {
  const [estado, setEstado] = useState<Estado>('parado')
  const [rapido, setRapido] = useState(false)
  const pedidoRef = useRef<PedidoOperador | null>(null)

  useEffect(() => {
    if (!ativo || !pedido) return
    pedidoRef.current = pedido
    let vivo = true
    let timer = 0
    const esperar = (ms: number) =>
      new Promise<void>((resolver) => {
        timer = window.setTimeout(resolver, ms)
      })
    const tempoAndar = pedido.rapido ? ANDAR_RAPIDO_MS : ANDAR_CICLO_MS

    const executar = async () => {
      setRapido(pedido.rapido)
      setEstado('andando')
      await esperar(tempoAndar)
      if (!vivo) return
      setEstado('batendo')
      await esperar(Math.round(BATER_MS * 0.5))
      if (!vivo) return
      pedidoRef.current?.aoEncostar()
      await esperar(Math.round(BATER_MS * 0.5))
      if (!vivo) return
      setEstado('voltando')
      await esperar(tempoAndar)
      if (!vivo) return
      setEstado('parado')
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
