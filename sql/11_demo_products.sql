-- SMART MARKET - 11: demo products (بيانات تجريبية واضحة يمكن حذفها)
insert into public.products (name, barcode, item_number, category_id, unit_id, purchase_price, sale_price, quantity, min_quantity, expiry_date, manufacturer)
select 'أرز بسمتي 5 كجم (تجريبي)', '620000000001', 'ITM-001', c.id, u.id, 18000, 22000, 40, 5, current_date + 400, 'تجريبي'
from public.categories c, public.units u where c.name='مواد غذائية' and u.name='كيس'
on conflict (barcode) do nothing;

insert into public.products (name, barcode, item_number, category_id, unit_id, purchase_price, sale_price, quantity, min_quantity, expiry_date, manufacturer)
select 'سكر 1 كجم (تجريبي)', '620000000002', 'ITM-002', c.id, u.id, 900, 1100, 100, 20, current_date + 700, 'تجريبي'
from public.categories c, public.units u where c.name='مواد غذائية' and u.name='كجم'
on conflict (barcode) do nothing;

insert into public.products (name, barcode, item_number, category_id, unit_id, purchase_price, sale_price, quantity, min_quantity, expiry_date, manufacturer)
select 'زيت طبخ 1.8 لتر (تجريبي)', '620000000003', 'ITM-003', c.id, u.id, 4500, 5200, 30, 6, current_date + 500, 'تجريبي'
from public.categories c, public.units u where c.name='مواد غذائية' and u.name='علبة'
on conflict (barcode) do nothing;

insert into public.products (name, barcode, item_number, category_id, unit_id, purchase_price, sale_price, quantity, min_quantity, expiry_date, manufacturer)
select 'شاي ليبتون 100 كيس (تجريبي)', '620000000004', 'ITM-004', c.id, u.id, 2800, 3400, 25, 5, current_date + 600, 'تجريبي'
from public.categories c, public.units u where c.name='مشروبات' and u.name='علبة'
on conflict (barcode) do nothing;

insert into public.products (name, barcode, item_number, category_id, unit_id, purchase_price, sale_price, quantity, min_quantity, expiry_date, manufacturer)
select 'حليب مجفف 400 جم (تجريبي)', '620000000005', 'ITM-005', c.id, u.id, 5200, 6000, 3, 5, current_date + 25, 'تجريبي'
from public.categories c, public.units u where c.name='ألبان وأجبان' and u.name='علبة'
on conflict (barcode) do nothing;

insert into public.products (name, barcode, item_number, category_id, unit_id, purchase_price, sale_price, quantity, min_quantity, expiry_date, manufacturer)
select 'منظف غسيل 1 كجم (تجريبي)', '620000000006', 'ITM-006', c.id, u.id, 1900, 2400, 50, 8, null, 'تجريبي'
from public.categories c, public.units u where c.name='منظفات' and u.name='كيس'
on conflict (barcode) do nothing;

insert into public.products (name, barcode, item_number, category_id, unit_id, purchase_price, sale_price, quantity, min_quantity, expiry_date, manufacturer)
select 'مياه معدنية 600 مل (تجريبي)', '620000000007', 'ITM-007', c.id, u.id, 200, 300, 200, 48, current_date + 300, 'تجريبي'
from public.categories c, public.units u where c.name='مشروبات' and u.name='حبة'
on conflict (barcode) do nothing;

insert into public.products (name, barcode, item_number, category_id, unit_id, purchase_price, sale_price, quantity, min_quantity, expiry_date, manufacturer)
select 'بسكويت أولكر (تجريبي)', '620000000008', 'ITM-008', c.id, u.id, 150, 250, 8, 12, current_date + 20, 'تجريبي'
from public.categories c, public.units u where c.name='حلويات' and u.name='حبة'
on conflict (barcode) do nothing;
