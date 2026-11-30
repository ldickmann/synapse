import type { CSSProperties } from 'react'
import { BOOT_TEXTO } from '@/lib/texto'
import { Mascote } from './Mascote'

const BITS = ['0110', '1001', '0011', '1100', '0101', '1010', '1111', '0001'] as const

/**
 * Sequência inicial de carregamento em CSS puro: entra no HTML estático, roda uma vez com
 * `fill: forwards` e se oculta sem depender de JavaScript.
 * Em `prefers-reduced-motion: reduce`, `.sinapse-boot` recebe `display: none` no CSS (X4).
 * Mantém `aria-hidden="true"` para não entrar na paridade de texto do `main` (X3).
 */
export function Carregamento() {
  return (
    <div className="sinapse-boot" aria-hidden="true">
      <div className="sinapse-boot-centro">
        <Mascote variante="boot" />
        <div className="sinapse-boot-barra">
          {BITS.map((grupo, i) => (
            <span key={grupo} className="sinapse-boot-bit" style={{ '--i': i } as CSSProperties}>
              {grupo}
            </span>
          ))}
        </div>
        <span className="sinapse-boot-texto">{BOOT_TEXTO}</span>
      </div>
    </div>
  )
}
