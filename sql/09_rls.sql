-- SMART MARKET - 09: Row Level Security
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.user_permissions enable row level security;
alter table public.categories enable row level security;
alter table public.units enable row level security;
alter table public.suppliers enable row level security;
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.cash_registers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.income enable row level security;
alter table public.stock_movements enable row level security;
alter table public.inventory_adjustments enable row level security;
alter table public.returns enable row level security;
alter table public.return_items enable row level security;
alter table public.settings enable row level security;
alter table public.audit_logs enable row level security;

-- reference data: readable by any signed-in staff
create policy roles_read on public.roles for select to authenticated using (true);
create policy permissions_read on public.permissions for select to authenticated using (true);
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy user_permissions_read on public.user_permissions for select to authenticated using (true);
create policy categories_read on public.categories for select to authenticated using (true);
create policy units_read on public.units for select to authenticated using (true);

create policy roles_admin on public.roles for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy permissions_admin on public.permissions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy role_permissions_admin on public.role_permissions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy profiles_admin_write on public.profiles for all to authenticated using (public.is_admin() or id = auth.uid()) with check (public.is_admin() or id = auth.uid());
create policy user_permissions_admin on public.user_permissions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- catalog
create policy categories_write on public.categories for all to authenticated using (public.has_permission('products.manage')) with check (public.has_permission('products.manage'));
create policy units_write on public.units for all to authenticated using (public.has_permission('products.manage')) with check (public.has_permission('products.manage'));

create policy suppliers_read on public.suppliers for select to authenticated using (public.has_permission('suppliers.view'));
create policy suppliers_write on public.suppliers for all to authenticated using (public.has_permission('suppliers.manage')) with check (public.has_permission('suppliers.manage'));

create policy customers_read on public.customers for select to authenticated using (public.has_permission('customers.view'));
create policy customers_write on public.customers for all to authenticated using (public.has_permission('customers.manage')) with check (public.has_permission('customers.manage'));

create policy products_read on public.products for select to authenticated using (public.has_permission('products.view'));
create policy products_insert on public.products for insert to authenticated with check (public.has_permission('products.manage'));
create policy products_update on public.products for update to authenticated using (public.has_permission('products.manage')) with check (public.has_permission('products.manage'));
create policy products_delete on public.products for delete to authenticated using (public.has_permission('products.manage'));

-- sales
create policy sales_read on public.sales for select to authenticated using (public.has_permission('sales.view'));
create policy sales_insert on public.sales for insert to authenticated with check (public.has_permission('sales.create') and cashier_id = auth.uid());
create policy sales_update on public.sales for update to authenticated using (public.has_permission('sales.cancel') or public.has_permission('payments.create')) with check (true);
create policy sales_delete_none on public.sales for delete to authenticated using (false);

create policy sale_items_read on public.sale_items for select to authenticated using (public.has_permission('sales.view'));
create policy sale_items_insert on public.sale_items for insert to authenticated with check (public.has_permission('sales.create'));

-- purchases
create policy purchases_read on public.purchases for select to authenticated using (public.has_permission('purchases.view'));
create policy purchases_insert on public.purchases for insert to authenticated with check (public.has_permission('purchases.manage') and created_by = auth.uid());
create policy purchases_update on public.purchases for update to authenticated using (public.has_permission('purchases.manage') or public.has_permission('payments.create')) with check (true);
create policy purchases_delete_draft on public.purchases for delete to authenticated using (public.has_permission('purchases.manage') and status = 'draft');

create policy purchase_items_read on public.purchase_items for select to authenticated using (public.has_permission('purchases.view'));
create policy purchase_items_write on public.purchase_items for all to authenticated using (public.has_permission('purchases.manage')) with check (public.has_permission('purchases.manage'));

-- finance
create policy payments_read on public.payments for select to authenticated using (public.has_permission('payments.view'));
create policy payments_insert on public.payments for insert to authenticated with check (public.has_permission('payments.create') and created_by = auth.uid());
create policy payments_update_none on public.payments for update to authenticated using (false);
create policy payments_delete_none on public.payments for delete to authenticated using (false);

create policy expenses_read on public.expenses for select to authenticated using (public.has_permission('finance.view'));
create policy expenses_write on public.expenses for all to authenticated using (public.has_permission('finance.manage')) with check (public.has_permission('finance.manage'));
create policy income_read on public.income for select to authenticated using (public.has_permission('finance.view'));
create policy income_write on public.income for all to authenticated using (public.has_permission('finance.manage')) with check (public.has_permission('finance.manage'));

-- inventory
create policy stock_mov_read on public.stock_movements for select to authenticated using (public.has_permission('inventory.view'));
create policy stock_mov_insert on public.stock_movements for insert to authenticated with check (true);

create policy inv_adj_read on public.inventory_adjustments for select to authenticated using (public.has_permission('inventory.view'));
create policy inv_adj_insert on public.inventory_adjustments for insert to authenticated with check (public.has_permission('inventory.adjust') and created_by = auth.uid());

create policy returns_read on public.returns for select to authenticated using (public.has_permission('returns.view'));
create policy returns_insert on public.returns for insert to authenticated with check (public.has_permission('returns.create') and processed_by = auth.uid());
create policy return_items_read on public.return_items for select to authenticated using (public.has_permission('returns.view'));
create policy return_items_insert on public.return_items for insert to authenticated with check (public.has_permission('returns.create'));

create policy registers_read on public.cash_registers for select to authenticated using (true);
create policy registers_write on public.cash_registers for all to authenticated using (public.has_permission('register.manage')) with check (public.has_permission('register.manage'));

-- settings + audit
create policy settings_read on public.settings for select to authenticated using (true);
create policy settings_write on public.settings for all to authenticated using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));
create policy audit_read on public.audit_logs for select to authenticated using (public.has_permission('audit.view'));
create policy audit_insert on public.audit_logs for insert to authenticated with check (true);

-- storage: product images
create policy product_images_read on storage.objects for select to public using (bucket_id = 'product-images');
create policy product_images_write on storage.objects for insert to authenticated
with check (bucket_id = 'product-images' and public.has_permission('products.manage'));
create policy product_images_update on storage.objects for update to authenticated
using (bucket_id = 'product-images' and public.has_permission('products.manage'));
create policy product_images_delete on storage.objects for delete to authenticated
using (bucket_id = 'product-images' and public.has_permission('products.manage'));
