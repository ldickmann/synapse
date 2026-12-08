'use client'

import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { PROCESSO_ATENDIMENTO, SERVICOS, SERVICOS_PRATICA, type Servico } from '@/lib/oferta'
import {
  FRASE_GIGANTE,
  REDE_BOTAO_RESTAURAR,
  REDE_BOTAO_RUIDO,
  REDE_DEMONSTRACAO_ROTULO,
  REDE_TELEMETRIA_PADRAO,
  ROTULOS_SERVICOS_CURTOS,
  SERVICOS_APOIO,
  SERVICOS_LINHAS,
  SERVICOS_PRATICA_TITULO,
  SERVICOS_PROCESSO_SUBTITULO,
  SERVICOS_PROCESSO_TITULO,
  SERVICOS_TITULO,
  SERVICOS_XRAY_TEXTO,
} from '@/lib/texto'
import { useAtivo } from './ativo'
import { Operador, type PedidoOperador } from './Operador'
import { emitirFx, type CorTokenFx } from './pixel/fx'
import { Rede, type AcaoRede, type TelemetriaRede } from './Rede'
import { TrilhosEscadaJaco } from './rede/TrilhosEscadaJaco'
import { useProgresso, useRevelar } from './revelar'

const LETRAS_TITULO: readonly string[] = [...SERVICOS_TITULO]
const PALAVRAS_FRASE: readonly string[] = FRASE_GIGANTE.split(' ')

const COR_FX_SERVICO: Readonly<Record<Servico, CorTokenFx>> = {
  site: 'azul',
  sistema: 'dourado',
  manutencao: 'pessego',
}

function formatarTelemetria(t: TelemetriaRede | null): string {
  if (t === null) return REDE_TELEMETRIA_PADRAO
  const base = ROTULOS_SERVICOS_CURTOS[t.servico]
  const vencedora = ROTULOS_SERVICOS_CURTOS[t.vencedora]
  if (t.trocados > 0) {
    const unidade = t.trocados === 1 ? 'pixel alterado' : 'pixels alterados'
    return `${t.trocados} ${unidade} em ${base}: rede aponta ${vencedora} (${t.confianca}%).`
  }
  if (t.origem === 'restaurar') {
    return `Sensor restaurado em ${base}: rede aponta ${vencedora} (${t.confianca}%).`
  }
  return REDE_TELEMETRIA_PADRAO
}

function ChaveServico({ id, ativa, aoClicar }: { id: Servico; ativa: boolean; aoClicar: (id: Servico) => void }) {
  const { ativo, props } = useAtivo()
  return (
    <button
      type="button"
      className="sinapse-rede-chave"
      data-servico={id}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      aria-pressed={ativa}
      onClick={() => aoClicar(id)}
      {...props}
    >
      <span className="sinapse-rede-chave-led" aria-hidden="true" />
      {ROTULOS_SERVICOS_CURTOS[id]}
    </button>
  )
}

function BotaoRuido({ aoClicar }: { aoClicar: () => void }) {
  const { ativo, props } = useAtivo()
  return (
    <button
      type="button"
      className="sinapse-rede-acao"
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoClicar}
      {...props}
    >
      <span className="sinapse-rede-acao-led" aria-hidden="true" />
      {REDE_BOTAO_RUIDO}
    </button>
  )
}

function BotaoRestaurar({ aoClicar }: { aoClicar: () => void }) {
  const { ativo, props } = useAtivo()
  return (
    <button
      type="button"
      className="sinapse-rede-restaurar"
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoClicar}
      {...props}
    >
      <span className="sinapse-rede-restaurar-led" aria-hidden="true" />
      {REDE_BOTAO_RESTAURAR}
    </button>
  )
}

function CartaoServico({
  id,
  nome,
  vencedora,
  movimento,
  aoAtivar,
  aoEscolherContato,
}: {
  readonly id: Servico
  readonly nome: string
  readonly vencedora: boolean
  readonly movimento: boolean
  readonly aoAtivar: (s: Servico) => void
  readonly aoEscolherContato?: (s: Servico) => void
}) {
  const { ativo, props } = useAtivo()
  const { ativo: praticaAtiva, props: praticaProps } = useAtivo()
  const anterior = useRef(false)
  const etapas = SERVICOS_PRATICA[id]

  // Só destaca a rede quando `useAtivo()` entra em `ativo` (mouse ou :focus-visible; toque fica no link).
  useEffect(() => {
    if (ativo && !anterior.current) aoAtivar(id)
    anterior.current = ativo
  }, [ativo, id, aoAtivar])

  const aoAlternarPratica = (e: SyntheticEvent<HTMLDetailsElement>) => {
    if (!movimento || !e.currentTarget.open) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      emitirFx({
        tipo: 'feixe',
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        cor: COR_FX_SERVICO[id],
      })
    }
  }

  return (
    <article className="sinapse-servico-item" data-servico={id} data-vencedora={vencedora ? 'true' : 'false'}>
      <a
        href="#contato"
        className="sinapse-servico"
        data-servico={id}
        data-vencedora={vencedora ? 'true' : 'false'}
        data-efeito=""
        data-ativo={ativo ? 'true' : 'false'}
        onClick={() => aoEscolherContato?.(id)}
        {...props}
      >
        <span className="sinapse-servico-no" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <h3 className="sinapse-servico-nome">{nome}</h3>
        <p className="sinapse-servico-linha">{SERVICOS_LINHAS[id]}</p>
      </a>
      <details className="sinapse-servico-pratica" onToggle={aoAlternarPratica}>
        <summary
          className="sinapse-servico-pratica-resumo"
          data-efeito=""
          data-ativo={praticaAtiva ? 'true' : 'false'}
          {...praticaProps}
        >
          <span className="sinapse-servico-pratica-mais" aria-hidden="true" />
          {SERVICOS_PRATICA_TITULO}
        </summary>
        <ol className="sinapse-servico-pratica-lista">
          {etapas.map((etapa) => (
            <li key={etapa.titulo} className="sinapse-servico-pratica-etapa">
              <strong className="sinapse-servico-pratica-etapa-titulo">{etapa.titulo}</strong>
              <span className="sinapse-servico-pratica-etapa-texto">{etapa.texto}</span>
            </li>
          ))}
        </ol>
      </details>
    </article>
  )
}

/**
 * Seção de Serviços (`#servicos`): título com letras espalhadas ao rolar, painel interativo da rede
 * neural vertical (legenda de demonstração, chaves táteis, `Testar ruído`, `Restaurar` condicional, sensor
 * 12×12 com pintura contínua, telemetria viva, Dendê Operador 32-bit com acting e trilhos de Escada de Jacó),
 * os 3 cartões com bandeja expansível "Como funciona na prática" alinhados às saídas no desktop (X2, X3, X5),
 * a faixa sempre visível do processo de atendimento em 4 etapas e a frase gigante do atendimento.
 * `mascote` controla a hidratação do canvas estático/animado do Operador.
 */
export function Servicos({
  movimento,
  mascote,
  raioX = false,
  servicoExterno = null,
  aoEscolherContato,
}: {
  readonly movimento: boolean
  readonly mascote: boolean
  readonly raioX?: boolean
  readonly servicoExterno?: { readonly id: number; readonly servico: Servico } | null
  readonly aoEscolherContato?: (servico: Servico) => void
}) {
  const [lendo, setLendo] = useState<Servico | null>(null)
  const [vencedora, setVencedora] = useState<Servico>('site')
  const [acao, setAcao] = useState<AcaoRede | null>(null)
  const [pedidoOperador, setPedidoOperador] = useState<PedidoOperador | null>(null)
  const [ligada, setLigada] = useState(false)
  const [telemetria, setTelemetria] = useState<TelemetriaRede | null>(null)
  const [pulsoTrilhos, setPulsoTrilhos] = useState(0)
  const seqAcao = useRef(0)
  const seqOperador = useRef(0)
  const ultimoExternoRef = useRef(0)
  const palcoRef = useRef<HTMLDivElement>(null)
  const gradeRef = useRef<HTMLDivElement>(null)
  const titulo = useProgresso<HTMLHeadingElement>(movimento, 0.4)
  const [ref, visto] = useRevelar<HTMLElement>(movimento)
  const frase = useProgresso<HTMLParagraphElement>(movimento, 0.3)

  const dispararServico = useCallback((servico: Servico) => {
    setLendo(servico)
    setAcao({ id: ++seqAcao.current, tipo: 'servico', servico })
  }, [])

  useEffect(() => {
    if (!servicoExterno || servicoExterno.id === ultimoExternoRef.current) return
    ultimoExternoRef.current = servicoExterno.id
    const rafId = requestAnimationFrame(() => {
      dispararServico(servicoExterno.servico)
    })
    return () => cancelAnimationFrame(rafId)
  }, [servicoExterno, dispararServico])

  const dispararRuido = useCallback(() => {
    setAcao({ id: ++seqAcao.current, tipo: 'ruido' })
  }, [])

  const dispararRestaurar = useCallback(() => {
    setAcao({ id: ++seqAcao.current, tipo: 'restaurar' })
  }, [])

  const pedirOperador = useCallback((rapido: boolean, servico: Servico, aoEncostar: () => void) => {
    setPedidoOperador({ id: ++seqOperador.current, rapido, servico, aoEncostar })
  }, [])

  const aoTelemetriaMudar = useCallback((dados: TelemetriaRede) => {
    // O ciclo automático inicial preserva o texto padrão para manter paridade estrita em X3/X4.
    if (dados.origem === 'ciclo') return
    setTelemetria(dados)
  }, [])

  const aoPulsoSaida = useCallback(() => {
    setPulsoTrilhos((n) => n + 1)
  }, [])

  const selecionado = lendo ?? vencedora
  const trocados = telemetria?.trocados ?? 0
  const textoTelemetria = formatarTelemetria(telemetria)

  return (
    <section
      ref={ref}
      id="servicos"
      className="sinapse-secao sinapse-servicos"
      aria-labelledby="sinapse-servicos-titulo"
      data-visto={visto ? 'true' : 'false'}
    >
      <div className="sinapse-conteudo">
        <h2 id="sinapse-servicos-titulo" ref={titulo} className="sinapse-titulo-gigante">
          {LETRAS_TITULO.map((letra, i) => (
            <span key={i} className="sinapse-letra" style={{ '--i': i } as React.CSSProperties}>
              {letra}
            </span>
          ))}
        </h2>
        <p className="sinapse-servicos-apoio">{SERVICOS_APOIO}</p>
        {raioX && <p className="sinapse-xray-chip">{SERVICOS_XRAY_TEXTO}</p>}
        <div
          ref={gradeRef}
          className="sinapse-servicos-grade"
          data-lendo={lendo ?? 'nenhum'}
          data-vencedora={vencedora}
        >
          <div className="sinapse-rede-moldura" data-ligada={ligada ? 'true' : 'false'}>
            <p className="sinapse-rede-legenda">{REDE_DEMONSTRACAO_ROTULO}</p>
            <div className="sinapse-rede-barra" role="group" aria-label="Testar serviços na rede neural">
              <div className="sinapse-rede-chaves">
                {SERVICOS.map((s) => (
                  <ChaveServico key={s.id} id={s.id} ativa={selecionado === s.id} aoClicar={dispararServico} />
                ))}
              </div>
              <div className="sinapse-rede-acoes">
                {trocados > 0 && <BotaoRestaurar aoClicar={dispararRestaurar} />}
                <BotaoRuido aoClicar={dispararRuido} />
              </div>
            </div>
            <div ref={palcoRef} className="sinapse-rede-palco">
              <Rede
                ativo={movimento}
                acao={acao}
                palcoRef={palcoRef}
                gradeRef={gradeRef}
                aoPedirOperador={pedirOperador}
                aoLendo={setLendo}
                aoVencer={setVencedora}
                aoLigadaMudar={setLigada}
                aoTelemetriaMudar={aoTelemetriaMudar}
                aoPulsoSaida={aoPulsoSaida}
              />
              <Operador ativo={mascote} movimento={movimento} pedido={pedidoOperador} />
            </div>
            <p
              className="sinapse-rede-telemetria"
              role="status"
              aria-live="polite"
              data-editado={trocados > 0 ? 'true' : 'false'}
            >
              {textoTelemetria}
            </p>
          </div>
          <TrilhosEscadaJaco ativo={movimento} vencedora={vencedora} disparoId={pulsoTrilhos} gradeRef={gradeRef} />
          <div className="sinapse-servicos-lista">
            {SERVICOS.map((s) => (
              <CartaoServico
                key={s.id}
                id={s.id}
                nome={s.nome}
                vencedora={vencedora === s.id}
                movimento={movimento}
                aoAtivar={dispararServico}
                aoEscolherContato={aoEscolherContato}
              />
            ))}
          </div>
        </div>
        <div className="sinapse-processo" aria-labelledby="sinapse-processo-titulo">
          <div className="sinapse-processo-topo">
            <h3 id="sinapse-processo-titulo" className="sinapse-processo-titulo">
              {SERVICOS_PROCESSO_TITULO}
            </h3>
            <p className="sinapse-processo-subtitulo">{SERVICOS_PROCESSO_SUBTITULO}</p>
          </div>
          <ol className="sinapse-processo-lista">
            {PROCESSO_ATENDIMENTO.map((etapa, indice) => (
              <li key={etapa.titulo} className="sinapse-processo-etapa" data-passo={indice + 1}>
                <span className="sinapse-processo-indicador" aria-hidden="true">
                  <i />
                  <i />
                </span>
                <h4 className="sinapse-processo-etapa-titulo">{etapa.titulo}</h4>
                <p className="sinapse-processo-etapa-texto">{etapa.texto}</p>
              </li>
            ))}
          </ol>
        </div>
        <p ref={frase} className="sinapse-frase">
          {PALAVRAS_FRASE.map((palavra, i) => (
            <span
              key={i}
              className="sinapse-frase-palavra"
              style={{ '--i': i, '--n': PALAVRAS_FRASE.length } as React.CSSProperties}
            >
              {palavra}
              {i < PALAVRAS_FRASE.length - 1 ? ' ' : ''}
            </span>
          ))}
        </p>
      </div>
    </section>
  )
}
