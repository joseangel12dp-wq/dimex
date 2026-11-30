/**
 * Tono aproximado para pintar el botón de cada color en la tienda.
 * Se busca por palabras del nombre ("Azul claro" → azul + claro); si no se
 * reconoce, el botón muestra solo el texto.
 */
const BASE: Record<string, string> = {
  rojo: "#d32222",
  roja: "#d32222",
  azul: "#1f4fbf",
  verde: "#2f9e44",
  negro: "#1d1f22",
  negra: "#1d1f22",
  amarillo: "#f5c518",
  amarilla: "#f5c518",
  blanco: "#ffffff",
  blanca: "#ffffff",
  rosado: "#f28bb5",
  rosada: "#f28bb5",
  rosa: "#f28bb5",
  morado: "#7b3fb5",
  morada: "#7b3fb5",
  lila: "#b79be0",
  violeta: "#7f3fbf",
  naranja: "#f07c1b",
  marron: "#7a4a26",
  gris: "#8a929b",
  fucsia: "#d6247a",
  magenta: "#d0218d",
  dorado: "#c9a227",
  dorada: "#c9a227",
  plateado: "#b8bec6",
  plateada: "#b8bec6",
  plata: "#b8bec6",
  celeste: "#7cc4ef",
  turquesa: "#22b8b0",
  cyan: "#18b4e0",
  beige: "#e5d3b3",
  crema: "#f3e9cf",
  vinotinto: "#6d1a2a",
  transparente: "transparent",
};

function sinAcentos(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Devuelve el tono CSS del color, o null si no se reconoce. */
export function tonoColor(nombre: string): string | null {
  const palabras = sinAcentos(nombre).split(/[^a-z]+/).filter(Boolean);
  const base = palabras.map((w) => BASE[w]).find(Boolean);
  if (!base) return null;
  if (base === "transparent") return base;
  if (palabras.includes("claro") || palabras.includes("clara")) return mezclar(base, "#ffffff", 0.45);
  if (palabras.includes("oscuro") || palabras.includes("oscura")) return mezclar(base, "#000000", 0.35);
  return base;
}

function mezclar(a: string, b: string, t: number) {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(n(a, i) * (1 - t) + n(b, i) * t));
  return `#${c.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}
