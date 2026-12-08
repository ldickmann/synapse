'use client'

import { useEffect, useRef, type PointerEvent } from 'react'
import type { Servico } from '@/lib/oferta'
import { desenharBaseRede } from './rede/base'
import { desenharQuadroRede } from './rede/desenho'
import {
  calcularGeometria,
  calcularPistaOperador,
  celulaDoSensor,
  hitTestRede,
  type AlvoToqueRede,
  type GeometriaRede,
} from './rede/geometria'
import {
  entradas,
  GRADE,
  ICONES,
  passada,
  passadaGrade,
  SERVICOS_ORDEM,
  type PixelCoord,
  type ResultadoPassada,
} from './rede/modelo'
import { lerPaletaRede, type PaletaRede } from './rede/paleta'
import { prepararCachePassada, type CachePassada } from './rede/sinapses'

// Camada React do canvas da rede vertical: concentra apenas ciclo de vida, observers, relógio da
// onda e despacho de cliques e hover; paleta, geometria, modelo, sinapses, base e desenho vivem em `componentes/rede/*`.

const VARREDURA_MS = 408
const ONDA_MS = 960
const LIGADA_MS = 8500
const INTERVALO_CICLO_MS = 650
const LIMIAR_ARRASTO_PX = 8
const BREAKPOINT_CARTOES_PX = 900

/** Ação enviada por `Servicos` ao canvas da rede (seleção de serviço, injeção de ruído ou restauração). */
export type AcaoRede =
  | { readonly id: number; readonly tipo: 'servico'; readonly servico: Servico }
  | { readonly id: number; readonly tipo: 'ruido' }
  | { readonly id: number; readonly tipo: 'restaurar' }

/** Telemetria viva do sensor 12×12 e da classificação atual publicada para `Servicos`. */
export type TelemetriaRede = {
  readonly trocados: number
  readonly servico: Servico
  readonly vencedora: Servico
  readonly confianca: number
  readonly origem: 'ciclo' | 'usuario' | 'pintura' | 'ruido' | 'restaurar'
}

type ValorPixel = '#' | '.'

type TracoPintura = {
  readonly pointerId: number
  readonly valor: ValorPixel
  readonly visitadas: Set<string>
  mudouDuranteArrasto: boolean
}

type MotorRede = {
  executarAcao: (acao: AcaoRede) => void
  clicar: (x: number, y: number) => void
  iniciarPintura: (x: number, y: number) => { readonly valor: ValorPixel; readonly chave: string } | null
  pintarCelula: (x: number, y: number, valor: ValorPixel, visitadas: Set<string>) => boolean
  finalizarPintura: (arrastouMaisDeUm: boolean) => void
  mover: (x: number, y: number) => boolean
  sairHover: () => void
}

function chaveAlvo(alvo: AlvoToqueRede | null): string {
  if (alvo === null) return ''
  if (alvo.tipo === 'pixel') return `p:${alvo.lin}:${alvo.col}`
  if (alvo.tipo === 'saida') return `s:${alvo.servico}`
  return `n:${alvo.k}:${alvo.i}`
}

type MedidasDom = {
  largura: number
  altura: number
  dpr: number
  fonte: string
  alinhado: boolean
  saidasX: readonly [number, number, number] | null
}

function lerMedidasDom(canvas: HTMLCanvasElement, grade: HTMLDivElement | null): MedidasDom {
  const caixa = canvas.getBoundingClientRect()
  const largura = Math.max(240, Math.round(caixa.width))
  const altura = Math.max(420, Math.round(caixa.height))
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const fonte = getComputedStyle(canvas).fontFamily
  const alinhado = window.innerWidth >= BREAKPOINT_CARTOES_PX && grade !== null && caixa.width > 0

  let saidasX: readonly [number, number, number] | null = null
  if (alinhado && grade !== null) {
    const centros: number[] = []
    for (const id of SERVICOS_ORDEM) {
      const el = grade.querySelector<HTMLElement>(`.sinapse-servico[data-servico="${id}"]`)
      if (el === null) break
      const r = el.getBoundingClientRect()
      centros.push(Math.max(48, Math.min(largura - 48, r.left + r.width / 2 - caixa.left)))
    }
    const c0 = centros[0]
    const c1 = centros[1]
    const c2 = centros[2]
    if (c0 !== undefined && c1 !== undefined && c2 !== undefined) saidasX = [c0, c1, c2]
  }

  return { largura, altura, dpr, fonte, alinhado: saidasX !== null, saidasX }
}

function chaveMedidas(m: MedidasDom): string {
  const sx = m.saidasX ? m.saidasX.map((v) => Math.round(v)).join(',') : ''
  return `${m.largura}x${m.altura}@${m.dpr}|${m.fonte}|${m.alinhado ? '1' : '0'}|${sx}`
}

function valoresIniciais(res: ResultadoPassada): [number, number, number] {
  return [res.saidas[0] ?? 0, res.saidas[1] ?? 0, res.saidas[2] ?? 0]
}

function confiancaDaVencedora(res: ResultadoPassada): number {
  const idx = SERVICOS_ORDEM.indexOf(res.vencedora)
  const bruto = idx >= 0 ? (res.saidas[idx] ?? 0) : 0
  return Math.max(0, Math.min(100, Math.round((Number.isFinite(bruto) ? bruto : 0) * 100)))
}

function calcularTrocados(gradeEditada: readonly string[], servicoBase: Servico): PixelCoord[] {
  const limpo = ICONES[servicoBase]
  const trocados: PixelCoord[] = []
  for (let l = 0; l < GRADE; l++) {
    const linhaAtual = gradeEditada[l] ?? ''
    const linhaLimpa = limpo[l] ?? ''
    for (let c = 0; c < GRADE; c++) {
      if (linhaAtual[c] !== linhaLimpa[c]) trocados.push([l, c])
    }
  }
  return trocados
}

function alterarPixelGrade(grade: readonly string[], lin: number, col: number, valor: ValorPixel): string[] {
  return grade.map((linha, l) => {
    if (l !== lin) return linha
    const chars = [...linha]
    if (col >= 0 && col < chars.length) chars[col] = valor
    return chars.join('')
  })
}

/**
 * Canvas 2D interativo da rede neural vertical de Serviços (`aria-hidden="true"` para preservar X3).
 * Roda um ciclo finito de 3 ícones quando entra na tela (`IntersectionObserver`), responde a chaves,
 * cartões, pintura contínua 12×12 via sobreposição `.sinapse-sensor-toque` (sem `preventDefault` em
 * `touchmove`, G15), botão `Restaurar` e neurônios. Publica a pista do Dendê operador e a geometria
 * do sensor via custom properties em `palcoRef`. Com `ativo === false` (movimento reduzido, X4/G7),
 * assenta os resultados imediatamente sem onda nem timers de redesenho tardio.
 */
export function Rede({
  ativo,
  acao,
  palcoRef,
  gradeRef,
  aoPedirOperador,
  aoLendo,
  aoVencer,
  aoLigadaMudar,
  aoTelemetriaMudar,
  aoPulsoSaida,
}: {
  readonly ativo: boolean
  readonly acao: AcaoRede | null
  readonly palcoRef: React.RefObject<HTMLDivElement | null>
  readonly gradeRef: React.RefObject<HTMLDivElement | null>
  readonly aoPedirOperador: (rapido: boolean, servico: Servico, aoEncostar: () => void) => void
  readonly aoLendo: (servico: Servico | null) => void
  readonly aoVencer: (servico: Servico) => void
  readonly aoLigadaMudar: (ligada: boolean) => void
  readonly aoTelemetriaMudar?: (telemetria: TelemetriaRede) => void
  readonly aoPulsoSaida?: (vencedora: Servico) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sensorRef = useRef<HTMLDivElement>(null)
  const toqueInicioRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const tracoRef = useRef<TracoPintura | null>(null)
  const motorRef = useRef<MotorRede | null>(null)
  const callbacksRef = useRef({ aoPedirOperador, aoLendo, aoVencer, aoLigadaMudar, aoTelemetriaMudar, aoPulsoSaida })

  useEffect(() => {
    callbacksRef.current = { aoPedirOperador, aoLendo, aoVencer, aoLigadaMudar, aoTelemetriaMudar, aoPulsoSaida }
  }, [aoPedirOperador, aoLendo, aoVencer, aoLigadaMudar, aoTelemetriaMudar, aoPulsoSaida])

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    const ctx = canvas.getContext('2d')
    if (ctx === null) return

    let montado = true
    let pronto = false
    let paleta: PaletaRede | null = null
    let fonte = 'sans-serif'
    let dpr = 1
    let geo: GeometriaRede | null = null
    let base: HTMLCanvasElement | null = null
    let ultimaChaveMedida = ''
    let quadro = 0
    let resizeRaf = 0
    let visivel = false
    let cicloCancelado = false
    let proximoIndiceCiclo = 0
    let cicloEmAndamento = false
    let timerCiclo = 0
    let timerEspera = 0
    let geracaoLeitura = 0
    let semente = 1
    let resizeObserver: ResizeObserver | null = null
    let intersectionObserver: IntersectionObserver | null = null

    let servicoAtual: Servico = 'site'
    let resultado: ResultadoPassada | null = null
    let cache: CachePassada | null = null
    let emFila: Servico | null = null
    let ligadaAte = 0
    let faseVarredura = 1
    let faseOnda = 1
    let inicioLeitura = 0
    let ultimoFrameT = 0
    let pulsoConector = -Infinity
    let valoresExibidos: [number, number, number] = [0.95, 0.025, 0.025]
    let neuronioFoco: { readonly k: 0 | 1 | 2; readonly i: number } | null = null
    let alvoHover: AlvoToqueRede | null = null
    let ultimoVencedorPublicado: Servico | null = null

    const garantirEstadoInicial = (): { readonly res: ResultadoPassada; readonly ch: CachePassada } => {
      if (resultado === null || cache === null) {
        resultado = passada('site', 0, 0)
        cache = prepararCachePassada(resultado)
        valoresExibidos = valoresIniciais(resultado)
      }
      return { res: resultado, ch: cache }
    }

    const pararAnimacao = () => {
      if (quadro !== 0) {
        cancelAnimationFrame(quadro)
        quadro = 0
      }
    }

    const desenhar = (agora: number) => {
      if (!montado || geo === null || base === null || paleta === null || resultado === null || cache === null) return
      const linhasLidas = Math.min(GRADE, Math.ceil(faseVarredura * GRADE))
      const xParcial = faseVarredura < 1 ? entradas(resultado.grade, linhasLidas) : resultado.x
      desenharQuadroRede(ctx, base, dpr, {
        geo,
        paleta,
        fonte,
        agora,
        ligada: agora < ligadaAte,
        pulsoConector,
        faseVarredura,
        faseOnda,
        resultado,
        cache,
        xParcial,
        valoresExibidos,
        emFila,
        neuronioFoco,
        alvoHover,
      })
    }

    const atualizarResultado = (novo: ResultadoPassada) => {
      resultado = novo
      cache = prepararCachePassada(novo)
    }

    const publicarVencedora = (v: Servico) => {
      if (ultimoVencedorPublicado !== v) {
        ultimoVencedorPublicado = v
        callbacksRef.current.aoVencer(v)
      }
    }

    const publicarTelemetria = (res: ResultadoPassada, origem: TelemetriaRede['origem']) => {
      callbacksRef.current.aoTelemetriaMudar?.({
        trocados: res.trocados.length,
        servico: servicoAtual,
        vencedora: res.vencedora,
        confianca: confiancaDaVencedora(res),
        origem,
      })
    }

    const cancelarCiclo = () => {
      cicloCancelado = true
      cicloEmAndamento = false
      window.clearTimeout(timerCiclo)
    }

    const agendarEspera = () => {
      window.clearTimeout(timerEspera)
      const restante = Math.max(0, ligadaAte - performance.now())
      if (restante <= 0) return
      timerEspera = window.setTimeout(() => {
        if (!montado) return
        callbacksRef.current.aoLigadaMudar(false)
        if (quadro === 0) desenhar(performance.now())
      }, restante + 40)
    }

    const iniciarPassadaAnimada = (
      res: ResultadoPassada,
      origemTelemetria: TelemetriaRede['origem'],
      aoTerminar?: () => void,
    ) => {
      const token = ++geracaoLeitura
      atualizarResultado(res)
      emFila = null
      const agora = performance.now()

      if (!ativo) {
        // Movimento reduzido: assenta no mesmo quadro sem agendar timers de redesenho tardio (G7/X4).
        faseVarredura = 1
        faseOnda = 1
        valoresExibidos = valoresIniciais(res)
        desenhar(agora)
        publicarVencedora(res.vencedora)
        publicarTelemetria(res, origemTelemetria)
        callbacksRef.current.aoPulsoSaida?.(res.vencedora)
        callbacksRef.current.aoLendo(null)
        aoTerminar?.()
        return
      }

      ligadaAte = agora + LIGADA_MS
      callbacksRef.current.aoLigadaMudar(true)
      agendarEspera()
      inicioLeitura = agora
      ultimoFrameT = agora
      faseVarredura = 0
      faseOnda = 0
      pararAnimacao()

      const tique = (t: number) => {
        if (!montado || token !== geracaoLeitura || resultado === null) return
        const dt = Math.max(0, t - inicioLeitura)
        const passoDt = Math.max(0, t - ultimoFrameT)
        ultimoFrameT = t
        faseVarredura = Math.min(1, dt / VARREDURA_MS)
        faseOnda = dt <= VARREDURA_MS ? 0 : Math.min(1, (dt - VARREDURA_MS) / ONDA_MS)

        const chegou = faseOnda * 3.35 >= 2.85 || faseOnda >= 1
        const fator = 1 - Math.exp(-passoDt / 75)
        for (let i = 0; i < 3; i++) {
          const alvo = chegou ? (resultado.saidas[i] ?? 0) : 0.12 + 0.55 * Math.abs(Math.sin(t * 0.012 + i * 2.1))
          const atual = valoresExibidos[i] ?? 0
          valoresExibidos[i] = faseOnda >= 1 ? (resultado.saidas[i] ?? 0) : atual + (alvo - atual) * fator
        }

        desenhar(t)
        if (faseOnda < 1) {
          quadro = requestAnimationFrame(tique)
        } else {
          quadro = 0
          valoresExibidos = valoresIniciais(resultado)
          desenhar(t)
          publicarVencedora(resultado.vencedora)
          publicarTelemetria(resultado, origemTelemetria)
          callbacksRef.current.aoPulsoSaida?.(resultado.vencedora)
          callbacksRef.current.aoLendo(null)
          aoTerminar?.()
        }
      }
      quadro = requestAnimationFrame(tique)
    }

    const dispararServico = (servico: Servico, origem: 'usuario' | 'ciclo', aoTerminar?: () => void) => {
      const token = ++geracaoLeitura
      if (origem === 'usuario') cancelarCiclo()
      servicoAtual = servico
      neuronioFoco = null
      const proximo = passada(servico, semente++, 0)
      callbacksRef.current.aoLendo(servico)

      if (!ativo) {
        atualizarResultado(proximo)
        emFila = null
        faseVarredura = 1
        faseOnda = 1
        valoresExibidos = valoresIniciais(proximo)
        desenhar(performance.now())
        publicarVencedora(proximo.vencedora)
        publicarTelemetria(proximo, origem)
        callbacksRef.current.aoPulsoSaida?.(proximo.vencedora)
        callbacksRef.current.aoLendo(null)
        if (origem === 'usuario') {
          callbacksRef.current.aoPedirOperador(true, servico, () => {})
        }
        return
      }

      atualizarResultado(proximo)
      emFila = servico
      faseVarredura = 0
      faseOnda = 0
      const agora = performance.now()
      desenhar(agora)

      if (agora < ligadaAte) {
        iniciarPassadaAnimada(proximo, origem, aoTerminar)
        return
      }

      callbacksRef.current.aoPedirOperador(origem === 'usuario', servico, () => {
        if (!montado || token !== geracaoLeitura) return
        pulsoConector = performance.now()
        iniciarPassadaAnimada(proximo, origem, aoTerminar)
      })
    }

    const avancarCicloAutomatico = () => {
      if (!montado || !ativo || cicloCancelado || cicloEmAndamento || document.hidden || !visivel) return
      const proximoServico = SERVICOS_ORDEM[proximoIndiceCiclo]
      if (proximoServico === undefined) return
      cicloEmAndamento = true
      dispararServico(proximoServico, 'ciclo', () => {
        if (!montado) return
        cicloEmAndamento = false
        proximoIndiceCiclo++
        if (cicloCancelado || proximoIndiceCiclo >= SERVICOS_ORDEM.length) return
        timerCiclo = window.setTimeout(() => {
          if (montado) avancarCicloAutomatico()
        }, INTERVALO_CICLO_MS)
      })
    }

    const medir = () => {
      if (!montado || paleta === null) return
      // Lê todas as geometrias DOM antes de escrever no canvas ou em custom properties (sem layout thrashing).
      const medidas = lerMedidasDom(canvas, gradeRef.current)
      const chave = chaveMedidas(medidas)
      if (chave === ultimaChaveMedida && base !== null) return
      ultimaChaveMedida = chave

      dpr = medidas.dpr
      fonte = medidas.fonte
      alvoHover = null
      canvas.width = Math.round(medidas.largura * dpr)
      canvas.height = Math.round(medidas.altura * dpr)
      geo = calcularGeometria(medidas.largura, medidas.altura, medidas.saidasX, medidas.alinhado)

      const palco = palcoRef.current
      if (palco !== null) {
        const { inicioX, destinoX, destinoY } = calcularPistaOperador(geo)
        palco.style.setProperty('--leitor-inicio', `${inicioX}px`)
        palco.style.setProperty('--leitor-x', `${destinoX}px`)
        palco.style.setProperty('--leitor-y', `${destinoY}px`)
        palco.style.setProperty('--sensor-x', `${geo.sensor.x}px`)
        palco.style.setProperty('--sensor-y', `${geo.sensor.y}px`)
        palco.style.setProperty('--sensor-w', `${geo.sensor.w}px`)
        palco.style.setProperty('--sensor-h', `${geo.sensor.h}px`)
      }

      const offscreen = document.createElement('canvas')
      offscreen.width = canvas.width
      offscreen.height = canvas.height
      const bCtx = offscreen.getContext('2d')
      if (bCtx !== null) {
        bCtx.scale(dpr, dpr)
        desenharBaseRede(bCtx, geo, paleta, fonte)
        base = offscreen
      }
      desenhar(performance.now())
    }

    const agendarMedir = () => {
      if (!montado || !pronto || resizeRaf !== 0) return
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0
        if (montado) medir()
      })
    }

    /** Adia cálculo inicial, medição DOM e base offscreen até a seção se aproximar da tela ou receber interação (TBT/G8). */
    const garantirPronto = (sincrono = true) => {
      if (!montado || pronto) return
      pronto = true
      const estadoInicial = garantirEstadoInicial()
      publicarVencedora(estadoInicial.res.vencedora)
      paleta = lerPaletaRede(document.documentElement)

      resizeObserver = new ResizeObserver(agendarMedir)
      resizeObserver.observe(canvas)
      if (gradeRef.current !== null) resizeObserver.observe(gradeRef.current)

      intersectionObserver = new IntersectionObserver(
        (entradasObs) => {
          visivel = entradasObs.some((e) => e.isIntersecting)
          if (visivel) avancarCicloAutomatico()
        },
        { threshold: 0.2 },
      )
      intersectionObserver.observe(canvas)

      void document.fonts?.ready.then(() => {
        if (montado) agendarMedir()
      })

      if (sincrono) medir()
      else agendarMedir()
    }

    const aplicarEdicaoPixel = (lin: number, col: number, valor: ValorPixel, imediato: boolean) => {
      const { res } = garantirEstadoInicial()
      cancelarCiclo()
      const gradeEditada = alterarPixelGrade(res.grade, lin, col, valor)
      const trocados = calcularTrocados(gradeEditada, servicoAtual)
      const recalculado = passadaGrade(gradeEditada, trocados)

      if (imediato) {
        geracaoLeitura++
        pararAnimacao()
        atualizarResultado(recalculado)
        emFila = null
        faseVarredura = 1
        faseOnda = 1
        valoresExibidos = valoresIniciais(recalculado)
        const agora = performance.now()
        if (ativo) {
          ligadaAte = Math.max(ligadaAte, agora + LIGADA_MS)
          callbacksRef.current.aoLigadaMudar(true)
          agendarEspera()
        }
        desenhar(agora)
        publicarVencedora(recalculado.vencedora)
        publicarTelemetria(recalculado, 'pintura')
        callbacksRef.current.aoLendo(null)
        return
      }

      callbacksRef.current.aoLendo(recalculado.vencedora)
      publicarTelemetria(recalculado, 'pintura')
      iniciarPassadaAnimada(recalculado, 'pintura')
    }

    motorRef.current = {
      executarAcao(a: AcaoRede) {
        garantirPronto()
        if (a.tipo === 'servico') {
          dispararServico(a.servico, 'usuario')
          return
        }
        cancelarCiclo()
        if (a.tipo === 'restaurar') {
          const limpo = passada(servicoAtual, 0, 0)
          callbacksRef.current.aoLendo(limpo.vencedora)
          publicarTelemetria(limpo, 'restaurar')
          iniciarPassadaAnimada(limpo, 'restaurar')
          return
        }
        const novo = passada(servicoAtual, semente++, 2)
        callbacksRef.current.aoLendo(novo.vencedora)
        publicarTelemetria(novo, 'ruido')
        iniciarPassadaAnimada(novo, 'ruido')
      },
      clicar(x: number, y: number) {
        garantirPronto()
        if (geo === null) return
        const alvo = hitTestRede(geo, x, y)
        if (alvo === null) {
          if (neuronioFoco !== null) {
            neuronioFoco = null
            desenhar(performance.now())
          }
          return
        }
        if (alvo.tipo === 'saida') {
          dispararServico(alvo.servico, 'usuario')
          return
        }
        if (alvo.tipo === 'pixel') {
          const { res } = garantirEstadoInicial()
          const linha = res.grade[alvo.lin] ?? ''
          const valor: ValorPixel = linha[alvo.col] === '#' ? '.' : '#'
          aplicarEdicaoPixel(alvo.lin, alvo.col, valor, false)
          return
        }
        neuronioFoco = neuronioFoco?.k === alvo.k && neuronioFoco?.i === alvo.i ? null : { k: alvo.k, i: alvo.i }
        desenhar(performance.now())
      },
      iniciarPintura(x: number, y: number) {
        garantirPronto()
        if (geo === null) return null
        const celula = celulaDoSensor(geo, x, y, 0)
        if (celula === null) return null
        const { res } = garantirEstadoInicial()
        const linha = res.grade[celula.lin] ?? ''
        const valor: ValorPixel = linha[celula.col] === '#' ? '.' : '#'
        aplicarEdicaoPixel(celula.lin, celula.col, valor, false)
        return { valor, chave: `${celula.lin}:${celula.col}` }
      },
      pintarCelula(x: number, y: number, valor: ValorPixel, visitadas: Set<string>) {
        if (geo === null) return false
        const celula = celulaDoSensor(geo, x, y, 0)
        if (celula === null) return false
        const chave = `${celula.lin}:${celula.col}`
        if (visitadas.has(chave)) return false
        visitadas.add(chave)
        aplicarEdicaoPixel(celula.lin, celula.col, valor, true)
        return true
      },
      finalizarPintura(arrastouMaisDeUm: boolean) {
        if (!arrastouMaisDeUm || resultado === null) return
        callbacksRef.current.aoLendo(resultado.vencedora)
        iniciarPassadaAnimada(resultado, 'pintura')
      },
      mover(x: number, y: number) {
        if (geo === null) return false
        const proximo = hitTestRede(geo, x, y)
        if (chaveAlvo(proximo) !== chaveAlvo(alvoHover)) {
          alvoHover = proximo
          if (quadro === 0) desenhar(performance.now())
        }
        return proximo !== null
      },
      sairHover() {
        if (alvoHover !== null) {
          alvoHover = null
          if (quadro === 0) desenhar(performance.now())
        }
      },
    }

    const observadorProximidade = new IntersectionObserver(
      (entradasObs) => {
        if (entradasObs.some((e) => e.isIntersecting)) {
          observadorProximidade.disconnect()
          garantirPronto(false)
        }
      },
      { rootMargin: '60px 0px' },
    )
    observadorProximidade.observe(canvas)

    const aoMudarVisibilidade = () => {
      if (!document.hidden && visivel) avancarCicloAutomatico()
    }
    document.addEventListener('visibilitychange', aoMudarVisibilidade)

    return () => {
      montado = false
      geracaoLeitura++
      cicloCancelado = true
      cicloEmAndamento = false
      pararAnimacao()
      if (resizeRaf !== 0) cancelAnimationFrame(resizeRaf)
      window.clearTimeout(timerCiclo)
      window.clearTimeout(timerEspera)
      document.removeEventListener('visibilitychange', aoMudarVisibilidade)
      observadorProximidade.disconnect()
      resizeObserver?.disconnect()
      intersectionObserver?.disconnect()
      motorRef.current = null
      callbacksRef.current.aoLigadaMudar(false)
      callbacksRef.current.aoLendo(null)
    }
  }, [ativo, palcoRef, gradeRef])

  useEffect(() => {
    if (acao !== null) motorRef.current?.executarAcao(acao)
  }, [acao])

  useEffect(() => {
    const encerrarTraco = (e: globalThis.PointerEvent) => {
      const traco = tracoRef.current
      if (traco === null || traco.pointerId !== e.pointerId) return
      tracoRef.current = null
      motorRef.current?.finalizarPintura(traco.mudouDuranteArrasto)
    }
    window.addEventListener('pointerup', encerrarTraco, { passive: true })
    window.addEventListener('pointercancel', encerrarTraco, { passive: true })
    return () => {
      window.removeEventListener('pointerup', encerrarTraco)
      window.removeEventListener('pointercancel', encerrarTraco)
      tracoRef.current = null
    }
  }, [])

  const aoPressionarSensor = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
    const canvas = canvasRef.current
    if (canvas === null) return
    const rect = canvas.getBoundingClientRect()
    const iniciado = motorRef.current?.iniciarPintura(e.clientX - rect.left, e.clientY - rect.top)
    if (!iniciado) return
    tracoRef.current = {
      pointerId: e.pointerId,
      valor: iniciado.valor,
      visitadas: new Set([iniciado.chave]),
      mudouDuranteArrasto: false,
    }
  }

  const aoMoverSensor = (e: PointerEvent<HTMLDivElement>) => {
    const canvas = canvasRef.current
    if (canvas === null) return
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const traco = tracoRef.current

    if (traco !== null && traco.pointerId === e.pointerId) {
      const sob = document.elementFromPoint(e.clientX, e.clientY)
      if (sob !== sensorRef.current) return
      motorRef.current?.mover(x, y)
      const pintou = motorRef.current?.pintarCelula(x, y, traco.valor, traco.visitadas) ?? false
      if (pintou) traco.mudouDuranteArrasto = true
      return
    }

    if (e.pointerType === 'mouse') {
      motorRef.current?.mover(x, y)
    }
  }

  const aoSoltarSensor = (e: PointerEvent<HTMLDivElement>) => {
    const traco = tracoRef.current
    if (traco === null || traco.pointerId !== e.pointerId) return
    tracoRef.current = null
    motorRef.current?.finalizarPintura(traco.mudouDuranteArrasto)
  }

  const aoSairSensor = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && tracoRef.current === null) {
      motorRef.current?.sairHover()
    }
  }

  const aoPressionar = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
    toqueInicioRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }

  const aoSoltar = (e: PointerEvent<HTMLCanvasElement>) => {
    const inicio = toqueInicioRef.current
    toqueInicioRef.current = null
    if (inicio === null || inicio.id !== e.pointerId) return
    if (Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > LIMIAR_ARRASTO_PX) return
    const rect = e.currentTarget.getBoundingClientRect()
    motorRef.current?.clicar(e.clientX - rect.left, e.clientY - rect.top)
  }

  const aoMover = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== 'mouse') return
    const rect = e.currentTarget.getBoundingClientRect()
    const interativo = motorRef.current?.mover(e.clientX - rect.left, e.clientY - rect.top) ?? false
    e.currentTarget.style.cursor = interativo ? 'pointer' : 'default'
  }

  const aoSair = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== 'mouse') return
    motorRef.current?.sairHover()
    e.currentTarget.style.cursor = 'default'
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        className="sinapse-rede"
        aria-hidden="true"
        onPointerDown={aoPressionar}
        onPointerUp={aoSoltar}
        onPointerCancel={() => {
          toqueInicioRef.current = null
        }}
        onPointerMove={aoMover}
        onPointerLeave={aoSair}
      />
      <div
        ref={sensorRef}
        className="sinapse-sensor-toque"
        aria-hidden="true"
        onPointerDown={aoPressionarSensor}
        onPointerMove={aoMoverSensor}
        onPointerUp={aoSoltarSensor}
        onPointerCancel={aoSoltarSensor}
        onPointerLeave={aoSairSensor}
      />
    </>
  )
}
