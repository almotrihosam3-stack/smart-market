// SMART MARKET - pages-pos.js: POS screen + sales invoices list
(function(){
window.Pages = window.Pages || {};
let cart = [];
let payMethod = 'cash';

async function renderProductsGrid(el, term){
  const products = await DB.searchProducts(term || '', 60);
  const grid = el.querySelector('#pos-grid');
  grid.innerHTML = products.map(p=>{
    const out = +p.quantity <= 0;
    return `<div class="pos-product${out?' out':''}" data-pid="${p.id}">
      <div class="nm">${UI.esc(p.name)}</div>
      <div class="pr">${UI.fmt(p.sale_price)}</div>
      <div class="qty">المتوفر: ${p.quantity} ${p.units? UI.esc(p.units.name):''}</div>
    </div>`;
  }).join('') || '<div class="empty-state"><div class="t">لا نتائج</div></div>';
  grid.querySelectorAll('.pos-product').forEach(c=> c.onclick = ()=>{
    const p = products.find(x=>x.id===c.dataset.pid);
    addToCart(p);
    renderCart(el);
  });
}

function addToCart(p){
  if (+p.quantity <= 0 && !App.can('sales.override_stock')){ UI.toast('الكمية غير متوفرة: ' + p.name, 'warn'); return; }
  const ex = cart.find(i=>i.product_id===p.id);
  if (ex) ex.quantity += 1;
  else cart.push({ product_id:p.id, name:p.name, unit_price:+p.sale_price, purchase_price:+p.purchase_price||0, quantity:1, max:+p.quantity });
}

function totals(){
  const subtotal = cart.reduce((s,i)=> s + i.unit_price*i.quantity - (i.discount||0), 0);
  const discount = +(document.getElementById('pos-discount')?.value || 0);
  const taxOn = window.APP_SETTINGS?.tax?.enabled;
  const rate = taxOn ? +(window.APP_SETTINGS?.tax?.rate||0) : 0;
  const after = Math.max(subtotal - discount, 0);
  const tax = +(after * rate/100).toFixed(2);
  return { subtotal, discount, rate, tax, total: +(after+tax).toFixed(2) };
}

function renderCart(el){
  const box = el.querySelector('#cart-items');
  box.innerHTML = cart.map((i,idx)=>`
    <div class="cart-row">
      <div class="nm">${UI.esc(i.name)}<div class="up">${UI.fmt(i.unit_price)} × </div></div>
      <div class="qty-ctrl">
        <button data-act="dec" data-i="${idx}">−</button>
        <input value="${i.quantity}" data-qty="${idx}" inputmode="decimal">
        <button data-act="inc" data-i="${idx}">+</button>
      </div>
      <div class="num" style="min-width:70px;text-align:end">${UI.fmt(i.unit_price*i.quantity)}</div>
      <button class="btn btn-danger-outline btn-sm" data-del="${idx}">✕</button>
    </div>`).join('') || '<div class="empty-state" style="padding:18px"><div class="t">السلة فارغة</div><div class="muted">ابحث أو امسح باركود لإضافة منتجات</div></div>';
  box.querySelectorAll('[data-act]').forEach(b=> b.onclick = ()=>{
    const i = +b.dataset.i;
    cart[i].quantity = Math.max(1, cart[i].quantity + (b.dataset.act==='inc'?1:-1));
    renderCart(el);
  });
  box.querySelectorAll('[data-qty]').forEach(inp=> inp.onchange = ()=>{
    cart[+inp.dataset.qty].quantity = Math.max(+inp.value||1, 0.001); renderCart(el);
  });
  box.querySelectorAll('[data-del]').forEach(b=> b.onclick = ()=>{ cart.splice(+b.dataset.del,1); renderCart(el); });
  const t = totals();
  el.querySelector('#t-sub').textContent = UI.fmt(t.subtotal);
  el.querySelector('#t-tax').textContent = UI.fmt(t.tax);
  el.querySelector('#t-total').textContent = UI.fmt(t.total);
  const paid = +(el.querySelector('#pos-paid').value || 0);
  el.querySelector('#t-change').textContent = UI.fmt(payMethod==='credit' ? t.total : Math.max(t.total - paid, 0));
}

window.Pages.pos = async function(el){
  cart = []; payMethod = 'cash';
  const customers = await DB.list('customers', { select:'id,name', filters:[['eq','is_active',true]], order:'name' });
  const taxOn = window.APP_SETTINGS?.tax?.enabled;
  el.innerHTML = `
  <div class="pos-layout">
    <div>
      <div class="toolbar"><div class="search-box grow">
        <input id="pos-search" placeholder="ابحث بالاسم أو الباركود... (يدعم قارئ الباركود)" autofocus>
      </div></div>
      <div class="pos-products" id="pos-grid"></div>
    </div>
    <div class="card card-pad cart-card">
      <div class="card-title"><span class="gold-dot"></span>فاتورة جديدة</div>
      <div class="field"><label>العميل</label>
        <select id="pos-customer"><option value="">عميل نقدي</option>
          ${customers.map(c=>`<option value="${c.id}">${UI.esc(c.name)}</option>`).join('')}</select></div>
      <div class="cart-items" id="cart-items"></div>
      <div class="totals-row"><span>المجموع الفرعي</span><span id="t-sub">0</span></div>
      <div class="totals-row"><span>خصم</span><span><input id="pos-discount" type="number" min="0" value="0" style="width:90px;text-align:center;padding:3px;border:1px solid var(--border);border-radius:6px"></span></div>
      ${taxOn? `<div class="totals-row"><span>الضريبة (${window.APP_SETTINGS.tax.rate}%)</span><span id="t-tax">0</span></div>` : '<span id="t-tax" style="display:none">0</span>'}
      <div class="totals-row grand"><span>الإجمالي</span><span id="t-total">0</span></div>
      <div class="pay-methods" id="pay-methods">
        <button data-m="cash" class="active">نقداً</button><button data-m="transfer">تحويل</button>
        <button data-m="partial">جزئي</button><button data-m="credit">آجل</button>
      </div>
      <div class="totals-row" id="paid-row"><span>المدفوع</span><span><input id="pos-paid" type="number" min="0" value="0" style="width:110px;text-align:center;padding:4px;border:1px solid var(--border);border-radius:6px"></span></div>
      <div class="totals-row"><span id="change-lbl">المتبقي</span><span id="t-change" class="num" style="font-weight:800">0</span></div>
      <div style="height:10px"></div>
      <button class="btn btn-gold btn-lg btn-block" id="pos-complete">إتمام البيع 🧾</button>
      <div style="height:8px"></div>
      <button class="btn btn-outline btn-block" id="pos-clear">تفريغ السلة</button>
    </div>
  </div>`;

  const search = el.querySelector('#pos-search');
  let deb;
  search.oninput = ()=>{ clearTimeout(deb); deb = setTimeout(async ()=>{
    const v = search.value.trim();
    // barcode reader: exact barcode match -> add instantly
    if (v.length >= 6){
      const exact = await DB.searchProducts(v, 5);
      const hit = exact.find(p=> p.barcode === v || p.item_number === v);
      if (hit){ addToCart(hit); renderCart(el); search.value=''; renderProductsGrid(el, ''); UI.toast('أضيف: ' + hit.name); return; }
    }
    renderProductsGrid(el, v);
  }, 180); };
  search.onkeydown = e=>{ if (e.key==='Enter'){ e.preventDefault(); clearTimeout(deb); search.dispatchEvent(new Event('input')); } };

  el.querySelector('#pos-discount').oninput = ()=> renderCart(el);
  el.querySelector('#pos-paid').oninput = ()=> renderCart(el);
  el.querySelector('#pay-methods').querySelectorAll('button').forEach(b=> b.onclick = ()=>{
    payMethod = b.dataset.m;
    el.querySelectorAll('#pay-methods button').forEach(x=>x.classList.toggle('active', x===b));
    el.querySelector('#paid-row').style.display = payMethod==='credit' ? 'none':'flex';
    if (payMethod==='cash' || payMethod==='transfer'){ const t=totals(); el.querySelector('#pos-paid').value = t.total; }
    renderCart(el);
  });
  el.querySelector('#pos-clear').onclick = ()=>{ cart=[]; renderCart(el); };
  el.querySelector('#pos-complete').onclick = async ()=>{
    if (!cart.length){ UI.toast('السلة فارغة','warn'); return; }
    const t = totals();
    const paid = (payMethod==='cash'||payMethod==='transfer') ? t.total : +(el.querySelector('#pos-paid').value||0);
    if (payMethod==='partial' && (paid<=0 || paid>=t.total)){ UI.toast('للدفع الجزئي أدخل مبلغاً أقل من الإجمالي','warn'); return; }
    const btn = el.querySelector('#pos-complete'); btn.disabled = true; btn.textContent='جارٍ الحفظ...';
    try {
      const sale = await DB.createSale({
        customerId: el.querySelector('#pos-customer').value || null,
        items: cart, discount: t.discount, taxRate: t.rate,
        paymentMethod: payMethod, paidAmount: payMethod==='credit'?0:paid
      });
      UI.toast('تم حفظ الفاتورة ' + sale.invoice_number);
      cart = [];
      await renderProductsGrid(el, '');
      el.querySelector('#pos-search').value='';
      renderCart(el);
      offerPrint(sale.id);
    } catch(e){ UI.toast(e.message, 'err'); }
    btn.disabled=false; btn.textContent='إتمام البيع 🧾';
  };

  el.querySelector('#pos-paid').value = 0;
  renderCart(el);
  await renderProductsGrid(el, '');
};

async function offerPrint(saleId){
  const m = UI.modal({ title:'تمت العملية بنجاح', body:'<p>هل تريد طباعة الفاتورة؟</p>',
    footer:`<button class="btn btn-primary" data-p80>طباعة 80mm</button>
            <button class="btn btn-outline" data-pa4>طباعة A4</button>
            <button class="btn btn-outline" data-close>إغلاق</button>` });
  m.overlay.querySelector('[data-p80]').onclick = async ()=>{ m.close(); await window.printInvoice(saleId, '80mm'); };
  m.overlay.querySelector('[data-pa4]').onclick = async ()=>{ m.close(); await window.printInvoice(saleId, 'a4'); };
}

// invoice print (shared with sales page)
window.printInvoice = async function(saleId, paper){
  const s = await DB.get('sales', saleId, '*, customers(name,phone), profiles:cashier_id(full_name), sale_items(*)');
  const st = window.APP_SETTINGS || {};
  const store = st.store || {}; const cur = st.currency || { symbol:'ر.ي' };
  const rows = s.sale_items.map(i=>`<tr><td>${UI.esc(i.product_name)}</td><td>${i.quantity}</td><td>${(+i.unit_price).toLocaleString()}</td><td>${(+i.total).toLocaleString()}</td></tr>`).join('');
  const body = `
    <div class="c">${store.logo_url? `<img src="${UI.esc(store.logo_url)}" alt="شعار المتجر" style="max-width:80px;max-height:80px;margin:0 auto 6px;display:block">` : '<div style="font-size:32px;line-height:1">🧺</div>'}<h2>${UI.esc(store.name_ar||'سمارت ماركت')} - ${UI.esc(store.name||'SMART MARKET')}</h2>
    ${store.address? `<div>${UI.esc(store.address)}</div>`:''}${store.phone? `<div>هاتف: ${UI.esc(store.phone)}</div>`:''}</div>
    <hr>
    <div>فاتورة: <b>${s.invoice_number}</b> &nbsp;|&nbsp; ${UI.fmtDT(s.created_at)}</div>
    <div>الكاشير: ${UI.esc(s.profiles?.full_name||'-')} ${s.customers? ' | العميل: '+UI.esc(s.customers.name):''}</div>
    <table><thead><tr><th>الصنف</th><th>كمية</th><th>سعر</th><th>إجمالي</th></tr></thead><tbody>${rows}</tbody></table>
    <hr>
    <div>المجموع: ${(+s.subtotal).toLocaleString()} ${cur.symbol}</div>
    ${+s.discount? `<div>الخصم: ${(+s.discount).toLocaleString()} ${cur.symbol}</div>`:''}
    ${+s.tax_amount? `<div>الضريبة: ${(+s.tax_amount).toLocaleString()} ${cur.symbol}</div>`:''}
    <div class="tot">الإجمالي: ${(+s.total).toLocaleString()} ${cur.symbol}</div>
    <div>المدفوع: ${(+s.paid_amount).toLocaleString()} | المتبقي: ${(+s.remaining_amount).toLocaleString()}</div>
    ${s.status==='cancelled'? '<div class="tot">*** فاتورة ملغاة ***</div>':''}
    <hr><div class="c">${UI.esc(st.invoice?.footer || '')}</div>`;
  UI.printHTML(`<div class="invoice-paper ${paper==='a4'?'invoice-a4':'invoice-80'}">${body}</div>`);
};

// ---- sales invoices page ----
window.Pages.sales = async function(el){
  const sales = await DB.list('sales', { select:'*, customers(name), profiles:cashier_id(full_name)', limit:500 });
  el.innerHTML = `
  <div class="toolbar">
    <div class="search-box grow"><input id="q" placeholder="بحث برقم الفاتورة أو العميل..."></div>
    <button class="btn btn-primary" id="new-sale">＋ فاتورة جديدة</button>
  </div>
  <div id="tbl"></div>`;
  const render = (rows)=>{ el.querySelector('#tbl').innerHTML = UI.table([
    { label:'الفاتورة', render:s=>UI.esc(s.invoice_number) },
    { label:'العميل', render:s=>UI.esc(s.customers?.name||'نقدي') },
    { label:'الكاشير', render:s=>UI.esc(s.profiles?.full_name||'-') },
    { label:'الإجمالي', num:true, render:s=>UI.fmt(s.total) },
    { label:'المتبقي', num:true, render:s=> +s.remaining_amount>0? `<span style="color:var(--danger);font-weight:700">${UI.fmt(s.remaining_amount)}</span>` : '0' },
    { label:'الدفع', render:s=>UI.payBadge(s.payment_method) },
    { label:'الحالة', render:s=>UI.statusBadge(s.status) },
    { label:'التاريخ', render:s=>UI.fmtDT(s.created_at) },
    { label:'', render:s=>`<button class="btn btn-outline btn-sm" data-view="${s.id}">عرض</button>
        <button class="btn btn-outline btn-sm" data-print="${s.id}">🖨</button>
        ${s.status==='completed' && App.can('sales.cancel')? `<button class="btn btn-danger-outline btn-sm" data-cancel="${s.id}">إلغاء</button>`:''}` }
  ], rows, { empty:'لا توجد فواتير' });
    el.querySelectorAll('[data-view]').forEach(b=> b.onclick = ()=> viewSale(b.dataset.view));
    el.querySelectorAll('[data-print]').forEach(b=> b.onclick = ()=> window.printInvoice(b.dataset.print, window.APP_SETTINGS?.invoice?.paper||'80mm'));
    el.querySelectorAll('[data-cancel]').forEach(b=> b.onclick = ()=> cancelSale(b.dataset.cancel, render, sales));
  };
  render(sales);
  el.querySelector('#new-sale').onclick = ()=> location.hash='#/pos';
  el.querySelector('#q').oninput = e=>{
    const v = e.target.value.trim();
    render(sales.filter(s=> !v || s.invoice_number.includes(v) || (s.customers?.name||'').includes(v)));
  };
};

async function viewSale(id){
  const s = await DB.get('sales', id, '*, customers(name), profiles:cashier_id(full_name), sale_items(*)');
  UI.modal({ title:'فاتورة ' + s.invoice_number, wide:true, body:`
    <div class="kv"><span class="k">العميل</span><span class="v">${UI.esc(s.customers?.name||'نقدي')}</span></div>
    <div class="kv"><span class="k">الكاشير</span><span class="v">${UI.esc(s.profiles?.full_name||'-')}</span></div>
    <div class="kv"><span class="k">التاريخ</span><span class="v">${UI.fmtDT(s.created_at)}</span></div>
    <div class="kv"><span class="k">الحالة</span><span class="v">${UI.statusBadge(s.status)}${s.cancel_reason? ' — '+UI.esc(s.cancel_reason):''}</span></div>
    <div style="height:10px"></div>
    ${UI.table([
      {label:'الصنف', render:i=>UI.esc(i.product_name)},
      {label:'الكمية', num:true, key:'quantity'},
      {label:'السعر', num:true, render:i=>UI.fmt(i.unit_price)},
      {label:'الإجمالي', num:true, render:i=>UI.fmt(i.total)}
    ], s.sale_items)}
    <div style="height:10px"></div>
    <div class="kv"><span class="k">المجموع</span><span class="v">${UI.fmt(s.subtotal)}</span></div>
    <div class="kv"><span class="k">الخصم</span><span class="v">${UI.fmt(s.discount)}</span></div>
    <div class="kv"><span class="k">الضريبة</span><span class="v">${UI.fmt(s.tax_amount)}</span></div>
    <div class="kv"><span class="k">الإجمالي</span><span class="v" style="color:var(--green-700)">${UI.fmt(s.total)}</span></div>
    <div class="kv"><span class="k">المدفوع / المتبقي</span><span class="v">${UI.fmt(s.paid_amount)} / ${UI.fmt(s.remaining_amount)}</span></div>`,
    footer:`<button class="btn btn-primary" data-p1>طباعة 80mm</button>
            <button class="btn btn-outline" data-p2>طباعة A4</button>
            <button class="btn btn-outline" data-close>إغلاق</button>` })
    .overlay.addEventListener('click', e=>{
      if (e.target.closest('[data-p1]')) window.printInvoice(id,'80mm');
      if (e.target.closest('[data-p2]')) window.printInvoice(id,'a4');
    });
}

async function cancelSale(id, rerender, sales){
  const reason = await UI.promptField('إلغاء الفاتورة', 'سبب الإلغاء (يُسجل في سجل التدقيق)');
  if (!reason) return;
  try {
    await DB.update('sales', id, { status:'cancelled', cancel_reason: reason });
    UI.toast('تم إلغاء الفاتورة وإعادة الكميات للمخزون');
    const s = sales.find(x=>x.id===id); if (s){ s.status='cancelled'; s.cancel_reason=reason; }
    rerender(sales);
  } catch(e){ UI.toast(e.message, 'err'); }
}
})();
