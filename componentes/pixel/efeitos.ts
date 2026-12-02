// Renderização pura dos 6 PixelFX semânticos e das brasas do Hero em QuadroDual.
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
import { misturarRgb, type PaletaPixel, type Rgb } from './paleta'

/** Instância ativa na fila de efeitos da `CamadaFx`, com tempo inicial, duração e semente estável. */
export type InstanciaFx = {
  readonly evento: EventoFx
  readonly inicioMs: number
  readonly duracaoMs: number
  readonly semente: number
}

const DURACAO_POR_TIPO: Readonly<Record<EventoFx['tipo'], number>> = {
  mira: 360,
  ondas: 460,
  feixe: 420,
  pcb: 480,
  selo: 780,
  ignicao: 440,
  brasas: 560,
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
  const brilho = p < 0.35 ? paleta.estrela : cor
  const queda = Math.max(0, 1 - p)
  const recuo = Math.round((1 - Math.min(1, p * 2.4)) * 5)

  const x0 = Math.max(0, Math.round(evento.rect.left / escala) - 2 - recuo)
  const y0 = Math.max(0, Math.round(evento.rect.top / escala) - 2 - recuo)
  const x1 = Math.min(f.w - 1, Math.round((evento.rect.left + evento.rect.width) / escala) + 2 + recuo)
  const y1 = Math.min(f.h - 1, Math.round((evento.rect.top + evento.rect.height) / escala) + 2 + recuo)
  const haste = Math.max(3, Math.min(7, Math.floor((x1 - x0) / 4)))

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
      if (bayerPassa(px, cy, queda * 1.15)) {
        porPixel(f, px, cy, brilho)
        somarLuz(f, px, cy, cor, 0.55 * queda)
      }
      if (k > 0 && bayerPassa(cx, py, queda * 1.15)) {
        porPixel(f, cx, py, brilho)
        somarLuz(f, cx, py, cor, 0.55 * queda)
      }
    }
    somarBrilho(f, cx, cy, 2.2, cor, 0.45 * queda)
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
  const cx = evento.x / escala
  const cy = evento.y / escala

  for (let anel = 0; anel < 2; anel++) {
    const atraso = anel * 0.22
    if (p <= atraso) continue
    const local = Math.min(1, (p - atraso) / (1 - atraso))
    const rx = 3 + local * 22
    const ry = rx * 0.48
    const queda = (1 - local) * (anel === 0 ? 1 : 0.72)
    const amostras = Math.max(16, Math.round(rx * 5))
    const corAtual = local < 0.25 ? misturarRgb(cor, paleta.estrela, 0.55) : cor

    for (let i = 0; i < amostras; i++) {
      const ang = (i / amostras) * Math.PI * 2
      const px = Math.round(cx + Math.cos(ang) * rx)
      const py = Math.round(cy + Math.sin(ang) * ry)
      if (!bayerPassa(px, py, queda * 1.1)) continue
      porPixel(f, px, py, corAtual)
      somarLuz(f, px, py, cor, 0.45 * queda)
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
  const queda = 1 - p
  const x0 = Math.round(evento.rect.left / escala)
  const y0 = Math.round(evento.rect.top / escala)
  const w = Math.max(4, Math.round(evento.rect.width / escala))
  const h = Math.max(6, Math.round(evento.rect.height / escala))
  const cx = x0 + Math.floor(w / 2)
  const alcanceY = Math.round(h * Math.min(1, p * 1.45))

  for (let dy = 0; dy <= alcanceY; dy++) {
    const py = y0 + dy
    const faixa = Math.max(1, Math.round(w * 0.48 * (1 - p * 0.45)))
    for (let ox = -faixa; ox <= faixa; ox += 2) {
      const px = cx + ox
      const centro = 1 - Math.abs(ox) / Math.max(1, faixa)
      const intensidade = queda * (0.35 + centro * 0.65)
      if (!bayerPassa(px, py, intensidade)) continue
      const tom = centro > 0.78 && p < 0.5 ? paleta.estrela : cor
      porPixel(f, px, py, tom)
      somarLuz(f, px, py, cor, 0.4 * intensidade)
    }
  }
  desenharLinha(f, x0, y0, x0 + w, y0, paleta.estrela, cor, 0.6 * queda)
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
  const rng = aleatorioSemente(semente)
  const ox = Math.round(evento.x / escala)
  const oy = Math.round(evento.y / escala)
  const queda = 1 - p

  somarBrilho(f, ox, oy, 3.2, cor, 0.75 * queda)
  porPixel(f, ox, oy, paleta.estrela)

  const dirs: readonly (readonly [number, number])[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]

  for (const [dx, dy] of dirs) {
    const seg1 = 4 + Math.floor(rng() * 8)
    const dobra = rng() < 0.5 ? 1 : -1
    const seg2 = 4 + Math.floor(rng() * 9)
    const total = seg1 + seg2
    const avancado = Math.max(1, Math.round(total * Math.min(1, p * 1.35)))
    const p1 = Math.min(seg1, avancado)
    const mx = ox + dx * p1
    const my = oy + dy * p1

    desenharLinha(f, ox, oy, mx, my, cor, cor, 0.35 * queda)
    let fimX = mx
    let fimY = my
    if (avancado > seg1) {
      const p2 = avancado - seg1
      const dx2 = dy === 0 ? 0 : dobra
      const dy2 = dx === 0 ? 0 : dobra
      fimX = mx + dx2 * p2
      fimY = my + dy2 * p2
      desenharLinha(f, mx, my, fimX, fimY, cor, cor, 0.35 * queda)
    }
    porPixel(f, fimX, fimY, paleta.estrela)
    somarBrilho(f, fimX, fimY, 2, cor, 0.6 * queda)
  }
}

function desenharTextoPixel(
  f: QuadroDual,
  texto: TextoSeloFx,
  xInicio: number,
  yInicio: number,
  corTexto: Rgb,
  corSombra: Rgb,
  corLuz: Rgb,
  forca: number,
): void {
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
        porPixel(f, px + 1, py + 1, corSombra)
        porPixel(f, px, py, corTexto)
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

  // Estalo radial inicial.
  if (p < 0.55) {
    const estalo = p / 0.55
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + rng() * 0.4
      const dist = 2 + estalo * (8 + rng() * 6)
      const px = Math.round(cx + Math.cos(ang) * dist)
      const py = Math.round(cy + Math.sin(ang) * dist)
      porPixel(f, px, py, i % 2 === 0 ? paleta.estrela : cor)
      somarLuz(f, px, py, cor, 0.65 * (1 - estalo))
    }
  }

  // Selo flutuante pixelado subindo com leve amortecimento.
  const larguraTexto = evento.texto.length * 4 - 1
  const tx = Math.max(2, Math.min(f.w - larguraTexto - 3, cx - Math.floor(larguraTexto / 2)))
  const ty = Math.max(2, Math.round(cy - 6 - p * 14))
  const corTexto = p < 0.2 ? paleta.estrela : cor
  if (queda > 0.12) {
    desenharTextoPixel(f, evento.texto, tx, ty, corTexto, paleta.fundoBaixo, cor, 0.45 * queda)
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
  const queda = 1 - p
  const y = Math.max(1, Math.min(f.h - 2, Math.round(evento.y / escala)))
  const centro = Math.floor(f.w / 2)
  const alcance = Math.round(centro * Math.min(1, p * 1.25))

  for (let x = centro - alcance; x <= centro + alcance; x++) {
    const borda = Math.abs(Math.abs(x - centro) - alcance) <= 4
    if (!borda && !bayerPassa(x, y, queda * 1.15)) continue
    const tom = borda ? paleta.estrela : cor
    porPixel(f, x, y, tom)
    somarLuz(f, x, y, cor, 0.7 * queda)
    somarLuz(f, x, y - 1, cor, 0.35 * queda)
    somarLuz(f, x, y + 1, cor, 0.35 * queda)
  }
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
  const w = Math.max(4, evento.rect.width / escala)
  const h = Math.max(4, evento.rect.height / escala)

  for (let i = 0; i < 16; i++) {
    const bx = x0 + rng() * w
    const by = y0 + rng() * h
    const vx = (rng() - 0.5) * 14
    const vy = -(7 + rng() * 14)
    const atraso = rng() * 0.22
    if (p <= atraso) continue
    const local = Math.min(1, (p - atraso) / (1 - atraso))
    const px = Math.round(bx + vx * local)
    const py = Math.round(by + vy * local + local * local * 4)
    const vida = 1 - local
    const tom = local < 0.25 ? paleta.estrela : local < 0.6 ? paleta.dourado : local < 0.85 ? cor : paleta.brasa
    porPixel(f, px, py, tom)
    somarLuz(f, px, py, cor, 0.65 * vida)
  }
}

/**
 * Desenha uma instância ativa de PixelFX no `QuadroDual` no instante `agoraMs`.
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
