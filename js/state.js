// ================================================================
//  ESTADO GLOBAL
// ================================================================
let G = {
  user: null,
  products: [],
  cart: [],
  tam: {}, // tamanho escolhido na vitrine, por id de produto
  view: '',
  cartStep: 1,
  funcTab: 'produtos',
  adminTab: null, // definida ao abrir o painel, conforme o acesso
  adminDados: null, // últimos dados do painel, para trocar de aba na hora
  novaSenha: false,
  lojaFilter: 'Todos',
  lojaSearch: '',
  delivery: { tipo: 'entrega', endereco: {}, pagamento: 'debito' },
  cupom: null,
  imgData: null,
  camStream: null,
  lastOrder: null,
  pendingOrderId: null,
};
