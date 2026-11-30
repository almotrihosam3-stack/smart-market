// SMART MARKET - pages-reports.js
(function(){
window.Pages = window.Pages || {};

function dateRangeToolbar(onRun, extraDefs){
  const d = document.createElement('div');
  d.className = 'toolbar';
  d.innerHTML = `
    <div class="field" style="margin:0"><label>من</label><input type="date" data-from value="${UI.today().slice(0,8)}01"></div>
    <div class="field" style="margin:0"><label>إلى</label><input type="date" data-to value="${UI.today()}"></div>
    <span data-extra style="display:contents"></span>
    <button class="btn btn-primary" data-run>عرض</button>
    <button class="btn btn-outline" data-xls>⬇ Excel</button>
    <button class="btn btn-outline" data-prn>🖨 طباعة / PDF</button>`;
  if (extraDefs && extraDefs.length){
    const host = d.querySelector('[data-extra]');
    extraDefs.forEach(def=>{
      const sel = document.createElement('select');
      sel.dataset.x = def.key;
      sel.style.cssText = 'padding:8px 10px;border:1px solid var(--border);border-radius:10px;background:var(--card);color:var(--text);max-width:150px';
      sel.innerHTML = `<option value="">${UI.esc(def.label)}: الكل</option>`;
      host.appendChild(sel);
      DB.list(def.table, { select:'id,'+def.field, limit:2000 }).then(rows=>{
        rows.forEach(r=>{ const o=document.createElement('option'); o.value=r.id; o.textContent=r[def.field]; sel.appendChild(o); });
      }).catch(()=>{});
    });
  }
  const extraVals = ()=>{ const e={}; d.querySelectorAll('[data-x]').forEach(x=>{ if (x.value) e[x.dataset.x]=x.value; }); return e; };
  let lastRows = [], lastCols = [], lastTitle = '';
  d.querySelector('[data-run]').onclick = async ()=>{
    const r = await onRun(d.querySelector('[data-from]').value, d.querySelector('[data-to]').value, extraVals());
    lastRows = r.rows; lastCols = r.cols; lastTitle = r.title;
  };
  d.querySelector('[data-xls]').onclick = ()=>{
    if (!lastRows.length){ UI.toast('اعرض التقرير أولاً','warn'); return; }
    UI.exportXLSX(lastRows, lastTitle + '.xlsx', lastTitle.slice(0,28));
  };
  d.querySelector('[data-prn]').onclick = ()=>{
    if (!lastRows.length){ UI.toast('اعرض التقرير أولاً','warn'); return; }
    UI.printHTML(`<div class="invoice-paper invoice-a4"><h2 class="c">${UI.esc(lastTitle)}</h2>
      <div class="c">${d.querySelector('[data-from]').value} — ${d.querySelector('[data-to]').value}</div>
      <table><thead><tr>${lastCols.map(c=>`<th>${UI.esc(c.label)}</th>`).join('')}</tr></thead>
      <tbody>${lastRows.map(r=>`<tr>${lastCols.map(c=>`<td>${c.raw? c.raw(r): UI.esc(r[c.key]??'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
  };
  return d;
}

window.Pages.reports = async function(el){
  el.innerHTML = `
  <div class="pill-tabs" id="tabs">
    <button data-t="sales" class="active">المبيعات</button>
    <button data-t="profits">الأرباح</button>
    <button data-t="purchases">المشتريات</button>
    <button data-t="inventory">المخزون</button>
    <button data-t="debts">الديون</button>
    <button data-t="expenses">المصروفات</button>
    <button data-t="employees">أداء الموظفين</button>
    <button data-t="top">الأكثر مبيعاً</button>
  </div>
  <div id="rep-body"></div>`;
  const body = el.querySelector('#rep-body');
  el.querySelectorAll('#tabs button').forEach(b=> b.onclick = ()=>{
    el.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('active', x===b));
    tabs[b.dataset.t]();
  });

  function mount(title, onRun){
    body.innerHTML = '';
    const bar = dateRangeToolbar(onRun);
    body.appendChild(bar);
    const out = document.createElement('div');
    body.appendChild(out);
    bar.querySelector('[data-run]').click();
    async function runWrap(from, to){ return onRun; }
    return out;
  }

  const tabs = {
    async sales(){
      body.innerHTML = '';
      const out = document.createElement('div');
      const bar = dateRangeToolbar(async (from,to,extra)=>{
        const filters = [['gte','created_at',from+'T00:00:00'],['lte','created_at',to+'T23:59:59'],['eq','status','completed']];
        if (extra && extra.customer) filters.push(['eq','customer_id',extra.customer]);
        if (extra && extra.employee) filters.push(['eq','cashier_id',extra.employee]);
        let rows = await DB.list('sales', { select:'*, customers(name), profiles:cashier_id(full_name), sale_items(product_id)',
          filters, limit:5000 });
        if (extra && extra.product) rows = rows.filter(r=> (r.sale_items||[]).some(i=> i.product_id===extra.product));
        const cols = [
          {label:'الفاتورة', key:'invoice_number'},
          {label:'العميل', key:'customer', raw:r=>r.customers?.name||'نقدي'},
          {label:'الكاشير', key:'cashier', raw:r=>r.profiles?.full_name||'-'},
          {label:'الإجمالي', num:true, key:'total', raw:r=>+r.total},
          {label:'المدفوع', num:true, key:'paid_amount', raw:r=>+r.paid_amount},
          {label:'الدفع', key:'payment_method'},
          {label:'التاريخ', key:'created_at', raw:r=>UI.fmtDT(r.created_at)}
        ];
        const data = rows.map(r=>({ ...r, customer:r.customers?.name||'نقدي', cashier:r.profiles?.full_name||'-' }));
        const total = rows.reduce((s,r)=> s + +r.total, 0);
        out.innerHTML = `<div class="stat-grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">
          <div class="stat-card"><div class="ico">🧾</div><div><div class="lbl">عدد الفواتير</div><div class="val">${rows.length}</div></div></div>
          <div class="stat-card gold"><div class="ico">💰</div><div><div class="lbl">إجمالي المبيعات</div><div class="val">${UI.fmt(total)}</div></div></div></div>` +
          UI.table(cols.map(c=>({...c, render:c.raw? (r=> c.num? UI.fmt(c.raw(r)) : c.raw(r)) : undefined})), data, { empty:'لا مبيعات في الفترة' });
        return { rows: data.map(r=>({ الفاتورة:r.invoice_number, العميل:r.customer, الكاشير:r.cashier, الإجمالي:+r.total, المدفوع:+r.paid_amount, الدفع:r.payment_method, التاريخ:r.created_at })),
          cols:[{label:'الفاتورة',key:'الفاتورة'},{label:'العميل',key:'العميل'},{label:'الكاشير',key:'الكاشير'},{label:'الإجمالي',key:'الإجمالي'},{label:'المدفوع',key:'المدفوع'},{label:'الدفع',key:'الدفع'},{label:'التاريخ',key:'التاريخ'}],
          title:'تقرير المبيعات' };
      }, [
        { key:'customer', label:'العميل', table:'customers', field:'name' },
        { key:'employee', label:'الموظف', table:'profiles', field:'full_name' },
        { key:'product', label:'المنتج', table:'products', field:'name' }
      ]);
      body.appendChild(bar); body.appendChild(out);
      bar.querySelector('[data-run]').click();
    },

    async profits(){
      body.innerHTML = '';
      const out = document.createElement('div');
      const bar = dateRangeToolbar(async (from,to,extra)=>{
        const saleFilters = [['gte','created_at',from+'T00:00:00'],['lte','created_at',to+'T23:59:59'],['eq','status','completed']];
        if (extra && extra.customer) saleFilters.push(['eq','customer_id',extra.customer]);
        if (extra && extra.employee) saleFilters.push(['eq','cashier_id',extra.employee]);
        let [sales, expenses, incomeR] = await Promise.all([
          DB.list('sales', { select:'id,total,discount,created_at,status,sale_items(purchase_price,quantity,total,product_name,product_id)',
            filters:saleFilters, limit:10000 }),
          DB.list('expenses', { select:'amount,expense_date', filters:[['gte','expense_date',from],['lte','expense_date',to]], limit:5000 }),
          DB.list('income', { select:'amount,income_date', filters:[['gte','income_date',from],['lte','income_date',to]], limit:5000 })
        ]);
        if (extra && extra.product){
          sales = sales.filter(r=> (r.sale_items||[]).some(i=> i.product_id===extra.product));
          sales.forEach(r=>{ r.sale_items=(r.sale_items||[]).filter(i=> i.product_id===extra.product); });
        }
        const gross = sales.reduce((p,s)=> p + (s.sale_items||[]).reduce((x,i)=> x + (+i.total - +i.purchase_price*+i.quantity),0) - (+s.discount||0), 0);
        const exp = expenses.reduce((s,e)=> s + +e.amount, 0);
        const inc = incomeR.reduce((s,i)=> s + +i.amount, 0);
        const net = gross - exp + inc;
        out.innerHTML = `<div class="stat-grid" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">
          <div class="stat-card"><div class="ico">🛒</div><div><div class="lbl">مبيعات الفترة</div><div class="val">${UI.fmt(sales.reduce((s,x)=>s+ +x.total,0))}</div></div></div>
          <div class="stat-card"><div class="ico">📈</div><div><div class="lbl">ربح المبيعات</div><div class="val">${UI.fmt(gross)}</div></div></div>
          <div class="stat-card"><div class="ico">💸</div><div><div class="lbl">المصروفات</div><div class="val">${UI.fmt(exp)}</div></div></div>
          <div class="stat-card"><div class="ico">➕</div><div><div class="lbl">إيرادات إضافية</div><div class="val">${UI.fmt(inc)}</div></div></div>
          <div class="stat-card gold"><div class="ico">💵</div><div><div class="lbl">صافي الربح</div><div class="val">${UI.fmt(net)}</div></div></div>
        </div>`;
        return { rows:[{البند:'ربح المبيعات',المبلغ:+gross.toFixed(2)},{البند:'المصروفات',المبلغ:+-exp.toFixed(2)},{البند:'إيرادات إضافية',المبلغ:+inc.toFixed(2)},{البند:'صافي الربح',المبلغ:+net.toFixed(2)}],
          cols:[{label:'البند',key:'البند'},{label:'المبلغ',key:'المبلغ'}], title:'تقرير الأرباح' };
      }, [
        { key:'customer', label:'العميل', table:'customers', field:'name' },
        { key:'employee', label:'الموظف', table:'profiles', field:'full_name' },
        { key:'product', label:'المنتج', table:'products', field:'name' }
      ]);
      body.appendChild(bar); body.appendChild(out);
      bar.querySelector('[data-run]').click();
    },

    async purchases(){
      body.innerHTML = '';
      const out = document.createElement('div');
      const bar = dateRangeToolbar(async (from,to,extra)=>{
        const filters = [['gte','created_at',from+'T00:00:00'],['lte','created_at',to+'T23:59:59']];
        if (extra && extra.supplier) filters.push(['eq','supplier_id',extra.supplier]);
        const rows = await DB.list('purchases', { select:'*, suppliers(name)',
          filters, limit:5000 });
        const data = rows.map(r=>({ ...r, supplier:r.suppliers?.name||'-' }));
        const cols = [
          {label:'الفاتورة', render:r=>UI.esc(r.invoice_number)},
          {label:'المورد', render:r=>UI.esc(r.supplier)},
          {label:'الإجمالي', num:true, render:r=>UI.fmt(r.total)},
          {label:'المدفوع', num:true, render:r=>UI.fmt(r.paid_amount)},
          {label:'الحالة', render:r=>UI.statusBadge(r.status)},
          {label:'التاريخ', render:r=>UI.fmtDT(r.created_at)}
        ];
        const total = rows.filter(r=>r.status==='approved').reduce((s,r)=> s + +r.total, 0);
        out.innerHTML = `<div class="stat-grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">
          <div class="stat-card"><div class="ico">📥</div><div><div class="lbl">الفواتير</div><div class="val">${rows.length}</div></div></div>
          <div class="stat-card gold"><div class="ico">💰</div><div><div class="lbl">إجمالي المعتمد</div><div class="val">${UI.fmt(total)}</div></div></div></div>` +
          UI.table(cols, data, { empty:'لا مشتريات في الفترة' });
        return { rows: data.map(r=>({ الفاتورة:r.invoice_number, المورد:r.supplier, الإجمالي:+r.total, المدفوع:+r.paid_amount, الحالة:r.status, التاريخ:r.created_at })),
          cols:[{label:'الفاتورة',key:'الفاتورة'},{label:'المورد',key:'المورد'},{label:'الإجمالي',key:'الإجمالي'},{label:'المدفوع',key:'المدفوع'},{label:'الحالة',key:'الحالة'},{label:'التاريخ',key:'التاريخ'}],
          _purchases:true,
          title:'تقرير المشتريات' };
      }, [
        { key:'supplier', label:'المورد', table:'suppliers', field:'name' }
      ]);
      body.appendChild(bar); body.appendChild(out);
      bar.querySelector('[data-run]').click();
    },

    async inventory(){
      body.innerHTML = '';
      const out = document.createElement('div');
      const bar = dateRangeToolbar(async ()=>{
        const rows = await DB.list('products', { select:'*, categories(name), units(name)', filters:[['eq','is_active',true]], limit:5000 });
        const value = rows.reduce((s,p)=> s + +p.quantity * +p.purchase_price, 0);
        out.innerHTML = `<div class="stat-grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">
          <div class="stat-card"><div class="ico">📦</div><div><div class="lbl">المنتجات</div><div class="val">${rows.length}</div></div></div>
          <div class="stat-card gold"><div class="ico">🏷</div><div><div class="lbl">قيمة المخزون (شراء)</div><div class="val">${UI.fmt(value)}</div></div></div>
          <div class="stat-card"><div class="ico">⚠️</div><div><div class="lbl">منخفض</div><div class="val">${rows.filter(p=>+p.min_quantity>0&&+p.quantity<=+p.min_quantity).length}</div></div></div></div>` +
          UI.table([
            {label:'المنتج', render:p=>UI.esc(p.name)},
            {label:'التصنيف', render:p=>UI.esc(p.categories?.name||'-')},
            {label:'الكمية', num:true, key:'quantity'},
            {label:'سعر الشراء', num:true, render:p=>UI.fmt(p.purchase_price)},
            {label:'القيمة', num:true, render:p=>UI.fmt(+p.quantity*+p.purchase_price)}
          ], rows, { empty:'لا منتجات' });
        return { rows: rows.map(p=>({ المنتج:p.name, التصنيف:p.categories?.name||'', الكمية:+p.quantity, سعر_الشراء:+p.purchase_price, القيمة:+(+p.quantity*+p.purchase_price).toFixed(2) })),
          cols:[{label:'المنتج',key:'المنتج'},{label:'التصنيف',key:'التصنيف'},{label:'الكمية',key:'الكمية'},{label:'سعر الشراء',key:'سعر_الشراء'},{label:'القيمة',key:'القيمة'}],
          title:'تقرير المخزون' };
      });
      bar.querySelector('[data-from]').style.display='none';
      bar.querySelector('[data-to]').style.display='none';
      body.appendChild(bar); body.appendChild(out);
      bar.querySelector('[data-run]').click();
    },

    async debts(){
      body.innerHTML = '';
      const out = document.createElement('div');
      const bar = dateRangeToolbar(async ()=>{
        const [sales, purchases, customers, suppliers] = await Promise.all([
          DB.list('sales', { select:'customer_id,remaining_amount,status', filters:[['eq','status','completed']], limit:10000 }),
          DB.list('purchases', { select:'supplier_id,remaining_amount,status', filters:[['eq','status','approved']], limit:10000 }),
          DB.list('customers', { select:'id,name,phone', limit:5000 }),
          DB.list('suppliers', { select:'id,name,phone', limit:5000 })
        ]);
        const cb = {}, sb2 = {};
        sales.forEach(s=>{ cb[s.customer_id]=(cb[s.customer_id]||0)+ +s.remaining_amount; });
        purchases.forEach(p=>{ sb2[p.supplier_id]=(sb2[p.supplier_id]||0)+ +p.remaining_amount; });
        const rows = [
          ...customers.filter(c=> (cb[c.id]||0) > 0).map(c=>({ الطرف:c.name, النوع:'عميل (لنا)', الهاتف:c.phone||'', الرصيد:+cb[c.id].toFixed(2) })),
          ...suppliers.filter(s=> (sb2[s.id]||0) > 0).map(s=>({ الطرف:s.name, النوع:'مورد (علينا)', الهاتف:s.phone||'', الرصيد:+sb2[s.id].toFixed(2) }))
        ];
        const cols = [
          {label:'الطرف', render:r=>UI.esc(r.الطرف)},
          {label:'النوع', render:r=> r.النوع.startsWith('عميل')? UI.badge(r.النوع,'info'):UI.badge(r.النوع,'warn')},
          {label:'الهاتف', render:r=>UI.esc(r.الهاتف||'-')},
          {label:'الرصيد', num:true, render:r=>`<b>${UI.fmt(r.الرصيد)}</b>`}
        ];
        out.innerHTML = UI.table(cols, rows, { empty:'لا ديون مسجلة' });
        return { rows, cols:[{label:'الطرف',key:'الطرف'},{label:'النوع',key:'النوع'},{label:'الهاتف',key:'الهاتف'},{label:'الرصيد',key:'الرصيد'}], title:'تقرير الديون' };
      });
      bar.querySelector('[data-from]').style.display='none';
      bar.querySelector('[data-to]').style.display='none';
      body.appendChild(bar); body.appendChild(out);
      bar.querySelector('[data-run]').click();
    },

    async expenses(){
      body.innerHTML = '';
      const out = document.createElement('div');
      const bar = dateRangeToolbar(async (from,to,extra)=>{
        const filters = [['gte','expense_date',from],['lte','expense_date',to]];
        if (extra && extra.employee) filters.push(['eq','created_by',extra.employee]);
        const rows = await DB.list('expenses', { select:'*, profiles(full_name)',
          filters, limit:5000 });
        const total = rows.reduce((s,e)=> s + +e.amount, 0);
        out.innerHTML = `<div class="stat-grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">
          <div class="stat-card"><div class="ico">💸</div><div><div class="lbl">إجمالي المصروفات</div><div class="val">${UI.fmt(total)}</div></div></div></div>` +
          UI.table([
            {label:'التاريخ', render:e=>UI.fmtDate(e.expense_date)},
            {label:'التصنيف', render:e=>UI.esc(e.category)},
            {label:'البيان', render:e=>UI.esc(e.description||'-')},
            {label:'المبلغ', num:true, render:e=>UI.fmt(e.amount)},
            {label:'الموظف', render:e=>UI.esc(e.profiles?.full_name||'-')}
          ], rows, { empty:'لا مصروفات في الفترة' });
        return { rows: rows.map(e=>({ التاريخ:e.expense_date, التصنيف:e.category, البيان:e.description||'', المبلغ:+e.amount, الموظف:e.profiles?.full_name||'' })),
          cols:[{label:'التاريخ',key:'التاريخ'},{label:'التصنيف',key:'التصنيف'},{label:'البيان',key:'البيان'},{label:'المبلغ',key:'المبلغ'},{label:'الموظف',key:'الموظف'}],
          title:'تقرير المصروفات' };
      }, [
        { key:'employee', label:'الموظف', table:'profiles', field:'full_name' }
      ]);
      body.appendChild(bar); body.appendChild(out);
      bar.querySelector('[data-run]').click();
    },

    async employees(){
      body.innerHTML = '';
      const out = document.createElement('div');
      const bar = dateRangeToolbar(async (from,to)=>{
        const sales = await DB.list('sales', { select:'cashier_id,total,status,created_at, profiles:cashier_id(full_name)',
          filters:[['gte','created_at',from+'T00:00:00'],['lte','created_at',to+'T23:59:59'],['eq','status','completed']], limit:10000 });
        const agg = {};
        sales.forEach(s=>{
          const k = s.cashier_id;
          agg[k] = agg[k] || { الموظف: s.profiles?.full_name||'-', عدد_الفواتير:0, إجمالي_المبيعات:0 };
          agg[k].عدد_الفواتير++; agg[k].إجمالي_المبيعات += +s.total;
        });
        const rows = Object.values(agg).map(r=>({ ...r, إجمالي_المبيعات:+r.إجمالي_المبيعات.toFixed(2) }));
        out.innerHTML = UI.table([
          {label:'الموظف', render:r=>UI.esc(r.الموظف)},
          {label:'عدد الفواتير', num:true, key:'عدد_الفواتير'},
          {label:'إجمالي المبيعات', num:true, render:r=>UI.fmt(r.إجمالي_المبيعات)}
        ], rows, { empty:'لا مبيعات في الفترة' });
        return { rows, cols:[{label:'الموظف',key:'الموظف'},{label:'عدد الفواتير',key:'عدد_الفواتير'},{label:'إجمالي المبيعات',key:'إجمالي_المبيعات'}], title:'تقرير أداء الموظفين' };
      });
      body.appendChild(bar); body.appendChild(out);
      bar.querySelector('[data-run]').click();
    },

    async top(){
      body.innerHTML = '';
      const out = document.createElement('div');
      const bar = dateRangeToolbar(async (from,to)=>{
        const sales = await DB.list('sales', { select:'id,created_at,status',
          filters:[['gte','created_at',from+'T00:00:00'],['lte','created_at',to+'T23:59:59'],['eq','status','completed']], limit:10000 });
        const ids = new Set(sales.map(s=>s.id));
        const items = await DB.list('sale_items', { select:'product_name,quantity,total,sale_id', limit:30000 });
        const agg = {};
        items.filter(i=> ids.has(i.sale_id)).forEach(i=>{
          agg[i.product_name] = agg[i.product_name] || { المنتج:i.product_name, الكمية:0, الإجمالي:0 };
          agg[i.product_name].الكمية += +i.quantity; agg[i.product_name].الإجمالي += +i.total;
        });
        const rows = Object.values(agg).sort((a,b)=> b.الكمية - a.الكمية).slice(0,50)
          .map(r=>({ ...r, الإجمالي:+r.الإجمالي.toFixed(2) }));
        out.innerHTML = UI.table([
          {label:'#', render:(r)=> rows.indexOf(r)+1},
          {label:'المنتج', render:r=>UI.esc(r.المنتج)},
          {label:'الكمية المباعة', num:true, key:'الكمية'},
          {label:'إجمالي المبيعات', num:true, render:r=>UI.fmt(r.الإجمالي)}
        ], rows, { empty:'لا مبيعات في الفترة' });
        return { rows, cols:[{label:'المنتج',key:'المنتج'},{label:'الكمية',key:'الكمية'},{label:'الإجمالي',key:'الإجمالي'}], title:'تقرير الأكثر مبيعاً' };
      });
      body.appendChild(bar); body.appendChild(out);
      bar.querySelector('[data-run]').click();
    }
  };
  tabs.sales();
};
})();
