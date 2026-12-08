'use client'

import { useState, type CSSProperties, type MouseEvent } from 'react'
import {
  OPCOES_ASSUNTO_WHATSAPP,
  OPCOES_FORMATO_WHATSAPP,
  linkWhatsApp,
  montarMensagemWhatsApp,
  type AssuntoWhatsApp,
  type FormatoWhatsApp,
} from '@/lib/contato'
import {
  CONTATO_CARGA_DICA,
  CONTATO_MONTADOR_ASSUNTO,
  CONTATO_MONTADOR_FORMATO,
  CONTATO_MONTADOR_PREVIA_ROTULO,
  CONTATO_TEXTO,
  CONTATO_TITULO,
  CONTATO_XRAY_TEXTO,
  NAV,
  RODAPE_REVER_ABERTURA,
  RODAPE_TOPO,
} from '@/lib/texto'
import { useAtivo } from './ativo'
import { BotaoWhatsApp } from './BotaoWhatsApp'
import { AcenoDende } from './mascote/AcenoDende'
import { emitirFx } from './pixel/fx'
import { useRevelar } from './revelar'

/** "C ON TATO": três pedaços que chegam em tempos diferentes, como o "C ON NECT" do modelo. */
const PEDACOS = [CONTATO_TITULO.slice(0, 1), CONTATO_TITULO.slice(1, 3), CONTATO_TITULO.slice(3)]

function LinkRodape({ href, rotulo }: { readonly href: string; readonly rotulo: string }) {
  const { ativo, props } = useAtivo()
  return (
    <a href={href} className="sinapse-rodape-link" data-efeito="" data-ativo={ativo ? 'true' : 'false'} {...props}>
      <span className="sinapse-nav-pixel" aria-hidden="true" />
      {rotulo}
    </a>
  )
}

function BotaoReverAbertura({ aoClicar }: { readonly aoClicar: () => void }) {
  const { ativo, props } = useAtivo()
  return (
    <button
      type="button"
      className="sinapse-rodape-link sinapse-rodape-botao"
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoClicar}
      {...props}
    >
      <span className="sinapse-nav-pixel" aria-hidden="true" />
      {RODAPE_REVER_ABERTURA}
    </button>
  )
}

function ChipMontador({
  rotulo,
  selecionado,
  grupo,
  valor,
  movimento,
  aoClicarChip,
}: {
  readonly rotulo: string
  readonly selecionado: boolean
  readonly grupo: 'assunto' | 'formato'
  readonly valor: string
  readonly movimento: boolean
  readonly aoClicarChip: () => void
}) {
  const { ativo, props } = useAtivo()

  const aoClicar = (e: MouseEvent<HTMLButtonElement>) => {
    aoClicarChip()
    if (!movimento) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX > 0 ? e.clientX : rect.left + rect.width / 2
    const y = e.clientY > 0 ? e.clientY : rect.top + rect.height / 2
    if (x > 0 && y > 0) emitirFx({ tipo: 'ondas', x, y, cor: 'whatsapp' })
  }

  return (
    <button
      type="button"
      className="sinapse-montador-chip"
      data-grupo={grupo}
      data-valor={valor}
      aria-pressed={selecionado}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      onClick={aoClicar}
      {...props}
    >
      <span className="sinapse-montador-chip-ponto" aria-hidden="true" />
      {rotulo}
    </button>
  )
}

/**
 * Fora de `main`. A assinatura, logo abaixo, já leva o nome, então o rodapé traz a navegação do cabeçalho,
 * o botão de replay da abertura e a volta ao topo.
 */
export function Rodape({ aoReverAbertura }: { readonly aoReverAbertura?: () => void }) {
  return (
    <footer className="sinapse-rodape">
      <nav className="sinapse-rodape-nav" aria-label="Seções, no rodapé">
        {NAV.map((item) => (
          <LinkRodape key={item.href} {...item} />
        ))}
      </nav>
      <div className="sinapse-rodape-acoes">
        <BotaoReverAbertura aoClicar={() => aoReverAbertura?.()} />
        <LinkRodape href="#topo" rotulo={RODAPE_TOPO} />
      </div>
    </footer>
  )
}

/**
 * Seção de Contato (`#contato`): título em pedaços acompanhado do Dendê Acenando 32-bit,
 * Montador em 2 toques iniciando em `site` + `qualquer` (garantindo `linkWhatsApp()` idêntico
 * no carregamento inicial para G4 e texto idêntico no SSR para X3), sincronizado com os cartões
 * de Serviços via `assunto`/`aoMudarAssunto`, prévia ao vivo em `aria-live`, botão Farol WhatsApp
 * e selo condicional do Modo Raio-X.
 */
export function Contato({
  movimento,
  raioX = false,
  assunto: assuntoControlado,
  pulsoAssuntoExterno = 0,
  aoMudarAssunto,
}: {
  readonly movimento: boolean
  readonly raioX?: boolean
  readonly assunto?: AssuntoWhatsApp
  readonly pulsoAssuntoExterno?: number
  readonly aoMudarAssunto?: (assunto: AssuntoWhatsApp) => void
}) {
  const [ref, visto] = useRevelar<HTMLElement>(movimento)
  const [assuntoLocal, setAssuntoLocal] = useState<AssuntoWhatsApp>('site')
  const [formato, setFormato] = useState<FormatoWhatsApp>('qualquer')
  const [botaoAtivo, setBotaoAtivo] = useState(false)
  const [pulsoLocal, setPulsoLocal] = useState(0)

  const assunto = assuntoControlado ?? assuntoLocal
  const pulsoDende = pulsoLocal + pulsoAssuntoExterno
  const mensagem = montarMensagemWhatsApp(assunto, formato)
  const hrefWhatsApp = linkWhatsApp(mensagem)

  const escolherAssunto = (proximo: AssuntoWhatsApp) => {
    if (aoMudarAssunto) {
      aoMudarAssunto(proximo)
    } else {
      setAssuntoLocal(proximo)
      setPulsoLocal((n) => n + 1)
    }
  }

  const escolherFormato = (proximo: FormatoWhatsApp) => {
    setFormato(proximo)
    setPulsoLocal((n) => n + 1)
  }

  return (
    <section
      ref={ref}
      id="contato"
      className="sinapse-secao sinapse-contato"
      aria-labelledby="sinapse-contato-titulo"
      data-visto={visto ? 'true' : 'false'}
    >
      <div className="sinapse-conteudo">
        <div className="sinapse-contato-topo">
          <h2 id="sinapse-contato-titulo" className="sinapse-titulo-gigante sinapse-contato-titulo">
            {PEDACOS.map((pedaco, i) => (
              <span key={pedaco} className="sinapse-pedaco" style={{ '--i': i } as CSSProperties}>
                {pedaco}
              </span>
            ))}
          </h2>
          <AcenoDende movimento={movimento} botaoAtivo={botaoAtivo} pulsoExterno={pulsoDende} />
        </div>

        <p className="sinapse-contato-texto">{CONTATO_TEXTO}</p>
        {raioX && <p className="sinapse-xray-chip">{CONTATO_XRAY_TEXTO}</p>}

        <div className="sinapse-montador">
          <div className="sinapse-montador-bloco">
            <p id="sinapse-montador-assunto-rotulo" className="sinapse-montador-rotulo">
              {CONTATO_MONTADOR_ASSUNTO}
            </p>
            <div className="sinapse-montador-chips" role="group" aria-labelledby="sinapse-montador-assunto-rotulo">
              {OPCOES_ASSUNTO_WHATSAPP.map((opcao) => (
                <ChipMontador
                  key={opcao.id}
                  grupo="assunto"
                  valor={opcao.id}
                  rotulo={opcao.rotulo}
                  selecionado={assunto === opcao.id}
                  movimento={movimento}
                  aoClicarChip={() => escolherAssunto(opcao.id)}
                />
              ))}
            </div>
          </div>

          <div className="sinapse-montador-bloco">
            <p id="sinapse-montador-formato-rotulo" className="sinapse-montador-rotulo">
              {CONTATO_MONTADOR_FORMATO}
            </p>
            <div className="sinapse-montador-chips" role="group" aria-labelledby="sinapse-montador-formato-rotulo">
              {OPCOES_FORMATO_WHATSAPP.map((opcao) => (
                <ChipMontador
                  key={opcao.id}
                  grupo="formato"
                  valor={opcao.id}
                  rotulo={opcao.rotulo}
                  selecionado={formato === opcao.id}
                  movimento={movimento}
                  aoClicarChip={() => escolherFormato(opcao.id)}
                />
              ))}
            </div>
          </div>

          <div className="sinapse-montador-previa">
            <span className="sinapse-montador-previa-rotulo">{CONTATO_MONTADOR_PREVIA_ROTULO}</span>
            <p className="sinapse-montador-mensagem" role="status" aria-live="polite">
              {mensagem}
            </p>
          </div>
        </div>

        <div className="sinapse-contato-cta">
          <BotaoWhatsApp
            testid="whatsapp-final"
            className="sinapse-botao-grande"
            href={hrefWhatsApp}
            aoMudarAtivo={setBotaoAtivo}
          />
          <p className="sinapse-contato-dica">{CONTATO_CARGA_DICA}</p>
        </div>
      </div>
    </section>
  )
}
