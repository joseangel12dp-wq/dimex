import { createPublicClient } from "@/lib/supabase/public";
import type {
  Categoria,
  Configuracion,
  Kit,
  Producto,
  ProductoTienda,
  Promocion,
} from "@/types/db";

/**
 * Capa de lectura de datos (para Server Components: SSR/SSG).
 * Todas usan el cliente de servidor con la clave `anon`, así que la RLS
 * garantiza que el público solo vea lo que está activo/publicado.
 *
 * Ante un error de Supabase, devuelven un valor seguro (lista vacía o null)
 * y registran el problema, para que la tienda nunca se caiga (§9).
 */

// Los NUMERIC de Postgres pueden llegar como texto; los normalizamos a número.
function normProducto(p: Producto): Producto {
  return {
    ...p,
    precio: Number(p.precio),
    precio_anterior: p.precio_anterior == null ? null : Number(p.precio_anterior),
    // Datos internos del inventario: no salen a la tienda pública (solo el panel los ve).
    codigo: null,
    existencia: 0,
    unidad: null,
  };
}
/**
 * Junta los colores de un mismo producto en una sola tarjeta.
 * Recibe la lista ya filtrada (categoría, búsqueda…) y, para cada grupo de
 * colores que aparezca, trae todos sus colores visibles. La tarjeta queda en
 * el lugar del primer color que apareció en la lista y arranca con ese color.
 */
async function agruparColores(
  supabase: ReturnType<typeof createPublicClient>,
  productos: Producto[]
): Promise<ProductoTienda[]> {
  const raiz = (p: Producto) => p.variante_de ?? p.id;
  const raices = [...new Set(productos.filter((p) => p.color || p.variante_de).map(raiz))];

  const miembros = new Map<string, Producto[]>();
  if (raices.length) {
    const lista = raices.join(",");
    const { data, error } = await supabase
      .from("productos")
      .select("*")
      .eq("activo", true)
      .or(`id.in.(${lista}),variante_de.in.(${lista})`);
    if (error) console.error("agruparColores:", error.message);
    for (const m of (data ?? []).map((x: Producto) => normProducto(x))) {
      const r = raiz(m);
      if (!miembros.has(r)) miembros.set(r, []);
      miembros.get(r)!.push(m);
    }
  }

  const vistos = new Set<string>();
  const out: ProductoTienda[] = [];
  for (const p of productos) {
    const r = raiz(p);
    if (vistos.has(r)) continue;
    vistos.add(r);
    const grupo = miembros.get(r) ?? [p];
    const principal = grupo.find((m) => m.id === r);
    // Nombre del grupo: el del principal (sin color); si está oculto, el del color visible.
    const nombre = principal?.nombre ?? p.nombre;
    const conColor = grupo
      .filter((m) => m.color)
      .sort((a, b) => a.color!.localeCompare(b.color!, "es", { numeric: true }));
    out.push({
      ...p,
      nombre,
      opcion: principal?.opcion ?? p.opcion ?? "Color",
      variantes: conColor.map((m) => ({
        id: m.id,
        color: m.color!,
        nombre: `${nombre} — ${m.color}`,
        precio: m.precio,
        precio_anterior: m.precio_anterior,
        imagen_url: m.imagen_url,
      })),
    });
  }
  return out;
}

function normKit(k: Kit): Kit {
  return { ...k, precio: Number(k.precio) };
}

// ---------------------------------------------------------------------
// Configuración y promociones
// ---------------------------------------------------------------------

export async function getConfiguracion(): Promise<Configuracion | null> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("configuracion")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) {
    console.error("getConfiguracion:", error.message);
    return null;
  }
  return data as Configuracion | null;
}

/** La promoción vigente: activa y con la fecha de hoy dentro de su rango. */
export async function getPromocionActiva(): Promise<Promocion | null> {
  const supabase = createPublicClient();
  const ahora = new Date().toISOString();
  const { data, error } = await supabase
    .from("promociones")
    .select("*")
    .eq("activa", true)
    .lte("inicia_en", ahora)
    .or(`termina_en.is.null,termina_en.gte.${ahora}`)
    .order("inicia_en", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("getPromocionActiva:", error.message);
    return null;
  }
  return data as Promocion | null;
}

/** Una promoción por su slug, con sus productos activos (para /promocion/[slug]). */
export async function getPromocionBySlug(
  slug: string
): Promise<{ promocion: Promocion; productos: ProductoTienda[] } | null> {
  const supabase = createPublicClient();
  const { data: promo, error } = await supabase
    .from("promociones")
    .select("*")
    .eq("slug", slug)
    .eq("activa", true)
    .maybeSingle();
  if (error) {
    console.error("getPromocionBySlug:", error.message);
    return null;
  }
  if (!promo) return null;

  // Productos asociados (solo los activos), en el orden definido.
  const { data: filas, error: e2 } = await supabase
    .from("promocion_productos")
    .select("orden, productos!inner(*)")
    .eq("promocion_id", (promo as Promocion).id)
    .eq("productos.activo", true)
    .order("orden");
  if (e2) {
    console.error("getPromocionBySlug (productos):", e2.message);
    return { promocion: promo as Promocion, productos: [] };
  }

  const productos = (filas ?? []).map((f) => {
    const p = (f as unknown as { productos: Producto }).productos;
    return normProducto(p);
  });
  return { promocion: promo as Promocion, productos: await agruparColores(supabase, productos) };
}

/** Slugs de promociones activas (para rutas estáticas y sitemap). */
export async function getPromocionSlugs(): Promise<{ slug: string }[]> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("promociones")
    .select("slug")
    .eq("activa", true);
  if (error) {
    console.error("getPromocionSlugs:", error.message);
    return [];
  }
  return (data ?? []) as { slug: string }[];
}

// ---------------------------------------------------------------------
// Categorías
// ---------------------------------------------------------------------

export async function getCategorias(): Promise<Categoria[]> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("categorias")
    .select("*")
    .eq("activa", true)
    .order("orden");
  if (error) {
    console.error("getCategorias:", error.message);
    return [];
  }
  return (data ?? []) as Categoria[];
}

export async function getCategoriaBySlug(slug: string): Promise<Categoria | null> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("categorias")
    .select("*")
    .eq("slug", slug)
    .eq("activa", true)
    .maybeSingle();
  if (error) {
    console.error("getCategoriaBySlug:", error.message);
    return null;
  }
  return data as Categoria | null;
}

/** Categorías activas con el número de productos activos en cada una (para los filtros). */
export async function getCategoriasConConteo(): Promise<(Categoria & { count: number })[]> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("categorias")
    .select("*, productos(count)")
    .eq("activa", true)
    .eq("productos.activo", true)
    .is("productos.variante_de", null) // los colores de un producto cuentan como uno
    .order("orden");
  if (error) {
    console.error("getCategoriasConConteo:", error.message);
    return [];
  }
  return (data ?? []).map((row) => {
    const { productos, ...cat } = row as Categoria & { productos: { count: number }[] };
    return { ...cat, count: productos?.[0]?.count ?? 0 };
  });
}

// ---------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------

export type OrdenProductos = "relevancia" | "precio-asc" | "precio-desc" | "nuevos";

const ORDENES: OrdenProductos[] = ["relevancia", "precio-asc", "precio-desc", "nuevos"];

/** Valida el parámetro de orden de la URL; por defecto "relevancia". */
export function parseOrden(v: unknown): OrdenProductos {
  return typeof v === "string" && (ORDENES as string[]).includes(v)
    ? (v as OrdenProductos)
    : "relevancia";
}

export async function getProductos(opts: {
  categoriaSlug?: string;
  destacados?: boolean;
  search?: string;
  orden?: OrdenProductos;
} = {}): Promise<ProductoTienda[]> {
  const supabase = createPublicClient();
  let q = supabase.from("productos").select("*").eq("activo", true);

  if (opts.categoriaSlug) {
    const cat = await getCategoriaBySlug(opts.categoriaSlug);
    if (!cat) return [];
    q = q.eq("categoria_id", cat.id);
  }
  if (opts.destacados) q = q.eq("destacado", true);
  if (opts.search) {
    // Limpiamos caracteres que romperían el filtro `or` de PostgREST.
    const term = opts.search.replace(/[,()%*]/g, " ").trim();
    if (term) q = q.or(`nombre.ilike.%${term}%,descripcion.ilike.%${term}%`);
  }

  switch (opts.orden) {
    case "precio-asc":
      q = q.order("precio", { ascending: true });
      break;
    case "precio-desc":
      q = q.order("precio", { ascending: false });
      break;
    case "nuevos":
      q = q.order("es_nuevo", { ascending: false }).order("created_at", { ascending: false });
      break;
    default:
      q = q.order("destacado", { ascending: false }).order("nombre");
  }

  const { data, error } = await q;
  if (error) {
    console.error("getProductos:", error.message);
    return [];
  }
  return agruparColores(
    supabase,
    (data ?? []).map((p: Producto) => normProducto(p))
  );
}

// ---------------------------------------------------------------------
// Kits (combos)
// ---------------------------------------------------------------------

/** Todos los kits activos, ordenados (para /kits e inicio). */
export async function getKits(): Promise<Kit[]> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("kits")
    .select("*")
    .eq("activo", true)
    .order("orden")
    .order("nombre");
  if (error) {
    console.error("getKits:", error.message);
    return [];
  }
  return (data ?? []).map((k) => normKit(k as Kit));
}

/** Detalle de un kit por su slug (para /kits/[slug]). */
export async function getKitBySlug(slug: string): Promise<Kit | null> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("kits")
    .select("*")
    .eq("slug", slug)
    .eq("activo", true)
    .maybeSingle();
  if (error) {
    console.error("getKitBySlug:", error.message);
    return null;
  }
  return data ? normKit(data as Kit) : null;
}

/** Slugs de kits activos (para generar rutas estáticas). */
export async function getKitSlugs(): Promise<{ slug: string }[]> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("kits")
    .select("slug")
    .eq("activo", true);
  if (error) {
    console.error("getKitSlugs:", error.message);
    return [];
  }
  return (data ?? []) as { slug: string }[];
}
