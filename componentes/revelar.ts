'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'

/**
 * `data-visto`: nasce true (o HTML do servidor mostra tudo). Com movimento, o observador esconde o
 * que ainda está fora da tela e revela uma vez quando entra. Com movimento reduzido fica tudo visível (X4).
 */
export function useRevelar<T extends HTMLElement>(
  ativo: boolean,
  margem = '0px 0px -2% 0px',
): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [visto, setVisto] = useState(true)
  const jaVisto = useRef(false)
  useEffect(() => {
    if (!ativo) return
    const el = ref.current
    if (!el) return
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (entrada.isIntersecting) {
            jaVisto.current = true
            setVisto(true)
            observador.disconnect()
          } else if (!jaVisto.current && entrada.boundingClientRect.top > 0) {
            // Só esconde o que está abaixo da tela; o que já passou fica como está.
            setVisto(false)
          }
        }
      },
      { rootMargin: margem, threshold: 0.02 },
    )
    observador.observe(el)
    return () => observador.disconnect()
  }, [ativo, margem])
  return [ref, !ativo || visto]
}

type ItemProgresso = {
  readonly el: HTMLElement
  readonly fim: number
  ultimoValor: string
}

const itensProgresso = new Set<ItemProgresso>()
let rafProgresso = 0
let ouvintesProgressoAtivos = false

const MARGEM_PROGRESSO_PX = 60

function calcularProgresso(topo: number, alturaJanela: number, fim: number): string {
  const alvo = alturaJanela * fim
  const divisor = Math.max(1, alturaJanela - alvo)
  const p = Math.min(1, Math.max(0, (alturaJanela - topo) / divisor))
  return p.toFixed(3)
}

function executarLoteProgresso() {
  rafProgresso = 0
  if (itensProgresso.size === 0) return

  // Fase 1: lê todas as geometrias num único passe antes de escrever qualquer custom property (evita forced reflow).
  const alturaJanela = window.innerHeight
  const atualizacoes: { readonly item: ItemProgresso; readonly valor: string }[] = []
  for (const item of itensProgresso) {
    const topo = item.el.getBoundingClientRect().top
    const valor = calcularProgresso(topo, alturaJanela, item.fim)
    if (valor !== item.ultimoValor) {
      atualizacoes.push({ item, valor })
    }
  }

  // Fase 2: aplica apenas as custom properties que efetivamente mudaram.
  for (const { item, valor } of atualizacoes) {
    item.ultimoValor = valor
    item.el.style.setProperty('--p', valor)
  }
}

function agendarLoteProgresso() {
  if (rafProgresso === 0) {
    rafProgresso = requestAnimationFrame(executarLoteProgresso)
  }
}

function registrarProgresso(el: HTMLElement, fim: number): () => void {
  const item: ItemProgresso = { el, fim, ultimoValor: '' }
  let ativoNoLote = false

  const ligar = (entrada?: IntersectionObserverEntry) => {
    if (!ativoNoLote) {
      ativoNoLote = true
      itensProgresso.add(item)
      if (!ouvintesProgressoAtivos) {
        ouvintesProgressoAtivos = true
        window.addEventListener('scroll', agendarLoteProgresso, { passive: true })
        window.addEventListener('resize', agendarLoteProgresso, { passive: true })
      }
    }

    // Reaproveita a geometria já entregue pelo IntersectionObserver para evitar forced reflow na entrada.
    if (entrada?.rootBounds && entrada.rootBounds.height > MARGEM_PROGRESSO_PX * 2) {
      const alturaJanela = entrada.rootBounds.height - MARGEM_PROGRESSO_PX * 2
      const valor = calcularProgresso(entrada.boundingClientRect.top, alturaJanela, item.fim)
      if (valor !== item.ultimoValor) {
        item.ultimoValor = valor
        item.el.style.setProperty('--p', valor)
      }
    } else {
      agendarLoteProgresso()
    }
  }

  const desligar = () => {
    if (!ativoNoLote) return
    ativoNoLote = false
    itensProgresso.delete(item)
    if (itensProgresso.size === 0 && ouvintesProgressoAtivos) {
      ouvintesProgressoAtivos = false
      window.removeEventListener('scroll', agendarLoteProgresso)
      window.removeEventListener('resize', agendarLoteProgresso)
      if (rafProgresso !== 0) {
        cancelAnimationFrame(rafProgresso)
        rafProgresso = 0
      }
    }
  }

  let observador: IntersectionObserver | null = null
  if (typeof IntersectionObserver !== 'undefined') {
    observador = new IntersectionObserver(
      (entradas) => {
        const ativa = entradas.find((e) => e.isIntersecting)
        if (ativa) ligar(ativa)
        else desligar()
      },
      { rootMargin: `${MARGEM_PROGRESSO_PX}px 0px` },
    )
    observador.observe(el)
  } else {
    ligar()
  }

  return () => {
    observador?.disconnect()
    desligar()
  }
}

/**
 * Progresso 0..1 de um elemento subindo pela tela: 0 quando o topo dele está na base da janela,
 * 1 quando chega a `fim` da altura da janela. Vai para a variável CSS `--p` do próprio elemento
 * em lote Read-then-Write por `requestAnimationFrame` para evitar forced reflow.
 */
export function useProgresso<T extends HTMLElement>(ativo: boolean, fim = 0.35): RefObject<T | null> {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!ativo) {
      el.style.setProperty('--p', '1')
      return
    }
    return registrarProgresso(el, fim)
  }, [ativo, fim])
  return ref
}
