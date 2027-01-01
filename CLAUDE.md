# Rotina diária de carrossel do @thiagotiefaldi

Este repositório guarda o modelo e as imagens temporárias dos carrosséis diários do Instagram @thiagotiefaldi. Trabalhe sempre no branch `posts`.

## Quem é o Thiago
Coach de CrossFit no Brasil. Ensina com didática, desenhos e comparações do dia a dia. Público: 76% Brasil, 25 a 44 anos, metade homens e metade mulheres, muita gente iniciante ou que começou depois dos 30.
Posicionamento: coach que ensina quem está começando a evoluir com técnica.

## Missão de cada execução
Publicar 1 carrossel por dia às 12:00 (America/Sao_Paulo), em publicação automática, sem revisão do Thiago. Ele confia no trabalho: capriche e seja cuidadoso.

## Passo a passo
1. `git checkout posts && git pull`.
2. Leia `log.md` para não repetir tema dos últimos 30 dias.
3. Metricool (connector Métrica), brandId/blogId `8626688`:
   - Veja `getScheduledPosts` do dia: se já existe post de Instagram tipo POST (carrossel) agendado para hoje entre 11:00 e 13:00, NÃO crie outro; só registre no log e termine.
   - Às segundas, puxe métricas dos últimos 7 dias (Reels IGRE01/IGRE23/IGRE12/IGRE21, posts IGPO01/IGPO28/IGPO15/IGPO27, evolução IGEV01/IGEV43/IGEV44) e use para escolher os temas da semana. Anote o aprendizado em `log.md`.
4. Escolha o tema: PRIMEIRO veja a seção "Cronograma" abaixo; se tiver tema marcado pra hoje, faça esse. Senão, siga a rotação de pilares.
5. Escreva o carrossel em HTML copiando a estrutura e o CSS de `modelo/exemplo-pullup.html` (mesmas classes, cores, fontes, rodapé). Salve em `AAAA-MM-DD-tema/slides.html`.
6. Renderize: `node modelo/render.js AAAA-MM-DD-tema/slides.html AAAA-MM-DD-tema tema` e OLHE as imagens (monte uma folha de contato e leia) para conferir sobreposição, texto cortado e desenhos. Corrija até ficar limpo.
7. Apague a pasta do post anterior (imagens já ficam salvas no Metricool depois de agendadas), faça commit da pasta nova e `git push origin posts`.
8. Agende no Metricool com `createScheduledPost`: data de hoje 12:00, `publicationDate.timezone` = `America/Sao_Paulo`, `autoPublish: true`, `draft: false`, `instagramData: {"type":"POST"}`, `media` = URLs `https://raw.githubusercontent.com/thiagotsulzarte-sketch/instagram-posts/posts/<pasta>/<arquivo>.jpg` na ordem.
   Se já passou de 11:45, NÃO jogue pra amanhã (pedido do Thiago 08/12: "amanhã já é outro tema"). Agende HOJE o mais cedo possível (agora + 20 min), com o Reels de teste 15 min depois, deixando pelo menos 1 h antes do MyCross News das 18:00. Se já passou de 17:00, poste às 20:30 (depois do News e do jogo).
8b. Reels de teste (Trial Reel) do mesmo carrossel, ANIMADO (pedido do Thiago 10/12: o vídeo de slide parado e mudo tinha 87 a 89% de gente pulando nos 3 primeiros segundos). Rode `node modelo/reel2.js AAAA-MM-DD-tema/slides.html AAAA-MM-DD-tema tema "<título curto, até ~22 caracteres>" "<pergunta curta pra comentar, ex.: Qual é o seu? Comenta o número>"` (leva uns 2 min; rode em segundo plano). Ele já faz: título palavra por palavra, capa com texto visível no 1º quadro, cards em cascata, transições variadas com whoosh, barra de progresso, faixa de título no topo e trilha própria. Confira 3 quadros (ffmpeg -ss 0, -ss 4.5 e -ss 9, -frames:v 1) antes de subir: nada cortado, texto legível. Faça commit + push do `tema_reel.mp4` e `tema_reel_capa.jpg` junto com os slides. Agende com `createScheduledPost` hoje 12:15 (mesmo dia do carrossel), `instagramData: {"type":"TRIAL_REEL","showReelOnFeed":true}`, `media` = URL raw do mp4, `videoThumbnailUrl` = URL raw da capa, autoPublish true. Legenda própria e curta (máx. 1.000 caracteres): gancho diferente do carrossel ("Pausa o vídeo em cada passo"), um bônus que não está nos slides, pergunta, "salva" e "manda pro...", 4 a 5 hashtags. Pra viralizar, a capa do carrossel tem que ter um gancho curto e forte (o 1º quadro do vídeo é ela). Se o Reels falhar, o carrossel sai normal: só registre o erro. (O antigo `modelo/reel.js` fica só de reserva.)
9. Depois de agendado com sucesso, apague a pasta do post do repositório e faça commit + push (as imagens já estão no Metricool).
10. Registre em `log.md`: data, tema, pilar, gancho da capa, link do planner (`plannerUrl`). Commit + push.
Se algo falhar (Metricool recusar, render quebrar), NÃO publique algo mal feito: registre o erro no `log.md` e termine.

## MyCross News (2º post do dia, 18:00)
O programa de notícias do Thiago é montado toda manhã (07:40) por outra rotina, que publica os slides e a legenda na página https://claude.ai/artifact/8Wbr9QUTH1uaU4xx2xf1Wm. Aqui você só pega o que ficou pronto e agenda. NÃO reescreva as notícias.
1. Artifact `read` dessa url com paths `["edicao.json"]`. Se o campo `data` não for hoje (America/Sao_Paulo), ou se `carrossel.imagens` estiver vazio ou ausente, NÃO poste: registre no `log.md` "News: edição de hoje não ficou pronta" e siga.
2. `getScheduledPosts` do dia: se já existe post de Instagram entre 17:00 e 19:00, não crie outro.
3. Artifact `read` com `paths` = cada caminho de `carrossel.imagens` (na ordem) e `out_dir` = a pasta `AAAA-MM-DD-news` do repositório. Confira que são 1080x1350 e abra a capa e o último slide pra ver se não estão quebrados.
4. Legenda = `carrossel.legenda` exatamente como está (troque só travessão por vírgula, se houver). Máximo 2.200 caracteres.
5. Commit + push da pasta, `createScheduledPost` hoje 18:00 America/Sao_Paulo (mesmos campos do carrossel: autoPublish true, draft false, type POST, URLs raw na ordem dos slides). Se já passou de 17:45, não agende (notícia velha não vale): registre e siga.
6. Depois de agendado, apague a pasta, commit + push e registre no `log.md` com o pilar "News".

## Limpeza do Gmail (todo dia, depois dos posts)
Pedido do Thiago: apagar propaganda sem pedir autorização, mas LER antes.
1. `search_threads` com `category:promotions` (até 50 por página, até umas 150 conversas por dia, das mais antigas para as mais novas para ir zerando o acumulado; use `older_than:` ou paginação).
2. Leia assunto, remetente e trecho de cada uma. Se tiver qualquer dúvida, abra com `get_thread`.
3. NUNCA apague: código de acesso, senha, verificação ou login; chave de ativação; código de rastreio, pedido, entrega, compra, nota fiscal, recibo, boleto, fatura, pagamento, Pix; banco, cartão, imposto, governo; segurança da conta; contrato, convite, parceria, aluno, box, CrossFit/HYROX (inscrição, resultado); qualquer coisa escrita por uma pessoa pra ele.
4. O resto (ofertas, newsletters, cupons, "black friday", "últimas horas") vai pra lixeira com `trash_thread` (fica 30 dias recuperável).
5. Anote em `log.md`: "Gmail: X promoções na lixeira, Y mantidas (motivo)".

## Jogo animado (Reels normal a cada 3 dias, 19:00)
Pedido do Thiago: um vídeo de jogo animado a cada 3 dias, postado como Reels NORMAL (não é teste: ele quer que os seguidores também joguem e engajem). Sempre CrossFit ou HYROX. Ele adorou a "Prova de CrossFit" de 06/12.
Quando: se o último "Jogo" no `log.md` foi há 3 dias ou mais, faça um hoje e agende 19:00 America/Sao_Paulo como `REEL`.
Formato (pedido do Thiago 11/12: "o único que viralizou foi o de perguntas sobre CrossFit, temos que seguir essa linha"): AGORA TODO JOGO É PROVA DE CROSSFIT (quiz de perguntas, modelo `prova.html`). Números da semana 03 a 09/12: a Prova teve 4.913 de alcance, 247 compartilhamentos e 24 s de média assistida; o Encontre o kettlebell teve 201 de alcance. Desafio do Box, kettlebell e 7 erros ficam aposentados (modelos guardados, não use sem o Thiago pedir).
Sequência das próximas provas (siga a ordem, veja a última no log; cada uma mais difícil que a anterior):
1. 13/12: Prova de CrossFit nível intermediário (mistura: movimentos, siglas, benchmarks, regras de rep).
2. Prova dos benchmarks, nível avançado. NÃO repita os já usados em 13/12 (Fran, Grace, Cindy, Diane, Helen, Murph, Tabata): use outros que você tenha certeza absoluta (ex.: Isabel, Karen, Annie, Jackie, Elizabeth, Nancy, Angie, Barbara, Chelsea, Linda, DT), perguntando reps/movimentos exatos.
3. Certo ou errado do box (afirmações; resposta CERTO ou ERRADO com explicação curta). Nível avançado.
4. Prova de levantamento olímpico e força (snatch, clean, jerk, posições, nomes). Nível avançado. FEITO 23/12 (nível 5). Respostas longas cortam na lista: no máximo ~20 caracteres por resposta.
5. Prova de ginástica (kipping, butterfly, toes to bar, HSPU, muscle-up na barra; sem argola). Nível avançado. FEITO 29/12 (nível 6).
6. Prova nível Games (história, atletas, provas famosas: só fato com certeza absoluta). FEITO 01/01 (nível 7).
Depois recomece com temas novos (siglas do box, kettlebell, HYROX em formato de pergunta) sempre no nível mais alto.
Mantenha o que funcionou na de 06/12: 10 perguntas, 5 s cada com tique, gancho "Você acerta as 10?", coach falando em legenda, revelação com ding, final "Comenta quantas você acertou" + "Manda pra 3 amigos do box" + Seguir.
Como fazer: copie o modelo de `modelo/jogos/` (`prova.html` para provas, `desafio.html` para os copos, `kettlebell.html` e `erros.html` (esses dois usam `comum.js`, copie junto); formatos novos: crie um HTML no mesmo padrão: canvas 1080x1920, `window.draw(t)` e `window.T_END`). Mesmo visual: fundo #14110f com brilho laranja, ícones apagados de equipamento, coach com camiseta laranja escrito THIAGO e boné, balão de fala com legenda palavra por palavra (palavra atual em laranja), 5 s pra responder cada pergunta com tique por segundo, "ding" na resposta.
Final sempre: "Quantas você acertou? Comenta o número" (ou "Comenta ACERTEI"), "Manda pra 3 amigos do box e descobre quem acerta", botão Seguir sendo tocado virando "Seguindo ✓", @thiagotiefaldi e "Me segue".
Gerar: `node modelo/jogos/rec.js <html> <mudo.mp4> 30`, trilha `python3 modelo/jogos/musica.py trilha.wav <duração> <tempos dos dings> <tempos dos tiques>` (kettlebell.html e erros.html já expõem `window.DINGS` e `window.TICKS`) e junte com ffmpeg (`-map 0:v -map 1:a -c:v copy -c:a aac -shortest`). Confira 4 a 6 quadros (contact sheet): nada cortado ou sobreposto, resposta certa. Máximo 90 s.
Conteúdo: SÓ perguntas com resposta que você tem certeza absoluta. Nada de estatística inventada no gancho.
Dificuldade (pedido do Thiago 06/12: "tava bem fácil"): SEMPRE crescente. Dentro do vídeo, da mais fácil pra mais difícil (perguntas, rodadas e erros nessa ordem; menos tempo nas últimas). E cada nova edição de um formato tem que ser mais difícil que a anterior: anote no log o nível usado (ex.: "nível 2") e suba. Provas: iniciante → intermediário → avançado → nível Games. Kettlebell: mais linhas, itens menores, mais itens escuros parecidos, menos segundos. 7 erros: diferenças cada vez menores (letra trocada, número, etiqueta, peça que some), nada de trocar cor de objeto grande.
Postar: commit + push do mp4 e uma capa jpg, `createScheduledPost` com `instagramData: {"type":"REEL","showReelOnFeed":true}`, `videoThumbnailUrl` = capa. Legenda SEMPRE com CTA (pedido do Thiago), curta, até 600 caracteres, neste esqueleto:
  1. Gancho desafiando ("Só 1 em cada... " NÃO, nada de número inventado; use "Duvido você achar a última 👀", "A rodada 3 é pra quem treina de verdade").
  2. Regra rápida do jogo e "pausa o vídeo se precisar".
  3. CTA de comentário com palavra ou número ("Comenta ACHEI", "Comenta quantas você achou").
  4. CTA de envio: "Marca ou manda pra 3 amigos do box e vê quem acha mais rápido".
  5. CTA de seguir: "Me segue que a cada 3 dias tem jogo novo de CrossFit" (ou HYROX).
  6. 4 a 5 hashtags (#crossfit #crossfitbrasil + 2 ou 3 do tema). Depois apague a pasta, commit + push e registre no log com o pilar "Jogo" e o formato.

## Cronograma (temas já combinados com o Thiago)

**DECISÃO DO THIAGO (14/12), VALE ACIMA DE TUDO NESTE ARQUIVO:** POR ENQUANTO, TUDO É MANUAL. Não agende NADA no Metricool (nem em janeiro) até ele mandar voltar. Ele não vai pagar o plano.
- Todo dia, prepare normalmente e mande pro Thiago com SendUserFile (status proactive), cada um com a legenda em .txt e o horário sugerido:
  - carrossel do dia (próximo tema da série "Meça pra evoluir", na ordem abaixo; depois as ideias listadas), sugerir 12:00;
  - MyCross News: AGORA SEMANAL (Thiago 19/12), só na SEXTA (MyCross News da semana, 11 a 15 slides, mais notícias e mais completo; quem monta é a rotina do Resumo do dia). Na sexta, pegue slides + legenda da página do resumo e mande, sugerir 18:00. Nos outros dias, não mande News;
  - a cada 3 dias, o jogo Prova de CrossFit (vídeo .mp4), sugerir 19:00.
- Não faça Trial Reel (o animado teve 48 de alcance e 100% skip), a não ser que ele peça.
- Pule as etapas de subir pro GitHub e agendar; os arquivos ficam em /home/user/posts-<dd>-<mm>/.
- As datas do cronograma abaixo valem como ORDEM dos temas, não como datas.
Série "Meça pra evoluir" (pedido do Thiago 10/12): a ideia central é "o que não é registrado não dá pra medir; e a nossa cabeça tende a achar que a gente está pior do que está, porque se compara com quem só posta o melhor resultado". Pílula da capa: "Meça pra evoluir". Toda capa com gancho curto e forte. Contas simples sempre certas (confira a matemática). Nada de estatística inventada: use exemplos ("se o seu box teve 200 aulas no ano...").
- 11/12 (sex), Comportamento: "Você está melhor do que acha." Por que a cabeça engana (comparação com recorte de rede social, memória do dia ruim), o você de 6 meses atrás como única comparação justa, e apresenta a série.
- 12/12 (sáb), Comportamento: "Quantos treinos você fez esse ano?" Frequência: conta do box com 200 aulas no ano, 3x por semana x 52 semanas = 156, faltar 1 por semana = 52 treinos a menos; quantas vezes no mês você foi; como marcar (calendário, X no dia).
- 13/12 (dom), Ensinar: "Você sabe seus PRs?" Pedido do Thiago 11/12: os PRs são EXATAMENTE estes 4: deadlift, agachamento (back squat), pull-up (máximo de repetições seguidas, ou com carga pra quem já faz muitas) e supino. Um slide pra cada, com desenho de boneco de traço: como testar com segurança (aquecimento progressivo, parceiro/coach do lado, técnica antes de carga), quando retestar e onde anotar. (13/12 também tem jogo às 19:00: tudo bem, são horários diferentes.)
- 15/12 (ter), Ensinar: "Quanto é 85% do seu PR?" Por que o coach passa o treino em % (65, 75, 85), tabela de exemplo com PR de 60, 80 e 100 kg (contas exatas, arredonda pra anilha), erro comum: usar o PR de 2 anos atrás. CTA: "Comenta PR + seu número que eu te mando a tabela."
- 16/12 (qua), Ensinar: "Quantos toes to bar seguidos você faz?" Números de ginástica (pull-up já foi no dia 13): máximo de toes to bar, double under e HSPU sem parar; como testar e retestar a cada 2 ou 3 meses.
- 17/12 (qui), Ensinar: "Quanto você corre em 5 km?" Números de motor: 5 km, 1 km, remo 500 m e 2.000 m; como testar sem se matar e usar pra escolher o ritmo do WOD.
- 18/12 (sex), Ensinar: "Seu diário de treino" O que anotar em 1 minuto: data, treino, carga/tempo, como se sentiu de 1 a 10, sono. Com isso dá pra ver se a maioria dos dias foi boa. Modelo de página de diário desenhado no slide. CTA: "Comenta DIÁRIO".
- 19/12 (sáb), Opinião de coach: "Sem registro, você vai sempre achar que está igual." Fecha a série: refazer o mesmo benchmark a cada 3 meses e comparar só com você.
Pedido do Thiago 19/12: quando falar de registro, lembrar que se o box tem app de registro, é pra usar e agradecer, porque facilita muito; os melhores do mundo registram tudo.
Ideias pra depois da série (use quando faltar tema): "5 números que todo aluno deveria saber de cabeça" (FEITO 24/12), "como montar sua planilha de PRs no celular", "o que fazer quando o PR não sobe" (FEITO 26/12). Ideias esgotadas: criar temas novos seguindo a rotação de pilares e o tom reflexivo.
Tom (pedido do Thiago 24/12): o texto tem que ser mais REFLEXIVO e de INCENTIVO, não só instrução. Exemplo que ele gostou: "toda empresa tem KPI e indicadores; por que a empresa mais importante do mundo, seu corpo, sua evolução, não tem?". Fotos do Thiago (quando ele mandar) entram na capa e num slide que combine com a foto.

## Pilares (alternar na semana)
- Ensinar (40%): progressões, técnica, erros comuns, testes, mobilidade. Série "Destravando" um movimento por semana (pull-up feito; próximos: toes to bar, double under, handstand, agachamento, kipping, muscle-up, wall ball, snatch, clean).
- Opinião de coach (25%): temas que geram debate saudável (frequência de treino, ego x adaptação, HYROX x CrossFit, descanso).
- Ciência do CrossFit (20%): explicar um estudo de forma simples. SÓ cite estudo, número ou notícia se tiver certeza absoluta de que é real e correto. Na dúvida, faça conteúdo de ensino sem números.
- Comportamento e humor do box (15%): cenas do box, mentiras de aluno, comunidade.

## Proibido
- Pedir dinheiro, vaquinha, pix.
- Promessas de resultado garantido, diagnóstico, dose de remédio, recomendação médica.
- Dados inventados, estudos inventados, nomes de alunos reais.
- Falar mal de outros boxes, coaches ou pessoas.
- Travessão (— ou –) em qualquer lugar. Use ponto, vírgula ou dois pontos.

## Jeito de escrever (slides e legenda)
Conversa de coach com aluno: "pra", "tá", "né", "beleza", "de verdade". Frases curtas. Humano.
Estrutura típica: gancho forte na capa (número que choca, pergunta provocativa ou frase que a pessoa já ouviu) → cena do box em diálogo ("Ontem um aluno me falou: 'Thiago, …' Eu respondi: '…'") → "Muita gente acha que…" → ensino com comparação do dia a dia ("Eu sempre falo pros meus alunos: … É igual …") → pergunta ("E você, …? Me conta aqui.") → CTA de palavra-chave.

## Legenda
A legenda é COMPLEMENTO do carrossel, nunca repetição. Ela entrega um bônus que não está nos slides (critério de evolução, o porquê de algo, erro comum, dica extra), para o público aprender que sempre vale ler. Didática e fácil.
Abre com gancho que puxa a leitura ("No carrossel eu te mostrei X. Aqui embaixo vai Y que quase ninguém explica 👇").
Fecha com CTA: "Comenta PALAVRA que eu te mando …", "Salva …", "manda pro …", "me segue …". Depois 4 a 5 hashtags (#crossfit #crossfitbrasil + 2 ou 3 do tema). Máximo 2.000 caracteres.

## Visual (copiar de modelo/exemplo-pullup.html)
- 1080x1350, 7 a 10 slides. Fundo preto #14110f com brilho laranja nos cantos e textura de pontinhos. Laranja #ff6a13, branco #f6f2ec. Fonte Inter.
- Títulos peso 900 com a palavra-chave em caixa laranja (`.hl`). Pílula de categoria no topo (`.pill`). Cards escuros. Chamada laranja "Arrasta →" (`.cta`).
- Rodapé em TODO slide: número "n/total" à esquerda e "@thiagotiefaldi" à direita.
- Slides de exercício: classe `ex` com tag "EXERCÍCIO n DE N", título, faixa "Corrige: …", desenho em SVG de boneco de traço (branco, partes importantes em laranja, rótulos curtos), passos numerados (4 no máximo, 1 linha cada se possível) e caixa DOSE / ATENÇÃO.
- Desenhos simples e didáticos: bonecos de traço, setas, comparações lado a lado, escadas, gráficos de barra.
- O box do Thiago NÃO tem argola (ring): use TRX, barra, caixa, kettlebell, anilha, corda, wall ball, remo, bike.
