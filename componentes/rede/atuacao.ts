// Renderizador puro 32-bit do Dendê Operador na rede neural (grade 76x46 sobre QuadroDual).
// Desenha os 5 estágios de acting (parado, andando, carregando, disparando com hit-stop +
// micro-tremor + arco elétrico bifurcado nos 3 pinos do conector, e voltando) sem literais de cor (G26).

import type { Servico } from '@/lib/oferta'
import { desenharDende, LARGURA_DENDE_32, type ExpressaoDende } from '../mascote/dende'
import {
  aleatorioSemente,
  desenharLinha,
  limparQuadro,
  porPixel,
  somarBrilho,
  somarLuz,
  type QuadroDual,
} from '../pixel/buffer'
import { misturarRgb, type PaletaPixel, type Rgb } from '../pixel/paleta'

/** Largura lógica do canvas 32-bit do Dendê Operador (cobre o mascote + vão até o conector de 3 pinos). */
export const LARGURA_OPERADOR = 76
/** Altura lógica do canvas 32-bit do Dendê Operador. */
export const ALTURA_OPERADOR = 46

/** Os 5 estágios comportamentais do acting do Dendê Operador na pista da rede. */
export type EstagioOperador = 'parado' | 'andando' | 'carregando' | 'disparando' | 'voltando'

/** Estado imutável consumido para desenhar um quadro do Dendê Operador 32-bit. */
export type EstadoAtuacaoOperador = {
  readonly estagio: EstagioOperador
  /** Progresso normalizado `[0..1]` dentro do estágio atual. */
  readonly progresso: number
  /** Relógio contínuo em ms (usado para ciclos discretos de passo, piscada e semente de arco). */
  readonly tempoMs: number
  /** Serviço em leitura ou recém-disparado (define a cor do arco elétrico e partículas). */
  readonly servico: Servico
  readonly lookX: -1 | 0 | 1
  readonly lookY: -1 | 0 | 1
  readonly movimento: boolean
  /** Contador discreto usado no modo de movimento reduzido (exceção X4/G7). */
  readonly quadroDiscreto?: number
}

const OX_BASE = 6
const OY_BASE = 13
const PINO_X = 51
const PINOS_Y: readonly [number, number, number] = [31, 35, 39]
const HIT_STOP_LIMIAR = 90 / 340
const PARTICULAS_CARGA = 10

function corDoServico(paleta: PaletaPixel, servico: Servico): Rgb {
  switch (servico) {
    case 'site':
      return paleta.azul
    case 'sistema':
      return paleta.dourado
    case 'manutencao':
      return paleta.pessego
  }
}

function indiceDoServico(servico: Servico): number {
  switch (servico) {
    case 'site':
      return 0
    case 'sistema':
      return 1
    case 'manutencao':
      return 2
  }
}

function desenharParticulasCarga(
  quadro: QuadroDual,
  alvoX: number,
  alvoY: number,
  progresso: number,
  corServico: Rgb,
  estrela: Rgb,
): void {
  const intensidade = 0.35 + progresso * 0.65
  somarBrilho(quadro, alvoX, alvoY, 3.2 + progresso * 3.5, corServico, 0.45 + progresso * 0.5)
  somarBrilho(quadro, alvoX, alvoY, 1.8 + progresso * 1.4, estrela, 0.35 + progresso * 0.45)

  for (let i = 0; i < PARTICULAS_CARGA; i++) {
    const rng = aleatorioSemente(131 + i * 29)
    const anguloBase = rng() * Math.PI * 2
    const raioInicial = 12 + rng() * 11
    const fase = (i / PARTICULAS_CARGA) * 0.32
    const localP = Math.min(1, Math.max(0, (progresso + fase) % 1))
    const raio = Math.max(1.5, raioInicial * (1 - localP * 0.88))
    const angulo = anguloBase + localP * 1.15
    const px = alvoX + Math.cos(angulo) * raio
    const py = alvoY + Math.sin(angulo) * (raio * 0.72)

    const rx = Math.round(px)
    const ry = Math.round(py)
    const cor = i % 3 === 0 ? estrela : corServico
    porPixel(quadro, rx, ry, cor, Math.round(180 + 75 * localP))
    somarLuz(quadro, rx, ry, corServico, 0.55 * intensidade)

    // Cauda fina apontando para fora do núcleo de carga.
    const tx = Math.round(alvoX + Math.cos(angulo - 0.14) * (raio + 2))
    const ty = Math.round(alvoY + Math.sin(angulo - 0.14) * ((raio + 2) * 0.72))
    somarLuz(quadro, tx, ty, corServico, 0.32 * intensidade)
  }

  // Pré-faisca sutil no pino central indicando atração elétrica.
  if (progresso > 0.55) {
    const forcaPino = (progresso - 0.55) / 0.45
    somarBrilho(quadro, PINO_X, PINOS_Y[1], 2.5, corServico, 0.45 * forcaPino)
  }
}

function desenharArcoBifurcado(
  quadro: QuadroDual,
  origemX: number,
  origemY: number,
  progresso: number,
  tempoMs: number,
  servico: Servico,
  corServico: Rgb,
  estrela: Rgb,
): void {
  const semente = Math.floor(tempoMs / 42) * 97 + indiceDoServico(servico) * 19 + 11
  const rng = aleatorioSemente(semente)
  const emHitStop = progresso < HIT_STOP_LIMIAR
  const decaimento = progresso < 0.72 ? 1 : Math.max(0, (1 - progresso) / 0.28)
  const forca = emHitStop ? 1 : 0.72 + decaimento * 0.28

  // Clarão de impacto no terminal do axônio.
  somarBrilho(quadro, origemX, origemY, emHitStop ? 7.5 : 5.2, corServico, 0.9 * forca)
  somarBrilho(quadro, origemX, origemY, emHitStop ? 4.2 : 2.6, estrela, 0.95 * forca)

  if (progresso < 0.88) {
    // Tronco principal saindo da ponta do axônio até o nó de bifurcação.
    const juncaoX = Math.min(PINO_X - 4, origemX + 4)
    const juncaoY = Math.round(origemY + (rng() * 2 - 1) * 1.6)
    desenharLinha(quadro, origemX, origemY, juncaoX, juncaoY, estrela, corServico, 0.92 * forca)
    somarBrilho(quadro, juncaoX, juncaoY, 3, corServico, 0.65 * forca)

    // Três ramos elétricos bifurcados conectando o nó central aos 3 pinos do conector da rede.
    for (let idx = 0; idx < PINOS_Y.length; idx++) {
      const pyAlvo = PINOS_Y[idx]
      if (pyAlvo === undefined) continue
      const meioX = Math.round((juncaoX + PINO_X) / 2 + (rng() * 2 - 1) * 1.5)
      const meioY = Math.round((juncaoY + pyAlvo) / 2 + (rng() * 2 - 1) * 2.4)
      const principal = idx === 1
      const corNucleo = principal || emHitStop ? estrela : misturarRgb(corServico, estrela, 0.58)
      const forcaRamo = (principal ? 0.95 : 0.72) * forca

      desenharLinha(quadro, juncaoX, juncaoY, meioX, meioY, corNucleo, corServico, forcaRamo)
      desenharLinha(quadro, meioX, meioY, PINO_X, pyAlvo, corNucleo, corServico, forcaRamo)

      // Halo de contato em cada pino receptor da câmara óptica.
      porPixel(quadro, PINO_X, pyAlvo, estrela)
      somarBrilho(quadro, PINO_X, pyAlvo, principal ? 4.2 : 3, corServico, 0.8 * forca)
    }
  }

  // Faíscas secundárias e estilhaços luminosos irradiando após o contato nos 3 pinos.
  const qtdFaiscas = emHitStop ? 8 : 6
  for (let i = 0; i < qtdFaiscas; i++) {
    const ang = (rng() - 0.5) * 2.1
    const dist = 3 + progresso * (8 + rng() * 9)
    const sx = Math.round(PINO_X + Math.cos(ang) * dist)
    const sy = Math.round(PINOS_Y[1] + Math.sin(ang) * dist)
    const brilho = Math.max(0, (1 - progresso * 0.85) * 0.9)
    if (brilho > 0.12) {
      porPixel(quadro, sx, sy, i % 2 === 0 ? estrela : corServico, Math.round(brilho * 255))
      somarLuz(quadro, sx, sy, corServico, brilho * 0.7)
    }
  }
}

/**
 * Desenha um quadro completo do Dendê Operador 32-bit em `quadro` (`76x46`), cobrindo os 5 estágios
 * de acting (parado, andando, carregando, disparando com hit-stop + micro-tremor + arco bifurcado,
 * e voltando) ou poses discretas sem partículas/arco quando `movimento === false` (X4/G7).
 */
export function desenharAtuacaoOperador(quadro: QuadroDual, paleta: PaletaPixel, estado: EstadoAtuacaoOperador): void {
  limparQuadro(quadro, paleta.fundoBaixo, 0)

  const progresso = Number.isFinite(estado.progresso) ? Math.min(1, Math.max(0, estado.progresso)) : 0
  const tempoMs = Number.isFinite(estado.tempoMs) && estado.tempoMs >= 0 ? estado.tempoMs : 0
  const hiCorpo = misturarRgb(paleta.azul, paleta.estrela, 0.55)
  const corServico = corDoServico(paleta, estado.servico)

  // Movimento reduzido (X4/G7): poses discretas lentas sem partículas, tremor nem arco.
  if (!estado.movimento) {
    const passo = Math.abs(Math.trunc(estado.quadroDiscreto ?? 0)) % 4
    const sway: -1 | 0 | 1 = passo === 1 ? 1 : passo === 3 ? -1 : 0
    desenharDende(quadro, OX_BASE, OY_BASE, {
      body: paleta.azul,
      shadow: paleta.ceu,
      hi: hiCorpo,
      tip: paleta.dourado,
      core: paleta.dourado,
      fundo: paleta.fundoBaixo,
      estrela: paleta.estrela,
      estado: 'idle',
      crownSway: sway,
      blink: passo === 2,
      spark: 0.24,
      groundShadow: true,
    })
    return
  }

  let ox = OX_BASE
  let oy = OY_BASE
  let crouch: -1 | 0 | 1 = 0
  let crownLag: -1 | 0 | 1 = 0
  let crownSway: -1 | 0 | 1 = 0
  let blink = false
  let expr: ExpressaoDende = 'normal'
  let estadoDende: 'idle' | 'attention' | 'charging' | 'firing' | 'happy' = 'idle'
  let lookX: -1 | 0 | 1 = estado.lookX
  let lookY: -1 | 0 | 1 = estado.lookY
  let step = 0
  let axon = 0
  let spark = 0.26
  let pulseY: number | undefined
  let flip = false
  let desenharCarga = false
  let desenharArco = false
  let tipX = OX_BASE + LARGURA_DENDE_32 + 8
  let tipY = OY_BASE + 22

  switch (estado.estagio) {
    case 'parado': {
      const fase = (tempoMs % 3600) / 3600
      crownSway = fase < 0.25 ? 0 : fase < 0.5 ? 1 : fase < 0.75 ? 0 : -1
      blink = fase > 0.92
      if (fase > 0.62 && fase < 0.78) {
        pulseY = 22 - ((fase - 0.62) / 0.16) * 22
        spark = 0.62
      }
      break
    }

    case 'andando': {
      step = (Math.floor(tempoMs / 130) % 2) + 1
      oy = OY_BASE + (step === 1 ? -1 : 0)
      crownLag = step === 1 ? 1 : 0
      crownSway = step === 1 ? -1 : 1
      estadoDende = 'attention'
      expr = 'normal'
      lookX = 1
      lookY = 0
      spark = 0.42
      if (progresso > 0.72) {
        axon = ((progresso - 0.72) / 0.28) * 0.35
      }
      break
    }

    case 'carregando': {
      crouch = 1
      crownLag = 1
      estadoDende = 'charging'
      expr = 'focus'
      lookX = 1
      lookY = 0
      axon = 0.35 + progresso * 0.6
      spark = 0.55 + progresso * 0.45
      pulseY = 22 * (1 - progresso)
      const comp = Math.max(2, Math.round(Math.min(1, axon) * 8))
      tipX = ox + LARGURA_DENDE_32 + comp
      tipY = oy + 22 + crouch
      desenharCarga = true
      break
    }

    case 'disparando': {
      const emHitStop = progresso < HIT_STOP_LIMIAR
      const emTremor = !emHitStop && progresso < 0.78
      let dxShake = 0
      let dyShake = 0
      if (emTremor) {
        const rngShake = aleatorioSemente(Math.floor(tempoMs / 34) * 43 + 7)
        dxShake = Math.round((rngShake() * 2 - 1) * 2)
        dyShake = Math.round((rngShake() * 2 - 1) * 1.4)
      }
      ox = OX_BASE + dxShake
      oy = OY_BASE + dyShake
      crouch = progresso < 0.72 ? -1 : 0
      crownLag = emHitStop ? -1 : 1
      estadoDende = 'firing'
      expr = progresso < 0.78 ? 'surprised' : 'happy'
      lookX = 1
      lookY = 0
      axon = progresso < 0.78 ? 1 : 1 - ((progresso - 0.78) / 0.22) * 0.55
      spark = progresso < 0.78 ? 1 : 0.65
      const comp = Math.max(2, Math.round(Math.min(1, axon) * 8))
      tipX = ox + LARGURA_DENDE_32 + comp
      tipY = oy + 22 + crouch
      desenharArco = true
      break
    }

    case 'voltando': {
      flip = true
      step = (Math.floor(tempoMs / 130) % 2) + 1
      oy = OY_BASE + (step === 1 ? -1 : 0)
      crownLag = step === 1 ? 1 : 0
      crownSway = step === 1 ? 1 : -1
      estadoDende = 'happy'
      expr = 'happy'
      lookX = -1
      lookY = 0
      spark = 0.45
      break
    }
  }

  desenharDende(quadro, ox, oy, {
    body: paleta.azul,
    shadow: paleta.ceu,
    hi: hiCorpo,
    tip: estado.estagio === 'carregando' || estado.estagio === 'disparando' ? corServico : paleta.dourado,
    core: estado.estagio === 'disparando' ? paleta.estrela : paleta.dourado,
    fundo: paleta.fundoBaixo,
    estrela: paleta.estrela,
    estado: estadoDende,
    crouch,
    crownLag,
    crownSway,
    blink,
    expr,
    lookX,
    lookY,
    step,
    axon,
    spark,
    pulseY,
    flip,
    groundShadow: true,
  })

  if (desenharCarga) {
    desenharParticulasCarga(quadro, tipX, tipY, progresso, corServico, paleta.estrela)
  } else if (desenharArco) {
    desenharArcoBifurcado(quadro, tipX, tipY, progresso, tempoMs, estado.servico, corServico, paleta.estrela)
  }
}
