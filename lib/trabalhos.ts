/** Categoria de entrega usada para filtrar, rotular o botão e diferenciar o destaque visual do trabalho. */
export type CategoriaTrabalho = 'site' | 'sistema' | 'loja'

/** Metadados puros de um trabalho exibido no portfólio (sem visual, G21). */
export type Trabalho = {
  readonly id: string
  readonly nome: string
  readonly tipo: string
  readonly categoria: CategoriaTrabalho
  /** Resumo factual exibido ao abrir o painel de detalhes do cartão. */
  readonly detalhe: string
  /** Caminho em public/trabalhos/ (4:3) ou null enquanto pendente. */
  readonly imagem: string | null
  readonly link: string | null
  /** URL pública do repositório no GitHub, quando aplicável. */
  readonly repositorio?: string | null
}

/** Catálogo completo de trabalhos liberados pelo Lucas em ordem de exibição. */
export const TRABALHOS: readonly Trabalho[] = [
  {
    id: 'maos-de-tesoura',
    nome: 'Mãos de Tesoura',
    tipo: 'Site de barbearia, com agenda de horários',
    categoria: 'site',
    detalhe: 'Site pensado para o celular, com apresentação dos serviços, horários e contato direto.',
    imagem: '/trabalhos/maos-de-tesoura.webp',
    link: 'https://ldickmann.github.io/maos-de-tesoura/',
    repositorio: null,
  },
  {
    id: 'smash-burguer',
    nome: 'Smash Burger',
    tipo: 'Sistema de delivery de hambúrgueres, com cardápio personalizável e painel',
    categoria: 'sistema',
    detalhe: 'Front-end em Vue 3 com personalização do lanche, carrinho, histórico de pedidos e painel administrativo.',
    imagem: '/trabalhos/smash-burguer.webp',
    link: 'https://ldickmann.github.io/smash-burguer/#/',
    repositorio: 'https://github.com/ldickmann/smash-burguer',
  },
  {
    id: 'belezuura',
    nome: 'Belezuura',
    tipo: 'Loja virtual de moda feminina e beleza, com coleções e catálogo',
    categoria: 'loja',
    detalhe:
      'Loja virtual de moda feminina, beleza e bem-estar em Blumenau, SC, com navegação por coleções e catálogo.',
    imagem: '/trabalhos/belezuura.webp',
    link: 'https://belezuura.com.br/',
    repositorio: null,
  },
]

/** Só os trabalhos já liberados, com link. */
export const TRABALHOS_REAIS: readonly Trabalho[] = TRABALHOS.filter((t) => t.link !== null)
