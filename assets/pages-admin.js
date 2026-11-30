// SMART MARKET - pages-admin.js: employees, permissions, settings
(function(){
window.Pages = window.Pages || {};

window.Pages.employees = async function(el){
  const [profiles, roles, perms] = await Promise.all([
    DB.list('profiles', { select:'*, roles(name,name_ar)', order:'created_at', limit:500 }),
    DB.list('roles', {}),
    DB.list('permissions', {})
  ]);
  const isAdmin = App.can('employees.manage');
  el.innerHTML = `
  <div class="toolbar">${isAdmin? '<button class="btn btn-primary" id="add">＋ إضافة موظف</button>':''}</div>
  <div id="tbl"></div>`;
  el.querySelector('#tbl').innerHTML = UI.table([
    { label:'الموظف', render:p=>`<b>${UI.esc(p.full_name)}</b><div class="muted">@${UI.esc(p.username)}</div>` },
    { label:'الدور', render:p=>UI.badge(p.roles?.name_ar||'-', p.roles?.name==='admin'?'gold':'info') },
    { label:'الحالة', render:p=> p.is_active? UI.badge('نشط','ok') : UI.badge('موقوف','danger') },
    { label:'', render:p=> isAdmin? `
      <button class="btn btn-outline btn-sm" data-perms="${p.id}">الصلاحيات</button>
      <button class="btn btn-outline btn-sm" data-role="${p.id}">تغيير الدور</button>
      <button class="btn ${p.is_active?'btn-danger-outline':'btn-primary'} btn-sm" data-toggle="${p.id}">${p.is_active?'إيقاف':'تفعيل'}</button>`:'' }
  ], profiles, { empty:'لا موظفون' });

  el.querySelectorAll('[data-toggle]').forEach(b=> b.onclick = async ()=>{
    const p = profiles.find(x=>x.id===b.dataset.toggle);
    if (p.id === App.user.id){ UI.toast('لا يمكنك إيقاف حسابك','warn'); return; }
    try { await DB.update('profiles', p.id, { is_active: !p.is_active }); UI.toast('تم'); window.Pages.employees(el); }
    catch(e){ UI.toast(e.message,'err'); }
  });
  el.querySelectorAll('[data-role]').forEach(b=> b.onclick = async ()=>{
    const p = profiles.find(x=>x.id===b.dataset.role);
    const m = UI.modal({ title:'تغيير دور ' + p.full_name, body:`
      <div class="field"><label>الدور</label><select data-f="role">
        ${roles.map(r=>`<option value="${r.id}" ${p.role_id===r.id?'selected':''}>${UI.esc(r.name_ar)}</option>`).join('')}</select></div>`,
      footer:`<button class="btn btn-primary" data-save>حفظ</button><button class="btn btn-outline" data-close>إلغاء</button>` });
    m.overlay.querySelector('[data-save]').onclick = async ()=>{
      try { await DB.update('profiles', p.id, { role_id: m.body.querySelector('[data-f=role]').value });
        UI.toast('تم تغيير الدور'); m.close(); window.Pages.employees(el); }
      catch(e){ UI.toast(e.message,'err'); }
    };
  });
  el.querySelectorAll('[data-perms]').forEach(b=> b.onclick = async ()=>{
    const p = profiles.find(x=>x.id===b.dataset.perms);
    const overrides = await DB.list('user_permissions', { filters:[['eq','user_id',p.id]], limit:200 });
    const ovMap = {};
    overrides.forEach(o=> ovMap[o.permission_id] = o.allowed);
    const groups = {};
    perms.forEach(pm=>{ (groups[pm.group_ar] = groups[pm.group_ar]||[]).push(pm); });
    const rolePerms = await DB.list('role_permissions', { select:'permission_id', filters:[['eq','role_id',p.role_id]], limit:200 });
    const roleSet = new Set(rolePerms.map(r=>r.permission_id));
    const m = UI.modal({ title:'صلاحيات ' + p.full_name, wide:true, body:`
      <div class="muted" style="margin-bottom:10px">المحدد = مسموح. الافتراضي حسب الدور (${UI.esc(p.roles?.name_ar||'')}); التغيير هنا يخصص الصلاحية لهذا الموظف فقط.</div>
      ${Object.entries(groups).map(([g, list])=>`
        <div class="card-title" style="margin-top:8px"><span class="gold-dot"></span>${UI.esc(g)}</div>
        ${list.map(pm=>{
          const effective = pm.id in ovMap? ovMap[pm.id] : roleSet.has(pm.id);
          return `<label style="display:inline-flex;align-items:center;gap:6px;margin:4px 10px 4px 0;font-size:13px">
            <input type="checkbox" data-perm="${pm.id}" ${effective?'checked':''}> ${UI.esc(pm.name_ar)}</label>`;
        }).join('')}`).join('')}`,
      footer:`<button class="btn btn-primary" data-save>حفظ الصلاحيات</button><button class="btn btn-outline" data-close>إلغاء</button>` });
    m.overlay.querySelector('[data-save]').onclick = async ()=>{
      try {
        for (const pm of perms){
          const checked = m.body.querySelector(`[data-perm="${pm.id}"]`).checked;
          const base = roleSet.has(pm.id);
          if (checked === base){
            await sb.from('user_permissions').delete().eq('user_id', p.id).eq('permission_id', pm.id);
          } else {
            await sb.from('user_permissions').upsert({ user_id:p.id, permission_id:pm.id, allowed:checked });
          }
        }
        UI.toast('حُفظت الصلاحيات'); m.close();
      } catch(e){ UI.toast(e.message,'err'); }
    };
  });
  const addBtn = el.querySelector('#add');
  if (addBtn) addBtn.onclick = ()=>{
    const m = UI.modal({ title:'إضافة موظف', body:`
      <div class="field"><label>الاسم الكامل *</label><input data-f="name"></div>
      <div class="field"><label>اسم المستخدم (للدخول) *</label><input data-f="username" dir="ltr"></div>
      <div class="field"><label>كلمة المرور *</label><input data-f="password" dir="ltr" type="password"><span class="hint">8 أحرف على الأقل، شاركها مع الموظف مباشرة</span></div>
      <div class="field"><label>الدور</label><select data-f="role">
        ${roles.filter(r=>r.name!=='admin').map(r=>`<option value="${r.id}">${UI.esc(r.name_ar)}</option>`).join('')}
        ${roles.filter(r=>r.name==='admin').map(r=>`<option value="${r.id}">${UI.esc(r.name_ar)}</option>`).join('')}</select></div>`,
      footer:`<button class="btn btn-primary" data-save>إنشاء الحساب</button><button class="btn btn-outline" data-close>إلغاء</button>` });
    m.overlay.querySelector('[data-save]').onclick = async ()=>{
      const g=f=>m.body.querySelector(`[data-f="${f}"]`);
      const name=g('name').value.trim(), username=g('username').value.trim(), password=g('password').value;
      if (!name || !username){ UI.toast('الاسم واسم المستخدم مطلوبان','warn'); return; }
      if (!/^[a-zA-Z0-9_.-]+$/.test(username)){ UI.toast('اسم المستخدم: أحرف إنجليزية وأرقام فقط','warn'); return; }
      if (password.length < 8){ UI.toast('كلمة المرور 8 أحرف على الأقل','warn'); return; }
      const btn = m.overlay.querySelector('[data-save]'); btn.disabled = true;
      try {
        const { data: { session } } = await sb.auth.getSession();
        const res = await fetch(window.SM_CONFIG.SUPABASE_URL + '/functions/v1/admin-users', {
          method:'POST',
          headers:{ 'Content-Type':'application/json', 'Authorization':'Bearer ' + session.access_token },
          body: JSON.stringify({ action:'create', name, username, password, role_id: g('role').value })
        });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error || 'فشل إنشاء الحساب');
        UI.toast('أُنشئ حساب ' + username);
        m.close(); window.Pages.employees(el);
      } catch(e){ UI.toast(e.message,'err'); btn.disabled=false; }
    };
  };
};

window.Pages.settings = async function(el){
  const s = await DB.getSettings(); window.APP_SETTINGS = s;
  const store = s.store||{}, cur = s.currency||{}, tax = s.tax||{}, inv = s.invoice||{}, alerts = s.alerts||{};
  el.innerHTML = `
  <div class="grid-2">
    <div class="card card-pad">
      <div class="card-title"><span class="gold-dot"></span>هوية المتجر</div>
      <div class="field"><label>اسم المتجر (عربي)</label><input id="st-name-ar" value="${UI.esc(store.name_ar||'')}"></div>
      <div class="field"><label>اسم المتجر (إنجليزي)</label><input id="st-name" value="${UI.esc(store.name||'')}"></div>
      <div class="field"><label>الهاتف</label><input id="st-phone" value="${UI.esc(store.phone||'')}"></div>
      <div class="field"><label>العنوان</label><input id="st-address" value="${UI.esc(store.address||'')}"></div>
      <div class="field"><label>رابط الشعار</label><input id="st-logo" dir="ltr" value="${UI.esc(store.logo_url||'')}"></div>
      <button class="btn btn-primary" id="save-store">حفظ</button>
    </div>
    <div class="card card-pad">
      <div class="card-title"><span class="gold-dot"></span>العملة والضريبة والفواتير</div>
      <div class="field"><label>رمز العملة</label><input id="st-cur" value="${UI.esc(cur.symbol||'ر.ي')}"></div>
      <div class="field"><label><input type="checkbox" id="st-tax-on" ${tax.enabled?'checked':''}> تفعيل الضريبة على المبيعات</label></div>
      <div class="field"><label>نسبة الضريبة %</label><input id="st-tax-rate" type="number" min="0" step="any" value="${tax.rate||0}"></div>
      <div class="field"><label>ورق الطباعة الافتراضي</label><select id="st-paper">
        <option value="80mm" ${inv.paper!=='a4'?'selected':''}>حراري 80mm</option>
        <option value="a4" ${inv.paper==='a4'?'selected':''}>A4</option></select></div>
      <div class="field"><label>تذييل الفاتورة</label><input id="st-footer" value="${UI.esc(inv.footer||'')}"></div>
      <div class="field"><label>تنبيه الصلاحية قبل (يوم)</label><input id="st-expdays" type="number" min="1" value="${alerts.expiry_days||30}"></div>
      <button class="btn btn-primary" id="save-sys">حفظ</button>
    </div>
  </div>
  <div style="height:14px"></div>
  <div class="card card-pad">
    <div class="card-title"><span class="gold-dot"></span>النسخ الاحتياطي واستعادة البيانات</div>
    <div class="toolbar">
      <button class="btn btn-outline" id="backup">⬇ تنزيل نسخة احتياطية (JSON)</button>
      <button class="btn btn-outline" id="restore">⬆ استعادة من نسخة</button>
      <span class="muted">الاستعادة تضيف البيانات ولا تحذف الموجود.</span>
    </div>
  </div>
  <div style="height:14px"></div>
  <div class="card card-pad">
    <div class="card-title"><span class="gold-dot"></span>سجل التدقيق</div>
    <div id="audit-box"></div>
  </div>`;

  el.querySelector('#save-store').onclick = async ()=>{
    try {
      await DB.saveSetting('store', { name: el.querySelector('#st-name').value.trim()||'SMART MARKET',
        name_ar: el.querySelector('#st-name-ar').value.trim()||'سمارت ماركت',
        phone: el.querySelector('#st-phone').value.trim(), address: el.querySelector('#st-address').value.trim(),
        logo_url: el.querySelector('#st-logo').value.trim() });
      UI.toast('تم الحفظ');
    } catch(e){ UI.toast(e.message,'err'); }
  };
  el.querySelector('#save-sys').onclick = async ()=>{
    try {
      await DB.saveSetting('currency', { code:'YER', symbol: el.querySelector('#st-cur').value.trim()||'ر.ي', name_ar:'ريال يمني' });
      await DB.saveSetting('tax', { enabled: el.querySelector('#st-tax-on').checked, rate:+el.querySelector('#st-tax-rate').value||0 });
      await DB.saveSetting('invoice', { footer: el.querySelector('#st-footer').value.trim(), show_logo:true, paper: el.querySelector('#st-paper').value });
      await DB.saveSetting('alerts', { expiry_days:+el.querySelector('#st-expdays').value||30, low_stock:true });
      App.settings = await DB.getSettings(); window.APP_SETTINGS = App.settings;
      UI.toast('تم الحفظ');
    } catch(e){ UI.toast(e.message,'err'); }
  };
  el.querySelector('#backup').onclick = async ()=>{
    try {
      const tables = ['categories','units','suppliers','customers','products','sales','sale_items','purchases','purchase_items','payments','expenses','income','inventory_adjustments','returns','return_items','settings'];
      const dump = {};
      for (const t of tables) dump[t] = await DB.list(t, { limit: 50000 });
      const blob = new Blob([JSON.stringify({ app:'SMART MARKET', date:new Date().toISOString(), data:dump }, null, 1)], { type:'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'smart-market-backup-' + UI.today() + '.json';
      a.click();
      UI.toast('تم تنزيل النسخة الاحتياطية');
    } catch(e){ UI.toast(e.message,'err'); }
  };
  el.querySelector('#restore').onclick = ()=>{
    const inp = document.createElement('input'); inp.type='file'; inp.accept='.json';
    inp.onchange = async ()=>{
      const f = inp.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (!j.data) throw new Error('ملف غير صالح');
        let ok = 0, fail = 0;
        for (const [table, rows] of Object.entries(j.data)){
          if (!Array.isArray(rows) || !rows.length) continue;
          const { error } = await sb.from(table).upsert(rows);
          if (error) fail++; else ok++;
        }
        UI.toast(`استُعيدت ${ok} جداول${fail? '، فشل '+fail : ''}`);
      } catch(e){ UI.toast('فشلت الاستعادة: ' + e.message, 'err'); }
    };
    inp.click();
  };
  // audit log
  if (App.can('audit.view')){
    const logs = await DB.list('audit_logs', { select:'*, profiles(full_name,username)', limit:100 });
    el.querySelector('#audit-box').innerHTML = UI.table([
      { label:'التاريخ', render:l=>UI.fmtDT(l.created_at) },
      { label:'الموظف', render:l=>UI.esc(l.profiles?.full_name||'-') },
      { label:'العملية', render:l=>UI.esc(l.action) },
      { label:'الجدول', render:l=>UI.esc(l.table_name||'-') },
      { label:'التفاصيل', render:l=>`<span class="muted" dir="ltr">${UI.esc(JSON.stringify(l.details||{}))}</span>` }
    ], logs, { empty:'لا سجلات' });
  } else {
    el.querySelector('#audit-box').innerHTML = '<div class="muted">عرض السجل للمدير فقط.</div>';
  }
};
})();
