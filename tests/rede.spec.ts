// Critério X6 (docs/especificacao.md §5): modelo puro da rede neural de Serviços.
// Uso: pnpm build && pnpm verificar:testes tests/rede.spec.ts
import { expect, test } from '@playwright/test'
import {
  aplicarRuido,
  determinante3x3,
  ENTRADAS,
  entradas,
  GRADE,
  GRAM_H,
  H_LIMPO,
  ICONES,
  passada,
  passadaGrade,
  SERVICOS_ORDEM,
} from '../componentes/rede/modelo.ts'

test.describe('X6 modelo da rede neural de Serviços', () => {
  test('X6: cada ícone vence na própria saída com ≥ 0,8 (limpo e com 2 pixels trocados em 50 sementes), H sem linha nula e det(H·Hᵀ) acima do piso', () => {
    expect(H_LIMPO.length, 'linhas de H').toBe(SERVICOS_ORDEM.length)
    for (let i = 0; i < H_LIMPO.length; i++) {
      const linha = H_LIMPO[i]
      const servico = SERVICOS_ORDEM[i]
      expect(linha, `linha ${i} de H`).toBeDefined()
      if (!linha || !servico) continue
      const soma = linha.reduce((acc, v) => acc + v, 0)
      expect(soma, `soma das ativações da segunda oculta para ${servico}`).toBeGreaterThan(0)
    }

    const det = determinante3x3(GRAM_H)
    expect(det, 'determinante de H·Hᵀ').toBeGreaterThan(1e-4)
    expect(
      determinante3x3([
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ]),
      'determinante da matriz identidade',
    ).toBe(1)
    expect(
      determinante3x3([
        [1, 2, 3],
        [2, 4, 6],
        [7, 8, 9],
      ]),
      'determinante de matriz singular',
    ).toBe(0)

    for (let idx = 0; idx < SERVICOS_ORDEM.length; idx++) {
      const servico = SERVICOS_ORDEM[idx]
      if (!servico) continue
      const zeradas = entradas(ICONES[servico], 0)
      expect(zeradas.length, 'quantidade de entradas').toBe(ENTRADAS)
      expect(
        zeradas.every((v) => v === 0),
        'entradas com 0 linhas lidas',
      ).toBe(true)

      const limpo = passada(servico, 0, 0)
      expect(limpo.vencedora, `vencedora limpa de ${servico}`).toBe(servico)
      expect(limpo.saidas[idx], `probabilidade limpa de ${servico}`).toBeGreaterThanOrEqual(0.8)
      expect(limpo.trocados.length, 'pixels trocados na leitura limpa').toBe(0)

      for (let semente = 0; semente < 50; semente++) {
        const comRuido = passada(servico, semente, 2)
        expect(comRuido.trocados.length, `pixels trocados (${servico}, semente ${semente})`).toBe(2)
        expect(comRuido.vencedora, `vencedora com 2 pixels trocados (${servico}, semente ${semente})`).toBe(servico)
        expect(
          comRuido.saidas[idx],
          `probabilidade com 2 pixels trocados (${servico}, semente ${semente})`,
        ).toBeGreaterThanOrEqual(0.8)

        const padrao = passada(servico, semente)
        expect(padrao.vencedora, `vencedora padrão (${servico}, semente ${semente})`).toBe(servico)
        expect(padrao.saidas[idx], `probabilidade padrão (${servico}, semente ${semente})`).toBeGreaterThanOrEqual(0.8)
      }
    }

    // Ruído sem truncamento silencioso para contagens altas e nulo para 0.
    const semRuido = aplicarRuido(ICONES.site, 7, 0)
    expect(semRuido.trocados).toEqual([])
    expect(semRuido.grade).toEqual([...ICONES.site])
    const ruidoAlto = aplicarRuido(ICONES.site, 7, 40)
    expect(ruidoAlto.trocados.length, 'aplicarRuido com 40 pixels sem truncar').toBe(40)
    const chavesUnicas = new Set(ruidoAlto.trocados.map(([l, c]) => `${l}:${c}`))
    expect(chavesUnicas.size, 'coordenadas únicas de ruído').toBe(40)

    // Editar pixels de verdade na grade deve alterar vetor de entrada e probabilidades.
    const limpoSite = passada('site', 0, 0)
    const editada = ICONES.site.map((linha, idx) =>
      idx === 0 ? `##${linha.slice(2)}` : idx === 1 ? `##${linha.slice(2)}` : linha,
    )
    const resultadoEditado = passadaGrade(editada, [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ])
    expect(resultadoEditado.x, 'vetor de entradas reflete pixels editados').not.toEqual(limpoSite.x)
    expect(resultadoEditado.saidas, 'saídas recalculam para a grade editada').not.toEqual(limpoSite.saidas)
    expect(resultadoEditado.saidas.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5)

    // Grades extremas (toda apagada e toda acesa) mantêm softmax válido sem NaN.
    for (const [nome, caractere] of [
      ['vazia', '.'],
      ['cheia', '#'],
    ] as const) {
      const gradeExtrema = Array.from({ length: GRADE }, () => caractere.repeat(GRADE))
      const res = passadaGrade(gradeExtrema)
      expect(
        res.saidas.every((p) => Number.isFinite(p) && p >= 0 && p <= 1),
        `saídas finitas na grade ${nome}`,
      ).toBe(true)
      expect(
        res.saidas.reduce((a, b) => a + b, 0),
        `soma softmax na grade ${nome}`,
      ).toBeCloseTo(1, 5)
      expect(SERVICOS_ORDEM, `vencedora válida na grade ${nome}`).toContain(res.vencedora)
    }
  })
})
