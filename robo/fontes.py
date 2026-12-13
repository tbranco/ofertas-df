"""Onde cada supermercado publica o encarte, e como achar as imagens.

Todos os quatro usam WordPress, então dá para pedir a lista de imagens
sem abrir navegador. Se um site mudar, só a função dele precisa de ajuste.
"""
import re
from datetime import datetime, timedelta, timezone
from scrapling.fetchers import Fetcher

BAIRRO = "Vicente Pires"          # loja do Dia a Dia mais perto de casa
DIAS = 8                          # olhar encartes publicados nos últimos N dias


def _get(url):
    r = Fetcher.get(url, timeout=40, stealthy_headers=True)
    if r.status != 200:
        raise RuntimeError(f"{url} respondeu {r.status}")
    return r


def _desde():
    return (datetime.now(timezone.utc) - timedelta(days=DIAS)).strftime("%Y-%m-%dT%H:%M:%S")


def _wp_imagens(base, padrao, ignora=None):
    """Imagens recentes da biblioteca de mídia do WordPress cujo nome bate com o padrão."""
    url = f"{base}/wp-json/wp/v2/media?per_page=100&after={_desde()}&_fields=source_url,date"
    itens = _get(url).json()
    pags = []
    for it in itens:
        u = it["source_url"]
        nome = u.rsplit("/", 1)[-1].lower()
        if re.search(padrao, nome) and not (ignora and re.search(ignora, nome)):
            pags.append({"imagem": u, "publicado": it["date"][:10]})
    return pags


def _imagens_da_pagina(url, padrao):
    r = _get(url)
    urls = set(r.css("img::attr(src)").getall()) | set(r.css("a::attr(href)").getall())
    urls = sorted({r.urljoin(u) for u in urls if u})
    return [{"imagem": u, "publicado": None} for u in urls if re.search(padrao, u, re.I)]


# ---------------------------------------------------------------------------

def dia_a_dia():
    dados = _get("https://ofertas.diaadiaatacadista.com.br/wp-json/wp/v2/ofertas"
                 "?per_page=30&_fields=id,date,title,acf").json()
    pags = []
    for o in dados:
        acf = o.get("acf") or {}
        lojas = acf.get("segmentacao_df") or []
        if not any(BAIRRO.lower() in l.lower() for l in lojas):
            continue
        if o["date"] < _desde():
            continue
        imgs = []
        for t in acf.get("tabloide") or []:
            imgs += t.get("paginas_do_tabloide") or []
        for a in acf.get("ofertas_avulsas") or []:
            imgs += a.get("ofertas_avulsas_galeria") or []
        titulo = re.sub(r"&#\d+;|<[^>]+>", "-", o["title"]["rendered"])
        for u in imgs:
            pags.append({"imagem": u, "publicado": o["date"][:10], "campanha": titulo})
    return pags


def ultrabox():
    try:
        return _wp_imagens("https://ultraboxatacado.com.br", r"^ultrabox-.*pagina-\d+")
    except Exception:
        return _imagens_da_pagina("https://ultraboxatacado.com.br/", r"/uploads/.*ultrabox-.*pagina-\d+")


def big_box():
    return _wp_imagens("https://institucional.bigbox.com.br", r"^bigbox-", ignora=r"revisao")


def tatico():
    return _imagens_da_pagina("https://taticobaratotododia.com.br/bsb/tabloide/", r"/uploads/.*tabloide")


MERCADOS = {
    "Dia a Dia": dia_a_dia,
    "Ultrabox": ultrabox,
    "Big Box": big_box,
    "Tatico": tatico,
}
