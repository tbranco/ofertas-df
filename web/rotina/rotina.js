/* ===== Rotina da casa (Etapa 5) =====
   Arquivo separado: missões fixas por dia da semana (ex.: lixo seco seg/qua/sex).
   - Em Casa > Tarefas aparece o quadro amarelo "Rotina de hoje" com as missões do dia.
   - Em Casa > Rotina a família vê a semana inteira e muda as missões pelo próprio app.
   - O aviso de tarefas atrasadas sobe para o topo da tela.
   As missões ficam no Firestore (coleção "rotina"). Se ela ainda não existir, o app usa
   as missões do lixo que estão no index.html (MISSOES_EXTRAS), como antes.
   Para tirar tudo, apague a linha <script src="rotina.js"> do fim do index.html. */
(function(){
const DIAS_CURTO=["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
const DIAS_LONGO=["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
const ORDEM_SEMANA=[1,2,3,4,5,6,0]; // a semana começa na segunda
const PONTOS=[3,5,8,10,15,20,25,30];
const PADRAO=MISSOES_EXTRAS.map(m=>({id:m.id,nome:m.nome,pts:m.pts,cat:m.cat||"casa",dias:m.dias.slice()}));
const R={itens:null,erro:false,semeou:false};

/* ---------- estilos ---------- */
document.head.append(el("style",{text:`
.bilhete .tasks{background:transparent;border:0;display:grid;gap:4px;overflow:visible}
.bilhete .tasks .task{border-top:0}
.rot-ok{opacity:.8}
.rot-ok .tname{text-decoration:line-through;text-decoration-thickness:1.5px}
.rot-ok .ok-av{display:flex;align-items:center;gap:6px;font-size:.82rem;font-weight:600}
.rot-pe{display:flex;justify-content:space-between;align-items:center;padding:8px 12px 6px}
.rot-pe .link{color:#22201C;text-decoration:underline;text-underline-offset:3px}
.rot-pe small{font-size:.78rem;opacity:.75}
.banner.rot-ban{cursor:pointer;width:100%;text-align:left;border:0;font:inherit;font-weight:600}
.semana{display:grid;gap:6px}
.dia{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:10px 14px;display:grid;grid-template-columns:52px 1fr;gap:10px;align-items:start}
.dia.hoje{border-color:var(--ink);box-shadow:inset 3px 0 0 var(--accent)}
.dia-n{font-weight:700;font-size:.9rem;padding-top:3px}
.dia-n small{display:block;font-weight:600;font-size:.7rem;color:var(--muted)}
.dia-m{display:flex;flex-wrap:wrap;gap:6px}
.rot-chip{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:4px 10px 4px 8px;font-size:.82rem;font-weight:600;background:color-mix(in srgb,var(--c) 12%,var(--surface));color:var(--ink)}
.rot-chip::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--c)}
.rot-chip.feita{opacity:.55;text-decoration:line-through}
.dia-vazio{font-size:.82rem;color:var(--muted);padding-top:3px}
.rot-lista .task{cursor:default}
.dias-pick{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:6px 0 2px}
.dias-pick button{border:1.5px solid var(--line);border-radius:10px;padding:10px 0;font-weight:700;font-size:.72rem;background:var(--surface);color:var(--ink)}
.dias-pick button[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:var(--bg)}
.rot-form label{display:block;font-weight:600;font-size:.85rem;margin:14px 0 4px}
.rot-form input,.rot-form select{width:100%;font:inherit;padding:10px 12px;border-radius:10px;border:1.5px solid var(--line);background:var(--surface);color:var(--ink)}
.rot-form .dupla{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.btn.perigo{color:var(--late);border-color:color-mix(in srgb,var(--late) 40%,var(--line))}
`}));

/* ---------- utilidades ---------- */
function freqTxt(dias){
  const d=ORDEM_SEMANA.filter(x=>dias.includes(x));
  if(d.length===7)return "Todo dia";
  if(d.length===5&&!d.includes(0)&&!d.includes(6))return "Seg a sex";
  const n=d.map(x=>DIAS_CURTO[x].toLowerCase());
  if(n.length)n[0]=n[0][0].toUpperCase()+n[0].slice(1);
  return n.length>1?n.slice(0,-1).join(", ")+" e "+n[n.length-1]:(n[0]||"");
}
function ativos(){return (R.itens||PADRAO).filter(x=>x.ativa!==false)}
function aplicar(){
  MISSOES_EXTRAS.length=0;
  for(const x of ativos())MISSOES_EXTRAS.push({id:x.id,nome:x.nome,pts:x.pts,cat:x.cat||"casa",dias:x.dias||[],freqTxt:freqTxt(x.dias||[])});
}
function feitaHoje(id){return S.feitos.find(f=>f.tarefa===id&&valido(f)&&f.quando>=dayStart(Date.now()))}
function slug(t){return String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,24)||"missao"}

/* ---------- Casa > Tarefas: quadro "Rotina de hoje" ---------- */
function secaoHoje(){
  const lista=missoesExtrasHoje();
  if(!lista.length)return null;
  const feitas=lista.filter(([t,e])=>e.ultimo).length;
  const pend=lista.filter(([t,e])=>!e.ultimo),ok=lista.filter(([t,e])=>e.ultimo);
  const linhas=[...pend.map(([t,e])=>cardTarefa(t,e)),...ok.map(([t,e])=>el("div",{class:"task rot-ok",style:"--c:"+(CATCOR[t.cat]||CATCOR.casa)},
    el("div",{class:"tmain"},el("div",{class:"tname",text:t.nome}),el("div",{class:"meta",text:e.ultimo.quem+" fez "+quandoTxt(e.ultimo.quando)})),
    el("div",{class:"ok-av"},avatar(e.ultimo.quem))))];
  return el("section",{class:"bilhete rotina-hoje"},
    el("div",{class:"bilhete-h"},el("b",{text:"Rotina de hoje"}),el("span",{text:feitas===lista.length?"tudo feito":feitas+" de "+lista.length+(lista.length===1?" feita":" feitas")})),
    el("div",{class:"tasks"},linhas),
    el("div",{class:"rot-pe"},el("small",{text:DIAS_LONGO[diaSemanaSP()]}),el("button",{type:"button",class:"link",onclick:()=>{S.tab="rotina";render();window.scrollTo(0,0)}},"Ver a semana")));
}
const _viewHoje=viewHoje;
viewHoje=function(){
  const box=_viewHoje();
  const titulo=b=>{const h=b.querySelector(".bilhete-h b");return h?h.textContent:""};
  box.querySelectorAll(".bilhete").forEach(b=>{if(titulo(b)==="Missão extra de hoje")b.remove()});
  const sec=secaoHoje();
  if(sec){const missao=[...box.querySelectorAll(".bilhete")].find(b=>titulo(b)==="Missão do dia");if(missao)missao.after(sec);else box.prepend(sec)}
  // aviso de atrasadas no topo da tela, e tocar nele leva até a lista
  const ban=box.querySelector(".banner:not(.missao)");
  if(ban){
    const alvo=[...box.querySelectorAll("h2")].find(h=>h.textContent.startsWith("Atrasadas"));
    const novo=el("button",{type:"button",class:"banner rot-ban",onclick:()=>{if(alvo)alvo.scrollIntoView({behavior:"smooth",block:"start"})}},[...ban.childNodes]);
    ban.remove();box.prepend(novo);
  }
  return box;
};

/* ---------- Casa > Rotina: a semana e o editor ---------- */
function viewRotina(){
  const box=el("div");
  box.append(el("p",{class:"note",style:"padding:4px 2px 0",text:"Missões fixas que aparecem sozinhas no dia certo, no quadro amarelo de Tarefas. Qualquer pessoa da casa pode mudar."}));
  if(R.erro)box.append(el("p",{class:"note err",text:"A rotina ainda não foi ativada no servidor. Por enquanto o app mostra só as missões do lixo. Avise o Thiago."}));
  const hoje=diaSemanaSP();const lista=ativos();
  box.append(el("h2",null,"Semana",el("small",{text:lista.length===1?"1 missão fixa":lista.length+" missões fixas"})));
  box.append(el("div",{class:"semana"},ORDEM_SEMANA.map(d=>{
    const ms=lista.filter(x=>(x.dias||[]).includes(d));
    return el("div",{class:"dia"+(d===hoje?" hoje":"")},
      el("div",{class:"dia-n"},DIAS_CURTO[d],d===hoje?el("small",{text:"hoje"}):null),
      ms.length?el("div",{class:"dia-m"},ms.map(x=>el("span",{class:"rot-chip"+(d===hoje&&feitaHoje(x.id)?" feita":""),style:"--c:"+(CATCOR[x.cat]||CATCOR.casa),text:x.nome})))
        :el("div",{class:"dia-vazio",text:"Nada fixo"}));
  })));
  box.append(el("h2",null,"Missões fixas",el("small",{text:"toque para mudar"})));
  if(lista.length)box.append(el("div",{class:"tasks rot-lista"},lista.slice().sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR")).map(x=>el("div",{class:"task",style:"--c:"+(CATCOR[x.cat]||CATCOR.casa)},
    el("div",{class:"tmain"},el("div",{class:"tcat"},CAT[x.cat]||"Casa"),el("div",{class:"tname",text:x.nome}),
      el("div",{class:"meta",text:freqTxt(x.dias||[])+" · "+x.pts+" pts"+(x.quem?" · mudada por "+x.quem:"")})),
    el("button",{type:"button",class:"btn",onclick:()=>editar(x)},"Mudar")))));
  else box.append(el("p",{class:"note",text:"Nenhuma missão fixa. Crie a primeira abaixo."}));
  const fora=(R.itens||[]).filter(x=>x.ativa===false);
  if(fora.length){const d=el("details",null,el("summary",{text:"Fora da rotina ("+fora.length+")"}));
    d.append(el("div",{class:"tasks"},fora.map(x=>el("div",{class:"task"},el("div",{class:"tmain"},el("div",{class:"tname",text:x.nome}),el("div",{class:"meta",text:freqTxt(x.dias||[])+" · "+x.pts+" pts"})),
      el("button",{type:"button",class:"btn",onclick:()=>salvar(x.id,{...x,ativa:true},"Voltou pra rotina")},"Voltar")))));box.append(d)}
  box.append(el("div",{style:"padding-top:18px"},el("button",{type:"button",class:"btn",style:"width:100%;padding:12px",onclick:()=>editar(null)},"+ Nova missão fixa")));
  return box;
}

function editar(x){
  if(!S.eu){escolherPessoa();return}
  if(R.erro){toast("A rotina ainda não foi ativada no servidor. Avise o Thiago.",true);return}
  const dias=new Set(x?x.dias:[]);
  const nome=el("input",{id:"rot-nome",type:"text",maxlength:"40",placeholder:"Ex.: Regar as plantas",value:x?x.nome:""});
  const pts=el("select",{id:"rot-pts"},PONTOS.map(p=>el("option",{value:String(p),selected:(x?x.pts:10)===p},p+" pts")));
  const cat=el("select",{id:"rot-cat"},Object.keys(CAT).map(k=>el("option",{value:k,selected:(x?x.cat:"casa")===k},CAT[k])));
  const msg=el("div",{class:"err"});
  const pick=el("div",{class:"dias-pick",role:"group","aria-label":"Dias da semana"},ORDEM_SEMANA.map(d=>{
    const b=el("button",{type:"button","aria-pressed":dias.has(d)?"true":"false","aria-label":DIAS_LONGO[d],onclick:()=>{dias.has(d)?dias.delete(d):dias.add(d);b.setAttribute("aria-pressed",dias.has(d)?"true":"false")}},DIAS_CURTO[d]);
    return b}));
  const ok=el("button",{type:"button",class:"btn stamp",onclick:async()=>{
    const n=nome.value.trim().replace(/\s+/g," ");
    if(!n){msg.textContent="Escreva o nome da missão.";return}
    if(!dias.size){msg.textContent="Escolha pelo menos um dia.";return}
    const id=x?x.id:"rot-"+slug(n)+"-"+Math.random().toString(36).slice(2,6);
    ok.disabled=true;
    const certo=await salvar(id,{nome:n,pts:Number(pts.value),cat:cat.value,dias:[...dias].sort(),ativa:true},x?"Rotina atualizada":"Missão criada");
    if(certo)fecharModal();else{ok.disabled=false;msg.textContent="Não consegui salvar. Verifique a internet e tente de novo."}
  }},"Salvar");
  const acoes=[el("button",{type:"button",class:"btn",onclick:fecharModal},"Cancelar"),ok];
  if(x)acoes.unshift(el("button",{type:"button",class:"btn perigo",onclick:async()=>{if(await salvar(x.id,{...x,ativa:false},"Saiu da rotina"))fecharModal()}},"Tirar"));
  modal(el("h3",{text:x?"Mudar missão fixa":"Nova missão fixa"}),
    el("div",{class:"rot-form"},
      el("label",{for:"rot-nome"},"O que fazer"),nome,
      el("label",null,"Em quais dias"),pick,
      el("div",{class:"dupla"},el("div",null,el("label",{for:"rot-pts"},"Vale"),pts),el("div",null,el("label",{for:"rot-cat"},"Categoria"),cat))),
    el("p",{class:"note",style:"padding:10px 0 0",text:"Quem fizer manda foto, como nas outras tarefas. Pontos já ganhos não mudam."}),
    msg,el("div",{class:"actions"},acoes));
  if(!x)setTimeout(()=>nome.focus(),50);
}
async function salvar(id,x,aviso){
  try{
    await S.db.doc("rotina/"+id).set({nome:x.nome,pts:x.pts,cat:x.cat||"casa",dias:x.dias,ativa:x.ativa!==false,quem:S.eu,quando:Date.now()});
    toast(aviso,true);return true;
  }catch(e){erroEscrita(e);return false}
}

/* ---------- liga no app ---------- */
GRUPOS.casa.abas.splice(1,0,["rotina","Rotina"]);
VIEWS.rotina=viewRotina;
function boot(db){
  db.collection("rotina").onSnapshot(s=>{
    R.erro=false;
    if(s.empty&&!s.metadata.fromCache&&!R.semeou){ // primeira vez: copia as missões do lixo para a coleção
      R.semeou=true;const b=db.batch();
      for(const m of PADRAO)b.set(db.doc("rotina/"+m.id),{nome:m.nome,pts:m.pts,cat:m.cat,dias:m.dias,ativa:true,quem:"Thiago",quando:Date.now()});
      b.commit().catch(()=>{});return;
    }
    if(s.empty)return;
    R.itens=s.docs.map(d=>({id:d.id,...d.data()}));aplicar();render();
  },()=>{R.erro=true;if(S.tab==="rotina")render()});
}
window.Rotina={freqTxt,ativos};
if(S.db)boot(S.db);else{const iv=setInterval(()=>{if(S.db){clearInterval(iv);boot(S.db)}},300)}
})();
