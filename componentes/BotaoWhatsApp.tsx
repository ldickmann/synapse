'use client'

import { useEffect } from 'react'
import { linkWhatsApp } from '@/lib/contato'
import { BOTAO_WHATSAPP } from '@/lib/texto'
import { useAtivo } from './ativo'

/** Propriedades do botão principal de abertura de conversa no WhatsApp. */
export type PropsBotaoWhatsApp = {
  readonly testid: string
  readonly className?: string
  readonly href?: string
  readonly aoMudarAtivo?: (ativo: boolean) => void
}

/** Botão de contato: ao ficar ativo (mouse ou foco), os bits do canto aparecem e o botão afunda em degrau. */
export function BotaoWhatsApp({ testid, className = '', href = linkWhatsApp(), aoMudarAtivo }: PropsBotaoWhatsApp) {
  const { ativo, props } = useAtivo()

  useEffect(() => {
    aoMudarAtivo?.(ativo)
  }, [ativo, aoMudarAtivo])

  return (
    <a
      href={href}
      className={`sinapse-botao ${className}`}
      data-testid={testid}
      data-efeito=""
      data-ativo={ativo ? 'true' : 'false'}
      {...props}
    >
      <span className="sinapse-botao-texto">{BOTAO_WHATSAPP}</span>
      <span className="sinapse-botao-bits" aria-hidden="true" />
    </a>
  )
}
