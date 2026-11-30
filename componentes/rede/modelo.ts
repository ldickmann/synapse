import type { Servico } from '@/lib/oferta'

// Modelo puro da rede neural de Serviços (sem React nem DOM, importável direto pelo teste X6).
// Uma grade 12x12 vira 16 entradas (pooling 4x4 de blocos 3x3), passa por duas camadas ocultas
// de 28 neurônios com pesos determinísticos (hash) e ReLU, e chega às 3 saídas por ridge (W3).

export const GRADE = 12
export const BLOCOS = 4
export const ENTRADAS = BLOCOS * BLOCOS
export const OCULTOS = 28

/** Ordem canônica das 3 saídas da rede, usada na gramiana `H` e no mapeamento de índices. */
export const SERVICOS_ORDEM = ['site', 'sistema', 'manutencao'] as const satisfies readonly Servico[]

/** Linha de 3 números para operações matriciais exatas da camada de saída. */
export type Linha3 = readonly [number, number, number]

/** Matriz 3×3 usada na gramiana `H·Hᵀ` e na inversão por cofatores do ridge. */
export type Matriz3x3 = readonly [Linha3, Linha3, Linha3]

const VIES = 0.05
const LAMBDA = 0.002
const TEMPERATURA = 4.5
const TOTAL_CELULAS = GRADE * GRADE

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

/** Hash determinístico no intervalo semiaberto [0, 1) (divide por 2^32 para nunca retornar 1). */
export function hash(i: number, j: number, s = 0): number {
  let h = (i * 73856093) ^ (j * 19349663) ^ (s * 83492791)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const relu = (v: number) => (v > 0 ? v : 0)

function criarPesos(origem: number, destino: number, semente: number): number[][] {
  const escala = 1 / Math.sqrt(origem)
  return Array.from({ length: origem }, (_, i) =>
    Array.from({ length: destino }, (_, j) => (hash(i, j, semente) * 2 - 1) * escala),
  )
}

function camadaDensa(entrada: readonly number[], pesos: readonly (readonly number[])[]): number[] {
  const primeiraLinha = pesos[0]
  if (primeiraLinha === undefined) return []
  const destino = primeiraLinha.length
  const saida = new Array<number>(destino).fill(VIES)
  const limiteOrigem = Math.min(entrada.length, pesos.length)
  for (let i = 0; i < limiteOrigem; i++) {
    const ai = entrada[i] ?? 0
    if (ai === 0) continue
    const linha = pesos[i]
    if (linha === undefined) continue
    for (let j = 0; j < destino; j++) {
      saida[j] = (saida[j] ?? VIES) + ai * (linha[j] ?? 0)
    }
  }
  for (let j = 0; j < destino; j++) {
    saida[j] = relu(saida[j] ?? 0)
  }
  return saida
}

/** Normaliza qualquer entrada para exatamente `GRADE` linhas de `GRADE` caracteres (`.` ou `#`). */
function normalizarGrade(grade: readonly string[]): string[] {
  const saida: string[] = []
  for (let l = 0; l < GRADE; l++) {
    const bruta = grade[l] ?? ''
    let linha = ''
    for (let c = 0; c < GRADE; c++) {
      linha += bruta[c] === '#' ? '#' : '.'
    }
    saida.push(linha)
  }
  return saida
}

/** Pooling 4x4 sobre blocos 3x3 da grade 12x12; linhas >= linhasLidas ficam apagadas durante a varredura. */
export function entradas(grade: readonly string[], linhasLidas: number = GRADE): number[] {
  const vetor = new Array<number>(ENTRADAS).fill(0)
  const passo = GRADE / BLOCOS
  const limiteLinhas = Math.max(0, Math.min(GRADE, linhasLidas))
  for (let bl = 0; bl < BLOCOS; bl++) {
    for (let bc = 0; bc < BLOCOS; bc++) {
      let soma = 0
      for (let dl = 0; dl < passo; dl++) {
        const l = bl * passo + dl
        if (l >= limiteLinhas) continue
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

/** Determinante exato de matriz 3×3 (usado na verificação de condicionamento da gramiana no X6). */
export function determinante3x3(m: Matriz3x3): number {
  const [r0, r1, r2] = m
  return (
    r0[0] * (r1[1] * r2[2] - r1[2] * r2[1]) -
    r0[1] * (r1[0] * r2[2] - r1[2] * r2[0]) +
    r0[2] * (r1[0] * r2[1] - r1[1] * r2[0])
  )
}

/** Inversa exata de matriz 3×3 por cofatores, com guarda contra matriz singular. */
function inverter3x3(m: Matriz3x3): Matriz3x3 {
  const det = determinante3x3(m)
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) {
    throw new Error('Matriz 3x3 singular ou mal condicionada na calibração do ridge')
  }
  const [r0, r1, r2] = m
  const c00 = r1[1] * r2[2] - r1[2] * r2[1]
  const c01 = -(r1[0] * r2[2] - r1[2] * r2[0])
  const c02 = r1[0] * r2[1] - r1[1] * r2[0]
  const c10 = -(r0[1] * r2[2] - r0[2] * r2[1])
  const c11 = r0[0] * r2[2] - r0[2] * r2[0]
  const c12 = -(r0[0] * r2[1] - r0[1] * r2[0])
  const c20 = r0[1] * r1[2] - r0[2] * r1[1]
  const c21 = -(r0[0] * r1[2] - r0[2] * r1[0])
  const c22 = r0[0] * r1[1] - r0[1] * r1[0]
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

function produtoInterno(a: readonly number[], b: readonly number[]): number {
  let soma = 0
  const n = Math.min(a.length, b.length)
  for (let k = 0; k < n; k++) soma += (a[k] ?? 0) * (b[k] ?? 0)
  return soma
}

function construirGramiana(): Matriz3x3 {
  const h0 = H_LIMPO[0] ?? []
  const h1 = H_LIMPO[1] ?? []
  const h2 = H_LIMPO[2] ?? []
  return [
    [produtoInterno(h0, h0), produtoInterno(h0, h1), produtoInterno(h0, h2)],
    [produtoInterno(h1, h0), produtoInterno(h1, h1), produtoInterno(h1, h2)],
    [produtoInterno(h2, h0), produtoInterno(h2, h1), produtoInterno(h2, h2)],
  ]
}

// Gramiana G = H * H^T (3x3) e pesos de saída W3 = H^T * (G + lambda*I)^-1 * I_3 (28x3).
export const GRAM_H: Matriz3x3 = construirGramiana()

const GRAM_RIDGE: Matriz3x3 = [
  [GRAM_H[0][0] + LAMBDA, GRAM_H[0][1], GRAM_H[0][2]],
  [GRAM_H[1][0], GRAM_H[1][1] + LAMBDA, GRAM_H[1][2]],
  [GRAM_H[2][0], GRAM_H[2][1], GRAM_H[2][2] + LAMBDA],
]
const GRAM_INV: Matriz3x3 = inverter3x3(GRAM_RIDGE)

export const W3: readonly (readonly number[])[] = Array.from({ length: OCULTOS }, (_, k) =>
  Array.from({ length: 3 }, (_, s) => {
    let soma = 0
    for (let c = 0; c < 3; c++) {
      soma += (H_LIMPO[c]?.[k] ?? 0) * (GRAM_INV[c]?.[s] ?? 0)
    }
    return soma
  }),
)

/** Coordenada `[linha, coluna]` (0..11) de um pixel trocado na câmara 12×12. */
export type PixelCoord = readonly [linha: number, coluna: number]

/** Saída completa de uma passada neural, consumida pelo canvas e pelos testes X6. */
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
  return exps.map((v) => (soma > 0 ? v / soma : 1 / exps.length))
}

/** Aplica a passada neural completa sobre qualquer grade 12x12 (inclusive editada pelo visitante). */
export function passadaGrade(grade: readonly string[], trocados: PixelCoord[] = []): ResultadoPassada {
  const copia = normalizarGrade(grade)
  const x = entradas(copia)
  const h1 = camadaDensa(x, W1)
  const h2 = camadaDensa(h1, W2)
  const logits: [number, number, number] = [0, 0, 0]
  for (let i = 0; i < OCULTOS; i++) {
    const ai = h2[i] ?? 0
    if (ai === 0) continue
    const linhaW = W3[i]
    if (linhaW === undefined) continue
    logits[0] += ai * (linhaW[0] ?? 0)
    logits[1] += ai * (linhaW[1] ?? 0)
    logits[2] += ai * (linhaW[2] ?? 0)
  }
  const saidas = softmax(logits)
  let melhor = 0
  for (let i = 1; i < saidas.length; i++) {
    if ((saidas[i] ?? 0) > (saidas[melhor] ?? 0)) melhor = i
  }
  return {
    grade: copia,
    x,
    h1,
    h2,
    saidas,
    vencedora: SERVICOS_ORDEM[melhor] ?? 'site',
    trocados,
  }
}

/**
 * Aplica `quantidade` trocas determinísticas de pixels distintos numa grade 12x12 a partir de `semente`.
 * Usa embaralhamento parcial determinístico (Fisher-Yates) para garantir exatamente o total pedido
 * sem colisões nem corte silencioso, limitado ao total de células da grade.
 */
export function aplicarRuido(
  grade: readonly string[],
  semente: number,
  quantidade: number,
): { grade: string[]; trocados: PixelCoord[] } {
  const linhas = normalizarGrade(grade).map((l) => [...l])
  const alvo = Math.max(0, Math.min(TOTAL_CELULAS, Math.trunc(quantidade)))
  const trocados: PixelCoord[] = []
  if (alvo === 0) {
    return { grade: linhas.map((chars) => chars.join('')), trocados }
  }

  const indices = Array.from({ length: TOTAL_CELULAS }, (_, i) => i)
  for (let passo = 0; passo < alvo; passo++) {
    const restante = TOTAL_CELULAS - passo
    const sorteado = passo + Math.min(restante - 1, Math.floor(hash(semente + 1, passo, 97) * restante))
    const escolhido = indices[sorteado] ?? passo
    indices[sorteado] = indices[passo] ?? passo
    indices[passo] = escolhido

    const l = Math.floor(escolhido / GRADE)
    const c = escolhido % GRADE
    const linha = linhas[l]
    if (linha === undefined) continue
    linha[c] = linha[c] === '#' ? '.' : '#'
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
  const idx = SERVICOS_ORDEM.indexOf(servico)
  const qtd = pixelsRuido ?? Math.min(2, Math.floor(hash(semente, idx, 53) * 3))
  if (qtd <= 0) return passadaGrade(base, [])
  const { grade, trocados } = aplicarRuido(base, semente * 7 + idx, qtd)
  return passadaGrade(grade, trocados)
}
