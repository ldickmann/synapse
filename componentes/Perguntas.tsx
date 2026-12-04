'use client'

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ToggleEvent } from 'react'
import { PERGUNTAS, type CategoriaPergunta, type Pergunta as ItemPergunta } from '@/lib/oferta'
import {
  PERGUNTAS_FILTROS,
  PERGUNTAS_FILTRO_ROTULO,
  PERGUNTAS_PONTE_CONTATO,
  PERGUNTAS_TITULO,
  PERGUNTAS_XRAY_TEXTO,
} from '@/lib/texto'
import { useAtivo } from './ativo'
import { emitirFx, type CorTokenFx } from './pixel/fx'
import { useRevelar } from './revelar'

type FiltroPergunta = 'todas' | CategoriaPergunta

const COR_FILTRO: Readonly<Record<FiltroPergunta, CorTokenFx>> = {
  todas: 'dourado',
  comecar: 'acento',
  atendimento: 'azul',
  tecnico: 'pessego',
}

function BotaoFiltroPergunta({
  id,
  rotulo,
  selecionado,
  movimento,
  aoSelecionar,
}: {
  readonly id: FiltroPergunta
  readonly rotulo: string
  readonly selecionado: boolean
  readonly movimento: boolean
  readonly aoSelecionar: (id: FiltroPergunta) => void
}) {
  const { ativo, props } = useAtivo()

  const aoClicar = (e: MouseEvent<HTMLButtonElement>) => {
    aoSelecionar(id)
    if (!movimento) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX > 0 ? e.clientX : rect.left + rect.width / 2
    const y = e.clientY > 0 ? e.clientY : rect.top + rect.height / 2
    if (x > 0 && y > 0) emitirFx({ tipo: 'ondas', x, y, cor: COR_FILTRO[id] })
  }

  return (
    <button
      type="button"
      className="sinapse-perguntas-filtro"
      data-categoria={id}
      aria-pressed={selecionado}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoClicar}
      {...props}
    >
      <span className="sinapse-perguntas-filtro-ponto" aria-hidden="true" />
      {rotulo}
    </button>
  )
}

function Pergunta({
  item,
  indice,
  movimento,
}: {
  readonly item: ItemPergunta
  readonly indice: number
  readonly movimento: boolean
}) {
  const { ativo, props } = useAtivo()
  const ponte = useAtivo()
  const [aberta, setAberta] = useState(false)
  const corpoRef = useRef<HTMLDivElement>(null)
  const rafFeixeRef = useRef(0)

  useEffect(() => {
    return () => {
      if (rafFeixeRef.current !== 0) {
        cancelAnimationFrame(rafFeixeRef.current)
        rafFeixeRef.current = 0
      }
    }
  }, [])

  const aoAlternar = (e: ToggleEvent<HTMLDetailsElement>) => {
    const abertoAgora = e.currentTarget.open
    setAberta(abertoAgora)
    if (rafFeixeRef.current !== 0) {
      cancelAnimationFrame(rafFeixeRef.current)
      rafFeixeRef.current = 0
    }
    if (abertoAgora && movimento) {
      rafFeixeRef.current = requestAnimationFrame(() => {
        rafFeixeRef.current = 0
        const rect = corpoRef.current?.getBoundingClientRect()
        if (rect && rect.width > 0 && rect.height > 0) {
          emitirFx({
            tipo: 'feixe',
            rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
            cor: 'acento',
          })
        }
      })
    }
  }

  return (
    <details
      className="sinapse-pergunta"
      data-categoria={item.categoria}
      style={{ '--i': indice } as CSSProperties}
      onToggle={aoAlternar}
    >
      <summary data-efeito="" data-ativo={ativo ? 'true' : 'false'} {...props}>
        <span className="sinapse-pergunta-mais" aria-hidden="true" />
        {item.pergunta}
      </summary>
      <div ref={corpoRef} className="sinapse-pergunta-corpo">
        <p>{item.resposta}</p>
        {item.ponteContato && (
          <a
            href="#contato"
            className="sinapse-pergunta-ponte"
            data-efeito={aberta ? '' : undefined}
            data-ativo={ponte.ativo ? 'true' : 'false'}
            {...ponte.props}
          >
            {PERGUNTAS_PONTE_CONTATO}
          </a>
        )}
      </div>
    </details>
  )
}

/**
 * Seção de perguntas frequentes (`#perguntas`): filtros progressivos (`Todas` no estado inicial para
 * paridade X3), acordeões nativos `<details>` com PixelFX `feixe` ao abrir, ponte opcional para `#contato`
 * com `data-efeito` condicionado ao estado aberto (preservando X2 e X3) e selo condicional do Modo Raio-X.
 */
export function Perguntas({ movimento, raioX = false }: { readonly movimento: boolean; readonly raioX?: boolean }) {
  const [ref, visto] = useRevelar<HTMLElement>(movimento)
  const [filtro, setFiltro] = useState<FiltroPergunta>('todas')

  const perguntasVisiveis = filtro === 'todas' ? PERGUNTAS : PERGUNTAS.filter((p) => p.categoria === filtro)

  return (
    <section
      ref={ref}
      id="perguntas"
      className="sinapse-secao sinapse-perguntas"
      aria-labelledby="sinapse-perguntas-titulo"
      data-visto={visto ? 'true' : 'false'}
    >
      <div className="sinapse-conteudo sinapse-conteudo-estreito">
        <h2 id="sinapse-perguntas-titulo" className="sinapse-h2">
          {PERGUNTAS_TITULO}
        </h2>
        {raioX && <p className="sinapse-xray-chip">{PERGUNTAS_XRAY_TEXTO}</p>}
        <div className="sinapse-perguntas-filtros" role="group" aria-label={PERGUNTAS_FILTRO_ROTULO}>
          {PERGUNTAS_FILTROS.map((opcao) => (
            <BotaoFiltroPergunta
              key={opcao.id}
              id={opcao.id}
              rotulo={opcao.rotulo}
              selecionado={filtro === opcao.id}
              movimento={movimento}
              aoSelecionar={setFiltro}
            />
          ))}
        </div>
        <div className="sinapse-perguntas-lista" data-filtro={filtro}>
          {perguntasVisiveis.map((p, i) => (
            <Pergunta key={p.pergunta} item={p} indice={i} movimento={movimento} />
          ))}
        </div>
      </div>
    </section>
  )
}
