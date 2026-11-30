#!/usr/bin/env python3
"""
Une las pinturas Atenea por línea (acrílica 60cc y 140cc, óleo, Plakat,
corporal y al frío), con nombres de color completos.

Uso (desde la carpeta dimex/):
  python3 scripts/agrupar-atenea.py            → solo muestra el plan
  python3 scripts/agrupar-atenea.py --aplicar  → lo guarda en Supabase

Los nombres de color del inventario vienen cortados ("AMARILLO CL"); aquí se
completan con la tabla COMPLETAR. Las abreviaturas que no se sabe con certeza
qué significan se dejan tal cual. Rehace los grupos parciales de corporal y
frío que había creado agrupar-colores.py.
"""
import json
import re
import sys
import urllib.error
import urllib.request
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

# Nombres originales de los principales que agrupar-colores.py había renombrado.
ORIGINALES = {
    "7592812012928": "PINT. CORPORAL ATENEA PC-025 60CC ROJO",
    "7592812003315": "PINT. FRIO ATENEA PF001 250CC BLANCO",
    "7592812002714": "PINT. FRIO ATENEA PF642 250CC AZUL BASIC",
}

# Plakat repetidos (mismo color, otro código): se quedan como productos aparte.
PLAKAT_FUERA = {"7592812008266", "7592812008327", "7592812008235"}

# Texto del inventario → nombre del color.
COMPLETAR = {
    "CARMESI AL": "Carmesí alizarina", "CARMESI": "Carmesí",
    "TIERRA SIE": "Tierra siena", "TIERRA SIENA": "Tierra siena",
    "TIERRA TOST": "Tierra tostada", "TIERRA SOMB": "Tierra sombra",
    "TIERRA SOMBRA": "Tierra sombra", "SIENA NATURAL": "Siena natural",
    "NARANJA": "Naranja", "ROJO CLARO": "Rojo claro", "BERMELLON": "Bermellón",
    "AMARILLO CL": "Amarillo claro", "AMARILLO CLAR": "Amarillo claro",
    "AMARILLO MD": "Amarillo medio", "AMARILLO PL": "Amarillo PL", "AMARILLO NP": "Amarillo NP",
    "AZUL CERULE": "Azul cerúleo", "AZUL COBALT": "Azul cobalto", "AZUL COBALTO": "Azul cobalto",
    "AZUL U. FR": "Azul ultramar francés", "AZUL ULTR.": "Azul ultramar",
    "AZUL MANGAN": "Azul manganeso", "VIOLETA": "Violeta", "VIOLET CO": "Violeta CO",
    "CARNE F.": "Carne F.", "CARNE": "Carne", "ROJO ATEN": "Rojo Atenea", "MAGENTA": "Magenta",
    "NEGRO MATE": "Negro mate", "NEGRO HUMO": "Negro humo", "NEGRO DE HUMO": "Negro humo",
    "VERDE PEMT": "Verde permanente", "VERDE PERMANEN": "Verde permanente",
    "VERDE OLIVA": "Verde oliva", "ROJO OXIDO": "Rojo óxido", "ROSADO": "Rosado",
    "VERDE AMAR": "Verde amarillo", "VERDEAMARILLO": "Verde amarillo",
    "BLANCO TITA": "Blanco titanio", "BLANCO TITANIO": "Blanco titanio", "BLANCO T.": "Blanco titanio",
    "ORO": "Oro", "ORO REY": "Oro rey", "BRONCE": "Bronce", "PLATA": "Plata", "OCRE": "Ocre",
    "ROJO FLUORE": "Rojo fluorescente", "NARANJA FL.": "Naranja fluorescente",
    "MAGENTA FLU": "Magenta fluorescente", "VERDE FLUO": "Verde fluorescente",
    "AMARILLO FL": "Amarillo fluorescente", "BLANCO PER": "Blanco perlado",
}


def get(query):
    req = urllib.request.Request(f"{URL}?{query}", headers=H)
    return json.load(urllib.request.urlopen(req))


def patch(pid, datos):
    req = urllib.request.Request(
        f"{URL}?id=eq.{pid}", data=json.dumps(datos).encode(), headers=H, method="PATCH"
    )
    urllib.request.urlopen(req).read()


def completar(texto):
    if texto not in COMPLETAR:
        raise SystemExit(f"Falta el nombre completo de: {texto!r}")
    return COMPLETAR[texto]


productos = get(
    "select=id,nombre,codigo,activo,imagen_url,color,variante_de"
    "&nombre=ilike.*ATENEA*&order=nombre&limit=1000"
)
for p in productos:
    p["original"] = ORIGINALES.get(p["codigo"], p["nombre"])

lineas = {}  # nombre del grupo → [(producto, color)]


def agregar(grupo, p, color):
    lineas.setdefault(grupo, []).append((p, color))


for p in productos:
    n = p["original"]
    if m := re.fullmatch(r"PINT\. ACRIL\. ATENEA (60|140)CC (\d{3}) (.+)", n):
        agregar(f"PINT. ACRIL. ATENEA {m[1]}CC", p, f"{m[2]} {completar(m[3])}")
    elif m := re.fullmatch(r"PINT\.OLEO\.ATENEA 40CC (\d{3}) (.+)", n):
        agregar("PINT. OLEO ATENEA 40CC", p, f"{m[1]} {completar(m[2])}")
    elif n.startswith("PINT. PLAKAT ATENEA") and p["codigo"] not in PLAKAT_FUERA:
        resto = n.removeprefix("PINT. PLAKAT ATENEA ").removesuffix(" 60CC")
        color = {"040 AZUL CYAN": "Azul cyan", "AZUL CUATRI.": "Azul cuatricromía",
                 "MARRON": "Marrón"}.get(resto, resto.capitalize())
        agregar("PINT. PLAKAT ATENEA 60CC", p, color)
    elif n.startswith("PINT. CORPORAL ATENEA"):
        color = {"ROJO": "Rojo", "NEGRO": "Negro", "BLANC": "Blanco", "AMARI": "Amarillo",
                 "AZUL": "Azul"}[n.split()[-1]]
        agregar("PINT. CORPORAL ATENEA 60CC", p, color)
    elif m := re.fullmatch(r"PINT\. FRIO ATENEA PF\d+ 250CC (.+)", n):
        color = {"BLANCO": "Blanco", "NEGRO": "Negro", "ROJO ATENE": "Rojo Atenea",
                 "VERDE PAST": "Verde pastel", "PELUCHE": "Peluche", "BARNIE": "Barnie",
                 "BARBIE": "Barbie", "ROSADO PAS": "Rosado pastel", "VERDE DINO": "Verde dino",
                 "AMARILLO B": "Amarillo básico", "AZUL BASIC": "Azul básico",
                 "ROJO BASIC": "Rojo básico"}[m[1]]
        agregar("PINT. FRIO ATENEA 250CC", p, color)

for grupo, miembros in lineas.items():
    colores = [c for _, c in miembros]
    repetidos = {c for c in colores if colores.count(c) > 1}
    if repetidos:
        raise SystemExit(f"{grupo}: colores repetidos {repetidos}")
    miembros.sort(key=lambda m: (not m[0]["activo"], not m[0]["imagen_url"], m[1]))

for grupo, miembros in lineas.items():
    print(f"■ {grupo}  ({len(miembros)} colores)")
    for i, (p, c) in enumerate(miembros):
        print(f"    {'principal' if i == 0 else 'color    '} {c:<28} ← {p['original']}")

if not APLICAR:
    print("\n(Prueba: no se cambió nada. Usa --aplicar para guardar.)")
    sys.exit(0)

for grupo, miembros in lineas.items():
    principal = miembros[0][0]
    # Primero se sueltan todos (por si estaban en un grupo parcial) y se restaura el nombre.
    for p, _ in miembros:
        patch(p["id"], {"variante_de": None, "color": None, "nombre": p["original"]})
    patch(principal["id"], {"nombre": grupo, "color": miembros[0][1]})
    for p, c in miembros[1:]:
        patch(p["id"], {"variante_de": principal["id"], "color": c})
print(f"\n✓ {len(lineas)} grupos guardados ({sum(len(m) for m in lineas.values())} pinturas).")
