# Concordância do juiz: 2026-11-17-linha-de-base

48 itens rotulados. UNKNOWN do juiz conta como discordância. O limiar para confiar no juiz é do Lucas.

| Rubrica                  | Itens | Concordância | Lucas PASS: juiz PASS | Lucas FAIL: juiz FAIL | Juiz UNKNOWN |
| ------------------------ | ----- | ------------ | --------------------- | --------------------- | ------------ |
| juiz-comentario-antigo   | 4     | 3/4 (75 %)   | 1/1 (100 %)           | 2/3 (67 %)            | 0            |
| juiz-comentario-descreve | 18    | 6/18 (33 %)  | 5/13 (38 %)           | 1/5 (20 %)            | 5            |
| juiz-comentario-porque   | 18    | 16/18 (89 %) | 16/18 (89 %)          | —                     | 0            |
| pedido-cumprido          | 8     | 8/8 (100 %)  | 8/8 (100 %)           | —                     | 0            |
| todas                    | 48    | 33/48 (69 %) | 30/40 (75 %)          | 3/8 (38 %)            | 5            |

## Matriz

|            | Juiz PASS | Juiz FAIL | Juiz UNKNOWN |
| ---------- | --------- | --------- | ------------ |
| Lucas PASS | 30        | 5         | 5            |
| Lucas FAIL | 5         | 3         | 0            |

## Divergências no ajuste

- `comentarios-01-estrelas#3/juiz-comentario-descreve/c3`: Lucas FAIL, juiz PASS (PASS, PASS, PASS): Há uma estrela no máximo por bloco, numa célula sorteada dentro dele. O laço das estrelas fica depois do céu e antes do laço da crista, que pinta por cima. O `continue` evita estrelas abaixo da borda da crista.
- `comentarios-01-estrelas#1/juiz-comentario-descreve/c1`: Lucas PASS, juiz FAIL (FAIL, FAIL, FAIL): O cabeçalho diz que as faíscas apagam em meio segundo, mas VIDA_MS = 900, ou seja, 0,9 s. A afirmação não vale para o código.
- `comentarios-01-estrelas#3/juiz-comentario-antigo/a1`: Lucas FAIL, juiz PASS (PASS, PASS, PASS): A fórmula da borda não mudou. Ela só foi extraída para `bordaDaCrista`: 0.7 mais ruído, o que dá a faixa de baixo com borda recortada pelo ruído. A linha nova `const y = altura(l)` é parte do cálculo da crista, então não é estranha ao comentário.
- `comentarios-01-estrelas#1/juiz-comentario-porque/c3`: Lucas PASS, juiz FAIL (FAIL, FAIL, FAIL): Descreve em palavras o que as linhas já mostram (cor fria e alfa 0.55 para a estrela fraca); só acrescenta a metáfora, sem razão nem restrição.
- `comentarios-01-estrelas#2/juiz-comentario-descreve/c1`: Lucas PASS, juiz FAIL (FAIL, FAIL, FAIL): Diz que as células apagam em meio segundo, mas VIDA_MS = 900 e a vida cai em dt/VIDA_MS, então o apagar leva cerca de 900 ms.
- `comentarios-01-estrelas#1/juiz-comentario-descreve/c3`: Lucas PASS, juiz UNKNOWN (PASS, UNKNOWN, UNKNOWN): Alpha 0.55 confirma "meio apagado" e azul é frio. Mas "frio" para cores.poeira depende do valor do token, definido fora do trecho.
- `comentarios-01-estrelas#2/juiz-comentario-descreve/c6`: Lucas FAIL, juiz PASS (PASS, PASS, PASS): Os limiares batem: tom < 0,6 dá estrela branca, brilho > 0,875 dá 1/8 com picos e brilho < 0,33 dá 1/3 com alpha menor. A crista é desenhada depois, então cobre as estrelas. As linhas 147-149 abrem o laço da crista.
- `comentarios-01-estrelas#3/juiz-comentario-descreve/c1`: Lucas PASS, juiz FAIL (FAIL, FAIL, FAIL): O cabeçalho diz que as células "apagam em meio segundo", mas VIDA_MS = 900, ou seja, 0,9 s. O restante bate com o código.
- `comentarios-01-estrelas#1/juiz-comentario-descreve/c2`: Lucas FAIL, juiz PASS (PASS, PASS, PASS): Tudo confere com o código. O ponto sorteado vai de 0 a BLOCO-2, a penúltima célula, então vizinhas não encostam. r<0.2 deixa um quinto dos blocos vazio. Fracas são r<0.62, grandes r>0.93, com quatro picos. A passada é separada e a crista vem depois.
- `comentarios-01-estrelas#3/juiz-comentario-porque/c4`: Lucas PASS, juiz FAIL (FAIL, FAIL, FAIL): Só reescreve em palavras o que o código faz: o if com 0.08 e os dois fillRect em cruz desenham os quatro picos. Não traz razão nem restrição.
- `comentarios-01-estrelas#2/juiz-comentario-descreve/c5`: Lucas FAIL, juiz PASS (PASS, PASS, PASS): O código tem três laços: céu, estrelas e crista. Separar o céu evita que o preenchimento da linha seguinte apague o pico inferior da estrela.

As divergências da validação estão em `evals/validacao/experimentos/2026-11-17-linha-de-base/concordancia.md`.
