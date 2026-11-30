#!/usr/bin/env python3
"""
Une en grupos de colores los productos que solo cambian de color
(p. ej. "DISPLAY BOARD 1,22 X 0.91 AZUL / ROJO / NEGRO…").

Uso (desde la carpeta dimex/):
  python3 scripts/agrupar-colores.py            → solo muestra el plan (no cambia nada)
  python3 scripts/agrupar-colores.py --aplicar  → guarda los grupos en Supabase

Requiere la migración 0009_colores.sql. Para cada grupo:
  · elige un principal (visible y con foto si hay), le quita el color al nombre
    y le pone su `color`;
  · a los demás les pone `variante_de` = principal y su `color`.
Nunca borra productos ni toca códigos, existencias o precios. Los productos que
ya están en un grupo se saltan, así que se puede correr otra vez sin riesgo.
"""
import json
import re
import sys
import unicodedata
import urllib.error
import urllib.request
from collections import defaultdict
from pathlib import Path

APLICAR = "--aplicar" in sys.argv

env = {}
for linea in Path(".env.local").read_text().splitlines():
    if "=" in linea and not linea.startswith("#"):
        k, v = linea.split("=", 1)
        env[k.strip()] = v.strip().strip('"')
URL = env["NEXT_PUBLIC_SUPABASE_URL"] + "/rest/v1/productos"
KEY = env["SUPABASE_SERVICE_ROLE_KEY"]
H = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}

# Grupos que NO se unen automáticamente (colores repetidos o nombres de color cortados).
EXCLUIR = ("PINT. PLAKAT ATENEA", "SELLO COLOP P. R40", "PINT. ACRIL. ATENEA", "PINT.OLEO.ATENEA")

BASE = set(
    """ROJO ROJA AZUL VERDE NEGRO NEGRA AMARILLO AMARILLA BLANCO BLANCA ROSADO ROSADA ROSA
    MORADO MORADA LILA NARANJA MARRON GRIS FUCSIA DORADO DORADA PLATEADO PLATEADA PLATA
    CELESTE VIOLETA TURQUESA BEIGE VINOTINTO CREMA MAGENTA CYAN""".split()
)
MOD = set("CLARO CLARA OSCURO OSCURA REY MARINO METALIZADO".split())
TRANSP = ("TRANS", "TRANSP", "TRANSPARENTE")
BONITO = {"MARRON": "Marrón", "TRANS": "Transparente", "TRANSP": "Transparente"}


def sin_acentos(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def get(query):
    req = urllib.request.Request(f"{URL}?{query}", headers=H)
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        detalle = e.read().decode(errors="replace")
        if "variante_de" in detalle or "color" in detalle:
            sys.exit("Falta correr la migración supabase/migrations/0009_colores.sql en Supabase.")
        sys.exit(f"Error de Supabase ({e.code}): {detalle}")


def patch(pid, datos):
    req = urllib.request.Request(
        f"{URL}?id=eq.{pid}", data=json.dumps(datos).encode(), headers=H, method="PATCH"
    )
    urllib.request.urlopen(req).read()


def nombre_color(tokens):
    palabras = [BONITO.get(t, t.capitalize() if i == 0 else t.lower()) for i, t in enumerate(tokens)]
    return " ".join(palabras)


def limpiar(nombre):
    nombre = re.sub(r"\s+", " ", nombre).strip()
    if nombre.count(")") > nombre.count("("):
        nombre = nombre.replace(")", "").strip()
    return re.sub(r"\s+", " ", nombre)


productos = []
desde = 0
while True:
    lote = get(
        "select=id,nombre,codigo,activo,imagen_url,variante_de,color"
        f"&order=nombre&order=id&offset={desde}&limit=1000"
    )
    productos += lote
    if len(lote) < 1000:
        break
    desde += 1000

grupos = defaultdict(list)
for p in productos:
    if p["variante_de"] or p["color"]:
        continue  # ya está en un grupo
    if p["nombre"].upper().startswith(EXCLUIR):
        continue
    toks = p["nombre"].upper().split()
    norm = [re.sub(r"[^A-Z0-9]", "", sin_acentos(t)) for t in toks]
    es_col = [t in BASE for t in norm]
    if norm and norm[-1] in TRANSP:
        es_col[-1] = True
    if not any(es_col):
        continue
    for i, t in enumerate(norm):
        vecino = (i > 0 and es_col[i - 1]) or (i + 1 < len(norm) and es_col[i + 1])
        if t in MOD and vecino:
            es_col[i] = True
    color = nombre_color([norm[i] for i in range(len(toks)) if es_col[i]])
    resto = [toks[i].replace("*", "") for i in range(len(toks)) if not es_col[i]]
    resto = [t for t in resto if t]
    # Clave sin códigos propios de cada color ni puntos finales sueltos.
    sin_codigos = [
        t for t in resto if not re.fullmatch(r"\d{4,}[A-Z\-]*|[A-Z]{1,3}-?\d{3,}[A-Z]*", t)
    ]
    clave = " ".join(t.rstrip(".") for t in sin_codigos)
    grupos[clave].append({"p": p, "color": color, "nombre_base": limpiar(" ".join(sin_codigos))})

plan = []
for clave, miembros in sorted(grupos.items()):
    colores = [m["color"] for m in miembros]
    if len(miembros) < 2 or len(set(colores)) != len(colores):
        continue  # un solo producto, o colores repetidos: se deja para revisar a mano
    miembros.sort(
        key=lambda m: (not m["p"]["activo"], not m["p"]["imagen_url"], m["p"]["nombre"])
    )
    plan.append(miembros)

total = sum(len(g) for g in plan)
print(f"{len(plan)} grupos, {total} productos → quedarían {len(plan)} tarjetas.\n")
for g in plan:
    principal = g[0]
    visibles = sum(m["p"]["activo"] for m in g)
    print(f"■ {principal['nombre_base']}   ({visibles} de {len(g)} visibles)")
    for m in g:
        marca = "principal" if m is principal else "color    "
        vis = "visible" if m["p"]["activo"] else "oculto "
        print(f"    {marca} {vis} {m['color']:<14} ← {m['p']['nombre']}")

if not APLICAR:
    print("\n(Prueba: no se cambió nada. Usa --aplicar para guardar.)")
    sys.exit(0)

for g in plan:
    principal = g[0]
    patch(principal["p"]["id"], {"nombre": principal["nombre_base"], "color": principal["color"]})
    for m in g[1:]:
        patch(m["p"]["id"], {"color": m["color"], "variante_de": principal["p"]["id"]})
print(f"\n✓ Guardados {len(plan)} grupos ({total} productos).")
