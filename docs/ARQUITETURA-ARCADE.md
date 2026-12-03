# Modo Arcade — arquitetura

Rascunho para discutir com o Levi (XSTAR) antes de programar.

## 1. Ideia em uma frase

Uma **fila de inimigos da CPU**, cada um mais difícil que o anterior, num planeta diferente. Você tem **3 vidas**. Perdeu as 3, acabou. A pontuação final vai para o ranking online.

Diferença para a Campanha: a Campanha tem 8 fases fixas e progresso salvo. O Arcade é uma corrida só, sem progresso salvo, onde o que vale é **até onde você chega e quantos pontos faz**.

## 2. Regras

- Cada partida é um **1 contra 1** contra a CPU, jogado com o motor que já existe.
- Vencer a rodada: sobe para a próxima. Perder a rodada: perde 1 vida e **repete a mesma rodada** (inimigo novo, mesmo nível).
- Empate (os dois morrem): conta como derrota leve, perde 1 vida.
- Sem vidas: **GAME OVER**, tela de resultado, envio da pontuação.
- A cada 5 rodadas vence-se um **chefe** (CPU Mestre, vida x1,5) e ganha-se **+1 vida** (máximo 5).
- Seu tanque é escolhido no começo e **fica o mesmo** a corrida inteira. Tanques trancados continuam trancados.
- Sem sandbox, sem beta, sem hackeado: o Arcade é sempre "partida honesta".

## 3. Dificuldade crescente

A rodada `n` (começando em 1) define tudo a partir de uma tabela, para o Levi poder ajustar sem mexer no código do jogo.

| Rodadas | Nível da CPU | Planeta | Extras |
|---|---|---|---|
| 1–3 | Fácil → Normal | sorteado | — |
| 4–6 | Normal | sorteado | vento 1,3x |
| 7–9 | Difícil | sorteado | CPU escolhe tanque com counter-pick |
| 10+ | Mestre | sorteado | vento 1,5x; a cada rodada a CPU ganha +5% de vida |

O inimigo sai de `TANQUES` (sorteio, sem repetir o das últimas 2 rodadas). O `NIVEIS` existente já traz erro de mira, ganância e espera, então não precisa de IA nova.

## 4. Pontuação

Por rodada vencida: `base + bônus`.

- **Base:** `PONTOS_POR_NIVEL[nível]` (os mesmos valores do ranking atual: 1, 2, 3, 5), multiplicados pelo número da rodada.
- **Bônus de vida:** + vida restante em % ÷ 10 (acabou inteiro = +10).
- **Bônus de velocidade:** + 5 se vencer em até 6 turnos.
- **Bônus de chefe:** + 25.
- **Combo:** vencer sem perder vida em rodadas seguidas multiplica o bônus por 1,0 / 1,2 / 1,5 / 2,0 (teto).

O total da corrida é um número só (`pontosArcade`), mostrado no topo da tela durante a partida.

## 5. Máquina de estados

```
MENU → ESCOLHA_TANQUE → ROUND_INTRO → PARTIDA → ROUND_FIM
                              ↑                      │
                              │   venceu / perdeu    ▼
                              └────────────  vidas > 0 ?
                                                 │ não
                                                 ▼
                                            GAME_OVER → ENVIO_RANKING → MENU
```

- `ROUND_INTRO`: tela de 2 segundos com "RODADA 4 · ❤❤❤ · CPU Normal · Marte".
- `PARTIDA`: o motor atual, sem alterações (`novoJogo()` + `terminarPartida()`).
- `ROUND_FIM`: calcula pontos, atualiza vidas, decide a próxima rodada.

## 6. Como encaixa no código atual

Tudo continua no `index.html` único. Nada do motor de batalha muda; o Arcade é uma **camada em volta**.

**Novo estado global** (um objeto só, fácil de zerar):

```js
let arcade = null;   // null = não está no modo Arcade
// quando ativo:
// { rodada, vidas, pontos, combo, tanque, historico: [] }
```

**Novas funções** (todas num bloco `/* ARCADE */`):

- `iniciarArcade()` — cria `arcade`, abre a escolha de tanque.
- `configurarRodada(n)` — devolve `{ nivel, planeta, tanqueInimigo, vento, chefe }` pela tabela da seção 3.
- `comecarRodada()` — preenche `niveis`, `escolha`, `planetaAtual`, chama `aplicarRegras()` e `novoJogo()`, como `btRapida` já faz.
- `fimDaRodada(vencedor)` — pontos, vidas, combo; chama `comecarRodada()` ou `gameOver()`.
- `gameOver()` — tela de resultado, chama `enviarPontuacao()` (já existe), volta ao menu.

**Pontos de contato com o código que já existe** (os únicos lugares que precisam de um `if(arcade)`):

1. `terminarPartida()` (~linha 2037): se `arcade`, chama `fimDaRodada()` no lugar do texto de vitória e **não** soma vitórias de desbloqueio nem envia pontos por partida.
2. Botão do `#aviso` ("JOGAR DE NOVO"): vira "PRÓXIMA RODADA" ou "FIM".
3. `telaInicio`: novo botão `🕹️ ARCADE`, ao lado de Campanha.
4. `emPartida` / botão de sair: sair no meio de uma corrida abre confirmação e **conta como game over** (envia os pontos feitos até ali).

**Reaproveitado sem mudança:** `NIVEIS`, `PLANETAS`, `TANQUES`, `escolherTanqueIA()` (counter-pick), `aplicarRegras()`, `tanqueLiberado()`, `avisar()`, sons.

## 7. Ranking

Hoje a tabela `ranking` (Supabase) tem `apelido` e `pontos`, e o placar soma todas as linhas por apelido. Para o Arcade o que importa é a **melhor corrida**, não a soma.

Proposta: adicionar uma coluna `modo` (`'vitoria'` ou `'arcade'`) com padrão `'vitoria'`, assim as linhas antigas continuam valendo.

- Envio: `POST /rest/v1/ranking` com `{ apelido, pontos, modo: 'arcade' }`.
- Leitura: `?modo=eq.arcade`, pegando o **máximo por apelido** (e não a soma).
- Tela de ranking com duas abas: **VITÓRIAS** (soma, como hoje) e **ARCADE** (melhor corrida).
- Guardar também `rodada` (até onde chegou) para mostrar "12.480 pts · rodada 9".

Trapaça: como a chave é pública, qualquer um consegue enviar qualquer número. Isso já foi aceito (não vale dinheiro). Mitigação barata: a regra da tabela rejeita `pontos` acima de um teto razoável (por exemplo 100.000).

## 8. Interface

- **Menu inicial:** botão `🕹️ ARCADE` com o recorde pessoal pequeno embaixo.
- **Escolha de tanque:** reaproveita a tela de seleção, mas só com 1 coluna (você). Sem planeta, sem "quantos tanques", sem modos.
- **Durante a partida:** faixa fina no topo com `RODADA 4 · ❤❤🖤 · 3.240 pts`.
- **Game over:** pontuação final, rodada alcançada, recorde pessoal (salvo em `localStorage`), botões `JOGAR DE NOVO` e `🏠 INÍCIO`.

## 9. Salvamento local

`localStorage['arcadeRecorde']` = `{ pontos, rodada, tanque, data }`. A corrida em andamento **não** é salva: fechou a aba, perdeu. É coerente com o estilo fliperama e evita bugs de estado.

## 10. Ordem de implementação sugerida

1. Tabela de dificuldade (`ARCADE_RODADAS`) e `configurarRodada()`, testada no Node sem tela.
2. Estado `arcade` + `iniciarArcade()` + botão no menu, rodando 1 rodada.
3. Ligar `terminarPartida()` a `fimDaRodada()`: vidas, rodada seguinte, game over.
4. Pontuação e combo, com a faixa do topo.
5. Tela de game over + recorde local.
6. Ranking online: coluna `modo` no Supabase, envio, aba ARCADE.
7. Chefes e vida extra.

Cada passo deixa o jogo jogável. Se algo quebrar, o passo anterior continua valendo.

## 11. Decisões do Levi (14/11/2026)

- Começa com **3 vidas** (chefe vencido dá +1, máximo 5).
- **Empate repete a rodada**, sem perder vida.
- Inimigos **sorteados** a cada rodada; **chefes** a cada 5 rodadas, cada um com mais vida, mais dano e nível maior (Difícil no 1º, Mestre a partir do 2º).
- **Mesmo tanque** a corrida toda. **Caixas ⭐** de melhoria (+15 vida, +20 combustível ou +8% de dano) valem para as rodadas seguintes.

## 12. Estado da implementação

Feito: rodadas, vidas, chefes, melhorias, pontuação, faixa no topo, game over, recorde local e **ranking online**.

Ranking (decisão do Levi, 03/12/2026): o ranking é só do Arcade. Partida normal e campanha não geram pontos. Ao fim da corrida (game over ou saindo no meio) a pontuação final é enviada uma vez; a tela mostra a **melhor corrida** de cada apelido. Não precisou da coluna `modo`: linhas antigas (pontos por vitória, menores que 15) são ignoradas na leitura.
