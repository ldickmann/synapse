// Dendê: neurônio piramidal em pixel art, 13 por 14 células (largura ímpar para simetria na coluna 6).
// Somente os caracteres `. # o n *` entram nas strings para evitar falso positivo na checagem de hex do G26.
// Legenda: `.` vazio, `#` corpo (currentColor), `o` olho (fundo-baixo), `n` núcleo, `*` ponta da copa.

export const LARGURA_MASCOTE = 13
export const ALTURA_MASCOTE = 14
export const VIEWBOX_MASCOTE = `0 0 ${LARGURA_MASCOTE} ${ALTURA_MASCOTE}`

/** Retângulo de pixel no espaço do `viewBox` do mascote (`[x, y, largura, altura]`). */
export type Retangulo = readonly [x: number, y: number, w: number, h: number]

export const SPRITE_DENDE: readonly string[] = [
  '.*....*....*.', // r0: copa — 3 pontas (faíscas)
  '..#...#...#..', // r1: copa — ramos
  '...#..#..#...', // r2
  '....#.#.#....', // r3
  '.....###.....', // r4: copa — junção
  '......#......', // r5: dendrito apical (pescoço)
  '.....###.....', // r6: corpo triangular (soma)
  '....#####....', // r7
  '...##o#o##...', // r8: olhos de 2 células de altura
  '..###o#o###..', // r9
  '.####nnn####.', // r10: núcleo (luz)
  '#############', // r11: base do corpo
  '.#..#...#..#.', // r12: dendritos basais (fora) e pés (dentro)
  '#..##...##..#', // r13
]

/**
 * Converte linhas ASCII em retângulos SVG, juntando sequências horizontais contíguas.
 * `linhas` e `colunas` recortam a matriz para separar cada grupo animado do sprite;
 * células fora dos limites da linha são ignoradas sem gerar retângulos fantasmas.
 */
export function extrairRetangulos(
  grade: readonly string[],
  simbolos: string,
  linhas: readonly [inicio: number, fim: number] = [0, Math.max(0, grade.length - 1)],
  colunas: readonly [inicio: number, fim: number] = [0, Math.max(0, (grade[0]?.length ?? 0) - 1)],
): Retangulo[] {
  const retangulos: Retangulo[] = []
  const yInicio = Math.max(0, linhas[0])
  const yFim = Math.min(grade.length - 1, linhas[1])
  const xInicio = Math.max(0, colunas[0])
  const xFim = colunas[1]

  for (let y = yInicio; y <= yFim; y++) {
    const linha = grade[y]
    if (linha === undefined) continue
    const limiteX = Math.min(xFim, linha.length - 1)
    let x = xInicio
    while (x <= limiteX) {
      const ch = linha[x]
      if (ch === undefined || !simbolos.includes(ch)) {
        x++
        continue
      }
      const inicio = x
      while (x <= limiteX) {
        const atual = linha[x]
        if (atual === undefined || !simbolos.includes(atual)) break
        x++
      }
      retangulos.push([inicio, y, x - inicio, 1])
    }
  }
  return retangulos
}

/** Junta retângulos de mesma largura e coluna em linhas seguidas (ex.: olhos de 2 células de altura). */
function fundirVerticais(retangulos: readonly Retangulo[]): Retangulo[] {
  const saida: Retangulo[] = []
  for (const [x, y, w, h] of retangulos) {
    const acima = saida.findIndex(([ox, oy, ow, oh]) => ox === x && ow === w && oy + oh === y)
    const existente = acima !== -1 ? saida[acima] : undefined
    if (existente !== undefined) {
      const [ox, oy, ow, oh] = existente
      saida[acima] = [ox, oy, ow, oh + h]
    } else {
      saida.push([x, y, w, h])
    }
  }
  return saida
}

export const COPA_PONTAS: readonly Retangulo[] = extrairRetangulos(SPRITE_DENDE, '*', [0, 0])
export const COPA_RAMOS: readonly Retangulo[] = extrairRetangulos(SPRITE_DENDE, '#', [1, 4])
export const PESCOCO: readonly Retangulo[] = extrairRetangulos(SPRITE_DENDE, '#', [5, 5])
// O soma inclui `o` e `n` como base sólida para que a piscada e o olhar lateral nunca deixem furo transparente.
export const CORPO: readonly Retangulo[] = extrairRetangulos(SPRITE_DENDE, '#on', [6, 11])
export const OLHOS: readonly Retangulo[] = fundirVerticais(extrairRetangulos(SPRITE_DENDE, 'o', [8, 9]))
export const NUCLEO: readonly Retangulo[] = extrairRetangulos(SPRITE_DENDE, 'n', [10, 10])
export const BRACO_E: readonly Retangulo[] = extrairRetangulos(SPRITE_DENDE, '#', [12, 13], [0, 2])
export const PE_E: readonly Retangulo[] = extrairRetangulos(SPRITE_DENDE, '#', [12, 13], [3, 5])
export const PE_D: readonly Retangulo[] = extrairRetangulos(SPRITE_DENDE, '#', [12, 13], [7, 9])
export const BRACO_D: readonly Retangulo[] = extrairRetangulos(SPRITE_DENDE, '#', [12, 13], [10, 12])

// Quadros alternativos (ocultos até a pose pedir): braço erguido no aceno e axônio do operador fora do viewBox.
export const BRACO_D_ALTO_BASE: readonly Retangulo[] = [[12, 9, 1, 2]]
export const BRACO_D_ALTO_PONTA_A: readonly Retangulo[] = [[11, 8, 1, 1]]
export const BRACO_D_ALTO_PONTA_B: readonly Retangulo[] = [[12, 8, 1, 1]]

export const AXONIO_INICIO: readonly Retangulo[] = [[13, 11, 1, 1]]
export const AXONIO_HASTE: readonly Retangulo[] = [[14, 11, 2, 1]]
export const AXONIO_BOTAO: readonly Retangulo[] = [[16, 10, 1, 3]]
