# Segurança — AiqTudo

Estado em dezembro de 2026, com o projeto Supabase novo.

## Como a loja está protegida
| Risco | Proteção |
|---|---|
| Ler dados de outras pessoas | RLS em todas as tabelas. A cliente vê só o próprio perfil, pedidos e mensagens. |
| Virar Diretor pelo site | Toda conta nasce como cliente. Só um Diretor muda o acesso de alguém. |
| Alterar preço, cupom ou frete | O banco calcula o pedido (`criar_pedido`) e recusa um total diferente. |
| Vender a mesma peça duas vezes | O estoque é travado e baixado junto com a criação do pedido. |
| Marcar o próprio pedido como pago | Só a equipe confirma pagamento ou muda o status. |
| Senhas | Ficam no Supabase Auth. O site nunca lê senha nem hash. |
| Loja sem Diretor | O último Diretor não pode ser rebaixado nem removido. |

A chave `sb_publishable_...` em `js/config.js` é pública de propósito: quem protege os dados são
as regras do banco. A chave **secreta** (`sb_secret_...` ou `service_role`) nunca vai para o código.

## Regras de preço
Com o Supabase ligado, valem as tabelas `coupons` e `store_rules`. Ao mudar o frete grátis ou o
mínimo de atacado, altere também `js/config.js`, que alimenta os textos da tela.

## Falta antes de vender
1. **Envio de e-mails:** configurar um SMTP próprio no Supabase, para as clientes confirmarem a conta.
2. **Endereço do site:** definir a Site URL no Supabase (Authentication > URL Configuration).
3. **Recuperação de senha:** ainda não há "Esqueci minha senha".
4. **Chave PIX:** confirmar em `js/config.js` que é a chave oficial da loja.
5. **Cartão:** desligado no modo nuvem, pois era simulado. Exige uma operadora de pagamento.
6. **Cupons:** os códigos atuais aparecem no repositório público. Criar novos na tabela `coupons`.
7. **Projeto Supabase antigo:** continua aberto. Apagar ao recuperar o acesso.
