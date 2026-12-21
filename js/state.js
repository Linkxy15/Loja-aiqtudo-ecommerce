// ================================================================
//  ESTADO GLOBAL
// ================================================================
let G = {
  user: null,
  products: [],
  cart: [],
  view: '',
  cartStep: 1,
  funcTab: 'produtos',
  adminTab: 'dashboard',
  lojaFilter: 'Todos',
  lojaSearch: '',
  delivery: { tipo: 'entrega', endereco: {}, pagamento: 'debito' },
  cupom: null,
  imgData: null,
  camStream: null,
  lastOrder: null,
  pendingOrderId: null,
};
