// SMART MARKET - pages-dashboard.js
(function(){
window.Pages = window.Pages || {};

window.Pages.dashboard = async function(el){
  const today = UI.today();
  const monthStart = today.slice(0,8) + '01';

  const [salesAll, purchases, products, expenses] = await Promise.all([
    DB.list('sales', { select:'id,invoice_number,total,subtotal,discount,tax_amount,paid_amount,remaining_amount,status,payment_method,created_at,cashier_id,sale_items(purchase_price,quantity,total)', limit:5000 }),
    DB.list('purchases', { select:'id,total,remaining_amount,status', limit:5000 }),
    DB.list('products', { select:'id,name,quantity,min_quantity,expiry_date,is_active,sale_price,purchase_price', filters:[['eq','is_active',true]], limit:5000 }),
    DB.list('expenses', { select:'amount,expense_date', limit:5000 })
  ]);
  const done = salesAll.filter(s=>s.status==='completed');
  const todaySales = done.filter(s=> (s.created_at||'').slice(0,10) === today);
  const monthSales = done.filter(s=> (s.created_at||'').slice(0,10) >= monthStart);
  const sum = a => a.reduce((s,x)=> s + +x.total, 0);
  const saleProfit = s => (s.sale_items||[]).reduce((p,i)=> p + ((+i.total) - (+i.purchase_price)*(+i.quantity)), 0) - (+s.discount||0) ;
  const monthProfit = monthSales.reduce((p,s)=> p + saleProfit(s), 0);
  const monthExpenses = expenses.filter(e=> e.expense_date >= monthStart).reduce((s,e)=> s + +e.amount, 0);
  const netProfit = monthProfit - monthExpenses;

  const approvedPurchases = purchases.filter(p=>p.status==='approved');
  const customerDebt = done.reduce((s,x)=> s + +x.remaining_amount, 0);
  const supplierDebt = approvedPurchases.reduce((s,x)=> s + +x.remaining_amount, 0);
  const lowStock = products.filter(p=> +p.min_quantity > 0 && +p.quantity <= +p.min_quantity);
  const expiryDays = +(window.APP_SETTINGS?.alerts?.expiry_days || 30);
  const soon = new Date(Date.now() + expiryDays*86400000).toISOString().slice(0,10);
  const expiring = products.filter(p=> p.expiry_date && p.expiry_date <= soon);

  // top products (by qty sold)
  const saleItems = await DB.list('sale_items', { select:'product_id,product_name,quantity,total,sale_id', limit:20000 });
  const doneIds = new Set(done.map(s=>s.id));
  const agg = {};
  saleItems.filter(i=>doneIds.has(i.sale_id)).forEach(i=>{
    agg[i.product_name] = agg[i.product_name] || { name:i.product_name, qty:0, total:0 };
    agg[i.product_name].qty += +i.quantity; agg[i.product_name].total += +i.total;
  });
  const top = Object.values(agg).sort((a,b)=>b.qty-a.qty).slice(0,7);

  const latest = [...done].sort((a,b)=> (b.created_at>'')? b.created_at.localeCompare(a.created_at):0).slice(0,8);

  const stat = (lbl,val,ico,gold,sub)=> `<div class="stat-card${gold?' gold':''}"><div class="ico">${ico}</div>
    <div><div class="lbl">${lbl}</div><div class="val">${val}</div>${sub?`<div class="sub">${sub}</div>`:''}</div></div>`;

  el.innerHTML = `
  ${lowStock.length? `<div class="alert-strip warn">⚠️ ${lowStock.length} منتج منخفض المخزون — راجع صفحة المخزون</div>`:''}
  ${expiring.length? `<div class="alert-strip danger">⏳ ${expiring.length} منتج قارب على انتهاء الصلاحية خلال ${expiryDays} يوماً</div>`:''}
  <div class="stat-grid">
    ${stat('مبيعات اليوم', UI.fmt(sum(todaySales)), '🛒', false, todaySales.length + ' فاتورة')}
    ${stat('مبيعات الشهر', UI.fmt(sum(monthSales)), '📅', false, monthSales.length + ' فاتورة')}
    ${stat('صافي أرباح الشهر', UI.fmt(netProfit), '💵', true, 'بعد المصروفات وتكلفة البضاعة')}
    ${stat('إجمالي المشتريات', UI.fmt(sum(approvedPurchases)), '📥', false, approvedPurchases.length + ' فاتورة')}
    ${stat('عدد المنتجات', products.length, '📦')}
    ${stat('منخفضة المخزون', lowStock.length, '⚠️', false, 'منتج')}
    ${stat('عدد الفواتير', done.length, '🧾')}
    ${stat('ديون العملاء', UI.fmt(customerDebt), '👥', false, 'مستحقة لنا')}
    ${stat('مستحقات الموردين', UI.fmt(supplierDebt), '🚚', false, 'مستحقة علينا')}
  </div>
  <div class="grid-2-1">
    <div class="card card-pad"><div class="card-title"><span class="gold-dot"></span>المبيعات آخر 14 يوماً</div>
      <div class="chart-box"><canvas id="sales-chart"></canvas></div></div>
    <div class="card card-pad"><div class="card-title"><span class="gold-dot"></span>الأكثر مبيعاً</div>
      ${top.length? top.map((t,i)=>`<div class="kv"><span class="k">${i+1}. ${UI.esc(t.name)}</span><span class="v">${t.qty}</span></div>`).join('') : '<div class="muted">لا مبيعات بعد</div>'}
    </div>
  </div>
  <div style="height:14px"></div>
  <div class="card card-pad"><div class="card-title"><span class="gold-dot"></span>آخر الفواتير</div>
    ${UI.table([
      {label:'رقم الفاتورة', render:s=>UI.esc(s.invoice_number||s.id.slice(0,8))},
      {label:'الإجمالي', num:true, render:s=>UI.fmt(s.total)},
      {label:'المدفوع', num:true, render:s=>UI.fmt(s.paid_amount)},
      {label:'المتبقي', num:true, render:s=>UI.fmt(s.remaining_amount)},
      {label:'الدفع', render:s=>UI.payBadge(s.payment_method)},
      {label:'التاريخ', render:s=>UI.fmtDT(s.created_at)}
    ], latest, { empty:'لا توجد فواتير بعد' })}
  </div>`;

  // chart
  const days = [], totals = [], profits = [];
  for (let i=13;i>=0;i--){
    const d = new Date(Date.now()-i*86400000).toISOString().slice(0,10);
    days.push(d.slice(5));
    const ds = done.filter(s=> (s.created_at||'').slice(0,10)===d);
    totals.push(ds.reduce((s,x)=>s+ +x.total,0));
    profits.push(ds.reduce((p,s)=>p+saleProfit(s),0));
  }
  await SM_loadLib('chart');
  new Chart(document.getElementById('sales-chart'), {
    type:'line',
    data:{ labels:days, datasets:[
      { label:'المبيعات', data:totals, borderColor:'#1a6b3c', backgroundColor:'rgba(26,107,60,.12)', fill:true, tension:.35 },
      { label:'الربح', data:profits, borderColor:'#d4af37', backgroundColor:'rgba(212,175,55,.08)', fill:true, tension:.35 }
    ]},
    options:{ responsive:true, maintainAspectRatio:false, plugins:{ legend:{ labels:{ font:{ family:'Tajawal' } } } } }
  });
};
})();
