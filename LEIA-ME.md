# Robô dos encartes (Eu Que Fiz!)

Todo dia às 7h (Brasília) este robô, de graça, na GitHub Action:

1. procura o encarte novo de cada mercado (com o **Scrapling**):
   - **Dia a Dia** (loja de Vicente Pires), **Ultrabox**, **Big Box**, **Tatico Brasília**
2. lê as imagens com **Tesseract** (OCR grátis, sem IA);
3. junta cada preço com o nome do produto que fica logo acima dele;
4. salva tudo em `dados/ofertas.json` (e o histórico do mês em `dados/historico/AAAA-MM.json`).

O app lê `ofertas.json` e mostra o quadro **Ofertas da semana** em Finanças > Mercado,
com busca ("arroz", "café"…) e, quando houver nota fiscal importada, o preço que a família pagou da última vez.

> O OCR acerta a maioria, mas não tudo (no teste, ~17 de 20 produtos certos numa página).
> Por isso cada oferta tem o link **ver encarte**: confira antes de ir ao mercado.

## Formato do `ofertas.json` (para o app e para o Faz Tudo)

```json
{
  "atualizado_em": "2026-12-13T07:04-03:00",
  "mercados": { "Dia a Dia": "2 página(s), 39 oferta(s)", "Tatico": "11 página(s), 180 oferta(s)" },
  "ofertas": [
    { "mercado": "Dia a Dia", "produto": "CAFÉ SANTA CLARA ALMOFADA", "busca": "cafe santa clara almofada",
      "preco_centavos": 1799, "publicado": "2026-12-10", "campanha": "Final de Semana - 11 a 14/12 - DF E ENTORNO",
      "imagem": "https://…/pagina-1.jpeg" }
  ]
}
```

- `preco_centavos`: preço em centavos (1799 = R$ 17,99), igual ao resto do app.
- `busca`: nome em minúsculas e sem acento, para procurar.

## Rodar agora (sem esperar as 7h)

No GitHub: aba **Actions** → **Ler encartes dos mercados** → **Run workflow**.

## Se um mercado parar de aparecer

O site dele mudou. Abra `robo/fontes.py`: cada mercado tem uma função curta com o endereço.
Mercados que não entraram (por enquanto): Oba, Pão de Açúcar, Carrefour (não publicam encarte em imagem do mesmo jeito).
