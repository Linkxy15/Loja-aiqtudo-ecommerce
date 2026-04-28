
#  AiqTudo — Moda Feminina (Atacado & Varejo)

O **AiqTudo** é uma plataforma de e-commerce moderna e elegante, desenvolvida para atender tanto o mercado de varejo quanto o de atacado. O sistema é uma *Single Page Application* (SPA) de alto desempenho, focada em proporcionar uma experiência de compra fluida e uma gestão administrativa simplificada.

##  Funcionalidades Principais

###  Experiência do Cliente
* **Catálogo Dinâmico:** Filtros por categoria, pesquisa em tempo real e visualização de detalhes.
* **Regras de Atacado:** Transição automática de preços (Varejo -> Atacado) ao atingir a quantidade mínima de peças (configurável).
* **Cálculo de Frete Inteligente:** Integração com a API **ViaCEP** para cálculo dinâmico baseado na localização do cliente.
* **Checkout Otimizado:** Processo de compra em etapas, com suporte a cupons de desconto.
* **Pagamento via PIX:** Geração de dados de pagamento diretamente na plataforma.
* **Acompanhamento de Pedidos:** Painel do cliente para ver histórico e status das compras.

###  Gestão Administrativa
* **Controle de Acesso (RBAC):** Níveis diferenciados para Administradores, Funcionários e Clientes.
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
├── index.html          # Ponto de entrada da aplicação
├── css/
│   └── styles.css      # Design System, Layout e Animações
└── js/
    ├── config.js       # Configurações de negócio (Preços, PIX, APIs)
    ├── db.js           # Camada de abstração de dados (Supabase + IndexedDB)
    └── app.js          # Lógica de negócio, rotas e renderização
├── SUPABASE_SETUP.sql  # Script de criação das tabelas no banco de dados
└── README.md           # Documentação do projeto
```

##  Configuração e Instalação

### 1. Configurar o Banco de Dados (Supabase)
1. Crie um projeto gratuito no [Supabase](https://supabase.com/).
2. Vá até a aba **SQL Editor** e crie uma "New Query".
3. Copie o conteúdo do arquivo `SUPABASE_SETUP.sql` e execute-o para criar as tabelas (`users`, `products`, `orders`, `messages`, `settings`).

### 2. Configurar a Aplicação
No arquivo `js/config.js`, preencha as suas credenciais do Supabase encontradas em *Settings -> API*:
```javascript
const SUPABASE_URL  = 'SUA_URL_DO_SUPABASE';
const SUPABASE_ANON = 'SUA_CHAVE_ANON_DO_SUPABASE';
```

### 3. Execução
Como o projeto utiliza ES Modules em alguns contextos ou chamadas de API, recomenda-se rodar através de um servidor local (como a extensão "Live Server" do VS Code ou `python -m http.server`).

##  Recomendações de Segurança

Para um ambiente de produção, considere as seguintes melhorias:
* **Hashing de Senhas:** Atualmente, as senhas são armazenadas em Base64 para fins didáticos. Utilize o sistema de autenticação nativo do Supabase (*Auth*) para produção.
* **Row Level Security (RLS):** Ative as políticas de RLS no Supabase para garantir que usuários acessem apenas seus próprios dados.


---
Desenvolvido por **João Vitor de Sousa Pereira**.
README.md
Exibindo README.md.