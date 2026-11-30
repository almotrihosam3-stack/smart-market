-- SMART MARKET - 08: business-rule triggers

-- 1) Sale item inserted into a completed sale: check stock, deduct, log movement
create or replace function public.trg_sale_item_deduct()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_sale public.sales%rowtype; v_qty numeric(14,3); v_new numeric(14,3);
begin
  select * into v_sale from public.sales where id = new.sale_id;
  if v_sale.status <> 'completed' then return new; end if;
  select quantity into v_qty from public.products where id = new.product_id for update;
  if v_qty is null then raise exception 'المنتج غير موجود'; end if;
  if v_qty < new.quantity and not public.has_permission('sales.override_stock') then
    raise exception 'الكمية غير متوفرة للمنتج: % (المتوفر %)', new.product_name, v_qty;
  end if;
  update public.products set quantity = quantity - new.quantity, updated_at = now()
  where id = new.product_id returning quantity into v_new;
  insert into public.stock_movements (product_id, type, quantity_change, balance_after, reference_type, reference_id, created_by)
  values (new.product_id, 'sale', -new.quantity, v_new, 'sale', new.sale_id, v_sale.cashier_id);
  return new;
end $$;

drop trigger if exists sale_item_deduct on public.sale_items;
create trigger sale_item_deduct after insert on public.sale_items
for each row execute function public.trg_sale_item_deduct();

-- 2) Sale cancelled: restore stock, require reason + permission (admin/manager)
create or replace function public.trg_sale_cancel()
returns trigger language plpgsql security definer set search_path = public as $$
declare it record; v_new numeric(14,3);
begin
  if new.status = 'cancelled' and old.status = 'completed' then
    if not public.has_permission('sales.cancel') then
      raise exception 'لا تملك صلاحية إلغاء الفواتير';
    end if;
    if new.cancel_reason is null or btrim(new.cancel_reason) = '' then
      raise exception 'يجب تسجيل سبب الإلغاء';
    end if;
    new.cancelled_by := auth.uid();
    new.cancelled_at := now();
    for it in select * from public.sale_items where sale_id = new.id loop
      update public.products set quantity = quantity + it.quantity, updated_at = now()
      where id = it.product_id returning quantity into v_new;
      insert into public.stock_movements (product_id, type, quantity_change, balance_after, reference_type, reference_id, reason, created_by)
      values (it.product_id, 'sale_return', it.quantity, v_new, 'sale_cancel', new.id, new.cancel_reason, auth.uid());
    end loop;
    perform public.log_audit('sale_cancel', 'sales', new.id::text, jsonb_build_object('reason', new.cancel_reason, 'invoice', new.invoice_number));
  end if;
  return new;
end $$;

drop trigger if exists sale_cancel on public.sales;
create trigger sale_cancel before update of status on public.sales
for each row execute function public.trg_sale_cancel();

-- 3) Purchase approved: increase stock once
create or replace function public.trg_purchase_approve()
returns trigger language plpgsql security definer set search_path = public as $$
declare it record; v_new numeric(14,3);
begin
  if new.status = 'approved' and old.status = 'draft' then
    new.approved_by := auth.uid();
    new.approved_at := now();
    for it in select * from public.purchase_items where purchase_id = new.id loop
      update public.products
      set quantity = quantity + it.quantity,
          purchase_price = it.unit_cost,
          updated_at = now()
      where id = it.product_id returning quantity into v_new;
      insert into public.stock_movements (product_id, type, quantity_change, balance_after, reference_type, reference_id, created_by)
      values (it.product_id, 'purchase', it.quantity, v_new, 'purchase', new.id, auth.uid());
    end loop;
    perform public.log_audit('purchase_approve', 'purchases', new.id::text, jsonb_build_object('invoice', new.invoice_number));
  end if;
  if new.status = 'approved' and old.status = 'approved' then
    raise exception 'الفاتورة معتمدة مسبقاً';
  end if;
  return new;
end $$;

drop trigger if exists purchase_approve on public.purchases;
create trigger purchase_approve before update of status on public.purchases
for each row execute function public.trg_purchase_approve();

-- 4) Return items adjust stock by return type
create or replace function public.trg_return_item()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ret public.returns%rowtype; v_new numeric(14,3); v_change numeric(14,3); v_type text;
begin
  select * into v_ret from public.returns where id = new.return_id;
  if v_ret.return_type = 'sale' then
    v_change := new.quantity; v_type := 'sale_return';
  else
    v_change := -new.quantity; v_type := 'purchase_return';
  end if;
  update public.products set quantity = quantity + v_change, updated_at = now()
  where id = new.product_id returning quantity into v_new;
  insert into public.stock_movements (product_id, type, quantity_change, balance_after, reference_type, reference_id, reason, created_by)
  values (new.product_id, v_type, v_change, v_new, 'return', new.return_id, v_ret.reason, v_ret.processed_by);
  return new;
end $$;

drop trigger if exists return_item_adjust on public.return_items;
create trigger return_item_adjust after insert on public.return_items
for each row execute function public.trg_return_item();

-- 5) Inventory adjustment: set exact quantity, log movement
create or replace function public.trg_inventory_adjustment()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_new numeric(14,3);
begin
  update public.products set quantity = new.new_quantity, updated_at = now()
  where id = new.product_id returning quantity into v_new;
  insert into public.stock_movements (product_id, type, quantity_change, balance_after, reference_type, reference_id, reason, created_by)
  values (new.product_id, 'adjustment', new.difference, v_new, 'adjustment', new.id, new.reason, new.created_by);
  perform public.log_audit('inventory_adjustment', 'inventory_adjustments', new.id::text,
    jsonb_build_object('product_id', new.product_id, 'old', new.old_quantity, 'new', new.new_quantity, 'reason', new.reason));
  return new;
end $$;

drop trigger if exists inventory_adjustment_apply on public.inventory_adjustments;
create trigger inventory_adjustment_apply after insert on public.inventory_adjustments
for each row execute function public.trg_inventory_adjustment();

-- 6) Payments sync remaining amounts on invoices
create or replace function public.trg_payment_apply()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.sale_id is not null then
    update public.sales
    set paid_amount = paid_amount + new.amount,
        remaining_amount = greatest(total - (paid_amount + new.amount), 0)
    where id = new.sale_id;
  end if;
  if new.purchase_id is not null then
    update public.purchases
    set paid_amount = paid_amount + new.amount,
        remaining_amount = greatest(total - (paid_amount + new.amount), 0)
    where id = new.purchase_id;
  end if;
  return new;
end $$;

drop trigger if exists payment_apply on public.payments;
create trigger payment_apply after insert on public.payments
for each row execute function public.trg_payment_apply();

-- 7) Audit price changes and invoice cancellation attempts
create or replace function public.trg_audit_product_price()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.sale_price is distinct from old.sale_price or new.purchase_price is distinct from old.purchase_price then
    if not public.has_permission('products.edit_price') then
      raise exception 'لا تملك صلاحية تعديل الأسعار';
    end if;
    perform public.log_audit('price_change', 'products', new.id::text,
      jsonb_build_object('name', new.name, 'old_sale', old.sale_price, 'new_sale', new.sale_price,
                         'old_purchase', old.purchase_price, 'new_purchase', new.purchase_price));
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists audit_product_price on public.products;
create trigger audit_product_price before update on public.products
for each row execute function public.trg_audit_product_price();

-- 8) Block hard deletes on approved financial records
create or replace function public.trg_block_financial_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'sales' and old.status = 'completed' then
    raise exception 'لا يمكن حذف فاتورة معتمدة؛ استخدم الإلغاء الموثق';
  end if;
  if tg_table_name = 'purchases' and old.status = 'approved' then
    raise exception 'لا يمكن حذف فاتورة شراء معتمدة؛ استخدم الإلغاء الموثق';
  end if;
  if tg_table_name = 'payments' then
    raise exception 'لا يمكن حذف سجل مالي؛ سجل حركة عكسية بدلاً منه';
  end if;
  return old;
end $$;

drop trigger if exists block_sales_delete on public.sales;
create trigger block_sales_delete before delete on public.sales
for each row execute function public.trg_block_financial_delete();
drop trigger if exists block_purchases_delete on public.purchases;
create trigger block_purchases_delete before delete on public.purchases
for each row execute function public.trg_block_financial_delete();
drop trigger if exists block_payments_delete on public.payments;
create trigger block_payments_delete before delete on public.payments
for each row execute function public.trg_block_financial_delete();
