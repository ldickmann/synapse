// Renderização pura 32-bit dos 6 PixelFX semânticos e das brasas do Hero em QuadroDual.
// Separado de CamadaFx.tsx para manter o componente leve e viabilizar testes unitários puros.

import {
  aleatorioSemente,
  desenharLinha,
  MATRIZ_BAYER_4,
  porPixel,
  somarBrilho,
  somarLuz,
  type QuadroDual,
} from './buffer'
import type { CorTokenFx, EventoFx, TextoSeloFx } from './fx'
import { misturarRgb, sombrearRgb, type PaletaPixel, type Rgb } from './paleta'

/** Instância ativa na fila de efeitos da `CamadaFx`, com tempo inicial, duração e semente estável. */
export type InstanciaFx = {
  readonly evento: EventoFx
  readonly inicioMs: number
  readonly duracaoMs: number
  readonly semente: number
}

const DURACAO_POR_TIPO: Readonly<Record<EventoFx['tipo'], number>> = {
  mira: 380,
  ondas: 480,
  feixe: 440,
  pcb: 500,
  selo: 800,
  ignicao: 460,
  brasas: 580,
}

// Fonte pixelada 3x5 (apenas '.' e '#' para evitar qualquer colisão com regex hex do G26).
const GLIFOS_3X5: Readonly<Record<string, readonly [string, string, string, string, string]>> = {
  '+': ['...', '.#.', '###', '.#.', '...'],
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'],
}

const VIZINHOS_CONTORNO: readonly (readonly [number, number])[] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
]

function resolverCor(paleta: PaletaPixel, cor: CorTokenFx | undefined, padrao: CorTokenFx): Rgb {
  return paleta.rgb[cor ?? padrao]
}

function bayerPassa(x: number, y: number, intensidade: number): boolean {
  const lin = MATRIZ_BAYER_4[((y % 4) + 4) % 4]
  const limiar = lin ? (lin[((x % 4) + 4) % 4] ?? 0) : 0
  return intensidade * 16 > limiar
}

/** Cria uma `InstanciaFx` com duração semântica padrão e semente determinística. */
export function criarInstanciaFx(evento: EventoFx, agoraMs: number, sequencia: number): InstanciaFx {
  return {
    evento,
    inicioMs: Number.isFinite(agoraMs) ? agoraMs : 0,
    duracaoMs: DURACAO_POR_TIPO[evento.tipo],
    semente: Math.imul(sequencia + 1, 2654435761) >>> 0,
  }
}

function desenharMira(
  f: QuadroDual,
  evento: Extract<EventoFx, { tipo: 'mira' }>,
  p: number,
  escala: number,
  paleta: PaletaPixel,
): void {
  const cor = resolverCor(paleta, evento.cor, 'dourado')
  const corClara = misturarRgb(cor, paleta.estrela, p < 0.35 ? 0.85 : 0.4)
  const corSombra = sombrearRgb(cor, 0.58)
  const queda = Math.max(0, 1 - p)
  const recuo = Math.round((1 - Math.min(1, p * 2.5)) * 7)

  const x0 = Math.max(1, Math.round(evento.rect.left / escala) - 3 - recuo)
  const y0 = Math.max(1, Math.round(evento.rect.top / escala) - 3 - recuo)
  const x1 = Math.min(f.w - 2, Math.round((evento.rect.left + evento.rect.width) / escala) + 3 + recuo)
  const y1 = Math.min(f.h - 2, Math.round((evento.rect.top + evento.rect.height) / escala) + 3 + recuo)
  const haste = Math.max(5, Math.min(11, Math.floor((x1 - x0) / 4)))

  const cantos: readonly (readonly [number, number, number, number])[] = [
    [x0, y0, 1, 1],
    [x1, y0, -1, 1],
    [x0, y1, 1, -1],
    [x1, y1, -1, -1],
  ]

  for (const [cx, cy, dx, dy] of cantos) {
    for (let k = 0; k < haste; k++) {
      const px = cx + dx * k
      const py = cy + dy * k
      const tom = k <= 2 ? corClara : cor
      if (bayerPassa(px, cy, queda * 1.18)) {
        porPixel(f, px, cy, tom)
        somarLuz(f, px, cy, cor, 0.52 * queda)
      }
      if (k > 0 && k < haste - 1 && bayerPassa(px, cy + dy, queda * 0.7)) {
        porPixel(f, px, cy + dy, corSombra, 165)
      }
      if (k > 0 && bayerPassa(cx, py, queda * 1.18)) {
        porPixel(f, cx, py, tom)
        somarLuz(f, cx, py, cor, 0.52 * queda)
      }
      if (k > 1 && k < haste - 1 && bayerPassa(cx + dx, py, queda * 0.7)) {
        porPixel(f, cx + dx, py, corSombra, 165)
      }
    }
    // Ponto luminoso no vértice de cada colchete.
    porPixel(f, cx, cy, paleta.estrela)
    somarBrilho(f, cx, cy, 3.2, cor, 0.48 * queda)
  }

  // Marcadores sutis no ponto médio das bordas quando a mira trava no foco.
  if (p >= 0.22 && p <= 0.78) {
    const mx = Math.floor((x0 + x1) / 2)
    const my = Math.floor((y0 + y1) / 2)
    const pulso = Math.sin(((p - 0.22) / 0.56) * Math.PI)
    for (const [tx, ty] of [
      [mx, y0],
      [mx, y1],
      [x0, my],
      [x1, my],
    ] as const) {
      porPixel(f, tx, ty, paleta.estrela)
      somarLuz(f, tx, ty, cor, 0.65 * pulso)
    }
  }
}

function desenharOndas(
  f: QuadroDual,
  evento: Extract<EventoFx, { tipo: 'ondas' }>,
  p: number,
  escala: number,
  paleta: PaletaPixel,
): void {
  const cor = resolverCor(paleta, evento.cor, 'azul')
  const corBorda = misturarRgb(cor, paleta.estrela, 0.6)
  const corSuave = misturarRgb(cor, paleta.fundoAlto, 0.35)
  const cx = evento.x / escala
  const cy = evento.y / escala

  // Pulso inicial suave no ponto do clique.
  if (p < 0.28) {
    const pulso = 1 - p / 0.28
    somarBrilho(f, cx, cy, 4.5, cor, 0.55 * pulso)
    porPixel(f, Math.round(cx), Math.round(cy), paleta.estrela)
  }

  for (let anel = 0; anel < 2; anel++) {
    const atraso = anel * 0.2
    if (p <= atraso) continue
    const local = Math.min(1, (p - atraso) / (1 - atraso))
    const curva = 1 - (1 - local) * (1 - local)
    const rx = 4 + curva * 32
    const ry = rx * 0.46
    const queda = (1 - local) * (anel === 0 ? 1 : 0.74)
    const amostras = Math.max(24, Math.round(rx * 6))
    const corCrista = local < 0.3 ? corBorda : cor

    for (let i = 0; i < amostras; i++) {
      const ang = (i / amostras) * Math.PI * 2
      const cosA = Math.cos(ang)
      const senA = Math.sin(ang)
      const px = Math.round(cx + cosA * rx)
      const py = Math.round(cy + senA * ry)
      if (bayerPassa(px, py, queda * 1.15)) {
        porPixel(f, px, py, corCrista)
        somarLuz(f, px, py, cor, 0.48 * queda)
      }
      // Cauda interna suave (1,5 px para dentro) criando volume 32-bit no anel.
      const ix = Math.round(cx + cosA * Math.max(1, rx - 1.6))
      const iy = Math.round(cy + senA * Math.max(1, ry - 0.8))
      if (bayerPassa(ix, iy, queda * 0.65)) {
        porPixel(f, ix, iy, corSuave, Math.round(165 * queda))
        somarLuz(f, ix, iy, cor, 0.24 * queda)
      }
    }
  }
}

function desenharFeixe(
  f: QuadroDual,
  evento: Extract<EventoFx, { tipo: 'feixe' }>,
  p: number,
  escala: number,
  paleta: PaletaPixel,
): void {
  const cor = resolverCor(paleta, evento.cor, 'acento')
  const corClara = misturarRgb(cor, paleta.estrela, 0.58)
  const corBorda = misturarRgb(cor, paleta.fundoAlto, 0.42)
  const queda = 1 - p
  const x0 = Math.round(evento.rect.left / escala)
  const y0 = Math.round(evento.rect.top / escala)
  const w = Math.max(6, Math.round(evento.rect.width / escala))
  const h = Math.max(10, Math.round(evento.rect.height / escala))
  const cx = x0 + Math.floor(w / 2)
  const alcanceY = Math.round(h * Math.min(1, p * 1.48))

  for (let dy = 0; dy <= alcanceY; dy++) {
    const py = y0 + dy
    const fatorY = 1 - dy / Math.max(1, h)
    const faixa = Math.max(2, Math.round(w * 0.48 * (1 - p * 0.42)))
    for (let ox = -faixa; ox <= faixa; ox++) {
      const px = cx + ox
      const centro = 1 - Math.abs(ox) / Math.max(1, faixa)
      const intensidade = queda * (0.22 + centro * 0.78) * (0.55 + fatorY * 0.45)
      if (!bayerPassa(px, py, intensidade)) continue
      const tom = centro > 0.82 && p < 0.55 ? paleta.estrela : centro > 0.48 ? corClara : centro > 0.22 ? cor : corBorda
      porPixel(f, px, py, tom)
      somarLuz(f, px, py, cor, 0.36 * intensidade)
    }
  }

  // Barra de varredura luminosa na linha de abertura + frente de onda descendente.
  desenharLinha(f, x0, y0, x0 + w, y0, paleta.estrela, cor, 0.68 * queda)
  const yFrente = y0 + alcanceY
  if (alcanceY > 2 && p < 0.78) {
    desenharLinha(
      f,
      cx - Math.floor(w * 0.36),
      yFrente,
      cx + Math.floor(w * 0.36),
      yFrente,
      corClara,
      cor,
      0.45 * queda,
    )
  }
}

function desenharPcb(
  f: QuadroDual,
  evento: Extract<EventoFx, { tipo: 'pcb' }>,
  p: number,
  escala: number,
  paleta: PaletaPixel,
  semente: number,
): void {
  const cor = resolverCor(paleta, evento.cor, 'azul')
  const corClara = misturarRgb(cor, paleta.estrela, 0.55)
  const rng = aleatorioSemente(semente)
  const ox = Math.round(evento.x / escala)
  const oy = Math.round(evento.y / escala)
  const queda = 1 - p

  // Via central de solda (3x3) com núcleo brilhante.
  somarBrilho(f, ox, oy, 4.5, cor, 0.78 * queda)
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      porPixel(f, ox + dx, oy + dy, dx === 0 && dy === 0 ? paleta.estrela : corClara)
    }
  }

  const dirs: readonly (readonly [number, number])[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]

  for (const [dx, dy] of dirs) {
    const seg1 = 6 + Math.floor(rng() * 12)
    const dobra = rng() < 0.5 ? 1 : -1
    const seg2 = 6 + Math.floor(rng() * 14)
    const total = seg1 + seg2
    const avancado = Math.max(1, Math.round(total * Math.min(1, p * 1.38)))
    const p1 = Math.min(seg1, avancado)
    const mx = ox + dx * p1
    const my = oy + dy * p1

    desenharLinha(f, ox, oy, mx, my, cor, cor, 0.38 * queda)
    let fimX = mx
    let fimY = my
    if (avancado > seg1) {
      // Nó brilhante no cotovelo de 90 graus.
      porPixel(f, mx, my, paleta.estrela)
      somarBrilho(f, mx, my, 2.2, cor, 0.55 * queda)

      const p2 = avancado - seg1
      const dx2 = dy === 0 ? 0 : dobra
      const dy2 = dx === 0 ? 0 : dobra
      fimX = mx + dx2 * p2
      fimY = my + dy2 * p2
      desenharLinha(f, mx, my, fimX, fimY, corClara, cor, 0.42 * queda)
    }
    // Terminal luminoso na ponta do sinal elétrico.
    porPixel(f, fimX, fimY, paleta.estrela)
    somarBrilho(f, fimX, fimY, 3, cor, 0.7 * queda)
  }
}

function desenharTextoPixel(
  f: QuadroDual,
  texto: TextoSeloFx,
  xInicio: number,
  yInicio: number,
  corTexto: Rgb,
  corContorno: Rgb,
  corLuz: Rgb,
  forca: number,
): void {
  // Passada 1: contorno nítido completo de 1 px (8 vizinhos) para contraste sobre qualquer fundo.
  let cursor = xInicio
  for (let idx = 0; idx < texto.length; idx++) {
    const ch = texto[idx] ?? ''
    const glifo = GLIFOS_3X5[ch]
    if (!glifo) {
      cursor += 3
      continue
    }
    for (let gy = 0; gy < glifo.length; gy++) {
      const linha = glifo[gy] ?? ''
      for (let gx = 0; gx < linha.length; gx++) {
        if (linha[gx] !== '#') continue
        const px = cursor + gx
        const py = yInicio + gy
        for (const [dx, dy] of VIZINHOS_CONTORNO) {
          porPixel(f, px + dx, py + dy, corContorno)
        }
      }
    }
    cursor += 4
  }

  // Passada 2: preenchimento luminoso do glifo com leve gradiente vertical 32-bit.
  const corTopo = misturarRgb(corTexto, corLuz, 0.35)
  cursor = xInicio
  for (let idx = 0; idx < texto.length; idx++) {
    const ch = texto[idx] ?? ''
    const glifo = GLIFOS_3X5[ch]
    if (!glifo) {
      cursor += 3
      continue
    }
    for (let gy = 0; gy < glifo.length; gy++) {
      const linha = glifo[gy] ?? ''
      const tom = gy <= 1 ? corTopo : corTexto
      for (let gx = 0; gx < linha.length; gx++) {
        if (linha[gx] !== '#') continue
        const px = cursor + gx
        const py = yInicio + gy
        porPixel(f, px, py, tom)
        somarLuz(f, px, py, corLuz, forca)
      }
    }
    cursor += 4
  }
}

function desenharSelo(
  f: QuadroDual,
  evento: Extract<EventoFx, { tipo: 'selo' }>,
  p: number,
  escala: number,
  paleta: PaletaPixel,
  semente: number,
): void {
  const cor = resolverCor(paleta, evento.cor, 'whatsapp')
  const rng = aleatorioSemente(semente)
  const cx = Math.round(evento.x / escala)
  const cy = Math.round(evento.y / escala)
  const queda = 1 - p

  // Estalo radial 32-bit em duas camadas (centelhas + rastro).
  if (p < 0.58) {
    const estalo = p / 0.58
    const curva = 1 - (1 - estalo) * (1 - estalo)
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + rng() * 0.35
      const alcance = 11 + rng() * 10
      const dist = 3 + curva * alcance
      const px = Math.round(cx + Math.cos(ang) * dist)
      const py = Math.round(cy + Math.sin(ang) * dist)
      const tx = Math.round(cx + Math.cos(ang) * Math.max(1, dist - 2))
      const ty = Math.round(cy + Math.sin(ang) * Math.max(1, dist - 2))
      const forca = 0.72 * (1 - estalo)
      porPixel(f, px, py, i % 2 === 0 ? paleta.estrela : cor)
      somarLuz(f, px, py, cor, forca)
      somarLuz(f, tx, ty, cor, forca * 0.45)
    }
  }

  // Selo flutuante com contorno nítido e subida desacelerada.
  const larguraTexto = evento.texto.length * 4 - 1
  const tx = Math.max(3, Math.min(f.w - larguraTexto - 4, cx - Math.floor(larguraTexto / 2)))
  const subida = 1 - (1 - p) * (1 - p)
  const ty = Math.max(3, Math.round(cy - 9 - subida * 20))
  const corTexto = p < 0.18 ? paleta.estrela : misturarRgb(cor, paleta.estrela, 0.22)
  if (queda > 0.1) {
    desenharTextoPixel(f, evento.texto, tx, ty, corTexto, paleta.fundoBaixo, cor, 0.52 * queda)
  }
}

function desenharIgnicao(
  f: QuadroDual,
  evento: Extract<EventoFx, { tipo: 'ignicao' }>,
  p: number,
  escala: number,
  paleta: PaletaPixel,
): void {
  const cor = resolverCor(paleta, evento.cor, 'dourado')
  const corMeio = misturarRgb(cor, paleta.estrela, 0.5)
  const queda = 1 - p
  const y = Math.max(2, Math.min(f.h - 3, Math.round(evento.y / escala)))
  const centro = Math.floor(f.w / 2)
  const curva = 1 - (1 - Math.min(1, p * 1.28)) * (1 - Math.min(1, p * 1.28))
  const alcance = Math.round(centro * curva)

  for (let x = centro - alcance; x <= centro + alcance; x++) {
    const distBorda = Math.abs(Math.abs(x - centro) - alcance)
    const cabeca = distBorda <= 3
    const cauda = distBorda <= 12
    if (!cabeca && !bayerPassa(x, y, queda * (cauda ? 1.25 : 0.92))) continue

    const tom = cabeca ? paleta.estrela : cauda ? corMeio : cor
    porPixel(f, x, y, tom)
    somarLuz(f, x, y, cor, (cabeca ? 0.9 : 0.65) * queda)
    somarLuz(f, x, y - 1, cor, (cabeca ? 0.55 : 0.32) * queda)
    somarLuz(f, x, y + 1, cor, (cabeca ? 0.55 : 0.32) * queda)
    if (cabeca) {
      somarLuz(f, x, y - 2, cor, 0.22 * queda)
      somarLuz(f, x, y + 2, cor, 0.22 * queda)
    }
  }
  // Brilho de ponta nas duas frentes que abrem para fora.
  somarBrilho(f, centro - alcance, y, 3.2, paleta.estrela, 0.55 * queda)
  somarBrilho(f, centro + alcance, y, 3.2, paleta.estrela, 0.55 * queda)
}

function desenharBrasas(
  f: QuadroDual,
  evento: Extract<EventoFx, { tipo: 'brasas' }>,
  p: number,
  escala: number,
  paleta: PaletaPixel,
  semente: number,
): void {
  const cor = resolverCor(paleta, evento.cor, 'acento')
  const rng = aleatorioSemente(semente)
  const x0 = evento.rect.left / escala
  const y0 = evento.rect.top / escala
  const w = Math.max(6, evento.rect.width / escala)
  const h = Math.max(6, evento.rect.height / escala)

  for (let i = 0; i < 26; i++) {
    const bx = x0 + rng() * w
    const by = y0 + rng() * h
    const vx = (rng() - 0.5) * 22
    const vy = -(10 + rng() * 22)
    const atraso = rng() * 0.22
    if (p <= atraso) continue

    const local = Math.min(1, (p - atraso) / (1 - atraso))
    const prev = Math.max(0, local - 0.08)
    const px = Math.round(bx + vx * local)
    const py = Math.round(by + vy * local + local * local * 6)
    const tx = Math.round(bx + vx * prev)
    const ty = Math.round(by + vy * prev + prev * prev * 6)
    const vida = 1 - local
    const tom =
      local < 0.22
        ? paleta.estrela
        : local < 0.52
          ? paleta.dourado
          : local < 0.8
            ? cor
            : misturarRgb(cor, paleta.brasa, 0.65)

    // Rastro quente atrás de cada brasa em movimento.
    porPixel(f, tx, ty, misturarRgb(tom, paleta.brasa, 0.5), Math.round(180 * vida))
    somarLuz(f, tx, ty, cor, 0.32 * vida)
    porPixel(f, px, py, tom)
    somarLuz(f, px, py, cor, 0.7 * vida)
    if (local < 0.4) {
      somarBrilho(f, px, py, 2.2, paleta.dourado, 0.35 * vida)
    }
  }
}

/**
 * Desenha uma instância ativa de PixelFX 32-bit no `QuadroDual` no instante `agoraMs`.
 * Retorna `true` enquanto o efeito ainda estiver ativo e `false` ao encerrar.
 */
export function desenharInstanciaFx(
  f: QuadroDual,
  instancia: InstanciaFx,
  agoraMs: number,
  escala: number,
  paleta: PaletaPixel,
): boolean {
  const escalaSegura = Number.isFinite(escala) && escala > 0 ? escala : 1
  const decorrido = agoraMs - instancia.inicioMs
  if (!Number.isFinite(decorrido) || decorrido < 0) return true
  if (decorrido >= instancia.duracaoMs) return false

  const p = decorrido / instancia.duracaoMs
  const { evento, semente } = instancia

  switch (evento.tipo) {
    case 'mira':
      desenharMira(f, evento, p, escalaSegura, paleta)
      break
    case 'ondas':
      desenharOndas(f, evento, p, escalaSegura, paleta)
      break
    case 'feixe':
      desenharFeixe(f, evento, p, escalaSegura, paleta)
      break
    case 'pcb':
      desenharPcb(f, evento, p, escalaSegura, paleta, semente)
      break
    case 'selo':
      desenharSelo(f, evento, p, escalaSegura, paleta, semente)
      break
    case 'ignicao':
      desenharIgnicao(f, evento, p, escalaSegura, paleta)
      break
    case 'brasas':
      desenharBrasas(f, evento, p, escalaSegura, paleta, semente)
      break
  }

  return true
}
