'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { linkWhatsApp } from '@/lib/contato'
import { MUNICIPIO } from '@/lib/marca'
import { linhasCondicionais } from '@/lib/oferta'
import {
  COORDENADAS,
  SOBRE_ATENDIMENTO,
  SOBRE_LIDE,
  SOBRE_ROTAS,
  SOBRE_TITULO,
  TRECHOS,
  coordenadaFormatada,
  numeroFormatado,
} from '@/lib/texto'
import { useAtivo } from './ativo'
import { Mascote } from './Mascote'
import { Memoria, type ModoRam, type PulsoRam } from './Memoria'
import { Monograma } from './Monograma'
import { useRevelar } from './revelar'

const COORDENADA_GRAUS = coordenadaFormatada()
const LINHAS_CONDICIONAIS = linhasCondicionais()
const TELEFONE_FORMATADO = numeroFormatado()
const WHATSAPP_HREF = linkWhatsApp()

/** Os trechos de script são desenhados por `content: attr(...)`: decoração que não vira texto (X3). */
function Trechos() {
  return (
    <div className="sinapse-trechos" aria-hidden="true">
      {TRECHOS.map((linhas, i) => (
        <span
          key={i}
          className="sinapse-trecho"
          data-texto={linhas.join('\n')}
          style={{ '--i': i } as React.CSSProperties}
        />
      ))}
    </div>
  )
}

/** Pino em pixel art (10x10) para atendimento presencial em Blumenau e região. */
function IconePino() {
  return (
    <svg
      className="sinapse-rota-icone sinapse-rota-icone-perto"
      viewBox="0 0 10 10"
      width={20}
      height={20}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <rect x={3} y={0} width={4} height={1} fill="currentColor" />
      <rect x={2} y={1} width={6} height={1} fill="currentColor" />
      <rect x={1} y={2} width={3} height={3} fill="currentColor" />
      <rect x={6} y={2} width={3} height={3} fill="currentColor" />
      <rect x={4} y={2} width={2} height={1} fill="currentColor" />
      <rect x={4} y={4} width={2} height={1} fill="currentColor" />
      <rect x={2} y={5} width={6} height={1} fill="currentColor" />
      <rect x={3} y={6} width={4} height={2} fill="currentColor" />
      <rect x={4} y={8} width={2} height={2} fill="currentColor" />
    </svg>
  )
}

/** Antena e ondas em pixel art (10x10) para atendimento à distância em todo o Brasil. */
function IconeSinal() {
  return (
    <svg
      className="sinapse-rota-icone sinapse-rota-icone-longe"
      viewBox="0 0 10 10"
      width={20}
      height={20}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <rect x={4} y={3} width={2} height={7} fill="currentColor" />
      <rect x={3} y={9} width={4} height={1} fill="currentColor" />
      <rect x={2} y={2} width={1} height={4} fill="currentColor" />
      <rect x={7} y={2} width={1} height={4} fill="currentColor" />
      <rect x={0} y={1} width={1} height={6} fill="currentColor" />
      <rect x={9} y={1} width={1} height={6} fill="currentColor" />
      <rect x={1} y={0} width={1} height={1} fill="currentColor" />
      <rect x={8} y={0} width={1} height={1} fill="currentColor" />
      <rect x={1} y={7} width={1} height={1} fill="currentColor" />
      <rect x={8} y={7} width={1} height={1} fill="currentColor" />
    </svg>
  )
}

/** Balão de conversa genérico em pixel art (10x10), sem imitar ícone de marca. */
function IconeConversa() {
  return (
    <svg
      className="sinapse-numero-icone"
      viewBox="0 0 10 10"
      width={16}
      height={16}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <rect x={1} y={1} width={8} height={1} fill="currentColor" />
      <rect x={0} y={2} width={10} height={4} fill="currentColor" />
      <rect x={1} y={6} width={8} height={1} fill="currentColor" />
      <rect x={2} y={7} width={2} height={1} fill="currentColor" />
      <rect x={1} y={8} width={2} height={1} fill="currentColor" />
      <rect x={2} y={3} width={1} height={2} className="sinapse-numero-icone-ponto" />
      <rect x={4} y={3} width={2} height={2} className="sinapse-numero-icone-ponto" />
      <rect x={7} y={3} width={1} height={2} className="sinapse-numero-icone-ponto" />
    </svg>
  )
}

/**
 * Seção Quem faz (`#quem`): documento de apresentação à esquerda (com `linhasCondicionais()` do §6)
 * e placa de hardware interativa à direita (leitor LCD de coordenadas, pente de RAM em slot DIMM com
 * Dendê leitor e mostrador de WhatsApp em linha única validado pelo X7).
 */
export function Sobre({ movimento }: { movimento: boolean }) {
  const [ref, visto] = useRevelar<HTMLElement>(movimento)
  const numero = useAtivo()
  const coord = useAtivo()
  const [decimal, setDecimal] = useState(false)
  const [modoRam, setModoRam] = useState<ModoRam>('leitura')
  const [pulso, setPulso] = useState<'nenhum' | 'leitura' | 'escrita'>('nenhum')
  const [pulsoExterno, setPulsoExterno] = useState<PulsoRam | null>(null)
  const seqPulso = useRef(0)
  const timerPulso = useRef(0)

  const pulsarTrilhas = useCallback(
    (modo: ModoRam) => {
      if (!movimento) return
      setPulso(modo)
      window.clearTimeout(timerPulso.current)
      timerPulso.current = window.setTimeout(() => setPulso('nenhum'), 900)
    },
    [movimento],
  )

  useEffect(() => () => window.clearTimeout(timerPulso.current), [])

  const aoClicarCoordenadas = () => {
    setDecimal((anterior) => !anterior)
    pulsarTrilhas('leitura')
    setPulsoExterno({ id: ++seqPulso.current, modo: 'leitura' })
  }

  return (
    <section
      ref={ref}
      id="quem"
      className="sinapse-secao sinapse-sobre"
      aria-labelledby="sinapse-sobre-titulo"
      data-visto={visto ? 'true' : 'false'}
    >
      <Trechos />
      <div className="sinapse-conteudo sinapse-sobre-grade">
        <div className="sinapse-sobre-texto">
          <div className="sinapse-sobre-cabecalho">
            <h2 id="sinapse-sobre-titulo" className="sinapse-h2">
              {SOBRE_TITULO}
            </h2>
            <div className="sinapse-sobre-marca" aria-hidden="true">
              <Monograma />
              <span className="sinapse-sobre-barra" />
            </div>
          </div>

          <p className="sinapse-sobre-lide">{SOBRE_LIDE}</p>

          <p className="sinapse-sobre-atendimento">
            <span className="sinapse-sobre-marcador" aria-hidden="true">
              <i />
              <i />
            </span>
            {SOBRE_ATENDIMENTO}
          </p>

          {LINHAS_CONDICIONAIS.map((linha) => (
            <p key={linha} className="sinapse-sobre-condicional">
              {linha}
            </p>
          ))}

          <ul className="sinapse-sobre-rotas">
            <li className="sinapse-sobre-rota">
              <IconePino />
              <span>{SOBRE_ROTAS.perto}</span>
            </li>
            <li className="sinapse-sobre-rota">
              <IconeSinal />
              <span>{SOBRE_ROTAS.longe}</span>
            </li>
          </ul>
        </div>

        <div className="sinapse-sobre-dados" data-modo={modoRam} data-pulso={pulso}>
          <div className="sinapse-placa-topo">
            <div className="sinapse-placa-coord-bloco">
              <button
                type="button"
                className="sinapse-coordenadas"
                data-efeito=""
                data-ativo={coord.ativo ? 'true' : 'false'}
                aria-pressed={decimal}
                onClick={aoClicarCoordenadas}
                {...coord.props}
              >
                <span className="sinapse-so-leitor">{`Coordenadas de ${MUNICIPIO}: `}</span>
                <span className="sinapse-coordenadas-topo" aria-hidden="true">
                  <i className="sinapse-coordenadas-led" />
                  <span className="sinapse-coordenadas-tag" data-tag={decimal ? 'decimal' : 'graus'} />
                </span>
                <span className="sinapse-coordenadas-linhas">
                  <span className="sinapse-coordenada">{decimal ? COORDENADAS.lat : COORDENADA_GRAUS.lat}</span>{' '}
                  <span className="sinapse-coordenada">{decimal ? COORDENADAS.lon : COORDENADA_GRAUS.lon}</span>
                </span>
                <span className="sinapse-so-leitor">, alternar entre graus e decimal</span>
              </button>
              <span className="sinapse-placa-trilha sinapse-placa-trilha-topo" aria-hidden="true" />
            </div>

            <span className="sinapse-ram-mascote" aria-hidden="true">
              <Mascote variante="leitor" className="sinapse-mascote-rosa" />
            </span>
          </div>

          <Memoria
            ativo={movimento}
            modo={modoRam}
            escrevendo={numero.ativo}
            pulsoExterno={pulsoExterno}
            aoMudarModo={setModoRam}
            aoInteragir={pulsarTrilhas}
          />

          <div className="sinapse-placa-base">
            <span className="sinapse-placa-trilha sinapse-placa-trilha-base" aria-hidden="true" />
            <a
              href={WHATSAPP_HREF}
              className="sinapse-numero"
              data-efeito=""
              data-ativo={numero.ativo ? 'true' : 'false'}
              {...numero.props}
            >
              <span className="sinapse-numero-cabecalho">
                <IconeConversa />
                <span className="sinapse-numero-rotulo">WhatsApp </span>
              </span>
              <span className="sinapse-numero-digitos">{TELEFONE_FORMATADO}</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
