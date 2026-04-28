// ================================================================
//  AIQTUDO — Configurações Centrais
//  ✏️  EDITE ESTE ARQUIVO para personalizar a loja
// ================================================================

// ----------------------------------------------------------------
//  🔑  SUPABASE — Backend real (sync cross-browser)
//  Como configurar:
//  1. Acesse https://supabase.com e crie uma conta gratuita
//  2. Crie um novo projeto
//  3. Vá em Settings → API
//  4. Copie "Project URL" e "anon public key"
//  5. Cole abaixo e execute o arquivo SUPABASE_SETUP.sql no SQL Editor
// ----------------------------------------------------------------
const SUPABASE_URL  = '';   // ex: 'https://xyzabc.supabase.co'
const SUPABASE_ANON = '';   // ex: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'

// ----------------------------------------------------------------
//  🏪  INFORMAÇÕES DA LOJA
// ----------------------------------------------------------------
const STORE_CONFIG = {
  name:         'AiqTudo',
  slogan:       'Moda Feminina Atacado & Varejo',
  phone:        '(92) 99999-9999',
  email:        'contato@aiqtudo.com',
  instagram:    '@aiqtudo',
  whatsapp:     '5592999999999',

  // 📍 Endereço físico (usado para cálculo de frete)
  address: {
    rua:    'Rua dr astrolabio passsos',
    numero: '123',
    bairro: 'Cidade nova',
    cidade: 'Manaus',
    estado: 'AM',
    cep:    '69090-355',   // CEP base para cálculo de frete
  },

  // 🚚 Frete
  frete: {
    freteGratisMinimoReais: 200,   // pedidos acima desse valor têm frete grátis
    // Tabela de frete por distância (em km)
    tabela: [
      { atekm:   5, valor:  0 },   // até 5km = grátis
      { atekm:  15, valor:  8 },
      { atekm:  30, valor: 12 },
      { atekm:  60, valor: 18 },
      { atekm: 120, valor: 25 },
      { atekm: 999, valor: 40 },   // acima de 120km
    ],
    // Frete fixo (usado quando não é possível calcular distância)
    fixoProximo: 10,
    fixoDistante: 25,
  },

  // 💳 Taxas de pagamento
  pagamento: {
    debitoTaxa:  0.03,   // 3% no débito
    creditoTaxa: 0.05,   // 5% no crédito
    // Para PIX: sem taxa
  },

  // 🏷️ Atacado
  wholesaleMinItems: 3,  // mínimo de peças para preço de atacado
};

// ----------------------------------------------------------------
//  🎟️  CUPONS DE DESCONTO
//  ✏️  Edite aqui para criar, remover ou alterar cupons
//  Os cupons NÃO são exibidos para os clientes automaticamente
//  Apenas quem tiver o código pode usá-lo
// ----------------------------------------------------------------
const CUPONS = {
  // Formato: 'CODIGO': { desc, tipo, val }
  // tipo: 'pct' (percentual), 'fixo' (valor fixo R$), 'frete' (frete grátis)

  'AIQTUDO10': { desc: '10% de desconto em todo o pedido', tipo: 'pct',   val: 10  },
  'BEMVINDO':  { desc: 'R$20,00 de desconto',               tipo: 'fixo',  val: 20  },
  'FRETE0':    { desc: 'Frete grátis no pedido',            tipo: 'frete', val: 0   },
  'VERAO25':   { desc: '25% de desconto — Promoção Verão',  tipo: 'pct',   val: 25  },
};
// ✅ Para adicionar um cupom: adicione uma linha seguindo o formato acima
// ❌ Para desativar um cupom: comente a linha com //  ou delete ela

// ----------------------------------------------------------------
//  📱  PIX — Configuração
//  ✏️  Edite aqui sua chave PIX real
// ----------------------------------------------------------------
const PIX_CONFIG = {
  // Tipos de chave: 'cpf', 'cnpj', 'email', 'telefone', 'aleatoria'
  tipo:  'email',
  chave: 'pagamentos@aiqtudo.com',
  nome:  'AiqTudo Moda',
  // O QR Code é gerado automaticamente a partir desta chave
  // Para usar um QR Code fixo (imagem), coloque a URL abaixo:
  qrCodeUrl: '',  // ex: 'https://meusite.com/qrcode-pix.png'
};

// ----------------------------------------------------------------
//  🎨  FOOTER — Textos e links
//  ✏️  Edite aqui o conteúdo do rodapé
// ----------------------------------------------------------------
const FOOTER_CONFIG = {
  sobre: 'A AiqTudo é uma loja de moda feminina especializada em atacado e varejo. Oferecemos as melhores tendências com qualidade e preço justo.',

  links: [
    { label: 'Início',           href: '#loja' },
    { label: 'Minha Conta',      href: '#minhasconta' },
    { label: 'Carrinho',         href: '#carrinho' },
    { label: 'Política de Troca',href: '#politica' },
    { label: 'Contato',          href: '#contato' },
  ],

  horario: 'Segunda a Sexta: 9h–18h\nSábado: 9h–13h',

  copyright: `© ${new Date().getFullYear()} AiqTudo Moda Feminina. Todos os direitos reservados.`,
};