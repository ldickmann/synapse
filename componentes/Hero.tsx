'use client'

import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import type { Servico } from '@/lib/oferta'
import {
  APOIO,
  H1,
  HERO_PALAVRA_ACAO,
  HERO_PAUSAR_COMPLEMENTO,
  HERO_PAUSAR_CURTO,
  HERO_XRAY_TEXTO,
  NOME_GIGANTE,
  PAPEIS_ATALHOS,
  type AtalhoPapel,
} from '@/lib/texto'
import { useAtivo } from './ativo'
import { BotaoWhatsApp } from './BotaoWhatsApp'
import { Decodificar } from './Decodificar'
import { PousoDende } from './mascote/PousoDende'
import { emitirFx, type CorTokenFx } from './pixel/fx'

const CORES_PAPEL: readonly CorTokenFx[] = ['acento', 'dourado', 'azul', 'pessego', 'rosa']
const COOLDOWN_REDECOD_MS = 450

/** Propriedades da seção Hero (`#topo`). */
export type PropsHero = {
  readonly movimento: boolean
  readonly raioX: boolean
  readonly animacoesPausadas: boolean
  readonly aoSelecionarServico: (servico: Servico) => void
  readonly aoAlternarAnimacoes: () => void
}

function PalavraGigante({
  palavra,
  indice,
  movimento,
  aoDisparar,
}: {
  readonly palavra: string
  readonly indice: number
  readonly movimento: boolean
  readonly aoDisparar: () => void
}) {
  const { ativo, props } = useAtivo()
  const [gatilho, setGatilho] = useState(0)
  const btnRef = useRef<HTMLButtonElement>(null)
  const ultimoDisparoRef = useRef(0)

  const disparar = useCallback(
    (forcar: boolean) => {
      if (!movimento) return
      const agora = performance.now()
      if (!forcar && agora - ultimoDisparoRef.current < COOLDOWN_REDECOD_MS) return
      ultimoDisparoRef.current = agora
      setGatilho((n) => n + 1)
      aoDisparar()
      const rect = btnRef.current?.getBoundingClientRect()
      if (rect && rect.width > 0 && rect.height > 0) {
        emitirFx({
          tipo: 'brasas',
          rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
          cor: 'acento',
        })
      }
    },
    [movimento, aoDisparar],
  )

  const aoEntrar = (e: PointerEvent<HTMLButtonElement>) => {
    props.onPointerEnter(e)
    if (e.pointerType === 'mouse') disparar(false)
  }

  const aoFocar = (e: FocusEvent<HTMLButtonElement>) => {
    props.onFocus(e)
    if (e.currentTarget.matches(':focus-visible')) disparar(false)
  }

  const aoClicar = () => {
    disparar(true)
  }

  return (
    <button
      ref={btnRef}
      type="button"
      className="sinapse-palavra-btn"
      aria-label={`${palavra} — ${HERO_PALAVRA_ACAO}`}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onPointerEnter={aoEntrar}
      onPointerLeave={props.onPointerLeave}
      onFocus={aoFocar}
      onBlur={props.onBlur}
      onClick={aoClicar}
    >
      <Decodificar texto={palavra} ativo={movimento} atraso={40 + indice * 40} duracao={320} gatilho={gatilho} />
    </button>
  )
}

function LinkPapel({
  item,
  indice,
  movimento,
  aoSelecionarServico,
}: {
  readonly item: AtalhoPapel
  readonly indice: number
  readonly movimento: boolean
  readonly aoSelecionarServico: (servico: Servico) => void
}) {
  const { ativo, props } = useAtivo()

  const aoClicar = (e: MouseEvent<HTMLAnchorElement>) => {
    if (movimento && (e.clientX > 0 || e.clientY > 0)) {
      const cor = CORES_PAPEL[indice % CORES_PAPEL.length] ?? 'dourado'
      emitirFx({ tipo: 'ondas', x: e.clientX, y: e.clientY, cor })
    }
    if (item.servico) {
      aoSelecionarServico(item.servico)
    }
  }

  return (
    <a
      href={item.href}
      className="sinapse-papel sinapse-papel-link"
      style={{ '--i': indice } as CSSProperties}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoClicar}
      {...props}
    >
      {' '}
      {item.rotulo}{' '}
    </a>
  )
}

function BotaoPausarAnimacoes({ pausado, aoAlternar }: { readonly pausado: boolean; readonly aoAlternar: () => void }) {
  const { ativo, props } = useAtivo()
  return (
    <button
      type="button"
      className="sinapse-marquee-pausa"
      data-testid="pausar-animacoes"
      aria-pressed={pausado}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoAlternar}
      {...props}
    >
      <svg
        className="sinapse-marquee-pausa-icone"
        viewBox="0 0 10 10"
        width={12}
        height={12}
        shapeRendering="crispEdges"
        aria-hidden="true"
        focusable="false"
      >
        {pausado ? (
          <>
            <rect x={2} y={1} width={2} height={8} fill="currentColor" />
            <rect x={4} y={2} width={2} height={6} fill="currentColor" />
            <rect x={6} y={3} width={2} height={4} fill="currentColor" />
            <rect x={8} y={4} width={1} height={2} fill="currentColor" />
          </>
        ) : (
          <>
            <rect x={2} y={1} width={2} height={8} fill="currentColor" />
            <rect x={6} y={1} width={2} height={8} fill="currentColor" />
          </>
        )}
      </svg>
      <span>{HERO_PAUSAR_CURTO}</span>
      <span className="sinapse-marquee-pausa-ext">{HERO_PAUSAR_COMPLEMENTO}</span>
    </button>
  )
}

/**
 * Marquee full-width clicável com botão integrado "Pausar animações" à direita (WCAG 2.2.2):
 * uma única cópia contém links interativos (paridade X2 e X3), posicionada dentro da janela
 * visível; as cópias espelho ficam em `aria-hidden="true"` com exatamente as mesmas palavras.
 */
function Marquee({
  movimento,
  animacoesPausadas,
  aoSelecionarServico,
  aoAlternarAnimacoes,
}: {
  readonly movimento: boolean
  readonly animacoesPausadas: boolean
  readonly aoSelecionarServico: (servico: Servico) => void
  readonly aoAlternarAnimacoes: () => void
}) {
  const faixaEspelho = PAPEIS_ATALHOS.map((item, i) => (
    <span key={item.rotulo} className="sinapse-papel" style={{ '--i': i } as CSSProperties}>
      {' '}
      {item.rotulo}{' '}
    </span>
  ))

  return (
    <div className="sinapse-marquee">
      <div className="sinapse-marquee-janela">
        <div className="sinapse-marquee-trilho">
          <div className="sinapse-marquee-copia sinapse-marquee-copia-antes" aria-hidden="true">
            {faixaEspelho}
          </div>
          <div className="sinapse-marquee-copia">
            {PAPEIS_ATALHOS.map((item, i) => (
              <LinkPapel
                key={item.rotulo}
                item={item}
                indice={i}
                movimento={movimento}
                aoSelecionarServico={aoSelecionarServico}
              />
            ))}
          </div>
          <div className="sinapse-marquee-copia" aria-hidden="true">
            {faixaEspelho}
          </div>
          <div className="sinapse-marquee-copia" aria-hidden="true">
            {faixaEspelho}
          </div>
        </div>
      </div>
      <BotaoPausarAnimacoes pausado={animacoesPausadas} aoAlternar={aoAlternarAnimacoes} />
    </div>
  )
}

/**
 * Primeira dobra do site (`#topo`): nome gigante com re-decodificação sob demanda + brasas PixelFX,
 * Dendê 32-bit pousado (eye-tracking, `happy`, `sleepy` e balão via `attr(data-fala)`), marquee full-width
 * clicável com controle de pausa (WCAG 2.2.2), `h1` principal e CTA de WhatsApp (X1, X2, X3, G23).
 */
export function Hero({ movimento, raioX, animacoesPausadas, aoSelecionarServico, aoAlternarAnimacoes }: PropsHero) {
  const [whatsappAtivo, setWhatsappAtivo] = useState(false)
  const [pulsoDende, setPulsoDende] = useState(0)

  const pulsarDende = useCallback(() => {
    setPulsoDende((n) => n + 1)
  }, [])

  return (
    <section className="sinapse-hero" id="topo" aria-labelledby="sinapse-h1">
      <p className="sinapse-nome" aria-label={NOME_GIGANTE.join(' ')}>
        {NOME_GIGANTE.map((palavra, i) => (
          <span key={palavra} className="sinapse-nome-linha" style={{ '--i': i } as CSSProperties}>
            <PalavraGigante palavra={palavra} indice={i} movimento={movimento} aoDisparar={pulsarDende} />
            {i === 0 && <PousoDende movimento={movimento} heroAtivo={whatsappAtivo} pulsoExterno={pulsoDende} />}
          </span>
        ))}
      </p>
      <Marquee
        movimento={movimento}
        animacoesPausadas={animacoesPausadas}
        aoSelecionarServico={aoSelecionarServico}
        aoAlternarAnimacoes={aoAlternarAnimacoes}
      />
      <div className="sinapse-hero-texto">
        <h1 id="sinapse-h1">{H1}</h1>
        <p className="sinapse-apoio">{APOIO}</p>
        <BotaoWhatsApp testid="whatsapp-hero" aoMudarAtivo={setWhatsappAtivo} />
        {raioX && <p className="sinapse-xray-chip">{HERO_XRAY_TEXTO}</p>}
      </div>
    </section>
  )
}
