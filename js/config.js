// ================================================================
//  AIQTUDO — Configurações Centrais
//   EDITE ESTE ARQUIVO para personalizar a loja
// ================================================================

// ----------------------------------------------------------------
//   SUPABASE — Backend real (sync cross-browser)
//  Como configurar:
//  1. Acesse https://supabase.com e crie uma conta gratuita
//  2. Crie um novo projeto
//  3. Vá em Settings API
//  4. Copie "Project URL" e "anon public key"
//  5. Cole abaixo e execute o arquivo SUPABASE_SETUP.sql no SQL Editor
// ----------------------------------------------------------------
const SUPABASE_URL = 'https://fgyfxmwhcctywlwdjtma.supabase.co';
const SUPABASE_ANON = 'sb_publishable_FVmY59jn-J_QEpHbkJGXSg_fczy_LZp'; // chave pública: quem protege os dados são as regras do banco

// ----------------------------------------------------------------
//   INFORMAÇÕES DA LOJA
// ----------------------------------------------------------------
// ATENÇÃO: com o Supabase ligado, cupons, frete e mínimo de atacado que VALEM são os das tabelas
// "coupons" e "store_rules" do banco. Os valores abaixo são usados no modo local e nos textos da tela.
const STORE_CONFIG = {
  name: 'AiqTudo',
  slogan: 'Moda Feminina Atacado & Varejo',
  phone: '(92) 98423-1648', // telefone oficial exibido no site. Vazio = não aparece
  email: 'aiqtudomodas@gmail.com', // vazio = não aparece
  heroImage: '', // opcional: caminho de uma foto para a abertura da vitrine (ex.: 'img/capa.jpg')
  instagram: '@aiqtudo_modas',
  whatsappLink: 'https://bit.ly/AIQTUDO', // link curto do WhatsApp (usado só se 'whatsapp' abaixo estiver vazio)
  whatsapp: '5592984231648', // só dígitos com DDI. Com número, a mensagem do Contato já vai pronta no WhatsApp

  // Endereço físico (usado para cálculo de frete)
  address: {
    rua: 'Rua Dr. Astrolábio Passos',
    numero: '235',
    bairro: 'Cidade Nova',
    cidade: 'Manaus',
    estado: 'AM',
    cep: '69090-355', // CEP base para cálculo de frete
  },

  // Frete
  frete: {
    freteGratisMinimoReais: 200, // pedidos acima desse valor têm frete grátis
    // Tabela de frete por distância (em km)
    tabela: [
      { atekm: 5, valor: 0 }, // até 5km = grátis
      { atekm: 15, valor: 8 },
      { atekm: 30, valor: 12 },
      { atekm: 60, valor: 18 },
      { atekm: 120, valor: 25 },
      { atekm: 999, valor: 40 }, // acima de 120km
    ],
    // Frete fixo (usado quando não é possível calcular distância)
    fixoProximo: 10,
    fixoDistante: 25,
  },

  // Taxas de pagamento
  pagamento: {
    // true = PIX e cartão pela página do Mercado Pago, com confirmação automática (exige o segredo
    // MP_ACCESS_TOKEN no Supabase). false = PIX pela chave de PIX_CONFIG, confirmado pela equipe.
    online: false,
    // As taxas abaixo só valem no modo local; no pagamento online a loja absorve a taxa
    debitoTaxa: 0.03, // 3% no débito
    creditoTaxa: 0.05, // 5% no crédito
    // Para PIX: sem taxa
  },

  // Atacado
  wholesaleMinItems: 3, // mínimo de peças para preço de atacado
};

// ----------------------------------------------------------------
//   CUPONS DE DEMONSTRAÇÃO (só no modo local)
//   Este arquivo é público: os cupons de verdade ficam só na tabela "coupons" do Supabase
//   Edite aqui para criar, remover ou alterar cupons
//  Os cupons NÃO são exibidos para os clientes automaticamente
//  Apenas quem tiver o código pode usá-lo
// ----------------------------------------------------------------
const CUPONS = {
  // Formato: 'CODIGO': { desc, tipo, val }
  // tipo: 'pct' (percentual), 'fixo' (valor fixo R$), 'frete' (frete grátis)

  AIQTUDO10: { desc: '10% de desconto em todo o pedido', tipo: 'pct', val: 10 },
  BEMVINDO: { desc: 'R$20,00 de desconto', tipo: 'fixo', val: 20 },
  FRETE0: { desc: 'Frete grátis no pedido', tipo: 'frete', val: 0 },
  VERAO25: { desc: '25% de desconto — Promoção Verão', tipo: 'pct', val: 25 },
};
// Para adicionar um cupom: adicione uma linha seguindo o formato acima
// Para desativar um cupom: comente a linha com //  ou delete ela

// ----------------------------------------------------------------
//   PIX — Configuração
//   Edite aqui sua chave PIX real
// ----------------------------------------------------------------
const PIX_CONFIG = {
  // CHAVE DE TESTE: troque pela chave oficial da loja antes de vender de verdade.
  // Tipos de chave: 'cpf', 'cnpj', 'email', 'telefone', 'aleatoria'
  tipo: 'telefone',
  chave: '+5592985262103', // celular da loja: +55 (92) 98526-2103
  nome: 'AiqTudo Moda',
  // O QR Code é gerado automaticamente a partir desta chave
  // Para usar um QR Code fixo (imagem), coloque a URL abaixo:
  qrCodeUrl: '', // ex: 'https://meusite.com/qrcode-pix.png'
};

// ----------------------------------------------------------------
//   FOOTER — Textos e links
//   Edite aqui o conteúdo do rodapé
// ----------------------------------------------------------------
const FOOTER_CONFIG = {
  sobre:
    'A AiqTudo é uma loja de moda feminina especializada em atacado e varejo. Oferecemos as melhores tendências com qualidade e preço justo.',

  links: [
    { label: 'Início', href: '#loja' },
    { label: 'Minha Conta', href: '#minhasconta' },
    { label: 'Carrinho', href: '#carrinho' },
    { label: 'Política de Troca', href: '#politica' },
    { label: 'Contato', href: '#contato' },
  ],

  horario: 'Segunda a Sexta: 9h–18h\nSábado: 9h–13h',

  copyright: `© ${new Date().getFullYear()} AiqTudo Moda Feminina. Todos os direitos reservados.`,
};

// ----------------------------------------------------------------
//   POLÍTICA DE TROCA E DEVOLUÇÃO
//   Edite os prazos e textos abaixo. Os valores iniciais seguem o
//  Código de Defesa do Consumidor (arrependimento em compras online:
//  7 dias; produto com defeito: 30 dias). Revise com seu contador/advogado.
// ----------------------------------------------------------------
const POLITICA_CONFIG = {
  diasArrependimento: 7, // desistência de compra online (art. 49 do CDC)
  diasDefeito: 30, // troca por defeito de fabricação
  diasTrocaTamanho: 15, // troca por tamanho/modelo (prazo da loja, opcional)
  itens: [
    {
      titulo: 'Direito de arrependimento',
      texto:
        'Em compras feitas pelo site você pode desistir em até {diasArrependimento} dias corridos após o recebimento, sem precisar justificar. O valor pago é devolvido integralmente, incluindo o frete.',
    },
    {
      titulo: 'Troca por tamanho ou modelo',
      texto:
        'Aceitamos trocas em até {diasTrocaTamanho} dias após o recebimento, desde que a peça esteja sem uso, sem lavagem, com etiqueta e na embalagem original.',
    },
    {
      titulo: 'Produto com defeito',
      texto:
        'Se a peça chegar com defeito, avise em até {diasDefeito} dias. Fazemos a troca, o reparo ou a devolução do valor, conforme a sua escolha.',
    },
    {
      titulo: 'Como solicitar',
      texto:
        'Abra o chat do seu pedido em "Minha Conta" ou fale conosco pelo WhatsApp informando o número do pedido. Nossa equipe orienta o envio ou a retirada da peça.',
    },
    {
      titulo: 'Reembolso',
      texto:
        'O reembolso é feito pela mesma forma de pagamento usada na compra. No PIX, a devolução cai na conta de origem; no cartão, o prazo de estorno depende da operadora.',
    },
  ],
};
