-- 0009 · Colores de un mismo producto (variantes)
--
-- Un producto que viene en varios colores se guarda como varias filas de
-- `productos` (cada color conserva su código, existencia y precio, así el
-- importador de inventario sigue igual), unidas así:
--   · el "principal" tiene variante_de = null y su `color`;
--   · cada otro color tiene variante_de = id del principal y su `color`.
-- La tienda muestra una sola tarjeta por grupo con botones de color.

alter table public.productos
  add column if not exists variante_de uuid references public.productos(id) on delete set null,
  add column if not exists color text;

create index if not exists idx_productos_variante_de on public.productos(variante_de);

-- Un producto no puede ser variante de sí mismo.
alter table public.productos drop constraint if exists productos_variante_no_propia;
alter table public.productos
  add constraint productos_variante_no_propia check (variante_de is null or variante_de <> id);
