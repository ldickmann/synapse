import type { Servico } from '@/lib/oferta'

// Modelo puro da rede neural de Serviços (sem React nem DOM, importável direto pelo teste X6).
// Uma grade 12x12 vira 16 entradas (pooling 4x4 de blocos 3x3), passa por duas camadas ocultas
// de 28 neurônios com pesos determinísticos (hash) e ReLU, e chega às 3 saídas por ridge (W3).

export const GRADE = 12
export const BLOCOS = 4
export const ENTRADAS = BLOCOS * BLOCOS
export const OCULTOS = 28
export const SERVICOS_ORDEM: readonly Servico[] = ['site', 'sistema', 'manutencao'] as const

const VIES = 0.05
const LAMBDA = 0.002
const TEMPERATURA = 4.5

// Ícones 12x12 somente com `.` e `#` (G26). `sistema` não leva moldura para manter a separação
// geométrica em relação a `site` na segunda camada oculta.
export const ICONES: Readonly<Record<Servico, readonly string[]>> = {
  site: [
    '############',
    '#.#.#......#',
    '############',
    '#..........#',
    '#.########.#',
    '#..........#',
    '#.####.###.#',
    '#..........#',
    '#.###..###.#',
    '#.###..###.#',
    '#..........#',
    '############',
  ],
  sistema: [
    '..........##',
    '..........##',
    '.......##.##',
    '.......##.##',
    '....##.##.##',
    '....##.##.##',
    '.##.##.##.##',
    '.##.##.##.##',
    '.##.##.##.##',
    '............',
    '############',
    '............',
  ],
  manutencao: [
    '........#..#',
    '........#..#',
    '........####',
    '.......###..',
    '......###...',
    '.....###....',
    '....###.....',
    '...###......',
    '..###.......',
    '.###........',
    '###.........',
    '##..........',
  ],
}

/** Hash determinístico em [0, 1). */
export function hash(i: number, j: number, s = 0): number {
  let h = (i * 73856093) ^ (j * 19349663) ^ (s * 83492791)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

const relu = (v: number) => (v > 0 ? v : 0)

function criarPesos(origem: number, destino: number, semente: number): number[][] {
  const escala = 1 / Math.sqrt(origem)
  return Array.from({ length: origem }, (_, i) =>
    Array.from({ length: destino }, (_, j) => (hash(i, j, semente) * 2 - 1) * escala),
  )
}

function camadaDensa(entrada: readonly number[], pesos: readonly (readonly number[])[]): number[] {
  const destino = pesos[0].length
  const saida = new Array<number>(destino).fill(VIES)
  for (let i = 0; i < entrada.length; i++) {
    const ai = entrada[i]
    if (ai === 0) continue
    const linha = pesos[i]
    for (let j = 0; j < destino; j++) saida[j] += ai * linha[j]
  }
  for (let j = 0; j < destino; j++) saida[j] = relu(saida[j])
  return saida
}

/** Pooling 4x4 sobre blocos 3x3 da grade 12x12; linhas >= linhasLidas ficam apagadas durante a varredura. */
export function entradas(grade: readonly string[], linhasLidas: number = GRADE): number[] {
  const vetor = new Array<number>(ENTRADAS).fill(0)
  const passo = GRADE / BLOCOS
  for (let bl = 0; bl < BLOCOS; bl++) {
    for (let bc = 0; bc < BLOCOS; bc++) {
      let soma = 0
      for (let dl = 0; dl < passo; dl++) {
        const l = bl * passo + dl
        if (l >= linhasLidas) continue
        const linha = grade[l] ?? ''
        for (let dc = 0; dc < passo; dc++) {
          if (linha[bc * passo + dc] === '#') soma++
        }
      }
      vetor[bl * BLOCOS + bc] = soma / (passo * passo)
    }
  }
  return vetor
}

/** Determinante de matriz 3x3. */
export function determinante3x3(m: readonly (readonly number[])[]): number {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  )
}

/** Inversa exata de matriz 3x3 por cofatores. */
function inverter3x3(m: readonly (readonly number[])[]): number[][] {
  const det = determinante3x3(m)
  const c00 = m[1][1] * m[2][2] - m[1][2] * m[2][1]
  const c01 = -(m[1][0] * m[2][2] - m[1][2] * m[2][0])
  const c02 = m[1][0] * m[2][1] - m[1][1] * m[2][0]
  const c10 = -(m[0][1] * m[2][2] - m[0][2] * m[2][1])
  const c11 = m[0][0] * m[2][2] - m[0][2] * m[2][0]
  const c12 = -(m[0][0] * m[2][1] - m[0][1] * m[2][0])
  const c20 = m[0][1] * m[1][2] - m[0][2] * m[1][1]
  const c21 = -(m[0][0] * m[1][2] - m[0][2] * m[1][0])
  const c22 = m[0][0] * m[1][1] - m[0][1] * m[1][0]
  return [
    [c00 / det, c10 / det, c20 / det],
    [c01 / det, c11 / det, c21 / det],
    [c02 / det, c12 / det, c22 / det],
  ]
}

export const W1: readonly (readonly number[])[] = criarPesos(ENTRADAS, OCULTOS, 1)
export const W2: readonly (readonly number[])[] = criarPesos(OCULTOS, OCULTOS, 2)

// Ativações H (3x28) da segunda camada oculta para os três ícones limpos.
export const H_LIMPO: readonly (readonly number[])[] = SERVICOS_ORDEM.map((id) =>
  camadaDensa(camadaDensa(entradas(ICONES[id]), W1), W2),
)

// Gramiana G = H * H^T (3x3) e pesos de saída W3 = H^T * (G + lambda*I)^-1 * I_3 (28x3).
export const GRAM_H: readonly (readonly number[])[] = Array.from({ length: 3 }, (_, i) =>
  Array.from({ length: 3 }, (_, j) => {
    let soma = 0
    for (let k = 0; k < OCULTOS; k++) soma += H_LIMPO[i][k] * H_LIMPO[j][k]
    return soma
  }),
)

const GRAM_RIDGE: number[][] = GRAM_H.map((linha, i) => linha.map((v, j) => (i === j ? v + LAMBDA : v)))
const GRAM_INV = inverter3x3(GRAM_RIDGE)

export const W3: readonly (readonly number[])[] = Array.from({ length: OCULTOS }, (_, k) =>
  Array.from({ length: 3 }, (_, s) => {
    let soma = 0
    for (let c = 0; c < 3; c++) soma += H_LIMPO[c][k] * GRAM_INV[c][s]
    return soma
  }),
)

export type PixelCoord = readonly [linha: number, coluna: number]

export type ResultadoPassada = {
  grade: string[]
  x: number[]
  h1: number[]
  h2: number[]
  saidas: number[]
  vencedora: Servico
  trocados: PixelCoord[]
}

function softmax(logits: readonly number[]): number[] {
  const escalados = logits.map((v) => v * TEMPERATURA)
  const max = Math.max(...escalados)
  const exps = escalados.map((v) => Math.exp(v - max))
  const soma = exps.reduce((a, b) => a + b, 0)
  return exps.map((v) => v / soma)
}

/** Aplica a passada neural completa sobre qualquer grade 12x12 (inclusive editada pelo visitante). */
export function passadaGrade(grade: readonly string[], trocados: PixelCoord[] = []): ResultadoPassada {
  const copia = grade.map((l) => l)
  const x = entradas(copia)
  const h1 = camadaDensa(x, W1)
  const h2 = camadaDensa(h1, W2)
  const logits = [0, 0, 0]
  for (let i = 0; i < OCULTOS; i++) {
    const ai = h2[i]
    if (ai === 0) continue
    for (let j = 0; j < 3; j++) logits[j] += ai * W3[i][j]
  }
  const saidas = softmax(logits)
  let melhor = 0
  for (let i = 1; i < saidas.length; i++) {
    if (saidas[i] > saidas[melhor]) melhor = i
  }
  return {
    grade: copia,
    x,
    h1,
    h2,
    saidas,
    vencedora: SERVICOS_ORDEM[melhor],
    trocados,
  }
}

/** Aplica `quantidade` trocas determinísticas de pixels numa grade 12x12 a partir de `semente`. */
export function aplicarRuido(
  grade: readonly string[],
  semente: number,
  quantidade: number,
): { grade: string[]; trocados: PixelCoord[] } {
  const linhas = grade.map((l) => [...l])
  const trocados: PixelCoord[] = []
  const vistos = new Set<number>()
  let tentativa = 0
  while (trocados.length < quantidade && tentativa < 32) {
    const indice = Math.floor(hash(semente + 1, tentativa, 97) * GRADE * GRADE)
    tentativa++
    if (vistos.has(indice)) continue
    vistos.add(indice)
    const l = Math.floor(indice / GRADE)
    const c = indice % GRADE
    linhas[l][c] = linhas[l][c] === '#' ? '.' : '#'
    trocados.push([l, c])
  }
  return { grade: linhas.map((chars) => chars.join('')), trocados }
}

/**
 * Passada neural para um serviço: `semente` determina 0 a 2 pixels de ruído (ou quantidade fixa
 * quando `pixelsRuido` é informado, como nos testes de robustez do X6).
 */
export function passada(servico: Servico, semente: number, pixelsRuido?: number): ResultadoPassada {
  const base = ICONES[servico]
  const qtd = pixelsRuido ?? Math.floor(hash(semente, SERVICOS_ORDEM.indexOf(servico), 53) * 3)
  if (qtd <= 0) return passadaGrade(base, [])
  const { grade, trocados } = aplicarRuido(base, semente * 7 + SERVICOS_ORDEM.indexOf(servico), qtd)
  return passadaGrade(grade, trocados)
}
