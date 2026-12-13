"""Lê uma página de encarte (imagem) com Tesseract e devolve pares produto + preço.

Encartes de supermercado quase sempre seguem o mesmo desenho: o nome do produto
fica em cima e o preço fica embaixo, num selo colorido. Então, para cada preço
achado, procuramos o texto mais próximo logo acima, na mesma coluna.
O resultado não é perfeito: por isso cada oferta guarda o link da imagem, para
a família conferir com o próprio olho.
"""
import re
import pytesseract
from PIL import Image, ImageOps

PRECO = re.compile(r'^[^\d]{0,2}(\d{1,3}),(\d{2})$')       # "11,39"  “17,99  R$4,99
PRECO_PARTIDO = re.compile(r'^[^\d]{0,2}(\d{1,3}),?$')       # "11" seguido de ",39"/"39"
CENTAVOS = re.compile(r'^,?(\d{2})$')
LETRAS = re.compile(r'[A-Za-zÀ-ÿ]')
LIXO_NOME = {"CADA", "KG", "UN", "UNID", "CAM", "CA", "CADA,", "CADA.", "R$", "RS", "VAREJO:", "OFERTA", "CLUBE"}


def _palavras(img, inverter=False):
    g = ImageOps.grayscale(img)
    if inverter:
        g = ImageOps.invert(g)
    d = pytesseract.image_to_data(g, lang="por", config="--psm 11",
                                  output_type=pytesseract.Output.DICT)
    out = []
    for i, t in enumerate(d["text"]):
        t = t.strip()
        if not t:
            continue
        out.append({"t": t, "x": d["left"][i], "y": d["top"][i],
                    "w": d["width"][i], "h": d["height"][i], "conf": float(d["conf"][i])})
    return out


def _precos(palavras):
    achados = []
    ps = sorted(palavras, key=lambda p: (p["y"], p["x"]))
    for i, p in enumerate(ps):
        m = PRECO.match(p["t"])
        if m:
            achados.append({**p, "centavos": int(m.group(1)) * 100 + int(m.group(2))})
            continue
        m = PRECO_PARTIDO.match(p["t"])
        if m and p["h"] > 20:
            # procura os centavos colados à direita, na mesma altura
            for q in ps:
                if q is p:
                    continue
                c = CENTAVOS.match(q["t"])
                if c and 0 <= q["x"] - (p["x"] + p["w"]) < p["h"] and abs(q["y"] - p["y"]) < p["h"]:
                    achados.append({**p, "w": q["x"] + q["w"] - p["x"],
                                    "centavos": int(m.group(1)) * 100 + int(c.group(1))})
                    break
    # preço precisa ser grande (selo), não letra miúda tipo "VAREJO: R$ 1,59"
    if achados:
        alturas = sorted(a["h"] for a in achados)
        mediana = alturas[len(alturas) // 2]
        achados = [a for a in achados if a["h"] >= mediana * 0.55 and 0 < a["centavos"] < 200000]
    return achados


def _linhas_de_nome(palavras):
    """Junta palavras de nome (texto miúdo, maiúsculo) em linhas."""
    cand = [p for p in palavras
            if p["conf"] >= 55 and len(p["t"]) >= 2 and LETRAS.search(p["t"])
            and p["t"].upper() not in LIXO_NOME and not PRECO.match(p["t"])]
    if not cand:
        return []
    alturas = sorted(p["h"] for p in cand)
    h_med = alturas[len(alturas) // 2]
    cand = [p for p in cand if p["h"] <= h_med * 1.8]
    cand.sort(key=lambda p: (p["y"], p["x"]))
    linhas = []
    for p in cand:
        for ln in linhas:
            ult = ln["ps"][-1]
            if abs(p["y"] - ln["y"]) <= h_med * 0.6 and 0 <= p["x"] - (ult["x"] + ult["w"]) <= h_med * 1.6:
                ln["ps"].append(p)
                ln["x1"] = p["x"] + p["w"]
                ln["y1"] = max(ln["y1"], p["y"] + p["h"])
                break
        else:
            linhas.append({"ps": [p], "x0": p["x"], "x1": p["x"] + p["w"], "y": p["y"], "y1": p["y"] + p["h"]})
    for ln in linhas:
        ln["texto"] = " ".join(q["t"] for q in ln["ps"])
        ln["cx"] = (ln["x0"] + ln["x1"]) / 2
    return linhas, h_med


def ler_pagina(img: Image.Image):
    img = img.convert("RGB")
    if img.width < 1600:                      # aumentar ajuda o Tesseract com letra pequena
        f = 1600 / img.width
        img = img.resize((int(img.width * f), int(img.height * f)), Image.LANCZOS)
    normal = _palavras(img)
    invertida = _palavras(img, inverter=True)  # preço branco em selo vermelho
    precos = _precos(normal + invertida)
    # tira preços repetidos (achados nas duas leituras)
    unicos = []
    for p in sorted(precos, key=lambda a: -a["conf"]):
        if not any(abs(p["x"] - u["x"]) < p["h"] and abs(p["y"] - u["y"]) < p["h"] for u in unicos):
            unicos.append(p)
    res = _linhas_de_nome(normal)
    if not res:
        return [], " ".join(p["t"] for p in normal)
    linhas, h = res
    col = img.width * 0.12
    ofertas = []
    for p in unicos:
        pcx = p["x"] + p["w"] / 2
        # limite de cima: o preço anterior na mesma coluna (ou ~1 linha do encarte)
        teto = p["y"] - img.height * 0.17
        for q in unicos:
            if q is not p and abs((q["x"] + q["w"] / 2) - pcx) <= col and q["y"] < p["y"] - q["h"]:
                teto = max(teto, q["y"] + q["h"])
        faixa = [ln for ln in linhas if teto <= ln["y"] and ln["y1"] <= p["y"] and abs(ln["cx"] - pcx) <= col * 0.6] \
            or [ln for ln in linhas if teto <= ln["y"] and ln["y1"] <= p["y"] and abs(ln["cx"] - pcx) <= col]
        if not faixa:
            continue
        # o nome é o primeiro texto logo abaixo do teto; o resto costuma ser a embalagem
        topo = min(faixa, key=lambda ln: ln["y"])
        bloco = [topo]
        for _ in range(3):
            fim = bloco[-1]
            desce = [ln for ln in faixa if ln not in bloco and 0 <= ln["y"] - fim["y1"] <= h * 1.0
                     and abs(ln["cx"] - topo["cx"]) <= col * 0.8]
            if not desce:
                break
            bloco.append(min(desce, key=lambda ln: ln["y"]))
        nome = " ".join(ln["texto"] for ln in bloco).strip(" .,-")
        nome = re.sub(r"\s+", " ", nome)
        if len(nome) < 4:
            continue
        ofertas.append({"produto": nome, "preco_centavos": p["centavos"],
                        "caixa": [round(p["x"] / img.width, 3), round(p["y"] / img.height, 3)]})
    texto = " ".join(p["t"] for p in normal)
    return ofertas, texto


if __name__ == "__main__":
    import sys, json
    of, _ = ler_pagina(Image.open(sys.argv[1]))
    for o in of:
        print(f'{o["preco_centavos"]/100:>8.2f}  {o["produto"]}')
    print(len(of), "ofertas")
