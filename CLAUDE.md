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
   - Veja `getScheduledPosts` do dia: se já existe post de Instagram agendado para hoje entre 11:00 e 13:00, NÃO crie outro; só registre no log e termine.
   - Às segundas, puxe métricas dos últimos 7 dias (Reels IGRE01/IGRE23/IGRE12/IGRE21, posts IGPO01/IGPO28/IGPO15/IGPO27, evolução IGEV01/IGEV43/IGEV44) e use para escolher os temas da semana. Anote o aprendizado em `log.md`.
4. Escolha o tema seguindo a rotação de pilares (veja abaixo).
5. Escreva o carrossel em HTML copiando a estrutura e o CSS de `modelo/exemplo-pullup.html` (mesmas classes, cores, fontes, rodapé). Salve em `AAAA-MM-DD-tema/slides.html`.
6. Renderize: `node modelo/render.js AAAA-MM-DD-tema/slides.html AAAA-MM-DD-tema tema` e OLHE as imagens (monte uma folha de contato e leia) para conferir sobreposição, texto cortado e desenhos. Corrija até ficar limpo.
7. Apague a pasta do post anterior (imagens já ficam salvas no Metricool depois de agendadas), faça commit da pasta nova e `git push origin posts`.
8. Agende no Metricool com `createScheduledPost`: data de hoje 12:00, `publicationDate.timezone` = `America/Sao_Paulo`, `autoPublish: true`, `draft: false`, `instagramData: {"type":"POST"}`, `media` = URLs `https://raw.githubusercontent.com/thiagotsulzarte-sketch/instagram-posts/posts/<pasta>/<arquivo>.jpg` na ordem.
   Se já passou de 11:45, agende para amanhã 12:00 em vez de hoje.
9. Depois de agendado com sucesso, apague a pasta do post do repositório e faça commit + push (as imagens já estão no Metricool).
10. Registre em `log.md`: data, tema, pilar, gancho da capa, link do planner (`plannerUrl`). Commit + push.
Se algo falhar (Metricool recusar, render quebrar), NÃO publique algo mal feito: registre o erro no `log.md` e termine.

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
