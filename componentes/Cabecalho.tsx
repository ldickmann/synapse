'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type RefObject } from 'react'
import { linkWhatsApp } from '@/lib/contato'
import { NOME_COMPLETO } from '@/lib/marca'
import {
  CABECALHO_MENU_ABRIR,
  CABECALHO_MENU_FECHAR,
  CABECALHO_WHATSAPP,
  CABECALHO_WHATSAPP_ROTULO,
  NAV,
  NAV_DESCRICOES,
} from '@/lib/texto'
import { useAtivo } from './ativo'
import { PasseioDende } from './mascote/PasseioDende'
import { Monograma } from './Monograma'
import { emitirFx } from './pixel/fx'

const SECOES_OBSERVADAS = ['topo', 'servicos', 'trabalhos', 'quem', 'perguntas', 'contato'] as const
const CONSULTA_MOBILE = '(max-width: 767.98px)'
const CONSULTA_DESKTOP_LARGO = '(min-width: 1024px)'
const WHATSAPP_HREF = linkWhatsApp()

const PIXEIS_GRADE_3X3: readonly (readonly [number, number])[] = [
  [1, 1],
  [4, 1],
  [7, 1],
  [1, 4],
  [4, 4],
  [7, 4],
  [1, 7],
  [4, 7],
  [7, 7],
]

const PIXEIS_FECHAR_X: readonly (readonly [number, number])[] = [
  [1, 1],
  [2, 2],
  [3, 3],
  [4, 4],
  [5, 5],
  [6, 6],
  [7, 7],
  [7, 1],
  [6, 2],
  [5, 3],
  [3, 5],
  [2, 6],
  [1, 7],
]

/** Propriedades do cabeçalho fixo com fio sináptico, scroll-spy, gaveta mobile e Dendê 1:1. */
export type PropsCabecalho = {
  readonly movimento: boolean
  readonly secaoAtiva: string
  readonly aoMudarSecao: (id: string) => void
}

function assinarMedia(consulta: string) {
  return (aoMudar: () => void): (() => void) => {
    const mql = window.matchMedia(consulta)
    mql.addEventListener('change', aoMudar)
    return () => mql.removeEventListener('change', aoMudar)
  }
}

const assinarMobile = assinarMedia(CONSULTA_MOBILE)
const assinarDesktopLargo = assinarMedia(CONSULTA_DESKTOP_LARGO)
const lerMobile = () => window.matchMedia(CONSULTA_MOBILE).matches
const lerDesktopLargo = () => window.matchMedia(CONSULTA_DESKTOP_LARGO).matches
const snapshotFalso = () => false

function detectarSecaoAtiva(
  alturaHeader: number,
  alturaJanela: number,
  scrollY: number,
  maxScroll: number,
): { readonly id: string; readonly topo: number } {
  const linhaRef = Math.max(alturaHeader + 80, Math.round(alturaJanela * 0.38))
  if (maxScroll > 0 && scrollY >= maxScroll - 24) {
    const contato = document.getElementById('contato')
    return { id: 'contato', topo: contato ? contato.getBoundingClientRect().top : alturaHeader + 4 }
  }

  let ativa = 'topo'
  let topoAtiva = alturaHeader + 4
  for (const id of SECOES_OBSERVADAS) {
    const el = document.getElementById(id)
    if (!el) continue
    const topo = el.getBoundingClientRect().top
    if (topo <= linhaRef) {
      ativa = id
      topoAtiva = topo
    }
  }
  return { id: ativa, topo: topoAtiva }
}

function LinkNav({ href, rotulo, atual }: { readonly href: string; readonly rotulo: string; readonly atual: boolean }) {
  const { ativo, props } = useAtivo()
  return (
    <a
      href={href}
      className="sinapse-nav-link"
      aria-current={atual ? 'location' : undefined}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      {...props}
    >
      <span className="sinapse-nav-pixel" aria-hidden="true" />
      {rotulo}
    </a>
  )
}

function LinkGaveta({
  href,
  rotulo,
  descricao,
  atual,
  aoClicar,
}: {
  readonly href: string
  readonly rotulo: string
  readonly descricao: string
  readonly atual: boolean
  readonly aoClicar: (e: MouseEvent<HTMLAnchorElement>) => void
}) {
  const { ativo, props } = useAtivo()
  return (
    <a
      href={href}
      className="sinapse-gaveta-link"
      aria-current={atual ? 'location' : undefined}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoClicar}
      {...props}
    >
      <span className="sinapse-gaveta-rotulo">
        <span className="sinapse-nav-pixel" aria-hidden="true" />
        {rotulo}
      </span>
      {descricao && <span className="sinapse-gaveta-desc">{descricao}</span>}
    </a>
  )
}

function LinkWhatsAppCabecalho() {
  const { ativo, props } = useAtivo()
  return (
    <a
      href={WHATSAPP_HREF}
      className="sinapse-cabecalho-whatsapp"
      aria-label={CABECALHO_WHATSAPP_ROTULO}
      data-testid="whatsapp-cabecalho"
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      {...props}
    >
      <span className="sinapse-cabecalho-whatsapp-led" aria-hidden="true" />
      {CABECALHO_WHATSAPP}
    </a>
  )
}

function LinkWhatsAppGaveta({ aoClicar }: { readonly aoClicar: (e: MouseEvent<HTMLAnchorElement>) => void }) {
  const { ativo, props } = useAtivo()
  return (
    <a
      href={WHATSAPP_HREF}
      className="sinapse-gaveta-whatsapp"
      data-testid="whatsapp-gaveta"
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoClicar}
      {...props}
    >
      <span className="sinapse-cabecalho-whatsapp-led" aria-hidden="true" />
      {CABECALHO_WHATSAPP_ROTULO}
    </a>
  )
}

function BotaoMenuMobile({
  aberto,
  aoAlternar,
  botaoRef,
}: {
  readonly aberto: boolean
  readonly aoAlternar: () => void
  readonly botaoRef: RefObject<HTMLButtonElement | null>
}) {
  const { ativo, props } = useAtivo()
  const pixeis = aberto ? PIXEIS_FECHAR_X : PIXEIS_GRADE_3X3

  return (
    <button
      ref={botaoRef}
      type="button"
      className="sinapse-burger"
      aria-expanded={aberto}
      aria-controls="sinapse-gaveta-mobile"
      aria-label={aberto ? CABECALHO_MENU_FECHAR : CABECALHO_MENU_ABRIR}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoAlternar}
      {...props}
    >
      <svg viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
        {pixeis.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />
        ))}
      </svg>
    </button>
  )
}

/**
 * Cabeçalho fixo: monograma, nome, fio sináptico de progresso, scroll-spy com `aria-current="location"`,
 * Dendê quadrado 1:1 no desktop (>= 1024 px) e gaveta mobile sob demanda (< 768 px, sem montar `[data-efeito]`
 * oculto em 1440 px para preservar X2).
 */
export function Cabecalho({ movimento, secaoAtiva, aoMudarSecao }: PropsCabecalho) {
  const ehMobile = useSyncExternalStore(assinarMobile, lerMobile, snapshotFalso)
  const ehDesktopLargo = useSyncExternalStore(assinarDesktopLargo, lerDesktopLargo, snapshotFalso)
  const [gavetaAberta, setGavetaAberta] = useState(false)
  const mostrarGaveta = ehMobile && gavetaAberta

  const headerRef = useRef<HTMLElement>(null)
  const burgerRef = useRef<HTMLButtonElement>(null)
  const gavetaRef = useRef<HTMLElement>(null)
  const fioProgressoRef = useRef<HTMLDivElement>(null)
  const fioCometaRef = useRef<HTMLSpanElement>(null)
  const movimentoRef = useRef(movimento)
  const aoMudarSecaoRef = useRef(aoMudarSecao)
  const secaoAnteriorRef = useRef('')

  useEffect(() => {
    movimentoRef.current = movimento
    aoMudarSecaoRef.current = aoMudarSecao
  }, [movimento, aoMudarSecao])

  // Fio sináptico passivo + scroll-spy sob demanda (zero rAF ocioso e sem preventDefault — G15).
  useEffect(() => {
    let rafId = 0

    const medir = () => {
      rafId = 0
      // Fase 1: todas as leituras geométricas antes de qualquer escrita em style (evita forced reflow).
      const header = headerRef.current
      const alturaHeader = header ? header.offsetHeight : 64
      const larguraHeader = header ? header.clientWidth : window.innerWidth
      const alturaJanela = window.innerHeight
      const scrollY = window.scrollY
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - alturaJanela)
      const progresso = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0
      const detectada = detectarSecaoAtiva(alturaHeader, alturaJanela, scrollY, maxScroll)

      // Fase 2: escritas de transformação do fio e notificação da seção ativa.
      if (movimentoRef.current) {
        const barra = fioProgressoRef.current
        const cometa = fioCometaRef.current
        if (barra) barra.style.transform = `scaleX(${progresso.toFixed(4)})`
        if (cometa) {
          if (progresso > 0.002) {
            const xCometa = Math.max(0, Math.min(larguraHeader - 6, Math.round(progresso * larguraHeader) - 3))
            cometa.style.opacity = '1'
            cometa.style.transform = `translateX(${xCometa}px)`
          } else {
            cometa.style.opacity = '0'
          }
        }
      }

      const anterior = secaoAnteriorRef.current
      if (detectada.id !== anterior) {
        secaoAnteriorRef.current = detectada.id
        aoMudarSecaoRef.current(detectada.id)
        if (anterior !== '' && movimentoRef.current) {
          const y = Math.min(alturaJanela - 8, Math.max(alturaHeader + 4, detectada.topo))
          emitirFx({ tipo: 'ignicao', y, cor: 'dourado' })
        }
      }
    }

    const agendar = () => {
      if (rafId !== 0) return
      rafId = requestAnimationFrame(medir)
    }

    // Verifica rolagem inicial só no primeiro frame (evita leitura síncrona de layout logo após a hidratação).
    const rafInicial = requestAnimationFrame(() => {
      if (window.scrollY > 0) medir()
    })
    window.addEventListener('scroll', agendar, { passive: true })
    window.addEventListener('resize', agendar, { passive: true })

    return () => {
      cancelAnimationFrame(rafInicial)
      window.removeEventListener('scroll', agendar)
      window.removeEventListener('resize', agendar)
      if (rafId !== 0) cancelAnimationFrame(rafId)
    }
  }, [])

  // Gerencia feixe de abertura, Escape com retorno de foco e clique fora na gaveta mobile.
  useEffect(() => {
    if (!mostrarGaveta) return

    let rafFeixe = 0
    if (movimentoRef.current) {
      rafFeixe = requestAnimationFrame(() => {
        const rect = gavetaRef.current?.getBoundingClientRect()
        if (!rect || rect.width <= 0 || rect.height <= 0) return
        emitirFx({
          tipo: 'feixe',
          rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
          cor: 'dourado',
        })
      })
    }

    const aoTecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setGavetaAberta(false)
      burgerRef.current?.focus()
    }

    const aoPonteiroFora = (e: PointerEvent) => {
      const alvo = e.target
      if (!(alvo instanceof Node)) return
      if (headerRef.current?.contains(alvo)) return
      setGavetaAberta(false)
    }

    document.addEventListener('keydown', aoTecla)
    document.addEventListener('pointerdown', aoPonteiroFora, { passive: true })
    return () => {
      if (rafFeixe !== 0) cancelAnimationFrame(rafFeixe)
      document.removeEventListener('keydown', aoTecla)
      document.removeEventListener('pointerdown', aoPonteiroFora)
    }
  }, [mostrarGaveta])

  const aoClicarLinkGaveta = (e: MouseEvent<HTMLAnchorElement>) => {
    if (movimento && (e.clientX > 0 || e.clientY > 0)) {
      emitirFx({ tipo: 'ondas', x: e.clientX, y: e.clientY, cor: 'dourado' })
    }
    setGavetaAberta(false)
  }

  return (
    <header ref={headerRef} className="sinapse-cabecalho">
      <a href="#topo" className="sinapse-marca" aria-label={`${NOME_COMPLETO}, início da página`}>
        <Monograma />
        <span className="sinapse-marca-nome">{NOME_COMPLETO}</span>
      </a>

      {ehDesktopLargo && <PasseioDende movimento={movimento} secaoAtiva={secaoAtiva} />}

      <nav className="sinapse-nav" aria-label="Seções">
        {NAV.map((item) => (
          <LinkNav key={item.href} {...item} atual={secaoAtiva === item.href.slice(1)} />
        ))}
      </nav>

      {!ehMobile && <LinkWhatsAppCabecalho />}

      {ehMobile && (
        <BotaoMenuMobile aberto={mostrarGaveta} aoAlternar={() => setGavetaAberta((a) => !a)} botaoRef={burgerRef} />
      )}

      {mostrarGaveta && (
        <nav ref={gavetaRef} id="sinapse-gaveta-mobile" className="sinapse-gaveta-mobile" aria-label="Seções do site">
          {NAV.map((item) => (
            <LinkGaveta
              key={item.href}
              href={item.href}
              rotulo={item.rotulo}
              descricao={NAV_DESCRICOES[item.href] ?? ''}
              atual={secaoAtiva === item.href.slice(1)}
              aoClicar={aoClicarLinkGaveta}
            />
          ))}
          <LinkWhatsAppGaveta aoClicar={aoClicarLinkGaveta} />
        </nav>
      )}

      <div className="sinapse-fio" aria-hidden="true">
        <div ref={fioProgressoRef} className="sinapse-fio-progresso" />
        <span ref={fioCometaRef} className="sinapse-fio-cometa" />
      </div>
    </header>
  )
}
