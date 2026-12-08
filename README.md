# MyCross PRs

App de celular (web instalável) para a academia registrar **PRs**, ver a **evolução** de cada aluno e lançar o **score dos treinos**.

- **Administrador (coach):** cadastra alunos, marca os dias de PR (ex.: “Clean and Jerk, 15/12”), cadastra treinos e vê **tudo de todo mundo**, incluindo rankings e a evolução de cada aluno.
- **Aluno:** entra com e-mail e senha, lança o próprio resultado e vê **só os números dele**: recorde, maior, menor, tentativas, quanto evoluiu e um gráfico mostrando onde superou ou regrediu.
- **Treinos:** score com RX ou Scaled e se fechou dentro do time cap (se não fechou, quantas repetições fez).
- O app já vem com cerca de 70 movimentos cadastrados (levantamentos, ginástica, cardio, Girls, Hero WODs como Murph). Dá para adicionar outros.

Tudo de graça: o site fica no GitHub Pages e os dados no Supabase (plano gratuito).

Enquanto o Supabase não estiver configurado, o app abre em **modo demonstração**, com alunos de exemplo.

---

## Como colocar no ar (uma vez só, uns 10 minutos)

### 1. Criar o projeto no Supabase
1. Entre em **https://supabase.com** e clique em **Start your project**. Dá para criar a conta com o GitHub.
2. Clique em **New project**. Escolha um nome (ex.: `mycross-prs`), crie uma senha para o banco (guarde-a) e selecione a região **South America (São Paulo)**.
3. Espere uns 2 minutos até o projeto ficar pronto.

### 2. Criar as tabelas
1. No menu lateral, abra **SQL Editor** e clique em **New query**.
2. Copie **todo** o conteúdo do arquivo [`supabase/schema.sql`](supabase/schema.sql), cole e clique em **Run**.

### 3. Desligar a confirmação de e-mail
No plano grátis, o Supabase só envia poucos e-mails por hora. Para os alunos criarem a senha sem esperar e-mail:
**Authentication → Sign In / Providers → Email →** desmarque **Confirm email** e salve.

A segurança fica por conta do **código de convite**: só entra quem tem o código que o coach enviou.

### 4. Pegar as duas chaves
Em **Project Settings → API Keys** (ou **Data API**), copie:
- **Project URL** (algo como `https://abcd1234.supabase.co`)
- **Publishable key** (ou **anon public**, na aba *Legacy API keys*)

Coloque as duas no arquivo [`config.js`](config.js), ou mande para o Claude colocar. Essas chaves são públicas por natureza: quem protege os dados são as regras do banco.

> ⚠️ Nunca use a chave **service_role** / **secret** no app.

### 5. Primeiro acesso do administrador
1. Abra o site, toque em **Primeiro acesso** e crie sua senha.
2. O app vai perguntar seu nome. Você vira o **administrador**. Isso só funciona para a primeira pessoa, então faça logo depois de configurar.

### 6. Cadastrar os alunos
Na aba **Alunos → + Adicionar**, informe o nome e o e-mail. O app gera um **código de convite** e um botão **Enviar no WhatsApp** com a mensagem pronta.

O aluno abre o link, toca em **Primeiro acesso**, usa o e-mail cadastrado, cria a senha e digita o código.

Se um aluno esquecer a senha: em **Alunos**, toque no nome dele e use **Resetar acesso**. Ele recebe um código novo e os PRs continuam salvos.

---

## Instalar no celular
- **iPhone:** abra o link no **Safari**, toque em **Compartilhar** e depois em **Adicionar à Tela de Início**.
- **Android:** no Chrome, toque nos três pontinhos e depois em **Instalar app**.

## Arquivos
| Arquivo | O que é |
|---|---|
| `index.html`, `styles.css`, `app.js` | O app |
| `config.js` | Endereço e chave do Supabase |
| `supabase/schema.sql` | Tabelas, regras de acesso e lista de movimentos |
| `manifest.webmanifest`, `sw.js`, `icons/` | Instalação como app no celular |
| `vendor/supabase.js` | Biblioteca oficial do Supabase (v2.118.0) |
