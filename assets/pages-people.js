// SMART MARKET - pages-people.js: customers, suppliers, payments, statements
(function(){
window.Pages = window.Pages || {};

async function personForm(title, p){
  return new Promise(res=>{
    const m = UI.modal({ title, body:`
      <div class="field"><label>الاسم *</label><input data-f="name" value="${UI.esc(p?.name||'')}"></div>
      <div class="field"><label>رقم الهاتف</label><input data-f="phone" value="${UI.esc(p?.phone||'')}"></div>
      <div class="field"><label>العنوان</label><input data-f="address" value="${UI.esc(p?.address||'')}"></div>
      ${p && 'company' in p || !p ? '' : ''}
      <div class="field"><label>ملاحظات</label><textarea data-f="notes" rows="2">${UI.esc(p?.notes||'')}</textarea></div>`,
      footer:`<button class="btn btn-primary" data-save>حفظ</button><button class="btn btn-outline" data-close>إلغاء</button>`,
      onClose:()=>res(null) });
    m.overlay.querySelector('[data-save]').onclick = ()=>{
      const g=f=>m.body.querySelector(`[data-f="${f}"]`);
      if (!g('name').value.trim()){ UI.toast('الاسم مطلوب','warn'); return; }
      res({ name:g('name').value.trim(), phone:g('phone').value.trim()||null,
            address:g('address').value.trim()||null, notes:g('notes').value.trim()||null, close:m.close });
    };
  });
}

async function recordPayment(partyType, partyId, partyName, invoices, onDone){
  const col = partyType==='customer' ? 'sale_id' : 'purchase_id';
  const invIds = invoices.map(i=>i.id);
  const allocAll = invIds.length ? await DB.list('payments', { select:col+',amount', limit:5000 }) : [];
  const alloc = allocAll.filter(p=> p[col]);
  const netRem = i => +i.remaining_amount - alloc.filter(p=>p[col]===i.id).reduce((s,p)=> s + +p.amount, 0);
  const openInv = invoices.filter(i=> netRem(i) > 0).map(i=> ({...i, remaining_amount: netRem(i)}));
  const m = UI.modal({ title:'تسجيل سداد — ' + partyName, body:`
    <div class="field"><label>المبلغ *</label><input data-f="amount" type="number" min="0.01" step="any"></div>
    <div class="field"><label>طريقة الدفع</label><select data-f="method">
      <option value="cash">نقداً</option><option value="transfer">تحويل</option></select></div>
    <div class="field"><label>تخصيص لفاتورة (اختياري)</label><select data-f="inv">
      <option value="">بدون تخصيص (دفعة عامة على الحساب)</option>
      ${openInv.map(i=>`<option value="${i.id}">${UI.esc(i.invoice_number)} — متبقي ${UI.fmt(i.remaining_amount)}</option>`).join('')}</select></div>
    <div class="field"><label>ملاحظات</label><input data-f="notes"></div>`,
    footer:`<button class="btn btn-primary" data-save>تسجيل</button><button class="btn btn-outline" data-close>إلغاء</button>` });
  m.overlay.querySelector('[data-save]').onclick = async ()=>{
    const g=f=>m.body.querySelector(`[data-f="${f}"]`);
    const amount = +g('amount').value;
    if (!amount || amount<=0){ UI.toast('أدخل مبلغاً صحيحاً','warn'); return; }
    const invId = g('inv').value || null;
    try {
      if (invId){
        const inv = openInv.find(i=>i.id===invId);
        if (amount > +inv.remaining_amount){ UI.toast('المبلغ أكبر من المتبقي على الفاتورة','warn'); return; }
      }
      await DB.insert('payments', {
        party_type: partyType, party_id: partyId,
        sale_id: partyType==='customer'? invId : null,
        purchase_id: partyType==='supplier'? invId : null,
        direction: partyType==='customer'? 'in':'out',
        amount, method: g('method').value, notes: g('notes').value.trim()||null,
        created_by: App.user.id
      });
      UI.toast('تم تسجيل الدفعة');
      m.close(); onDone && onDone();
    } catch(e){ UI.toast(e.message,'err'); }
  };
}

async function statement(partyType, party){
  const isCust = partyType==='customer';
  const [invoices, pays, rets] = await Promise.all([
    isCust
      ? DB.list('sales', { select:'*', filters:[['eq','customer_id',party.id],['eq','status','completed']] })
      : DB.list('purchases', { select:'*', filters:[['eq','supplier_id',party.id],['eq','status','approved']] }),
    DB.list('payments', { select:'*', filters:[['eq','party_type',partyType],['eq','party_id',party.id]] }),
    DB.list('returns', { select:'*', filters:[['eq','return_type', isCust?'sale':'purchase']] })
  ]);
  const rows = [
    ...invoices.map(i=>({ d:i.created_at, label:(isCust?'فاتورة بيع ':'فاتورة شراء ')+i.invoice_number, debit:i.total, credit:0 })),
    ...pays.map(p=>({ d:p.created_at, label:'دفعة ' + (p.method==='cash'?'نقداً':'تحويل') + (p.notes? ' — '+p.notes:''), debit:0, credit:p.amount }))
  ].sort((a,b)=> a.d.localeCompare(b.d));
  let bal = 0;
  const body = rows.map(r=>{ bal += +r.debit - +r.credit; return { ...r, bal }; });
  UI.modal({ title:'كشف حساب — ' + party.name, wide:true, body:`
    ${UI.table([
      { label:'التاريخ', render:r=>UI.fmtDT(r.d) },
      { label:'البيان', render:r=>UI.esc(r.label) },
      { label: isCust?'مدين (مبيعات)':'مدين (مشتريات)', num:true, render:r=> r.debit? UI.fmt(r.debit):'' },
      { label:'دائن (دفعات)', num:true, render:r=> r.credit? UI.fmt(r.credit):'' },
      { label:'الرصيد', num:true, render:r=> UI.fmt(r.bal) }
    ], body, { empty:'لا حركات على الحساب' })}
    <div class="kv" style="margin-top:10px"><span class="k">الرصيد الحالي</span>
      <span class="v" style="color:${bal>0?'var(--danger)':'var(--ok)'}">${UI.fmt(bal)}</span></div>`,
    footer:`<button class="btn btn-outline" data-prn>🖨 طباعة</button><button class="btn btn-outline" data-close>إغلاق</button>` })
    .overlay.addEventListener('click', e=>{
      if (e.target.closest('[data-prn]')){
        UI.printHTML(`<div class="invoice-paper invoice-a4"><h2 class="c">كشف حساب — ${UI.esc(party.name)}</h2>
          <table><thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>
          ${body.map(r=>`<tr><td>${UI.fmtDT(r.d)}</td><td>${UI.esc(r.label)}</td><td>${r.debit||''}</td><td>${r.credit||''}</td><td>${r.bal.toFixed(2)}</td></tr>`).join('')}
          </tbody></table><div class="tot">الرصيد: ${UI.fmt(bal)}</div></div>`);
      }
    });
}

window.Pages.customers = async function(el){
  let customers = await DB.list('customers', { order:'name', asc:true });
  // attach balances
  const sales = await DB.list('sales', { select:'customer_id,remaining_amount,status', limit:5000 });
  const bal = {};
  sales.filter(s=>s.status==='completed').forEach(s=>{ bal[s.customer_id]=(bal[s.customer_id]||0)+ +s.remaining_amount; });
  const canManage = App.can('customers.manage');
  const canPay = App.can('payments.create');
  el.innerHTML = `
  <div class="toolbar"><div class="search-box grow"><input id="q" placeholder="بحث بالاسم أو الهاتف..."></div>
  ${canManage? '<button class="btn btn-primary" id="add">＋ إضافة عميل</button>':''}</div>
  <div id="tbl"></div>`;
  function render(rows){
    el.querySelector('#tbl').innerHTML = UI.table([
      { label:'الاسم', render:c=>`<b>${UI.esc(c.name)}</b>${c.phone? `<div class="muted">${UI.esc(c.phone)}</div>`:''}` },
      { label:'العنوان', render:c=>UI.esc(c.address||'-') },
      { label:'الدين المستحق', num:true, render:c=>{ const b=bal[c.id]||0;
          return b>0? `<span class="badge badge-danger">${UI.fmt(b)}</span>` : UI.badge('0','ok'); } },
      { label:'', render:c=>`
        <button class="btn btn-outline btn-sm" data-st="${c.id}">كشف حساب</button>
        <button class="btn btn-outline btn-sm" data-hist="${c.id}">المشتريات</button>
        ${canPay? `<button class="btn btn-primary btn-sm" data-pay="${c.id}">سداد</button>`:''}
        ${canManage? `<button class="btn btn-outline btn-sm" data-edit="${c.id}">تعديل</button>`:''}` }
    ], rows, { empty:'لا يوجد عملاء' });
    el.querySelectorAll('[data-st]').forEach(b=> b.onclick = ()=> statement('customer', customers.find(x=>x.id===b.dataset.st)));
    el.querySelectorAll('[data-pay]').forEach(b=> b.onclick = async ()=>{
      const c = customers.find(x=>x.id===b.dataset.pay);
      const inv = await DB.list('sales', { select:'id,invoice_number,remaining_amount,status',
        filters:[['eq','customer_id',c.id],['eq','status','completed']] });
      recordPayment('customer', c.id, c.name, inv, ()=> window.Pages.customers(el));
    });
    el.querySelectorAll('[data-hist]').forEach(b=> b.onclick = async ()=>{
      const c = customers.find(x=>x.id===b.dataset.hist);
      const rows2 = await DB.list('sales', { select:'*', filters:[['eq','customer_id',c.id]] });
      UI.modal({ title:'سجل مشتريات ' + c.name, wide:true, body: UI.table([
        {label:'الفاتورة', render:s=>UI.esc(s.invoice_number)},
        {label:'الإجمالي', num:true, render:s=>UI.fmt(s.total)},
        {label:'الحالة', render:s=>UI.statusBadge(s.status)},
        {label:'التاريخ', render:s=>UI.fmtDT(s.created_at)}
      ], rows2, { empty:'لا مشتريات' }), footer:'<button class="btn btn-outline" data-close>إغلاق</button>' });
    });
    el.querySelectorAll('[data-edit]').forEach(b=> b.onclick = async ()=>{
      const c = customers.find(x=>x.id===b.dataset.edit);
      const r = await personForm('تعديل عميل', c);
      if (!r) return;
      try { await DB.update('customers', c.id, { name:r.name, phone:r.phone, address:r.address, notes:r.notes });
        UI.toast('تم التعديل'); r.close(); window.Pages.customers(el); }
      catch(e){ UI.toast(e.message,'err'); }
    });
  }
  render(customers);
  el.querySelector('#q').oninput = e=>{
    const v=e.target.value.trim();
    render(customers.filter(c=> !v || c.name.includes(v) || (c.phone||'').includes(v)));
  };
  const addBtn = el.querySelector('#add');
  if (addBtn) addBtn.onclick = async ()=>{
    const r = await personForm('إضافة عميل');
    if (!r) return;
    try { await DB.insert('customers', { name:r.name, phone:r.phone, address:r.address, notes:r.notes, created_by: App.user.id });
      UI.toast('تمت الإضافة'); r.close(); window.Pages.customers(el); }
    catch(e){ UI.toast(e.message,'err'); }
  };
};

window.Pages.suppliers = async function(el){
  let suppliers = await DB.list('suppliers', { order:'name', asc:true });
  const purchases = await DB.list('purchases', { select:'supplier_id,remaining_amount,status', limit:5000 });
  const bal = {};
  purchases.filter(p=>p.status==='approved').forEach(p=>{ bal[p.supplier_id]=(bal[p.supplier_id]||0)+ +p.remaining_amount; });
  const canManage = App.can('suppliers.manage');
  const canPay = App.can('payments.create');
  el.innerHTML = `
  <div class="toolbar"><div class="search-box grow"><input id="q" placeholder="بحث بالاسم أو الهاتف..."></div>
  ${canManage? '<button class="btn btn-primary" id="add">＋ إضافة مورد</button>':''}</div>
  <div id="tbl"></div>`;
  function render(rows){
    el.querySelector('#tbl').innerHTML = UI.table([
      { label:'الاسم', render:s=>`<b>${UI.esc(s.name)}</b>${s.company? `<div class="muted">${UI.esc(s.company)}</div>`:''}` },
      { label:'الهاتف', render:s=>UI.esc(s.phone||'-') },
      { label:'المستحق له', num:true, render:s=>{ const b=bal[s.id]||0;
          return b>0? `<span class="badge badge-danger">${UI.fmt(b)}</span>` : UI.badge('0','ok'); } },
      { label:'', render:s=>`
        <button class="btn btn-outline btn-sm" data-st="${s.id}">كشف حساب</button>
        ${canPay? `<button class="btn btn-primary btn-sm" data-pay="${s.id}">دفع</button>`:''}
        ${canManage? `<button class="btn btn-outline btn-sm" data-edit="${s.id}">تعديل</button>`:''}` }
    ], rows, { empty:'لا يوجد موردون' });
    el.querySelectorAll('[data-st]').forEach(b=> b.onclick = ()=> statement('supplier', suppliers.find(x=>x.id===b.dataset.st)));
    el.querySelectorAll('[data-pay]').forEach(b=> b.onclick = async ()=>{
      const s = suppliers.find(x=>x.id===b.dataset.pay);
      const inv = await DB.list('purchases', { select:'id,invoice_number,remaining_amount,status',
        filters:[['eq','supplier_id',s.id],['eq','status','approved']] });
      recordPayment('supplier', s.id, s.name, inv, ()=> window.Pages.suppliers(el));
    });
    el.querySelectorAll('[data-edit]').forEach(b=> b.onclick = async ()=>{
      const s = suppliers.find(x=>x.id===b.dataset.edit);
      const r = await personForm('تعديل مورد', s);
      if (!r) return;
      try { await DB.update('suppliers', s.id, { name:r.name, phone:r.phone, address:r.address, notes:r.notes });
        UI.toast('تم التعديل'); r.close(); window.Pages.suppliers(el); }
      catch(e){ UI.toast(e.message,'err'); }
    });
  }
  render(suppliers);
  el.querySelector('#q').oninput = e=>{
    const v=e.target.value.trim();
    render(suppliers.filter(s=> !v || s.name.includes(v) || (s.phone||'').includes(v)));
  };
  const addBtn = el.querySelector('#add');
  if (addBtn) addBtn.onclick = async ()=>{
    const r = await personForm('إضافة مورد');
    if (!r) return;
    try { await DB.insert('suppliers', { name:r.name, phone:r.phone, address:r.address, notes:r.notes, created_by: App.user.id });
      UI.toast('تمت الإضافة'); r.close(); window.Pages.suppliers(el); }
    catch(e){ UI.toast(e.message,'err'); }
  };
};
})();
