'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { SERVICOS, type Servico } from '@/lib/oferta'
import { FRASE_GIGANTE, SERVICOS_APOIO, SERVICOS_LINHAS, SERVICOS_TITULO } from '@/lib/texto'
import { useAtivo } from './ativo'
import { Operador, type PedidoOperador } from './Operador'
import { Rede, type AcaoRede } from './Rede'
import { useProgresso, useRevelar } from './revelar'

const ROTULOS_CHAVE: Readonly<Record<Servico, string>> = {
  site: 'Site',
  sistema: 'Sistema',
  manutencao: 'Manutenção',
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
      {ROTULOS_CHAVE[id]}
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

function Servico({
  id,
  nome,
  indice,
  aoAtivar,
}: {
  id: Servico
  nome: string
  indice: number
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
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      style={{ '--i': indice } as React.CSSProperties}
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

// `mascote`: o mascote ignora a preferência de movimento reduzido; só depende da hidratação.
export function Servicos({ movimento, mascote }: { movimento: boolean; mascote: boolean }) {
  const [lendo, setLendo] = useState<Servico | null>(null)
  const [vencedora, setVencedora] = useState<Servico>('site')
  const [acao, setAcao] = useState<AcaoRede | null>(null)
  const [pedidoOperador, setPedidoOperador] = useState<PedidoOperador | null>(null)
  const [ligada, setLigada] = useState(false)
  const seqAcao = useRef(0)
  const seqOperador = useRef(0)
  const timerLigada = useRef(0)
  const palcoRef = useRef<HTMLDivElement>(null)
  const gradeRef = useRef<HTMLDivElement>(null)
  const titulo = useProgresso<HTMLHeadingElement>(movimento, 0.4)
  const [ref, visto] = useRevelar<HTMLElement>(movimento)
  const frase = useProgresso<HTMLParagraphElement>(movimento, 0.3)
  const palavras = FRASE_GIGANTE.split(' ')

  const dispararServico = useCallback((servico: Servico) => {
    setLendo(servico)
    setAcao({ id: ++seqAcao.current, tipo: 'servico', servico, origem: 'usuario' })
  }, [])

  const dispararRuido = useCallback(() => {
    setAcao({ id: ++seqAcao.current, tipo: 'ruido' })
  }, [])

  const pedirOperador = useCallback((rapido: boolean, aoEncostar: () => void) => {
    setPedidoOperador({ id: ++seqOperador.current, rapido, aoEncostar })
  }, [])

  const aoLigar = useCallback((ligadaAte: number) => {
    setLigada(true)
    window.clearTimeout(timerLigada.current)
    const restante = Math.max(0, ligadaAte - performance.now())
    timerLigada.current = window.setTimeout(() => setLigada(false), restante)
  }, [])

  useEffect(() => () => window.clearTimeout(timerLigada.current), [])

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
          {[...SERVICOS_TITULO].map((letra, i) => (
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
                aoLigar={aoLigar}
                aoSelecionarSaida={setLendo}
              />
              <Operador ativo={mascote} pedido={pedidoOperador} />
            </div>
          </div>
          <div className="sinapse-servicos-lista">
            {SERVICOS.map((s, i) => (
              <Servico key={s.id} id={s.id} nome={s.nome} indice={i} aoAtivar={dispararServico} />
            ))}
          </div>
        </div>
        <p ref={frase} className="sinapse-frase">
          {palavras.map((palavra, i) => (
            <span
              key={i}
              className="sinapse-frase-palavra"
              style={{ '--i': i, '--n': palavras.length } as React.CSSProperties}
            >
              {palavra}
              {i < palavras.length - 1 ? ' ' : ''}
            </span>
          ))}
        </p>
      </div>
    </section>
  )
}
