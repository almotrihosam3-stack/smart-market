// SMART MARKET - pages-finance.js: expenses + income
(function(){
window.Pages = window.Pages || {};

const EXP_CATS = ['رواتب','إيجار','كهرباء','ماء','نقل','صيانة','اتصالات','أخرى'];

async function financeTab(el, initial){

  const canManage = App.can('finance.manage');
  el.innerHTML = `
  <div class="pill-tabs" id="tabs">
    <button data-t="expenses" class="active">المصروفات</button>
    <button data-t="income">الإيرادات الإضافية</button>
    <button data-t="payments">المدفوعات</button>
    <button data-t="net">صافي الربح</button>
  </div>
  <div id="fin-body"></div>`;
  const body = el.querySelector('#fin-body');
  const tabs = { expenses, income, payments, net };
  el.querySelectorAll('#tabs button').forEach(b=> b.onclick = ()=>{
    el.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('active', x===b));
    tabs[b.dataset.t]();
  });

  async function expenses(){
    const list = await DB.list('expenses', { select:'*, profiles(full_name)', limit:500 });
    body.innerHTML = `
    <div class="toolbar">${canManage? '<button class="btn btn-primary" id="add-exp">＋ تسجيل مصروف</button>':''}</div>
    <div id="t"></div>`;
    body.querySelector('#t').innerHTML = UI.table([
      { label:'التاريخ', render:e=>UI.fmtDate(e.expense_date) },
      { label:'التصنيف', render:e=>UI.badge(e.category,'muted') },
      { label:'البيان', render:e=>UI.esc(e.description||'-') },
      { label:'المبلغ', num:true, render:e=>`<span style="color:var(--danger);font-weight:700">${UI.fmt(e.amount)}</span>` },
      { label:'الموظف', render:e=>UI.esc(e.profiles?.full_name||'-') }
    ], list, { empty:'لا مصروفات مسجلة' });
    const b = body.querySelector('#add-exp');
    if (b) b.onclick = async ()=>{
      const m = UI.modal({ title:'تسجيل مصروف', body:`
        <div class="field"><label>التصنيف *</label><select data-f="cat">${EXP_CATS.map(c=>`<option>${c}</option>`).join('')}</select></div>
        <div class="field"><label>المبلغ *</label><input data-f="amount" type="number" min="0.01" step="any"></div>
        <div class="field"><label>التاريخ</label><input data-f="date" type="date" value="${UI.today()}"></div>
        <div class="field"><label>البيان</label><input data-f="desc"></div>`,
        footer:`<button class="btn btn-primary" data-save>حفظ</button><button class="btn btn-outline" data-close>إلغاء</button>` });
      m.overlay.querySelector('[data-save]').onclick = async ()=>{
        const g=f=>m.body.querySelector(`[data-f="${f}"]`);
        const amount = +g('amount').value;
        if (!amount || amount<=0){ UI.toast('أدخل مبلغاً صحيحاً','warn'); return; }
        try {
          await DB.insert('expenses', { category:g('cat').value, amount,
            expense_date: g('date').value || UI.today(), description:g('desc').value.trim()||null, created_by: App.user.id });
          UI.toast('تم التسجيل'); m.close(); expenses();
        } catch(e){ UI.toast(e.message,'err'); }
      };
    };
  }

  async function income(){
    const list = await DB.list('income', { select:'*, profiles(full_name)', limit:500 });
    body.innerHTML = `
    <div class="toolbar">${canManage? '<button class="btn btn-primary" id="add-inc">＋ تسجيل إيراد</button>':''}</div>
    <div id="t"></div>`;
    body.querySelector('#t').innerHTML = UI.table([
      { label:'التاريخ', render:i=>UI.fmtDate(i.income_date) },
      { label:'المصدر', render:i=>UI.esc(i.source) },
      { label:'البيان', render:i=>UI.esc(i.description||'-') },
      { label:'المبلغ', num:true, render:i=>`<span style="color:var(--ok);font-weight:700">${UI.fmt(i.amount)}</span>` },
      { label:'الموظف', render:i=>UI.esc(i.profiles?.full_name||'-') }
    ], list, { empty:'لا إيرادات مسجلة' });
    const b = body.querySelector('#add-inc');
    if (b) b.onclick = async ()=>{
      const m = UI.modal({ title:'تسجيل إيراد إضافي', body:`
        <div class="field"><label>المصدر *</label><input data-f="source" placeholder="مثال: بيع كراتين، عمولة..."></div>
        <div class="field"><label>المبلغ *</label><input data-f="amount" type="number" min="0.01" step="any"></div>
        <div class="field"><label>التاريخ</label><input data-f="date" type="date" value="${UI.today()}"></div>
        <div class="field"><label>البيان</label><input data-f="desc"></div>`,
        footer:`<button class="btn btn-primary" data-save>حفظ</button><button class="btn btn-outline" data-close>إلغاء</button>` });
      m.overlay.querySelector('[data-save]').onclick = async ()=>{
        const g=f=>m.body.querySelector(`[data-f="${f}"]`);
        const amount = +g('amount').value;
        if (!g('source').value.trim()){ UI.toast('المصدر مطلوب','warn'); return; }
        if (!amount || amount<=0){ UI.toast('أدخل مبلغاً صحيحاً','warn'); return; }
        try {
          await DB.insert('income', { source:g('source').value.trim(), amount,
            income_date: g('date').value || UI.today(), description:g('desc').value.trim()||null, created_by: App.user.id });
          UI.toast('تم التسجيل'); m.close(); income();
        } catch(e){ UI.toast(e.message,'err'); }
      };
    };
  }

  async function payments(){
    const [list, customers, suppliers] = await Promise.all([
      DB.list('payments', { select:'*, profiles(full_name)', limit:1000 }),
      DB.list('customers', { select:'id,name', limit:10000 }),
      DB.list('suppliers', { select:'id,name', limit:10000 })
    ]);
    const cMap = Object.fromEntries(customers.map(c=>[c.id,c.name]));
    const sMap = Object.fromEntries(suppliers.map(s=>[s.id,s.name]));
    body.innerHTML = '<div id="t"></div>';
    body.querySelector('#t').innerHTML = UI.table([
      { label:'التاريخ', render:p=>UI.fmtDate((p.created_at||'').slice(0,10)) },
      { label:'الطرف', render:p=>`${p.party_type==='customer'?'عميل':'مورد'}: ${UI.esc((p.party_type==='customer'?cMap[p.party_id]:sMap[p.party_id])||'-')}` },
      { label:'النوع', render:p=>p.direction==='in'? UI.badge('سداد (قبض)','ok') : UI.badge('دفع (صرف)','warn') },
      { label:'الطريقة', render:p=>p.method==='cash'?'نقدي':'تحويل' },
      { label:'المبلغ', num:true, render:p=>`<span style="color:${p.direction==='in'?'var(--ok)':'var(--danger)'};font-weight:700">${UI.fmt(p.amount)}</span>` },
      { label:'ملاحظات', render:p=>UI.esc(p.notes||'-') },
      { label:'الموظف', render:p=>UI.esc(p.profiles?.full_name||'-') }
    ], list, { empty:'لا مدفوعات مسجلة' });
  }

  async function net(){
    body.innerHTML = '<div class="empty-state"><div class="boot-spinner"></div></div>';
    const monthStart = UI.today().slice(0,8)+'01';
    const [sales, expenses, incomeR] = await Promise.all([
      DB.list('sales', { select:'id,total,discount,status,created_at,sale_items(purchase_price,quantity,total)', limit:10000 }),
      DB.list('expenses', { select:'amount,expense_date', limit:5000 }),
      DB.list('income', { select:'amount,income_date', limit:5000 })
    ]);
    const done = sales.filter(s=> s.status==='completed' && (s.created_at||'').slice(0,10) >= monthStart);
    const gross = done.reduce((p,s)=> p + (s.sale_items||[]).reduce((x,i)=> x + (+i.total - +i.purchase_price*+i.quantity), 0) - (+s.discount||0), 0);
    const exp = expenses.filter(e=> e.expense_date >= monthStart).reduce((s,e)=> s + +e.amount, 0);
    const inc = incomeR.filter(i=> i.income_date >= monthStart).reduce((s,i)=> s + +i.amount, 0);
    const netV = gross - exp + inc;
    body.innerHTML = `
    <div class="stat-grid" style="max-width:900px">
      <div class="stat-card"><div class="ico">📈</div><div><div class="lbl">إجمالي ربح المبيعات (الشهر)</div><div class="val">${UI.fmt(gross)}</div></div></div>
      <div class="stat-card"><div class="ico">💸</div><div><div class="lbl">مصروفات الشهر</div><div class="val">${UI.fmt(exp)}</div></div></div>
      <div class="stat-card"><div class="ico">➕</div><div><div class="lbl">إيرادات إضافية (الشهر)</div><div class="val">${UI.fmt(inc)}</div></div></div>
      <div class="stat-card gold"><div class="ico">💵</div><div><div class="lbl">صافي الربح (الشهر)</div><div class="val">${UI.fmt(netV)}</div><div class="sub">ربح المبيعات − المصروفات + الإيرادات</div></div></div>
    </div>`;
  }
  (tabs[initial] || expenses)();
}
window.Pages.finance = async function(el){ financeTab(el); };
window.Pages.cashbox = async function(el){ financeTab(el, 'payments'); };
window.Pages.expenses = async function(el){ financeTab(el, 'expenses'); };
})();
