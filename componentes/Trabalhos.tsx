'use client'

import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ToggleEvent } from 'react'
import {
  AVISO_NOVA_ABA,
  TRABALHOS_APOIO,
  TRABALHOS_BOTAO_DETALHES,
  TRABALHOS_CATEGORIAS_ROTULO,
  TRABALHOS_CTA_TEXTO,
  TRABALHOS_FILTROS,
  TRABALHOS_FILTRO_ROTULO,
  TRABALHOS_LINK_CODIGO,
  TRABALHOS_LINK_POR_CATEGORIA,
  TRABALHOS_NATUREZA_ROTULO,
  TRABALHOS_TITULO,
  TRABALHOS_XRAY_TEXTO,
} from '@/lib/texto'
import { TRABALHOS_REAIS, type CategoriaTrabalho, type Trabalho } from '@/lib/trabalhos'
import { useAtivo } from './ativo'
import { BotaoWhatsApp } from './BotaoWhatsApp'
import { desenharDende, type EstadoDende, type ExpressaoDende } from './mascote/dende'
import { DendeCanvas, type ContextoQuadroDende } from './mascote/DendeCanvas'
import { limparQuadro, porPixel, somarBrilho, type QuadroDual } from './pixel/buffer'
import { type CorFendaPrisma } from './pixel/fenda'
import { FendaPrisma, type PonteiroFenda } from './pixel/FendaPrisma'
import { emitirFx, type CorTokenFx } from './pixel/fx'
import { sombrearRgb, type PaletaPixel, type Rgb } from './pixel/paleta'
import { useRevelar } from './revelar'

/** "T RA BA LHOS" como o "W O RK" do modelo: pedaços com respiro, o Dendê dourado 32-bit em cima do último. */
const PEDACOS = [
  TRABALHOS_TITULO.slice(0, 1),
  TRABALHOS_TITULO.slice(1, 3),
  TRABALHOS_TITULO.slice(3, 5),
  TRABALHOS_TITULO.slice(5),
]

const CICLO_DENDE_TRABALHOS_MS = 3600

const COR_CATEGORIA: Readonly<Record<CategoriaTrabalho, CorFendaPrisma>> = {
  site: 'azul',
  sistema: 'dourado',
  loja: 'pessego',
}

const COR_FILTRO_FX: Readonly<Record<'todos' | CategoriaTrabalho, CorTokenFx>> = {
  todos: 'dourado',
  site: 'azul',
  sistema: 'dourado',
  loja: 'pessego',
}

/**
 * Valida URLs externas de trabalhos e repositórios aceitando exclusivamente protocolo `https:`.
 * Retorna `null` para ausentes ou protocolos inseguros (`javascript:`, `data:`, `http:`, etc.).
 */
function urlExternaSegura(bruta: string | null | undefined): string | null {
  if (!bruta) return null
  try {
    const url = new URL(bruta)
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

function pontaDaCategoria(paleta: PaletaPixel, categoria: CategoriaTrabalho | null): Rgb {
  if (categoria === 'site') return paleta.azul
  if (categoria === 'loja') return paleta.pessego
  return paleta.estrela
}

function BotaoFiltro({
  id,
  rotulo,
  selecionado,
  movimento,
  aoSelecionar,
}: {
  readonly id: 'todos' | CategoriaTrabalho
  readonly rotulo: string
  readonly selecionado: boolean
  readonly movimento: boolean
  readonly aoSelecionar: (id: 'todos' | CategoriaTrabalho) => void
}) {
  const { ativo, props } = useAtivo()

  const aoClicar = (e: MouseEvent<HTMLButtonElement>) => {
    aoSelecionar(id)
    if (!movimento) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX > 0 ? e.clientX : rect.left + rect.width / 2
    const y = e.clientY > 0 ? e.clientY : rect.top + rect.height / 2
    if (x > 0 && y > 0) emitirFx({ tipo: 'ondas', x, y, cor: COR_FILTRO_FX[id] })
  }

  return (
    <button
      type="button"
      className="sinapse-trabalhos-filtro"
      data-categoria={id}
      aria-pressed={selecionado}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoClicar}
      {...props}
    >
      <span className="sinapse-trabalhos-filtro-ponto" aria-hidden="true" />
      {rotulo}
    </button>
  )
}

function CartaoTrabalho({
  trabalho,
  hrefPrincipal,
  hrefCodigo,
  movimento,
  aoMudarCategoriaAtiva,
}: {
  readonly trabalho: Trabalho
  readonly hrefPrincipal: string
  readonly hrefCodigo: string | null
  readonly movimento: boolean
  readonly aoMudarCategoriaAtiva: (categoria: CategoriaTrabalho | null) => void
}) {
  const { ativo: principalAtivo, props: principalProps } = useAtivo()
  const { ativo: detalhesHover, props: detalhesProps } = useAtivo()
  const { ativo: codigoAtivo, props: codigoProps } = useAtivo()
  const ponteiroRef = useRef<PonteiroFenda | null>(null)
  const extraRef = useRef<HTMLDivElement>(null)
  const rafFeixeRef = useRef(0)

  const ativoNoCartao = principalAtivo || detalhesHover || codigoAtivo
  const cor = COR_CATEGORIA[trabalho.categoria]

  useEffect(() => {
    if (ativoNoCartao) {
      aoMudarCategoriaAtiva(trabalho.categoria)
      return () => aoMudarCategoriaAtiva(null)
    }
    return undefined
  }, [ativoNoCartao, trabalho.categoria, aoMudarCategoriaAtiva])

  useEffect(() => {
    return () => {
      if (rafFeixeRef.current !== 0) {
        cancelAnimationFrame(rafFeixeRef.current)
        rafFeixeRef.current = 0
      }
    }
  }, [])

  const aoMoverPonteiro = (e: PointerEvent<HTMLDivElement>) => {
    if (!movimento || e.pointerType === 'touch') return
    const caixa = e.currentTarget.querySelector('.sinapse-trabalho-imagem')?.getBoundingClientRect()
    if (!caixa || caixa.width <= 0 || caixa.height <= 0) return
    const x = Math.min(1, Math.max(0, (e.clientX - caixa.left) / caixa.width))
    const y = Math.min(1, Math.max(0, (e.clientY - caixa.top) / caixa.height))
    ponteiroRef.current = { x, y }
  }

  const aoSairPonteiro = () => {
    ponteiroRef.current = null
  }

  const aoAlternarDetalhes = (e: ToggleEvent<HTMLDetailsElement>) => {
    if (rafFeixeRef.current !== 0) {
      cancelAnimationFrame(rafFeixeRef.current)
      rafFeixeRef.current = 0
    }
    if (!e.currentTarget.open || !movimento) return
    rafFeixeRef.current = requestAnimationFrame(() => {
      rafFeixeRef.current = 0
      const rect = extraRef.current?.getBoundingClientRect()
      if (rect && rect.width > 0 && rect.height > 0) {
        emitirFx({
          tipo: 'feixe',
          rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
          cor,
        })
      }
    })
  }

  return (
    <article className="sinapse-trabalho" data-categoria={trabalho.categoria} data-natureza={trabalho.natureza}>
      <div className="sinapse-trabalho-topo" onPointerMove={aoMoverPonteiro} onPointerLeave={aoSairPonteiro}>
        <div className="sinapse-trabalho-imagem">
          {trabalho.imagem && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={trabalho.imagem}
              alt={`Prévia de ${trabalho.nome}: ${trabalho.tipo}`}
              width={1200}
              height={900}
              loading="lazy"
              decoding="async"
            />
          )}
          <FendaPrisma cor={cor} ativo={principalAtivo} movimento={movimento} ponteiroRef={ponteiroRef} />
        </div>
        <div className="sinapse-trabalho-texto">
          <div className="sinapse-trabalho-selos">
            <span className="sinapse-trabalho-categoria">
              <span className="sinapse-trabalho-categoria-ponto" aria-hidden="true" />
              {TRABALHOS_CATEGORIAS_ROTULO[trabalho.categoria]}
            </span>
            <span className="sinapse-trabalho-selo" data-natureza={trabalho.natureza}>
              {TRABALHOS_NATUREZA_ROTULO[trabalho.natureza]}
            </span>
          </div>
          <h3 className="sinapse-trabalho-nome">
            <a
              href={hrefPrincipal}
              target="_blank"
              rel="noopener noreferrer"
              className="sinapse-trabalho-principal"
              data-efeito=""
              data-ativo={principalAtivo ? 'true' : 'false'}
              {...principalProps}
            >
              {trabalho.nome}
              <span className="sinapse-so-leitor">{` ${AVISO_NOVA_ABA}`}</span>
            </a>
          </h3>
          <p className="sinapse-trabalho-tipo">{trabalho.tipo}</p>
          {trabalho.destaque && <p className="sinapse-trabalho-destaque">{trabalho.destaque}</p>}
          <span className="sinapse-trabalho-link">{TRABALHOS_LINK_POR_CATEGORIA[trabalho.categoria]}</span>
        </div>
      </div>
      <div className="sinapse-trabalho-rodape">
        <details className="sinapse-trabalho-detalhes-bloco" onToggle={aoAlternarDetalhes}>
          <summary
            className="sinapse-trabalho-acao sinapse-trabalho-detalhes"
            data-efeito=""
            data-ativo={detalhesHover ? 'true' : 'false'}
            {...detalhesProps}
          >
            <span className="sinapse-trabalho-detalhes-mais" aria-hidden="true" />
            {TRABALHOS_BOTAO_DETALHES}
          </summary>
          <div ref={extraRef} className="sinapse-trabalho-extra">
            <p>{trabalho.detalhe}</p>
          </div>
        </details>
        {hrefCodigo && (
          <a
            href={hrefCodigo}
            target="_blank"
            rel="noopener noreferrer"
            className="sinapse-trabalho-acao sinapse-trabalho-codigo"
            data-efeito=""
            data-ativo={codigoAtivo ? 'true' : 'false'}
            {...codigoProps}
          >
            {TRABALHOS_LINK_CODIGO}
            <span className="sinapse-so-leitor">{` de ${trabalho.nome} ${AVISO_NOVA_ABA}`}</span>
          </a>
        )}
      </div>
    </article>
  )
}

/**
 * Seção de trabalhos publicados (`TRABALHOS_REAIS`): título com Dendê dourado 32-bit reativo à
 * categoria ativa, filtros progressivos (`Todos`, `Site`, `Sistema`, `Loja`), cartões em `<article>`
 * com link principal `https:` no `<h3>` estendido via CSS, prévia `<img>` fora do `<a>` com `alt`
 * descritivo e `decoding="async"`, Fenda de Prisma 32-bit, acordeão nativo `<details>` para `Detalhes`
 * (indexável e funcional sem JS, preservando X2 e X3) e link secundário `Ver código`.
 */
export function Trabalhos({ movimento, raioX = false }: { readonly movimento: boolean; readonly raioX?: boolean }) {
  const [ref, visto] = useRevelar<HTMLElement>(movimento)
  const [filtro, setFiltro] = useState<'todos' | CategoriaTrabalho>('todos')
  const [categoriaAtiva, setCategoriaAtiva] = useState<CategoriaTrabalho | null>(null)
  const categoriaAtivaRef = useRef<CategoriaTrabalho | null>(null)

  useEffect(() => {
    categoriaAtivaRef.current = categoriaAtiva
  }, [categoriaAtiva])

  const desenharDendeDourado = useCallback((quadro: QuadroDual, paleta: PaletaPixel, ctx: ContextoQuadroDende) => {
    limparQuadro(quadro, paleta.fundoBaixo, 0)
    const ativa = categoriaAtivaRef.current
    const tip = pontaDaCategoria(paleta, ativa)

    if (!ctx.movimento) {
      const passo = ctx.quadro % 4
      const sway: -1 | 0 | 1 = passo === 1 ? 1 : passo === 3 ? -1 : 0
      desenharDende(quadro, 7, 8, {
        body: paleta.dourado,
        shadow: sombrearRgb(paleta.dourado, 0.58),
        hi: paleta.estrela,
        tip,
        core: paleta.acento,
        fundo: paleta.fundoBaixo,
        estrela: paleta.estrela,
        estado: ativa ? 'happy' : 'idle',
        crownSway: sway,
        blink: passo === 2,
        spark: ativa ? 0.65 : 0.25,
        groundShadow: true,
      })
      return
    }

    let oy = 8
    let crouch: -1 | 0 | 1 = 0
    let crownLag: -1 | 0 | 1 = 0
    let crownSway: -1 | 0 | 1 = 0
    let expr: ExpressaoDende = 'normal'
    let estado: EstadoDende = 'idle'
    let spark = 0.28
    let pulseY: number | undefined
    let blink = false

    if (ativa !== null) {
      estado = 'happy'
      expr = 'happy'
      spark = 0.88
      const cicloPulo = (ctx.tempoMs % 680) / 680
      if (cicloPulo < 0.22) {
        crouch = 1
      } else if (cicloPulo < 0.62) {
        oy = 5
        crouch = -1
        crownLag = 1
        pulseY = 20 - ((cicloPulo - 0.22) / 0.4) * 20
      } else if (cicloPulo < 0.82) {
        crouch = 1
        crownLag = -1
      }

      // Centelhas orbitais discretas na cor da categoria do cartão ativo.
      const angBase = (ctx.tempoMs / 480) * Math.PI
      for (let k = 0; k < 2; k++) {
        const ang = angBase + k * Math.PI
        const sx = 20 + Math.cos(ang) * 14
        const sy = oy + 4 + Math.sin(ang) * 5
        porPixel(quadro, Math.round(sx), Math.round(sy), paleta.estrela)
        somarBrilho(quadro, sx, sy, 2.4, tip, 0.7)
      }
    } else {
      const fase = (ctx.tempoMs % ctx.cicloMs) / ctx.cicloMs
      crownSway = fase < 0.25 ? 0 : fase < 0.5 ? 1 : fase < 0.75 ? 0 : -1
      blink = fase > 0.91
      if (fase > 0.56 && fase < 0.72) {
        pulseY = 22 - ((fase - 0.56) / 0.16) * 22
        spark = 0.68
      }
    }

    desenharDende(quadro, 7, oy, {
      body: paleta.dourado,
      shadow: sombrearRgb(paleta.dourado, 0.58),
      hi: paleta.estrela,
      tip,
      core: paleta.acento,
      fundo: paleta.fundoBaixo,
      estrela: paleta.estrela,
      estado,
      crouch,
      crownLag,
      crownSway,
      blink,
      expr,
      lookX: ctx.lookX,
      lookY: ctx.lookY,
      spark,
      pulseY,
      groundShadow: oy >= 7,
    })
  }, [])

  const trabalhosValidos = TRABALHOS_REAIS.flatMap((t) => {
    const hrefPrincipal = urlExternaSegura(t.link)
    if (!hrefPrincipal) return []
    return [{ trabalho: t, hrefPrincipal, hrefCodigo: urlExternaSegura(t.repositorio) }]
  })

  if (trabalhosValidos.length === 0) return null

  const trabalhosVisiveis =
    filtro === 'todos' ? trabalhosValidos : trabalhosValidos.filter((item) => item.trabalho.categoria === filtro)

  return (
    <section
      ref={ref}
      id="trabalhos"
      className="sinapse-secao sinapse-trabalhos"
      aria-labelledby="sinapse-trabalhos-titulo"
      data-visto={visto ? 'true' : 'false'}
    >
      <div className="sinapse-conteudo">
        <h2 id="sinapse-trabalhos-titulo" className="sinapse-titulo-gigante sinapse-trabalhos-titulo">
          {PEDACOS.map((pedaco, i) => (
            <span key={pedaco} className="sinapse-pedaco" style={{ '--i': i } as React.CSSProperties}>
              {pedaco}
            </span>
          ))}
          <span className="sinapse-trabalhos-mascote" aria-hidden="true">
            <DendeCanvas
              largura={40}
              altura={40}
              className="sinapse-mascote-dourado"
              movimento={movimento}
              estado={categoriaAtiva ? 'happy' : 'idle'}
              cicloMs={CICLO_DENDE_TRABALHOS_MS}
              desenhar={desenharDendeDourado}
            />
          </span>
        </h2>
        <p className="sinapse-servicos-apoio">{TRABALHOS_APOIO}</p>
        {raioX && <p className="sinapse-xray-chip">{TRABALHOS_XRAY_TEXTO}</p>}
        <div className="sinapse-trabalhos-filtros" role="group" aria-label={TRABALHOS_FILTRO_ROTULO}>
          {TRABALHOS_FILTROS.map((opcao) => (
            <BotaoFiltro
              key={opcao.id}
              id={opcao.id}
              rotulo={opcao.rotulo}
              selecionado={filtro === opcao.id}
              movimento={movimento}
              aoSelecionar={setFiltro}
            />
          ))}
        </div>
        <div className="sinapse-trabalhos-lista" data-filtro={filtro}>
          {trabalhosVisiveis.map(({ trabalho, hrefPrincipal, hrefCodigo }) => (
            <CartaoTrabalho
              key={trabalho.id}
              trabalho={trabalho}
              hrefPrincipal={hrefPrincipal}
              hrefCodigo={hrefCodigo}
              movimento={movimento}
              aoMudarCategoriaAtiva={setCategoriaAtiva}
            />
          ))}
        </div>
        <div className="sinapse-trabalhos-cta">
          <p className="sinapse-trabalhos-cta-texto">{TRABALHOS_CTA_TEXTO}</p>
          <BotaoWhatsApp testid="whatsapp-trabalhos" className="sinapse-botao-contextual" />
        </div>
      </div>
    </section>
  )
}
