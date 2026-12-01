// SMART MARKET - db.js: Supabase client + data helpers
(function(){
const { SUPABASE_URL, SUPABASE_KEY, AUTH_DOMAIN } = window.SM_CONFIG;
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
window.sb = sb;

// lazy loader for heavy libs (chart/xlsx) so first load stays light on mobile data
const _libPromises = {};
window.SM_loadLib = function(name){
  const urls = {
    chart: 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
    xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'
  };
  if (!_libPromises[name]){
    _libPromises[name] = new Promise((resolve, reject)=>{
      const s = document.createElement('script');
      s.src = urls[name];
      s.onload = resolve;
      s.onerror = ()=>{ delete _libPromises[name]; reject(new Error('تعذر تحميل المكتبة')); };
      document.head.appendChild(s);
    });
  }
  return _libPromises[name];
};

// short-TTL cache for slow-changing reference lists (customers, suppliers, categories, units, settings)
const _listCache = new Map();
const CACHEABLE_TABLES = new Set(['customers','suppliers','categories','units','settings']);
const LIST_CACHE_TTL = 120000;
function _cacheKey(table, o){ return table + '|' + (o.select||'*') + '|' + (o.order||'') + '|' + o.asc + '|' + JSON.stringify(o.filters||[]) + '|' + (o.limit||''); }
function _invalidateTable(table){ for (const k of _listCache.keys()) if (k.startsWith(table+'|')) _listCache.delete(k); }

window.DB = {
  // ---------- auth ----------
  async signIn(username, password){
    let email = username.trim();
    if (!email.includes('@')){
      const { data, error } = await sb.rpc('get_email_for_username', { p_username: email });
      if (error) throw new Error('تعذر التحقق من اسم المستخدم');
      if (!data) throw new Error('اسم المستخدم غير موجود');
      email = data;
    }
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة');
    return data;
  },
  async signOut(){ await sb.auth.signOut(); },
  async getSession(){ const { data } = await sb.auth.getSession(); return data.session; },

  async myProfile(){
    const sess = await this.getSession();
    if (!sess) return null;
    const { data, error } = await sb
      .from('profiles')
      .select('id, username, full_name, is_active, role_id, roles(name, name_ar)')
      .eq('id', sess.user.id).single();
    if (error || !data || !data.is_active) return null;
    return data;
  },

  async myPermissions(){
    const sess = await this.getSession();
    if (!sess) return new Set();
    const prof = await this.myProfile();
    if (!prof) return new Set();
    const perms = new Set();
    const { data: rp } = await sb.from('role_permissions')
      .select('permissions(code)').eq('role_id', prof.role_id);
    (rp || []).forEach(r => r.permissions && perms.add(r.permissions.code));
    const { data: up } = await sb.from('user_permissions')
      .select('allowed, permissions(code)').eq('user_id', prof.id);
    (up || []).forEach(u => {
      if (!u.permissions) return;
      if (u.allowed) perms.add(u.permissions.code); else perms.delete(u.permissions.code);
    });
    return perms;
  },

  // ---------- generic helpers ----------
  async list(table, { select='*', order='created_at', asc=false, filters=[], limit=1000 } = {}){
    const ck = CACHEABLE_TABLES.has(table) ? _cacheKey(table, { select, order, asc, filters, limit }) : null;
    if (ck){
      const hit = _listCache.get(ck);
      if (hit && Date.now() - hit.t < LIST_CACHE_TTL) return hit.v;
    }
    let q = sb.from(table).select(select).order(order, { ascending: asc }).limit(limit);
    filters.forEach(([op, col, val]) => { q = q[op](col, val); });
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const rows = data || [];
    if (ck) _listCache.set(ck, { t: Date.now(), v: rows });
    return rows;
  },
  clearListCache(){ _listCache.clear(); },
  async get(table, id, select='*'){
    const { data, error } = await sb.from(table).select(select).eq('id', id).single();
    if (error) throw new Error(error.message);
    return data;
  },
  async insert(table, row){
    const { data, error } = await sb.from(table).insert(row).select().single();
    if (error) throw new Error(error.message);
    _invalidateTable(table);
    return data;
  },
  async update(table, id, patch){
    const { data, error } = await sb.from(table).update(patch).eq('id', id).select().single();
    if (error) throw new Error(error.message);
    _invalidateTable(table);
    return data;
  },
  async remove(table, id){
    const { error } = await sb.from(table).delete().eq('id', id);
    if (error) throw new Error(error.message);
    _invalidateTable(table);
  },
  async rpc(fn, args){
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data;
  },

  // ---------- domain ----------
  async getSettings(){
    const rows = await this.list('settings', { limit: 100 });
    const out = {};
    rows.forEach(r => out[r.key] = r.value);
    return out;
  },
  async saveSetting(key, value){
    const { error } = await sb.from('settings').upsert({ key, value, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    _invalidateTable('settings');
  },

  async searchProducts(term, limit=20){
    let q = sb.from('products')
      .select('id,name,barcode,item_number,sale_price,purchase_price,quantity,unit_id,units(name),image_url,expiry_date,min_quantity')
      .eq('is_active', true).order('name').limit(limit);
    if (term) q = q.or(`name.ilike.%${term}%,barcode.ilike.%${term}%,item_number.ilike.%${term}%`);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data || [];
  },

  // create a completed sale with items (server triggers handle stock)
  async createSale({ customerId, registerId, items, discount=0, taxRate=0, paymentMethod='cash', paidAmount }){
    const sess = await this.getSession();
    const subtotal = items.reduce((s,i)=> s + i.unit_price*i.quantity - (i.discount||0), 0);
    const afterDisc = Math.max(subtotal - discount, 0);
    const taxAmount = taxRate > 0 ? +(afterDisc * taxRate/100).toFixed(2) : 0;
    const total = +(afterDisc + taxAmount).toFixed(2);
    const paid = paymentMethod === 'credit' ? 0 : (paidAmount != null ? +paidAmount : total);
    const sale = await this.insert('sales', {
      customer_id: customerId || null, cashier_id: sess.user.id, register_id: registerId || null,
      subtotal: +subtotal.toFixed(2), discount: +discount, tax_rate: taxRate, tax_amount: taxAmount,
      total, paid_amount: 0, remaining_amount: total,
      payment_method: paymentMethod
    });
    for (const i of items){
      await this.insert('sale_items', {
        sale_id: sale.id, product_id: i.product_id, product_name: i.name,
        quantity: i.quantity, unit_price: i.unit_price, purchase_price: i.purchase_price || 0,
        discount: i.discount || 0, total: +(i.unit_price*i.quantity - (i.discount||0)).toFixed(2)
      });
    }
    const paidFinal = Math.min(paid, total);
    if (paidFinal > 0){
      await this.insert('payments', {
        party_type:'customer', party_id: customerId || null, sale_id: sale.id,
        direction:'in', amount: paidFinal,
        method: paymentMethod==='transfer' ? 'transfer' : 'cash',
        notes: 'دفعة فاتورة ' + sale.invoice_number, created_by: sess.user.id
      });
    }
    return sale;
  },

  async customerBalance(customerId){
    const [sales, pays] = await Promise.all([
      this.list('sales', { select:'total,status', filters:[['eq','customer_id',customerId]] }),
      this.list('payments', { select:'amount', filters:[['eq','party_type','customer'],['eq','party_id',customerId]] })
    ]);
    const due = sales.filter(s=>s.status==='completed').reduce((s,x)=> s + +x.total, 0);
    return due - pays.reduce((s,p)=> s + +p.amount, 0);
  },
  async supplierBalance(supplierId){
    const [rows, pays] = await Promise.all([
      this.list('purchases', { select:'total,status', filters:[['eq','supplier_id',supplierId]] }),
      this.list('payments', { select:'amount', filters:[['eq','party_type','supplier'],['eq','party_id',supplierId]] })
    ]);
    const due = rows.filter(r=>r.status==='approved').reduce((s,x)=> s + +x.total, 0);
    return due - pays.reduce((s,p)=> s + +p.amount, 0);
  }
};
})();
