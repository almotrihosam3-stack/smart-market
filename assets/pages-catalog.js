// SMART MARKET - pages-catalog.js: products CRUD, import/export
(function(){
window.Pages = window.Pages || {};

async function productForm(p, cats, units, suppliers){
  const m = UI.modal({ title: p? 'تعديل منتج' : 'إضافة منتج', wide:true, body:`
    <div class="form-grid">
      <div class="field"><label>اسم المنتج *</label><input data-f="name" value="${UI.esc(p?.name||'')}"></div>
      <div class="field"><label>الباركود</label><input data-f="barcode" value="${UI.esc(p?.barcode||'')}"></div>
      <div class="field"><label>رقم الصنف</label><input data-f="item_number" value="${UI.esc(p?.item_number||'')}"></div>
      <div class="field"><label>التصنيف</label><select data-f="category_id"><option value="">—</option>
        ${cats.map(c=>`<option value="${c.id}" ${p?.category_id===c.id?'selected':''}>${UI.esc(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label>وحدة القياس</label><select data-f="unit_id"><option value="">—</option>
        ${units.map(u=>`<option value="${u.id}" ${p?.unit_id===u.id?'selected':''}>${UI.esc(u.name)}</option>`).join('')}</select></div>
      <div class="field"><label>سعر الشراء *</label><input data-f="purchase_price" type="number" min="0" step="any" value="${p?.purchase_price??0}"></div>
      <div class="field"><label>سعر البيع *</label><input data-f="sale_price" type="number" min="0" step="any" value="${p?.sale_price??0}"></div>
      <div class="field"><label>الكمية الحالية</label><input data-f="quantity" type="number" min="0" step="any" value="${p?.quantity??0}" ${p?'disabled':''}>
        ${p?'<span class="hint">تعديل الكمية يتم من صفحة المخزون (تسوية) أو فواتير الشراء</span>':''}</div>
      <div class="field"><label>الحد الأدنى للمخزون</label><input data-f="min_quantity" type="number" min="0" step="any" value="${p?.min_quantity??0}"></div>
      <div class="field"><label>تاريخ الصلاحية</label><input data-f="expiry_date" type="date" value="${p?.expiry_date||''}"></div>
      <div class="field"><label>الشركة المصنعة</label><input data-f="manufacturer" value="${UI.esc(p?.manufacturer||'')}"></div>
      <div class="field"><label>المورد</label><select data-f="supplier_id"><option value="">—</option>
        ${suppliers.map(s=>`<option value="${s.id}" ${p?.supplier_id===s.id?'selected':''}>${UI.esc(s.name)}</option>`).join('')}</select></div>
      <div class="field"><label>صورة المنتج</label><input data-f="image" type="file" accept="image/*">
        ${p?.image_url? `<span class="hint">الحالية: موجودة</span>`:''}</div>
    </div>`,
    footer:`<button class="btn btn-primary" data-save>حفظ</button><button class="btn btn-outline" data-close>إلغاء</button>` });
  return new Promise(res=>{
    m.overlay.querySelector('[data-save]').onclick = async ()=>{
      const g = f=> m.body.querySelector(`[data-f="${f}"]`);
      const name = g('name').value.trim();
      if (!name){ UI.toast('اسم المنتج مطلوب','warn'); return; }
      const row = {
        name,
        barcode: g('barcode').value.trim() || null,
        item_number: g('item_number').value.trim() || null,
        category_id: g('category_id').value || null,
        unit_id: g('unit_id').value || null,
        purchase_price: +g('purchase_price').value || 0,
        sale_price: +g('sale_price').value || 0,
        min_quantity: +g('min_quantity').value || 0,
        expiry_date: g('expiry_date').value || null,
        manufacturer: g('manufacturer').value.trim() || null,
        supplier_id: g('supplier_id').value || null
      };
      if (!p) row.quantity = +g('quantity').value || 0;
      const file = g('image').files[0];
      try {
        if (file){
          const ext = (file.name.split('.').pop()||'jpg').toLowerCase();
          const path = 'prod-' + Date.now() + '.' + ext;
          const { error } = await sb.storage.from('product-images').upload(path, file, { upsert:true });
          if (error) throw new Error('فشل رفع الصورة: ' + error.message);
          row.image_url = window.SM_CONFIG.SUPABASE_URL + '/storage/v1/object/public/product-images/' + path;
        }
        res({ row, close: m.close });
      } catch(e){ UI.toast(e.message,'err'); }
    };
    m.overlay.querySelector('[data-close]').onclick = ()=>{ m.close(); res(null); };
  });
}

window.Pages.products = async function(el){
  const [cats, units, suppliers] = await Promise.all([
    DB.list('categories', { order:'name', asc:true }),
    DB.list('units', { order:'name', asc:true }),
    DB.list('suppliers', { order:'name', asc:true, filters:[['eq','is_active',true]] })
  ]);
  let products = [];
  async function load(){
    products = await DB.list('products', {
      select:'*, categories(name), units(name), suppliers(name)', order:'name', asc:true, limit:2000 });
  }
  await load();
  const canManage = App.can('products.manage');
  el.innerHTML = `
  <div class="toolbar">
    <div class="search-box grow"><input id="q" placeholder="بحث بالاسم أو الباركود أو رقم الصنف..."></div>
    ${canManage? `<button class="btn btn-primary" id="add">＋ إضافة منتج</button>`:''}
    ${App.can('products.import_export')? `<button class="btn btn-outline" id="imp">⬆ استيراد Excel</button>
    <button class="btn btn-outline" id="exp">⬇ تصدير Excel</button>`:''}
  </div>
  <div id="tbl"></div>`;

  function render(rows){
    el.querySelector('#tbl').innerHTML = UI.table([
      { label:'', render:p=> p.image_url? `<img class="prod-thumb" src="${p.image_url}">` : '📦' },
      { label:'المنتج', render:p=>`<b>${UI.esc(p.name)}</b>${p.barcode? `<div class="muted">${UI.esc(p.barcode)}</div>`:''}` },
      { label:'التصنيف', render:p=>UI.esc(p.categories?.name||'-') },
      { label:'شراء', num:true, render:p=>UI.fmt(p.purchase_price) },
      { label:'بيع', num:true, render:p=>UI.fmt(p.sale_price) },
      { label:'الكمية', num:true, render:p=>{
          const low = +p.min_quantity>0 && +p.quantity<=+p.min_quantity;
          return low? `<span class="badge badge-danger">${p.quantity}</span>` : p.quantity;
        } },
      { label:'الصلاحية', render:p=>{
          if (!p.expiry_date) return '-';
          const soon = new Date(Date.now()+ (window.APP_SETTINGS?.alerts?.expiry_days||30)*86400000).toISOString().slice(0,10);
          return p.expiry_date <= soon? `<span class="badge badge-warn">${p.expiry_date}</span>` : p.expiry_date;
        } },
      { label:'المورد', render:p=>UI.esc(p.suppliers?.name||'-') },
      { label:'', render:p=> canManage? `
        <button class="btn btn-outline btn-sm" data-edit="${p.id}">تعديل</button>
        <button class="btn btn-danger-outline btn-sm" data-del="${p.id}">حذف</button>`:'' }
    ], rows, { empty:'لا توجد منتجات' });
    el.querySelectorAll('[data-edit]').forEach(b=> b.onclick = async ()=>{
      const p = products.find(x=>x.id===b.dataset.edit);
      const r = await productForm(p, cats, units, suppliers);
      if (!r) return;
      try { await DB.update('products', p.id, r.row); UI.toast('تم التعديل'); r.close(); await load(); render(filter()); }
      catch(e){ UI.toast(e.message,'err'); }
    });
    el.querySelectorAll('[data-del]').forEach(b=> b.onclick = async ()=>{
      const p = products.find(x=>x.id===b.dataset.del);
      if (!await UI.confirm(`حذف المنتج "${p.name}"؟ لا يمكن حذف منتج له فواتير.`, { danger:true, okText:'حذف' })) return;
      try { await DB.remove('products', p.id); UI.toast('تم الحذف'); await load(); render(filter()); }
      catch(e){ UI.toast(e.message,'err'); }
    });
  }
  const filter = ()=>{
    const v = el.querySelector('#q').value.trim();
    return !v? products : products.filter(p=> (p.name||'').includes(v) || (p.barcode||'').includes(v) || (p.item_number||'').includes(v));
  };
  render(products);
  el.querySelector('#q').oninput = ()=> render(filter());
  const addBtn = el.querySelector('#add');
  if (addBtn) addBtn.onclick = async ()=>{
    const r = await productForm(null, cats, units, suppliers);
    if (!r) return;
    try { await DB.insert('products', { ...r.row, created_by: App.user.id }); UI.toast('تمت إضافة المنتج'); r.close(); await load(); render(filter()); }
    catch(e){ UI.toast(e.message,'err'); }
  };
  const expBtn = el.querySelector('#exp');
  if (expBtn) expBtn.onclick = ()=>{
    UI.exportXLSX(products.map(p=>({ الاسم:p.name, الباركود:p.barcode, رقم_الصنف:p.item_number,
      التصنيف:p.categories?.name, الوحدة:p.units?.name, سعر_الشراء:p.purchase_price, سعر_البيع:p.sale_price,
      الكمية:p.quantity, الحد_الأدنى:p.min_quantity, الصلاحية:p.expiry_date, المصنع:p.manufacturer, المورد:p.suppliers?.name })),
      'products.xlsx', 'المنتجات');
  };
  const impBtn = el.querySelector('#imp');
  if (impBtn) impBtn.onclick = ()=>{
    const inp = document.createElement('input'); inp.type='file'; inp.accept='.xlsx,.xls,.csv';
    inp.onchange = async ()=>{
      const f = inp.files[0]; if (!f) return;
      try {
        await SM_loadLib('xlsx');
        const wb = XLSX.read(await f.arrayBuffer());
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        let ok=0, fail=0;
        for (const r of rows){
          const name = r['الاسم'] || r['name'] || r['Name'];
          if (!name){ fail++; continue; }
          const cat = cats.find(c=> c.name === (r['التصنيف']||r['category']));
          const unit = units.find(u=> u.name === (r['الوحدة']||r['unit']));
          try {
            await DB.insert('products', {
              name: String(name), barcode: r['الباركود']? String(r['الباركود']): null,
              item_number: r['رقم_الصنف']? String(r['رقم_الصنف']): null,
              category_id: cat?.id || null, unit_id: unit?.id || null,
              purchase_price: +(r['سعر_الشراء']||r['purchase_price']||0),
              sale_price: +(r['سعر_البيع']||r['sale_price']||0),
              quantity: +(r['الكمية']||r['quantity']||0),
              min_quantity: +(r['الحد_الأدنى']||r['min_quantity']||0),
              expiry_date: r['الصلاحية'] || null,
              manufacturer: r['المصنع'] || null, created_by: App.user.id
            });
            ok++;
          } catch(e){ fail++; }
        }
        UI.toast(`تم استيراد ${ok} منتج${fail? `، فشل ${fail}`:''}`);
        await load(); render(filter());
      } catch(e){ UI.toast('تعذر قراءة الملف: ' + e.message, 'err'); }
    };
    inp.click();
  };
};
})();

// Categories management (التصنيفات)
window.Pages.categories = async function(el){
  const canManage = App.can('products.manage');
  const [cats, prods] = await Promise.all([
    DB.list('categories', { select:'*', order:'name', asc:true, limit:1000 }),
    DB.list('products', { select:'id,category_id', limit:10000 })
  ]);
  const count = {};
  prods.forEach(p=>{ if (p.category_id) count[p.category_id] = (count[p.category_id]||0)+1; });
  el.innerHTML = `
  <div class="toolbar">${canManage? '<button class="btn btn-primary" id="add-cat">＋ إضافة تصنيف</button>':''}</div>
  <div id="t"></div>`;
  el.querySelector('#t').innerHTML = UI.table([
    { label:'الاسم', render:c=>UI.esc(c.name) },
    { label:'عدد المنتجات', num:true, render:c=>count[c.id]||0 },
    { label:'', render:c=> canManage? `<button class="btn btn-outline btn-sm" data-edit="${c.id}">تعديل</button>
      <button class="btn btn-danger btn-sm" data-del="${c.id}">حذف</button>`:'' }
  ], cats, { empty:'لا تصنيفات بعد' });

  function form(c){
    const m = UI.modal({ title: c? 'تعديل تصنيف' : 'إضافة تصنيف', body:`
      <div class="field"><label>الاسم *</label><input data-f="name" value="${UI.esc(c?.name||'')}"></div>
`,
      footer:`<button class="btn btn-primary" data-save>حفظ</button><button class="btn btn-outline" data-close>إلغاء</button>` });
    m.overlay.querySelector('[data-save]').onclick = async ()=>{
      const g=f=>m.body.querySelector(`[data-f="${f}"]`);
      const name = g('name').value.trim();
      if (!name){ UI.toast('الاسم مطلوب','warn'); return; }
      try {
        const row = { name };
        if (c) await DB.update('categories', c.id, row); else await DB.insert('categories', row);
        UI.toast('تم الحفظ'); m.close(); window.Pages.categories(el);
      } catch(e){ UI.toast(e.message,'err'); }
    };
  }
  const b = el.querySelector('#add-cat');
  if (b) b.onclick = ()=> form(null);
  el.querySelectorAll('[data-edit]').forEach(x=> x.onclick = ()=> form(cats.find(c=>c.id===x.dataset.edit)));
  el.querySelectorAll('[data-del]').forEach(x=> x.onclick = async ()=>{
    const c = cats.find(k=>k.id===x.dataset.del);
    const ok = await UI.confirm('حذف التصنيف "' + c.name + '"؟' + (count[c.id]? ' (' + count[c.id] + ' منتج مرتبط به)':''), { danger:true, okText:'حذف' });
    if (!ok) return;
    try { await DB.remove('categories', c.id); UI.toast('تم الحذف'); window.Pages.categories(el); }
    catch(e){ UI.toast(e.message,'err'); }
  });
};
