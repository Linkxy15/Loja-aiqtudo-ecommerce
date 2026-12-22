// ================================================================
//  AIQTUDO — Banco de Dados v5
//  Backend: Supabase (PostgreSQL na nuvem) + IndexedDB (fallback)
// ================================================================

const DB_NAME = 'aiqtudo_v5',
  DB_VER = 1;

const SB = {
  ok() {
    return !!(typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL && SUPABASE_ANON);
  },
  hdr() {
    return {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON,
      Authorization: `Bearer ${SUPABASE_ANON}`,
      Prefer: 'return=representation',
    };
  },
  url(t, q) {
    return `${SUPABASE_URL}/rest/v1/${t}${q ? '?' + q : ''}`;
  },
  async sel(t, q) {
    try {
      const r = await fetch(this.url(t, q), { headers: this.hdr() });
      if (!r.ok) {
        console.error('SB sel', t, await r.text());
        return [];
      }
      return r.json();
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  async ins(t, d) {
    try {
      const r = await fetch(this.url(t), { method: 'POST', headers: this.hdr(), body: JSON.stringify(d) });
      if (!r.ok) {
        console.error('SB ins', t, await r.text());
        return null;
      }
      const j = await r.json();
      return Array.isArray(j) ? j[0] : j;
    } catch (e) {
      console.error(e);
      return null;
    }
  },
  async upd(t, id, d) {
    try {
      const r = await fetch(this.url(t, `id=eq.${id}`), {
        method: 'PATCH',
        headers: this.hdr(),
        body: JSON.stringify(d),
      });
      return r.ok;
    } catch (e) {
      console.error(e);
      return false;
    }
  },
  async del(t, id) {
    try {
      const r = await fetch(this.url(t, `id=eq.${id}`), { method: 'DELETE', headers: this.hdr() });
      return r.ok;
    } catch (e) {
      return false;
    }
  },
};

const DB = {
  _db: null,

  async init() {
    // Sempre abre IndexedDB para cart (local)
    await this._openIDB();
    await this._seed();
  },

  isCloud() {
    return SB.ok();
  },

  // ---- IDB ----
  async _openIDB() {
    return new Promise((res, rej) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        const mk = (n, kp, auto, idx = []) => {
          const os = db.createObjectStore(n, { keyPath: kp, autoIncrement: auto });
          idx.forEach(([a, b, c]) => os.createIndex(a, b, { unique: !!c }));
        };
        if (!db.objectStoreNames.contains('users')) mk('users', 'id', true, [['email', 'email', 1]]);
        if (!db.objectStoreNames.contains('products')) mk('products', 'id', true, []);
        if (!db.objectStoreNames.contains('orders')) mk('orders', 'id', true, [['userId', 'userId', 0]]);
        if (!db.objectStoreNames.contains('messages'))
          mk('messages', 'id', true, [['orderId', 'orderId', 0]]);
        if (!db.objectStoreNames.contains('cart')) mk('cart', 'sessionKey', false, []);
        if (!db.objectStoreNames.contains('settings')) mk('settings', 'key', false, []);
      };
      req.onsuccess = (e) => {
        this._db = e.target.result;
        res();
      };
      req.onerror = (e) => rej(e.target.error);
    });
  },

  _q(s, m, fn) {
    return new Promise((res, rej) => {
      const tx = this._db.transaction(s, m),
        req = fn(tx.objectStore(s));
      req.onsuccess = () => res(req.result ?? null);
      req.onerror = () => rej(req.error);
    });
  },
  _all(s) {
    return this._q(s, 'readonly', (o) => o.getAll());
  },
  _get(s, k) {
    return this._q(s, 'readonly', (o) => o.get(k));
  },
  _add(s, d) {
    return this._q(s, 'readwrite', (o) => o.add(d));
  },
  _put(s, d) {
    return this._q(s, 'readwrite', (o) => o.put(d));
  },
  _del(s, k) {
    return this._q(s, 'readwrite', (o) => o.delete(k));
  },
  _clr(s) {
    return this._q(s, 'readwrite', (o) => o.clear());
  },
  _idx(s, i, v) {
    return new Promise((res, rej) => {
      const tx = this._db.transaction(s, 'readonly'),
        req = tx.objectStore(s).index(i).getAll(v);
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  },

  // Contas de demonstração só existem no modo local (navegador). Com o Supabase ligado NÃO se
  // criam contas com senha conhecida: o primeiro acesso cria o Diretor (veja auth.js).
  async _seed() {
    if (SB.ok()) return;
    const us = await this._all('users');
    const demo = [
      ['Diretor AiqTudo', 'diretor@aiqtudo.com', 'diretor123', 'admin'],
      ['Gerente AiqTudo', 'gerente@aiqtudo.com', 'gerente123', 'funcionario'],
      ['Cliente Teste', 'cliente@aiqtudo.com', 'cliente123', 'cliente'],
    ];
    for (const [name, email, senha, role] of demo) {
      if (us.some((u) => u.email === email)) continue;
      await this._add('users', {
        name,
        email,
        password: await Senha.hash(senha),
        role,
        isDefault: true,
        createdAt: new Date().toISOString(),
      });
    }
  },
  // Só no modo nuvem: ainda não existe nenhum Diretor (primeiro acesso)
  async semAdmin() {
    if (!SB.ok()) return false;
    // Não usa SB.sel: ele devolve [] também quando o banco falha, e uma falha
    // não pode ser confundida com "não existe Diretor".
    try {
      const r = await fetch(SB.url('users', 'select=id&role=eq.admin&limit=1'), { headers: SB.hdr() });
      if (!r.ok) return false;
      return (await r.json()).length === 0;
    } catch (e) {
      console.error(e);
      return false;
    }
  },

  // ---- Normalização Supabase camelCase ----
  nu(u) {
    if (!u) return null;
    const r = {
      id: u.id,
      name: u.name,
      email: u.email,
      password: u.password,
      role: u.role,
      avatarEmoji: u.avatar_emoji || '',
      avatarColor: u.avatar_color || '#7A1D3A',
      phone: u.phone || '',
      isDefault: u.is_default || false,
      createdAt: u.created_at,
    };
    return r;
  },
  np(p) {
    if (!p) return null;
    return {
      id: p.id,
      name: p.name,
      category: p.category || '',
      description: p.description || '',
      priceRetail: parseFloat(p.price_retail) || 0,
      priceWholesale: parseFloat(p.price_wholesale) || 0,
      stock: parseInt(p.stock) || 0,
      sizeStock: p.size_stock && typeof p.size_stock === 'object' ? p.size_stock : {},
      sizes: p.sizes || '',
      imageUrl: p.image_url || '',
      imageData: p.image_data || '',
      active: p.active !== false,
      salesCount: parseInt(p.sales_count) || 0,
      createdAt: p.created_at,
    };
  },
  no(o) {
    if (!o) return null;
    return {
      id: o.id,
      userId: o.user_id,
      userName: o.user_name,
      items: typeof o.items === 'string' ? JSON.parse(o.items) : o.items || [],
      subtotal: parseFloat(o.subtotal) || 0,
      desconto: parseFloat(o.desconto) || 0,
      cupom: o.cupom || '',
      frete: parseFloat(o.frete) || 0,
      total: parseFloat(o.total) || 0,
      isWholesale: o.is_wholesale,
      totalItems: parseInt(o.total_items) || 0,
      pagamento: o.pagamento || '',
      entrega: o.entrega || '',
      endereco: typeof o.endereco === 'string' ? JSON.parse(o.endereco) : o.endereco || {},
      status: o.status || 'Confirmado',
      paymentConfirmed: o.payment_confirmed || false,
      date: o.created_at,
    };
  },
  nm(m) {
    if (!m) return null;
    return {
      id: m.id,
      orderId: m.order_id,
      type: m.type || 'user',
      fromId: m.from_id,
      from: m.from_name,
      fromRole: m.from_role || 'cliente',
      text: m.text,
      readBy: typeof m.read_by === 'string' ? JSON.parse(m.read_by) : m.read_by || [],
      date: m.created_at,
    };
  },

  // ================================================================
  //  USERS
  // ================================================================
  async getAllUsers() {
    if (SB.ok()) {
      const r = await SB.sel('users', 'order=created_at.asc');
      return r.map((u) => {
        const n = this.nu(u);
        delete n.password;
        return n;
      });
    }
    return (await this._all('users')).map((u) => {
      const { password: _, ...s } = u;
      return s;
    });
  },
  async findUserByEmail(email) {
    email = String(email || '')
      .trim()
      .toLowerCase();
    if (SB.ok()) {
      const r = await SB.sel('users', `email=eq.${encodeURIComponent(email)}&limit=1`);
      return r.length ? this.nu(r[0]) : null;
    }
    return new Promise((res, rej) => {
      const tx = this._db.transaction('users', 'readonly'),
        req = tx.objectStore('users').index('email').get(email);
      req.onsuccess = () => res(req.result || null);
      req.onerror = () => rej(req.error);
    });
  },
  async authenticate(email, password) {
    const u = await this.findUserByEmail(email);
    if (!u) return null;
    const v = await Senha.verificar(password, u.password);
    if (!v.ok) return null;
    // Conta antiga (btoa): troca para o hash novo agora que a senha foi confirmada
    if (v.atualizar) await this.updateUser(u.id, { password });
    const { password: _, ...safe } = u;
    return safe;
  },
  async createUser(d) {
    d = {
      ...d,
      email: String(d.email || '')
        .trim()
        .toLowerCase(),
    };
    const hash = await Senha.hash(d.password);
    if (SB.ok()) {
      const r = await SB.ins('users', {
        name: d.name,
        email: d.email,
        password: hash,
        role: d.role || 'cliente',
      });
      return r?.id;
    }
    return this._add('users', { ...d, password: hash, createdAt: new Date().toISOString() });
  },
  async updateUser(id, d) {
    if (SB.ok()) {
      const p = {};
      if (d.name !== undefined) p.name = d.name;
      if (d.email !== undefined) p.email = d.email;
      if (d.phone !== undefined) p.phone = d.phone;
      if (d.role !== undefined) p.role = d.role;
      if (d.password !== undefined) p.password = await Senha.hash(d.password);
      if (d.avatarEmoji !== undefined) p.avatar_emoji = d.avatarEmoji;
      if (d.avatarColor !== undefined) p.avatar_color = d.avatarColor;
      if (d.isDefault !== undefined) p.is_default = d.isDefault;
      return SB.upd('users', id, p);
    }
    const ex = await this._get('users', id);
    if (!ex) return false;
    const upd = { ...ex, ...d };
    if (d.password) upd.password = await Senha.hash(d.password);
    await this._put('users', upd);
    return true;
  },
  async deleteUser(id) {
    if (SB.ok()) return SB.del('users', id);
    return this._del('users', id);
  },
  async get(table, id) {
    if (SB.ok()) {
      const map = { users: this.nu, products: this.np, orders: this.no, messages: this.nm };
      const rows = await SB.sel(table, `id=eq.${id}&limit=1`);
      return rows.length ? (map[table] ? map[table].call(this, rows[0]) : rows[0]) : null;
    }
    return this._get(table, id);
  },
  async put(table, data) {
    return this._put(table, data);
  },

  // ================================================================
  //  PRODUCTS
  // ================================================================
  async getAllProducts() {
    if (SB.ok()) {
      const r = await SB.sel('products', 'order=created_at.desc');
      return r.map((p) => this.np(p));
    }
    return this._all('products');
  },
  async saveProduct(d) {
    if (SB.ok()) {
      const p = {
        name: d.name,
        category: d.category || '',
        description: d.description || '',
        price_retail: d.priceRetail,
        price_wholesale: d.priceWholesale,
        stock: d.stock || 0,
        size_stock: d.sizeStock || {},
        sizes: d.sizes || '',
        image_url: d.imageUrl || '',
        image_data: d.imageData || '',
        active: d.active !== false,
      };
      if (d.id) {
        await SB.upd('products', d.id, p);
        return d.id;
      }
      const r = await SB.ins('products', p);
      return r?.id;
    }
    if (d.id) {
      const ex = await this._get('products', d.id);
      await this._put('products', { ...ex, ...d });
      return d.id;
    }
    return this._add('products', { ...d, active: true, salesCount: 0, createdAt: new Date().toISOString() });
  },

  // ================================================================
  //  CART (sempre local)
  // ================================================================
  _ckey() {
    let k = sessionStorage.getItem('aiq_c');
    if (!k) {
      k = 'c' + Date.now();
      sessionStorage.setItem('aiq_c', k);
    }
    return k;
  },
  async getCart() {
    const r = await this._get('cart', this._ckey());
    return r ? r.items : [];
  },
  async saveCart(items) {
    return this._put('cart', { sessionKey: this._ckey(), items });
  },
  async clearCart() {
    return this._del('cart', this._ckey());
  },

  // ================================================================
  //  ORDERS
  // ================================================================
  async createOrder(d) {
    if (SB.ok()) {
      const p = {
        user_id: d.userId,
        user_name: d.userName,
        items: JSON.stringify(d.items || []),
        subtotal: d.subtotal,
        desconto: d.desconto || 0,
        cupom: d.cupom || '',
        frete: d.frete || 0,
        total: d.total,
        is_wholesale: d.isWholesale,
        total_items: d.totalItems,
        pagamento: d.pagamento,
        entrega: d.entrega,
        endereco: JSON.stringify(d.endereco || {}),
        payment_confirmed: !!d.paymentConfirmed,
        status: d.paymentConfirmed ? 'Confirmado' : 'Aguardando pagamento',
      };
      const r = await SB.ins('orders', p);
      return r?.id;
    }
    return this._add('orders', {
      ...d,
      date: new Date().toISOString(),
      // cartão aprovado nasce confirmado; PIX nasce aguardando até a loja conferir o pagamento
      paymentConfirmed: !!d.paymentConfirmed,
      status: d.paymentConfirmed ? 'Confirmado' : 'Aguardando pagamento',
    });
  },
  async updateOrderStatus(id, status) {
    if (SB.ok()) return SB.upd('orders', id, { status });
    const o = await this._get('orders', id);
    if (o) {
      o.status = status;
      await this._put('orders', o);
    }
  },
  async confirmPayment(id) {
    if (SB.ok()) return SB.upd('orders', id, { payment_confirmed: true, status: 'Confirmado' });
    const o = await this._get('orders', id);
    if (o) {
      o.paymentConfirmed = true;
      o.status = 'Confirmado';
      await this._put('orders', o);
    }
  },
  // qty > 0 baixa o estoque (venda); qty < 0 devolve (cancelamento). size: tamanho, se houver.
  async updateProductStock(id, qty, size = '') {
    if (SB.ok()) {
      const rows = await SB.sel('products', `id=eq.${id}&limit=1`);
      if (!rows.length) return;
      const p = this.np(rows[0]);
      const b = Calc.baixaEstoque(p, size, qty);
      await SB.upd('products', id, {
        stock: b.stock,
        size_stock: b.sizeStock,
        sales_count: Math.max(0, (p.salesCount || 0) + qty),
      });
      return;
    }
    const p = await this._get('products', id);
    if (p) {
      const b = Calc.baixaEstoque(p, size, qty);
      p.stock = b.stock;
      p.sizeStock = b.sizeStock;
      p.salesCount = Math.max(0, (p.salesCount || 0) + qty);
      await this._put('products', p);
    }
  },
  async getAllOrders() {
    if (SB.ok()) {
      const r = await SB.sel('orders', 'order=created_at.desc');
      return r.map((o) => this.no(o));
    }
    return (await this._all('orders')).sort((a, b) => new Date(b.date) - new Date(a.date));
  },
  async getOrdersByUser(uid) {
    if (SB.ok()) {
      const r = await SB.sel('orders', `user_id=eq.${uid}&order=created_at.desc`);
      return r.map((o) => this.no(o));
    }
    const all = await this._idx('orders', 'userId', uid);
    return all.sort((a, b) => new Date(b.date) - new Date(a.date));
  },

  // ================================================================
  //  MESSAGES
  // ================================================================
  async addMessage(d) {
    if (SB.ok()) {
      const r = await SB.ins('messages', {
        order_id: d.orderId,
        type: d.type || 'user',
        from_id: d.fromId,
        from_name: d.from,
        from_role: d.fromRole || 'cliente',
        text: d.text,
        read_by: JSON.stringify(d.readBy || []),
      });
      return r?.id;
    }
    return this._add('messages', { ...d, date: new Date().toISOString(), readBy: d.readBy || [] });
  },
  async getMessagesByOrder(oid) {
    if (SB.ok()) {
      const r = await SB.sel('messages', `order_id=eq.${oid}&order=created_at.asc`);
      return r.map((m) => this.nm(m));
    }
    const msgs = await this._idx('messages', 'orderId', oid);
    return msgs.sort((a, b) => new Date(a.date) - new Date(b.date));
  },
  async getAllMessages() {
    if (SB.ok()) {
      const r = await SB.sel('messages', 'order=created_at.desc');
      return r.map((m) => this.nm(m));
    }
    return (await this._all('messages')).sort((a, b) => new Date(b.date) - new Date(a.date));
  },
  async markReadByUser(msgId, userId) {
    if (SB.ok()) {
      const rows = await SB.sel('messages', `id=eq.${msgId}&limit=1`);
      if (!rows.length) return;
      const readBy =
        typeof rows[0].read_by === 'string' ? JSON.parse(rows[0].read_by) : rows[0].read_by || [];
      if (!readBy.includes(userId)) {
        readBy.push(userId);
        await SB.upd('messages', msgId, { read_by: JSON.stringify(readBy) });
      }
      return;
    }
    const m = await this._get('messages', msgId);
    if (m) {
      if (!m.readBy) m.readBy = [];
      if (!m.readBy.includes(userId)) m.readBy.push(userId);
      await this._put('messages', m);
    }
  },

  // ================================================================
  //  EXPORT / IMPORT
  // ================================================================
  async exportData() {
    const [u, p, o, m] = await Promise.all([
      this.getAllUsers(),
      this.getAllProducts(),
      this.getAllOrders(),
      this.getAllMessages(),
    ]);
    return JSON.stringify(
      { users: u, products: p, orders: o, messages: m, exportedAt: new Date().toISOString() },
      null,
      2,
    );
  },
  async importData(js) {
    // Importar gravaria só no navegador e ignoraria o banco na nuvem: bloqueia nesse modo
    if (SB.ok()) throw new Error('Importação indisponível com o banco na nuvem ativo.');
    const d = JSON.parse(js);
    if (d.products) {
      await this._clr('products');
      for (const p of d.products) await this._put('products', p);
    }
    if (d.orders) {
      await this._clr('orders');
      for (const o of d.orders) await this._put('orders', o);
    }
    if (d.messages) {
      await this._clr('messages');
      for (const m of d.messages) await this._put('messages', m);
    }
  },
};
