// Renderização pura da cortina de abertura Diamond Wipe & Glitch em Canvas 2D dual-buffer.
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
import { misturarRgb, type PaletaPixel } from './paleta'

/** Dimensão lógica da cortina de abertura (16:9 leve para celular intermediário). */
export const LARGURA_CORTINA = 160
export const ALTURA_CORTINA = 90
/** Duração total da sequência Diamond Wipe & Glitch em milissegundos (revela o h1 por volta de 550 ms). */
export const DURACAO_CORTINA_MS = 920

const TAMANHO_LOSANGO = 10
const INICIO_WIPE = 0.16
const LARGURA_BORDA = 0.16

function limiarBayer(x: number, y: number): number {
  const linha = MATRIZ_BAYER_4[y & 3]
  const celula = linha ? (linha[x & 3] ?? 0) : 0
  return celula / 16
}

/**
 * Desenha um quadro da cortina de abertura Diamond Wipe & Glitch no `QuadroDual` para `progresso` em `[0..1]`.
 * - Nos primeiros ~20% aplica faixas horizontais de glitch cromático da paleta Carina (azul, dourado, acento).
 * - A partir de 16% executa abertura diagonal em losangos com dithering Bayer 4x4 e borda luminosa dourado/acento.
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

  // Faixas horizontais de glitch cromático concentradas nos primeiros 20% da abertura.
  const forcaGlitch = p < 0.24 ? 1 - p / 0.24 : 0
  const passoGlitch = Math.floor(p * 36)
  const rng = aleatorioSemente(semente + passoGlitch * 97)
  const faixasGlitch: { readonly y0: number; readonly altura: number; readonly cor: 0 | 1 | 2 }[] = []
  if (forcaGlitch > 0) {
    const qtd = 6 + Math.floor(forcaGlitch * 8)
    for (let i = 0; i < qtd; i++) {
      const y0 = Math.floor(rng() * h)
      const altura = 1 + Math.floor(rng() * 3)
      const rCor = rng()
      const cor: 0 | 1 | 2 = rCor < 0.38 ? 0 : rCor < 0.72 ? 1 : 2
      faixasGlitch.push({ y0, altura, cor })
    }
  }

  for (let y = 0; y < h; y++) {
    const ty = Math.floor(y / TAMANHO_LOSANGO)
    const dy = Math.abs((y % TAMANHO_LOSANGO) - meio)

    let faixaCor: 0 | 1 | 2 | -1 = -1
    if (faixasGlitch.length > 0) {
      for (const faixa of faixasGlitch) {
        if (y >= faixa.y0 && y < faixa.y0 + faixa.altura) {
          faixaCor = faixa.cor
          break
        }
      }
    }

    for (let x = 0; x < w; x++) {
      const tx = Math.floor(x / TAMANHO_LOSANGO)
      const dx = Math.abs((x % TAMANHO_LOSANGO) - meio)
      const dLocal = (dx + dy) / raioMax
      const diag = (tx / divisorCols) * 0.58 + (ty / divisorRows) * 0.42
      const abertura = avancoWipe * 1.92 - diag * 0.56

      if (abertura > 0 && dLocal < abertura - LARGURA_BORDA) {
        continue
      }

      const bayer = limiarBayer(x, y)

      if (abertura > 0 && dLocal < abertura) {
        const posBorda = (dLocal - (abertura - LARGURA_BORDA)) / LARGURA_BORDA
        if (posBorda < bayer * 0.55) continue
        if (posBorda < 0.48) {
          const corInterna = misturarRgb(paleta.dourado, paleta.estrela, 0.55)
          porPixel(f, x, y, corInterna)
          somarLuz(f, x, y, paleta.dourado, 0.72)
        } else {
          porPixel(f, x, y, paleta.acento)
          somarLuz(f, x, y, paleta.acento, 0.45)
        }
        continue
      }

      // Fundo opaco da cortina com textura sutil Bayer 4x4 da paleta Carina.
      const corBase = bayer < 0.14 ? paleta.fundoAlto : bayer < 0.42 ? paleta.fundo : paleta.fundoBaixo

      if (faixaCor !== -1 && (x + y + passoGlitch) % 3 !== 0) {
        const corGlitch = faixaCor === 0 ? paleta.azul : faixaCor === 1 ? paleta.dourado : paleta.acento
        const mistura = misturarRgb(corBase, corGlitch, 0.55 * forcaGlitch)
        porPixel(f, x, y, mistura)
        somarLuz(f, x, y, corGlitch, 0.65 * forcaGlitch)
      } else {
        porPixel(f, x, y, corBase)
      }
    }
  }

  // Pulso central breve no início da abertura antes dos losangos se espalharem.
  if (p < 0.28) {
    const pulso = Math.sin((p / 0.28) * Math.PI)
    const cx = Math.floor(w / 2)
    const cy = Math.floor(h / 2)
    somarBrilho(f, cx, cy, 14, paleta.azul, 0.55 * pulso)
    somarBrilho(f, cx, cy, 7, paleta.dourado, 0.75 * pulso)
  }
}
