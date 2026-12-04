// Renderização pura 32-bit da nebulosa de Carina e das sinapses em anel sobre QuadroDual.
// Separada de Fundo.tsx para manter o componente enxuto e viabilizar testes unitários no Node (G26).

import { criarQuadro, descarregarQuadro, MATRIZ_BAYER_4, porPixel, somarBrilho, somarLuz } from './buffer'
import { misturarRgb, type PaletaPixel, type Rgb } from './paleta'

/** Faísca sináptica ativa sobre o fundo 32-bit, com vida normalizada em `(0..1]`. */
export type FaiscaNebulosa = {
  readonly c: number
  readonly l: number
  vida: number
  readonly cor: Rgb
}

/** Hash determinístico em `[0, 1)`: garante a mesma nebulosa de Carina em toda visita. */
function ruido(c: number, l: number, semente = 0): number {
  let h = (c * 73856093) ^ (l * 19349663) ^ (semente * 83492791)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

/** Ruído de valor suave interpolado por Hermite cúbico em blocos de `escala` células. */
function suave(c: number, l: number, escala: number, semente: number): number {
  const x = c / escala
  const y = l / escala
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = ruido(x0, y0, semente)
  const b = ruido(x0 + 1, y0, semente)
  const cc = ruido(x0, y0 + 1, semente)
  const d = ruido(x0 + 1, y0 + 1, semente)
  return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v
}

function limiarBayer(x: number, y: number): number {
  const linha = MATRIZ_BAYER_4[y & 3]
  const celula = linha ? (linha[x & 3] ?? 0) : 0
  return celula / 16
}

/**
 * Gera o buffer RGBA imutável (`colunas * linhas * 4`) da nebulosa de Carina em estética 32-bit:
 * - Céu marinho em gradiente ditherizado (Bayer 4x4) com duas oitavas de névoa azulada.
 * - Estrelas em três patamares, incluindo estrelas principais com halo de cruz 32-bit sutil.
 * - Crista de poeira esculpida no terço inferior com borda retroiluminada (`estrela`/`dourado`/`pessego`),
 *   camadas estratificadas e bolsas raras de gás ionizado `rosa`.
 */
export function gerarNebulosaBase(colunas: number, linhas: number, paleta: PaletaPixel): Uint8ClampedArray {
  const quadro = criarQuadro(colunas, linhas)
  const w = quadro.w
  const h = quadro.h
  const divLinhas = Math.max(1, h - 1)

  const rampaCeu: readonly Rgb[] = [
    paleta.fundoBaixo,
    misturarRgb(paleta.fundoBaixo, paleta.fundo, 0.55),
    paleta.fundo,
    misturarRgb(paleta.fundo, paleta.fundoAlto, 0.52),
    paleta.fundoAlto,
    misturarRgb(paleta.fundoAlto, paleta.ceu, 0.52),
    paleta.ceu,
  ]
  const ultimoCeu = rampaCeu.length - 1
  const corNevoaFria = misturarRgb(paleta.fundoAlto, paleta.azul, 0.24)
  const corNevoaClara = misturarRgb(paleta.ceu, paleta.azul, 0.35)
  const corCristaLuz = misturarRgb(paleta.pessego, paleta.estrela, 0.52)
  const corCristaDourada = misturarRgb(paleta.dourado, paleta.pessego, 0.45)
  const corPoeiraMedia = misturarRgb(paleta.acento, paleta.brasa, 0.48)
  const corPoeiraFunda = misturarRgb(paleta.brasa, paleta.ferrugem, 0.52)
  const corBaseFunda = misturarRgb(paleta.ferrugem, paleta.marrom, 0.58)

  // Pré-calcula a linha da crista de poeira por coluna para manter o laço limpo e rápido.
  const bordas = new Float32Array(w)
  for (let c = 0; c < w; c++) {
    bordas[c] = 0.69 + suave(c, 0, 14, 5) * 0.14 + suave(c, 0, 5, 6) * 0.055 + suave(c, 0, 2, 11) * 0.02
  }

  for (let l = 0; l < h; l++) {
    const y = l / divLinhas
    for (let c = 0; c < w; c++) {
      const bayer = limiarBayer(c, l)
      const borda = bordas[c] ?? 0.74

      if (y > borda) {
        const prof = (y - borda) / Math.max(0.05, 1 - borda)
        const nLargo = suave(c, l, 7, 7)
        const nFino = suave(c, l, 3, 12)
        const textura = nLargo * 0.7 + nFino * 0.3
        let tom: Rgb

        if (prof < 0.045) {
          // Borda superior retroiluminada estilo Cosmic Cliffs.
          tom = textura > 0.48 ? corCristaLuz : corCristaDourada
          porPixel(quadro, c, l, tom)
          somarLuz(quadro, c, l, paleta.dourado, 0.28)
          somarLuz(quadro, c, l - 1, paleta.pessego, 0.14)
        } else {
          if (prof < 0.14) tom = textura > 0.48 ? paleta.pessego : paleta.acento
          else if (prof < 0.32) tom = textura > 0.56 ? paleta.acento : corPoeiraMedia
          else if (prof < 0.54) tom = textura > 0.52 ? paleta.brasa : corPoeiraFunda
          else if (prof < 0.78) tom = textura > 0.55 ? paleta.ferrugem : corBaseFunda
          else tom = textura > 0.68 ? corBaseFunda : paleta.marrom

          if (ruido(c, l, 8) > 0.994) {
            tom = paleta.rosa
            somarLuz(quadro, c, l, paleta.rosa, 0.35)
            somarLuz(quadro, c - 1, l, paleta.rosa, 0.14)
            somarLuz(quadro, c + 1, l, paleta.rosa, 0.14)
          }
          porPixel(quadro, c, l, tom)
        }
        continue
      }

      // Céu Carina: gradiente ditherizado + duas camadas sutis de filamentos de névoa.
      const posCeu = Math.max(0, Math.min(0.999, (y / Math.max(0.2, borda)) * 0.92)) * ultimoCeu
      const idxCeu = Math.floor(posCeu)
      const tomBase = rampaCeu[posCeu - idxCeu > bayer ? Math.min(ultimoCeu, idxCeu + 1) : idxCeu] ?? paleta.fundo

      const nevoaA = suave(c, l, 12, 1)
      const nevoaB = suave(c, l, 5, 2)
      const filamento = nevoaA * 0.65 + nevoaB * 0.35
      let tomCeu = tomBase
      if (filamento > 0.66 && bayer < (filamento - 0.6) * 2.2) {
        tomCeu = y > borda - 0.22 ? corNevoaClara : corNevoaFria
      }
      porPixel(quadro, c, l, tomCeu)

      // Estrelas em três patamares (poeira distante, médias e estrelas principais com halo de cruz 32-bit).
      const r = ruido(c, l, 3)
      const limiarEstrela = 0.992 - (1 - y) * 0.0055
      if (r > limiarEstrela) {
        const hero = r > 0.9986
        const media = r > 0.9955
        const rCor = ruido(c, l, 4)
        const corEstrela = hero
          ? paleta.estrela
          : media
            ? rCor > 0.45
              ? paleta.estrela
              : paleta.dourado
            : rCor > 0.55
              ? paleta.azul
              : paleta.poeira

        porPixel(quadro, c, l, corEstrela)
        if (hero) {
          somarLuz(quadro, c, l, paleta.estrela, 0.55)
          const corHalo = rCor > 0.5 ? paleta.azul : paleta.dourado
          // Halo de cruz 32-bit em 2 degraus + aura diagonal sutil.
          somarLuz(quadro, c - 1, l, corHalo, 0.36)
          somarLuz(quadro, c + 1, l, corHalo, 0.36)
          somarLuz(quadro, c, l - 1, corHalo, 0.36)
          somarLuz(quadro, c, l + 1, corHalo, 0.36)
          somarLuz(quadro, c - 2, l, corHalo, 0.14)
          somarLuz(quadro, c + 2, l, corHalo, 0.14)
          somarLuz(quadro, c, l - 2, corHalo, 0.14)
          somarLuz(quadro, c, l + 2, corHalo, 0.14)
          somarLuz(quadro, c - 1, l - 1, corHalo, 0.12)
          somarLuz(quadro, c + 1, l - 1, corHalo, 0.12)
          somarLuz(quadro, c - 1, l + 1, corHalo, 0.12)
          somarLuz(quadro, c + 1, l + 1, corHalo, 0.12)
        } else if (media) {
          somarBrilho(quadro, c, l, 1.4, corEstrela, 0.22)
        }
      }
    }
  }

  const saida = new Uint8ClampedArray(w * h * 4)
  descarregarQuadro(quadro, saida)
  return saida
}

function somarPixelAditivo(
  destino: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  cor: Rgb,
  forca: number,
): void {
  if (x < 0 || y < 0 || x >= w || y >= h || forca <= 0.01) return
  const i = (y * w + x) * 4
  const atualR = destino[i] ?? 0
  const atualG = destino[i + 1] ?? 0
  const atualB = destino[i + 2] ?? 0
  destino[i] = Math.min(255, atualR + Math.round(cor[0] * forca))
  destino[i + 1] = Math.min(255, atualG + Math.round(cor[1] * forca))
  destino[i + 2] = Math.min(255, atualB + Math.round(cor[2] * forca))
  destino[i + 3] = 255
}

/**
 * Compõe a nebulosa base com as sinapses ativas (pulso quente no centro + decaimento em anel fino 32-bit)
 * diretamente no `Uint8ClampedArray` do `ImageData` de saída, sem alocações por quadro.
 */
export function comporFaiscasNebulosa(
  destino: Uint8ClampedArray,
  base: Uint8ClampedArray,
  w: number,
  h: number,
  faiscas: readonly FaiscaNebulosa[],
  estrela: Rgb,
): void {
  destino.set(base)
  for (const f of faiscas) {
    const vida = Math.max(0, Math.min(1, f.vida))
    if (vida <= 0) continue

    const energia = Math.pow(vida, 1.35)
    // Núcleo quente (`estrela` -> `f.cor` conforme decai).
    const corCentro = vida > 0.72 ? misturarRgb(f.cor, estrela, (vida - 0.72) / 0.28) : f.cor
    somarPixelAditivo(destino, w, h, f.c, f.l, corCentro, 0.92 * energia)

    // Anel 1 (4 vizinhos cardinais) expande suavemente no início e decai em luz aditiva.
    const anel1 = Math.sin(vida * Math.PI) * 0.44
    somarPixelAditivo(destino, w, h, f.c - 1, f.l, f.cor, anel1)
    somarPixelAditivo(destino, w, h, f.c + 1, f.l, f.cor, anel1)
    somarPixelAditivo(destino, w, h, f.c, f.l - 1, f.cor, anel1)
    somarPixelAditivo(destino, w, h, f.c, f.l + 1, f.cor, anel1)

    // Anel 2 (onda mais fina a 2 células de distância na segunda metade da vida).
    if (vida < 0.62) {
      const anel2 = (vida / 0.62) * 0.18
      somarPixelAditivo(destino, w, h, f.c - 2, f.l, f.cor, anel2)
      somarPixelAditivo(destino, w, h, f.c + 2, f.l, f.cor, anel2)
      somarPixelAditivo(destino, w, h, f.c, f.l - 2, f.cor, anel2)
      somarPixelAditivo(destino, w, h, f.c, f.l + 2, f.cor, anel2)
      somarPixelAditivo(destino, w, h, f.c - 1, f.l - 1, f.cor, anel2 * 0.75)
      somarPixelAditivo(destino, w, h, f.c + 1, f.l - 1, f.cor, anel2 * 0.75)
      somarPixelAditivo(destino, w, h, f.c - 1, f.l + 1, f.cor, anel2 * 0.75)
      somarPixelAditivo(destino, w, h, f.c + 1, f.l + 1, f.cor, anel2 * 0.75)
    }
  }
}
