// Renderizador puro 32-bit do holograma ASCII ("DLK") da memória RAM sobre QuadroDual (G26).
// Sem dependência de DOM ou React: testável direto no Node (tests/pixel.spec.ts).

import { MATRIZ_BAYER_4, desenharLinha, limparQuadro, porPixel, somarBrilho, somarLuz, type QuadroDual } from './buffer'
import { misturarRgb, sombrearRgb, type PaletaPixel } from './paleta'

/** Largura lógica do canvas holográfico acima dos 8 chips DIMM (proporção 120:27). */
export const LARGURA_HOLOGRAMA = 120
/** Altura lógica do canvas holográfico acima dos 8 chips DIMM (proporção 120:27). */
export const ALTURA_HOLOGRAMA = 27

/** Letras ASCII armazenadas nos 128 bits da memória RAM (`0x44`, `0x4C`, `0x4B`). */
export type LetraHolograma = 'D' | 'L' | 'K'

/** Modo do barramento da RAM que define a cor do cone e da varredura holográfica. */
export type ModoHolograma = 'leitura' | 'escrita'

/** Estado de entrada para desenhar um quadro 32-bit do holograma da RAM. */
export type EstadoHolograma = {
  readonly letra: LetraHolograma
  readonly modo: ModoHolograma
  /** Posição normalizada (`0..1`) da linha de varredura ativa; omitir/undefined para quadro estático assentado. */
  readonly varredura?: number
  /** Intensidade normalizada (`0..1`) da projeção (padrão `1`). */
  readonly intensidade?: number
  /** Tempo decorrido em ms para micro-cintilação sutil durante a rajada ativa. */
  readonly tempoMs?: number
}

const LETRAS_ORDEM: readonly LetraHolograma[] = ['D', 'L', 'K']

/** Glifos pixelados 4x7 para "D", "L" e "K", ampliados para blocos 32-bit 2x2 (8x14) na projeção. */
const GLIFOS_4X7: Readonly<Record<LetraHolograma, readonly string[]>> = {
  D: ['1110', '1001', '1001', '1001', '1001', '1001', '1110'],
  L: ['1000', '1000', '1000', '1000', '1000', '1000', '1111'],
  K: ['1001', '1001', '1010', '1100', '1010', '1001', '1001'],
}

const POSICOES_GLIFO_X: Readonly<Record<LetraHolograma, number>> = {
  D: 38,
  L: 56,
  K: 74,
}

const GLIFO_Y = 5
const EMISSORES_CHIPS = 8

function bayerPassa(x: number, y: number, intensidade: number): boolean {
  if (intensidade <= 0) return false
  if (intensidade >= 1) return true
  const linha = MATRIZ_BAYER_4[((y % 4) + 4) % 4]
  const limiar = linha ? (linha[((x % 4) + 4) % 4] ?? 0) : 0
  return intensidade * 16 > limiar
}

/**
 * Desenha o holograma 32-bit `"DLK"` em `QuadroDual` (`120x27`), com cone projetivo em
 * dithering Bayer 4x4, 8 micro-emissores alinhados aos chips DIMM, colchetes laterais,
 * glifos `"D"`, `"L"` e `"K"` (destacando `estado.letra`) e linha de varredura opcional
 * na cor do modo (`azul` em leitura, `rosa` em escrita).
 */
export function desenharHologramaRam(quadro: QuadroDual, paleta: PaletaPixel, estado: EstadoHolograma): void {
  limparQuadro(quadro, paleta.fundoBaixo, 0)

  const intensidadeBruta = estado.intensidade ?? 1
  const intensidade = Number.isFinite(intensidadeBruta) ? Math.min(1, Math.max(0, intensidadeBruta)) : 1
  if (intensidade <= 0.01) return

  const tempoSeguro = estado.tempoMs !== undefined && Number.isFinite(estado.tempoMs) ? estado.tempoMs : 0
  const varreduraAtiva =
    estado.varredura !== undefined && Number.isFinite(estado.varredura)
      ? Math.min(1, Math.max(0, estado.varredura))
      : null

  const corBase = estado.modo === 'escrita' ? paleta.rosa : paleta.azul
  const corSecundaria = estado.modo === 'escrita' ? paleta.dourado : paleta.ceu
  const corClara = misturarRgb(corBase, paleta.estrela, 0.56)
  const corSombra = misturarRgb(corBase, paleta.fundoAlto, 0.52)
  const corProfunda = sombrearRgb(corSecundaria, 0.62)

  const w = quadro.w
  const h = quadro.h
  const cx = (w - 1) / 2

  // 1. Cone holográfico em dithering Bayer 4x4 nascendo dos 8 chips DIMM na base até o topo.
  for (let y = 1; y < h; y++) {
    const progressoY = y / Math.max(1, h - 1) // 0 no topo, 1 na base dos chips
    const meiaLargura = w * (0.28 + progressoY * 0.2)
    const fatorVertical = (0.18 + progressoY * 0.44) * intensidade
    const scanline = y % 2 === 0 ? 1 : 0.62

    const xMin = Math.max(2, Math.floor(cx - meiaLargura))
    const xMax = Math.min(w - 3, Math.ceil(cx + meiaLargura))
    for (let x = xMin; x <= xMax; x++) {
      const distNorm = Math.abs(x - cx) / Math.max(1, meiaLargura)
      if (distNorm > 1) continue
      const quedaLateral = 1 - distNorm * distNorm
      const forca = fatorVertical * quedaLateral * scanline
      if (!bayerPassa(x, y, forca)) continue

      const tom = distNorm > 0.78 ? corProfunda : progressoY > 0.72 ? corBase : corSombra
      porPixel(quadro, x, y, tom, Math.round(150 * Math.min(1, forca * 1.4)))
      somarLuz(quadro, x, y, corBase, forca * 0.42)
    }
  }

  // Bordas finas do cone projetivo e linha de base sobre os chips.
  desenharLinha(quadro, Math.round(w * 0.22), 2, 4, h - 1, corSombra, corBase, 0.24 * intensidade)
  desenharLinha(quadro, Math.round(w * 0.78), 2, w - 5, h - 1, corSombra, corBase, 0.24 * intensidade)

  // 2. Oito pontos emissores na base, sincronizados com a grade dos 8 chips DIMM.
  for (let chip = 0; chip < EMISSORES_CHIPS; chip++) {
    const ex = Math.round(((chip + 0.5) * w) / EMISSORES_CHIPS)
    const pulsoEmissor = varreduraAtiva !== null ? 0.45 + 0.35 * Math.sin(tempoSeguro * 0.012 + chip * 0.9) : 0.4
    porPixel(quadro, ex - 1, h - 1, corSombra)
    porPixel(quadro, ex, h - 1, corClara)
    porPixel(quadro, ex + 1, h - 1, corSombra)
    somarLuz(quadro, ex, h - 2, corBase, pulsoEmissor * intensidade)
  }

  // 3. Colchetes de mira holográfica enquadrando o bloco "D L K".
  for (let dy = 0; dy < 12; dy++) {
    const py = GLIFO_Y + 1 + dy
    if (dy === 0 || dy === 11 || dy % 2 === 0) {
      porPixel(quadro, 27, py, corSombra)
      porPixel(quadro, 92, py, corSombra)
      somarLuz(quadro, 27, py, corBase, 0.22 * intensidade)
      somarLuz(quadro, 92, py, corBase, 0.22 * intensidade)
    }
  }
  for (let dx = 0; dx < 4; dx++) {
    porPixel(quadro, 27 + dx, GLIFO_Y + 1, corBase)
    porPixel(quadro, 27 + dx, GLIFO_Y + 12, corBase)
    porPixel(quadro, 92 - dx, GLIFO_Y + 1, corBase)
    porPixel(quadro, 92 - dx, GLIFO_Y + 12, corBase)
  }

  // 4. Glifos 4x7 de "D", "L" e "K" ampliados para 2x2 (8x14) com destaque 32-bit na letra ativa.
  for (const letraAtual of LETRAS_ORDEM) {
    const matriz = GLIFOS_4X7[letraAtual]
    const gx = POSICOES_GLIFO_X[letraAtual]
    const ativa = letraAtual === estado.letra

    if (ativa) {
      // Halo volumétrico por trás da letra ativa e marcador de base.
      somarBrilho(quadro, gx + 3.5, GLIFO_Y + 6.5, 9.5, corBase, 0.42 * intensidade)
      for (let dx = 0; dx < 8; dx++) {
        const corSub = dx === 0 || dx === 7 ? corBase : paleta.estrela
        porPixel(quadro, gx + dx, GLIFO_Y + 16, corSub)
        somarLuz(quadro, gx + dx, GLIFO_Y + 16, corBase, 0.65 * intensidade)
      }
    }

    for (let lin = 0; lin < matriz.length; lin++) {
      const textoLinha = matriz[lin]
      if (textoLinha === undefined) continue
      for (let col = 0; col < textoLinha.length; col++) {
        if (textoLinha[col] !== '1') continue
        const bx = gx + col * 2
        const by = GLIFO_Y + lin * 2

        for (let sy = 0; sy < 2; sy++) {
          for (let sx = 0; sx < 2; sx++) {
            const px = bx + sx
            const py = by + sy
            if (ativa) {
              // Rampa 32-bit na letra ativa: topo/esquerda em estrela, núcleo claro, base na cor do modo.
              const tom =
                lin <= 1 && sy === 0
                  ? paleta.estrela
                  : sy === 0 && sx === 0
                    ? paleta.estrela
                    : lin >= 5 && sy === 1
                      ? corBase
                      : corClara
              porPixel(quadro, px, py, tom)
              somarLuz(quadro, px, py, corBase, 0.62 * intensidade)
            } else {
              // Letras secundárias: contorno holográfico legível em dithering suave.
              const manter = sy === 0 || bayerPassa(px, py, 0.62)
              if (!manter) continue
              const tomInativo = lin <= 2 ? corBase : corSombra
              porPixel(quadro, px, py, tomInativo, 175)
              somarLuz(quadro, px, py, corBase, 0.24 * intensidade)
            }
          }
        }
      }
    }
  }

  // 5. Linha de varredura holográfica durante rajadas finitas (ou linha fixa sutil quando assentado).
  if (varreduraAtiva !== null) {
    const scanY = Math.round(1 + varreduraAtiva * (h - 3))
    const xInicio = Math.max(4, Math.round(cx - w * 0.42))
    const xFim = Math.min(w - 5, Math.round(cx + w * 0.42))

    for (let x = xInicio; x <= xFim; x++) {
      const distCentro = Math.abs(x - cx) / Math.max(1, (xFim - xInicio) / 2)
      const forcaLinha = (1 - distCentro * 0.65) * intensidade
      if (bayerPassa(x, scanY, forcaLinha * 1.25)) {
        porPixel(quadro, x, scanY, distCentro < 0.45 ? paleta.estrela : corClara)
        somarLuz(quadro, x, scanY, corBase, 0.78 * forcaLinha)
      }
      // Cauda de fósforo de 2 px acima da frente de varredura.
      for (let cauda = 1; cauda <= 2; cauda++) {
        const ty = scanY - cauda
        if (ty < 1) continue
        const forcaCauda = forcaLinha * (cauda === 1 ? 0.55 : 0.28)
        if (bayerPassa(x, ty, forcaCauda)) {
          somarLuz(quadro, x, ty, corBase, forcaCauda)
        }
      }
    }
  }
}
