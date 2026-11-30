// SMART MARKET - app.js: router, auth gate, layout (loads last)
(function(){
const NAV = [
  { hash:'dashboard', label:'الرئيسية', ico:'🏠', perm:'dashboard.view' },
  { hash:'pos', label:'نقطة البيع', ico:'🛒', perm:'pos.use' },
  { hash:'sales', label:'فواتير البيع', ico:'🧾', perm:'sales.view' },
  { hash:'products', label:'المنتجات', ico:'📦', perm:'products.view' },
  { hash:'categories', label:'التصنيفات', ico:'🗂️', perm:'products.view' },
  { hash:'inventory', label:'المخزون والجرد', ico:'🏬', perm:'inventory.view' },
  { hash:'purchases', label:'المشتريات', ico:'📥', perm:'purchases.view' },
  { hash:'returns', label:'المرتجعات', ico:'↩️', perm:'returns.view' },
  { hash:'customers', label:'العملاء', ico:'👥', perm:'customers.view' },
  { hash:'suppliers', label:'الموردون', ico:'🚚', perm:'suppliers.view' },
  { hash:'cashbox', label:'الصندوق والحسابات', ico:'💵', perm:'finance.view' },
  { hash:'expenses', label:'المصروفات', ico:'💸', perm:'finance.view' },
  { hash:'reports', label:'التقارير والإحصائيات', ico:'📈', perm:'reports.view' },
  { hash:'employees', label:'الموظفون والصلاحيات', ico:'🧑‍💼', perm:'employees.manage' },
  { hash:'settings', label:'الإعدادات', ico:'⚙️', perm:'settings.manage' }
];
const TITLES = Object.fromEntries(NAV.map(n=>[n.hash, n.label]));

window.App = {
  user:null, perms:new Set(), settings:{},
  can(p){ return this.perms.has(p); },

  async boot(){
    try {
      const sess = await Promise.race([
        DB.getSession(),
        new Promise((_,rej)=> setTimeout(()=> rej(new Error('انتهت مهلة الاتصال')), 12000))
      ]);
      if (!sess){ this.renderLogin(); return; }
      const prof = await DB.myProfile();
      if (!prof){ await DB.signOut(); this.renderLogin('الحساب غير مفعّل أو بلا ملف موظف'); return; }
      this.user = prof;
      this.perms = await DB.myPermissions();
      try { this.settings = await DB.getSettings(); window.APP_SETTINGS = this.settings; } catch(e){}
      this.renderLayout();
      this.route();
    } catch(e){
      console.error('boot', e);
      this.renderLogin('تعذر الاتصال بالخادم. تحقق من الإنترنت ثم أعد تحميل الصفحة.');
    }
  },

  renderLogin(err){
    document.documentElement.setAttribute('data-theme', localStorage.getItem('sm_theme')||'light');
    document.getElementById('app').innerHTML = `
    <div class="login-page"><div class="login-card">
      <div class="login-logo">S</div>
      <h1>SMART MARKET</h1>
      <div class="sub">نظام إدارة السوبر ماركت</div>
      <div class="login-err" id="login-err"></div>
      <form id="login-form">
        <div class="field"><label>اسم المستخدم</label><input id="lg-user" autocomplete="username" required></div>
        <div class="field"><label>كلمة المرور</label><input id="lg-pass" type="password" autocomplete="current-password" required></div>
        <button class="btn btn-primary btn-lg btn-block" type="submit">تسجيل الدخول</button>
      </form>
    </div></div>`;
    if (err){ const e=document.getElementById('login-err'); e.textContent=err; e.style.display='block'; }
    document.getElementById('login-form').onsubmit = async (ev)=>{
      ev.preventDefault();
      const btn = ev.target.querySelector('button'); btn.disabled = true; btn.textContent='جارٍ الدخول...';
      try {
        await DB.signIn(document.getElementById('lg-user').value, document.getElementById('lg-pass').value);
        await this.boot();
      } catch(ex){
        const e=document.getElementById('login-err'); e.textContent = ex.message; e.style.display='block';
        btn.disabled=false; btn.textContent='تسجيل الدخول';
      }
    };
  },

  renderLayout(){
    const theme = localStorage.getItem('sm_theme')||'light';
    document.documentElement.setAttribute('data-theme', theme);
    const navItems = NAV.filter(n=>this.can(n.perm)).map(n=>
      `<button class="nav-item" data-nav="${n.hash}"><span class="ico">${n.ico}</span>${n.label}</button>`).join('');
    document.getElementById('app').innerHTML = `
    <div class="layout">
      <aside class="sidebar" id="sidebar">
        <div class="sidebar-brand"><div class="logo-badge">🧺</div>
          <div><div class="name">SMART MARKET</div><div class="sub">سمارت ماركت</div></div>
          <span style="margin-inline-start:auto;background:rgba(255,255,255,.16);color:#fff;border-radius:999px;padding:2px 10px;font-size:11px;white-space:nowrap">لوحة الإدارة</span></div>
        <nav>${navItems}</nav>
        <div class="sidebar-footer">${UI.esc(this.settings.store?.name_ar||'سمارت ماركت')} · الإصدار 1.0</div>
      </aside>
      <div class="main">
        <div class="topbar">
          <button class="icon-btn menu-toggle" id="menu-toggle">☰</button>
          <div class="page-title" id="page-title"></div>
          <div class="spacer"></div>
          <button class="icon-btn" id="theme-toggle" title="الوضع الليلي/النهاري">${theme==='dark'?'☀️':'🌙'}</button>
          <div class="user-chip"><span class="avatar">${UI.esc((this.user.full_name||'م')[0])}</span>
            <span>${UI.esc(this.user.full_name)}<br><span class="muted">${UI.esc(this.user.roles?.name_ar||'')}</span></span></div>
          <button class="icon-btn" id="logout" title="تسجيل الخروج">⎋</button>
        </div>
        <div class="content" id="content"></div>
      </div>
    </div>`;
    document.querySelectorAll('[data-nav]').forEach(b=> b.onclick = ()=>{ location.hash = '#/'+b.dataset.nav; document.getElementById('sidebar').classList.remove('open'); const ov=document.querySelector('.sidebar-overlay'); ov&&ov.remove(); });
    document.getElementById('menu-toggle').onclick = ()=>{
      const sb2 = document.getElementById('sidebar'); sb2.classList.toggle('open');
      if (sb2.classList.contains('open')){
        const ov = document.createElement('div'); ov.className='sidebar-overlay';
        ov.onclick = ()=>{ sb2.classList.remove('open'); ov.remove(); };
        document.querySelector('.layout').appendChild(ov);
      } else { const ov=document.querySelector('.sidebar-overlay'); ov&&ov.remove(); }
    };
    document.getElementById('theme-toggle').onclick = ()=>{
      const cur = document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
      document.documentElement.setAttribute('data-theme', cur);
      localStorage.setItem('sm_theme', cur);
      document.getElementById('theme-toggle').textContent = cur==='dark'?'☀️':'🌙';
    };
    document.getElementById('logout').onclick = async ()=>{ await DB.signOut(); location.hash=''; this.renderLogin(); };
  },

  async route(){
    const hash = (location.hash||'').replace('#/','') || 'dashboard';
    const item = NAV.find(n=>n.hash===hash);
    const allowed = item && this.can(item.perm);
    const target = allowed ? hash : (NAV.find(n=>this.can(n.perm))||{}).hash || 'dashboard';
    document.querySelectorAll('[data-nav]').forEach(b=> b.classList.toggle('active', b.dataset.nav===target));
    document.getElementById('page-title').textContent = TITLES[target]||'';
    const el = document.getElementById('content');
    el.innerHTML = '<div class="empty-state"><div class="boot-spinner" style="border-color:var(--border);border-top-color:var(--green-600)"></div></div>';
    const page = window.Pages && window.Pages[target];
    try {
      if (page) await page(el);
      else el.innerHTML = '<div class="empty-state"><div class="big">🚧</div><div class="t">الصفحة غير متاحة</div></div>';
    } catch(e){
      console.error(e);
      el.innerHTML = `<div class="empty-state"><div class="big">⚠️</div><div class="t">حدث خطأ</div><div class="muted">${UI.esc(e.message)}</div></div>`;
    }
  }
};

window.addEventListener('hashchange', ()=>{ if (App.user) App.route(); });
window.Pages = window.Pages || {};
document.addEventListener('DOMContentLoaded', ()=> App.boot());
})();
