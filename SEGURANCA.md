# Segurança — AiqTudo

Estado em dezembro de 2026, com o projeto Supabase novo.

## Como a loja está protegida
| Risco | Proteção |
|---|---|
| Ler dados de outras pessoas | RLS em todas as tabelas. A cliente vê só o próprio perfil, pedidos e mensagens. |
| Virar Admin pelo site | Toda conta nasce como cliente. Só um Admin vê os usuários e muda o acesso de alguém. |
| Alterar preço, cupom ou frete | O banco calcula o pedido (`criar_pedido`) e recusa um total diferente. |
| Vender a mesma peça duas vezes | O estoque é travado e baixado junto com a criação do pedido. |
| Marcar o próprio pedido como pago | Só a equipe ou o Mercado Pago confirmam. A função `mp-aviso` consulta cada pagamento na API do Mercado Pago, então um aviso falso não confirma nada. |
| Dados de cartão | São digitados só na página do Mercado Pago; nunca passam pela loja. |
| Pagamento atrasado ou repetido | É devolvido sozinho pela função `mp-aviso`. |
| Senhas | Ficam no Supabase Auth. O site nunca lê senha nem hash. |
| Enviar arquivos indevidos | Só a equipe envia ou apaga fotos, em WebP ou JPG de até 1 MB. |
| Loja sem Admin | O último Admin não pode ser rebaixado nem removido. |
| Estoque preso por pedido não pago | O banco cancela sozinho após 10 minutos sem confirmação e devolve as peças. |

A chave `sb_publishable_...` em `js/config.js` é pública de propósito: quem protege os dados são
as regras do banco. A chave **secreta** (`sb_secret_...` ou `service_role`) nunca vai para o código.

## Regras de preço
Com o Supabase ligado, valem as tabelas `coupons` e `store_rules`. Ao mudar o frete grátis ou o
mínimo de atacado, altere também `js/config.js`, que alimenta os textos da tela.

## Falta antes de vender
1. **Envio de e-mails:** funciona com um Gmail. Com domínio próprio, trocar por um serviço de e-mails transacionais.
2. **Chave PIX:** confirmar em `js/config.js` que é a chave oficial da loja.
3. **Pagamento online:** guardar o segredo `MP_ACCESS_TOKEN` no Supabase (nunca no repositório) e ligar `pagamento.online` em `js/config.js`.
4. **Cupons:** os antigos foram desativados. Criar os novos só na tabela `coupons`, nunca no repositório.
5. **Projeto Supabase antigo:** continua aberto. Apagar ao recuperar o acesso.
