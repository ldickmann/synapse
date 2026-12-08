// Testes unitários puros do motor pixel dual-buffer, paleta, Dendê 32-bit, PixelFX, cortina e nebulosa.
// Uso: pnpm verificar:testes tests/pixel.spec.ts
import { expect, test } from '@playwright/test'
import {
  ALTURA_DENDE_32,
  desenharDende,
  expressaoDoEstado,
  LARGURA_DENDE_32,
  type EstadoDende,
  type ExpressaoDende,
  type OpcoesDende,
} from '../componentes/mascote/dende.ts'
import {
  aleatorioSemente,
  criarQuadro,
  descarregarQuadro,
  desenharLinha,
  limparQuadro,
  MATRIZ_BAYER_4,
  porPixel,
  somarBrilho,
  somarLuz,
} from '../componentes/pixel/buffer.ts'
import {
  ALTURA_CORTINA,
  desenharCortinaAbertura,
  DURACAO_CORTINA_MS,
  LARGURA_CORTINA,
} from '../componentes/pixel/cortina.ts'
import { criarInstanciaFx, desenharInstanciaFx } from '../componentes/pixel/efeitos.ts'
import { ALTURA_FENDA, desenharFendaPrisma, LARGURA_FENDA, type CorFendaPrisma } from '../componentes/pixel/fenda.ts'
import { assinarFx, emitirFx, type EventoFx } from '../componentes/pixel/fx.ts'
import {
  ALTURA_HOLOGRAMA,
  desenharHologramaRam,
  LARGURA_HOLOGRAMA,
  type LetraHolograma,
} from '../componentes/pixel/holograma.ts'
import { comporFaiscasNebulosa, gerarNebulosaBase } from '../componentes/pixel/nebulosa.ts'
import { hexParaRgb, misturarRgb, sombrearRgb, type PaletaPixel, type Rgb } from '../componentes/pixel/paleta.ts'
import {
  ALTURA_OPERADOR,
  desenharAtuacaoOperador,
  LARGURA_OPERADOR,
  type EstagioOperador,
} from '../componentes/rede/atuacao.ts'
import {
  ALTURA_ESCADA,
  desenharTrilhosEscadaJaco,
  LARGURA_ESCADA,
  POSICOES_TRILHOS_PADRAO,
} from '../componentes/rede/escada.ts'
import {
  linkWhatsApp,
  MENSAGEM_WHATSAPP,
  montarMensagemWhatsApp,
  NUMERO_WHATSAPP,
  OPCOES_ASSUNTO_WHATSAPP,
  OPCOES_FORMATO_WHATSAPP,
} from '../lib/contato.ts'
import { HORARIO_ATENDIMENTO, PERGUNTAS, PROCESSO_ATENDIMENTO } from '../lib/oferta.ts'

const PALETA_TESTE: PaletaPixel = (() => {
  const rgb = {
    fundoBaixo: hexParaRgb('#04101d'),
    fundo: hexParaRgb('#071a30'),
    fundoAlto: hexParaRgb('#0f3a5c'),
    ceu: hexParaRgb('#1f7fb0'),
    azul: hexParaRgb('#5ad2f0'),
    linha: hexParaRgb('#1d5a85'),
    poeira: hexParaRgb('#8aa0b8'),
    acento: hexParaRgb('#ff8a2a'),
    brasa: hexParaRgb('#d9471a'),
    pessego: hexParaRgb('#ffb37a'),
    dourado: hexParaRgb('#ffd166'),
    rosa: hexParaRgb('#ff6b9d'),
    estrela: hexParaRgb('#fff6e0'),
    ferrugem: hexParaRgb('#7a2e18'),
    marrom: hexParaRgb('#2e1912'),
    texto: hexParaRgb('#fff1d6'),
    textoSuave: hexParaRgb('#d9b88a'),
    logoLetra: hexParaRgb('#fbfbfb'),
    logoAcento: hexParaRgb('#bcef40'),
    whatsapp: hexParaRgb('#25d366'),
    whatsappEscuro: hexParaRgb('#128c7e'),
  }
  const hex = {
    fundoBaixo: '#04101d',
    fundo: '#071a30',
    fundoAlto: '#0f3a5c',
    ceu: '#1f7fb0',
    azul: '#5ad2f0',
    linha: '#1d5a85',
    poeira: '#8aa0b8',
    acento: '#ff8a2a',
    brasa: '#d9471a',
    pessego: '#ffb37a',
    dourado: '#ffd166',
    rosa: '#ff6b9d',
    estrela: '#fff6e0',
    ferrugem: '#7a2e18',
    marrom: '#2e1912',
    texto: '#fff1d6',
    textoSuave: '#d9b88a',
    logoLetra: '#fbfbfb',
    logoAcento: '#bcef40',
    whatsapp: '#25d366',
    whatsappEscuro: '#128c7e',
  }
  return { ...rgb, rgb, hex }
})()

function contarPixelsVisiveis(dados: Uint8ClampedArray): number {
  let total = 0
  for (let i = 3; i < dados.length; i += 4) {
    if ((dados[i] ?? 0) > 0) total += 1
  }
  return total
}

test.describe('Paleta pixel pura (componentes/pixel/paleta.ts)', () => {
  test('hexParaRgb, sombrearRgb e misturarRgb tratam entradas válidas, curtas e degeneradas', () => {
    expect(hexParaRgb('#25d366')).toEqual([37, 211, 102])
    expect(hexParaRgb('  #128C7E  ')).toEqual([18, 140, 126])
    expect(hexParaRgb('#f80')).toEqual([255, 136, 0])
    expect(hexParaRgb('invalido')).toEqual([0, 0, 0])
    expect(hexParaRgb('')).toEqual([0, 0, 0])

    expect(sombrearRgb([100, 200, 50], 0.5)).toEqual([50, 100, 25])
    expect(sombrearRgb([100, 200, 50], 3)).toEqual([255, 255, 150])
    expect(sombrearRgb([100, 200, 50], -2)).toEqual([0, 0, 0])
    expect(sombrearRgb([100, 200, 50], Number.NaN)).toEqual([0, 0, 0])
    expect(sombrearRgb([100, 200, 50], Number.POSITIVE_INFINITY)).toEqual([255, 255, 255])

    expect(misturarRgb([0, 100, 200], [100, 200, 0], 0.5)).toEqual([50, 150, 100])
    expect(misturarRgb([10, 20, 30], [200, 210, 220], -5)).toEqual([10, 20, 30])
    expect(misturarRgb([10, 20, 30], [200, 210, 220], 9)).toEqual([200, 210, 220])
    expect(misturarRgb([10, 20, 30], [200, 210, 220], Number.NaN)).toEqual([10, 20, 30])
    expect(misturarRgb([10, 20, 30], [200, 210, 220], Number.POSITIVE_INFINITY)).toEqual([200, 210, 220])
  })
})

test.describe('Motor dual-buffer (componentes/pixel/buffer.ts)', () => {
  test('criarQuadro normaliza 0x0, negativos, floats e NaN para dimensões >= 1', () => {
    for (const [w, h, espW, espH] of [
      [0, 0, 1, 1],
      [-10, -5, 1, 1],
      [Number.NaN, Number.POSITIVE_INFINITY, 1, 1],
      [12.9, 8.2, 12, 8],
    ] as const) {
      const q = criarQuadro(w, h)
      expect(q.w, `largura de (${w}, ${h})`).toBe(espW)
      expect(q.h, `altura de (${w}, ${h})`).toBe(espH)
      expect(q.col.length).toBe(espW * espH * 4)
      expect(q.lit.length).toBe(espW * espH * 4)
    }
  })

  test('porPixel, somarLuz, somarBrilho, desenharLinha e descarregarQuadro respeitam limites e saturação em 255', () => {
    const q = criarQuadro(10, 10)
    const destino = new Uint8ClampedArray(q.col.length)
    limparQuadro(q, [4, 16, 29], 0)

    // Coordenadas negativas, extremas e NaN são ignoradas sem lançar erro nem corromper pixels.
    porPixel(q, -1, 0, [255, 0, 0])
    porPixel(q, 0, -5, [255, 0, 0])
    porPixel(q, 10, 0, [255, 0, 0])
    porPixel(q, 0, 99, [255, 0, 0])
    porPixel(q, Number.NaN, 2, [255, 0, 0])
    somarLuz(q, -2, -2, [255, 255, 255], 1)
    somarLuz(q, 5, 5, [255, 255, 255], -1)
    somarLuz(q, 5, 5, [255, 255, 255], Number.NaN)
    descarregarQuadro(q, destino)
    expect(contarPixelsVisiveis(destino), 'nenhum pixel escrito fora dos limites').toBe(0)

    // Pixel sólido + luz aditiva satura exatamente em 255.
    const baseCor: Rgb = [100, 120, 80]
    porPixel(q, 3, 4, baseCor)
    somarLuz(q, 3, 4, [200, 200, 200], 1)
    somarLuz(q, 3, 4, [200, 200, 200], 1)
    const idxSolido = (4 * q.w + 3) * 4
    expect(q.lit[idxSolido]).toBe(255)
    expect(q.lit[idxSolido + 1]).toBe(255)
    expect(q.lit[idxSolido + 2]).toBe(255)

    // Luz sobre pixel transparente preserva croma e alfa aditivo na descarga.
    somarLuz(q, 7, 2, [255, 128, 64], 0.5)
    descarregarQuadro(q, destino)
    expect([destino[idxSolido], destino[idxSolido + 1], destino[idxSolido + 2], destino[idxSolido + 3]]).toEqual([
      255, 255, 255, 255,
    ])
    const idxTransp = (2 * q.w + 7) * 4
    expect(destino[idxTransp + 3], 'alfa de luz sobre fundo transparente').toBeGreaterThan(100)
    expect(destino[idxTransp], 'canal dominante normalizado').toBe(255)

    // Brilho radial decai do centro para a borda e não vaza fora do raio.
    limparQuadro(q, [0, 0, 0], 0)
    somarBrilho(q, 5, 5, 3, [255, 200, 100], 1)
    const centro = q.lit[(5 * q.w + 5) * 4] ?? 0
    const vizinho = q.lit[(5 * q.w + 6) * 4] ?? 0
    const longe = q.lit[(0 * q.w + 0) * 4] ?? 0
    expect(centro).toBeGreaterThan(vizinho)
    expect(vizinho).toBeGreaterThan(0)
    expect(longe).toBe(0)

    // Linha de Bresenham liga extremos inclusive atravessando limites do quadro.
    limparQuadro(q, [0, 0, 0], 0)
    desenharLinha(q, -2, 1, 12, 1, [90, 210, 240], [255, 209, 102], 0.5)
    for (let x = 0; x < q.w; x++) {
      expect(q.col[(1 * q.w + x) * 4 + 3], `pixel (${x}, 1) da linha`).toBe(255)
      expect(q.lit[(1 * q.w + x) * 4], `halo na linha em (${x}, 1)`).toBeGreaterThan(0)
    }
  })

  test('MATRIZ_BAYER_4 é 4x4 com todos os valores 0..15 e aleatorioSemente é determinístico', () => {
    expect(MATRIZ_BAYER_4.length).toBe(4)
    const valores = new Set<number>()
    for (const linha of MATRIZ_BAYER_4) {
      expect(linha.length).toBe(4)
      for (const v of linha) valores.add(v)
    }
    expect(valores.size).toBe(16)
    for (let i = 0; i < 16; i++) expect(valores.has(i)).toBe(true)

    const a = aleatorioSemente(42)
    const b = aleatorioSemente(42)
    const c = aleatorioSemente(99)
    const seqA = Array.from({ length: 12 }, () => a())
    const seqB = Array.from({ length: 12 }, () => b())
    const seqC = Array.from({ length: 12 }, () => c())
    expect(seqA).toEqual(seqB)
    expect(seqA).not.toEqual(seqC)
    expect(seqA.every((v) => Number.isFinite(v) && v >= 0 && v < 1)).toBe(true)
    expect(Number.isFinite(aleatorioSemente(Number.NaN)())).toBe(true)
  })
})

test.describe('Renderizador Dendê 32-bit 26x28 (componentes/mascote/dende.ts)', () => {
  const ESTADOS: readonly EstadoDende[] = ['idle', 'attention', 'focus', 'charging', 'firing', 'happy', 'sleepy']
  const EXPRESSOES: readonly ExpressaoDende[] = ['normal', 'happy', 'focus', 'surprised', 'sleepy']

  function opcoesBase(extra: Partial<OpcoesDende> = {}): OpcoesDende {
    return {
      body: PALETA_TESTE.azul,
      tip: PALETA_TESTE.dourado,
      core: PALETA_TESTE.dourado,
      fundo: PALETA_TESTE.fundoBaixo,
      estrela: PALETA_TESTE.estrela,
      ...extra,
    }
  }

  test('expõe grade 26x28, sombreamento multi-tom, sel-out dentro dos limites e todos os 7 estados + 5 expressões', () => {
    expect(LARGURA_DENDE_32).toBe(26)
    expect(ALTURA_DENDE_32).toBe(28)

    for (const estado of ESTADOS) {
      const expr = expressaoDoEstado(estado)
      expect(EXPRESSOES).toContain(expr)

      const q = criarQuadro(48, 48)
      const dest = new Uint8ClampedArray(q.col.length)
      limparQuadro(q, PALETA_TESTE.fundoBaixo, 0)
      desenharDende(q, 11, 10, opcoesBase({ estado, groundShadow: true, pulseY: 11 }))
      descarregarQuadro(q, dest)
      expect(contarPixelsVisiveis(dest), `pixels visíveis no estado ${estado}`).toBeGreaterThan(220)
    }

    // Todas as 5 expressões + blink produzem quadros distintos.
    const quadrosExpr: Uint8ClampedArray[] = []
    for (const expr of EXPRESSOES) {
      const q = criarQuadro(40, 40)
      const dest = new Uint8ClampedArray(q.col.length)
      limparQuadro(q, PALETA_TESTE.fundoBaixo, 0)
      desenharDende(q, 7, 7, opcoesBase({ expr, groundShadow: false }))
      descarregarQuadro(q, dest)
      quadrosExpr.push(dest)
    }
    for (let i = 0; i < quadrosExpr.length; i++) {
      for (let j = i + 1; j < quadrosExpr.length; j++) {
        expect(quadrosExpr[i], `expressões ${EXPRESSOES[i]} vs ${EXPRESSOES[j]}`).not.toEqual(quadrosExpr[j])
      }
    }

    // Sombreamento 32-bit multi-tom + sel-out sem vazar fora da caixa 26x28 no plano base `col`.
    const ox = 8
    const oy = 6
    const qBase = criarQuadro(44, 42)
    limparQuadro(qBase, PALETA_TESTE.fundoBaixo, 0)
    desenharDende(qBase, ox, oy, opcoesBase({ estado: 'idle', groundShadow: false }))

    const coresOpacas = new Set<string>()
    let pixelsSelOut = 0
    for (let y = 0; y < qBase.h; y++) {
      for (let x = 0; x < qBase.w; x++) {
        const i = (y * qBase.w + x) * 4
        const a = qBase.col[i + 3] ?? 0
        if (a === 0) continue
        expect(x >= ox && x < ox + LARGURA_DENDE_32, `pixel col em x=${x} dentro da largura 26`).toBe(true)
        expect(y >= oy && y < oy + ALTURA_DENDE_32, `pixel col em y=${y} dentro da altura 28`).toBe(true)
        if (a === 255) {
          coresOpacas.add(`${qBase.col[i]},${qBase.col[i + 1]},${qBase.col[i + 2]}`)
        } else {
          pixelsSelOut += 1
        }
      }
    }
    expect(coresOpacas.size, 'sombreamento multi-tom 32-bit (>= 7 tons)').toBeGreaterThanOrEqual(7)
    expect(pixelsSelOut, 'anti-aliasing seletivo (sel-out) presente nas diagonais').toBeGreaterThan(4)
  })

  test('suporta wave em 3 quadros, flip no axônio 32-bit e combinações extremas sem erro', () => {
    const quadrosWave: Uint8ClampedArray[] = []
    for (const wave of [1, 2, 3] as const) {
      const q = criarQuadro(48, 44)
      const dest = new Uint8ClampedArray(q.col.length)
      limparQuadro(q, PALETA_TESTE.fundoBaixo, 0)
      desenharDende(q, 10, 8, opcoesBase({ wave, crouch: 0 }))
      descarregarQuadro(q, dest)
      quadrosWave.push(dest)
    }
    expect(quadrosWave[0]).not.toEqual(quadrosWave[1])
    expect(quadrosWave[1]).not.toEqual(quadrosWave[2])

    // Flip horizontal muda a posição do axônio estendido (`comp = 8`, ponta em ox+34 vs ox-9).
    const qDir = criarQuadro(56, 44)
    const qEsq = criarQuadro(56, 44)
    const dDir = new Uint8ClampedArray(qDir.col.length)
    const dEsq = new Uint8ClampedArray(qEsq.col.length)
    limparQuadro(qDir, PALETA_TESTE.fundoBaixo, 0)
    limparQuadro(qEsq, PALETA_TESTE.fundoBaixo, 0)
    desenharDende(qDir, 14, 8, opcoesBase({ axon: 1, flip: false }))
    desenharDende(qEsq, 14, 8, opcoesBase({ axon: 1, flip: true }))
    descarregarQuadro(qDir, dDir)
    descarregarQuadro(qEsq, dEsq)
    expect(dDir).not.toEqual(dEsq)
    // Botão terminal à direita (14 + 26 + 8 = 48, y = 8 + 22 = 30) vs à esquerda (14 + 25 - 34 = 5, y = 30).
    expect(dDir[(30 * qDir.w + 48) * 4 + 3], 'botão do axônio 32-bit à direita').toBe(255)
    expect(dEsq[(30 * qEsq.w + 5) * 4 + 3], 'botão do axônio 32-bit à esquerda com flip').toBe(255)

    // Combinações extremas (crouch, blink, crownLag, crownSway, step, origem fora da tela e NaN) não falham.
    const qPequeno = criarQuadro(8, 8)
    const dPequeno = new Uint8ClampedArray(qPequeno.col.length)
    limparQuadro(qPequeno, PALETA_TESTE.fundoBaixo, 0)
    for (const crouch of [-1, 0, 1] as const) {
      desenharDende(
        qPequeno,
        -10,
        -12,
        opcoesBase({ crouch, crownLag: -1, crownSway: 1, blink: true, step: 3, lookX: -1, lookY: 1, axon: 0.8 }),
      )
    }
    desenharDende(qPequeno, Number.NaN, 2, opcoesBase())
    descarregarQuadro(qPequeno, dPequeno)
    expect(contarPixelsVisiveis(dPequeno)).toBeGreaterThan(0)
  })
})

test.describe('Barramento e renderização de PixelFX 32-bit (fx.ts e efeitos.ts)', () => {
  test('emitirFx e assinarFx entregam eventos e respeitam cancelamento da assinatura', () => {
    const recebidos: EventoFx[] = []
    const desassinar = assinarFx((ev) => recebidos.push(ev))
    const evento: EventoFx = { tipo: 'ondas', x: 100, y: 80, cor: 'azul' }
    emitirFx(evento)
    expect(recebidos).toEqual([evento])

    desassinar()
    emitirFx({ tipo: 'ignicao', y: 200 })
    expect(recebidos.length).toBe(1)
  })

  test('todos os 7 tipos de PixelFX em escala 2 desenham pixels válidos e encerram após a duração', () => {
    const eventos: readonly EventoFx[] = [
      { tipo: 'mira', rect: { left: 40, top: 30, width: 120, height: 48 }, cor: 'dourado' },
      { tipo: 'ondas', x: 120, y: 90, cor: 'azul' },
      { tipo: 'feixe', rect: { left: 50, top: 20, width: 160, height: 100 }, cor: 'acento' },
      { tipo: 'pcb', x: 140, y: 100, cor: 'rosa' },
      { tipo: 'selo', x: 140, y: 100, texto: '+WHATSAPP', cor: 'whatsapp' },
      { tipo: 'ignicao', y: 90, cor: 'dourado' },
      { tipo: 'brasas', rect: { left: 30, top: 40, width: 140, height: 60 }, cor: 'acento' },
    ]

    for (let i = 0; i < eventos.length; i++) {
      const evento = eventos[i]
      if (!evento) continue
      const q = criarQuadro(180, 120)
      const dest = new Uint8ClampedArray(q.col.length)
      const inst = criarInstanciaFx(evento, 1000, i)

      limparQuadro(q, PALETA_TESTE.fundoBaixo, 0)
      const ativoMeio = desenharInstanciaFx(q, inst, 1000 + Math.round(inst.duracaoMs * 0.3), 2, PALETA_TESTE)
      expect(ativoMeio, `${evento.tipo} ativo durante a execução`).toBe(true)
      descarregarQuadro(q, dest)
      expect(contarPixelsVisiveis(dest), `${evento.tipo} desenhou pixels`).toBeGreaterThan(0)

      const ativoFim = desenharInstanciaFx(q, inst, 1000 + inst.duracaoMs + 1, 2, PALETA_TESTE)
      expect(ativoFim, `${evento.tipo} encerrado após a duração`).toBe(false)
    }
  })
})

test.describe('Cortina de abertura suave em losangos 32-bit (componentes/pixel/cortina.ts)', () => {
  test('opera em 240x135 com duração ≤ 400 ms, cobre 100% em p=0, abre em losangos no meio e zera em p=1', () => {
    expect(LARGURA_CORTINA).toBe(240)
    expect(ALTURA_CORTINA).toBe(135)
    expect(DURACAO_CORTINA_MS, 'duração da cortina ≤ 400 ms (D-04 Opção B)').toBeLessThanOrEqual(400)

    const q = criarQuadro(LARGURA_CORTINA, ALTURA_CORTINA)
    const dest = new Uint8ClampedArray(q.col.length)
    const totalPixels = LARGURA_CORTINA * ALTURA_CORTINA

    desenharCortinaAbertura(q, 0, PALETA_TESTE, 7919)
    descarregarQuadro(q, dest)
    expect(contarPixelsVisiveis(dest), 'cortina opaca no quadro inicial').toBe(totalPixels)

    desenharCortinaAbertura(q, 0.56, PALETA_TESTE, 7919)
    descarregarQuadro(q, dest)
    const meioVisiveis = contarPixelsVisiveis(dest)
    expect(meioVisiveis, 'cortina parcialmente aberta no meio').toBeGreaterThan(0)
    expect(meioVisiveis, 'abertura já liberou parte significativa da viewport').toBeLessThan(totalPixels * 0.65)

    desenharCortinaAbertura(q, 1, PALETA_TESTE, 7919)
    descarregarQuadro(q, dest)
    expect(contarPixelsVisiveis(dest), 'cortina totalmente transparente ao encerrar').toBe(0)
  })
})

test.describe('Nebulosa Carina 32-bit e sinapses em anel (componentes/pixel/nebulosa.ts)', () => {
  test('gerarNebulosaBase é determinístico e comporFaiscasNebulosa soma brilho em anel sem mutar a base', () => {
    const baseA = gerarNebulosaBase(40, 28, PALETA_TESTE)
    const baseB = gerarNebulosaBase(40, 28, PALETA_TESTE)
    expect(baseA).toEqual(baseB)
    expect(baseA.length).toBe(40 * 28 * 4)

    const copiaBase = new Uint8ClampedArray(baseA)
    const saida = new Uint8ClampedArray(baseA.length)
    comporFaiscasNebulosa(
      saida,
      baseA,
      40,
      28,
      [{ c: 20, l: 10, vida: 0.5, cor: PALETA_TESTE.azul }],
      PALETA_TESTE.estrela,
    )

    expect(baseA, 'buffer base não foi mutado').toEqual(copiaBase)
    const idxCentro = (10 * 40 + 20) * 4
    const idxAnel1 = (10 * 40 + 21) * 4
    const idxAnel2 = (10 * 40 + 22) * 4
    expect((saida[idxCentro + 2] ?? 0) > (baseA[idxCentro + 2] ?? 0), 'núcleo da sinapse iluminado').toBe(true)
    expect((saida[idxAnel1 + 2] ?? 0) > (baseA[idxAnel1 + 2] ?? 0), 'anel 1 da sinapse iluminado').toBe(true)
    expect((saida[idxAnel2 + 2] ?? 0) > (baseA[idxAnel2 + 2] ?? 0), 'anel 2 da sinapse iluminado').toBe(true)
  })
})

test.describe('Dendê Operador 32-bit com acting (componentes/rede/atuacao.ts)', () => {
  test('renderiza os 5 estágios em 76x46, dispara arco elétrico até o conector e suprime arco em movimento reduzido', () => {
    expect(LARGURA_OPERADOR).toBe(76)
    expect(ALTURA_OPERADOR).toBe(46)

    const estagios: readonly EstagioOperador[] = ['parado', 'andando', 'carregando', 'disparando', 'voltando']
    const quadros: Uint8ClampedArray[] = []
    for (const estagio of estagios) {
      const q = criarQuadro(LARGURA_OPERADOR, ALTURA_OPERADOR)
      const dest = new Uint8ClampedArray(q.col.length)
      desenharAtuacaoOperador(q, PALETA_TESTE, {
        estagio,
        progresso: 0.45,
        tempoMs: 1200,
        servico: 'sistema',
        lookX: 1,
        lookY: 0,
        movimento: true,
      })
      descarregarQuadro(q, dest)
      expect(contarPixelsVisiveis(dest), `pixels visíveis no estágio ${estagio}`).toBeGreaterThan(220)
      quadros.push(dest)
    }

    // Estágios produzem quadros distintos.
    expect(quadros[0]).not.toEqual(quadros[2])
    expect(quadros[2]).not.toEqual(quadros[3])
    expect(quadros[1]).not.toEqual(quadros[4])

    // Em `disparando`, o arco bifurcado ilumina o conector de 3 pinos em x=51 (y=31, 35, 39).
    const qDisparo = criarQuadro(LARGURA_OPERADOR, ALTURA_OPERADOR)
    desenharAtuacaoOperador(qDisparo, PALETA_TESTE, {
      estagio: 'disparando',
      progresso: 0.35,
      tempoMs: 900,
      servico: 'site',
      lookX: 1,
      lookY: 0,
      movimento: true,
    })
    for (const py of [31, 35, 39]) {
      const idx = (py * qDisparo.w + 51) * 4
      expect((qDisparo.col[idx + 3] ?? 0) + (qDisparo.lit[idx] ?? 0), `pino (${51}, ${py}) iluminado`).toBeGreaterThan(
        0,
      )
    }

    // Movimento reduzido (X4/G7): suprime arco no conector e trata NaN com segurança.
    const qRed = criarQuadro(LARGURA_OPERADOR, ALTURA_OPERADOR)
    const destRed = new Uint8ClampedArray(qRed.col.length)
    desenharAtuacaoOperador(qRed, PALETA_TESTE, {
      estagio: 'disparando',
      progresso: Number.NaN,
      tempoMs: Number.NaN,
      servico: 'manutencao',
      lookX: 0,
      lookY: 0,
      movimento: false,
      quadroDiscreto: 1,
    })
    descarregarQuadro(qRed, destRed)
    expect(contarPixelsVisiveis(destRed), 'Operador visível em movimento reduzido').toBeGreaterThan(220)
    expect(destRed[(35 * qRed.w + 51) * 4 + 3], 'sem arco no conector em movimento reduzido').toBe(0)
  })
})

test.describe('Trilhos 32-bit de Escada de Jacó (componentes/rede/escada.ts)', () => {
  test('desenha 3 pares de trilhos estáticos e soma luz aditiva no arco da saída vencedora', () => {
    expect(LARGURA_ESCADA).toBe(320)
    expect(ALTURA_ESCADA).toBe(44)

    const qEstatico = criarQuadro(LARGURA_ESCADA, ALTURA_ESCADA)
    const destEstatico = new Uint8ClampedArray(qEstatico.col.length)
    desenharTrilhosEscadaJaco(qEstatico, PALETA_TESTE, {
      vencedora: 'sistema',
      progressoArco: null,
      tempoMs: 0,
      posicoes: POSICOES_TRILHOS_PADRAO,
    })
    descarregarQuadro(qEstatico, destEstatico)
    expect(contarPixelsVisiveis(destEstatico), 'trilhos estáticos desenhados').toBeGreaterThan(400)

    const qArco = criarQuadro(LARGURA_ESCADA, ALTURA_ESCADA)
    const destArco = new Uint8ClampedArray(qArco.col.length)
    desenharTrilhosEscadaJaco(qArco, PALETA_TESTE, {
      vencedora: 'sistema',
      progressoArco: 0.35,
      tempoMs: 500,
      posicoes: POSICOES_TRILHOS_PADRAO,
    })
    descarregarQuadro(qArco, destArco)
    expect(destArco, 'rajada de Escada de Jacó difere do quadro estático').not.toEqual(destEstatico)

    // Entradas degeneradas (NaN, posições fora de faixa) não falham.
    const qDeg = criarQuadro(LARGURA_ESCADA, ALTURA_ESCADA)
    desenharTrilhosEscadaJaco(qDeg, PALETA_TESTE, {
      vencedora: 'manutencao',
      progressoArco: Number.NaN,
      tempoMs: Number.NaN,
      posicoes: [-2, Number.NaN, 9],
    })
    const destDeg = new Uint8ClampedArray(qDeg.col.length)
    descarregarQuadro(qDeg, destDeg)
    expect(contarPixelsVisiveis(destDeg)).toBeGreaterThan(400)
  })
})

test.describe('Fenda de Prisma 32-bit (componentes/pixel/fenda.ts)', () => {
  test('opera em 120x90, diferencia categorias, acompanha progressoX e zera quando inativa', () => {
    expect(LARGURA_FENDA).toBe(120)
    expect(ALTURA_FENDA).toBe(90)

    const cores: readonly CorFendaPrisma[] = ['azul', 'dourado', 'pessego']
    const quadros: Uint8ClampedArray[] = []
    for (const cor of cores) {
      const q = criarQuadro(LARGURA_FENDA, ALTURA_FENDA)
      const dest = new Uint8ClampedArray(q.col.length)
      desenharFendaPrisma(q, PALETA_TESTE, {
        cor,
        progressoX: 0.45,
        progressoY: 0.5,
        intensidade: 0.9,
        tempoMs: 420,
      })
      descarregarQuadro(q, dest)
      expect(contarPixelsVisiveis(dest), `pixels visíveis da fenda ${cor}`).toBeGreaterThan(250)
      quadros.push(dest)
    }
    expect(quadros[0]).not.toEqual(quadros[1])
    expect(quadros[1]).not.toEqual(quadros[2])

    // Deslocar progressoX move o feixe diagonal.
    const qDeslocado = criarQuadro(LARGURA_FENDA, ALTURA_FENDA)
    const destDeslocado = new Uint8ClampedArray(qDeslocado.col.length)
    desenharFendaPrisma(qDeslocado, PALETA_TESTE, {
      cor: 'azul',
      progressoX: 0.85,
      progressoY: 0.5,
      intensidade: 0.9,
      tempoMs: 420,
    })
    descarregarQuadro(qDeslocado, destDeslocado)
    expect(destDeslocado, 'fenda deslocada difere da posição anterior').not.toEqual(quadros[0])

    // Intensidade zerada ou NaN limpa o quadro sem lançar erro.
    const qLimpo = criarQuadro(LARGURA_FENDA, ALTURA_FENDA)
    const destLimpo = new Uint8ClampedArray(qLimpo.col.length)
    desenharFendaPrisma(qLimpo, PALETA_TESTE, {
      cor: 'dourado',
      progressoX: Number.NaN,
      progressoY: Number.POSITIVE_INFINITY,
      intensidade: 0,
      tempoMs: Number.NaN,
    })
    descarregarQuadro(qLimpo, destLimpo)
    expect(contarPixelsVisiveis(destLimpo), 'fenda inativa deixa o quadro transparente').toBe(0)
  })
})

test.describe('Holograma RAM 32-bit (componentes/pixel/holograma.ts)', () => {
  test('opera em 120x27, diferencia D/L/K e leitura/escrita, anima varredura e tolera entradas degeneradas', () => {
    expect(LARGURA_HOLOGRAMA).toBe(120)
    expect(ALTURA_HOLOGRAMA).toBe(27)

    const letras: readonly LetraHolograma[] = ['D', 'L', 'K']
    const quadrosLeitura: Uint8ClampedArray[] = []
    for (const letra of letras) {
      const q = criarQuadro(LARGURA_HOLOGRAMA, ALTURA_HOLOGRAMA)
      const dest = new Uint8ClampedArray(q.col.length)
      desenharHologramaRam(q, PALETA_TESTE, { letra, modo: 'leitura' })
      descarregarQuadro(q, dest)
      expect(contarPixelsVisiveis(dest), `pixels visíveis do holograma ${letra}`).toBeGreaterThan(250)
      quadrosLeitura.push(dest)
    }
    expect(quadrosLeitura[0], 'glifo ativo D difere de L').not.toEqual(quadrosLeitura[1])
    expect(quadrosLeitura[1], 'glifo ativo L difere de K').not.toEqual(quadrosLeitura[2])

    // Modo escrita (rosa) difere do modo leitura (azul) para a mesma letra.
    const qEscrita = criarQuadro(LARGURA_HOLOGRAMA, ALTURA_HOLOGRAMA)
    const destEscrita = new Uint8ClampedArray(qEscrita.col.length)
    desenharHologramaRam(qEscrita, PALETA_TESTE, { letra: 'D', modo: 'escrita' })
    descarregarQuadro(qEscrita, destEscrita)
    expect(destEscrita, 'modo escrita difere do modo leitura').not.toEqual(quadrosLeitura[0])

    // Linha de varredura ativa altera o quadro em relação ao quadro estático assentado.
    const qVarredura = criarQuadro(LARGURA_HOLOGRAMA, ALTURA_HOLOGRAMA)
    const destVarredura = new Uint8ClampedArray(qVarredura.col.length)
    desenharHologramaRam(qVarredura, PALETA_TESTE, {
      letra: 'D',
      modo: 'leitura',
      varredura: 0.45,
      tempoMs: 320,
    })
    descarregarQuadro(qVarredura, destVarredura)
    expect(destVarredura, 'quadro com linha de varredura difere do estático').not.toEqual(quadrosLeitura[0])

    // Entradas degeneradas não lançam exceção e intensidade 0 zera o quadro.
    const qDeg = criarQuadro(LARGURA_HOLOGRAMA, ALTURA_HOLOGRAMA)
    desenharHologramaRam(qDeg, PALETA_TESTE, {
      letra: 'K',
      modo: 'escrita',
      varredura: Number.NaN,
      intensidade: Number.POSITIVE_INFINITY,
      tempoMs: Number.NaN,
    })
    const destDeg = new Uint8ClampedArray(qDeg.col.length)
    descarregarQuadro(qDeg, destDeg)
    expect(contarPixelsVisiveis(destDeg)).toBeGreaterThan(250)

    const qVazio = criarQuadro(LARGURA_HOLOGRAMA, ALTURA_HOLOGRAMA)
    desenharHologramaRam(qVazio, PALETA_TESTE, { letra: 'L', modo: 'leitura', intensidade: 0 })
    const destVazio = new Uint8ClampedArray(qVazio.col.length)
    descarregarQuadro(qVazio, destVazio)
    expect(contarPixelsVisiveis(destVazio), 'intensidade 0 limpa o holograma').toBe(0)
  })
})

test.describe('Montador de WhatsApp e categorias de Perguntas (lib/contato.ts e lib/oferta.ts)', () => {
  test('montarMensagemWhatsApp preserva MENSAGEM_WHATSAPP no estado padrão (G4) e personaliza combinações', () => {
    expect(montarMensagemWhatsApp()).toBe(MENSAGEM_WHATSAPP)
    expect(montarMensagemWhatsApp('site', 'qualquer')).toBe(MENSAGEM_WHATSAPP)
    expect(linkWhatsApp()).toBe(`https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(MENSAGEM_WHATSAPP)}`)
    expect(linkWhatsApp(montarMensagemWhatsApp('site', 'qualquer'))).toBe(linkWhatsApp())
    expect(linkWhatsApp('   ')).toBe(linkWhatsApp())

    const personalizada = montarMensagemWhatsApp('sistema', 'presencial')
    expect(personalizada).toContain('um sistema sob medida')
    expect(personalizada).toContain('reunião presencial em Blumenau')
    expect(linkWhatsApp(personalizada)).toBe(
      `https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(personalizada)}`,
    )

    const manutencaoDistancia = montarMensagemWhatsApp('manutencao', 'distancia')
    expect(manutencaoDistancia).toContain('melhorar um site que já existe')
    expect(manutencaoDistancia).toContain('atendimento à distância')

    expect(OPCOES_ASSUNTO_WHATSAPP.length).toBe(3)
    expect(OPCOES_FORMATO_WHATSAPP.length).toBe(3)
    expect(PROCESSO_ATENDIMENTO.length).toBe(4)
    expect(HORARIO_ATENDIMENTO).toBe('segunda a sexta, das 9h às 12h e das 14h às 17h')
    expect(PERGUNTAS.length).toBe(7)
    expect(PERGUNTAS.filter((p) => p.categoria === 'comecar').length).toBe(2)
    expect(PERGUNTAS.filter((p) => p.categoria === 'atendimento').length).toBe(2)
    expect(PERGUNTAS.filter((p) => p.categoria === 'tecnico').length).toBe(3)
    expect(PERGUNTAS.filter((p) => p.ponteContato === true).length).toBe(3)
  })
})
