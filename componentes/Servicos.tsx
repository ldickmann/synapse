'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { SERVICOS, type Servico } from '@/lib/oferta'
import { FRASE_GIGANTE, ROTULOS_SERVICOS_CURTOS, SERVICOS_APOIO, SERVICOS_LINHAS, SERVICOS_TITULO } from '@/lib/texto'
import { useAtivo } from './ativo'
import { Operador, type PedidoOperador } from './Operador'
import { Rede, type AcaoRede } from './Rede'
import { useProgresso, useRevelar } from './revelar'

const LETRAS_TITULO: readonly string[] = [...SERVICOS_TITULO]
const PALAVRAS_FRASE: readonly string[] = FRASE_GIGANTE.split(' ')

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
      Ruído
    </button>
  )
}

function CartaoServico({
  id,
  nome,
  vencedora,
  aoAtivar,
}: {
  id: Servico
  nome: string
  vencedora: boolean
  aoAtivar: (s: Servico) => void
}) {
  const { ativo, props } = useAtivo()
  const anterior = useRef(false)

  // Só destaca a rede quando `useAtivo()` entra em `ativo` (mouse ou :focus-visible; toque fica no link).
  useEffect(() => {
    if (ativo && !anterior.current) aoAtivar(id)
    anterior.current = ativo
  }, [ativo, id, aoAtivar])

  return (
    <a
      href="#contato"
      className="sinapse-servico"
      data-servico={id}
      data-vencedora={vencedora ? 'true' : 'false'}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      {...props}
    >
      <span className="sinapse-servico-no" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="sinapse-servico-nome">{nome}</span>
      <span className="sinapse-servico-linha">{SERVICOS_LINHAS[id]}</span>
    </a>
  )
}

/**
 * Seção de Serviços (`#servicos`): título com letras espalhadas ao rolar, painel interativo da rede
 * neural vertical (chaves táteis, ruído, canvas e Dendê operador), os 3 cartões alinhados às saídas
 * no desktop (X5) e a frase gigante do atendimento. `mascote` segue a exceção do X4/G7.
 */
export function Servicos({
  movimento,
  mascote,
  servicoExterno = null,
}: {
  readonly movimento: boolean
  readonly mascote: boolean
  readonly servicoExterno?: { readonly id: number; readonly servico: Servico } | null
}) {
  const [lendo, setLendo] = useState<Servico | null>(null)
  const [vencedora, setVencedora] = useState<Servico>('site')
  const [acao, setAcao] = useState<AcaoRede | null>(null)
  const [pedidoOperador, setPedidoOperador] = useState<PedidoOperador | null>(null)
  const [ligada, setLigada] = useState(false)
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

  const pedirOperador = useCallback((rapido: boolean, aoEncostar: () => void) => {
    setPedidoOperador({ id: ++seqOperador.current, rapido, aoEncostar })
  }, [])

  const selecionado = lendo ?? vencedora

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
        <div
          ref={gradeRef}
          className="sinapse-servicos-grade"
          data-lendo={lendo ?? 'nenhum'}
          data-vencedora={vencedora}
        >
          <div className="sinapse-rede-moldura" data-ligada={ligada ? 'true' : 'false'}>
            <div className="sinapse-rede-barra" role="group" aria-label="Testar serviços na rede neural">
              <div className="sinapse-rede-chaves">
                {SERVICOS.map((s) => (
                  <ChaveServico key={s.id} id={s.id} ativa={selecionado === s.id} aoClicar={dispararServico} />
                ))}
              </div>
              <BotaoRuido aoClicar={dispararRuido} />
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
              />
              <Operador ativo={mascote} pedido={pedidoOperador} />
            </div>
          </div>
          <div className="sinapse-servicos-lista">
            {SERVICOS.map((s) => (
              <CartaoServico
                key={s.id}
                id={s.id}
                nome={s.nome}
                vencedora={vencedora === s.id}
                aoAtivar={dispararServico}
              />
            ))}
          </div>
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
