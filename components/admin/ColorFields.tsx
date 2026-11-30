"use client";

import { useState } from "react";
import Link from "next/link";

export type OpcionPrincipal = { id: string; nombre: string; codigo: string | null };
export type MiembroGrupo = { id: string; nombre: string; color: string | null; activo: boolean };

const inputCls =
  "border border-[#e3e6ea] rounded-[10px] px-[15px] py-3 text-[15px] outline-none focus:border-brand bg-white";
const labelCls = "text-[13px] font-semibold text-[#4a5158]";

/**
 * Campos de "Colores" del formulario de producto:
 *  · el nombre del color de este producto;
 *  · si es otro color de un producto ya existente (el "principal"), cuál.
 * Envía `color` y `variante_de` con el formulario.
 */
export default function ColorFields({
  opcion,
  color,
  varianteDe,
  opciones,
  grupo,
  esPrincipalConColores,
}: {
  opcion: string | null;
  color: string | null;
  varianteDe: string | null;
  opciones: OpcionPrincipal[];
  grupo: MiembroGrupo[];
  esPrincipalConColores: boolean;
}) {
  const [principal, setPrincipal] = useState<string>(varianteDe ?? "");
  const [q, setQ] = useState("");
  const elegido = opciones.find((o) => o.id === principal);
  const term = q.trim().toLowerCase();
  const resultados = term
    ? opciones
        .filter(
          (o) => o.nombre.toLowerCase().includes(term) || (o.codigo ?? "").toLowerCase().includes(term)
        )
        .slice(0, 30)
    : [];

  return (
    <fieldset className="border border-line rounded-xl p-4 flex flex-col gap-4 m-0">
      <legend className="px-1.5 text-[13px] font-bold text-ink">Colores y tamaños</legend>
      <p className="m-0 text-[13px] text-muted-2">
        Si este producto viene en varios colores o tamaños, en la tienda se muestra una sola
        tarjeta para elegir. Cada opción sigue teniendo su propio código, existencia y precio.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="opcion" className={labelCls}>Tipo</label>
          <select
            id="opcion"
            name="opcion"
            defaultValue={opcion === "Tamaño" ? "Tamaño" : "Color"}
            className={`${inputCls} cursor-pointer`}
          >
            <option value="Color">Color</option>
            <option value="Tamaño">Tamaño</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="color" className={labelCls}>Color o tamaño de este producto</label>
          <input
            id="color"
            name="color"
            placeholder="Ej.: Azul · 20 x 30 cm · Carta"
            defaultValue={color ?? ""}
            className={inputCls}
          />
        </div>
      </div>

      <input type="hidden" name="variante_de" value={principal} />

      {esPrincipalConColores ? (
        <p className="m-0 text-[13.5px] text-[#2a2f36]">
          Este es el producto principal del grupo: su nombre es el que se ve en la tienda.
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <span className={labelCls}>¿Es otro color o tamaño de un producto que ya existe?</span>
          {elegido ? (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[14.5px]">
                Sí, de <strong>{elegido.nombre}</strong>
              </span>
              <button
                type="button"
                onClick={() => setPrincipal("")}
                className="border border-line bg-white rounded-lg px-3 py-1.5 text-[13px] font-semibold cursor-pointer"
              >
                Quitar
              </button>
            </div>
          ) : (
            <>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Busca el producto principal por nombre o código…"
                aria-label="Buscar producto principal"
                className={inputCls}
              />
              {resultados.length > 0 && (
                <div className="border border-line rounded-[10px] max-h-[220px] overflow-y-auto bg-white">
                  {resultados.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setPrincipal(o.id);
                        setQ("");
                      }}
                      className="w-full text-left border-0 bg-transparent px-3 py-2 text-[14px] cursor-pointer hover:bg-surface"
                    >
                      {o.nombre}
                      {o.codigo && <span className="text-muted-2"> · {o.codigo}</span>}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {grupo.length > 1 && (
        <div className="flex flex-col gap-1">
          <span className={labelCls}>Opciones de este grupo</span>
          <ul className="m-0 pl-4 text-[14px] flex flex-col gap-0.5">
            {grupo.map((m) => (
              <li key={m.id}>
                <Link href={`/admin/productos/${m.id}`} className="text-brand">
                  {m.color ?? "(sin color)"}
                </Link>{" "}
                <span className="text-muted-2">
                  · {m.nombre}
                  {!m.activo && " (oculto)"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </fieldset>
  );
}
