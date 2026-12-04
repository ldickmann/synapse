// Renderizador puro 32-bit do mascote Dendê (grade 26x28) sobre QuadroDual (Canvas 2D).
// Expande a silhueta canônica `SPRITE_DENDE` (13x14) com chanfros orgânicos, sombreamento multi-tom,
// sel-out nas diagonais, olhos 2x4 com brilho duplo e halos volumétricos — zero literais de cor (G26).

import { porPixel, somarBrilho, somarLuz, type QuadroDual } from '../pixel/buffer'
import { misturarRgb, sombrearRgb, type Rgb } from '../pixel/paleta'
import { SPRITE_DENDE } from './sprite'

/** Largura lógica da grade 32-bit do mascote Dendê em pixels do `QuadroDual`. */
export const LARGURA_DENDE_32 = 26
/** Altura lógica da grade 32-bit do mascote Dendê em pixels do `QuadroDual`. */
export const ALTURA_DENDE_32 = 28

/** Estados comportamentais da máquina de estados do Dendê 32-bit. */
export type EstadoDende = 'idle' | 'attention' | 'focus' | 'charging' | 'firing' | 'happy' | 'sleepy'

/** Expressões faciais suportadas pelo renderizador 32-bit de olhos (`2x4`) do Dendê. */
export type ExpressaoDende = 'normal' | 'happy' | 'focus' | 'surprised' | 'sleepy'

/** Parâmetros de pose, paleta Carina e micro-detalhes para desenhar um quadro 32-bit do Dendê em `QuadroDual`. */
export type OpcoesDende = {
  readonly body: Rgb
  readonly shadow?: Rgb
  readonly hi?: Rgb
  readonly tip: Rgb
  readonly core: Rgb
  readonly fundo: Rgb
  readonly estrela: Rgb
  readonly estado?: EstadoDende
  readonly crouch?: -1 | 0 | 1
  readonly crownLag?: -1 | 0 | 1
  readonly crownSway?: -1 | 0 | 1
  readonly blink?: boolean
  readonly expr?: ExpressaoDende
  readonly lookX?: -1 | 0 | 1
  readonly lookY?: -1 | 0 | 1
  readonly wave?: 0 | 1 | 2 | 3
  readonly axon?: number
  readonly step?: number
  readonly spark?: number
  /** Posição vertical local (`0..27`) do potencial de ação subindo do núcleo até as pontas da copa. */
  readonly pulseY?: number
  readonly flip?: boolean
  readonly rim?: number
  readonly groundShadow?: boolean
}

type TipoCelula = 'copa' | 'pescoco' | 'corpo' | 'membro'
type CelulaPos = { readonly x: number; readonly y: number; readonly tipo: TipoCelula }

type RampaDende = {
  readonly profunda: Rgb
  readonly sombra: Rgb
  readonly sombraSuave: Rgb
  readonly corpo: Rgb
  readonly luzMedia: Rgb
  readonly luzAlta: Rgb
  readonly rimCor: Rgb
  readonly especular: Rgb
  readonly selOutQuente: Rgb
  readonly selOutFrio: Rgb
}

/** Mapeia cada estado comportamental do Dendê para sua expressão facial padrão. */
export function expressaoDoEstado(estado: EstadoDende): ExpressaoDende {
  switch (estado) {
    case 'attention':
    case 'firing':
      return 'surprised'
    case 'focus':
    case 'charging':
      return 'focus'
    case 'happy':
      return 'happy'
    case 'sleepy':
      return 'sleepy'
    case 'idle':
      return 'normal'
  }
}

function chavePos(x: number, y: number): string {
  return `${x}:${y}`
}

function brilhoBaseDoEstado(estado: EstadoDende): number {
  switch (estado) {
    case 'firing':
      return 1
    case 'charging':
      return 0.78
    case 'happy':
      return 0.62
    case 'attention':
      return 0.44
    case 'focus':
      return 0.36
    case 'sleepy':
      return 0.08
    case 'idle':
      return 0.2
  }
}

function celulaSolidaSprite(r: number, c: number): boolean {
  const linha = SPRITE_DENDE[r]
  if (linha === undefined) return false
  const ch = linha[c]
  return ch !== undefined && ch !== '.' && ch !== '*'
}

function montarRampa(opcoes: OpcoesDende, rim: number): RampaDende {
  const sombra = opcoes.shadow ?? sombrearRgb(opcoes.body, 0.54)
  const luzAlta = opcoes.hi ?? misturarRgb(opcoes.body, opcoes.estrela, 0.42)
  const profunda = misturarRgb(sombra, opcoes.fundo, 0.36)
  const sombraSuave = misturarRgb(sombra, opcoes.body, 0.52)
  const luzMedia = misturarRgb(opcoes.body, luzAlta, 0.48)
  const rimCor = misturarRgb(luzAlta, opcoes.estrela, 0.25 + rim * 0.45)
  const especular = misturarRgb(luzAlta, opcoes.estrela, 0.72)
  const selOutQuente = misturarRgb(opcoes.body, opcoes.fundo, 0.54)
  const selOutFrio = misturarRgb(profunda, opcoes.fundo, 0.48)
  return {
    profunda,
    sombra,
    sombraSuave,
    corpo: opcoes.body,
    luzMedia,
    luzAlta,
    rimCor,
    especular,
    selOutQuente,
    selOutFrio,
  }
}

function escolherCorCelula(
  x: number,
  y: number,
  tipo: TipoCelula,
  ocupados: ReadonlySet<string>,
  rampa: RampaDende,
  rim: number,
  flip: boolean,
): { readonly cor: Rgb; readonly luzRim: number } {
  const semTopo = !ocupados.has(chavePos(x, y - 1))
  const semEsq = !ocupados.has(chavePos(x - 1, y))
  const semBase = !ocupados.has(chavePos(x, y + 1))
  const semDir = !ocupados.has(chavePos(x + 1, y))

  // Iluminação direcional consistente vindo do topo-esquerda (inverte lado especular se `flip`).
  const ladoLuz = flip ? semDir : semEsq
  const ladoSombra = flip ? semEsq : semDir
  const nx = ((flip ? LARGURA_DENDE_32 - 1 - x : x) - 12.5) / 12.5
  const ny = (y - 17) / 11
  const iluminacao = -nx * 0.58 - ny * 0.72

  if (semTopo && ladoLuz && rim > 0.25) {
    return { cor: rampa.especular, luzRim: 0.24 * rim }
  }
  if ((semTopo || ladoLuz) && rim > 0 && !(semBase && y >= 22)) {
    return { cor: rampa.rimCor, luzRim: 0.14 * rim }
  }
  if ((semBase && ladoSombra) || (tipo === 'membro' && (semBase || y >= 26))) {
    return { cor: rampa.profunda, luzRim: 0 }
  }
  if (semBase || (ladoSombra && y >= 15) || iluminacao < -0.34) {
    return { cor: rampa.sombra, luzRim: 0 }
  }
  if (iluminacao < 0.02 || tipo === 'membro') {
    return { cor: rampa.sombraSuave, luzRim: 0 }
  }
  if (iluminacao > 0.55 || (tipo === 'copa' && ladoLuz)) {
    return { cor: rampa.luzAlta, luzRim: 0 }
  }
  if (iluminacao > 0.24 || tipo === 'pescoco') {
    return { cor: rampa.luzMedia, luzRim: 0 }
  }
  return { cor: rampa.corpo, luzRim: 0 }
}

function desenharSombraContato(f: QuadroDual, baseX: number, baseY: number, crouch: -1 | 0 | 1, fundo: Rgb): void {
  const corCentro = sombrearRgb(fundo, 0.42)
  const corBorda = sombrearRgb(fundo, 0.58)
  const margem = crouch === -1 ? 6 : crouch === 1 ? 2 : 3
  const cx = (LARGURA_DENDE_32 - 1) / 2
  const raioX = Math.max(4, cx - margem)
  const yLinha = baseY + ALTURA_DENDE_32

  for (let sx = margem; sx <= LARGURA_DENDE_32 - 1 - margem; sx++) {
    const dist = Math.abs(sx - cx) / raioX
    const alfa = Math.round((1 - dist * dist) * 168)
    if (alfa > 24) {
      porPixel(f, baseX + sx, yLinha, dist < 0.65 ? corCentro : corBorda, alfa)
    }
    if (dist < 0.72) {
      const alfaSup = Math.round((1 - (dist / 0.72) * (dist / 0.72)) * 78)
      if (alfaSup > 16) {
        porPixel(f, baseX + sx, yLinha - 1, corBorda, alfaSup)
      }
    }
  }
}

function desenharSelOut(
  f: QuadroDual,
  baseX: number,
  baseY: number,
  celulas: readonly CelulaPos[],
  ocupados: ReadonlySet<string>,
  rampa: RampaDende,
  flip: boolean,
): void {
  const visitados = new Set<string>()
  const vizinhos: readonly (readonly [number, number])[] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ]

  for (const { x, y } of celulas) {
    for (const [dx, dy] of vizinhos) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || nx >= LARGURA_DENDE_32 || ny < 1 || ny >= ALTURA_DENDE_32) continue
      const k = chavePos(nx, ny)
      if (ocupados.has(k) || visitados.has(k)) continue
      visitados.add(k)

      const temEsq = ocupados.has(chavePos(nx - 1, ny))
      const temDir = ocupados.has(chavePos(nx + 1, ny))
      const temTopo = ocupados.has(chavePos(nx, ny - 1))
      const temBase = ocupados.has(chavePos(nx, ny + 1))

      // Anti-aliasing seletivo apenas em chanfros côncavos (>= 2 vizinhos ortogonais).
      const adjH = (temEsq ? 1 : 0) + (temDir ? 1 : 0)
      const adjV = (temTopo ? 1 : 0) + (temBase ? 1 : 0)
      if (adjH === 0 || adjV === 0) continue

      const ladoLuz = (flip ? temEsq : temDir) || temBase
      const corAa = ladoLuz ? rampa.selOutQuente : rampa.selOutFrio
      const alfa = adjH + adjV >= 3 ? 132 : 96
      porPixel(f, baseX + nx, baseY + ny, corAa, alfa)
    }
  }
}

function desenharOlhos32(
  f: QuadroDual,
  baseX: number,
  baseY: number,
  crouch: -1 | 0 | 1,
  dyCopa: number,
  lookX: -1 | 0 | 1,
  lookY: -1 | 0 | 1,
  expr: ExpressaoDende,
  blink: boolean,
  flip: boolean,
  opcoes: OpcoesDende,
  rampa: RampaDende,
): void {
  // Olhos 2x4 centrados no soma: esquerdo em x=10..11, direito em x=14..15, y=16..19.
  const exE = Math.max(8, Math.min(11, 10 + lookX))
  const exD = Math.max(13, Math.min(16, 14 + lookX))
  const ey = 16 + crouch

  if (blink) {
    for (const ex of [exE, exD]) {
      porPixel(f, baseX + ex, baseY + ey + 1, rampa.sombra)
      porPixel(f, baseX + ex + 1, baseY + ey + 1, rampa.sombra)
      porPixel(f, baseX + ex, baseY + ey + 2, opcoes.fundo)
      porPixel(f, baseX + ex + 1, baseY + ey + 2, opcoes.fundo)
    }
    return
  }

  if (expr === 'happy') {
    const corRubor = misturarRgb(opcoes.body, opcoes.tip, 0.55)
    // Arcos expressivos `^ ^` (3x2) com brilho suave nas bochechas.
    porPixel(f, baseX + exE - 1, baseY + ey + 2, opcoes.fundo)
    porPixel(f, baseX + exE, baseY + ey + 1, opcoes.fundo)
    porPixel(f, baseX + exE + 1, baseY + ey + 1, opcoes.fundo)
    porPixel(f, baseX + exE + 1, baseY + ey + 2, rampa.sombraSuave)

    porPixel(f, baseX + exD, baseY + ey + 1, opcoes.fundo)
    porPixel(f, baseX + exD + 1, baseY + ey + 1, opcoes.fundo)
    porPixel(f, baseX + exD + 2, baseY + ey + 2, opcoes.fundo)
    porPixel(f, baseX + exD, baseY + ey + 2, rampa.sombraSuave)

    porPixel(f, baseX + exE - 1, baseY + ey + 3, corRubor)
    porPixel(f, baseX + exD + 2, baseY + ey + 3, corRubor)
    somarLuz(f, baseX + exE - 1, baseY + ey + 3, opcoes.tip, 0.32)
    somarLuz(f, baseX + exD + 2, baseY + ey + 3, opcoes.tip, 0.32)
    return
  }

  if (expr === 'focus') {
    for (const ex of [exE, exD]) {
      // Sobrancelha baixa concentrada + fenda luminosa intensa.
      porPixel(f, baseX + ex, baseY + ey, rampa.profunda)
      porPixel(f, baseX + ex + 1, baseY + ey, rampa.profunda)
      porPixel(f, baseX + ex, baseY + ey + 1, rampa.sombra)
      porPixel(f, baseX + ex + 1, baseY + ey + 1, rampa.sombra)
      porPixel(f, baseX + ex, baseY + ey + 2, opcoes.fundo)
      porPixel(f, baseX + ex + 1, baseY + ey + 2, opcoes.fundo)
      porPixel(f, baseX + ex, baseY + ey + 3, opcoes.fundo)
      porPixel(f, baseX + ex + 1, baseY + ey + 3, opcoes.fundo)
      const glintX = ex + (lookX === 1 ? 1 : 0)
      porPixel(f, baseX + glintX, baseY + ey + 2, opcoes.estrela)
      somarLuz(f, baseX + glintX, baseY + ey + 2, opcoes.estrela, 0.65)
    }
    return
  }

  if (expr === 'surprised') {
    const corIris = misturarRgb(opcoes.fundo, opcoes.core, 0.34)
    const corBrilho2 = misturarRgb(opcoes.fundo, opcoes.estrela, 0.52)
    for (const ex of [exE, exD]) {
      for (let oy = -1; oy <= 3; oy++) {
        porPixel(f, baseX + ex, baseY + ey + oy, opcoes.fundo)
        porPixel(f, baseX + ex + 1, baseY + ey + oy, opcoes.fundo)
      }
      porPixel(f, baseX + ex, baseY + ey - 1, opcoes.estrela)
      porPixel(f, baseX + ex + 1, baseY + ey, corBrilho2)
      porPixel(f, baseX + ex + 1, baseY + ey + 3, corIris)
      somarLuz(f, baseX + ex, baseY + ey - 1, opcoes.estrela, 0.72)
    }
    return
  }

  if (expr === 'sleepy') {
    const corReflexo = misturarRgb(opcoes.fundo, opcoes.estrela, 0.28)
    for (const ex of [exE, exD]) {
      porPixel(f, baseX + ex, baseY + ey, rampa.sombraSuave)
      porPixel(f, baseX + ex + 1, baseY + ey, rampa.sombraSuave)
      porPixel(f, baseX + ex, baseY + ey + 1, rampa.sombra)
      porPixel(f, baseX + ex + 1, baseY + ey + 1, rampa.sombra)
      porPixel(f, baseX + ex, baseY + ey + 2, opcoes.fundo)
      porPixel(f, baseX + ex + 1, baseY + ey + 2, opcoes.fundo)
      porPixel(f, baseX + ex, baseY + ey + 3, corReflexo)
      porPixel(f, baseX + ex + 1, baseY + ey + 3, opcoes.fundo)
    }
    // Marca discreta de sono acima da copa em 32-bit.
    const zx = baseX + (flip ? 3 : 22)
    const zy = baseY + dyCopa - 2
    somarLuz(f, zx, zy, opcoes.estrela, 0.55)
    somarLuz(f, zx + (flip ? -1 : 1), zy, opcoes.estrela, 0.35)
    somarLuz(f, zx + (flip ? -2 : 2), zy - 2, opcoes.tip, 0.45)
    return
  }

  // Expressão `normal`: olhos 2x4 com pupila profunda, íris inferior sutil e brilho especular duplo.
  const corIris = misturarRgb(opcoes.fundo, opcoes.core, 0.28)
  const corReflexo = misturarRgb(opcoes.fundo, opcoes.estrela, 0.42)
  const glintDx = lookX === 1 ? 1 : 0
  const glintDy = lookY === 1 ? 1 : 0
  const secDx = glintDx === 0 ? 1 : 0

  for (const ex of [exE, exD]) {
    for (let oy = 0; oy < 4; oy++) {
      porPixel(f, baseX + ex, baseY + ey + oy, opcoes.fundo)
      porPixel(f, baseX + ex + 1, baseY + ey + oy, opcoes.fundo)
    }
    // Íris sutil na base do olho.
    porPixel(f, baseX + ex, baseY + ey + 3, corIris)
    porPixel(f, baseX + ex + 1, baseY + ey + 3, corIris)
    // Brilho especular principal (1 px) + reflexo inferior secundário.
    porPixel(f, baseX + ex + glintDx, baseY + ey + glintDy, opcoes.estrela)
    porPixel(f, baseX + ex + secDx, baseY + ey + 2, corReflexo)
    somarLuz(f, baseX + ex + glintDx, baseY + ey + glintDy, opcoes.estrela, 0.52)
  }
}

/**
 * Desenha o Dendê 32-bit (`26x28`) em `(ox, oy)` no `QuadroDual` com silhueta chanfrada a partir de `SPRITE_DENDE`,
 * sombreamento Carina multi-tom (7+ degraus sem literais de cor, G26), anti-aliasing seletivo (sel-out),
 * olhos `2x4` com brilho duplo e eye-tracking, núcleo e pontas volumétricos, sombra elíptica, aceno e axônio.
 */
export function desenharDende(f: QuadroDual, ox: number, oy: number, opcoes: OpcoesDende): void {
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) return

  const baseX = Math.round(ox)
  const baseY = Math.round(oy)
  const rim = opcoes.rim === undefined ? 0.72 : Number.isFinite(opcoes.rim) ? Math.min(1, Math.max(0, opcoes.rim)) : 0
  const rampa = montarRampa(opcoes, rim)

  const estado: EstadoDende = opcoes.estado ?? 'idle'
  const expr: ExpressaoDende = opcoes.expr ?? expressaoDoEstado(estado)
  const crouch: -1 | 0 | 1 = opcoes.crouch ?? 0
  const crownLag: -1 | 0 | 1 = opcoes.crownLag ?? 0
  const crownSway: -1 | 0 | 1 = opcoes.crownSway ?? 0
  const flip = opcoes.flip === true
  const wave: 0 | 1 | 2 | 3 = opcoes.wave ?? 0
  const step = opcoes.step !== undefined && Number.isFinite(opcoes.step) ? Math.floor(opcoes.step) : 0
  const spark =
    opcoes.spark !== undefined && Number.isFinite(opcoes.spark)
      ? Math.min(1, Math.max(0, opcoes.spark))
      : brilhoBaseDoEstado(estado)
  const lookX: -1 | 0 | 1 = opcoes.lookX ?? 0
  const lookY: -1 | 0 | 1 = opcoes.lookY ?? 0
  const pulseY = opcoes.pulseY !== undefined && Number.isFinite(opcoes.pulseY) ? opcoes.pulseY : undefined

  const tx = (lx: number): number => (flip ? LARGURA_DENDE_32 - 1 - lx : lx)

  // 1. Sombra de contato elíptica suave sob os pés.
  if (opcoes.groundShadow) {
    desenharSombraContato(f, baseX, baseY, crouch, opcoes.fundo)
  }

  // 2. Expande a silhueta canônica SPRITE_DENDE (13x14) para grade 32-bit (26x28) com chanfros orgânicos.
  const celulas: CelulaPos[] = []
  const ocupados = new Set<string>()
  const adicionar = (lx: number, ly: number, tipo: TipoCelula) => {
    const mx = tx(lx)
    const k = chavePos(mx, ly)
    if (ocupados.has(k)) return
    ocupados.add(k)
    celulas.push({ x: mx, y: ly, tipo })
  }

  const dyCopa = crouch + crownLag

  for (let r = 0; r < SPRITE_DENDE.length; r++) {
    const linha = SPRITE_DENDE[r]
    if (linha === undefined) continue
    for (let c = 0; c < linha.length; c++) {
      const ch = linha[c]
      if (ch === undefined || ch === '.' || ch === '*') continue

      const x0 = c * 2
      const y0 = r * 2

      if (r >= 1 && r <= 3) {
        // Ramos diagonais da copa: 2 px contínuos a 45 graus convergindo para a junção central.
        if (c < 6) {
          adicionar(x0 + crownSway, y0 + dyCopa, 'copa')
          adicionar(x0 + 1 + crownSway, y0 + dyCopa, 'copa')
          adicionar(x0 + 1 + crownSway, y0 + 1 + dyCopa, 'copa')
          adicionar(x0 + 2 + crownSway, y0 + 1 + dyCopa, 'copa')
        } else if (c > 6) {
          adicionar(x0 + crownSway, y0 + dyCopa, 'copa')
          adicionar(x0 + 1 + crownSway, y0 + dyCopa, 'copa')
          adicionar(x0 - 1 + crownSway, y0 + 1 + dyCopa, 'copa')
          adicionar(x0 + crownSway, y0 + 1 + dyCopa, 'copa')
        } else {
          adicionar(x0 + crownSway, y0 + dyCopa, 'copa')
          adicionar(x0 + 1 + crownSway, y0 + dyCopa, 'copa')
          adicionar(x0 + crownSway, y0 + 1 + dyCopa, 'copa')
          adicionar(x0 + 1 + crownSway, y0 + 1 + dyCopa, 'copa')
        }
      } else if (r === 4) {
        // Junção da copa com base arredondada afunilando para o pescoço.
        adicionar(x0 + crownSway, y0 + dyCopa, 'copa')
        adicionar(x0 + 1 + crownSway, y0 + dyCopa, 'copa')
        if (c === 5) {
          adicionar(x0 + 1 + crownSway, y0 + 1 + dyCopa, 'copa')
        } else if (c === 7) {
          adicionar(x0 + crownSway, y0 + 1 + dyCopa, 'copa')
        } else {
          adicionar(x0 + crownSway, y0 + 1 + dyCopa, 'copa')
          adicionar(x0 + 1 + crownSway, y0 + 1 + dyCopa, 'copa')
        }
      } else if (r === 5) {
        adicionar(x0, y0 + crouch, 'pescoco')
        adicionar(x0 + 1, y0 + crouch, 'pescoco')
        adicionar(x0, y0 + 1 + crouch, 'pescoco')
        adicionar(x0 + 1, y0 + 1 + crouch, 'pescoco')
      } else if (r <= 11) {
        // Soma piramidal: chanfra cantos externos expostos para obter inclinação contínua de 1 px.
        const cima = celulaSolidaSprite(r - 1, c)
        const baixo = r < 11 ? celulaSolidaSprite(r + 1, c) : true
        const esq = celulaSolidaSprite(r, c - 1)
        const dir = celulaSolidaSprite(r, c + 1)

        if (cima || esq) adicionar(x0, y0 + crouch, 'corpo')
        if (cima || dir) adicionar(x0 + 1, y0 + crouch, 'corpo')
        if (baixo || esq) {
          // Chanfra suavemente o canto inferior externo da base do soma (r=11, c=0).
          if (!(r === 11 && c === 0)) adicionar(x0, y0 + 1 + crouch, 'corpo')
        }
        if (baixo || dir) {
          if (!(r === 11 && c === 12)) adicionar(x0 + 1, y0 + 1 + crouch, 'corpo')
        }
      } else if (c <= 2) {
        // Dendrito basal esquerdo afilado.
        const dx = crouch === 1 ? -1 : 0
        const dy = crouch === -1 ? -1 : 0
        if (r === 12) {
          adicionar(x0 + dx, y0 + dy, 'membro')
          adicionar(x0 + 1 + dx, y0 + dy, 'membro')
          adicionar(x0 - 1 + dx, y0 + 1 + dy, 'membro')
          adicionar(x0 + dx, y0 + 1 + dy, 'membro')
        } else {
          adicionar(x0 + dx, y0 + dy, 'membro')
          adicionar(x0 + 1 + dx, y0 + dy, 'membro')
          adicionar(x0 + dx, y0 + 1 + dy, 'membro')
        }
      } else if (c >= 10) {
        if (wave !== 0) continue
        const dx = crouch === 1 ? 1 : 0
        const dy = crouch === -1 ? -1 : 0
        if (r === 12) {
          adicionar(x0 + dx, y0 + dy, 'membro')
          adicionar(x0 + 1 + dx, y0 + dy, 'membro')
          adicionar(x0 + 1 + dx, y0 + 1 + dy, 'membro')
          adicionar(x0 + 2 + dx, y0 + 1 + dy, 'membro')
        } else {
          adicionar(x0 + dx, y0 + dy, 'membro')
          adicionar(x0 + 1 + dx, y0 + dy, 'membro')
          adicionar(x0 + 1 + dx, y0 + 1 + dy, 'membro')
        }
      } else if (c <= 5) {
        // Pé esquerdo com ponta superior chanfrada.
        const dy = crouch === -1 ? -1 : step > 0 && step % 2 === 1 ? -2 : 0
        if (r === 13 && c === 3) {
          adicionar(x0 + 1, y0 + dy, 'membro')
          adicionar(x0, y0 + 1 + dy, 'membro')
          adicionar(x0 + 1, y0 + 1 + dy, 'membro')
        } else {
          adicionar(x0, y0 + dy, 'membro')
          adicionar(x0 + 1, y0 + dy, 'membro')
          adicionar(x0, y0 + 1 + dy, 'membro')
          adicionar(x0 + 1, y0 + 1 + dy, 'membro')
        }
      } else {
        // Pé direito com ponta superior chanfrada (espelho do pé esquerdo).
        const dy = crouch === -1 ? -1 : step > 0 && step % 2 === 0 ? -2 : 0
        if (r === 13 && c === 9) {
          adicionar(x0, y0 + dy, 'membro')
          adicionar(x0, y0 + 1 + dy, 'membro')
          adicionar(x0 + 1, y0 + 1 + dy, 'membro')
        } else {
          adicionar(x0, y0 + dy, 'membro')
          adicionar(x0 + 1, y0 + dy, 'membro')
          adicionar(x0, y0 + 1 + dy, 'membro')
          adicionar(x0 + 1, y0 + 1 + dy, 'membro')
        }
      }
    }
  }

  // Ponte contínua no pescoço quando a copa atrasa acima do corpo (`crownLag === -1`).
  if (crownLag === -1) {
    adicionar(12, 9 + crouch, 'pescoco')
    adicionar(13, 9 + crouch, 'pescoco')
  }

  // Aceno articulado em 3 quadros substituindo o dendrito basal direito.
  if (wave !== 0) {
    adicionar(23, 21 + crouch, 'membro')
    adicionar(24, 21 + crouch, 'membro')
    adicionar(24, 20 + crouch, 'membro')
    adicionar(24, 19 + crouch, 'membro')
    if (wave === 1) {
      adicionar(23, 18 + crouch, 'membro')
      adicionar(24, 18 + crouch, 'membro')
      adicionar(22, 17 + crouch, 'membro')
      adicionar(23, 17 + crouch, 'membro')
      adicionar(22, 16 + crouch, 'membro')
    } else if (wave === 2) {
      adicionar(24, 18 + crouch, 'membro')
      adicionar(24, 17 + crouch, 'membro')
      adicionar(23, 17 + crouch, 'membro')
      adicionar(24, 16 + crouch, 'membro')
      adicionar(23, 15 + crouch, 'membro')
      adicionar(24, 15 + crouch, 'membro')
    } else {
      adicionar(24, 18 + crouch, 'membro')
      adicionar(25, 18 + crouch, 'membro')
      adicionar(25, 17 + crouch, 'membro')
      adicionar(26, 17 + crouch, 'membro')
      adicionar(26, 16 + crouch, 'membro')
    }
  }

  // 3. Pinta as células com sombreamento Carina multi-tom, brilho refletido do núcleo e potencial de ação.
  const centroNucX = 12.5
  const centroNucY = 20.5 + crouch

  for (const { x, y, tipo } of celulas) {
    const { cor: corBase, luzRim } = escolherCorCelula(x, y, tipo, ocupados, rampa, rim, flip)
    let corFinal = corBase

    // Luz refletida sutil do núcleo aquecendo os pixels do soma em volta.
    if (tipo === 'corpo') {
      const distNuc = Math.hypot(x - centroNucX, y - centroNucY)
      if (distNuc < 4.4) {
        const peso = (1 - distNuc / 4.4) * (0.18 + spark * 0.16)
        corFinal = misturarRgb(corFinal, opcoes.core, peso)
      }
    }

    const px = baseX + x
    const py = baseY + y
    porPixel(f, px, py, corFinal)

    if (luzRim > 0) {
      somarLuz(f, px, py, opcoes.estrela, luzRim)
    }

    if (
      pulseY !== undefined &&
      (tipo === 'pescoco' || tipo === 'copa' || (tipo === 'corpo' && Math.abs(x - 12.5) <= 2.5))
    ) {
      const dist = Math.abs(y - pulseY)
      if (dist <= 2.4) {
        const forca = 1 - dist / 2.6
        porPixel(f, px, py, misturarRgb(opcoes.core, opcoes.estrela, forca))
        somarLuz(f, px, py, opcoes.tip, 0.72 * forca)
      }
    }
  }

  // 4. Anti-aliasing seletivo (sel-out) nos chanfros côncavos externos.
  desenharSelOut(f, baseX, baseY, celulas, ocupados, rampa, flip)

  // 5. Três pontas luminosas da copa (`*` na linha 0 do sprite) com joia 2x2 e halo volumétrico.
  const linhaPontas = SPRITE_DENDE[0] ?? ''
  const pulsoNaCopa = pulseY !== undefined && pulseY <= 3.2
  for (let c = 0; c < linhaPontas.length; c++) {
    if (linhaPontas[c] !== '*') continue
    const xBase = c * 2 + crownSway
    const py = baseY + dyCopa
    const brilho = Math.min(1, 0.25 + spark * 0.55 + (pulsoNaCopa ? 0.45 : 0))
    const corAro = misturarRgb(opcoes.tip, opcoes.estrela, brilho * 0.5)
    const corCentro = misturarRgb(opcoes.tip, opcoes.estrela, Math.min(1, 0.55 + brilho * 0.45))

    const px0 = baseX + tx(xBase)
    const px1 = baseX + tx(xBase + 1)
    porPixel(f, px0, py, corCentro)
    porPixel(f, px1, py, corAro)
    porPixel(f, px0, py + 1, corAro)
    porPixel(f, px1, py + 1, opcoes.tip)

    const cxPonta = (px0 + px1) / 2
    somarBrilho(f, cxPonta, py + 0.5, 3.4, opcoes.tip, 0.28 + spark * 0.48 + (pulsoNaCopa ? 0.32 : 0))
    if (spark >= 0.45 || pulsoNaCopa) {
      somarLuz(f, Math.round(cxPonta), py - 1, opcoes.estrela, 0.52 * Math.max(spark, pulsoNaCopa ? 0.8 : 0))
    }
  }

  // 6. Núcleo luminoso com anel interno + gradiente radial aditivo suave (`n` na linha 10 do sprite).
  const nucY0 = baseY + 20 + crouch
  const nucY1 = nucY0 + 1
  const corNucBorda = misturarRgb(opcoes.body, opcoes.core, 0.72)
  const corNucMeio = misturarRgb(opcoes.core, opcoes.estrela, 0.28 + spark * 0.28)
  const corNucCentro = misturarRgb(opcoes.core, opcoes.estrela, 0.68 + spark * 0.28)

  porPixel(f, baseX + tx(10), nucY1, corNucBorda)
  porPixel(f, baseX + tx(15), nucY1, corNucBorda)
  porPixel(f, baseX + tx(11), nucY0, corNucMeio)
  porPixel(f, baseX + tx(14), nucY0, corNucMeio)
  porPixel(f, baseX + tx(11), nucY1, opcoes.core)
  porPixel(f, baseX + tx(14), nucY1, opcoes.core)
  porPixel(f, baseX + tx(12), nucY0, corNucCentro)
  porPixel(f, baseX + tx(13), nucY0, corNucCentro)
  porPixel(f, baseX + tx(12), nucY1, corNucMeio)
  porPixel(f, baseX + tx(13), nucY1, corNucMeio)

  somarBrilho(f, baseX + 12.5, nucY0 + 0.5, 4.2, opcoes.core, 0.28 + spark * 0.44)

  // 7. Olhos 2x4 expressivos com brilho duplo e eye-tracking.
  desenharOlhos32(f, baseX, baseY, crouch, dyCopa, lookX, lookY, expr, opcoes.blink === true, flip, opcoes, rampa)

  // 8. Extensão de axônio incandescente 32-bit (`axon` normalizado em [0..1]).
  if (opcoes.axon !== undefined && Number.isFinite(opcoes.axon) && opcoes.axon > 0) {
    const ext = Math.min(1, opcoes.axon)
    const comp = Math.max(2, Math.round(ext * 8))
    const yAx = baseY + 22 + crouch
    const corBainha = misturarRgb(opcoes.body, opcoes.tip, 0.45 * ext)
    const corNucAx = misturarRgb(opcoes.core, opcoes.estrela, 0.65 * ext)

    for (let k = 0; k < comp; k++) {
      const px = baseX + tx(LARGURA_DENDE_32 + k)
      porPixel(f, px, yAx, corNucAx)
      porPixel(f, px, yAx + 1, corBainha)
      somarLuz(f, px, yAx, opcoes.tip, 0.62 * ext)
      somarLuz(f, px, yAx + 1, opcoes.tip, 0.35 * ext)
    }

    if (ext >= 0.75) {
      const pontaX = baseX + tx(LARGURA_DENDE_32 + comp)
      const pontaPrevX = baseX + tx(LARGURA_DENDE_32 + comp - 1)
      porPixel(f, pontaPrevX, yAx - 1, opcoes.tip)
      porPixel(f, pontaPrevX, yAx + 2, opcoes.tip)
      porPixel(f, pontaX, yAx - 1, opcoes.tip)
      porPixel(f, pontaX, yAx, opcoes.estrela)
      porPixel(f, pontaX, yAx + 1, opcoes.estrela)
      porPixel(f, pontaX, yAx + 2, opcoes.tip)
      somarBrilho(f, pontaX, yAx + 0.5, 4.2, opcoes.tip, 0.82 * ext)
    }
  }
}
