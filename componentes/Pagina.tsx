'use client'

import { startTransition, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { prefereMovimentoReduzido } from '@/lib/capacidades'
import type { AssuntoWhatsApp } from '@/lib/contato'
import type { Servico } from '@/lib/oferta'
import { PULAR_CONTEUDO } from '@/lib/texto'
import { Cabecalho } from './Cabecalho'
import { Carregamento } from './Carregamento'
import { Contato, Rodape } from './Contato'
import { Fundo } from './Fundo'
import { Hero } from './Hero'
import { Perguntas } from './Perguntas'
import { CamadaFx } from './pixel/CamadaFx'
import { Servicos } from './Servicos'
import { Sobre } from './Sobre'
import { Trabalhos } from './Trabalhos'

/** Pedido externo para pré-selecionar e disparar um serviço específico na rede neural. */
export type PedidoServicoExterno = {
  readonly id: number
  readonly servico: Servico
}

function assinarMovimento(aoMudar: () => void): () => void {
  const consulta = window.matchMedia('(prefers-reduced-motion: reduce)')
  consulta.addEventListener('change', aoMudar)
  return () => consulta.removeEventListener('change', aoMudar)
}

/**
 * Invólucro da página, dono de `data-motion` ("normal" ou "reduzido"), `data-pronto`
 * (true depois da hidratação, quando o canvas das sinapses e os efeitos por JavaScript entram)
 * e dos estados compartilhados (`raioX`, `aberturaSeq`, `servicoExterno`).
 * O HTML do servidor já tem o texto inteiro e o quadriculado em CSS (X3, X4).
 * A `assinatura` chega renderizada de app/page.tsx, de servidor, para não entrar no JS do cliente.
 */
export function Pagina({ assinatura }: { readonly assinatura: ReactNode }) {
  const [pronto, setPronto] = useState(false)
  const reduzido = useSyncExternalStore(assinarMovimento, prefereMovimentoReduzido, () => false)
  const [pausadoManual, setPausadoManual] = useState(false)
  const animacoesPausadas = reduzido || pausadoManual
  const movimento = pronto && !animacoesPausadas

  // Ativa os efeitos de cliente em transição concorrente no primeiro frame pós-hidratação,
  // evitando um re-render síncrono bloqueante de toda a página no boot mobile (TBT).
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      startTransition(() => {
        setPronto(true)
      })
    })
    return () => cancelAnimationFrame(rafId)
  }, [])
  const [raioX, setRaioX] = useState(false)
  const [aberturaSeq, setAberturaSeq] = useState(0)
  const [secaoAtiva, setSecaoAtiva] = useState('topo')
  const [servicoExterno, setServicoExterno] = useState<PedidoServicoExterno | null>(null)
  const [assuntoContato, setAssuntoContato] = useState<AssuntoWhatsApp>('site')
  const [pulsoContato, setPulsoContato] = useState(0)
  const seqServicoRef = useRef(0)

  const alternarRaioX = useCallback(() => {
    setRaioX((atual) => !atual)
  }, [])

  const alternarAnimacoes = useCallback(() => {
    if (!reduzido) setPausadoManual((atual) => !atual)
  }, [reduzido])

  const selecionarServicoExterno = useCallback((servico: Servico) => {
    setServicoExterno({ id: ++seqServicoRef.current, servico })
  }, [])

  const escolherAssuntoContato = useCallback((assunto: AssuntoWhatsApp) => {
    setAssuntoContato(assunto)
    setPulsoContato((n) => n + 1)
  }, [])

  return (
    <div
      className="sinapse-invol"
      data-motion={animacoesPausadas ? 'reduzido' : 'normal'}
      data-pausado={animacoesPausadas ? 'true' : 'false'}
      data-pronto={pronto ? 'true' : 'false'}
      data-xray={raioX ? 'true' : 'false'}
      data-abertura-seq={aberturaSeq}
      data-servico-externo={servicoExterno?.servico}
    >
      <Carregamento ativo={movimento} sequenciaReplay={aberturaSeq} />
      <Fundo ativo={movimento} />
      <CamadaFx ativo={movimento} />
      <a href="#conteudo-principal" className="sinapse-pular-conteudo">
        {PULAR_CONTEUDO}
      </a>
      <Cabecalho movimento={movimento} secaoAtiva={secaoAtiva} aoMudarSecao={setSecaoAtiva} />
      <main id="conteudo-principal" tabIndex={-1}>
        <Hero
          movimento={movimento}
          raioX={raioX}
          animacoesPausadas={animacoesPausadas}
          aoSelecionarServico={selecionarServicoExterno}
          aoAlternarAnimacoes={alternarAnimacoes}
        />
        <Servicos
          movimento={movimento}
          mascote={pronto}
          raioX={raioX}
          servicoExterno={servicoExterno}
          aoEscolherContato={escolherAssuntoContato}
        />
        <Trabalhos movimento={movimento} raioX={raioX} />
        <Sobre movimento={movimento} raioX={raioX} aoAlternarRaioX={alternarRaioX} />
        <Perguntas movimento={movimento} raioX={raioX} />
        <Contato
          movimento={movimento}
          raioX={raioX}
          assunto={assuntoContato}
          pulsoAssuntoExterno={pulsoContato}
          aoMudarAssunto={escolherAssuntoContato}
        />
      </main>
      <Rodape
        aoReverAbertura={() => {
          if (!animacoesPausadas) setAberturaSeq((n) => n + 1)
        }}
      />
      <div className="sinapse-assinatura">{assinatura}</div>
    </div>
  )
}
