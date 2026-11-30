import {
  AXONIO_BOTAO,
  AXONIO_HASTE,
  AXONIO_INICIO,
  BRACO_D,
  BRACO_D_ALTO_BASE,
  BRACO_D_ALTO_PONTA_A,
  BRACO_D_ALTO_PONTA_B,
  BRACO_E,
  COPA_PONTAS,
  COPA_RAMOS,
  CORPO,
  NUCLEO,
  OLHOS,
  PE_D,
  PE_E,
  PESCOCO,
  VIEWBOX_MASCOTE,
  type Retangulo,
} from './mascote/sprite'

// Dendê: neurônio piramidal em pixel art (13 por 14 células), cor por currentColor (G26).
// Os grupos (copa, pescoço, corpo, olhos, núcleo, braços, pés e quadros alternativos de aceno e
// axônio) animam por quadros discretos em CSS (steps), sem interpolação, mantendo a exceção do X4.

/** Variante de pose do mascote Dendê, vinculada às classes `.sinapse-mascote-*` do CSS. */
export type Variante = 'passeio' | 'pousado' | 'acenando' | 'boot' | 'operador' | 'leitor'

const Retangulos = ({ lista, className }: { lista: readonly Retangulo[]; className?: string }) => (
  <>
    {lista.map(([x, y, w, h]) => (
      <rect key={`${x}-${y}-${w}-${h}`} className={className} x={x} y={y} width={w} height={h} />
    ))}
  </>
)

/**
 * Renderiza o SVG decorativo do Dendê (`aria-hidden="true"` para preservar X3).
 * Leva `data-mascote=""` para manter as poses animadas sob movimento reduzido (exceção do X4/G7)
 * e monta os grupos extras de aceno ou axônio apenas nas variantes que os utilizam.
 */
export function Mascote({ variante, className = '' }: { variante: Variante; className?: string }) {
  const classes = `sinapse-mascote sinapse-mascote-${variante}${className ? ` ${className}` : ''}`
  return (
    <svg
      className={classes}
      viewBox={VIEWBOX_MASCOTE}
      aria-hidden="true"
      focusable="false"
      shapeRendering="crispEdges"
      data-mascote=""
    >
      <g className="sinapse-mascote-pe-e" fill="currentColor">
        <Retangulos lista={PE_E} />
      </g>
      <g className="sinapse-mascote-pe-d" fill="currentColor">
        <Retangulos lista={PE_D} />
      </g>
      <g className="sinapse-mascote-braco-e" fill="currentColor">
        <Retangulos lista={BRACO_E} />
      </g>
      {variante === 'acenando' ? (
        <g className="sinapse-mascote-braco-d-alto" fill="currentColor">
          <Retangulos lista={BRACO_D_ALTO_BASE} />
          <g className="sinapse-mascote-braco-d-alto-a">
            <Retangulos lista={BRACO_D_ALTO_PONTA_A} />
          </g>
          <g className="sinapse-mascote-braco-d-alto-b">
            <Retangulos lista={BRACO_D_ALTO_PONTA_B} />
          </g>
        </g>
      ) : (
        <g className="sinapse-mascote-braco-d" fill="currentColor">
          <Retangulos lista={BRACO_D} />
        </g>
      )}
      {variante === 'operador' && (
        <g className="sinapse-mascote-axonio" fill="currentColor">
          <g className="sinapse-mascote-axonio-inicio">
            <Retangulos lista={AXONIO_INICIO} />
          </g>
          <g className="sinapse-mascote-axonio-haste">
            <Retangulos lista={AXONIO_HASTE} />
          </g>
          <g className="sinapse-mascote-axonio-botao">
            <Retangulos lista={AXONIO_BOTAO} />
          </g>
        </g>
      )}
      <g className="sinapse-mascote-corpo" fill="currentColor">
        <Retangulos lista={CORPO} />
        <g className="sinapse-mascote-olhos">
          <Retangulos lista={OLHOS} className="sinapse-mascote-olho" />
        </g>
        <g className="sinapse-mascote-nucleo">
          <Retangulos lista={NUCLEO} />
        </g>
      </g>
      <g className="sinapse-mascote-pescoco" fill="currentColor">
        <Retangulos lista={PESCOCO} />
      </g>
      <g className="sinapse-mascote-copa" fill="currentColor">
        <Retangulos lista={COPA_RAMOS} />
        <g className="sinapse-mascote-pontas">
          {COPA_PONTAS.map(([x, y, w, h], i) => (
            <rect
              key={`${x}-${y}`}
              className={`sinapse-mascote-ponta sinapse-mascote-ponta-${i + 1}`}
              x={x}
              y={y}
              width={w}
              height={h}
            />
          ))}
        </g>
      </g>
    </svg>
  )
}
