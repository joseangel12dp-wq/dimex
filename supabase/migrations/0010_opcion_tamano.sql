-- 0010 · Qué tipo de opción es la variante: "Color" (por defecto) o "Tamaño".
-- Reusa las columnas de 0009: `color` guarda el texto de la opción
-- (p. ej. "Azul" o "20 x 30 cm") y `opcion` dice cómo llamarla en la tienda.
alter table public.productos
  add column if not exists opcion text;
