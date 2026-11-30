"use client";

import { useState } from "react";
import type { Producto, VarianteColor } from "@/types/db";
import { money, descuentoLabel } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import { tonoColor } from "@/lib/colores";
import MediaImagen from "@/components/MediaImagen";
import AgregarButton from "@/components/AgregarButton";
import { WhatsAppIcon } from "@/components/icons";

// Con más colores que esto, la tarjeta usa una lista desplegable en vez de botones.
const MAX_BOTONES = 8;

/**
 * Tarjeta de producto (usada en inicio, catálogo, categoría y promociones).
 * Si el producto viene en varios colores, muestra un botón por color: al
 * elegir uno cambian la foto, el precio y lo que se agrega al carrito.
 */
export default function ProductCard({
  p,
  mostrarPrecios = true,
}: {
  p: Producto & { variantes?: VarianteColor[]; opcion?: string };
  mostrarPrecios?: boolean;
}) {
  const variantes = p.variantes ?? [];
  // Tamaños: arranca en el más pequeño. Colores: en el que coincidió con la lista/búsqueda.
  const [selId, setSelId] = useState(
    p.opcion !== "Tamaño" && variantes.some((v) => v.id === p.id) ? p.id : variantes[0]?.id
  );
  const sel = variantes.find((v) => v.id === selId);
  // Bolitas de color solo si todos los colores se pueden pintar; si no, botones con texto.
  const opcion = p.opcion ?? "Color"; // "Color" o "Tamaño"
  const todosConTono = opcion === "Color" && variantes.every((v) => tonoColor(v.color));

  // Lo que se muestra: el color elegido o, si no hay colores, el producto.
  const actual = sel ?? {
    id: p.id,
    nombre: p.nombre,
    precio: p.precio,
    precio_anterior: p.precio_anterior,
    imagen_url: p.imagen_url,
  };
  // Si un color no tiene foto, usamos la del producto para no dejar el hueco.
  const imagen = actual.imagen_url ?? p.imagen_url;

  const rebaja = descuentoLabel(actual.precio, actual.precio_anterior);
  const tieneRebaja = rebaja !== null && mostrarPrecios;

  return (
    <div className="bg-white border border-line rounded-[15px] overflow-hidden flex flex-col transition-[transform,box-shadow] duration-[350ms] hover:-translate-y-[5px] hover:shadow-[0_18px_40px_-22px_rgba(20,30,45,.32)]">
      <div className="relative aspect-square bg-surface overflow-hidden">
        <MediaImagen
          key={imagen ?? "sin-foto"}
          src={imagen}
          alt={actual.nombre}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
        />
        <div className="absolute top-3 left-3 flex flex-col gap-1.5 items-start">
          {tieneRebaja && (
            <span className="tnum bg-accent text-white text-[11.5px] font-bold tracking-[.02em] px-[11px] py-[5px] rounded-[7px] shadow-[0_3px_9px_-2px_rgba(192,17,17,.45)]">
              {rebaja}
            </span>
          )}
          {p.es_nuevo && (
            <span className="bg-dark text-white text-[11px] font-bold tracking-[.09em] px-[11px] py-[5px] rounded-[7px] shadow-[0_3px_9px_-3px_rgba(0,0,0,.4)]">
              NUEVO
            </span>
          )}
        </div>
      </div>

      <div className="p-[18px] pt-[18px] flex flex-col gap-2 flex-1">
        {mostrarPrecios && (
          <div className="flex items-baseline gap-[9px]">
            {tieneRebaja ? (
              <>
                <span className="tnum text-[19px] font-extrabold text-accent tracking-[-.02em]">
                  {money(actual.precio)}
                </span>
                <span className="tnum text-[13.5px] text-[#a2aab2] line-through">
                  {money(actual.precio_anterior!)}
                </span>
              </>
            ) : (
              <span className="tnum text-[19px] font-extrabold text-brand-ink tracking-[-.02em]">
                {money(actual.precio)}
              </span>
            )}
          </div>
        )}

        <h3 className="m-0 text-[15.5px] font-bold tracking-[-.01em] leading-[1.25]">
          {p.nombre}
        </h3>
        {p.descripcion && (
          <p className="m-0 text-[15px] text-muted leading-[1.45] flex-1">{p.descripcion}</p>
        )}

        {variantes.length > 0 &&
          (variantes.length > MAX_BOTONES ? (
            // Muchos colores (p. ej. pinturas): lista desplegable.
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`color-${p.id}`} className="text-[13px] text-muted">
                {opcion} ({variantes.length} disponibles)
              </label>
              <select
                id={`color-${p.id}`}
                value={selId}
                onChange={(e) => setSelId(e.target.value)}
                className="h-10 border border-[#d5dae0] rounded-[10px] px-2.5 text-[14px] font-semibold text-ink bg-white cursor-pointer outline-none focus:border-brand"
              >
                {variantes.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.color}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] text-muted">
                {opcion}: <strong className="font-semibold text-ink">{sel?.color}</strong>
              </span>
              <div role="radiogroup" aria-label={opcion} className="flex flex-wrap gap-1.5">
                {variantes.map((v) => {
                  const tono = todosConTono ? tonoColor(v.color) : null;
                  const activo = v.id === selId;
                  const anillo = activo
                    ? "ring-2 ring-brand ring-offset-2"
                    : "ring-1 ring-[#d5dae0] hover:ring-[#9aa3ad]";
                  return tono ? (
                    <button
                      key={v.id}
                      type="button"
                      role="radio"
                      aria-checked={activo}
                      aria-label={v.color}
                      title={v.color}
                      onClick={() => setSelId(v.id)}
                      className={`w-7 h-7 rounded-full cursor-pointer border-0 p-0 transition-shadow ${anillo}`}
                      style={{
                        background:
                          tono === "transparent"
                            ? "repeating-linear-gradient(45deg,#eef1f4 0 4px,#fff 4px 8px)"
                            : tono,
                      }}
                    />
                  ) : (
                    <button
                      key={v.id}
                      type="button"
                      role="radio"
                      aria-checked={activo}
                      onClick={() => setSelId(v.id)}
                      className={`h-7 px-2.5 rounded-full cursor-pointer border-0 bg-white text-[12.5px] font-semibold text-ink transition-shadow ${anillo}`}
                    >
                      {v.color}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

        <div className="flex gap-2 mt-2">
          <AgregarButton id={actual.id} name={actual.nombre} price={actual.precio} image={imagen} />
          <a
            href={waLink(`Hola DIMEX, me interesa: ${actual.nombre}`)}
            target="_blank"
            rel="noopener noreferrer"
            title="Preguntar por WhatsApp"
            aria-label={`Preguntar por ${actual.nombre} por WhatsApp`}
            className="w-11 h-11 border border-[#e3e6ea] rounded-[10px] flex items-center justify-center text-wa transition-colors hover:border-wa"
          >
            <WhatsAppIcon size={19} />
          </a>
        </div>
      </div>
    </div>
  );
}
