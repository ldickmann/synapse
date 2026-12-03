// Critério X6 (docs/especificacao.md §5): modelo puro da rede neural de Serviços.
// Uso: pnpm build && pnpm verificar:testes tests/rede.spec.ts
import { expect, test } from '@playwright/test'
import { curvaSensorPoolingX, pinoPoolingX, posicoesEstagiosTopo } from '../componentes/rede/base.ts'
import {
  blocoDoPixel,
  calcularGeometria,
  calcularPistaOperador,
  celulaDoSensor,
  hitTestRede,
} from '../componentes/rede/geometria.ts'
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
import {
  CONEXOES_BASE_CELULAR,
  CONEXOES_BASE_DESKTOP,
  contarAtivos,
  inspecionarNeuronio,
  LIMIAR_ATIVACAO_CONTA,
  pontoBezierVertical,
  prepararCachePassada,
  subcurvaBezierVertical,
} from '../componentes/rede/sinapses.ts'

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

test.describe('Geometria e sinapses puras da rede neural', () => {
  test('geometria desktop 1440 px preserva contrato do sensor em (606, 82) (X5), pistas crescentes e módulos nos limites', () => {
    const geo = calcularGeometria(1212, 616, [200, 606, 1012], true)
    expect(geo.celular, 'desktop não é celular').toBe(false)
    expect(geo.canalRotulos, 'canal esquerdo de telemetria no desktop').toBe(104)

    const toqueX5 = hitTestRede(geo, 606, 82)
    expect(toqueX5, 'hitTest em (606, 82) cai no sensor 12×12 (X5)').toMatchObject({ tipo: 'pixel' })

    // Pistas escalonadas do pooling ficam abaixo do sensor e acima de entrada 16, estritamente crescentes.
    const baseSensor = geo.sensor.y + geo.sensor.h
    expect(geo.pistasPoolingY[0], 'pista 0 abaixo do sensor').toBeGreaterThan(baseSensor)
    for (let i = 1; i < geo.pistasPoolingY.length; i++) {
      const ant = geo.pistasPoolingY[i - 1]
      const atual = geo.pistasPoolingY[i]
      if (ant !== undefined && atual !== undefined) {
        expect(atual, `pista ${i} abaixo da pista ${i - 1}`).toBeGreaterThan(ant)
      }
    }
    expect(geo.pistasPoolingY[3], 'pista 3 acima da camada de entrada').toBeLessThan(geo.camadasY[0])

    // Camadas verticais estritamente crescentes.
    for (let k = 1; k < geo.camadasY.length; k++) {
      const ant = geo.camadasY[k - 1]
      const atual = geo.camadasY[k]
      if (ant !== undefined && atual !== undefined) {
        expect(atual, `camada ${k} abaixo da camada ${k - 1}`).toBeGreaterThan(ant)
      }
    }

    // Módulos de saída ficam contidos em [0, largura] × [0, altura] e sem sobreposição horizontal.
    expect(geo.modulosSaida.length, '3 módulos classificadores').toBe(3)
    for (let i = 0; i < geo.modulosSaida.length; i++) {
      const m = geo.modulosSaida[i]
      expect(m, `módulo ${i} definido`).toBeDefined()
      if (!m) continue
      expect(m.x, `módulo ${i} dentro da borda esquerda`).toBeGreaterThanOrEqual(0)
      expect(m.y, `módulo ${i} dentro do topo`).toBeGreaterThanOrEqual(0)
      expect(m.x + m.w, `módulo ${i} dentro da borda direita`).toBeLessThanOrEqual(geo.largura)
      expect(m.y + m.h, `módulo ${i} dentro da base`).toBeLessThanOrEqual(geo.altura)
      if (i > 0) {
        const ant = geo.modulosSaida[i - 1]
        if (ant) expect(m.x, `módulo ${i} não sobrepõe módulo ${i - 1}`).toBeGreaterThan(ant.x + ant.w)
      }
    }

    // Outras larguras reais (estreito 320, celular 375, 620, 768, 900, 940 e entradas degeneradas) preservam invariantes.
    const cenarios: readonly [number, number, readonly [number, number, number] | null, boolean][] = [
      [260, 528, null, false],
      [315, 528, null, false],
      [560, 528, null, false],
      [660, 560, null, false],
      [792, 560, [119, 396, 673], true],
      [832, 560, [134, 416, 698], true],
      [Number.NaN, Number.NaN, null, false],
    ]
    for (const [w, h, sx, alin] of cenarios) {
      const g = calcularGeometria(w, h, sx, alin)
      for (let k = 1; k < g.camadasY.length; k++) {
        expect(g.camadasY[k] ?? 0, `camadas crescentes em ${w}x${h}`).toBeGreaterThan(g.camadasY[k - 1] ?? 0)
      }
      if (g.canalRotulos === 0) {
        expect(
          g.camadasY[0] - g.pistasPoolingY[3],
          `folga da micro-etiqueta entrada 16 abaixo das pistas PCB em ${w}x${h}`,
        ).toBeGreaterThanOrEqual(24)
      }
      const pista = calcularPistaOperador(g)
      expect(pista.inicioX, `doca do operador dentro do trilho lateral em ${w}x${h}`).toBeGreaterThanOrEqual(14)
      expect(pista.destinoX, `destino >= inicio do operador em ${w}x${h}`).toBeGreaterThanOrEqual(pista.inicioX)
      for (const m of g.modulosSaida) {
        expect(m.x, `x >= 0 em ${w}x${h}`).toBeGreaterThanOrEqual(0)
        expect(m.x + m.w, `x+w <= largura em ${w}x${h}`).toBeLessThanOrEqual(g.largura)
        expect(m.y + m.h, `y+h <= altura em ${w}x${h}`).toBeLessThanOrEqual(g.altura)
      }
    }

    expect(hitTestRede(geo, Number.NaN, 82), 'hitTest ignora NaN').toBeNull()
    expect(
      celulaDoSensor(geo, geo.sensor.x + 1, geo.sensor.y + 1),
      'celulaDoSensor no canto superior esquerdo',
    ).toEqual({ lin: 0, col: 0 })
    expect(
      celulaDoSensor(geo, geo.sensor.x - 10, geo.sensor.y),
      'celulaDoSensor fora do sensor retorna null',
    ).toBeNull()
    expect(celulaDoSensor(geo, Number.NaN, 82), 'celulaDoSensor protege NaN').toBeNull()
    expect(Number.isFinite(pinoPoolingX(geo, Number.NaN)), 'pinoPoolingX protege NaN').toBe(true)
    expect(pinoPoolingX(geo, -5), 'pinoPoolingX limita abaixo de 0').toBe(pinoPoolingX(geo, 0))
    expect(pinoPoolingX(geo, 99), 'pinoPoolingX limita acima de 15').toBe(pinoPoolingX(geo, 15))
    expect(Number.isFinite(curvaSensorPoolingX(geo, Number.NaN)), 'curvaSensorPoolingX protege NaN').toBe(true)
    expect(
      posicoesEstagiosTopo(Number.NaN).every((e) => Number.isFinite(e.ledX) && Number.isFinite(e.textoX)),
      'posicoesEstagiosTopo protege NaN',
    ).toBe(true)
  })

  test('blocoDoPixel mapeia cantos, centro e entradas fora de faixa para índices 0..15', () => {
    expect(blocoDoPixel(0, 0)).toBe(0)
    expect(blocoDoPixel(0, 11)).toBe(3)
    expect(blocoDoPixel(11, 0)).toBe(12)
    expect(blocoDoPixel(11, 11)).toBe(15)
    expect(blocoDoPixel(4, 6)).toBe(6)
    expect(blocoDoPixel(-5, 99)).toBe(3)
    expect(blocoDoPixel(Number.NaN, Number.POSITIVE_INFINITY)).toBe(0)
  })

  test('curvas Bézier S-verticais mantêm extremos exatos, ponto médio finito e clamping seguro', () => {
    const [ox, oy, dx, dy] = [180, 210, 640, 300]
    const sub0 = subcurvaBezierVertical(ox, oy, dx, dy, 0)
    expect(sub0[4]).toBeCloseTo(ox, 6)
    expect(sub0[5]).toBeCloseTo(oy, 6)

    const sub1 = subcurvaBezierVertical(ox, oy, dx, dy, 1)
    expect(sub1[4]).toBeCloseTo(dx, 6)
    expect(sub1[5]).toBeCloseTo(dy, 6)

    const [mx, my] = pontoBezierVertical(ox, oy, dx, dy, 0.5)
    expect(Number.isFinite(mx) && Number.isFinite(my)).toBe(true)
    expect(mx).toBeCloseTo((ox + dx) / 2, 5)
    expect(my).toBeCloseTo((oy + dy) / 2, 5)

    // Clamping fora de [0..1] e guarda contra NaN/Infinity.
    expect(pontoBezierVertical(ox, oy, dx, dy, -3)).toEqual([ox, oy])
    expect(pontoBezierVertical(ox, oy, dx, dy, 4)).toEqual([dx, dy])
    expect(pontoBezierVertical(ox, oy, dx, dy, Number.NaN)).toEqual([ox, oy])
    expect(pontoBezierVertical(ox, oy, dx, dy, Number.POSITIVE_INFINITY)).toEqual([dx, dy])
    expect(pontoBezierVertical(ox, oy, dx, dy, Number.NEGATIVE_INFINITY)).toEqual([ox, oy])
  })

  test('prepararCachePassada separa 3 tiers sem arestas duplicadas e mantém contadores e inspeção coerentes', () => {
    expect(CONEXOES_BASE_DESKTOP.length, 'base desktop mais densa que celular').toBeGreaterThan(
      CONEXOES_BASE_CELULAR.length,
    )
    const chavesBase = new Set(CONEXOES_BASE_DESKTOP.map((c) => `${c.k}:${c.i}:${c.j}`))
    expect(chavesBase.size, 'conexões base sem duplicatas').toBe(CONEXOES_BASE_DESKTOP.length)

    for (const servico of SERVICOS_ORDEM) {
      const res = passada(servico, 0, 0)
      const cache = prepararCachePassada(res)

      for (let k = 0; k < 3; k++) {
        const tiers = cache.tiersPorCamada[k]
        expect(tiers, `tiers camada ${k} de ${servico}`).toBeDefined()
        if (!tiers) continue
        const todas = [...tiers.tier1, ...tiers.tier2, ...tiers.tier3]
        const unicas = new Set(todas.map(([o, d]) => `${o}:${d}`))
        expect(unicas.size, `sem arestas duplicadas na camada ${k} (${servico})`).toBe(todas.length)
      }

      expect(cache.ativosPorCamada[0]).toBe(contarAtivos(res.x))
      expect(cache.ativosPorCamada[1]).toBe(contarAtivos(res.h1))
      expect(cache.ativosPorCamada[2]).toBe(contarAtivos(res.h2))
      expect(cache.ativosPorCamada[0]).toBe(res.x.filter((v) => v > LIMIAR_ATIVACAO_CONTA).length)
    }

    const resSistema = passada('sistema', 0, 0)
    const inspecao = inspecionarNeuronio(1, 13, resSistema)
    expect(inspecao.ativacao).toBe(resSistema.h1[13])
    expect(inspecao.saidasPos.length + inspecao.inibitoriasSaida.length).toBeGreaterThan(0)
    expect(inspecao.entradasPos.length + inspecao.inibitoriasEntrada.length).toBeGreaterThan(0)

    const invalida = inspecionarNeuronio(1, 999, resSistema)
    expect(invalida.ativacao).toBe(0)
    expect(invalida.saidasPos).toEqual([])
    expect(invalida.entradasPos).toEqual([])
  })
})
