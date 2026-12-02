// Renderizador puro 16-bit do mascote Dendê sobre QuadroDual (Canvas 2D).
// Consome a geometria canônica `SPRITE_DENDE` (13x14) sem literais de cor (G26).

import { porPixel, somarBrilho, somarLuz, type QuadroDual } from '../pixel/buffer'
import { misturarRgb, sombrearRgb, type Rgb } from '../pixel/paleta'
import { ALTURA_MASCOTE, LARGURA_MASCOTE, SPRITE_DENDE } from './sprite'

/** Estados comportamentais da máquina de estados do Dendê 16-bit. */
export type EstadoDende = 'idle' | 'attention' | 'focus' | 'charging' | 'firing' | 'happy' | 'sleepy'

/** Expressões faciais suportadas pelo renderizador de olhos do Dendê. */
export type ExpressaoDende = 'normal' | 'happy' | 'focus' | 'surprised' | 'sleepy'

/** Parâmetros de pose, paleta e micro-detalhes para desenhar um quadro do Dendê em `QuadroDual`. */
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
  readonly pulseY?: number
  readonly flip?: boolean
  readonly rim?: number
  readonly groundShadow?: boolean
}

type TipoCelula = 'copa' | 'pescoco' | 'corpo' | 'membro'
type CelulaPos = { readonly x: number; readonly y: number; readonly tipo: TipoCelula }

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
      return 0.6
    case 'attention':
      return 0.42
    case 'focus':
      return 0.35
    case 'sleepy':
      return 0.08
    case 'idle':
      return 0.18
  }
}

/**
 * Desenha o Dendê 16-bit em `(ox, oy)` no `QuadroDual` com sombreamento em 4 tons Carina,
 * rim-light de 1 px no topo/esquerda, sombra de contato, squash & stretch, follow-through na copa,
 * potencial de ação pelo pescoço, olhos expressivos com specular e aceno/axônio articulados.
 */
export function desenharDende(f: QuadroDual, ox: number, oy: number, opcoes: OpcoesDende): void {
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) return

  const baseX = Math.round(ox)
  const baseY = Math.round(oy)
  const shadow = opcoes.shadow ?? sombrearRgb(opcoes.body, 0.54)
  const hi = opcoes.hi ?? misturarRgb(opcoes.body, opcoes.estrela, 0.42)
  const rim = opcoes.rim === undefined ? 0.65 : Number.isFinite(opcoes.rim) ? Math.min(1, Math.max(0, opcoes.rim)) : 0
  const rimCor = misturarRgb(hi, opcoes.estrela, rim * 0.45)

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

  const tx = (lx: number): number => (flip ? LARGURA_MASCOTE - 1 - lx : lx)

  // 1. Sombra de contato pixelada sob os pés.
  if (opcoes.groundShadow) {
    const margem = crouch === -1 ? 3 : 2
    const corSombra = sombrearRgb(opcoes.fundo, 0.6)
    for (let sx = margem; sx <= LARGURA_MASCOTE - 1 - margem; sx++) {
      porPixel(f, baseX + sx, baseY + ALTURA_MASCOTE, corSombra, 160)
    }
  }

  // 2. Monta as células estruturais a partir da matriz canônica SPRITE_DENDE.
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

      if (r <= 4) {
        adicionar(c + crownSway, r + dyCopa, 'copa')
      } else if (r === 5) {
        adicionar(c, r + crouch, 'pescoco')
      } else if (r <= 11) {
        adicionar(c, r + crouch, 'corpo')
      } else if (c <= 2) {
        // Dendrito basal esquerdo expande 1 px para fora quando agachado.
        const dx = crouch === 1 ? -1 : 0
        const dy = crouch === -1 ? -1 : 0
        adicionar(c + dx, r + dy, 'membro')
      } else if (c >= 10) {
        if (wave !== 0) continue
        const dx = crouch === 1 ? 1 : 0
        const dy = crouch === -1 ? -1 : 0
        adicionar(c + dx, r + dy, 'membro')
      } else if (c <= 5) {
        const dy = crouch === -1 ? -1 : step > 0 && step % 2 === 1 ? -1 : 0
        adicionar(c, r + dy, 'membro')
      } else {
        const dy = crouch === -1 ? -1 : step > 0 && step % 2 === 0 ? -1 : 0
        adicionar(c, r + dy, 'membro')
      }
    }
  }

  // Ponte no pescoço quando a copa atrasa acima do corpo.
  if (crownLag === -1) {
    adicionar(6, 5 + crouch - 1, 'pescoco')
  }

  // Aceno articulado em 3 quadros substituindo o braço direito em repouso.
  if (wave !== 0) {
    adicionar(12, 10 + crouch, 'membro')
    adicionar(12, 9 + crouch, 'membro')
    if (wave === 1) {
      adicionar(11, 8 + crouch, 'membro')
    } else if (wave === 2) {
      adicionar(12, 8 + crouch, 'membro')
      adicionar(12, 7 + crouch, 'membro')
    } else {
      adicionar(13, 8 + crouch, 'membro')
    }
  }

  // 3. Pinta as células com sombreamento 4 tons + rim-light topo/esquerda + potencial de ação.
  for (const { x, y, tipo } of celulas) {
    const semTopo = !ocupados.has(chavePos(x, y - 1))
    const semEsq = !ocupados.has(chavePos(x - 1, y))
    const semBase = !ocupados.has(chavePos(x, y + 1))
    const semDir = !ocupados.has(chavePos(x + 1, y))

    let cor: Rgb
    if ((semTopo || semEsq) && rim > 0) {
      cor = rimCor
    } else if (semBase || (semDir && y >= 8) || (tipo === 'membro' && y >= 13)) {
      cor = shadow
    } else if (y <= 7 && !semDir) {
      cor = hi
    } else {
      cor = opcoes.body
    }

    const px = baseX + x
    const py = baseY + y
    porPixel(f, px, py, cor)

    if (rim > 0.5 && (semTopo || semEsq)) {
      somarLuz(f, px, py, opcoes.estrela, 0.14 * rim)
    }

    if (pulseY !== undefined && (tipo === 'pescoco' || tipo === 'copa' || (tipo === 'corpo' && Math.abs(x - 6) <= 1))) {
      const dist = Math.abs(y - pulseY)
      if (dist <= 1.2) {
        const forca = 1 - dist / 1.4
        porPixel(f, px, py, misturarRgb(opcoes.core, opcoes.estrela, forca))
        somarLuz(f, px, py, opcoes.tip, 0.72 * forca)
      }
    }
  }

  // 4. Três pontas da copa (`*` na linha 0 do sprite) com brilho aditivo e faíscas orbitais.
  const linhaPontas = SPRITE_DENDE[0] ?? ''
  const pulsoNaCopa = pulseY !== undefined && pulseY <= 1.6
  for (let c = 0; c < linhaPontas.length; c++) {
    if (linhaPontas[c] !== '*') continue
    const px = baseX + tx(c + crownSway)
    const py = baseY + dyCopa
    const brilho = Math.min(1, spark * 0.65 + (pulsoNaCopa ? 0.5 : 0))
    porPixel(f, px, py, misturarRgb(opcoes.tip, opcoes.estrela, brilho))
    somarBrilho(f, px, py, 1.9, opcoes.tip, 0.3 + spark * 0.55 + (pulsoNaCopa ? 0.35 : 0))
    if (spark >= 0.55) {
      somarLuz(f, px, py - 1, opcoes.estrela, 0.55 * spark)
    }
  }

  // 5. Núcleo luminoso (`n` na linha 10 do sprite).
  const linhaNucleo = SPRITE_DENDE[10] ?? ''
  const centroNucleoX = baseX + tx(6)
  const centroNucleoY = baseY + 10 + crouch
  for (let c = 0; c < linhaNucleo.length; c++) {
    if (linhaNucleo[c] !== 'n') continue
    const px = baseX + tx(c)
    const corNuc = c === 6 ? misturarRgb(opcoes.core, opcoes.estrela, 0.45 + spark * 0.35) : opcoes.core
    porPixel(f, px, centroNucleoY, corNuc)
  }
  somarBrilho(f, centroNucleoX, centroNucleoY, 2.2, opcoes.core, 0.25 + spark * 0.45)

  // 6. Olhos expressivos com specular de 1 px e eye-tracking limitado ao soma.
  const exE = Math.max(4, Math.min(6, 5 + lookX))
  const exD = Math.max(6, Math.min(8, 7 + lookX))
  const eyTop = 8 + crouch
  const eyBot = 9 + crouch

  if (opcoes.blink) {
    porPixel(f, baseX + exE, baseY + eyBot, opcoes.fundo)
    porPixel(f, baseX + exD, baseY + eyBot, opcoes.fundo)
  } else if (expr === 'happy') {
    porPixel(f, baseX + Math.max(3, exE - 1), baseY + eyBot, opcoes.fundo)
    porPixel(f, baseX + exE, baseY + eyTop, opcoes.fundo)
    porPixel(f, baseX + exD, baseY + eyTop, opcoes.fundo)
    porPixel(f, baseX + Math.min(9, exD + 1), baseY + eyBot, opcoes.fundo)
    somarLuz(f, baseX + Math.max(3, exE - 1), baseY + eyBot, opcoes.tip, 0.3)
    somarLuz(f, baseX + Math.min(9, exD + 1), baseY + eyBot, opcoes.tip, 0.3)
  } else if (expr === 'focus') {
    porPixel(f, baseX + exE, baseY + eyTop, shadow)
    porPixel(f, baseX + exD, baseY + eyTop, shadow)
    porPixel(f, baseX + exE, baseY + eyBot, opcoes.fundo)
    porPixel(f, baseX + exD, baseY + eyBot, opcoes.fundo)
    somarLuz(f, baseX + exE, baseY + eyBot, opcoes.estrela, 0.45)
    somarLuz(f, baseX + exD, baseY + eyBot, opcoes.estrela, 0.45)
  } else if (expr === 'surprised') {
    const corBrilho = misturarRgb(opcoes.fundo, opcoes.estrela, 0.85)
    porPixel(f, baseX + exE, baseY + eyTop - 1, corBrilho)
    porPixel(f, baseX + exD, baseY + eyTop - 1, corBrilho)
    porPixel(f, baseX + exE, baseY + eyTop, opcoes.fundo)
    porPixel(f, baseX + exD, baseY + eyTop, opcoes.fundo)
    porPixel(f, baseX + exE, baseY + eyBot, opcoes.fundo)
    porPixel(f, baseX + exD, baseY + eyBot, opcoes.fundo)
    somarLuz(f, baseX + exE, baseY + eyTop - 1, opcoes.estrela, 0.65)
    somarLuz(f, baseX + exD, baseY + eyTop - 1, opcoes.estrela, 0.65)
  } else if (expr === 'sleepy') {
    porPixel(f, baseX + exE, baseY + eyTop, shadow)
    porPixel(f, baseX + exD, baseY + eyTop, shadow)
    porPixel(f, baseX + exE, baseY + eyBot, opcoes.fundo)
    porPixel(f, baseX + exD, baseY + eyBot, opcoes.fundo)
    // Marca discreta de sono acima da copa.
    const zx = baseX + tx(11)
    const zy = baseY + dyCopa - 2
    somarLuz(f, zx, zy, opcoes.estrela, 0.5)
    somarLuz(f, zx + (flip ? -1 : 1), zy - 1, opcoes.tip, 0.4)
  } else {
    const yGlint = lookY === 1 ? eyBot : eyTop
    const corGlint = misturarRgb(opcoes.fundo, opcoes.estrela, 0.55)
    porPixel(f, baseX + exE, baseY + eyTop, yGlint === eyTop ? corGlint : opcoes.fundo)
    porPixel(f, baseX + exD, baseY + eyTop, yGlint === eyTop ? corGlint : opcoes.fundo)
    porPixel(f, baseX + exE, baseY + eyBot, yGlint === eyBot ? corGlint : opcoes.fundo)
    porPixel(f, baseX + exD, baseY + eyBot, yGlint === eyBot ? corGlint : opcoes.fundo)
    somarLuz(f, baseX + exE, baseY + yGlint, opcoes.estrela, 0.42)
    somarLuz(f, baseX + exD, baseY + yGlint, opcoes.estrela, 0.42)
  }

  // 7. Extensão de axônio incandescente (`axon` normalizado em [0..1]).
  if (opcoes.axon !== undefined && Number.isFinite(opcoes.axon) && opcoes.axon > 0) {
    const ext = Math.min(1, opcoes.axon)
    const comp = Math.max(1, Math.round(ext * 4))
    const yAx = baseY + 11 + crouch
    const corHaste = misturarRgb(opcoes.body, opcoes.estrela, 0.55 * ext)

    for (let k = 0; k < comp; k++) {
      const px = baseX + tx(13 + k)
      porPixel(f, px, yAx, corHaste)
      somarLuz(f, px, yAx, opcoes.tip, 0.65 * ext)
    }

    if (ext >= 0.75) {
      const pontaX = baseX + tx(13 + comp)
      porPixel(f, pontaX, yAx - 1, opcoes.estrela)
      porPixel(f, pontaX, yAx, opcoes.estrela)
      porPixel(f, pontaX, yAx + 1, opcoes.estrela)
      somarBrilho(f, pontaX, yAx, 2.4, opcoes.tip, 0.85 * ext)
    }
  }
}
