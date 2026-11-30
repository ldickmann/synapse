'use client'

import { useEffect, useRef, type PointerEvent } from 'react'
import { SERVICOS, type Servico } from '@/lib/oferta'
import {
  BLOCOS,
  ENTRADAS,
  entradas,
  GRADE,
  ICONES,
  OCULTOS,
  passada,
  passadaGrade,
  SERVICOS_ORDEM,
  W1,
  W2,
  W3,
  type PixelCoord,
  type ResultadoPassada,
} from './rede/modelo'

// Rede neural vertical em pixel art (canvas 2D, sem WebGL):
// - Topo: câmara óptica 12x12 interativa (clique/toque inverte pixels em rosa) + pooling 4x4 + LED de estado.
// - Meio: camadas em faixas horizontais (entrada 16, oculta 28, oculta 28, saída 3) com ligações em lote,
//   pacotes de pulso sináptico em pixel e neurônios clicáveis para inspecionar conexões.
// - Base: 3 saídas alinhadas aos cartões de serviço no desktop (1/6, 3/6, 5/6 no celular), com barra LED e
//   valor real em pt-BR. Todas as cores vêm dos tokens em runtime (G26).

const VARREDURA_MS = 408
const ONDA_MS = 960
const LIGADA_MS = 8500
const INTERVALO_CICLO_MS = 650

export type AcaoRede =
  { id: number; tipo: 'servico'; servico: Servico; origem: 'usuario' | 'ciclo' } | { id: number; tipo: 'ruido' }

type Caixa = { x: number; y: number; w: number; h: number }
type Ponto = { x: number; y: number }

type Geometria = {
  largura: number
  altura: number
  celular: boolean
  sensor: Caixa & { cel: number; passo: number }
  pooling: Caixa & { cel: number; passo: number }
  conector: Ponto
  camadasY: [number, number, number, number]
  posicoes: Ponto[][]
  caixasSaida: Caixa[]
}

const PESOS = [W1, W2, W3] as const
const NOMES_CURTOS: readonly string[] = SERVICOS.map((s) => s.nome.split(' ')[0])

/** Converte hex #rrggbb + alfa [0..1] para hex de 8 dígitos (sem rgb()/rgba(), G26). */
function comAlfa(hex: string, alfa: number): string {
  const a = Math.round(Math.min(1, Math.max(0, alfa)) * 255)
    .toString(16)
    .padStart(2, '0')
  return `${hex}${a}`
}

function formatarPtBr(valor: number): string {
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

type ConexaoBase = { k: number; i: number; j: number; w: number; balde: number; negativa: boolean }

// Classifica todas as 1 316 ligações uma vez só na carga do módulo para desenhar a base em ~8 traços em lote.
function prepararConexoesBase(): ConexaoBase[] {
  const lista: ConexaoBase[] = []
  const negativas: { idx: number; mag: number }[] = []
  for (let k = 0; k < PESOS.length; k++) {
    const matriz = PESOS[k]
    let maxMag = 0
    for (let i = 0; i < matriz.length; i++) {
      for (let j = 0; j < matriz[i].length; j++) {
        const m = Math.abs(matriz[i][j])
        if (m > maxMag) maxMag = m
      }
    }
    for (let i = 0; i < matriz.length; i++) {
      for (let j = 0; j < matriz[i].length; j++) {
        const w = matriz[i][j]
        const norm = maxMag > 0 ? Math.abs(w) / maxMag : 0
        if (w < 0) {
          negativas.push({ idx: lista.length, mag: norm })
          lista.push({ k, i, j, w, balde: -1, negativa: true })
        } else {
          const balde = norm > 0.72 ? 3 : norm > 0.48 ? 2 : norm > 0.25 ? 1 : 0
          lista.push({ k, i, j, w, balde, negativa: false })
        }
      }
    }
  }
  // Somente o topo de 10 % de magnitude das ligações negativas entra na base (evita névoa visual).
  negativas.sort((a, b) => b.mag - a.mag)
  const corte = Math.max(1, Math.floor(negativas.length * 0.1))
  for (let n = 0; n < corte; n++) lista[negativas[n].idx].balde = 4
  return lista
}

const CONEXOES_BASE = prepararConexoesBase()

export function Rede({
  ativo,
  acao,
  palcoRef,
  gradeRef,
  aoPedirOperador,
  aoLendo,
  aoVencer,
  aoLigar,
  aoSelecionarSaida,
}: {
  ativo: boolean
  acao: AcaoRede | null
  palcoRef: React.RefObject<HTMLDivElement | null>
  gradeRef: React.RefObject<HTMLDivElement | null>
  aoPedirOperador: (rapido: boolean, aoEncostar: () => void) => void
  aoLendo: (servico: Servico | null) => void
  aoVencer: (servico: Servico) => void
  aoLigar: (ligadaAte: number) => void
  aoSelecionarSaida: (servico: Servico) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const callbacksRef = useRef({ aoPedirOperador, aoLendo, aoVencer, aoLigar, aoSelecionarSaida })

  useEffect(() => {
    callbacksRef.current = { aoPedirOperador, aoLendo, aoVencer, aoLigar, aoSelecionarSaida }
  }, [aoPedirOperador, aoLendo, aoVencer, aoLigar, aoSelecionarSaida])

  // Estado mutável compartilhado entre o loop de desenho e os handlers de clique/ação.
  const motorRef = useRef<{
    executarAcao: (a: AcaoRede) => void
    clicar: (x: number, y: number) => void
    mover: (x: number, y: number) => boolean
  } | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const estilo = getComputedStyle(document.documentElement)
    const lerCor = (nome: string) => estilo.getPropertyValue(`--color-sinapse-${nome}`).trim()
    const cores = {
      baixo: lerCor('fundo-baixo'),
      fundo: lerCor('fundo'),
      alto: lerCor('fundo-alto'),
      linha: lerCor('linha'),
      ceu: lerCor('ceu'),
      azul: lerCor('azul'),
      poeira: lerCor('poeira'),
      acento: lerCor('acento'),
      brasa: lerCor('brasa'),
      dourado: lerCor('dourado'),
      pessego: lerCor('pessego'),
      rosa: lerCor('rosa'),
      texto: lerCor('texto'),
      suave: lerCor('texto-suave'),
      estrela: lerCor('estrela'),
    }
    const coresSaida = [cores.azul, cores.dourado, cores.pessego] as const

    // Tabela de cores com alfa pré-calculada (sem alocações por traço em cada quadro).
    const alfaBase = [
      comAlfa(cores.ceu, 0.06),
      comAlfa(cores.ceu, 0.1),
      comAlfa(cores.ceu, 0.16),
      comAlfa(cores.ceu, 0.24),
      comAlfa(cores.rosa, 0.12),
    ] as const
    const corAcentoForte = comAlfa(cores.acento, 0.85)
    const corAcentoMedia = comAlfa(cores.acento, 0.45)
    const corDouradoForte = comAlfa(cores.dourado, 0.92)
    const corGradeCruz = comAlfa(cores.linha, 0.28)
    const corFaixaFundo = comAlfa(cores.fundo, 0.42)
    const corPixelApagado = comAlfa(cores.linha, 0.28)
    const corEstrelaSuave = comAlfa(cores.estrela, 0.28)
    const corLinhaSutil = comAlfa(cores.linha, 0.45)
    const corRosaForte = comAlfa(cores.rosa, 0.88)

    let fonte = getComputedStyle(canvas).fontFamily
    let dpr = 1
    let geo: Geometria | null = null
    let base: HTMLCanvasElement | null = null
    let quadro = 0
    let resizeRaf = 0
    let visivel = false
    let cicloIniciado = false
    let cicloCancelado = false
    let timerCiclo = 0
    let timerEspera = 0
    let geracaoLeitura = 0
    let semente = 1

    // Estado da passada corrente
    let servicoAtual: Servico = 'site'
    let resultado: ResultadoPassada = passada('site', 0, 0)
    let emFila: Servico | null = null
    let ligadaAte = 0
    let faseVarredura = 1
    let faseOnda = 1
    let inicioLeitura = 0
    let pulsoConector = 0
    let valoresExibidos: number[] = [...resultado.saidas]
    let neuronioFoco: { k: number; i: number } | null = null
    let ultimoVencedorPublicado: Servico | null = null

    function calcularGeometria(largura: number, altura: number): Geometria {
      const celular = largura < 560
      const cel = celular ? 6 : 7
      const passoSensor = cel + 1
      const sensorLado = GRADE * passoSensor - 1

      const poolCel = celular ? 11 : 14
      const poolPasso = poolCel + 2
      const poolLado = BLOCOS * poolPasso - 2

      const vaoBus = celular ? 26 : 56
      const larguraOperador = celular ? 56 : 112
      const larguraBlocoTopo = larguraOperador + sensorLado + vaoBus + poolLado
      const inicioTopo = Math.max(12, Math.round((largura - larguraBlocoTopo) / 2))

      const topoY = celular ? 52 : 52
      const sensorX = inicioTopo + larguraOperador
      const sensorY = topoY
      const poolingX = sensorX + sensorLado + vaoBus
      const poolingY = Math.round(sensorY + (sensorLado - poolLado) / 2)

      // Conector de sinapse na borda esquerda da câmara do sensor (onde o axônio do Dendê encosta).
      const conectorX = sensorX - 5
      const conectorY = Math.round(sensorY + sensorLado * 0.72)

      const yEntrada = Math.round(sensorY + sensorLado + (celular ? 42 : 44))
      const ySaida = Math.round(altura - (celular ? 88 : 96))
      const vaoCamadas = Math.max(50, (ySaida - yEntrada) / 3)
      const camadasY: [number, number, number, number] = [
        yEntrada,
        Math.round(yEntrada + vaoCamadas),
        Math.round(yEntrada + vaoCamadas * 2),
        ySaida,
      ]

      // Posição horizontal das 3 saídas: alinhadas aos centros dos cartões no desktop (>= 900 px).
      const margemX = celular ? 22 : 46
      const faixaLargura = Math.max(40, largura - margemX * 2)
      const distribuir = (n: number, y: number): Ponto[] =>
        Array.from({ length: n }, (_, i) => ({
          x: Math.round(marguraCentro(margemX, faixaLargura, i, n)),
          y,
        }))

      const saidasX = medirCentrosCartoes(largura)
      const posicoes: Ponto[][] = [
        distribuir(ENTRADAS, camadasY[0]),
        distribuir(OCULTOS, camadasY[1]),
        distribuir(OCULTOS, camadasY[2]),
        saidasX.map((x) => ({ x: Math.round(x), y: camadasY[3] })),
      ]

      const colLarg = Math.round(largura / 3)
      const caixasSaida: Caixa[] = posicoes[3].map((p) => ({
        x: Math.round(p.x - Math.min(colLarg * 0.46, 94)),
        y: p.y - 16,
        w: Math.round(Math.min(colLarg * 0.92, 188)),
        h: 88,
      }))

      return {
        largura,
        altura,
        celular,
        sensor: { x: sensorX, y: sensorY, w: sensorLado, h: sensorLado, cel, passo: passoSensor },
        pooling: { x: poolingX, y: poolingY, w: poolLado, h: poolLado, cel: poolCel, passo: poolPasso },
        conector: { x: conectorX, y: conectorY },
        camadasY,
        posicoes,
        caixasSaida,
      }
    }

    function marguraCentro(margem: number, faixa: number, i: number, n: number): number {
      return n <= 1 ? margem + faixa / 2 : margem + (i / (n - 1)) * faixa
    }

    function medirCentrosCartoes(largura: number): [number, number, number] {
      const padrao: [number, number, number] = [largura / 6, (largura * 3) / 6, (largura * 5) / 6]
      if (window.innerWidth < 900 || !gradeRef.current) return padrao
      const cartoes = gradeRef.current.querySelectorAll<HTMLElement>('.sinapse-servico')
      if (cartoes.length !== 3) return padrao
      const cRect = canvas!.getBoundingClientRect()
      if (cRect.width <= 0) return padrao
      const centros = Array.from(cartoes).map((el) => {
        const r = el.getBoundingClientRect()
        return Math.max(48, Math.min(largura - 48, r.left + r.width / 2 - cRect.left))
      })
      return [centros[0], centros[1], centros[2]]
    }

    function calcularPistaOperador(g: Geometria) {
      // O axônio do Dendê (39 px, 3 px por célula) sai na linha 11,5 de 14 (+12 px além do corpo).
      const larguraMascote = 39
      const alcanceAxonio = 12
      const destinoX = Math.max(8, Math.round(g.conector.x - larguraMascote - alcanceAxonio))
      const inicioX = Math.max(10, destinoX - (g.celular ? 42 : 112))
      const destinoY = Math.max(28, Math.round(g.conector.y - 35))
      return { inicioX, destinoX, destinoY }
    }

    function publicarPosicaoOperador(g: Geometria) {
      const palco = palcoRef.current
      if (!palco) return
      const { inicioX, destinoX, destinoY } = calcularPistaOperador(g)
      palco.style.setProperty('--leitor-inicio', `${inicioX}px`)
      palco.style.setProperty('--leitor-x', `${destinoX}px`)
      palco.style.setProperty('--leitor-y', `${destinoY}px`)
    }

    function desenharHaloDegraus(c: CanvasRenderingContext2D, cx: number, cy: number, s: number, cor: string) {
      const m4 = s + 4
      const m8 = s + 8
      c.fillStyle = comAlfa(cor, 0.1)
      c.fillRect(Math.round(cx - m8 / 2), Math.round(cy - m8 / 2), m8, m8)
      c.fillStyle = comAlfa(cor, 0.25)
      c.fillRect(Math.round(cx - m4 / 2), Math.round(cy - m4 / 2), m4, m4)
    }

    function desenharBase() {
      if (!geo) return
      base = document.createElement('canvas')
      base.width = canvas!.width
      base.height = canvas!.height
      const b = base.getContext('2d')
      if (!b) return
      b.scale(dpr, dpr)

      const { largura, altura, celular, sensor, pooling, conector, camadasY, posicoes } = geo

      // Barra superior de telemetria dentro do painel de hardware.
      b.fillStyle = corFaixaFundo
      b.fillRect(0, 0, largura, 26)
      b.fillStyle = corLinhaSutil
      b.fillRect(0, 26, largura, 1)
      b.fillStyle = cores.acento
      b.fillRect(14, 11, 4, 4)
      b.font = `700 ${celular ? 10 : 11}px ${fonte}`
      b.textBaseline = 'middle'
      b.fillStyle = cores.azul
      b.fillText(`rede ${ENTRADAS}-${OCULTOS}-${OCULTOS}-${SERVICOS_ORDEM.length}`, 24, 13)

      // Micro-grade de hardware (cruzes de 3 px a cada 32 px).
      b.fillStyle = corGradeCruz
      for (let y = 40; y < altura - 12; y += 32) {
        for (let x = 16; x < largura - 12; x += 32) {
          b.fillRect(x - 1, y, 3, 1)
          b.fillRect(x, y - 1, 1, 3)
        }
      }

      // Barramentos verticais laterais com vias pixeladas na altura de cada camada.
      b.strokeStyle = corLinhaSutil
      b.lineWidth = 1
      b.beginPath()
      b.moveTo(8.5, 30)
      b.lineTo(8.5, altura - 14)
      b.moveTo(largura - 8.5, 30)
      b.lineTo(largura - 8.5, altura - 14)
      b.stroke()

      // Faixas sutis de fundo em cada camada + trilho de rótulo.
      const rotulos = [
        `entrada ${ENTRADAS}`,
        `oculta ${OCULTOS}`,
        `oculta ${OCULTOS}`,
        `saída ${SERVICOS_ORDEM.length}`,
      ]
      const tamRotulo = celular ? 11 : 12
      b.font = `700 ${tamRotulo}px ${fonte}`
      b.textBaseline = 'bottom'
      for (let k = 0; k < 4; k++) {
        const cy = camadasY[k]
        const faixaH = k === 3 ? 28 : 18
        b.fillStyle = corFaixaFundo
        b.fillRect(14, Math.round(cy - faixaH / 2), largura - 28, faixaH)
        // Vias nos barramentos laterais.
        b.fillStyle = cores.linha
        b.fillRect(6, cy - 2, 5, 5)
        b.fillRect(largura - 11, cy - 2, 5, 5)
        // Marcador e rótulo opaco em azul à esquerda acima da faixa.
        const rx = 18
        const ry = cy - Math.round(faixaH / 2) - 4
        b.fillStyle = k === 3 ? cores.dourado : cores.acento
        b.fillRect(rx, ry - 8, 4, 4)
        b.fillStyle = cores.azul
        b.fillText(rotulos[k], rx + 8, ry)
      }

      // Pista do Dendê operador sob os pés dele + doca de repouso.
      const { inicioX, destinoY } = calcularPistaOperador(geo)
      const pistaY = destinoY + 42
      b.fillStyle = cores.linha
      b.fillRect(inicioX + 2, pistaY, 34, 2)
      b.strokeStyle = corLinhaSutil
      b.setLineDash([3, 3])
      b.beginPath()
      b.moveTo(inicioX + 4, pistaY + 0.5)
      b.lineTo(conector.x - 4, pistaY + 0.5)
      b.stroke()
      b.setLineDash([])

      // Moldura da câmara óptica 12x12 com cantoneiras de mira em pixel.
      const sx = sensor.x - 5
      const sy = sensor.y - 5
      const sw = sensor.w + 10
      const sh = sensor.h + 10
      b.fillStyle = cores.fundo
      b.fillRect(sx, sy, sw, sh)
      b.strokeStyle = cores.linha
      b.lineWidth = 1
      b.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1)
      desenharCantoneiras(b, sx, sy, sw, sh, cores.azul)

      // Conector de entrada à esquerda da câmara (alvo do axônio).
      b.fillStyle = cores.linha
      b.fillRect(conector.x - 2, conector.y - 5, 6, 11)
      b.fillStyle = cores.fundo
      b.fillRect(conector.x - 1, conector.y - 3, 4, 7)

      // Moldura do bloco de pooling 4x4.
      const px = pooling.x - 5
      const py = pooling.y - 5
      const pw = pooling.w + 10
      const ph = pooling.h + 10
      b.fillStyle = cores.fundo
      b.fillRect(px, py, pw, ph)
      b.strokeStyle = cores.linha
      b.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1)
      desenharCantoneiras(b, px, py, pw, ph, cores.ceu)

      // Trilhas de barramento em degraus entre a câmara 12x12 e o pooling 4x4.
      b.strokeStyle = corLinhaSutil
      b.beginPath()
      for (let r = 0; r < BLOCOS; r++) {
        const yOrigem = Math.round(sensor.y + (r + 0.5) * (sensor.h / BLOCOS)) + 0.5
        const yDestino = Math.round(pooling.y + r * pooling.passo + pooling.cel / 2) + 0.5
        const meioX = Math.round((sx + sw + px) / 2) + 0.5
        b.moveTo(sx + sw, yOrigem)
        b.lineTo(meioX, yOrigem)
        b.lineTo(meioX, yDestino)
        b.lineTo(px, yDestino)
      }
      b.stroke()

      // Pinos conectando o bloco de pooling 4x4 à faixa `entrada 16`.
      b.strokeStyle = comAlfa(cores.ceu, 0.22)
      b.beginPath()
      for (let i = 0; i < ENTRADAS; i++) {
        const bc = i % BLOCOS
        const xOrigem = Math.round(pooling.x + bc * pooling.passo + pooling.cel / 2) + 0.5
        const yOrigem = py + ph
        const destino = posicoes[0][i]
        const meioY = Math.round((yOrigem + destino.y) / 2) + 0.5
        b.moveTo(xOrigem, yOrigem)
        b.lineTo(xOrigem, meioY)
        b.lineTo(destino.x + 0.5, meioY)
        b.lineTo(destino.x + 0.5, destino.y)
      }
      b.stroke()

      // Rótulos da faixa de leitura.
      b.font = `700 ${tamRotulo}px ${fonte}`
      b.textBaseline = 'bottom'
      b.fillStyle = cores.azul
      b.fillText('sensor 12×12', sx, sy - 4)
      b.fillText('pooling 4×4', px, py - 4)
      b.font = `500 ${celular ? 10 : 11}px ${fonte}`
      b.textBaseline = 'top'
      b.fillStyle = cores.suave
      b.fillText('toque nos pixels', sx, sy + sh + 4)

      // Ligações da rede em lote (apenas 5 beginPath por balde de cor/alfa, sem névoa).
      b.lineWidth = 1
      for (let balde = 0; balde < alfaBase.length; balde++) {
        b.strokeStyle = alfaBase[balde]
        b.beginPath()
        for (let idx = 0; idx < CONEXOES_BASE.length; idx++) {
          const item = CONEXOES_BASE[idx]
          if (item.balde !== balde) continue
          const o = posicoes[item.k][item.i]
          const d = posicoes[item.k + 1][item.j]
          b.moveTo(o.x + 0.5, o.y + 0.5)
          b.lineTo(d.x + 0.5, d.y + 0.5)
        }
        b.stroke()
      }
    }

    function desenharCantoneiras(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cor: string) {
      const t = 6
      c.fillStyle = cor
      // Superior esquerda
      c.fillRect(x, y, t, 2)
      c.fillRect(x, y, 2, t)
      // Superior direita
      c.fillRect(x + w - t, y, t, 2)
      c.fillRect(x + w - 2, y, 2, t)
      // Inferior esquerda
      c.fillRect(x, y + h - 2, t, 2)
      c.fillRect(x, y + h - t, 2, t)
      // Inferior direita
      c.fillRect(x + w - t, y + h - 2, t, 2)
      c.fillRect(x + w - 2, y + h - t, 2, t)
    }

    function desenhar(agora: number) {
      if (!geo || !base) return
      ctx!.setTransform(1, 0, 0, 1, 0, 0)
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height)
      ctx!.drawImage(base, 0, 0)
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)

      const { largura, altura, celular, sensor, pooling, conector, posicoes } = geo
      const ligada = agora < ligadaAte
      const linhasLidas = Math.min(GRADE, Math.ceil(faseVarredura * GRADE))
      const xParcial = faseVarredura < 1 ? entradas(resultado.grade, linhasLidas) : resultado.x
      const idxVencedora = SERVICOS_ORDEM.indexOf(resultado.vencedora)

      // 1. Conector de sinapse (pulsa em dourado/estrela quando o Dendê encosta o axônio).
      const brilhoConector = Math.max(0, 1 - (agora - pulsoConector) / 550)
      if (brilhoConector > 0 || ligada) {
        const corCon = brilhoConector > 0.3 ? cores.estrela : ligada ? cores.dourado : cores.linha
        if (brilhoConector > 0) desenharHaloDegraus(ctx!, conector.x + 1, conector.y, 8, cores.dourado)
        ctx!.fillStyle = corCon
        ctx!.fillRect(conector.x - 1, conector.y - 3, 4, 7)
      }

      // 2. LED de estado na barra superior direita (não entra no DOM nem no X3).
      const ledTexto = ligada ? 'ligada' : 'em espera'
      ctx!.font = `700 ${celular ? 10 : 11}px ${fonte}`
      ctx!.textBaseline = 'middle'
      ctx!.textAlign = 'right'
      const ledX = largura - 14
      const ledY = 13
      ctx!.fillStyle = ligada ? cores.dourado : cores.poeira
      ctx!.fillText(ledTexto, ledX, ledY)
      const textoLarg = Math.ceil(ctx!.measureText(ledTexto).width)
      const pontoLedX = ledX - textoLarg - 12
      if (ligada) desenharHaloDegraus(ctx!, pontoLedX + 3, ledY, 6, cores.acento)
      ctx!.fillStyle = ligada ? cores.acento : cores.linha
      ctx!.fillRect(pontoLedX, ledY - 3, 6, 6)
      if (resultado.trocados.length > 0) {
        const sepX = pontoLedX - 10
        ctx!.fillStyle = cores.linha
        ctx!.fillRect(sepX, ledY - 5, 1, 10)
        ctx!.font = `700 ${celular ? 10 : 11}px ${fonte}`
        ctx!.fillStyle = cores.rosa
        ctx!.fillText(`ruído ${resultado.trocados.length} px`, sepX - 8, ledY)
      }
      ctx!.textAlign = 'left'

      // 3. Câmara óptica 12x12 + feixe de varredura dourado (só aparece enquanto varre).
      const trocadosSet = new Set(resultado.trocados.map(([l, c]) => `${l}:${c}`))
      const varrendo = faseVarredura > 0 && faseVarredura < 1
      const aguardandoOperador = emFila !== null && faseVarredura === 0
      const linhaVarredura = varrendo ? Math.min(GRADE - 1, Math.floor(faseVarredura * GRADE)) : -1

      for (let l = 0; l < GRADE; l++) {
        const linhaStr = resultado.grade[l] ?? ''
        const lida = aguardandoOperador || l < linhasLidas
        for (let c = 0; c < GRADE; c++) {
          const aceso = linhaStr[c] === '#'
          const trocado = trocadosSet.has(`${l}:${c}`)
          const px = sensor.x + c * sensor.passo
          const py = sensor.y + l * sensor.passo
          if (trocado) {
            ctx!.fillStyle = aceso ? cores.rosa : comAlfa(cores.rosa, 0.45)
          } else if (aceso) {
            ctx!.fillStyle = l === linhaVarredura ? cores.dourado : lida ? cores.azul : comAlfa(cores.ceu, 0.55)
          } else {
            ctx!.fillStyle = corPixelApagado
          }
          ctx!.fillRect(px, py, sensor.cel, sensor.cel)
          if (aceso && (trocado || l === linhaVarredura)) {
            ctx!.fillStyle = corEstrelaSuave
            ctx!.fillRect(px + 1, py + 1, Math.max(1, sensor.cel - 2), Math.max(1, sensor.cel - 2))
          }
        }
      }

      if (linhaVarredura >= 0) {
        const yFeixe = sensor.y + linhaVarredura * sensor.passo + Math.floor(sensor.cel / 2)
        ctx!.fillStyle = comAlfa(cores.dourado, 0.25)
        ctx!.fillRect(sensor.x - 3, yFeixe - 2, sensor.w + 6, 5)
        ctx!.fillStyle = cores.dourado
        ctx!.fillRect(sensor.x - 3, yFeixe, sensor.w + 6, 2)
      }

      // 4. Bloco de pooling 4x4 (brilho proporcional à média real de cada bloco 3x3).
      for (let bl = 0; bl < BLOCOS; bl++) {
        for (let bc = 0; bc < BLOCOS; bc++) {
          const val = xParcial[bl * BLOCOS + bc]
          const px = pooling.x + bc * pooling.passo
          const py = pooling.y + bl * pooling.passo
          if (val <= 0.01) {
            ctx!.fillStyle = corPixelApagado
          } else if (val > 0.65) {
            ctx!.fillStyle = cores.dourado
          } else if (val > 0.32) {
            ctx!.fillStyle = cores.azul
          } else {
            ctx!.fillStyle = comAlfa(cores.ceu, 0.45 + val)
          }
          ctx!.fillRect(px, py, pooling.cel, pooling.cel)
          if (val > 0.5) {
            ctx!.fillStyle = corEstrelaSuave
            ctx!.fillRect(px + 2, py + 2, Math.max(2, pooling.cel - 4), Math.max(2, pooling.cel - 4))
          }
        }
      }

      // 5. Onda de ativação real (a_i * w_ij) + pacotes sinápticos em pixel.
      const ativacoes = [xParcial, resultado.h1, resultado.h2, resultado.saidas]
      const frente = faseOnda * 3.35 // 0..3 entre camadas 0->1, 1->2, 2->3
      const pacotes: { x: number; y: number; cor: string }[] = []

      ctx!.lineWidth = 1.5
      for (let k = 0; k < 3; k++) {
        if (frente < k) continue
        const parcial = Math.min(1, frente - k)
        const esfriando = faseOnda >= 1 ? 0.65 : Math.max(0.32, 1 - Math.max(0, frente - (k + 1)) * 0.45)
        const matriz = PESOS[k]
        const origemAtiv = ativacoes[k]
        const limiar = k === 2 ? 0.055 : 0.065

        const fortes: { o: Ponto; d: Ponto; c: number; paraVencedora: boolean }[] = []
        for (let i = 0; i < origemAtiv.length; i++) {
          const ai = origemAtiv[i]
          if (ai <= 0.01) continue
          const linhaW = matriz[i]
          for (let j = 0; j < linhaW.length; j++) {
            const contrib = ai * linhaW[j]
            if (contrib < limiar) continue
            const paraVencedora = k === 2 && j === idxVencedora
            if (k === 2 && !paraVencedora && contrib < limiar * 2.2) continue
            fortes.push({ o: posicoes[k][i], d: posicoes[k + 1][j], c: contrib, paraVencedora })
          }
        }

        // Desenha em dois lotes (médias e fortes) para desempenho fluido no celular.
        ctx!.strokeStyle = k === 2 ? corDouradoForte : comAlfa(cores.acento, 0.72 * esfriando)
        ctx!.beginPath()
        for (let idx = 0; idx < fortes.length; idx++) {
          const { o, d } = fortes[idx]
          const xj = o.x + (d.x - o.x) * parcial
          const yj = o.y + (d.y - o.y) * parcial
          ctx!.moveTo(o.x + 0.5, o.y + 0.5)
          ctx!.lineTo(xj + 0.5, yj + 0.5)
          if (faseOnda < 1 && parcial > 0.05 && parcial < 0.96 && idx % 3 === 0) {
            pacotes.push({ x: Math.round(xj), y: Math.round(yj), cor: k === 2 ? cores.estrela : cores.dourado })
          }
        }
        ctx!.stroke()
      }

      // 6. Inspeção de neurônio clicado (destaca conexões positivas e negativas daquele neurônio).
      if (neuronioFoco) {
        const { k, i } = neuronioFoco
        const o = posicoes[k]?.[i]
        if (o && k < 3) {
          const linhaW = PESOS[k][i]
          ctx!.lineWidth = 1.5
          for (let j = 0; j < linhaW.length; j++) {
            const w = linhaW[j]
            if (Math.abs(w) < 0.08) continue
            const d = posicoes[k + 1][j]
            ctx!.strokeStyle = w > 0 ? cores.azul : corRosaForte
            ctx!.beginPath()
            ctx!.moveTo(o.x + 0.5, o.y + 0.5)
            ctx!.lineTo(d.x + 0.5, d.y + 0.5)
            ctx!.stroke()
          }
        }
        if (o && k > 0) {
          const matrizAnt = PESOS[k - 1]
          ctx!.lineWidth = 1.5
          for (let prev = 0; prev < matrizAnt.length; prev++) {
            const w = matrizAnt[prev][i]
            if (Math.abs(w) < 0.08) continue
            const pAnt = posicoes[k - 1][prev]
            ctx!.strokeStyle = w > 0 ? corAcentoForte : corRosaForte
            ctx!.beginPath()
            ctx!.moveTo(pAnt.x + 0.5, pAnt.y + 0.5)
            ctx!.lineTo(o.x + 0.5, o.y + 0.5)
            ctx!.stroke()
          }
        }
      }

      // Pacotes de impulso em pixel viajando na frente da onda.
      for (let p = 0; p < pacotes.length; p++) {
        const pk = pacotes[p]
        ctx!.fillStyle = pk.cor
        ctx!.fillRect(pk.x - 1, pk.y - 1, 3, 3)
      }

      // 7. Neurônios das camadas 0, 1 e 2 (com halo em degraus sem shadowBlur).
      const tamanhos = [celular ? 6 : 8, celular ? 4 : 6, celular ? 4 : 6, celular ? 14 : 16] as const
      for (let k = 0; k < 3; k++) {
        const s = tamanhos[k]
        const passou = frente >= k
        const listaAtiv = ativacoes[k]
        for (let i = 0; i < posicoes[k].length; i++) {
          const p = posicoes[k][i]
          const a = listaAtiv[i]
          const focado = neuronioFoco?.k === k && neuronioFoco?.i === i
          const aceso = passou && a > 0.14
          if (focado) {
            desenharHaloDegraus(ctx!, p.x, p.y, s + 2, cores.estrela)
            ctx!.fillStyle = cores.estrela
          } else if (aceso) {
            const corNo = k === 0 ? cores.azul : a > 0.35 ? cores.dourado : cores.acento
            if (a > 0.28) desenharHaloDegraus(ctx!, p.x, p.y, s, corNo)
            ctx!.fillStyle = corNo
          } else {
            ctx!.fillStyle = cores.poeira
          }
          ctx!.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s)
        }
      }

      // 8. Saídas (nós grandes + caixa vencedora + barra LED + valor pt-BR + trilho até o cartão).
      const chegou = frente >= 2.85 || faseOnda >= 1
      const sSaida = tamanhos[3]
      const colLarg = Math.floor(largura / 3)

      for (let i = 0; i < SERVICOS_ORDEM.length; i++) {
        const id = SERVICOS_ORDEM[i]
        const p = posicoes[3][i]
        const corServico = coresSaida[i]
        const alvo = chegou ? resultado.saidas[i] : 0.12 + 0.55 * Math.abs(Math.sin(agora * 0.012 + i * 2.1))
        valoresExibidos[i] =
          faseOnda >= 1 ? resultado.saidas[i] : valoresExibidos[i] + (alvo - valoresExibidos[i]) * 0.25

        const ganhou = chegou && i === idxVencedora
        const naFila = emFila === id && !chegou

        // Nó de saída com moldura dupla em pixel.
        if (ganhou) {
          desenharHaloDegraus(ctx!, p.x, p.y, sSaida, corServico)
        }
        ctx!.fillStyle = corServico
        ctx!.fillRect(Math.round(p.x - sSaida / 2), Math.round(p.y - sSaida / 2), sSaida, sSaida)
        ctx!.fillStyle = cores.baixo
        ctx!.fillRect(Math.round(p.x - sSaida / 2) + 2, Math.round(p.y - sSaida / 2) + 2, sSaida - 4, sSaida - 4)
        const miolo = Math.max(2, Math.round((sSaida - 6) * Math.min(1, valoresExibidos[i] + 0.2)))
        ctx!.fillStyle = ganhou ? cores.estrela : corServico
        ctx!.fillRect(Math.round(p.x - miolo / 2), Math.round(p.y - miolo / 2), miolo, miolo)

        if (naFila) {
          ctx!.strokeStyle = cores.estrela
          ctx!.lineWidth = 1
          ctx!.strokeRect(
            Math.round(p.x - sSaida / 2) - 4.5,
            Math.round(p.y - sSaida / 2) - 4.5,
            sSaida + 9,
            sSaida + 9,
          )
        }

        // Nome do serviço centralizado abaixo do nó.
        const nome = NOMES_CURTOS[i]
        const tamNome = celular ? 13 : 15
        ctx!.font = `700 ${tamNome}px ${fonte}`
        ctx!.textAlign = 'center'
        ctx!.textBaseline = 'middle'
        const nomeY = p.y + sSaida / 2 + 19
        const lw = Math.ceil(ctx!.measureText(nome).width)
        const caixaW = Math.min(colLarg - 8, lw + 14)

        if (ganhou) {
          ctx!.fillStyle = corServico
          ctx!.fillRect(Math.round(p.x - caixaW / 2), Math.round(nomeY - 11), caixaW, 22)
          ctx!.fillStyle = cores.baixo
        } else {
          if (naFila) {
            ctx!.strokeStyle = corServico
            ctx!.lineWidth = 1
            ctx!.strokeRect(Math.round(p.x - caixaW / 2) + 0.5, Math.round(nomeY - 11) + 0.5, caixaW - 1, 21)
          }
          ctx!.fillStyle = cores.texto
        }
        ctx!.fillText(nome, p.x, nomeY + 1)

        // Barra LED de 5 px com segmentos de pixel.
        const barraW = Math.min(celular ? 74 : 112, colLarg - 16)
        const barraX = Math.round(p.x - barraW / 2)
        const barraY = Math.round(nomeY + 18)
        ctx!.fillStyle = cores.linha
        ctx!.fillRect(barraX, barraY, barraW, 5)
        const preench = Math.max(2, Math.round(barraW * Math.min(1, Math.max(0, valoresExibidos[i]))))
        ctx!.fillStyle = corServico
        ctx!.fillRect(barraX, barraY, preench, 5)
        // Divisórias de pixel estilo medidor segmentado.
        ctx!.fillStyle = cores.baixo
        for (let sx = barraX + 8; sx < barraX + barraW - 4; sx += 8) {
          ctx!.fillRect(sx, barraY, 1, 5)
        }

        // Valor formatado em pt-BR (ex.: 0,96).
        const valY = barraY + 16
        ctx!.font = `700 ${celular ? 12 : 13}px ${fonte}`
        ctx!.fillStyle = ganhou ? corServico : cores.suave
        ctx!.fillText(formatarPtBr(valoresExibidos[i]), p.x, valY)

        // Trilho vertical ligando a saída vencedora até a base do canvas (no desktop encontra o cartão).
        if (!celular) {
          ctx!.fillStyle = ganhou ? corServico : corAcentoMedia
          if (ganhou) {
            ctx!.fillRect(Math.round(p.x - 1), valY + 11, 2, Math.max(4, altura - (valY + 11)))
          }
        }
      }
      ctx!.textAlign = 'left'
    }

    function pararAnimacao() {
      if (quadro) {
        cancelAnimationFrame(quadro)
        quadro = 0
      }
    }

    function agendarEspera() {
      window.clearTimeout(timerEspera)
      const restante = Math.max(0, ligadaAte - performance.now())
      if (restante <= 0) return
      timerEspera = window.setTimeout(() => {
        if (!quadro) desenhar(performance.now())
      }, restante + 40)
    }

    function publicarVencedora(v: Servico) {
      if (ultimoVencedorPublicado !== v) {
        ultimoVencedorPublicado = v
        callbacksRef.current.aoVencer(v)
      }
    }

    function iniciarPassadaAnimada(res: ResultadoPassada, aoTerminar?: () => void) {
      const token = ++geracaoLeitura
      resultado = res
      emFila = null
      const agora = performance.now()
      ligadaAte = agora + LIGADA_MS
      callbacksRef.current.aoLigar(ligadaAte)
      agendarEspera()

      if (!ativo) {
        faseVarredura = 1
        faseOnda = 1
        valoresExibidos = [...res.saidas]
        desenhar(agora)
        publicarVencedora(res.vencedora)
        callbacksRef.current.aoLendo(null)
        aoTerminar?.()
        return
      }

      inicioLeitura = agora
      faseVarredura = 0
      faseOnda = 0
      pararAnimacao()

      const tique = (t: number) => {
        if (token !== geracaoLeitura) return
        const dt = t - inicioLeitura
        faseVarredura = Math.min(1, dt / VARREDURA_MS)
        faseOnda = dt <= VARREDURA_MS ? 0 : Math.min(1, (dt - VARREDURA_MS) / ONDA_MS)
        desenhar(t)
        if (faseOnda < 1) {
          quadro = requestAnimationFrame(tique)
        } else {
          quadro = 0
          valoresExibidos = [...resultado.saidas]
          desenhar(t)
          publicarVencedora(resultado.vencedora)
          callbacksRef.current.aoLendo(null)
          aoTerminar?.()
        }
      }
      quadro = requestAnimationFrame(tique)
    }

    function dispararServico(servico: Servico, origem: 'usuario' | 'ciclo', aoTerminar?: () => void) {
      const token = ++geracaoLeitura
      if (origem === 'usuario') {
        cicloCancelado = true
        window.clearTimeout(timerCiclo)
      }
      servicoAtual = servico
      neuronioFoco = null
      const proximo = passada(servico, semente++)
      callbacksRef.current.aoLendo(servico)

      if (!ativo) {
        // Movimento reduzido: resultado imediato no mesmo quadro; o Dendê anda sem bloquear a rede.
        resultado = proximo
        emFila = null
        faseVarredura = 1
        faseOnda = 1
        valoresExibidos = [...proximo.saidas]
        desenhar(performance.now())
        publicarVencedora(proximo.vencedora)
        if (origem === 'usuario') {
          callbacksRef.current.aoPedirOperador(true, () => {
            pulsoConector = performance.now()
          })
        }
        return
      }

      // Mostra imediatamente o ícone escolhido e contorna a saída "na fila" no mesmo quadro.
      resultado = proximo
      emFila = servico
      faseVarredura = 0
      faseOnda = 0
      const agora = performance.now()
      desenhar(agora)

      // Se a rede já está ligada, a leitura nova começa na hora sem esperar o Dendê andar.
      if (agora < ligadaAte) {
        iniciarPassadaAnimada(proximo, aoTerminar)
        return
      }

      callbacksRef.current.aoPedirOperador(origem === 'usuario', () => {
        if (token !== geracaoLeitura) return
        pulsoConector = performance.now()
        iniciarPassadaAnimada(proximo, aoTerminar)
      })
    }

    function rodarCicloAutomatico(indice = 0) {
      if (!ativo || cicloCancelado || indice >= SERVICOS_ORDEM.length) return
      dispararServico(SERVICOS_ORDEM[indice], 'ciclo', () => {
        if (cicloCancelado || indice + 1 >= SERVICOS_ORDEM.length) return
        timerCiclo = window.setTimeout(() => {
          if (!document.hidden && visivel && !cicloCancelado) {
            rodarCicloAutomatico(indice + 1)
          }
        }, INTERVALO_CICLO_MS)
      })
    }

    function medir() {
      const caixa = canvas!.getBoundingClientRect()
      const largura = Math.max(240, Math.round(caixa.width))
      const altura = Math.max(420, Math.round(caixa.height))
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas!.width = Math.round(largura * dpr)
      canvas!.height = Math.round(altura * dpr)
      fonte = getComputedStyle(canvas!).fontFamily
      geo = calcularGeometria(largura, altura)
      publicarPosicaoOperador(geo)
      desenharBase()
      desenhar(performance.now())
    }

    function agendarMedir() {
      if (resizeRaf) return
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0
        medir()
      })
    }

    // Interações diretas por clique/toque no canvas: sensor 12x12, saídas e neurônios.
    function hitTest(x: number, y: number) {
      if (!geo) return null
      const { sensor, caixasSaida, posicoes } = geo
      if (x >= sensor.x - 4 && x <= sensor.x + sensor.w + 4 && y >= sensor.y - 4 && y <= sensor.y + sensor.h + 4) {
        const col = Math.min(GRADE - 1, Math.max(0, Math.floor((x - sensor.x) / sensor.passo)))
        const lin = Math.min(GRADE - 1, Math.max(0, Math.floor((y - sensor.y) / sensor.passo)))
        return { tipo: 'pixel' as const, lin, col }
      }
      for (let i = 0; i < caixasSaida.length; i++) {
        const c = caixasSaida[i]
        if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
          return { tipo: 'saida' as const, servico: SERVICOS_ORDEM[i] }
        }
      }
      for (let k = 0; k < 3; k++) {
        for (let i = 0; i < posicoes[k].length; i++) {
          const p = posicoes[k][i]
          if (Math.abs(x - p.x) <= 7 && Math.abs(y - p.y) <= 7) {
            return { tipo: 'neuronio' as const, k, i }
          }
        }
      }
      return null
    }

    motorRef.current = {
      executarAcao(a: AcaoRede) {
        if (a.tipo === 'servico') {
          dispararServico(a.servico, a.origem)
          return
        }
        // Injeta 2 pixels de ruído no serviço atual e recalcula ao vivo.
        cicloCancelado = true
        window.clearTimeout(timerCiclo)
        const novo = passada(servicoAtual, semente++, 2)
        callbacksRef.current.aoLendo(servicoAtual)
        iniciarPassadaAnimada(novo)
      },
      clicar(x: number, y: number) {
        const alvo = hitTest(x, y)
        if (!alvo) {
          if (neuronioFoco) {
            neuronioFoco = null
            desenhar(performance.now())
          }
          return
        }
        if (alvo.tipo === 'saida') {
          callbacksRef.current.aoSelecionarSaida(alvo.servico)
          dispararServico(alvo.servico, 'usuario')
          return
        }
        if (alvo.tipo === 'pixel') {
          cicloCancelado = true
          window.clearTimeout(timerCiclo)
          const gradeEditada = resultado.grade.map((linha, l) => {
            if (l !== alvo.lin) return linha
            const chars = [...linha]
            chars[alvo.col] = chars[alvo.col] === '#' ? '.' : '#'
            return chars.join('')
          })
          // Marca exatamente os pixels que diferem do ícone limpo de `servicoAtual`.
          const limpo = ICONES[servicoAtual]
          const trocados: PixelCoord[] = []
          for (let l = 0; l < GRADE; l++) {
            for (let c = 0; c < GRADE; c++) {
              if (gradeEditada[l][c] !== limpo[l][c]) trocados.push([l, c])
            }
          }
          const recalculado = passadaGrade(gradeEditada, trocados)
          callbacksRef.current.aoLendo(recalculado.vencedora)
          iniciarPassadaAnimada(recalculado)
          return
        }
        // Clique em neurônio: alterna destaque de sinapses daquele nó.
        if (neuronioFoco?.k === alvo.k && neuronioFoco?.i === alvo.i) {
          neuronioFoco = null
        } else {
          neuronioFoco = { k: alvo.k, i: alvo.i }
        }
        desenhar(performance.now())
      },
      mover(x: number, y: number) {
        return hitTest(x, y) !== null
      },
    }

    const resizeObserver = new ResizeObserver(agendarMedir)
    resizeObserver.observe(canvas)
    if (gradeRef.current) resizeObserver.observe(gradeRef.current)

    const intersectionObserver = new IntersectionObserver(
      (entradasObs) => {
        visivel = entradasObs.some((e) => e.isIntersecting)
        if (visivel && ativo && !cicloIniciado && !cicloCancelado) {
          cicloIniciado = true
          rodarCicloAutomatico(0)
        }
      },
      { threshold: 0.2 },
    )
    intersectionObserver.observe(canvas)

    void document.fonts?.ready.then(() => {
      if (canvasRef.current) agendarMedir()
    })

    // Estado inicial assentado com o ícone limpo de "site" (já completo sem onda e em movimento reduzido).
    medir()
    publicarVencedora(resultado.vencedora)

    return () => {
      geracaoLeitura++
      cicloCancelado = true
      pararAnimacao()
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      window.clearTimeout(timerCiclo)
      window.clearTimeout(timerEspera)
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      motorRef.current = null
    }
  }, [ativo, palcoRef, gradeRef])

  useEffect(() => {
    if (!acao) return
    motorRef.current?.executarAcao(acao)
  }, [acao])

  const aoClicar = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    motorRef.current?.clicar(e.clientX - rect.left, e.clientY - rect.top)
  }

  const aoMover = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== 'mouse') return
    const rect = e.currentTarget.getBoundingClientRect()
    const interativo = motorRef.current?.mover(e.clientX - rect.left, e.clientY - rect.top) ?? false
    e.currentTarget.style.cursor = interativo ? 'pointer' : 'default'
  }

  return (
    <canvas
      ref={canvasRef}
      className="sinapse-rede"
      aria-hidden="true"
      onPointerUp={aoClicar}
      onPointerMove={aoMover}
    />
  )
}
