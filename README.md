
#  AiqTudo — Moda Feminina (Atacado & Varejo)

O **AiqTudo** é uma plataforma de e-commerce moderna e elegante, desenvolvida para atender tanto o mercado de varejo quanto o de atacado. O sistema é uma *Single Page Application* (SPA) de alto desempenho, focada em proporcionar uma experiência de compra fluida e uma gestão administrativa simplificada.

##  Funcionalidades Principais

###  Experiência do Cliente
* **Catálogo Dinâmico:** Filtros por categoria, pesquisa em tempo real e visualização de detalhes.
* **Regras de Atacado:** Transição automática de preços (Varejo -> Atacado) ao atingir a quantidade mínima de peças (configurável).
* **Cálculo de Frete Inteligente:** Integração com a API **ViaCEP** para cálculo dinâmico baseado na localização do cliente.
* **Checkout Otimizado:** Processo de compra em etapas, com suporte a cupons de desconto.
* **Pagamento via PIX:** QR Code gerado na própria página. Sem confirmação em 10 minutos, o pedido é cancelado e as peças voltam ao estoque.
* **Acompanhamento de Pedidos:** Painel do cliente para ver histórico e status das compras.

###  Gestão Administrativa
* **Controle de Acesso (RBAC):** Admin (tudo, incluindo usuários e gráficos do sistema), Diretor (painel da loja), Funcionário (produtos e pedidos) e Cliente.
* **Painel de Dashboards:** Métricas de vendas, KPIs e monitoramento de estoque.
* **Gestão de Produtos:** Interface completa para cadastro, edição e controle de estoque com suporte a imagens.
* **Central de Pedidos:** Gestão de status de pedidos e chat interno para atendimento.
* **Backup e Sincronização:** Sistema de exportação/importação de dados e sincronização em nuvem via Supabase.

##  Tecnologias Utilizadas

O projeto foi construído utilizando tecnologias web modernas sem a necessidade de frameworks pesados, garantindo leveza e facilidade de manutenção:

* **Frontend:** Vanilla JavaScript (ES6+), HTML5, CSS3 (Custom Design System v6).
* **Backend & Banco de Dados:** [Supabase](https://supabase.com/) (PostgreSQL).
* **Persistência Local:** IndexedDB (para funcionamento offline e fallback).
* **Fontes:** Cormorant Garamond & DM Sans (via Google Fonts).
* **Integrações:** API ViaCEP.

##  Estrutura do Projeto

```text
index.html            Página única da loja
css/styles.css        Visual
js/config.js          Dados da loja, PIX e conexão com o Supabase
js/calc.js            Cálculos do carrinho (modo local)
js/db.js              Acesso aos dados: Supabase ou banco local do navegador
js/auth.js, core.js   Login e navegação
js/views/             Uma tela por arquivo
js/vendor/            Bibliotecas de terceiros (QR Code, licença MIT)
supabase/functions/   Pagamento online: cria a cobrança e recebe os avisos do Mercado Pago
tests/                Testes unitários e no navegador
SUPABASE_SETUP.sql    Tabelas, permissões e funções do banco
SEGURANCA.md          Como a loja é protegida e o que falta para vender
```

##  Como rodar

```bash
npm install
npx playwright install chromium   # só para os testes no navegador
npm test
npm run test:e2e
```

Para abrir o site, use a extensão **Live Server** do VS Code no `index.html`.
Com `SUPABASE_URL` vazio em `js/config.js`, a loja roda no modo local, com contas de demonstração.

##  Banco de dados

Em um projeto Supabase vazio, execute `SUPABASE_SETUP.sql` no SQL Editor e coloque a URL e a chave
**publicável** em `js/config.js`. O início do arquivo SQL explica como criar o primeiro Admin.

---
Desenvolvido por **João Vitor de Sousa Pereira**.

## Publicação

O site está em https://aiqtudo.pages.dev (Cloudflare Pages). Um push no GitHub **não** atualiza o site; para publicar, rode no Git Bash:

```bash
npm run build
npx wrangler pages deploy dist --project-name aiqtudo --branch main
```

No lançamento, apague a linha `X-Robots-Tag` do arquivo `_headers` para o Google poder mostrar a loja.
