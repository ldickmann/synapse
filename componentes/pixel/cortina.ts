// Renderização pura 32-bit da cortina de abertura em losangos (Diamond Wipe) em Canvas 2D dual-buffer.
// Separada de Carregamento.tsx para manter o componente enxuto e viabilizar testes no Node (tests/pixel.spec.ts).

import {
  aleatorioSemente,
  limparQuadro,
  MATRIZ_BAYER_4,
  porPixel,
  somarBrilho,
  somarLuz,
  type QuadroDual,
} from './buffer'
import { misturarRgb, type PaletaPixel, type Rgb } from './paleta'

/** Dimensão lógica 32-bit da cortina de abertura (240x135, 16:9 nítida e leve no celular). */
export const LARGURA_CORTINA = 240
export const ALTURA_CORTINA = 135
/** Duração total da cortina suave de losangos em milissegundos (≤ 400 ms, liberando o Hero rapidamente). */
export const DURACAO_CORTINA_MS = 380

const TAMANHO_LOSANGO = 15
const INICIO_WIPE = 0.06
const LARGURA_BORDA = 0.19

function limiarBayer(x: number, y: number): number {
  const linha = MATRIZ_BAYER_4[y & 3]
  const celula = linha ? (linha[x & 3] ?? 0) : 0
  return celula / 16
}

/**
 * Monta rampa vertical Carina multi-tom (8 degraus) fora do laço de pixels para zero alocação por pixel.
 */
function montarRampaFundo(paleta: PaletaPixel): readonly Rgb[] {
  return [
    paleta.fundoBaixo,
    misturarRgb(paleta.fundoBaixo, paleta.fundo, 0.55),
    paleta.fundo,
    misturarRgb(paleta.fundo, paleta.fundoAlto, 0.5),
    paleta.fundoAlto,
    misturarRgb(paleta.fundoAlto, paleta.ceu, 0.34),
    misturarRgb(paleta.fundo, paleta.marrom, 0.42),
    misturarRgb(paleta.marrom, paleta.ferrugem, 0.32),
  ]
}

/**
 * Desenha um quadro 32-bit da cortina de abertura em losangos (`240x135`) no `QuadroDual` para `progresso` em `[0..1]`.
 * - Fundo em gradiente Carina multi-tom com dithering Bayer 4x4 e micro-estrelas determinísticas.
 * - Executa abertura diagonal suave em losangos com borda cristalina em 3 camadas (`estrela`/`dourado`/`acento`),
 *   sem faixas de glitch agressivo.
 * - Em `progresso >= 1` limpa o quadro para transparência total, liberando 100% da viewport.
 */
export function desenharCortinaAbertura(f: QuadroDual, progresso: number, paleta: PaletaPixel, semente: number): void {
  const p = Number.isFinite(progresso) ? Math.min(1, Math.max(0, progresso)) : 1
  limparQuadro(f, paleta.fundoBaixo, 0)
  if (p >= 1) return

  const w = f.w
  const h = f.h
  const cols = Math.max(1, Math.ceil(w / TAMANHO_LOSANGO))
  const rows = Math.max(1, Math.ceil(h / TAMANHO_LOSANGO))
  const divisorCols = Math.max(1, cols - 1)
  const divisorRows = Math.max(1, rows - 1)
  const meio = (TAMANHO_LOSANGO - 1) / 2
  const raioMax = Math.max(1, TAMANHO_LOSANGO - 1)
  const avancoWipe = p <= INICIO_WIPE ? 0 : (p - INICIO_WIPE) / (1 - INICIO_WIPE)

  const rampaFundo = montarRampaFundo(paleta)
  const ultimoDegrau = rampaFundo.length - 1
  const corBordaInterna = misturarRgb(paleta.dourado, paleta.estrela, 0.78)
  const corBordaMedia = misturarRgb(paleta.dourado, paleta.pessego, 0.42)
  const corBordaExterna = misturarRgb(paleta.acento, paleta.brasa, 0.35)
  const divisorH = Math.max(1, h - 1)
  const divisorW = Math.max(1, w - 1)

  for (let y = 0; y < h; y++) {
    const ty = Math.floor(y / TAMANHO_LOSANGO)
    const dy = Math.abs((y % TAMANHO_LOSANGO) - meio)
    const yNorm = y / divisorH

    for (let x = 0; x < w; x++) {
      const tx = Math.floor(x / TAMANHO_LOSANGO)
      const dx = Math.abs((x % TAMANHO_LOSANGO) - meio)
      const dLocal = (dx + dy) / raioMax
      const diag = (tx / divisorCols) * 0.58 + (ty / divisorRows) * 0.42
      const abertura = avancoWipe * 1.94 - diag * 0.56

      if (abertura > 0 && dLocal < abertura - LARGURA_BORDA) {
        continue
      }

      const bayer = limiarBayer(x, y)

      // Borda cristalina em 3 camadas luminosas: estrela -> dourado -> acento.
      if (abertura > 0 && dLocal < abertura) {
        const posBorda = (dLocal - (abertura - LARGURA_BORDA)) / LARGURA_BORDA
        if (posBorda < bayer * 0.45) continue
        if (posBorda < 0.28) {
          porPixel(f, x, y, corBordaInterna)
          somarLuz(f, x, y, paleta.estrela, 0.82)
        } else if (posBorda < 0.64) {
          porPixel(f, x, y, corBordaMedia)
          somarLuz(f, x, y, paleta.dourado, 0.6)
        } else {
          porPixel(f, x, y, corBordaExterna)
          somarLuz(f, x, y, paleta.acento, 0.38)
        }
        continue
      }

      // Fundo opaco da cortina: gradiente Carina multi-tom com dithering ordenado Bayer 4x4.
      const xNorm = x / divisorW
      const onda = Math.sin(xNorm * 4.2 + yNorm * 2.1) * 0.06
      const posRampa = Math.max(0, Math.min(0.999, yNorm * 0.92 + xNorm * 0.08 + onda)) * ultimoDegrau
      const idxBase = Math.floor(posRampa)
      const frac = posRampa - idxBase
      const idx = frac > bayer ? Math.min(ultimoDegrau, idxBase + 1) : idxBase
      const corBase = rampaFundo[idx] ?? paleta.fundoBaixo
      porPixel(f, x, y, corBase)
    }
  }

  // Micro-estrelas determinísticas 32-bit espalhadas apenas sobre a porção ainda coberta.
  const rngEstrelas = aleatorioSemente(semente + 131)
  for (let i = 0; i < 36; i++) {
    const sx = Math.floor(rngEstrelas() * w)
    const sy = Math.floor(rngEstrelas() * h)
    const idxAlfa = (sy * w + sx) * 4 + 3
    if ((f.col[idxAlfa] ?? 0) === 0) continue
    const brilho = 0.45 + rngEstrelas() * 0.45
    const corEst = i % 3 === 0 ? paleta.estrela : i % 3 === 1 ? paleta.dourado : paleta.azul
    porPixel(f, sx, sy, corEst)
    somarLuz(f, sx, sy, corEst, brilho * 0.55)
    if (i < 8) {
      somarLuz(f, sx - 1, sy, corEst, brilho * 0.22)
      somarLuz(f, sx + 1, sy, corEst, brilho * 0.22)
      somarLuz(f, sx, sy - 1, corEst, brilho * 0.22)
      somarLuz(f, sx, sy + 1, corEst, brilho * 0.22)
    }
  }

  // Pulso sináptico suave no centro nos primeiros quadros da abertura.
  if (p < 0.22) {
    const pulso = Math.sin((p / 0.22) * Math.PI)
    const cx = Math.floor(w / 2)
    const cy = Math.floor(h / 2)
    somarBrilho(f, cx, cy, 20, paleta.azul, 0.4 * pulso)
    somarBrilho(f, cx, cy, 10, paleta.dourado, 0.55 * pulso)
    somarBrilho(f, cx, cy, 4, paleta.estrela, 0.7 * pulso)
  }
}
