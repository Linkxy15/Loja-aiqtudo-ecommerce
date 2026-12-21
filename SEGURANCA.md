# Revisão de segurança — AiqTudo

Estado em dezembro de 2026. O que já foi corrigido no código e o que só fecha de vez ao ligar o Supabase.

## Corrigido nesta etapa
| Problema | Correção |
|---|---|
| Senhas salvas em `btoa` (base64, reversível) | PBKDF2-SHA256, 150 mil iterações, salt aleatório (`js/senha.js`). Contas antigas são convertidas no primeiro login. |
| Contas padrão com senha conhecida (`diretor123`, `gerente123`) no banco na nuvem | Com o Supabase ligado nenhuma conta padrão é criada. O primeiro acesso cria o Diretor. As contas de demonstração existem só no modo local. |
| Senha fraca (mín. 6) | Mínimo de 8, com letras e números, no cadastro, na troca de senha e no painel do Diretor. |
| XSS (HTML injetado em nomes, busca, tamanhos, URLs) | `esc()` agora escapa `& < > " '` e os pontos de interpolação foram revisados. |
| Loja ficar sem Diretor | Não é possível remover nem rebaixar o último Diretor. |
| Importar backup ignorava o banco na nuvem | Bloqueado no modo nuvem. |
| E-mail com maiúsculas/espaços duplicava contas | E-mail normalizado (minúsculas, sem espaços). |

## Riscos que continuam (exigem o Supabase)
1. **A chave `anon` fica no navegador e o banco aceita tudo que ela pedir.** Qualquer pessoa pode ler a tabela `users` (inclusive os hashes) e gravar pedidos, produtos e papéis. Hoje o "controle de acesso" (cliente, funcionário, diretor) só existe na tela.
2. **Preço, cupom, frete e estoque são calculados no navegador.** Um cliente mal-intencionado pode alterar o total do próprio pedido.
3. **Cartão é simulado.** O formulário de cartão não cobra nada e não grava os dados. Antes de vender de verdade use um gateway (Mercado Pago, Pagar.me, Stripe).
4. **Chave PIX de teste** em `js/config.js` (trocar pela oficial ao publicar).
5. **Sessão** guardada em `sessionStorage` com o papel do usuário (confiável só para exibir telas).

## Plano para publicar (a fazer quando houver um projeto Supabase para testar)
1. **Supabase Auth** no lugar da tabela `users` própria: login e cadastro por `/auth/v1`, e-mail confirmado, recuperação de senha.
2. Tabela `profiles (id uuid = auth.uid(), name, role)`; o papel só é alterado por função do servidor.
3. **RLS** em todas as tabelas, por exemplo:
   - `products`: leitura pública; escrita só `funcionario`/`admin`.
   - `orders`: cliente lê e cria os próprios; funcionário e diretor leem todos e mudam o status.
   - `messages`: só os participantes do pedido.
   - `users/profiles`: cada um lê o próprio; o diretor lê todos.
4. **Função no servidor (RPC) para criar pedido**: recalcula total, frete, cupom e baixa estoque de forma atômica.
5. Gateway de pagamento com confirmação por webhook (o PIX deixa de depender do clique em "Já paguei").
6. Publicar em HTTPS (GitHub Pages, Netlify ou Vercel) com a chave `anon` no `config.js`. A `service_role` nunca vai para o navegador.
7. Remover `cliente@aiqtudo.com` e as contas de demonstração do modo local antes da publicação.
