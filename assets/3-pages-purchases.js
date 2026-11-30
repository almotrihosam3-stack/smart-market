// SMART MARKET - pages-purchases.js: purchases + approval
(function(){
window.Pages = window.Pages || {};
let poItems = [];

window.Pages.purchases = async function(el){
  const [purchases, suppliers] = await Promise.all([
    DB.list('purchases', { select:'*, suppliers(name), profiles:created_by(full_name)', limit:500 }),
    DB.list('suppliers', { select:'id,name', filters:[['eq','is_active',true]], order:'name' })
  ]);
  const canManage = App.can('purchases.manage');
  el.innerHTML = `
  <div class="toolbar">
    <div class="search-box grow"><input id="q" placeholder="بحث برقم الفاتورة أو المورد..."></div>
    ${canManage? '<button class="btn btn-primary" id="add">＋ فاتورة شراء جديدة</button>':''}
  </div>
  <div id="tbl"></div>`;

  function render(rows){
    el.querySelector('#tbl').innerHTML = UI.table([
      { label:'الفاتورة', render:p=>UI.esc(p.invoice_number) },
      { label:'المورد', render:p=>UI.esc(p.suppliers?.name||'-') },
      { label:'الإجمالي', num:true, render:p=>UI.fmt(p.total) },
      { label:'المدفوع', num:true, render:p=>UI.fmt(p.paid_amount) },
      { label:'المتبقي', num:true, render:p=> +p.remaining_amount>0 && p.status==='approved'? `<span style="color:var(--danger);font-weight:700">${UI.fmt(p.remaining_amount)}</span>`:'0' },
      { label:'الحالة', render:p=>UI.statusBadge(p.status) },
      { label:'التاريخ', render:p=>UI.fmtDT(p.created_at) },
      { label:'', render:p=> `<button class="btn btn-outline btn-sm" data-view="${p.id}">عرض</button>
        ${p.status==='draft' && canManage? `<button class="btn btn-primary btn-sm" data-approve="${p.id}">اعتماد</button>
        <button class="btn btn-danger-outline btn-sm" data-del="${p.id}">حذف</button>`:''}` }
    ], rows, { empty:'لا توجد فواتير شراء' });
    el.querySelectorAll('[data-view]').forEach(b=> b.onclick = ()=> viewPO(b.dataset.view));
    el.querySelectorAll('[data-approve]').forEach(b=> b.onclick = async ()=>{
      if (!await UI.confirm('اعتماد الفاتورة؟ سيتم تحديث المخزون ولا يمكن التراجع.')) return;
      try { await DB.update('purchases', b.dataset.approve, { status:'approved' });
        UI.toast('تم الاعتماد وتحديث المخزون'); window.Pages.purchases(el); }
      catch(e){ UI.toast(e.message,'err'); }
    });
    el.querySelectorAll('[data-del]').forEach(b=> b.onclick = async ()=>{
      if (!await UI.confirm('حذف مسودة فاتورة الشراء؟', { danger:true, okText:'حذف' })) return;
      try { await DB.remove('purchases', b.dataset.del); UI.toast('تم الحذف'); window.Pages.purchases(el); }
      catch(e){ UI.toast(e.message,'err'); }
    });
  }
  const filter = ()=>{
    const v = el.querySelector('#q').value.trim();
    return !v? purchases : purchases.filter(p=> p.invoice_number.includes(v) || (p.suppliers?.name||'').includes(v));
  };
  render(purchases);
  el.querySelector('#q').oninput = ()=> render(filter());
  const addBtn = el.querySelector('#add');
  if (addBtn) addBtn.onclick = ()=> poForm(el, suppliers);
};

function poForm(pageEl, suppliers){
  poItems = [];
  const m = UI.modal({ title:'فاتورة شراء جديدة', wide:true, body:`
    <div class="field"><label>المورد *</label><select id="po-supplier">
      ${suppliers.map(s=>`<option value="${s.id}">${UI.esc(s.name)}</option>`).join('')}</select></div>
    <div class="card card-pad" style="margin-bottom:12px">
      <div class="toolbar">
        <div class="search-box grow"><input id="po-search" placeholder="بحث عن منتج لإضافته..."></div>
        <button class="btn btn-outline btn-sm" id="po-newprod">＋ منتج جديد</button>
      </div>
      <div id="po-results"></div>
      <div id="po-items"></div>
    </div>
    <div class="form-grid">
      <div class="field"><label>خصم</label><input id="po-discount" type="number" min="0" value="0"></div>
      <div class="field"><label>المدفوع الآن</label><input id="po-paid" type="number" min="0" value="0"></div>
    </div>
    <div class="totals-row grand"><span>الإجمالي</span><span id="po-total">0</span></div>`,
    footer:`<button class="btn btn-primary" data-save>حفظ كمسودة</button><button class="btn btn-outline" data-close>إلغاء</button>` });

  const itemsBox = m.body.querySelector('#po-items');
  const results = m.body.querySelector('#po-results');
  function recalc(){
    const sub = poItems.reduce((s,i)=> s + i.unit_cost*i.quantity, 0);
    const disc = +m.body.querySelector('#po-discount').value || 0;
    m.body.querySelector('#po-total').textContent = UI.fmt(Math.max(sub-disc,0));
  }
  function renderItems(){
    itemsBox.innerHTML = poItems.map((i,idx)=>`
      <div class="cart-row"><div class="nm">${UI.esc(i.name)}</div>
        <input type="number" min="0.001" step="any" value="${i.quantity}" data-q="${idx}" style="width:70px" title="الكمية">
        <input type="number" min="0" step="any" value="${i.unit_cost}" data-c="${idx}" style="width:90px" title="سعر الشراء">
        <div class="num" style="min-width:70px;text-align:end">${UI.fmt(i.unit_cost*i.quantity)}</div>
        <button class="btn btn-danger-outline btn-sm" data-x="${idx}">✕</button></div>`).join('')
      || '<div class="muted" style="padding:6px">لم تُضف أصناف بعد</div>';
    itemsBox.querySelectorAll('[data-q]').forEach(x=> x.onchange = ()=>{ poItems[+x.dataset.q].quantity = +x.value||1; renderItems(); recalc(); });
    itemsBox.querySelectorAll('[data-c]').forEach(x=> x.onchange = ()=>{ poItems[+x.dataset.c].unit_cost = +x.value||0; renderItems(); recalc(); });
    itemsBox.querySelectorAll('[data-x]').forEach(x=> x.onclick = ()=>{ poItems.splice(+x.dataset.x,1); renderItems(); recalc(); });
    recalc();
  }
  let deb;
  m.body.querySelector('#po-search').oninput = e=>{
    clearTimeout(deb);
    deb = setTimeout(async ()=>{
      const v = e.target.value.trim(); if (!v){ results.innerHTML=''; return; }
      const ps = await DB.searchProducts(v, 6);
      results.innerHTML = ps.map(p=>`<button class="btn btn-outline btn-sm" style="margin:2px" data-add="${p.id}">${UI.esc(p.name)} — ${UI.fmt(p.purchase_price)}</button>`).join('');
      results.querySelectorAll('[data-add]').forEach(b=> b.onclick = ()=>{
        const p = ps.find(x=>x.id===b.dataset.add);
        const ex = poItems.find(i=>i.product_id===p.id);
        if (ex) ex.quantity += 1; else poItems.push({ product_id:p.id, name:p.name, quantity:1, unit_cost:+p.purchase_price||0 });
        renderItems();
      });
    }, 200);
  };
  m.body.querySelector('#po-newprod').onclick = async ()=>{
    const name = await UI.promptField('منتج جديد', 'اسم المنتج');
    if (!name) return;
    const price = await UI.promptField('منتج جديد', 'سعر الشراء', { type:'number' });
    const sale = await UI.promptField('منتج جديد', 'سعر البيع', { type:'number' });
    try {
      const p = await DB.insert('products', { name, purchase_price:+price||0, sale_price:+sale||0, quantity:0, created_by: App.user.id });
      poItems.push({ product_id:p.id, name:p.name, quantity:1, unit_cost:+price||0 });
      renderItems();
    } catch(e){ UI.toast(e.message,'err'); }
  };
  m.body.querySelector('#po-discount').oninput = recalc;
  m.overlay.querySelector('[data-save]').onclick = async ()=>{
    if (!poItems.length){ UI.toast('أضف صنفاً واحداً على الأقل','warn'); return; }
    const sub = poItems.reduce((s,i)=> s + i.unit_cost*i.quantity, 0);
    const disc = +m.body.querySelector('#po-discount').value || 0;
    const total = Math.max(sub - disc, 0);
    const paid = Math.min(+m.body.querySelector('#po-paid').value || 0, total);
    try {
      const po = await DB.insert('purchases', {
        supplier_id: m.body.querySelector('#po-supplier').value,
        subtotal:+sub.toFixed(2), discount:+disc, total:+total.toFixed(2),
        paid_amount:+paid, remaining_amount:+(total-paid).toFixed(2),
        status:'draft', created_by: App.user.id
      });
      for (const i of poItems)
        await DB.insert('purchase_items', { purchase_id: po.id, product_id: i.product_id,
          product_name: i.name, quantity: i.quantity, unit_cost: i.unit_cost, total: +(i.unit_cost*i.quantity).toFixed(2) });
      if (paid > 0)
        await DB.insert('payments', { party_type:'supplier', party_id: po.supplier_id, purchase_id: po.id,
          direction:'out', amount:+paid, method:'cash', notes:'دفعة فاتورة شراء ' + po.invoice_number, created_by: App.user.id });
      UI.toast('حُفظت الفاتورة ' + po.invoice_number + ' كمسودة — اعتمدها لتحديث المخزون');
      m.close(); window.Pages.purchases(pageEl);
    } catch(e){ UI.toast(e.message,'err'); }
  };
  renderItems();
}

async function viewPO(id){
  const p = await DB.get('purchases', id, '*, suppliers(name), profiles:created_by(full_name), purchase_items(*)');
  UI.modal({ title:'فاتورة شراء ' + p.invoice_number, wide:true, body:`
    <div class="kv"><span class="k">المورد</span><span class="v">${UI.esc(p.suppliers?.name||'-')}</span></div>
    <div class="kv"><span class="k">الحالة</span><span class="v">${UI.statusBadge(p.status)}</span></div>
    <div class="kv"><span class="k">التاريخ</span><span class="v">${UI.fmtDT(p.created_at)}</span></div>
    <div style="height:10px"></div>
    ${UI.table([
      {label:'الصنف', render:i=>UI.esc(i.product_name)},
      {label:'الكمية', num:true, key:'quantity'},
      {label:'التكلفة', num:true, render:i=>UI.fmt(i.unit_cost)},
      {label:'الإجمالي', num:true, render:i=>UI.fmt(i.total)}
    ], p.purchase_items)}
    <div style="height:10px"></div>
    <div class="kv"><span class="k">الإجمالي</span><span class="v">${UI.fmt(p.total)}</span></div>
    <div class="kv"><span class="k">المدفوع / المتبقي</span><span class="v">${UI.fmt(p.paid_amount)} / ${UI.fmt(p.remaining_amount)}</span></div>`,
    footer:'<button class="btn btn-outline" data-close>إغلاق</button>' });
}
})();
