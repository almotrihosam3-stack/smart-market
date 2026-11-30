// SMART MARKET - pages-inventory.js: stock, adjustments, returns
(function(){
window.Pages = window.Pages || {};

window.Pages.inventory = async function(el){
  const products = await DB.list('products', { select:'id,name,barcode,quantity,min_quantity,expiry_date,purchase_price,sale_price,units(name)', order:'name', asc:true, filters:[['eq','is_active',true]], limit:3000 });
  const canAdjust = App.can('inventory.adjust');
  el.innerHTML = `
  <div class="pill-tabs" id="tabs">
    <button data-t="stock" class="active">المخزون الحالي</button>
    <button data-t="low">منخفض المخزون</button>
    <button data-t="expiry">قرب الانتهاء</button>
    <button data-t="moves">سجل الحركات</button>
    <button data-t="count">الجرد والتسوية</button>
  </div>
  <div id="inv-body"></div>`;
  const body = el.querySelector('#inv-body');
  const tabs = { stock, low, expiry, moves, count };
  el.querySelectorAll('#tabs button').forEach(b=> b.onclick = ()=>{
    el.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('active', x===b));
    tabs[b.dataset.t]();
  });

  function stock(rows){
    body.innerHTML = `<div class="toolbar"><div class="search-box grow"><input id="q" placeholder="بحث..."></div></div><div id="t"></div>`;
    const render = r2 => body.querySelector('#t').innerHTML = UI.table([
      { label:'المنتج', render:p=>`<b>${UI.esc(p.name)}</b>${p.barcode? `<div class="muted">${p.barcode}</div>`:''}` },
      { label:'الكمية', num:true, render:p=>{ const low=+p.min_quantity>0&&+p.quantity<=+p.min_quantity;
          return low? `<span class="badge badge-danger">${p.quantity}</span>`: p.quantity; } },
      { label:'الوحدة', render:p=>UI.esc(p.units?.name||'-') },
      { label:'قيمة المخزون (شراء)', num:true, render:p=>UI.fmt(+p.quantity * +p.purchase_price) },
      { label:'الحد الأدنى', num:true, key:'min_quantity' }
    ], r2, { empty:'لا منتجات' });
    render(rows);
    body.querySelector('#q').oninput = e=>{
      const v=e.target.value.trim();
      render(rows.filter(p=> !v || p.name.includes(v) || (p.barcode||'').includes(v)));
    };
  }
  function low(){ stock(products.filter(p=> +p.min_quantity>0 && +p.quantity<=+p.min_quantity)); }
  function expiry(){
    const days = +(window.APP_SETTINGS?.alerts?.expiry_days||30);
    const soon = new Date(Date.now()+days*86400000).toISOString().slice(0,10);
    stock(products.filter(p=> p.expiry_date && p.expiry_date <= soon).sort((a,b)=> a.expiry_date.localeCompare(b.expiry_date)));
  }
  async function moves(){
    body.innerHTML = '<div class="empty-state"><div class="boot-spinner"></div></div>';
    const list = await DB.list('stock_movements', { select:'*, products(name), profiles(full_name)', limit:300 });
    const typeMap = { sale:'بيع', purchase:'شراء', sale_return:'مرتجع بيع/إلغاء', purchase_return:'مرتجع شراء', adjustment:'تسوية جرد' };
    body.innerHTML = UI.table([
      { label:'التاريخ', render:m=>UI.fmtDT(m.created_at) },
      { label:'المنتج', render:m=>UI.esc(m.products?.name||'-') },
      { label:'النوع', render:m=>UI.badge(typeMap[m.type]||m.type, m.type==='sale'?'info':m.type==='purchase'?'ok':m.type==='adjustment'?'warn':'muted') },
      { label:'التغيير', num:true, render:m=> +m.quantity_change>0? `<span style="color:var(--ok)">+${m.quantity_change}</span>`:`<span style="color:var(--danger)">${m.quantity_change}</span>` },
      { label:'الرصيد بعد', num:true, key:'balance_after' },
      { label:'السبب', render:m=>UI.esc(m.reason||'-') },
      { label:'الموظف', render:m=>UI.esc(m.profiles?.full_name||'-') }
    ], list, { empty:'لا حركات' });
  }
  function count(){
    body.innerHTML = `
    <div class="card card-pad" style="max-width:640px">
      <div class="card-title"><span class="gold-dot"></span>تسوية كمية منتج (جرد)</div>
      ${canAdjust? `
      <div class="field"><label>المنتج</label><div class="search-box"><input id="adj-search" placeholder="ابحث عن المنتج..."></div></div>
      <div id="adj-results"></div>
      <div id="adj-form" style="display:none">
        <div class="kv"><span class="k">الكمية الحالية بالنظام</span><span class="v" id="adj-old"></span></div>
        <div class="field"><label>الكمية الفعلية (المعدودة) *</label><input id="adj-new" type="number" min="0" step="any"></div>
        <div class="field"><label>سبب التسوية *</label><input id="adj-reason" placeholder="مثال: تلف، فقد، خطأ جرد..."></div>
        <button class="btn btn-primary" id="adj-save">حفظ التسوية</button>
      </div>` : '<div class="muted">لا تملك صلاحية الجرد والتسوية.</div>'}
    </div>`;
    if (!canAdjust) return;
    let sel = null;
    const res = body.querySelector('#adj-results');
    body.querySelector('#adj-search').oninput = e=>{
      const v = e.target.value.trim();
      const ps = !v? [] : products.filter(p=> p.name.includes(v) || (p.barcode||'').includes(v)).slice(0,6);
      res.innerHTML = ps.map(p=>`<button class="btn btn-outline btn-sm" style="margin:2px" data-p="${p.id}">${UI.esc(p.name)} (${p.quantity})</button>`).join('');
      res.querySelectorAll('[data-p]').forEach(b=> b.onclick = ()=>{
        sel = products.find(x=>x.id===b.dataset.p);
        body.querySelector('#adj-form').style.display='block';
        body.querySelector('#adj-old').textContent = sel.quantity;
        body.querySelector('#adj-new').value = sel.quantity;
      });
    };
    body.querySelector('#adj-save').onclick = async ()=>{
      if (!sel){ UI.toast('اختر منتجاً','warn'); return; }
      const nv = +body.querySelector('#adj-new').value;
      const reason = body.querySelector('#adj-reason').value.trim();
      if (isNaN(nv)){ UI.toast('أدخل الكمية الفعلية','warn'); return; }
      if (!reason){ UI.toast('سبب التسوية مطلوب','warn'); return; }
      try {
        await DB.insert('inventory_adjustments', {
          product_id: sel.id, old_quantity:+sel.quantity, new_quantity:nv,
          difference:+(nv - sel.quantity).toFixed(3), reason, created_by: App.user.id });
        UI.toast('تمت التسوية');
        window.Pages.inventory(el);
      } catch(e){ UI.toast(e.message,'err'); }
    };
  }
  stock(products);
};

window.Pages.returns = async function(el){
  const canCreate = App.can('returns.create');
  const list = await DB.list('returns', { select:'*, profiles(full_name), return_items(*, products(name))', limit:200 });
  el.innerHTML = `
  <div class="toolbar">${canCreate? '<button class="btn btn-primary" id="add">＋ تسجيل مرتجع</button>':''}</div>
  <div id="tbl"></div>`;
  el.querySelector('#tbl').innerHTML = UI.table([
    { label:'رقم المرتجع', render:r=>UI.esc(r.return_number) },
    { label:'النوع', render:r=> r.return_type==='sale'? UI.badge('مرتجع بيع','info') : UI.badge('مرتجع شراء','warn') },
    { label:'الأصناف', num:true, render:r=> (r.return_items||[]).length },
    { label:'الإجمالي', num:true, render:r=>UI.fmt(r.total) },
    { label:'السبب', render:r=>UI.esc(r.reason||'-') },
    { label:'الموظف', render:r=>UI.esc(r.profiles?.full_name||'-') },
    { label:'التاريخ', render:r=>UI.fmtDT(r.created_at) }
  ], list, { empty:'لا مرتجعات' });
  const addBtn = el.querySelector('#add');
  if (addBtn) addBtn.onclick = ()=> returnForm(el);
};

async function returnForm(pageEl){
  const m = UI.modal({ title:'تسجيل مرتجع', wide:true, body:`
    <div class="field"><label>نوع المرتجع</label><select id="rt-type">
      <option value="sale">مرتجع بيع (من عميل — تُعاد الكمية للمخزون)</option>
      <option value="purchase">مرتجع شراء (إلى مورد — تُخصم من المخزون)</option></select></div>
    <div class="field"><label>رقم الفاتورة المرجعية</label><input id="rt-inv" placeholder="مثال: INV-000001 أو PO-000001"><span class="hint">يبحث في فواتير البيع أو الشراء حسب النوع</span></div>
    <div id="rt-items"></div>
    <div class="field"><label>سبب المرتجع</label><input id="rt-reason"></div>`,
    footer:`<button class="btn btn-primary" data-save>تسجيل المرتجع</button><button class="btn btn-outline" data-close>إلغاء</button>` });
  let inv = null, items = [];
  const itemsBox = m.body.querySelector('#rt-items');
  async function findInvoice(){
    const type = m.body.querySelector('#rt-type').value;
    const num = m.body.querySelector('#rt-inv').value.trim();
    if (!num){ inv=null; items=[]; itemsBox.innerHTML=''; return; }
    try {
      if (type==='sale'){
        const r = await DB.list('sales', { select:'*, sale_items(*)', filters:[['eq','invoice_number',num],['eq','status','completed']], limit:1 });
        inv = r[0]||null;
        items = inv? inv.sale_items.map(i=>({ product_id:i.product_id, name:i.product_name, max:+i.quantity, quantity:0, unit_price:+i.unit_price })) : [];
      } else {
        const r = await DB.list('purchases', { select:'*, purchase_items(*)', filters:[['eq','invoice_number',num],['eq','status','approved']], limit:1 });
        inv = r[0]||null;
        items = inv? inv.purchase_items.map(i=>({ product_id:i.product_id, name:i.product_name, max:+i.quantity, quantity:0, unit_price:+i.unit_cost })) : [];
      }
      renderItems();
    } catch(e){ UI.toast(e.message,'err'); }
  }
  function renderItems(){
    itemsBox.innerHTML = inv? `<div class="card card-pad" style="margin-bottom:10px">
      <div class="muted" style="margin-bottom:8px">حدد الكميات المرتجعة (الحد: الكمية المباعة/المشتراة)</div>
      ${items.map((i,idx)=>`<div class="cart-row"><div class="nm">${UI.esc(i.name)} <span class="muted">(حتى ${i.max})</span></div>
        <input type="number" min="0" max="${i.max}" step="any" value="${i.quantity}" data-idx="${idx}" style="width:80px"></div>`).join('')}
    </div>` : '<div class="muted" style="margin-bottom:10px">الفاتورة غير موجودة أو غير صالحة للمرتجع</div>';
    itemsBox.querySelectorAll('[data-idx]').forEach(x=> x.onchange = ()=>{
      const i = items[+x.dataset.idx];
      i.quantity = Math.min(Math.max(+x.value||0,0), i.max);
      x.value = i.quantity;
    });
  }
  m.body.querySelector('#rt-type').onchange = findInvoice;
  m.body.querySelector('#rt-inv').onchange = findInvoice;
  m.overlay.querySelector('[data-save]').onclick = async ()=>{
    if (!inv){ UI.toast('أدخل رقم فاتورة صحيحاً أولاً','warn'); return; }
    const chosen = items.filter(i=> i.quantity > 0);
    if (!chosen.length){ UI.toast('حدد كمية مرتجعة لصنف واحد على الأقل','warn'); return; }
    const type = m.body.querySelector('#rt-type').value;
    const reason = m.body.querySelector('#rt-reason').value.trim() || null;
    try {
      const total = chosen.reduce((s,i)=> s + i.quantity*i.unit_price, 0);
      const ret = await DB.insert('returns', { return_type:type, reference_id: inv.id, reason,
        total:+total.toFixed(2), processed_by: App.user.id });
      for (const i of chosen)
        await DB.insert('return_items', { return_id: ret.id, product_id: i.product_id,
          quantity: i.quantity, unit_price: i.unit_price, total:+(i.quantity*i.unit_price).toFixed(2) });
      UI.toast('سُجل المرتجع ' + ret.return_number + ' وحُدّث المخزون');
      m.close(); window.Pages.returns(pageEl);
    } catch(e){ UI.toast(e.message,'err'); }
  };
}
})();
