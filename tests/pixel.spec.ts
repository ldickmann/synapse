// Testes unitários puros do motor pixel dual-buffer, paleta, Dendê 16-bit e camada de PixelFX.
// Uso: pnpm verificar:testes tests/pixel.spec.ts
import { expect, test } from '@playwright/test'
import {
  desenharDende,
  expressaoDoEstado,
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
import { ALTURA_CORTINA, desenharCortinaAbertura, LARGURA_CORTINA } from '../componentes/pixel/cortina.ts'
import { criarInstanciaFx, desenharInstanciaFx } from '../componentes/pixel/efeitos.ts'
import { assinarFx, emitirFx, type EventoFx } from '../componentes/pixel/fx.ts'
import { hexParaRgb, misturarRgb, sombrearRgb, type PaletaPixel, type Rgb } from '../componentes/pixel/paleta.ts'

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

test.describe('Renderizador Dendê 16-bit (componentes/mascote/dende.ts)', () => {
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

  test('desenha todos os 7 estados, expressões, flip, aceno, axônio e bordas extremas sem erro', () => {
    for (const estado of ESTADOS) {
      const expr = expressaoDoEstado(estado)
      expect(EXPRESSOES).toContain(expr)

      const q = criarQuadro(28, 24)
      const dest = new Uint8ClampedArray(q.col.length)
      limparQuadro(q, PALETA_TESTE.fundoBaixo, 0)
      desenharDende(q, 4, 4, opcoesBase({ estado, groundShadow: true, pulseY: 5 }))
      descarregarQuadro(q, dest)
      expect(contarPixelsVisiveis(dest), `pixels visíveis no estado ${estado}`).toBeGreaterThan(50)
    }

    // Flip espelha o aceno para o lado oposto e produz quadros distintos nos 3 frames de wave.
    const quadrosWave: Uint8ClampedArray[] = []
    for (const wave of [1, 2, 3] as const) {
      const q = criarQuadro(28, 24)
      const dest = new Uint8ClampedArray(q.col.length)
      limparQuadro(q, PALETA_TESTE.fundoBaixo, 0)
      desenharDende(q, 5, 4, opcoesBase({ wave, crouch: 0 }))
      descarregarQuadro(q, dest)
      quadrosWave.push(dest)
    }
    expect(quadrosWave[0]).not.toEqual(quadrosWave[1])
    expect(quadrosWave[1]).not.toEqual(quadrosWave[2])

    // Flip horizontal muda a posição do axônio estendido.
    const qDir = criarQuadro(28, 24)
    const qEsq = criarQuadro(28, 24)
    const dDir = new Uint8ClampedArray(qDir.col.length)
    const dEsq = new Uint8ClampedArray(qEsq.col.length)
    limparQuadro(qDir, PALETA_TESTE.fundoBaixo, 0)
    limparQuadro(qEsq, PALETA_TESTE.fundoBaixo, 0)
    desenharDende(qDir, 6, 4, opcoesBase({ axon: 1, flip: false }))
    desenharDende(qEsq, 6, 4, opcoesBase({ axon: 1, flip: true }))
    descarregarQuadro(qDir, dDir)
    descarregarQuadro(qEsq, dEsq)
    expect(dDir).not.toEqual(dEsq)
    // Botão terminal à direita (6 + 17 = 23) vs à esquerda (6 + 12 - 17 = 1).
    expect(dDir[(15 * qDir.w + 23) * 4 + 3], 'botão do axônio à direita').toBe(255)
    expect(dEsq[(15 * qEsq.w + 1) * 4 + 3], 'botão do axônio à esquerda com flip').toBe(255)

    // Combinações extremas (crouch, blink, crownLag, crownSway, step, origem fora da tela e NaN) não falham.
    const qPequeno = criarQuadro(6, 6)
    const dPequeno = new Uint8ClampedArray(qPequeno.col.length)
    limparQuadro(qPequeno, PALETA_TESTE.fundoBaixo, 0)
    for (const crouch of [-1, 0, 1] as const) {
      desenharDende(
        qPequeno,
        -4,
        -3,
        opcoesBase({ crouch, crownLag: -1, crownSway: 1, blink: true, step: 3, lookX: -1, lookY: 1, axon: 0.8 }),
      )
    }
    desenharDende(qPequeno, Number.NaN, 2, opcoesBase())
    descarregarQuadro(qPequeno, dPequeno)
    expect(contarPixelsVisiveis(dPequeno)).toBeGreaterThan(0)
  })
})

test.describe('Barramento e renderização de PixelFX (fx.ts e efeitos.ts)', () => {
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

  test('todos os 7 tipos de PixelFX desenham pixels válidos e encerram após a duração', () => {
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
      const q = criarQuadro(120, 80)
      const dest = new Uint8ClampedArray(q.col.length)
      const inst = criarInstanciaFx(evento, 1000, i)

      limparQuadro(q, PALETA_TESTE.fundoBaixo, 0)
      const ativoMeio = desenharInstanciaFx(q, inst, 1000 + Math.round(inst.duracaoMs * 0.3), 3, PALETA_TESTE)
      expect(ativoMeio, `${evento.tipo} ativo durante a execução`).toBe(true)
      descarregarQuadro(q, dest)
      expect(contarPixelsVisiveis(dest), `${evento.tipo} desenhou pixels`).toBeGreaterThan(0)

      const ativoFim = desenharInstanciaFx(q, inst, 1000 + inst.duracaoMs + 1, 3, PALETA_TESTE)
      expect(ativoFim, `${evento.tipo} encerrado após a duração`).toBe(false)
    }
  })
})

test.describe('Cortina de abertura Diamond Wipe & Glitch (componentes/pixel/cortina.ts)', () => {
  test('cobre 100% em p=0, abre em losangos com borda luminosa no meio e zera em p=1', () => {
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
