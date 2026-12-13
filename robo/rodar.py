"""Robô dos encartes: baixa as imagens, lê com OCR e grava dados/ofertas.json.

Roda sozinho todo dia na GitHub Action (ver .github/workflows/encartes.yml).
Para rodar no computador:  python robo/rodar.py
"""
import io, json, os, sys, time, unicodedata
from datetime import datetime, timezone, timedelta
from PIL import Image
from scrapling.fetchers import Fetcher

sys.path.insert(0, os.path.dirname(__file__))
from fontes import MERCADOS
from ocr import ler_pagina

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DADOS = os.path.join(RAIZ, "dados")
CACHE = os.path.join(DADOS, ".lidas.json")      # imagens já lidas (não ler de novo)
BRT = timezone(timedelta(hours=-3))
MAX_PAGINAS = 40                                 # por mercado, para não estourar o tempo


def chave(txt):
    """Nome simplificado para buscar: minúsculo, sem acento."""
    t = unicodedata.normalize("NFD", txt.lower())
    return " ".join("".join(c for c in t if unicodedata.category(c) != "Mn").split())


def carregar(caminho, padrao):
    try:
        with open(caminho, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return padrao


def main():
    os.makedirs(DADOS, exist_ok=True)
    lidas = carregar(CACHE, {})
    hoje = datetime.now(BRT).strftime("%Y-%m-%d")
    ofertas, status = [], {}
    for mercado, achar in MERCADOS.items():
        try:
            paginas = achar()[:MAX_PAGINAS]
        except Exception as e:
            status[mercado] = f"erro ao achar o encarte: {e}"
            print("!!", mercado, e)
            continue
        n = 0
        for pg in paginas:
            url = pg["imagem"]
            if url in lidas:
                achadas = lidas[url]["ofertas"]
            else:
                try:
                    r = Fetcher.get(url, timeout=60)
                    img = Image.open(io.BytesIO(r.body))
                    achadas, _ = ler_pagina(img)
                except Exception as e:
                    print("!! não consegui ler", url, e)
                    continue
                lidas[url] = {"lida_em": hoje, "ofertas": achadas}
                time.sleep(1)  # educação com o site
            for o in achadas:
                ofertas.append({
                    "mercado": mercado,
                    "produto": o["produto"],
                    "busca": chave(o["produto"]),
                    "preco_centavos": o["preco_centavos"],
                    "publicado": pg.get("publicado") or lidas[url]["lida_em"],
                    "campanha": pg.get("campanha"),
                    "imagem": url,
                })
                n += 1
        status[mercado] = f"{len(paginas)} página(s), {n} oferta(s)"
        print(mercado, status[mercado])

    saida = {
        "atualizado_em": datetime.now(BRT).isoformat(timespec="minutes"),
        "aviso": "Lido por OCR automático: confira o preço na imagem antes de ir ao mercado.",
        "mercados": status,
        "ofertas": sorted(ofertas, key=lambda o: (o["busca"], o["preco_centavos"])),
    }
    with open(os.path.join(DADOS, "ofertas.json"), "w", encoding="utf-8") as f:
        json.dump(saida, f, ensure_ascii=False, indent=1)

    # histórico do mês (para comparar preço ao longo do tempo)
    mes = hoje[:7]
    hist_p = os.path.join(DADOS, "historico", f"{mes}.json")
    os.makedirs(os.path.dirname(hist_p), exist_ok=True)
    hist = carregar(hist_p, [])
    vistos = {(h["mercado"], h["busca"], h["preco_centavos"], h["imagem"]) for h in hist}
    for o in ofertas:
        k = (o["mercado"], o["busca"], o["preco_centavos"], o["imagem"])
        if k not in vistos:
            hist.append({**o, "visto_em": hoje})
            vistos.add(k)
    with open(hist_p, "w", encoding="utf-8") as f:
        json.dump(hist, f, ensure_ascii=False, indent=1)

    # esquece imagens com mais de 30 dias
    limite = (datetime.now(BRT) - timedelta(days=30)).strftime("%Y-%m-%d")
    lidas = {u: v for u, v in lidas.items() if v["lida_em"] >= limite}
    with open(CACHE, "w", encoding="utf-8") as f:
        json.dump(lidas, f, ensure_ascii=False)
    print("total:", len(ofertas), "ofertas")


if __name__ == "__main__":
    main()
