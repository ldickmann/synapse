'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAtivo } from './ativo'

// Memória RAM em slot DIMM: 8 chips clicáveis de 16 células que guardam "DLK" em ASCII repetido
// (16 bytes, 2 por chip: 0x44, 0x4C, 0x4B). Sem laço infinito nem animação CSS nas células:
// o barramento corre em rajadas finitas (entrada na tela por IntersectionObserver, ativação do
// telefone em rosa e clique/toque direto em qualquer chip ou no leitor de coordenadas).
// Endereço e legenda saem por `content: attr(...)` em nós `aria-hidden` para preservar o X3.

/** Modo de operação do barramento da RAM (controla cor das células e pontas do Dendê leitor). */
export type ModoRam = 'leitura' | 'escrita'

/** Pulso externo enviado pela placa (ex.: clique no leitor de coordenadas) para acionar a RAM. */
export type PulsoRam = {
  readonly id: number
  readonly modo: ModoRam
}

const CHIPS = 8
const CELULAS = 16
const BASE_ENDERECO = 0x4000
const BYTES_DLK = [0x44, 0x4c, 0x4b] as const
const LETRAS_DLK = ['D', 'L', 'K'] as const

const BITS_POR_CHIP: readonly (readonly (0 | 1)[])[] = Array.from({ length: CHIPS }, (_, chip) => {
  const b0 = BYTES_DLK[(chip * 2) % BYTES_DLK.length] ?? 0x44
  const b1 = BYTES_DLK[(chip * 2 + 1) % BYTES_DLK.length] ?? 0x4c
  return Array.from({ length: CELULAS }, (_, celula) => {
    const byte = celula < 8 ? b0 : b1
    const bit = (byte >> (7 - (celula % 8))) & 1
    return bit === 1 ? 1 : 0
  })
})

const PAR_LETRAS_CHIP: readonly string[] = Array.from({ length: CHIPS }, (_, chip) => {
  const l0 = LETRAS_DLK[(chip * 2) % LETRAS_DLK.length] ?? 'D'
  const l1 = LETRAS_DLK[(chip * 2 + 1) % LETRAS_DLK.length] ?? 'L'
  return `${l0}${l1}`
})

function formatarEndereco(chip: number, celula: number): string {
  const valor = BASE_ENDERECO + chip * CELULAS + celula
  return `0x${valor.toString(16).toUpperCase().padStart(4, '0')}`
}

function ChipRam({
  chip,
  selecionado,
  aoClicar,
}: {
  chip: number
  selecionado: boolean
  aoClicar: (chip: number) => void
}) {
  const { ativo, props } = useAtivo()
  const baseChip = formatarEndereco(chip, 0)
  const bits = BITS_POR_CHIP[chip] ?? []
  return (
    <button
      type="button"
      className="sinapse-ram-chip"
      data-chip={chip}
      data-selecionado={selecionado ? 'true' : 'false'}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      aria-pressed={selecionado}
      aria-label={`Chip ${chip + 1} da memória RAM, endereço ${baseChip}`}
      onClick={() => aoClicar(chip)}
      {...props}
    >
      {bits.map((bit, celula) => (
        <i key={celula} data-bit={bit} aria-hidden="true" />
      ))}
    </button>
  )
}

/**
 * Pente de memória RAM em slot DIMM com 8 chips clicáveis que armazenam `"DLK"` em 128 bits ASCII.
 * Executa rajadas finitas de leitura/escrita por `IntersectionObserver` ou interação direta, sem
 * animação CSS nas células (evitando travar `esperarEntrada()`). Com `ativo === false` (movimento
 * reduzido, X4/G7), permanece estático e responde instantaneamente aos cliques sem temporizadores.
 */
export function Memoria({
  ativo,
  modo,
  escrevendo,
  pulsoExterno,
  aoMudarModo,
  aoInteragir,
}: {
  ativo: boolean
  modo: ModoRam
  escrevendo: boolean
  pulsoExterno: PulsoRam | null
  aoMudarModo: (modo: ModoRam) => void
  aoInteragir: (modo: ModoRam) => void
}) {
  const raizRef = useRef<HTMLDivElement>(null)
  const enderecoRef = useRef<HTMLSpanElement>(null)
  const legendaRef = useRef<HTMLSpanElement>(null)
  const celulasRef = useRef<HTMLElement[]>([])

  const [chipSelecionado, setChipSelecionado] = useState<number | null>(null)
  const modoCliqueRef = useRef<ModoRam>('escrita')
  const estadoRef = useRef({
    geracao: 0,
    timer: 0,
    visivel: false,
    rajadaInicialFeita: false,
    escrevendoAnt: false,
    ultimoPulsoId: 0,
  })

  const callbacksRef = useRef({ aoMudarModo, aoInteragir })
  useEffect(() => {
    callbacksRef.current = { aoMudarModo, aoInteragir }
  }, [aoMudarModo, aoInteragir])

  const limparAcesas = useCallback(() => {
    for (const celula of celulasRef.current) {
      celula.removeAttribute('data-aceso')
    }
  }, [])

  const cancelarRajada = useCallback(() => {
    const st = estadoRef.current
    st.geracao++
    window.clearTimeout(st.timer)
    limparAcesas()
  }, [limparAcesas])

  const aplicarMostrador = useCallback((chip: number, celula: number, novoModo: ModoRam, tag: string) => {
    const end = enderecoRef.current
    if (end !== null) {
      end.setAttribute('data-endereco', formatarEndereco(chip, celula))
      end.setAttribute('data-modo', novoModo)
    }
    const leg = legendaRef.current
    if (leg !== null) leg.setAttribute('data-ascii', tag)
    callbacksRef.current.aoMudarModo(novoModo)
  }, [])

  const rodarRajada = useCallback(
    (
      passos: readonly { chip: number; inicio: number }[],
      novoModo: ModoRam,
      passoMs: number,
      tagFinal: string,
      aoIniciarPasso0?: () => void,
    ) => {
      cancelarRajada()
      const st = estadoRef.current
      const token = st.geracao

      if (!ativo || passos.length === 0) {
        const primeiro = passos[0] ?? { chip: 0, inicio: 0 }
        st.timer = window.setTimeout(() => {
          if (token !== st.geracao) return
          aplicarMostrador(primeiro.chip, primeiro.inicio, novoModo, tagFinal)
        }, 0)
        return
      }

      let idx = 0
      const avancar = () => {
        if (token !== st.geracao || document.hidden || !st.visivel) {
          limparAcesas()
          return
        }
        limparAcesas()
        if (idx >= passos.length) {
          const ultimo = passos[passos.length - 1] ?? { chip: 0, inicio: 0 }
          aplicarMostrador(ultimo.chip, ultimo.inicio, novoModo, tagFinal)
          return
        }
        if (idx === 0) aoIniciarPasso0?.()
        const passo = passos[idx]
        if (passo === undefined) return
        const { chip, inicio } = passo
        for (let k = 0; k < 4; k++) {
          const cel = (inicio + k) % CELULAS
          celulasRef.current[chip * CELULAS + cel]?.setAttribute('data-aceso', novoModo)
        }
        const par = PAR_LETRAS_CHIP[chip] ?? 'DL'
        aplicarMostrador(chip, inicio, novoModo, `chip ${chip + 1} [${par}]`)
        idx++
        st.timer = window.setTimeout(avancar, passoMs)
      }

      st.timer = window.setTimeout(avancar, 0)
    },
    [ativo, aplicarMostrador, cancelarRajada, limparAcesas],
  )

  const dispararRajadaGeral = useCallback(
    (novoModo: ModoRam, aoIniciarPasso0?: () => void) => {
      const passos: { chip: number; inicio: number }[] = []
      if (novoModo === 'leitura') {
        // Rajada finita de leitura (~3 s): varre os 8 chips em sequências de 4 células.
        for (let i = 0; i < 14; i++) {
          passos.push({ chip: i % CHIPS, inicio: (i * 4) % CELULAS })
        }
        rodarRajada(passos, 'leitura', 210, 'DLK 128b', aoIniciarPasso0)
      } else {
        // Rajada finita de escrita (~1,6 s) em rosa.
        for (let i = 0; i < 8; i++) {
          passos.push({ chip: (i * 3) % CHIPS, inicio: (i * 4) % CELULAS })
        }
        rodarRajada(passos, 'escrita', 195, 'DLK 128b', aoIniciarPasso0)
      }
    },
    [rodarRajada],
  )

  const aoClicarChip = useCallback(
    (chip: number) => {
      const proximoModo: ModoRam = modoCliqueRef.current
      modoCliqueRef.current = proximoModo === 'leitura' ? 'escrita' : 'leitura'
      // Interação direta garante execução mesmo antes do threshold do IntersectionObserver.
      estadoRef.current.visivel = true
      setChipSelecionado(chip)
      callbacksRef.current.aoInteragir(proximoModo)

      const par = PAR_LETRAS_CHIP[chip] ?? 'DL'
      if (!ativo) {
        cancelarRajada()
        aplicarMostrador(chip, 0, proximoModo, `chip ${chip + 1} [${par}]`)
        return
      }

      // Varre os 4 blocos do chip clicado, 1 passo no chip seguinte e retorna ao início do chip clicado.
      const passos = [
        { chip, inicio: 0 },
        { chip, inicio: 4 },
        { chip, inicio: 8 },
        { chip, inicio: 12 },
        { chip: (chip + 1) % CHIPS, inicio: 0 },
        { chip, inicio: 0 },
      ]
      rodarRajada(passos, proximoModo, 185, `chip ${chip + 1} [${par}]`)
    },
    [ativo, aplicarMostrador, cancelarRajada, rodarRajada],
  )

  // Captura as 128 células uma vez, dispara a rajada inicial ao entrar na tela e pausa fora de foco/viewport.
  useEffect(() => {
    const raiz = raizRef.current
    if (raiz === null) return
    celulasRef.current = Array.from(raiz.querySelectorAll<HTMLElement>('.sinapse-ram-chip i'))
    const st = estadoRef.current

    const aoMudarVisibilidade = () => {
      if (document.hidden) cancelarRajada()
    }
    document.addEventListener('visibilitychange', aoMudarVisibilidade)

    const observer = new IntersectionObserver(
      (entradasObs) => {
        const entrando = entradasObs.some((e) => e.isIntersecting)
        st.visivel = entrando
        if (!entrando) {
          cancelarRajada()
          return
        }
        if (ativo && !st.rajadaInicialFeita) {
          dispararRajadaGeral('leitura', () => {
            st.rajadaInicialFeita = true
          })
        }
      },
      { threshold: 0.25 },
    )
    observer.observe(raiz)

    return () => {
      cancelarRajada()
      document.removeEventListener('visibilitychange', aoMudarVisibilidade)
      observer.disconnect()
      celulasRef.current = []
    }
  }, [ativo, cancelarRajada, dispararRajadaGeral])

  // Reage à entrada em modo de escrita (ex.: ativação do link de telefone na placa).
  useEffect(() => {
    const st = estadoRef.current
    const entrou = escrevendo && !st.escrevendoAnt
    st.escrevendoAnt = escrevendo
    if (!entrou) return
    st.visivel = true
    dispararRajadaGeral('escrita')
  }, [escrevendo, dispararRajadaGeral])

  // Consome cada pulso externo uma única vez (sem redisparar caso `ativo` mude depois).
  useEffect(() => {
    if (pulsoExterno === null) return
    const st = estadoRef.current
    if (pulsoExterno.id === st.ultimoPulsoId) return
    st.ultimoPulsoId = pulsoExterno.id
    st.visivel = true
    dispararRajadaGeral(pulsoExterno.modo)
  }, [pulsoExterno, dispararRajadaGeral])

  return (
    <div ref={raizRef} className="sinapse-ram" data-modo={modo}>
      <div className="sinapse-ram-slot">
        <span className="sinapse-ram-trava" aria-hidden="true" />
        <div className="sinapse-ram-pente">
          <div className="sinapse-ram-chips" role="group" aria-label="Chips da memória RAM">
            {Array.from({ length: CHIPS }, (_, chip) => (
              <ChipRam key={chip} chip={chip} selecionado={chipSelecionado === chip} aoClicar={aoClicarChip} />
            ))}
          </div>
          <div className="sinapse-ram-contatos" aria-hidden="true">
            <span className="sinapse-ram-pinos" />
            <span className="sinapse-ram-chanfro" />
            <span className="sinapse-ram-pinos" />
          </div>
        </div>
        <span className="sinapse-ram-trava" aria-hidden="true" />
      </div>
      <div className="sinapse-ram-rodape" aria-hidden="true">
        <span ref={enderecoRef} className="sinapse-ram-endereco" data-endereco="0x4000" data-modo={modo} />
        <span ref={legendaRef} className="sinapse-ram-legenda" data-ascii="DLK 128b" />
      </div>
    </div>
  )
}
