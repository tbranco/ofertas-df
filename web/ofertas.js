/* ===== Ofertas dos encartes (Dia a Dia, Ultrabox, Big Box, Tatico) =====
   Arquivo separado: aparece como um quadro "Ofertas da semana" dentro de Finanças > Mercado.
   Para tirar, apague a linha <script src="ofertas.js"> do fim do index.html.
   Os preços vêm do robô dos encartes (GitHub Action grátis, leitura por OCR), que gera ofertas.json.
   Quando o robô estiver no GitHub, coloque o endereço do arquivo em OFERTAS_URL. */
(function(){
const OFERTAS_URL = "https://raw.githubusercontent.com/tbranco/ofertas-df/main/dados/ofertas.json"; // gerado pelo robô dos encartes
const MAX_LINHAS = 8;
const O = {dados:null, erro:false, busca:"", notas:null, carregando:false, tentou:false};

function chave(t){return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/\s+/g," ").trim()}
function reais(c){return (c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}
function dataCurta(iso){if(!iso)return "";const [a,m,d]=iso.slice(0,10).split("-");return d+"/"+m}

async function carregar(){
  if(O.dados||O.carregando||O.tentou)return;
  O.carregando=true;O.tentou=true;
  try{
    const r=await fetch(OFERTAS_URL+(OFERTAS_URL.includes("?")?"&":"?")+"v="+Math.floor(Date.now()/36e5),{cache:"no-cache"});
    if(!r.ok)throw new Error(r.status);
    O.dados=await r.json();
  }catch(e){O.erro=true}
  // última vez que a família pagou: notas fiscais importadas (coleção "notas")
  try{
    if(typeof S!=="undefined"&&S.db){
      const s=await S.db.collection("notas").orderBy("quando","desc").limit(40).get();
      O.notas=s.docs.map(d=>d.data());
    }
  }catch(e){O.notas=[]}
  O.carregando=false;
  const alvo=document.getElementById("ofertas-box");
  if(alvo)alvo.replaceWith(quadro());
}

function ultimaVezPago(q){
  if(!O.notas||!q)return null;
  for(const n of O.notas){
    for(const it of (n.itens||[])){
      if(chave(it.nome||it.bruto).includes(q)&&it.unit)
        return {preco:it.unit, onde:n.mercado||"", quando:n.quando};
    }
  }
  return null;
}

function linhaOferta(o){
  return el("div",{class:"row",style:"gap:10px;align-items:center"},
    el("div",{style:"min-width:0;flex:1"},
      el("div",{style:"font-weight:700;overflow-wrap:anywhere",text:o.produto.toLowerCase().replace(/(^|\s)\S/g,s=>s.toUpperCase())}),
      el("div",{class:"meta"},el("span",{class:"chip",text:o.mercado}),el("span",{text:(o.campanha?"":"visto ")+dataCurta(o.publicado)}),
        el("a",{href:o.imagem,target:"_blank",rel:"noopener",style:"color:var(--blue);font-weight:600",text:"ver encarte"}))),
    el("div",{class:"pts",style:"font-size:1.05rem",text:reais(o.preco_centavos)}));
}

function quadro(){
  const box=el("div",{id:"ofertas-box"});
  const atual=O.dados&&O.dados.atualizado_em?" · atualizado "+dataCurta(O.dados.atualizado_em):"";
  box.append(el("h2",null,"Ofertas da semana",el("small",{text:"encartes"+atual})));
  if(!O.dados){
    box.append(el("div",{class:"note",text:O.erro?"Não consegui carregar as ofertas agora. Tente de novo mais tarde.":"Carregando ofertas…"}));
    if(!O.tentou)carregar();
    return box;
  }
  const campo=el("input",{type:"search",id:"ofertas-busca",placeholder:"Procurar: arroz, café, sabão…",value:O.busca,style:campoCss(),autocomplete:"off"});
  const res=el("div",{class:"list"});
  const pintar=()=>{
    res.innerHTML="";
    const q=chave(campo.value);O.busca=campo.value;
    const todas=O.dados.ofertas||[];
    if(!q){
      res.append(el("div",{class:"note",text:todas.length+" ofertas lidas de "+Object.keys(O.dados.mercados||{}).length+" mercados. Digite um produto para comparar."}));
      return;
    }
    const achou=todas.filter(o=>(o.busca||chave(o.produto)).includes(q)).sort((a,b)=>a.preco_centavos-b.preco_centavos);
    const pago=ultimaVezPago(q);
    if(pago)res.append(el("div",{class:"meta",style:"margin-bottom:4px"},el("span",{text:"Na última nota: "+reais(pago.preco)+(pago.onde?" no "+pago.onde:"")+(pago.quando?" em "+new Date(pago.quando).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}):"")})));
    if(!achou.length){res.append(el("div",{class:"note",text:"Nenhuma oferta com \""+campo.value+"\" nos encartes desta semana."}));return}
    res.append(el("div",{class:"card",style:"gap:12px"},achou.slice(0,MAX_LINHAS).map(linhaOferta)));
    if(achou.length>MAX_LINHAS)res.append(el("div",{class:"note",text:"+"+(achou.length-MAX_LINHAS)+" outras. Escreva mais para filtrar."}));
  };
  campo.addEventListener("input",pintar);
  box.append(campo,res,el("div",{class:"note",text:O.dados.aviso||"Preços lidos automaticamente: confira no encarte."}));
  pintar();
  return box;
}

// Encaixa o quadro no fim da tela do Mercado, sem mexer no código de lá.
if(typeof viewMercado==="function"){
  const original=viewMercado;
  viewMercado=function(){const b=original.apply(this,arguments);try{b.append(quadro())}catch(e){}return b};
  if(typeof render==="function")try{render()}catch(e){}
}
})();
