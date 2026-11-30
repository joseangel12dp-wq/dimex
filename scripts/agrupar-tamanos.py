#!/usr/bin/env python3
"""
Une en un solo producto los que solo cambian de TAMAÑO
(p. ej. "LIENZO S/CARTON OK 13X18CM / 15X20CM / …").

Uso (desde la carpeta dimex/):
  python3 scripts/agrupar-tamanos.py            → solo muestra el plan
  python3 scripts/agrupar-tamanos.py --aplicar  → lo guarda en Supabase

Requiere las migraciones 0009 y 0010. Igual que agrupar-colores.py: elige un
principal (visible y con foto si hay), le quita el tamaño al nombre, y a cada
producto le pone su tamaño en `color` y opcion = "Tamaño". Salta los que ya
están en un grupo y los grupos con tamaños repetidos. No borra nada.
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

NUM = r"\d+(?:[.,]\d+)?"
FRAC = r"(?:\d+\s)?\d+/\d+\s?\""  # 3/4"  1 1/8"
DIM = rf"\(?\s*{NUM}\s*(?:CMS?|MM|MTS?|M)?\s*[X\*]\s*{NUM}(?:\s*[X\*]\s*{NUM})?\s*(?:CMS?|MM|MTS?|M)?\.?\s*\)?"
UNI = rf"{NUM}\s*(?:CMS?|MM|MTS?|M|OZ|CC|ML|GRS?|G|LTS?|L|KG|\")\.?"
PAP = r"MEDIO PLIEGO|1/2 PLIEGO|DOBLE CARTA|PLIEGO|CARTA|OFICIO"
PAT = re.compile(rf"(?<![A-Z0-9/])(?:{FRAC}|{DIM}|{UNI}|{PAP})(?![A-Z0-9])")

# Ajustes de nombre para que se agrupen variantes de escritura del mismo producto.
SINONIMOS = [(r"\(VACIO\)", "(VACIA)"), (r"(\d) PZ\b", r"\1PZ")]


def sin_acentos(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def get(query):
    req = urllib.request.Request(f"{URL}?{query}", headers=H)
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        detalle = e.read().decode(errors="replace")
        if "opcion" in detalle:
            sys.exit("Falta correr la migración supabase/migrations/0010_opcion_tamano.sql en Supabase.")
        sys.exit(f"Error de Supabase ({e.code}): {detalle}")


def patch(pid, datos):
    req = urllib.request.Request(
        f"{URL}?id=eq.{pid}", data=json.dumps(datos).encode(), headers=H, method="PATCH"
    )
    urllib.request.urlopen(req).read()


def bonito(token):
    """'10 X 15 CM' → '10 x 15 cm'; 'MEDIO PLIEGO' → 'Medio pliego'; '05 CMS.' → '5 cm'."""
    t = token.strip().strip("()").strip().rstrip(".").replace("*", "X")
    if re.fullmatch(PAP, t):
        return t.capitalize()
    t = re.sub(r"\s*X\s*", " x ", t)
    t = re.sub(r"(\d)\s*(CMS?|MM|MTS?|M|OZ|CC|ML|GRS?|G|LTS?|L|KG)\b", r"\1 \2", t)
    t = re.sub(r"\bCMS\b", "CM", t)
    t = re.sub(r"\bGRS\b", "GR", t)
    t = re.sub(r"\bMTS\b", "MT", t)
    t = re.sub(r"(?<![\d.,])0+(\d)", r"\1", t)  # 05 → 5 (sin tocar decimales: 1.05)
    return t.lower()


def limpiar_nombre(s):
    s = re.sub(r"\s+\.", " ", s)  # "CIERRE .NYLON" → "CIERRE NYLON"
    s = re.sub(r"\(\s*\)", " ", s)
    s = re.sub(r"\s+", " ", s.replace("*", " ")).strip(" -.,")
    return s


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
        continue
    n = sin_acentos(p["nombre"].upper())
    for a, b in SINONIMOS:
        n = re.sub(a, b, n)
    n = re.sub(r"\(\s+", "(", n)
    tams = [t.strip() for t in PAT.findall(n)]
    if not tams:
        continue
    clave = limpiar_nombre(PAT.sub(" ", n))
    grupos[clave].append({"p": p, "n": n, "tams": tams})

plan = []
for clave, miembros in sorted(grupos.items()):
    if len(miembros) < 2:
        continue
    # Medidas que comparten todos (p. ej. "50X100" en las láminas de anime) se quedan en el nombre.
    comunes = set(miembros[0]["tams"]).intersection(*[set(m["tams"]) for m in miembros[1:]])
    for m in miembros:
        m["opcion"] = " · ".join(bonito(t) for t in m["tams"] if t not in comunes)
        nombre = m["n"]
        for t in m["tams"]:
            if t not in comunes:
                nombre = nombre.replace(t, " ", 1)
        m["nombre_base"] = limpiar_nombre(nombre)
    opciones = [m["opcion"] for m in miembros]
    if "" in opciones or len(set(opciones)) != len(opciones):
        continue  # tamaños repetidos: se deja para revisar a mano
    miembros.sort(key=lambda m: (not m["p"]["activo"], not m["p"]["imagen_url"], m["p"]["nombre"]))
    plan.append(miembros)

total = sum(len(g) for g in plan)
print(f"{len(plan)} grupos, {total} productos → quedarían {len(plan)} tarjetas.\n")
for g in plan:
    visibles = sum(m["p"]["activo"] for m in g)
    print(f"■ {g[0]['nombre_base']}   ({visibles} de {len(g)} visibles)")
    for m in sorted(g, key=lambda m: [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", m["opcion"])]):
        print(f"    {'principal' if m is g[0] else 'tamaño   '} {m['opcion']:<30} ← {m['p']['nombre']}")

if not APLICAR:
    print("\n(Prueba: no se cambió nada. Usa --aplicar para guardar.)")
    sys.exit(0)

for g in plan:
    principal = g[0]
    patch(principal["p"]["id"], {"nombre": principal["nombre_base"], "color": principal["opcion"], "opcion": "Tamaño"})
    for m in g[1:]:
        patch(m["p"]["id"], {"color": m["opcion"], "opcion": "Tamaño", "variante_de": principal["p"]["id"]})
    print(f"  ✓ {principal['nombre_base']}", flush=True)
print(f"\n✓ Guardados {len(plan)} grupos ({total} productos).")
