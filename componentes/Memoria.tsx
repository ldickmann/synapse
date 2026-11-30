'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAtivo } from './ativo'

// Memória RAM em slot DIMM: 8 chips clicáveis de 16 células que guardam "DLK" em ASCII repetido
// (16 bytes, 2 por chip: 0x44, 0x4C, 0x4B). Sem laço infinito nem animação CSS nas células:
// o barramento corre em rajadas finitas (entrada na tela por IntersectionObserver, ativação do
// telefone em rosa e clique/toque direto em qualquer chip ou no leitor de coordenadas).
// Endereço e modo saem por `content: attr(...)` em nós `aria-hidden` para preservar o X3.

export type ModoRam = 'leitura' | 'escrita'

export type PulsoRam = {
  id: number
  modo: ModoRam
  chip?: number
}

const CHIPS = 8
const CELULAS = 16
const BASE_ENDERECO = 0x4000
const BYTES_DLK = [0x44, 0x4c, 0x4b] as const
const LETRAS_DLK = ['D', 'L', 'K'] as const

const BITS_POR_CHIP: readonly (readonly (0 | 1)[])[] = Array.from({ length: CHIPS }, (_, chip) => {
  const b0 = BYTES_DLK[(chip * 2) % BYTES_DLK.length]
  const b1 = BYTES_DLK[(chip * 2 + 1) % BYTES_DLK.length]
  return Array.from({ length: CELULAS }, (_, celula) => {
    const byte = celula < 8 ? b0 : b1
    const bit = (byte >> (7 - (celula % 8))) & 1
    return bit === 1 ? 1 : 0
  })
})

const PAR_LETRAS_CHIP: readonly string[] = Array.from({ length: CHIPS }, (_, chip) => {
  const l0 = LETRAS_DLK[(chip * 2) % LETRAS_DLK.length]
  const l1 = LETRAS_DLK[(chip * 2 + 1) % LETRAS_DLK.length]
  return `${l0}${l1}`
})

function formatarEndereco(chip: number, celula: number): string {
  const valor = BASE_ENDERECO + chip * CELULAS + celula
  return `0x${valor.toString(16).toUpperCase().padStart(4, '0')}`
}

function ChipRam({
  chip,
  selecionado,
  aoRegistrarCelula,
  aoClicar,
}: {
  chip: number
  selecionado: boolean
  aoRegistrarCelula: (indiceGlobal: number, el: HTMLElement | null) => void
  aoClicar: (chip: number) => void
}) {
  const { ativo, props } = useAtivo()
  const baseChip = formatarEndereco(chip, 0)
  return (
    <button
      type="button"
      className="sinapse-ram-chip"
      data-chip={chip}
      data-selecionado={selecionado ? 'true' : 'false'}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      aria-label={`Chip ${chip + 1} da memória RAM, endereço ${baseChip}`}
      onClick={() => aoClicar(chip)}
      {...props}
    >
      {BITS_POR_CHIP[chip].map((bit, celula) => (
        <i
          key={celula}
          ref={(el) => aoRegistrarCelula(chip * CELULAS + celula, el)}
          data-bit={bit}
          aria-hidden="true"
        />
      ))}
    </button>
  )
}

export function Memoria({
  ativo,
  escrevendo,
  pulsoExterno,
  aoMudarModo,
  aoInteragir,
}: {
  ativo: boolean
  escrevendo: boolean
  pulsoExterno: PulsoRam | null
  aoMudarModo: (modo: ModoRam) => void
  aoInteragir: (modo: ModoRam) => void
}) {
  const raizRef = useRef<HTMLDivElement>(null)
  const enderecoRef = useRef<HTMLSpanElement>(null)
  const legendaRef = useRef<HTMLSpanElement>(null)
  const celulasRef = useRef<(HTMLElement | null)[]>(Array.from({ length: CHIPS * CELULAS }, () => null))

  const [chipSelecionado, setChipSelecionado] = useState<number | null>(null)
  const modoCliqueRef = useRef<ModoRam>('escrita')
  const estadoRef = useRef({
    geracao: 0,
    timer: 0,
    visivel: false,
    rajadaInicialFeita: false,
    escrevendoAnt: false,
  })

  const callbacksRef = useRef({ aoMudarModo, aoInteragir })
  useEffect(() => {
    callbacksRef.current = { aoMudarModo, aoInteragir }
  }, [aoMudarModo, aoInteragir])

  const registrarCelula = useCallback((indiceGlobal: number, el: HTMLElement | null) => {
    celulasRef.current[indiceGlobal] = el
  }, [])

  const limparAcesas = useCallback(() => {
    for (const celula of celulasRef.current) {
      celula?.removeAttribute('data-aceso')
    }
  }, [])

  const aplicarMostrador = useCallback((chip: number, celula: number, novoModo: ModoRam, tag: string) => {
    raizRef.current?.setAttribute('data-modo', novoModo)
    const end = enderecoRef.current
    if (end) {
      end.setAttribute('data-endereco', formatarEndereco(chip, celula))
      end.setAttribute('data-modo', novoModo)
    }
    const leg = legendaRef.current
    if (leg) leg.setAttribute('data-ascii', tag)
    callbacksRef.current.aoMudarModo(novoModo)
  }, [])

  const rodarRajada = useCallback(
    (passos: readonly { chip: number; inicio: number }[], novoModo: ModoRam, passoMs: number, tagFinal: string) => {
      const st = estadoRef.current
      window.clearTimeout(st.timer)
      limparAcesas()
      const token = ++st.geracao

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
          const ultimo = passos[passos.length - 1]
          aplicarMostrador(ultimo.chip, ultimo.inicio, novoModo, tagFinal)
          return
        }
        const { chip, inicio } = passos[idx]
        for (let k = 0; k < 4; k++) {
          const cel = (inicio + k) % CELULAS
          celulasRef.current[chip * CELULAS + cel]?.setAttribute('data-aceso', novoModo)
        }
        aplicarMostrador(chip, inicio, novoModo, `chip ${chip + 1} [${PAR_LETRAS_CHIP[chip]}]`)
        idx++
        st.timer = window.setTimeout(avancar, passoMs)
      }

      st.timer = window.setTimeout(avancar, 0)
    },
    [ativo, aplicarMostrador, limparAcesas],
  )

  const dispararRajadaGeral = useCallback(
    (novoModo: ModoRam) => {
      const passos: { chip: number; inicio: number }[] = []
      if (novoModo === 'leitura') {
        // ~3 s (14 passos x 210 ms): varre os 8 chips em sequências de 4 células.
        for (let i = 0; i < 14; i++) {
          passos.push({ chip: i % CHIPS, inicio: ((i * 4) % CELULAS) & 12 })
        }
        rodarRajada(passos, 'leitura', 210, 'DLK 128b')
      } else {
        // Rajada de escrita em rosa quando o telefone fica ativo (~1,6 s).
        for (let i = 0; i < 8; i++) {
          passos.push({ chip: (i * 3) % CHIPS, inicio: ((i * 4) % CELULAS) & 12 })
        }
        rodarRajada(passos, 'escrita', 195, 'DLK 128b')
      }
    },
    [rodarRajada],
  )

  const aoClicarChip = useCallback(
    (chip: number) => {
      const proximoModo: ModoRam = modoCliqueRef.current
      modoCliqueRef.current = proximoModo === 'leitura' ? 'escrita' : 'leitura'
      setChipSelecionado(chip)
      callbacksRef.current.aoInteragir(proximoModo)

      if (!ativo) {
        limparAcesas()
        aplicarMostrador(chip, 0, proximoModo, `chip ${chip + 1} [${PAR_LETRAS_CHIP[chip]}]`)
        return
      }

      // Varre todas as 16 células do chip clicado em 4 blocos de 4 células + 2 passos nos vizinhos.
      const passos = [
        { chip, inicio: 0 },
        { chip, inicio: 4 },
        { chip, inicio: 8 },
        { chip, inicio: 12 },
        { chip: (chip + 1) % CHIPS, inicio: 0 },
        { chip, inicio: 0 },
      ]
      rodarRajada(passos, proximoModo, 185, `chip ${chip + 1} [${PAR_LETRAS_CHIP[chip]}]`)
    },
    [ativo, aplicarMostrador, limparAcesas, rodarRajada],
  )

  // Rajada inicial finita de leitura (~3 s) disparada uma vez quando o pente entra na tela.
  useEffect(() => {
    const raiz = raizRef.current
    if (!raiz) return
    const st = estadoRef.current

    const aoMudarVisibilidade = () => {
      if (document.hidden) {
        st.geracao++
        window.clearTimeout(st.timer)
        limparAcesas()
      }
    }
    document.addEventListener('visibilitychange', aoMudarVisibilidade)

    const observer = new IntersectionObserver(
      (entradasObs) => {
        const entrando = entradasObs.some((e) => e.isIntersecting)
        st.visivel = entrando
        if (!entrando) {
          st.geracao++
          window.clearTimeout(st.timer)
          limparAcesas()
          return
        }
        if (ativo && !st.rajadaInicialFeita) {
          st.rajadaInicialFeita = true
          dispararRajadaGeral('leitura')
        }
      },
      { threshold: 0.25 },
    )
    observer.observe(raiz)

    return () => {
      st.geracao++
      window.clearTimeout(st.timer)
      document.removeEventListener('visibilitychange', aoMudarVisibilidade)
      observer.disconnect()
      limparAcesas()
    }
  }, [ativo, dispararRajadaGeral, limparAcesas])

  // Rajada de escrita em rosa quando o telefone entra em estado ativo (X2).
  useEffect(() => {
    const st = estadoRef.current
    const entrou = escrevendo && !st.escrevendoAnt
    st.escrevendoAnt = escrevendo
    if (!entrou) return
    if (ativo) {
      st.visivel = true
      dispararRajadaGeral('escrita')
    }
  }, [ativo, escrevendo, dispararRajadaGeral])

  // Rajada disparada pelo leitor de coordenadas na mesma placa.
  useEffect(() => {
    if (!pulsoExterno) return
    estadoRef.current.visivel = true
    if (typeof pulsoExterno.chip === 'number') {
      const chip = pulsoExterno.chip
      rodarRajada(
        [
          { chip, inicio: 0 },
          { chip, inicio: 4 },
          { chip, inicio: 8 },
          { chip, inicio: 12 },
        ],
        pulsoExterno.modo,
        180,
        `chip ${chip + 1} [${PAR_LETRAS_CHIP[chip]}]`,
      )
      return
    }
    dispararRajadaGeral(pulsoExterno.modo)
  }, [pulsoExterno, dispararRajadaGeral, rodarRajada])

  return (
    <div ref={raizRef} className="sinapse-ram" data-modo="leitura">
      <div className="sinapse-ram-slot">
        <span className="sinapse-ram-trava sinapse-ram-trava-e" aria-hidden="true" />
        <div className="sinapse-ram-pente">
          <div className="sinapse-ram-chips" role="group" aria-label="Chips da memória RAM">
            {Array.from({ length: CHIPS }, (_, chip) => (
              <ChipRam
                key={chip}
                chip={chip}
                selecionado={chipSelecionado === chip}
                aoRegistrarCelula={registrarCelula}
                aoClicar={aoClicarChip}
              />
            ))}
          </div>
          <div className="sinapse-ram-contatos" aria-hidden="true">
            <span className="sinapse-ram-pinos sinapse-ram-pinos-esq" />
            <span className="sinapse-ram-chanfro" />
            <span className="sinapse-ram-pinos sinapse-ram-pinos-dir" />
          </div>
        </div>
        <span className="sinapse-ram-trava sinapse-ram-trava-d" aria-hidden="true" />
      </div>
      <div className="sinapse-ram-rodape" aria-hidden="true">
        <span ref={enderecoRef} className="sinapse-ram-endereco" data-endereco="0x4000" data-modo="leitura" />
        <span ref={legendaRef} className="sinapse-ram-legenda" data-ascii="DLK 128b" />
      </div>
    </div>
  )
}
