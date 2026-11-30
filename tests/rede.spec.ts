// Critério X6 (docs/especificacao.md §5): modelo puro da rede neural de Serviços.
// Uso: pnpm build && pnpm verificar:testes tests/rede.spec.ts
import { expect, test } from '@playwright/test'
import {
  determinante3x3,
  ENTRADAS,
  entradas,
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
      const soma = H_LIMPO[i].reduce((acc, v) => acc + v, 0)
      expect(soma, `soma das ativações da segunda oculta para ${SERVICOS_ORDEM[i]}`).toBeGreaterThan(0)
    }

    const det = determinante3x3(GRAM_H)
    expect(det, 'determinante de H·Hᵀ').toBeGreaterThan(1e-4)

    for (let idx = 0; idx < SERVICOS_ORDEM.length; idx++) {
      const servico = SERVICOS_ORDEM[idx]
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

    // Conferir que editar a grade manualmente recalcula sobre a matriz recebida.
    const editada = ICONES.site.map((l) => l)
    const resultadoEditado = passadaGrade(editada, [[0, 0]])
    expect(resultadoEditado.vencedora).toBe('site')
    expect(resultadoEditado.saidas.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5)
  })
})
