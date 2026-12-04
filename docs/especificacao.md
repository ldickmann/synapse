# Especificação do site

O que a página precisa fazer, o piso de qualidade, os limites de desempenho, os critérios de aceite com a verificação de cada um e a direção visual. Quando uma regra muda, este arquivo e o teste que a prova mudam no mesmo PR.

## 1. Objetivo, públicos e ação principal

**Objetivo.** Ser o site profissional e o portfólio do Lucas e fazer quem chega querer conversar com ele.

**Públicos.**

- Dono ou responsável por negócio local (comércio, serviço, clínica, pousada, oficina, restaurante), em geral sem conhecimento técnico, que abre o link no celular, muitas vezes vindo do WhatsApp. É o público que guiou o conteúdo até aqui.
- Quem avalia o trabalho do Lucas como desenvolvedor front-end. Na placa PCB de Quem faz há a chave DIP opcional `"Modo Raio-X"`, que revela chips técnicos em português em cada seção (desligada no carregamento inicial para manter o texto limpo para o público principal e preservar X3); o conteúdo dedicado de trajetória, stack detalhada, GitHub, LinkedIn e e-mail continua no backlog.

**Ação principal.** Abrir uma conversa no WhatsApp com a mensagem pronta. O botão Farol WhatsApp aparece na primeira tela e no contato, no fim da página (onde o visitante também pode personalizar assunto e formato no Montador em 2 toques antes de abrir). É um link comum, então funciona sem JavaScript e com movimento reduzido.

**Fatos da oferta.** Ficam só em `lib/` (`marca.ts`, `oferta.ts`, `contato.ts` e `trabalhos.ts`); o tom fica nos textos da página, em `lib/texto.ts`.

| Fato                                      | Valor                                                                                                                                               |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nome                                      | Lucas Elias Dickmann                                                                                                                                |
| Profissão                                 | Desenvolvedor front-end                                                                                                                             |
| Cidade                                    | Blumenau, SC                                                                                                                                        |
| O que vende                               | Site institucional ou landing page; sistema ou painel sob medida; manutenção e evolução de site que já existe                                       |
| Região                                    | Blumenau e Vale do Itajaí (Gaspar, Indaial, Pomerode, Timbó e Brusque), com atendimento presencial; à distância para Santa Catarina e todo o Brasil |
| Atendimento                               | Direto, sem intermediário: quem conversa é quem constrói                                                                                            |
| Reunião presencial                        | Sim, em Blumenau e região                                                                                                                           |
| Preço e prazo                             | Não aparecem na página                                                                                                                              |
| Anos de experiência e formação            | Pendentes (§6); até lá, a frase que depende deles não aparece                                                                                       |
| Contato                                   | `https://wa.me/<55 + DDD + número>?text=<mensagem codificada>`, montado por `linkWhatsApp(mensagem?)`                                               |
| Mensagem pronta                           | `Oi Lucas, vi seu site e quero conversar sobre um site para meu negócio.` (personalizável em 2 toques no Contato)                                   |
| Depoimentos, clientes, números, garantias | Não entram. Nada inventado.                                                                                                                         |
| Trabalhos                                 | Os que o Lucas libera, em `lib/trabalhos.ts`; só os que têm link aparecem (`TRABALHOS_REAIS`) e abrem em aba nova                                   |

**Identidade.** Monograma DLK em SVG: a logo em três peças preenchidas (L, D e K), definida em `lib/marca.ts`, com as cores nos tokens `--color-sinapse-logo-*`. Aparece no cabeçalho, ao lado do nome, e em Quem faz. A mesma logo está no favicon e nos ícones de `app/` (`favicon.ico`, `icon0.svg`, `icon1.png` e `apple-icon.png`, pelas convenções de arquivo do Next) e nos dois ícones de `public/` que o manifesto (`app/manifest.json`) aponta.

## 2. Piso de qualidade

- Celular primeiro: tudo projetado em 390×844 e expandido para 768 e 1440. Sem rolagem horizontal.
- Primeira tela, sem rolar, em 390×844 e em 375×667: monograma, h1 com o que o Lucas oferece e botão de WhatsApp (X1).
- Contraste mínimo de 4,5:1 em texto corrido e de 3:1 em texto de 24 px ou mais e em elementos de interface. Os pares aprovados estão anotados em `app/tokens.css`.
- Foco visível em todo elemento interativo, com contorno de pelo menos 3 px (G12).
- Todo efeito de hover tem o mesmo estado por foco de teclado (X2).
- Movimento reduzido: a página fica estática e completa, sem sequência automática e sem inércia, com a exceção do mascote (X4).
- Movimento automático: sequências orquestradas são finitas, disparadas pela passagem da rolagem (`IntersectionObserver`) ou por interação do visitante, sem laços infinitos no canvas da rede nem no pente de memória RAM.
- Paridade de texto: o texto de `main`, sem os nós `aria-hidden`, é o mesmo no modo normal, com movimento reduzido e sem JavaScript, e há um único `h1` (X3).
- Cor só em `app/tokens.css` (G26).
- Fontes servidas pelo próprio site, por `next/font` (G14).
- Rolagem nativa, sem sequestro de `wheel` ou `touchmove` (G15).
- Áudio: nenhum.
- Padrões proibidos: fundo creme com serifa e acento terracota; near-black com acento verde-ácido; layout de jornal com filetes; cards idênticos com a mesma sombra; rótulo em caixa alta acima de título; numeração 01/02/03 sem sequência real; uma palavra do título em itálico ou em outra cor; metadados separados por ponto médio; "→" em botões; monoespaçada em rótulos; Inter, Roboto ou Arial (G22).
- Texto em português do Brasil, com frases curtas, sem jargão, sem exagero e sem promessa que o Lucas não fez.

## 3. Stack

- Next.js com App Router, React e TypeScript. A página é estática (`○` no `next build`), exportada para `out/` (`output: 'export'`), a pasta que o Cloudflare Pages publica. Nada que precise de servidor.
- CSS próprio em `app/pagina.css` e parciais em `app/estilos/`, com os tokens em `app/tokens.css`. O Tailwind 4 entra só pelo preflight do `app/globals.css`; tirá-lo está no backlog.
- Fontes por `next/font/google`, servidas pelo próprio site.
- Animação com CSS, SVG e canvas 2D, sem biblioteca. Nada de WebGL.
- Verificação: ESLint, Prettier, Playwright no Chromium, Lighthouse e `@next/bundle-analyzer`.
- pnpm, na versão do `packageManager` do `package.json`; Node na versão do `engines` e do `.nvmrc`.
- Versões exatas, sem `^` (`save-exact` no `.npmrc`), atualizadas pelo Dependabot. O pnpm só instala versão publicada há mais tempo que o `minimumReleaseAge`, declarado no `pnpm-workspace.yaml`: 1440 minutos (um dia), em modo não estrito (`minimumReleaseAgeStrict: false`).
- Pacote novo só com motivo escrito no commit. Ficam fora GSAP, Lenis, bibliotecas de 3D e CDN de fontes.
- O projeto roda em Windows: o `.npmrc` liga o `shell-emulator`, para os scripts com variável de ambiente na linha (como o `analisar`) funcionarem.

## 4. Desempenho no celular

**Aparelho de referência.** Android intermediário de 2021–2022 (classe Moto G ou Galaxy A3x).

| Medida                                                 | Limite                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------- |
| Lighthouse mobile (simulado, CPU 4× mais lenta)        | Performance ≥ 80; Acessibilidade ≥ 95; Boas práticas ≥ 90; SEO ≥ 90 |
| LCP, TBT e CLS (Lighthouse)                            | ≤ 2,5 s, ≤ 300 ms e ≤ 0,1                                           |
| Elemento de LCP (Lighthouse)                           | o `h1`                                                              |
| JS inicial, referenciado no HTML (Playwright, 390×844) | ≤ 200 kB codificado                                                 |
| JS carregado depois do HTML                            | ≤ 350 kB codificado                                                 |
| Transferência total da página                          | ≤ 900 kB                                                            |

**Como medir.**

1. `pnpm build && pnpm start` (porta 3000, ou a da variável `PORTA` nos scripts). O `pnpm start` serve `out/` (`scripts/servir.ts`), com gzip e os cabeçalhos de `public/_headers`.
2. `pnpm verificar:lighthouse`: `scripts/lighthouse.mjs` roda `lighthouse http://localhost:3000/ --form-factor=mobile --screenEmulation.mobile --throttling-method=simulate --throttling.cpuSlowdownMultiplier=4 --only-categories=performance,accessibility,best-practices,seo --output=json --output=html --output-path=verificacao/lighthouse --chrome-flags=--headless`, imprime a tabela de notas e sai com 1 se algum limite falhar. Se o Lighthouse não rodar na máquina, a nota vem do PageSpeed Insights no endereço publicado.
3. `pnpm verificar:testes`: o G10 soma o que a página baixa em 390×844.
4. `pnpm analisar`: relatório do bundle analyzer em `.next/analyze/`, para achar o que pesa.

## 5. Critérios de aceite

Cada critério tem a verificação que o prova, agrupado aqui pelo comando que roda essa verificação. Os títulos dos testes começam pelo código do critério; para rodar um só: `pnpm verificar:testes tests/site.spec.ts -g "X2"`.

**No CI**, a cada PR:

- **G1.** `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm formatar:checar`, `pnpm typecheck` e `pnpm build` terminam sem erro.

**Nos testes do Playwright** (`pnpm verificar:testes`, `tests/site.spec.ts` e `tests/rede.spec.ts`, contra `pnpm start`):

- **G4.** No carregamento inicial e no clique direto, todo link de WhatsApp (`a[href^="https://wa.me/"]`) é igual a `linkWhatsApp()`, e há pelo menos um. No Contato, o Montador em 2 toques nasce em `site` + `qualquer` (gerando exatamente `MENSAGEM_WHATSAPP`) e só personaliza o `href` via `linkWhatsApp(mensagem)` após interação do visitante.
- **G7.** Com movimento reduzido, a página marca `data-motion="reduzido"`, e duas capturas com 3 s de intervalo depois da carga diferem em menos de 0,5 % dos pixels, com o mascote mascarado (X4).
- **G10.** Transferência e JS dentro dos limites do §4, somando o `transferSize` das respostas em 390×844.
- **G12.** Foco visível: depois de `Tab` repetido, cada um de 5 elementos focados mostra contorno de pelo menos 3 px, em 1440.
- **G13.** Prévia social `1200×630` em `/opengraph-image.png` (gerada por `pnpm gerar:og`, `Content-Type: image/png`, assinatura PNG e dimensões IHDR exatas `1200×630`, peso `< 600 kB` para WhatsApp), referenciada por `og:image`, `og:image:width`, `og:image:height`, `og:image:type`, `og:image:alt` e `twitter:image` absolutos, com `</head>` nos primeiros `300 kB` do HTML de `/`.
- **G14.** Nenhuma requisição a `fonts.googleapis.com` ou `fonts.gstatic.com`.
- **G15.** `mouse.wheel(0, 600)` altera `window.scrollY`; nenhum listener de `wheel` ou `touchmove` chama `preventDefault`; o `body` não tem `overflow: hidden`.
- **G19.** `html[lang="pt-BR"]`. Que todo o texto visível está em português se confere nas capturas.
- **G27.** `/` responde com os cabeçalhos de segurança de `public/_headers` (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` e `Permissions-Policy`), um script de `/_next/static` sai com `Cache-Control: public, max-age=31536000, immutable` e uma rota que não existe (`/nao-existe`) responde 404 com o `404.html` da exportação. Sem o `404.html`, o Cloudflare Pages trataria o site como SPA e serviria `/` em qualquer caminho; o `pnpm start` (`scripts/servir.ts`) faz o mesmo.
- **G28.** O `<head>` aponta `favicon.ico`, `icon0.svg`, `icon1.png`, `apple-icon.png` e o manifesto (`/manifest.json`), comparados pelo caminho, sem a query de hash do Next. Cada um responde 200 com o tipo certo. O manifesto traz o `NOME_COMPLETO` de `lib/marca.ts` e os dois ícones de `public/`, que também respondem 200. O `icon0.svg` não tem `<metadata>`: o gerador do favicon põe ali o crédito dele e as credenciais C2PA do SVG de origem, 15 kB que a aba não usa.
- **G29.** `/robots.txt` (`200`, `text/plain`, com `Allow: /`, sem `Disallow: /` e com `Sitemap:` apontando para `/sitemap.xml`), `/sitemap.xml` (`200`, `application/xml`, com `<urlset` e `<loc>` da home canônica, sem `<changefreq>` nem `<priority>`), arquivos correspondentes em `out/`, `<link rel="canonical">` absoluto, `meta[name="description"]` não vazia com até 165 caracteres, `max-image-preview:large`, `og:title`, `og:description`, `og:site_name` igual a `NOME_COMPLETO`, `og:locale="pt_BR"`, `twitter:card="summary_large_image"`, exatamente um `<script type="application/ld+json">` válido contendo `@graph` com `WebSite`, `ProfilePage`, `Person` (sem `areaServed`), os 3 `Service` com `areaServed` e os 3 `CreativeWork` dos trabalhos reais (sem `ProfessionalService`, `LocalBusiness` nem campos inventados) e zero `console.error` ou `pageerror` na hidratação.
- **X1.** Em 375×667 e 390×844 não há rolagem horizontal, e monograma, h1 e botão de WhatsApp aparecem sem rolar.
- **X2.** Todo elemento com efeito (`data-efeito`) chega ao mesmo estado (`data-ativo="true"`) por hover e por foco, em 1440.
- **X3.** Paridade de texto (§2), comparando o modo normal, o movimento reduzido e a página sem JavaScript, e todo texto decorativo `aria-hidden` também existe fora dele.
- **X4.** Com movimento reduzido, a página fica estática e completa: todas as `section` visíveis antes de rolar e o mesmo texto do modo normal. O mascote continua se mexendo com a duração real das poses (no cabeçalho desktop, o canvas quadrado 1:1 `.sinapse-cabecalho .sinapse-mascote` mantém `data-mascote=""`, `data-ciclo-ms >= 1000` e quadro renderizado; nas demais seções, poses, piscada, operador e aceno), porque são quadros discretos de poucos pixels; param a abertura (cortina canvas e fallback CSS), o fio sináptico de progresso, a animação da gaveta mobile, o marquee, a varredura, a flutuação e o cursor dos trechos, as entradas de texto e a abertura das perguntas.
- **X5.** Em 1440, passar o mouse ou focar por `Tab` em cada cartão de serviço marca `data-lendo` em até 500 ms e elege `data-vencedora` na grade em até 5 s (em até 500 ms com movimento reduzido); clicar nas chaves táteis da rede também dispara a passada correspondente.
- **X6.** No modelo puro da rede (`componentes/rede/modelo.ts`, testado em `tests/rede.spec.ts`), para as sementes 0 a 49, cada ícone de serviço vence na própria saída com probabilidade ≥ 0,8 tanto limpo quanto com 2 pixels trocados, nenhuma linha de `H` é toda zero e `det(H·Hᵀ)` fica acima do piso `1e-4`.
- **X7.** Em 375, 390, 768, 1024, 1280 e 1440 px, `.sinapse-numero-digitos` mantém-se numa única linha dentro da borda interna de `.sinapse-sobre-dados`; o leitor LCD de coordenadas alterna formato ao clicar e os chips da RAM respondem ao clique atualizando seleção e endereço.

**Na leitura dos arquivos** (`pnpm verificar:padroes`, `scripts/checar-padroes.ts`), em `app/`, `componentes/` e `lib/`:

- **G21.** `lib/` não contém `.css`, `.tsx` nem `className`: só dados e funções, sem visual.
- **G22.** Padrões proibidos do §2 ausentes: sem Inter, Roboto ou Arial; sem `font-mono` em rótulos; sem "→" em botões e links; sem caixa alta com espaçamento de letras em rótulos; sem numeração 01/02/03; sem ponto médio (`·`) em texto. O resto da lista se confere nas capturas.
- **G26.** Nenhum literal de cor (hex, `0xRRGGBB`, `rgb()`, `hsl()` ou `new Color('…')`) fora de `app/tokens.css`. Os canvas leem as cores dos tokens em runtime.

**No Lighthouse** (`pnpm verificar:lighthouse`, contra `pnpm start`):

- **G8.** Notas, LCP, TBT e CLS dentro dos limites do §4.
- **G11.** A auditoria `color-contrast` passa sem falhas.
- **G23.** O LCP é texto: o elemento de LCP é o `h1`.

**Nas capturas** (`pnpm verificar:screenshots`, em `verificacao/screenshots/`):

- **G25.** Primeira tela, pico (serviços no alto da tela), trabalhos, Quem faz e final, em 375 e 1440, e foco em 1440. Mudança de interface se confere olhando cada uma.

A assinatura de autoria (`componentes/AssinaturaStory.tsx`, estilo Story) é autocontida, com paleta e fontes próprias, e fica fora das fontes do G22 e do G26 por exceção declarada em `scripts/checar-padroes.ts`, impressa a cada execução. O `app/icon0.svg` e o `app/manifest.json` ficam fora do G26 pela mesma via: são a arte e as cores do ícone da marca, e o manifesto não lê CSS. O "Developer" da assinatura, marcado com `lang="en"`, é a única exceção ao G19, que pede texto visível em português.

Os códigos que faltam na lista não são usados: G2 (índice das rotas), G3 (coberto pelo X1), G5 e G6 (versão sem WebGL), G9 e G24 (FPS da cena 3D), G16 e G17 (dica inativa e botão fixo) e G18 e G20 (comparação entre rotas).

## 6. Dados pendentes

| Dado                                              | Onde entra                                  | Até lá                                                                                                                                                                   |
| ------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Número definitivo do WhatsApp (55 + DDD + número) | `lib/contato.ts` (`NUMERO_WHATSAPP`)        | o número atual; o link é montado igual                                                                                                                                   |
| Anos de experiência                               | `lib/oferta.ts` (`ANOS_EXPERIENCIA`)        | `null`; a frase não aparece                                                                                                                                              |
| Formação ou certificação                          | `lib/oferta.ts` (`FORMACAO`)                | `null`; a frase não aparece                                                                                                                                              |
| Domínio próprio                                   | `NEXT_PUBLIC_SITE_URL` (ver `.env.example`) | o endereço `https://dlk-systems.pages.dev`, em `NEXT_PUBLIC_SITE_URL` nas variáveis de produção do Cloudflare Pages; nos previews, o `CF_PAGES_URL` (`lib/metadados.ts`) |

Dado pendente é `null` em `lib/`, e o texto que depende dele não é renderizado (`linhasCondicionais()` em `lib/oferta.ts`). Nada é inventado para preencher o espaço.

## 7. Direção visual: Sinapse

Criada em 2026-10-10. O foco é layout, design, UI e UX, com micro-interações no centro.

**Modelo.** [meesverberne.com](https://meesverberne.com/): nome gigante, marquee, bloco "sobre" com coordenadas e telefone, título de trabalhos com letras espalhadas ("W O RK") e contato em pedaços ("C ON NECT"). No lugar dos pássaros do modelo entra o Dendê, um neurônio piramidal em pixel art, junto com trechos de script, binários e redes neurais.

**Técnica.** Sem WebGL: CSS, SVG e canvas 2D. O invólucro (`componentes/Pagina.tsx`) fica sempre em `data-render="css"`, com `data-motion` (`"normal"` ou `"reduzido"`), `data-pronto` (`true` depois da hidratação, quando entram os canvas e os efeitos por JavaScript) e `data-xray` (`"false"` inicial). O HTML do servidor já traz o texto inteiro e o quadriculado em CSS. A camada de pixel art procedural adota estética 32-bit sobre um motor Canvas 2D _dual-buffer_ puro em `componentes/pixel/` (plano de cor base `col` + plano de luz aditiva `lit` com _dithering_ Bayer 4×4 e paleta lida em runtime via `getComputedStyle`), que alimenta o renderizador 32-bit do Dendê (`componentes/mascote/dende.ts` em grade `26×28` e `DendeCanvas.tsx`, com pausa fora da viewport e em aba oculta), o fundo 32-bit da nebulosa (`componentes/pixel/nebulosa.ts` e `Fundo.tsx`) e a camada global sob demanda `CamadaFx.tsx` (`ESCALA_FX = 2`) para os 6 PixelFX semânticos (mira de foco `:focus-visible`, ondas elípticas duplas, feixe de abertura ditherizado, traços PCB 90° com nós luminosos, selo com contorno nítido e ignição com cauda luminosa) e as brasas do Hero — inativa em movimento reduzido (G7/X4).

**Paleta** (`app/tokens.css`, única fonte de cor do site). Tirada da nebulosa de Carina vista pelo Webb, no ponto mais forte de cada região da imagem. O fundo é o céu escuro, não a poeira clara. Todos os nomes levam o prefixo `--color-sinapse-`.

| Grupo        | Tokens                                                                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Céu          | `fundo-baixo` #04101d, `fundo` #071a30, `fundo-alto` #0f3a5c, `ceu` #1f7fb0, `azul` #5ad2f0 (névoa ciano), `linha` #1d5a85, `poeira` #8aa0b8 |
| Crista       | `acento` #ff8a2a (7,2:1 no fundo), `brasa` #d9471a, `pessego` #ffb37a, `dourado` #ffd166, `rosa` #ff6b9d, `estrela` #fff6e0                  |
| Poeira densa | `ferrugem` #7a2e18 (contato), `marrom` #2e1912 (rodapé)                                                                                      |
| Texto        | `texto` #fff1d6 (15:1 no fundo), `texto-suave` #d9b88a (9:1)                                                                                 |
| WhatsApp     | `whatsapp` #25d366 (9,7:1 no fundo-baixo), `whatsapp-escuro` #128c7e (4,6:1 no fundo-baixo, sombra e borda ativa)                            |

**Movimento.** `--ease-sinapse-pulso` (`cubic-bezier(0.2, 0.9, 0.3, 1)`) e `--ease-sinapse-pixel` (`steps(6, end)`); 140 ms em hover e foco, 420 ms para revelar e abrir, 1 300 ms no carregamento. Raios: 0 nos pixels e 2 px nos botões.

**Fontes.** Archivo Black no display (só o peso 400) e Space Grotesk no texto e nos trechos de script (400, 500 e 700), por `next/font/google` no `app/layout.tsx`.

**Seções, na ordem.** Textos em `lib/texto.ts`; fatos nos outros arquivos de `lib/`.

1. **Carregamento:** com JavaScript no modo normal, cortina Canvas 2D _dual-buffer_ 32-bit (`240×135`) em _Diamond Wipe & Glitch_ com gradiente Carina multi-tom, micro-estrelas e borda cristalina em 3 camadas luminosas (~920 ms, revelando o `h1` por volta de ~550 ms para preservar LCP em G8/G23), que encerra o `rAF` ao concluir e pode ser reexecutada pelo botão `Rever abertura` no rodapé; sem JavaScript, mantém o fallback finito em CSS ("iniciando sinapses") que some sozinho. É `aria-hidden` e não aparece com movimento reduzido (G7/X4).
2. **Cabeçalho fixo:** monograma, nome, fio sináptico de progresso com cometa luminoso na borda inferior (atualizado por `scroll` passivo, oculto em movimento reduzido), navegação por âncoras com _scroll-spy_ (`aria-current="location"` e PixelFX `ignicao` ao trocar de seção), gaveta mobile sob demanda abaixo de 768 px (botão pixel 3×3 de pelo menos 44×44 px abrindo em `steps(6)` com PixelFX `feixe`, fechando ao clicar num link ou com `Escape` devolvendo o foco) e, a partir de 1024 px, o Dendê 32-bit interativo em canvas quadrado `40×40 px` (`1:1` nativo) movido apenas por `translateX`, com pulo e pílula contextual de dica por seção (`role="status" aria-live="polite"`).
3. **Hero (`#topo`):** o nome completo gigante, uma palavra por linha (abreviado, no máximo, para "Lucas E. Dickmann"), que decodifica de 0 e 1 na entrada e re-decodifica sob demanda (420 ms + PixelFX `brasas`) por hover, foco ou toque em cada palavra sem alterar o texto no DOM (X3). Pousado na primeira linha fica o Dendê 32-bit interativo em canvas (`48×48`), com _eye-tracking_, estado `happy` (pulinhos e faíscas orbitais 32-bit quando o CTA ou o mascote está ativo), estado `sleepy` (`zZ` suave após 7 s de ociosidade) e mini-balão via `content: attr(data-fala)`. Abaixo vem o marquee full-width clicável (pausa em `:hover` e `:focus-within`, pré-selecionando o serviço correspondente em `#servicos` e disparando PixelFX `ondas`), o `h1` `Faço o site do seu negócio em Blumenau.`, o apoio e o botão de WhatsApp.
4. **Serviços (`#servicos`):** título gigante, texto de apoio, barra tátil com chaves de serviço, botão `Ruído` e botão condicional `Restaurar` (exibido quando há pixels alterados no sensor), a rede neural vertical em canvas (barra superior de telemetria, câmara óptica 12×12 com subgrade 3×3 e sobreposição `.sinapse-sensor-toque` de pintura contínua em mouse e toque sem `preventDefault` em `touchmove` — G15 —, pooling 4×4 ligado à entrada por barramento PCB escalonado em 4 pistas, canal esquerdo de telemetria com contadores vivos no desktop, 16 entradas e duas camadas ocultas de 28 micro-soquetes ligadas por curvas Bézier S-verticais em 3 tiers de contribuição, inspeção de neurônios com sinapses inibitórias tracejadas e etiqueta flutuante em pt-BR, e três módulos classificadores de saída com mini-ícone pixelado, medidor VU LED segmentado, confiança em pt-BR e portas físicas inferiores), faixa de telemetria viva (`role="status" aria-live="polite"`), o Dendê Operador 32-bit em canvas (`76×46`, `componentes/rede/atuacao.ts` e `Operador.tsx`, com 5 estágios de acting: parado com _eye-tracking_, andando, carregando com partículas aditivas convergentes, disparando com _hit-stop_ ~90 ms + micro-tremor de 2 px + arco elétrico bifurcado nos 3 pinos na cor do serviço e voltando), o canvas 32-bit _dual-buffer_ de _Escada de Jacó_ (`TrilhosEscadaJaco.tsx`, 3 pares de trilhos verticais alinhados aos cartões com rajada finita de ~1,4 s na saída vencedora), os três cartões de serviço em `<article>` com bandeja expansível `<details>` `"Como funciona na prática"` (3 etapas factuais por serviço, PixelFX `feixe` ao abrir, funcional sem JavaScript e com paridade X3) e, no fechamento, a frase gigante do atendimento. Ao entrar na tela (`IntersectionObserver`), a rede faz um ciclo finito pelos 3 ícones e para; passar o mouse, focar um cartão ou clicar nas chaves e saídas aciona o Dendê Operador até o conector de 3 pinos para ligar o painel e rodar a passada, enquanto pintar nos pixels do sensor, clicar em `Ruído` ou clicar em `Restaurar` atualiza a rede e a telemetria imediatamente. Com movimento reduzido, a rede e os trilhos de Escada de Jacó ficam estáticos (G7/X4), o Operador mantém poses discretas lentas sem partículas/tremor/arco e a vencedora atualiza de imediato (`≤ 500 ms` no X5).
5. **Trabalhos (`#trabalhos`):** "T RA BA LHOS" em pedaços, como o "W O RK" do modelo, com o Dendê dourado 32-bit em `<DendeCanvas>` (`40×40`) reagindo à categoria do cartão ativo (`site` em azul, `sistema` em estrela, `loja` em pêssego). Abaixo do apoio, barra de filtros progressivos (`Todos`, `Site`, `Sistema`, `Loja`; `role="group"`, `aria-pressed`, `useAtivo()`, PixelFX `ondas`, iniciando em `Todos` para paridade X3) e grade responsiva 1/2/3 colunas (limitada a 560 px quando há só 1 cartão) exibindo os 3 projetos reais de `TRABALHOS_REAIS` (`Mãos de Tesoura`, `Smash Burger` e `Belezuura`) com prévias reais `1200×900` em WebP (`loading="lazy"`, `decoding="async"` e `alt` descritivo fora do `<a>`). Cada cartão usa `<article>` com área superior clicável estendida via CSS a partir do link principal `https:` dentro do `<h3>` (`target="_blank" rel="noopener noreferrer"`, preservando `useAtivo()`/X2 e zero `<a>` aninhado), camada Canvas 2D _dual-buffer_ 32-bit de _Fenda de Prisma_ (`componentes/pixel/fenda.ts` e `FendaPrisma.tsx`, `120×90`, `mix-blend-mode: screen`, dithering Bayer 4×4 na cor da categoria, inativa em movimento reduzido e sem `rAF` ocioso), resumo curto em `<p>` e CTA específico da categoria alinhado na base; abaixo, rodapé com acordeão nativo `<details>`/`<summary>` `Detalhes` (conteúdo factual já presente no HTML inicial para indexação e paridade X3, funcional sem JavaScript e com PixelFX `feixe` ao abrir) e link secundário `Ver código` quando há repositório público.
6. **Quem faz (`#quem`):** dois blocos opacos de identidades distintas em grade 7:5 a partir de 1000 px, sobre trechos de script flutuantes nas margens. À esquerda, o documento de quem faz (filete azul, recorte de pixel no canto, cabeçalho com monograma e `./`, lide, atendimento, `linhasCondicionais()` de `lib/oferta.ts` e bandeja de rotas presencial e à distância com ícones de pixel `IconePino` e `IconeSinal`). À direita, a placa de hardware com furos de canto, grade de pontos e trilhas em ângulo reto ligando o chip LCD interativo das coordenadas de Blumenau (`26,9189° S` / `49,0658° O`, alternando para decimal ao clicar, disparando PixelFX `pcb` e pulsando uma leitura na RAM), o pente de memória RAM num slot DIMM (canvas 32-bit _dual-buffer_ `HologramaRam` `120×27` com glifos `"D"`, `"L"`, `"K"`, cone Bayer 4×4 e varredura finita na cor do modo sem `rAF` ocioso, sobre 8 chips clicáveis que guardam `"DLK"` em ASCII de 128 bits, rajada finita de leitura por `IntersectionObserver`, escrita em rosa ao ativar o telefone e alternância entre escrita e leitura com PixelFX `pcb` ao clicar num chip; acima, o botão interativo ampliado `64×64` / `72×72` do Dendê Leitor Rosa 32-bit em `<DendeCanvas>` `48×48` com salto, feixe laser descendente, avanço de chip via `gatilhoCiclo` e mini-balão via `content: attr(data-fala)` em `aria-hidden="true"`), o mostrador de WhatsApp com o telefone sempre em linha única (X7) acendendo em `--color-sinapse-whatsapp` no estado ativo e, abaixo dele, a faixa `.sinapse-placa-acoes` com o botão `Copiar número` (`min-height: 44 px`, `navigator.clipboard?.writeText` com `try/catch`, região `role="status" aria-live="polite"` vazia no carregamento inicial, pulso `data-pulso="copiado"` e PixelFX `selo` `+COPIADO`) e a micro-chave DIP física `"Modo Raio-X"` (`aria-pressed`, alternando `[data-xray="true"]` e exibindo os chips técnicos em português).
7. **Perguntas (`#perguntas`):** as 6 perguntas factuais confirmadas de `lib/oferta.ts` (incluindo atendimento presencial em Blumenau e no Vale do Itajaí), com barra de filtros progressivos (`Todas`, `Começar`, `Atendimento`, `Técnico`; `aria-pressed`, `useAtivo()`, PixelFX `ondas`, iniciando em `Todas` para paridade X3), acordeões nativos `<details>` disparando PixelFX `feixe` ao abrir, ponte direta para `#contato` nas perguntas de início (`data-efeito` condicionado ao estado aberto para preservar X2 sem JS e no modo normal) e chip condicional do Modo Raio-X.
8. **Contato (`#contato`):** "C ON TATO" em três pedaços acompanhado do Dendê Acenando 32-bit interativo (`26×28` em `<DendeCanvas>` `48×48`, 3 quadros articulados de aceno, reação aos chips do Montador com `happy` + nod + mini-balão via `content: attr(data-fala)` em `aria-hidden="true"`, e brilho `--color-sinapse-whatsapp` quando o CTA está ativo), o texto de contato, o Montador em 2 toques (assunto e formato em chips `≥ 44 px` com `aria-pressed` e PixelFX `ondas`, nascendo em `site` + `qualquer` para preservar G4 e X3, mais prévia ao vivo `role="status" aria-live="polite"`), o botão grande Farol WhatsApp (`--color-sinapse-whatsapp` / `--color-sinapse-whatsapp-escuro` + texto `--color-sinapse-fundo-baixo` 9,7:1 no estado ativo, ícone pixelado 12×12 em `currentColor`, anel pulsante em `steps(4)`, 3 pontos de digitação viva, carga ao segurar e PixelFX `selo` `+WHATSAPP` sem `preventDefault`), dica curta abaixo do CTA e chip condicional do Modo Raio-X. O rodapé fica fora de `main`, com a navegação por seções, o botão `Rever abertura` e o link de volta ao topo, e a assinatura Story (`componentes/AssinaturaStory.tsx`) intacta logo abaixo dele.

**Fundo.** A nebulosa de Carina 32-bit em pixels num canvas 2D (`componentes/pixel/nebulosa.ts` e `Fundo.tsx`): céu marinho em gradiente ditherizado com filamentos de névoa e estrelas em três patamares (incluindo halos de cruz 32-bit sutis) em cima e, embaixo, a crista de poeira retroiluminada com camadas estratificadas e bolsas raras de gás rosa, igual em toda visita. Por cima, sinapses acendem sozinhas, no rastro do ponteiro e em toques passivos (G15), decaindo em anel fino em menos de um segundo. Sem laço de animação quando não há faísca e inativo em movimento reduzido (G7/X4).

**Texto decorativo.** Trechos de script, bits, endereços da memória, mini-balões do Dendê e as camadas que ciclam 0 e 1 são `aria-hidden` ou desenhados por `content: attr(...)`, para não entrarem na paridade de texto (X3). O mascote é o Dendê, um neurônio piramidal em pixel art 32-bit (`26×28` sobre `<DendeCanvas>`, mantendo o SVG de 13×14 células apenas no fallback CSS sem JavaScript da abertura), que troca de pose em quadros discretos, como o pássaro do modelo.

**Pedido do Lucas.** Criatividade e detalhe nas transições, nos carregamentos e nas interações: "expressivo, interativo e harmônico".
