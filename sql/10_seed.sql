-- SMART MARKET - 10: seed data (roles, permissions, defaults, demo data)
insert into public.roles (name, name_ar, description) values
  ('admin', 'مدير النظام', 'صلاحيات كاملة على النظام'),
  ('cashier', 'كاشير', 'نقطة البيع والعملاء والمرتجعات'),
  ('inventory', 'مسؤول المخزون', 'المنتجات والمشتريات والمخزون والموردين'),
  ('accountant', 'محاسب', 'التقارير والمدفوعات والمصروفات')
on conflict (name) do nothing;

insert into public.permissions (code, name_ar, group_ar) values
  ('dashboard.view', 'عرض لوحة التحكم', 'لوحة التحكم'),
  ('products.view', 'عرض المنتجات', 'المنتجات'),
  ('products.manage', 'إدارة المنتجات', 'المنتجات'),
  ('products.edit_price', 'تعديل الأسعار', 'المنتجات'),
  ('products.import_export', 'استيراد وتصدير المنتجات', 'المنتجات'),
  ('pos.use', 'استخدام نقطة البيع', 'المبيعات'),
  ('sales.create', 'إنشاء فاتورة بيع', 'المبيعات'),
  ('sales.view', 'عرض فواتير البيع', 'المبيعات'),
  ('sales.cancel', 'إلغاء فواتير البيع', 'المبيعات'),
  ('sales.override_stock', 'البيع بدون رصيد كافٍ', 'المبيعات'),
  ('purchases.view', 'عرض المشتريات', 'المشتريات'),
  ('purchases.manage', 'إدارة المشتريات واعتمادها', 'المشتريات'),
  ('customers.view', 'عرض العملاء', 'العملاء'),
  ('customers.manage', 'إدارة العملاء', 'العملاء'),
  ('suppliers.view', 'عرض الموردين', 'الموردون'),
  ('suppliers.manage', 'إدارة الموردين', 'الموردون'),
  ('inventory.view', 'عرض المخزون وحركاته', 'المخزون'),
  ('inventory.adjust', 'جرد وتسوية المخزون', 'المخزون'),
  ('returns.view', 'عرض المرتجعات', 'المرتجعات'),
  ('returns.create', 'تسجيل المرتجعات', 'المرتجعات'),
  ('payments.view', 'عرض المدفوعات', 'المالية'),
  ('payments.create', 'تسجيل سداد ومدفوعات', 'المالية'),
  ('finance.view', 'عرض المصروفات والإيرادات', 'المالية'),
  ('finance.manage', 'إدارة المصروفات والإيرادات', 'المالية'),
  ('register.manage', 'إدارة الخزينة', 'المالية'),
  ('reports.view', 'عرض التقارير', 'التقارير'),
  ('reports.export', 'تصدير التقارير', 'التقارير'),
  ('employees.manage', 'إدارة الموظفين والصلاحيات', 'الإعدادات'),
  ('settings.manage', 'إدارة الإعدادات', 'الإعدادات'),
  ('audit.view', 'عرض سجل التدقيق', 'الإعدادات')
on conflict (code) do nothing;

-- role -> permission mapping
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.name = 'admin'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.code in (
  'dashboard.view','products.view','pos.use','sales.create','sales.view',
  'customers.view','customers.manage','returns.view','returns.create','register.manage'
) where r.name = 'cashier'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.code in (
  'dashboard.view','products.view','products.manage','products.import_export',
  'purchases.view','purchases.manage','suppliers.view','suppliers.manage',
  'inventory.view','inventory.adjust','returns.view','returns.create'
) where r.name = 'inventory'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.code in (
  'dashboard.view','reports.view','reports.export','sales.view','purchases.view',
  'payments.view','payments.create','finance.view','finance.manage',
  'customers.view','suppliers.view','inventory.view','audit.view'
) where r.name = 'accountant'
on conflict do nothing;

insert into public.units (name) values ('حبة'), ('علبة'), ('كرتونة'), ('كجم'), ('جرام'), ('لتر'), ('كيس'), ('دستة')
on conflict (name) do nothing;

insert into public.categories (name) values
  ('مواد غذائية'), ('مشروبات'), ('حلويات'), ('منظفات'), ('عناية شخصية'), ('ألبان وأجبان'), ('مخبوزات'), ('متفرقات')
on conflict (name) do nothing;

insert into public.settings (key, value) values
  ('store', '{"name":"SMART MARKET","name_ar":"سمارت ماركت","phone":"","address":"","logo_url":""}'),
  ('currency', '{"code":"YER","symbol":"ر.ي","name_ar":"ريال يمني"}'),
  ('tax', '{"enabled":false,"rate":0}'),
  ('invoice', '{"footer":"شكراً لتسوقكم معنا","show_logo":true,"paper":"80mm"}'),
  ('alerts', '{"expiry_days":30,"low_stock":true}')
on conflict (key) do nothing;

insert into public.cash_registers (name, status, opening_balance) values ('الخزينة الرئيسية', 'closed', 0)
on conflict do nothing;

-- demo data (بيانات تجريبية قابلة للحذف)
insert into public.suppliers (name, phone, company, notes) values
  ('شركة التموين اليمنية (تجريبي)', '770000001', 'شركة التموين اليمنية', 'مورد تجريبي'),
  ('مؤسسة الغذاء الحديث (تجريبي)', '770000002', 'مؤسسة الغذاء الحديث', 'مورد تجريبي')
on conflict do nothing;

insert into public.customers (name, phone, address, notes) values
  ('عميل نقدي', null, null, 'العميل الافتراضي للمبيعات النقدية'),
  ('محمد صالح (تجريبي)', '770000010', 'صنعاء', 'عميل تجريبي')
on conflict do nothing;
