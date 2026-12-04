'use client'

import { useEffect, useState, type MouseEvent, type PointerEvent } from 'react'
import { linkWhatsApp } from '@/lib/contato'
import { BOTAO_WHATSAPP } from '@/lib/texto'
import { useAtivo } from './ativo'
import { emitirFx } from './pixel/fx'

/** Propriedades do botão principal de abertura de conversa no WhatsApp. */
export type PropsBotaoWhatsApp = {
  readonly testid: string
  readonly className?: string
  readonly href?: string
  readonly aoMudarAtivo?: (ativo: boolean) => void
}

/** Ícone pixelado 12x12 do WhatsApp sem literais de cor (usa `currentColor` + classe CSS — G26). */
function IconeWhatsAppPixel() {
  return (
    <span className="sinapse-wa-icone" aria-hidden="true">
      <span className="sinapse-wa-onda" />
      <svg viewBox="0 0 12 12" width={18} height={18} shapeRendering="crispEdges" focusable="false">
        <rect x={3} y={1} width={6} height={1} fill="currentColor" />
        <rect x={2} y={2} width={8} height={1} fill="currentColor" />
        <rect x={1} y={3} width={10} height={5} fill="currentColor" />
        <rect x={2} y={8} width={8} height={1} fill="currentColor" />
        <rect x={3} y={9} width={6} height={1} fill="currentColor" />
        <rect x={2} y={10} width={2} height={1} fill="currentColor" />
        <rect x={1} y={11} width={2} height={1} fill="currentColor" />
        <rect x={3} y={4} width={2} height={2} className="sinapse-wa-traco" />
        <rect x={5} y={6} width={2} height={1} className="sinapse-wa-traco" />
        <rect x={7} y={6} width={2} height={2} className="sinapse-wa-traco" />
      </svg>
    </span>
  )
}

/**
 * Botão Farol WhatsApp: no estado ativo (mouse ou foco, preservando X2) acende no verde oficial
 * `--color-sinapse-whatsapp` com texto `--color-sinapse-fundo-baixo` (9,7:1 — G11), pulsa anel e 3 pontos
 * de digitação, carrega ao segurar e dispara PixelFX `selo` (`+WHATSAPP`) no clique sem nunca bloquear a navegação.
 */
export function BotaoWhatsApp({ testid, className = '', href = linkWhatsApp(), aoMudarAtivo }: PropsBotaoWhatsApp) {
  const { ativo, props } = useAtivo()
  const { onPointerLeave: sairAtivo, onBlur: desfocarAtivo, ...restoProps } = props
  const [segurando, setSegurando] = useState(false)

  const hrefSeguro = href.startsWith('https://') ? href : linkWhatsApp()

  useEffect(() => {
    aoMudarAtivo?.(ativo || segurando)
  }, [ativo, segurando, aoMudarAtivo])

  const aoPressionar = (e: PointerEvent<HTMLAnchorElement>) => {
    if (e.button === 0) setSegurando(true)
  }

  const aoSoltar = () => {
    setSegurando(false)
  }

  const aoSair = () => {
    setSegurando(false)
    sairAtivo()
  }

  const aoDesfocar = () => {
    setSegurando(false)
    desfocarAtivo()
  }

  const aoClicar = (e: MouseEvent<HTMLAnchorElement>) => {
    setSegurando(false)
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX > 0 ? e.clientX : rect.left + rect.width / 2
    const y = e.clientY > 0 ? e.clientY : rect.top + rect.height / 2
    if (x > 0 && y > 0) {
      emitirFx({ tipo: 'selo', x, y, texto: '+WHATSAPP', cor: 'whatsapp' })
    }
  }

  return (
    <a
      href={hrefSeguro}
      className={`sinapse-botao${className ? ` ${className}` : ''}`}
      data-testid={testid}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      data-carregando={segurando ? 'true' : 'false'}
      onPointerDown={aoPressionar}
      onPointerUp={aoSoltar}
      onPointerCancel={aoSoltar}
      onPointerLeave={aoSair}
      onBlur={aoDesfocar}
      onClick={aoClicar}
      {...restoProps}
    >
      <IconeWhatsAppPixel />
      <span className="sinapse-botao-texto">{BOTAO_WHATSAPP}</span>
      <span className="sinapse-wa-pontos" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="sinapse-wa-barra" aria-hidden="true" />
    </a>
  )
}
