// Renderizador puro 32-bit dos 3 pares de trilhos verticais com arco de Escada de Jacó.
// Desenha os barramentos metálicos entre a rede e os cartões e uma rajada finita de plasma
// aditivo no par vencedor sem literais de cor (G26).

import type { Servico } from '@/lib/oferta'
import {
  aleatorioSemente,
  desenharLinha,
  limparQuadro,
  porPixel,
  somarBrilho,
  somarLuz,
  type QuadroDual,
} from '../pixel/buffer'
import { misturarRgb, sombrearRgb, type PaletaPixel, type Rgb } from '../pixel/paleta'
import { SERVICOS_ORDEM } from './modelo'

/** Largura lógica 32-bit do canvas da Escada de Jacó (2x a grade base 160x22). */
export const LARGURA_ESCADA = 320
/** Altura lógica 32-bit do canvas da Escada de Jacó. */
export const ALTURA_ESCADA = 44
/** Duração total (em ms) de cada rajada finita do arco de Escada de Jacó (§2). */
export const DURACAO_ESCADA_MS = 1400

/** Frações horizontais normalizadas `[0..1]` dos 3 pares de trilhos (Site, Sistema, Manutenção). */
export type PosicoesTrilhos = readonly [number, number, number]

/** Estado imutável consumido para desenhar um quadro dos trilhos de Escada de Jacó. */
export type EstadoEscadaJaco = {
  readonly vencedora: Servico
  /** Progresso normalizado `[0..1]` da rajada finita (`null` para quadro estático assentado). */
  readonly progressoArco: number | null
  readonly tempoMs: number
  readonly posicoes: PosicoesTrilhos
}

/** Posições horizontais padrão (`1/6`, `3/6`, `5/6`) usadas no mobile ou antes da medição DOM. */
export const POSICOES_TRILHOS_PADRAO: PosicoesTrilhos = [1 / 6, 3 / 6, 5 / 6]

const MEIA_ABERTURA_TRILHO = 4

function corServico(paleta: PaletaPixel, servico: Servico): Rgb {
  switch (servico) {
    case 'site':
      return paleta.azul
    case 'sistema':
      return paleta.dourado
    case 'manutencao':
      return paleta.pessego
  }
}

function desenharParTrilhos(quadro: QuadroDual, cx: number, ativo: boolean, corAtiva: Rgb, paleta: PaletaPixel): void {
  const xEsq = Math.max(4, Math.min(quadro.w - 5, cx - MEIA_ABERTURA_TRILHO))
  const xDir = Math.max(4, Math.min(quadro.w - 5, cx + MEIA_ABERTURA_TRILHO))
  const corBorda = ativo ? misturarRgb(corAtiva, paleta.estrela, 0.25) : paleta.linha
  const corCorpo = ativo ? corAtiva : sombrearRgb(paleta.linha, 0.72)
  const corSombra = ativo ? misturarRgb(corAtiva, paleta.fundoBaixo, 0.55) : sombrearRgb(paleta.linha, 0.45)

  // Soquetes terminais no topo (porta da rede) e na base (encaixe do cartão).
  const capH = quadro.h >= 24 ? 3 : 2
  for (let d = 0; d < capH; d++) {
    for (const yCap of [d, quadro.h - 1 - d]) {
      for (let x = xEsq - 2; x <= xDir + 2; x++) {
        const borda = x === xEsq - 2 || x === xDir + 2 || yCap === 0 || yCap === quadro.h - 1
        porPixel(quadro, x, yCap, borda ? corBorda : corSombra)
      }
    }
  }

  // Par de trilhos metálicos paralelos com chanfro 32-bit de 2 px (sombra + brilho interno).
  const passoTravessa = quadro.h >= 24 ? 10 : 5
  for (let y = capH; y < quadro.h - capH; y++) {
    porPixel(quadro, xEsq - 1, y, corSombra)
    porPixel(quadro, xEsq, y, corCorpo)
    porPixel(quadro, xDir, y, corCorpo)
    porPixel(quadro, xDir + 1, y, corSombra)

    if (ativo) {
      somarLuz(quadro, xEsq, y, corAtiva, 0.28)
      somarLuz(quadro, xDir, y, corAtiva, 0.28)
    }

    // Travessas isolantes discretas entre os eletrodos.
    if (y % passoTravessa === capH) {
      for (let x = xEsq + 1; x < xDir; x++) {
        porPixel(quadro, x, y, corSombra, 140)
      }
    }
  }
}

/**
 * Renderiza em `quadro` (`320x44`) os 3 pares de trilhos verticais entre a rede neural e os cartões
 * de serviço. Quando `progressoArco` está em `[0, 1)`, anima o arco de Escada de Jacó em luz aditiva
 * descendo o trilho da vencedora; quando `progressoArco === null`, desenha o quadro estático assentado.
 */
export function desenharTrilhosEscadaJaco(quadro: QuadroDual, paleta: PaletaPixel, estado: EstadoEscadaJaco): void {
  limparQuadro(quadro, paleta.fundoBaixo, 0)

  const tempoMs = Number.isFinite(estado.tempoMs) && estado.tempoMs >= 0 ? estado.tempoMs : 0
  const idxVencedora = Math.max(0, SERVICOS_ORDEM.indexOf(estado.vencedora))

  let cxVencedor = Math.round(quadro.w / 2)

  for (let i = 0; i < SERVICOS_ORDEM.length; i++) {
    const servico = SERVICOS_ORDEM[i]
    const fracaoBruta = estado.posicoes[i]
    if (servico === undefined) continue
    const fracao = Number.isFinite(fracaoBruta)
      ? Math.min(0.92, Math.max(0.08, fracaoBruta))
      : (POSICOES_TRILHOS_PADRAO[i] ?? 0.5)
    const cx = Math.round(fracao * (quadro.w - 1))
    const ganhou = i === idxVencedora
    if (ganhou) cxVencedor = cx
    desenharParTrilhos(quadro, cx, ganhou, corServico(paleta, servico), paleta)
  }

  // Sem rajada em curso (repouso ou movimento reduzido): apenas halo suave nos soquetes vencedores.
  const corWin = corServico(paleta, estado.vencedora)
  if (estado.progressoArco === null || !Number.isFinite(estado.progressoArco)) {
    somarBrilho(quadro, cxVencedor, 2, 4.5, corWin, 0.35)
    somarBrilho(quadro, cxVencedor, quadro.h - 3, 4.5, corWin, 0.35)
    return
  }

  const p = Math.min(1, Math.max(0, estado.progressoArco))
  if (p >= 1) return

  // Dois pulsos sucessivos de arco descendo o trilho vencedor dentro dos ~1,4 s.
  const envelope = p < 0.1 ? p / 0.1 : p > 0.82 ? (1 - p) / 0.18 : 1
  const faseCiclo = (p * 2) % 1
  const margemY = quadro.h >= 24 ? 4 : 2
  const yArco = Math.round(margemY + faseCiclo * Math.max(1, quadro.h - margemY * 2 - 1))
  const xEsq = Math.max(4, cxVencedor - MEIA_ABERTURA_TRILHO)
  const xDir = Math.min(quadro.w - 5, cxVencedor + MEIA_ABERTURA_TRILHO)
  const semente = Math.floor(tempoMs / 45) * 71 + idxVencedora * 17 + 3
  const rng = aleatorioSemente(semente)

  // Arco principal em 3 segmentos quebrados ligando o trilho esquerdo ao direito.
  const x1 = Math.round(xEsq + (xDir - xEsq) * 0.33)
  const x2 = Math.round(xEsq + (xDir - xEsq) * 0.67)
  const ampY = quadro.h >= 24 ? 3.2 : 1.8
  const y1 = Math.max(1, Math.min(quadro.h - 2, Math.round(yArco + (rng() * 2 - 1) * ampY)))
  const y2 = Math.max(1, Math.min(quadro.h - 2, Math.round(yArco + (rng() * 2 - 1) * ampY)))

  desenharLinha(quadro, xEsq, yArco, x1, y1, paleta.estrela, corWin, 0.95 * envelope)
  desenharLinha(quadro, x1, y1, x2, y2, paleta.estrela, corWin, 0.95 * envelope)
  desenharLinha(quadro, x2, y2, xDir, yArco, paleta.estrela, corWin, 0.95 * envelope)

  // Halo volumétrico percorrendo o arco e pontos quentes nos eletrodos laterais.
  const raioHalo = Math.min(7.5, Math.max(4, quadro.h * 0.32))
  somarBrilho(quadro, cxVencedor, yArco, raioHalo, corWin, 0.85 * envelope)
  somarBrilho(quadro, xEsq, yArco, 3, paleta.estrela, 0.75 * envelope)
  somarBrilho(quadro, xDir, yArco, 3, paleta.estrela, 0.75 * envelope)

  // Arco secundário mais fino ligeiramente atrás do arco principal + micro-faíscas.
  const yRastro = Math.max(2, yArco - (quadro.h >= 24 ? 4 : 2))
  const corSec = misturarRgb(corWin, paleta.estrela, 0.4)
  desenharLinha(quadro, xEsq, yRastro, cxVencedor, yRastro + (rng() > 0.5 ? 1 : -1), corSec, corWin, 0.45 * envelope)
  desenharLinha(quadro, cxVencedor, yRastro + (rng() > 0.5 ? 1 : -1), xDir, yRastro, corSec, corWin, 0.45 * envelope)

  for (let k = 0; k < 4; k++) {
    const fx = Math.round(cxVencedor + (rng() * 2 - 1) * (MEIA_ABERTURA_TRILHO + 4))
    const fy = Math.round(yArco - 1 - rng() * Math.min(6, quadro.h * 0.3))
    somarLuz(quadro, fx, fy, k % 2 === 0 ? paleta.estrela : corWin, 0.65 * envelope)
  }
}
