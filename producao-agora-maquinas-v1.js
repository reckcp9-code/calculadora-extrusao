(function(){
'use strict';
if(window.DF_PRODUCAO_AGORA_MAQUINAS_V3)return;window.DF_PRODUCAO_AGORA_MAQUINAS_V3=true;

const CAD_KEY='df_producao_cadastros_v1';
const AUTO_KEY='df_producao_ops_auto_v1';
const OPS_KEY='df_producao_ops_setores_test_v3';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const compact=s=>norm(s).replace(/[^a-z0-9]+/g,'');
const machineKey=s=>{
  const k=compact(s);
  if(!k)return'';
  if(k.includes('utz'))return'picotadeira-utz';
  if(k.includes('usn'))return'picotadeira-usn';
  if(k.includes('mkb'))return'picotadeira-mkb';
  if(k.includes('vm250roll')||k.includes('vm250'))return'picotadeira-vm-250-roll';
  if((k.includes('sacoleira')&&k.includes('flex900'))||k.includes('sacoleiraflex900'))return'sacoleira-flex-900';
  if((k.includes('picotadeira')&&k.includes('vm900'))||k==='vm900')return'picotadeira-vm-900';
  if(k.includes('blocadora')&&(k.includes('flex900')||k.includes('vm900')))return'blocadora-flex-900';
  if(k.includes('blocadora'))return k;
  return k
};
// O cadastro antigo pode trazer "SACOLEIRA VM 900 FLEX" como nome duplicado.
 // Este alias serve SOMENTE à soma da tela AGORA; não altera OPs nem cadastros.
 const agoraMachineKey=s=>compact(s)==='sacoleiravm900flex'?'sacoleira-flex-900':machineKey(s);
 const isLegacyFlexDuplicate=s=>compact(s)==='sacoleiravm900flex';
 const normId=v=>String(v||'').trim().toUpperCase().replace(/\s+/g,'');
const num=v=>{if(typeof window.DFParsePtNumber==='function')return window.DFParsePtNumber(v);let s=String(v??'').trim().replace(/\s/g,'');if(!s)return 0;if(s.includes(',')&&s.includes('.'))s=s.replace(/\./g,'').replace(',','.');else s=s.replace(',','.');const n=parseFloat(s);return Number.isFinite(n)?n:0};
const fmt=v=>Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
function read(k,f){try{return JSON.parse(localStorage.getItem(k)||JSON.stringify(f))}catch(e){return f}}
function write(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}
function localDay(d){const x=d instanceof Date?d:new Date(d);if(isNaN(x.getTime()))return'';return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')}
function today(){return localDay(new Date())}
function recordDay(r){const explicit=String(r?.productionDay||'').trim();if(/^\d{4}-\d{2}-\d{2}$/.test(explicit))return explicit;const vals=[r?.completedAt,r?.autoUpdatedAt,r?.closedAt,r?.createdAt,r?.date];for(const v of vals){if(!v)continue;const s=String(v||'').trim();if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;const d=localDay(v);if(d)return d}return''}
function monthNow(){return today().slice(0,7)}
function viewingMonth(){const v=String(localStorage.getItem('df_production_history_month_v1')||'');return /^\d{4}-(0[1-9]|1[0-2])$/.test(v)?v:monthNow()}
function monthOf(r){return monthBrazil(r?.completedAt||r?.confirmedAt||r?.closedAt,r?.localDate||r?.productionDay||r?.date)}
function monthLabel(m){const a=String(m||monthNow()).split('-'),d=new Date(Number(a[0]),Number(a[1])-1,1);return d.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}
function machines(){
 // Apenas máquinas do cadastro da Produção; uma única entrada por identidade.
 // Não recriar máquinas a partir de OPs antigas nem mostrar aliases duplicados.
 const catalog=read(CAD_KEY,{}),names=new Map();
 for(const sector of ['Picote','Sacoleira','Blocadora']){
  const row=catalog?.[sector];if(!row||!Array.isArray(row.machines))continue;
  const deleted=row.deletedMachines||{};
  for(const value of row.machines){
   const name=String(value||'').trim(),key=machineKey(name);
   if(!key||deleted[norm(name)]||isLegacyFlexDuplicate(name))continue;
   const previous=names.get(key);
   // FLEX 900 é o nome canônico; VM 900 é apenas alias histórico de baixa.
   if(!previous||(key==='blocadora-flex-900'&&compact(name)==='blocadoraflex900'))names.set(key,name);
  }
 }
 return [...names.values()].sort((a,b)=>a.localeCompare(b,'pt-BR',{sensitivity:'base',numeric:true}));
}
function completedRecords(){
  const autos=read(AUTO_KEY,[]),ops=read(OPS_KEY,[]),list=Array.isArray(ops)?ops:[],opMap=new Map(list.map(o=>[normId(o?.id),o])),out=[],seen=new Set();
  for(const r of Array.isArray(autos)?autos:[]){
    if(!r||r.status!=='ok')continue;
    const id=normId(r.opId||r.id),op=opMap.get(id)||null,key=id||('AUTO-'+out.length);
    if(seen.has(key))continue;
    seen.add(key);
    out.push({...r,opId:id,machine:String(r.machine||op?.machine||''),product:String(r.product||op?.product||''),measure:String(r.measure||op?.measure||''),operator:String(r.operator||op?.operator||''),shift:String(r.shift||op?.shift||''),completedAt:r.completedAt||r.autoUpdatedAt||r.createdAt||op?.autoUpdatedAt||op?.closedAt,productionDay:r.productionDay||localDay(r.completedAt||r.autoUpdatedAt||r.createdAt||op?.autoUpdatedAt||op?.closedAt)||r.date||''})
  }
  for(const op of list){
    const id=normId(op?.id),production=num(op?.autoProduction),scrap=num(op?.autoScrap);
    if(!id||seen.has(id)||!(production>0))continue;
    seen.add(id);
    out.push({id,opId:id,status:'ok',machine:String(op.machine||''),product:String(op.product||''),measure:String(op.measure||''),operator:String(op.operator||''),shift:String(op.shift||''),production,scrap,net:Math.max(0,production-scrap),createdAt:op.autoUpdatedAt||op.closedAt||op.createdAt,date:recordDay(op),completedAt:op.autoUpdatedAt||op.closedAt||op.createdAt,productionDay:localDay(op.autoUpdatedAt||op.closedAt||op.createdAt)||'',recoveredFromOp:true})
  }
  return out
}
function totalsFor(machine){const key=machineKey(machine),month=viewingMonth();return completedRecords().filter(r=>machineKey(r.machine)===key&&monthOf(r)===month).reduce((t,r)=>({production:t.production+num(r.production),scrap:t.scrap+num(r.scrap)}),{production:0,scrap:0})}
function monthRecords(m){return (officialCache||[]).filter(r=>monthOf(r)===m)}
function grouped(records,keyFn,keyFnNorm){const map=new Map(),kn=typeof keyFnNorm==='function'?keyFnNorm:norm;records.forEach(r=>{const originalName=String(keyFn(r)||'').trim()||'Não informado';const name=kn===machineKey&&machineKey(originalName)==='blocadora-flex-900'?'BLOCADORA FLEX 900':originalName;const k=kn(name)||'nao-informado';const cur=map.get(k)||{name,production:0,scrap:0};cur.production+=num(r.production);cur.scrap+=num(r.scrap);map.set(k,cur)});return [...map.values()].sort((a,b)=>b.production-a.production||a.name.localeCompare(b.name,'pt-BR'))}

let editingId='';
function addStyle(){if($('dfAgoraMachinesCss'))return;const s=document.createElement('style');s.id='dfAgoraMachinesCss';s.textContent=`
#dfPAPaneNow>.dfPACard{padding:16px}#dfPAPaneNow>.dfPACard>h3{font-size:22px;margin:0 0 6px}.dfAgoraSub{color:#94a3b8;font-size:12px;margin-bottom:12px}.dfAgoraMachine{border:1px solid #334155;background:#0f172a;border-radius:17px;padding:15px;margin-top:10px}.dfAgoraMachineName{font-size:18px;font-weight:950;color:#f8fafc;margin-bottom:11px}.dfAgoraTotals{display:grid;grid-template-columns:1fr 1fr;gap:9px}.dfAgoraKpi{border:1px solid #263244;background:#111827;border-radius:14px;padding:13px}.dfAgoraKpi span{display:block;color:#94a3b8;font-size:10px;font-weight:800}.dfAgoraKpi b{display:block;color:#fff;font-size:21px;margin-top:5px}.dfAgoraEmpty{border:1px dashed #475569;border-radius:15px;padding:16px;color:#94a3b8;text-align:center;margin-top:10px}.dfPAEditBtn,.dfPAMonthPdfBtn{width:100%;border:1px solid #f5a000;background:#241600;color:#ffd36a;border-radius:13px;padding:13px 9px;margin-top:9px;font:950 13px/1.15 system-ui}.dfPAEditModal{position:fixed;inset:0;z-index:1000003;background:#020617f2;display:none;overflow:auto;padding:18px}.dfPAEditModal.on{display:block}.dfPAEditBox{max-width:560px;margin:40px auto;background:#111827;border:1px solid #334155;border-radius:20px;padding:16px}.dfPAEditBox h3{margin:0 0 5px;font-size:22px}.dfPAEditInfo{color:#94a3b8;font-size:12px;line-height:1.45;margin-bottom:12px}.dfPAEditGrid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.dfPAEditGrid label{display:block;color:#cbd5e1;font-size:11px;margin:0 0 5px}.dfPAEditGrid input{width:100%;border:1px solid #334155;background:#0f172a;color:#fff;border-radius:12px;padding:13px;font-size:17px}.dfPAEditSave,.dfPAEditClose{width:100%;min-height:50px;border-radius:13px;padding:12px;margin-top:10px;font:950 13px/1.15 system-ui}.dfPAEditSave{border:1px solid #16a34a;background:#0c321c;color:#86efac}.dfPAEditClose{border:1px solid #475569;background:#0f172a;color:#e2e8f0}.dfPAEditMsg{margin-top:9px;font-size:12px;font-weight:850}.dfPAEditMsg.bad{color:#fca5a5}.dfPAEditMsg.ok{color:#86efac}#dfPAPaneMonth #dfPAMonthReport>.dfPAList,#dfPAPaneMonth #dfPAMonthReport [data-op-id],#dfPAPaneMonth #dfPAMonthReport [data-view]{display:none!important}#dfPAPaneMonth #dfPAMonthReport>.dfPATiny{display:none!important}@media(max-width:480px){.dfPAEditGrid{grid-template-columns:minmax(0,1fr)}.dfPAEditBox{margin:16px auto}}`;document.head.appendChild(s)}
function monthBrazil(timestamp,fallback){
 const d=new Date(timestamp||'');
 if(Number.isFinite(d.getTime()))return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).format(d);
 const s=String(fallback||'');return /^\d{4}-(0[1-9]|1[0-2])/.test(s)?s.slice(0,7):'';
}
let officialCache=null,officialAt=0,officialTeam='',officialLoading=null;
async function officialMonthly(force=false){
 const api=window.DFProducaoEquipeOnline,team=api?.team?.();
 if(!team?.teamId||typeof api.officialRecords!=='function')throw Error('Aguardando conexão com a equipe de Produção');
 if(!force&&officialCache&&officialTeam===team.teamId&&Date.now()-officialAt<10000)return officialCache;
 if(officialLoading)return officialLoading;
 officialLoading=api.officialRecords().then(rows=>{
  const seen=new Set();const records=rows.filter(r=>{const id=String(r.opCode||'').trim().toUpperCase();if(!id||seen.has(id))return false;seen.add(id);return true}).map(r=>({opId:r.opCode,machine:r.machine||'',product:r.productName||'',production:num(r.production),scrap:num(r.scrap),completedAt:r.completedAt||r.localDate||'',month:monthBrazil(r.completedAt,r.localDate),status:'ok'}));
  officialCache=records;officialAt=Date.now();officialTeam=team.teamId;return records;
 }).finally(()=>{officialLoading=null});return officialLoading;
}
async function render(){if(!$('dfPAPaneNow')?.classList.contains('on'))return;
 const pane=$('dfPAPaneNow'),box=$('dfPANowList');if(!pane||!box||!pane.classList.contains('on'))return;
 addStyle();const title=pane.querySelector('.dfPACard>h3');if(title)title.textContent='Produção mensal por máquina';
 let records;try{records=await officialMonthly()}catch(err){box.innerHTML='<div class="dfAgoraEmpty">Não foi possível consultar a produção oficial no D1. Verifique a conexão e toque em AGORA novamente.</div>';return}
 if(!pane.classList.contains('on'))return;
 const currentMonth=viewingMonth(),totals=new Map();
 records.forEach(r=>{if(monthOf(r)!==currentMonth)return;const key=agoraMachineKey(r.machine);if(!key)return;const t=totals.get(key)||{production:0,scrap:0};t.production+=num(r.production);t.scrap+=num(r.scrap);totals.set(key,t)});
 const list=machines(),getTotal=machine=>totals.get(agoraMachineKey(machine))||{production:0,scrap:0};
 const visible=new Set(list.map(agoraMachineKey));const unassigned=[...totals].filter(([key])=>!visible.has(key)).reduce((a,[,v])=>({production:a.production+v.production,scrap:a.scrap+v.scrap}),{production:0,scrap:0});
 const overall=[...totals.values()].reduce((a,v)=>({production:a.production+v.production,scrap:a.scrap+v.scrap}),{production:0,scrap:0});
 const card=(name,t)=>'<div class="dfAgoraMachine"><div class="dfAgoraMachineName">'+esc(name)+'</div><div class="dfAgoraTotals"><div class="dfAgoraKpi"><span>PRODUÇÃO TOTAL</span><b>'+fmt(t.production)+' kg</b></div><div class="dfAgoraKpi"><span>APARA</span><b>'+fmt(t.scrap)+' kg</b></div></div></div>';
 const html='<div class="dfAgoraSub">D1 oficial • '+esc(monthLabel(currentMonth))+' • TOTAL '+fmt(overall.production)+' kg • APARA '+fmt(overall.scrap)+' kg</div>'+list.map(machine=>card(machine,getTotal(machine))).join('')+(unassigned.production||unassigned.scrap?card('OPs sem máquina ativa no cadastro (verificar)',unassigned):'')+(!list.length&&!overall.production?'<div class="dfAgoraEmpty">Nenhuma máquina cadastrada.</div>':'');
 if(box.innerHTML!==html)box.innerHTML=html;
}
function ensureEditModal(){addStyle();let m=$('dfPAEditModal');if(m){if(!$('dfPAEditMachine')){const grid=m.querySelector('.dfPAEditGrid');if(grid){const wrap=document.createElement('div');wrap.style.margin='12px 0';wrap.innerHTML='<label for="dfPAEditMachine" style="display:block;margin-bottom:7px;color:#cbd5e1">MÁQUINA QUE PRODUZIU A OP</label><select id="dfPAEditMachine" style="width:100%;min-height:48px;background:#0f172a;color:#fff;border:1px solid #334155;border-radius:12px;padding:12px;font-size:16px"></select>';grid.parentNode.insertBefore(wrap,grid)}}return m}m=document.createElement('div');m.id='dfPAEditModal';m.className='dfPAEditModal';m.innerHTML='<div class="dfPAEditBox"><h3>Editar OP pronta</h3><div id="dfPAEditInfo" class="dfPAEditInfo"></div><div style="margin:12px 0"><label for="dfPAEditMachine" style="display:block;margin-bottom:7px;color:#cbd5e1">MÁQUINA QUE PRODUZIU A OP</label><select id="dfPAEditMachine" style="width:100%;min-height:48px;background:#0f172a;color:#fff;border:1px solid #334155;border-radius:12px;padding:12px;font-size:16px"></select></div><div class="dfPAEditGrid"><div><label>PRODUÇÃO TOTAL (kg)</label><input id="dfPAEditProduction" inputmode="decimal"></div><div><label>APARA (kg)</label><input id="dfPAEditScrap" inputmode="decimal"></div></div><button id="dfPAEditSave" class="dfPAEditSave" type="button">✅ SALVAR E MANTER EM PRONTAS</button><button id="dfPAEditClose" class="dfPAEditClose" type="button">FECHAR</button><div id="dfPAEditMsg" class="dfPAEditMsg"></div></div>';document.body.appendChild(m);$('dfPAEditClose').onclick=closeEdit;$('dfPAEditSave').onclick=saveEdit;m.addEventListener('click',e=>{if(e.target===m)closeEdit()});return m}
function readyRecord(id){const k=normId(id),a=read(AUTO_KEY,[]);return (Array.isArray(a)?a:[]).find(r=>r&&r.status==='ok'&&(normId(r.id)===k||normId(r.opId)===k))||null}
function openEdit(id){machineOnly=false;const existing=$('dfPAEditModal');if(existing){existing.querySelector('h3').textContent='Editar OP pronta';existing.querySelector('.dfPAEditGrid').style.display='grid';$('dfPAEditSave').textContent='✅ SALVAR E MANTER EM PRONTAS'}const r=readyRecord(id);if(!r)return;editingId=normId(r.opId||r.id);ensureEditModal();$('dfPAEditInfo').innerHTML='<b>'+esc(r.machine||'OP')+'</b><br>'+esc(r.product||'')+(r.measure?' • '+esc(r.measure):'')+'<br>'+esc(editingId);const select=$('dfPAEditMachine');if(!select){editMsg('Atualize a página para carregar o seletor de máquinas.',false);return}const available=machines();const current=String(r.machine||'').trim();if(current&&!available.some(m=>machineKey(m)===machineKey(current)))available.unshift(current);select.innerHTML=available.map(m=>'<option value="'+esc(m)+'">'+esc(m)+'</option>').join('');select.value=available.find(m=>machineKey(m)===machineKey(current))||current;$('dfPAEditProduction').value=String(r.production??'').replace('.',',');$('dfPAEditScrap').value=String(r.scrap??'').replace('.',',');$('dfPAEditMsg').textContent='';$('dfPAEditModal').classList.add('on');document.documentElement.style.overflow='hidden';document.body.style.overflow='hidden';/* Não focar select automaticamente: no iPhone isso move a rolagem e a tela. */}
function closeEdit(){machineOnly=false;const m=$('dfPAEditModal');if(m)m.classList.remove('on');editingId='';document.documentElement.style.overflow='';document.body.style.overflow=''}
function editMsg(text,ok){const m=$('dfPAEditMsg');if(!m)return;m.className='dfPAEditMsg '+(ok?'ok':'bad');m.textContent=text}
let savingEdit=false;
async function saveEdit(){
 if(!editingId||savingEdit)return;
 const production=num($('dfPAEditProduction')?.value),scrap=num($('dfPAEditScrap')?.value);
 const machine=String($('dfPAEditMachine')?.value||'').trim();
 if(!machine||(!machines().some(m=>machineKey(m)===machineKey(machine))&&
   machineKey(machine)!==machineKey(readyRecord(editingId)?.machine)))
  return editMsg('Selecione uma máquina cadastrada.',false);
 if(!(production>0))return editMsg('Informe a produção total.',false);
 if(scrap<0||scrap>production)return editMsg('A apara precisa ficar entre 0 e a produção total.',false);
 const editOfficial=window.DFProducaoEquipeOnline?.editReadyCompletion;
 if(typeof editOfficial!=='function')return editMsg('Edição oficial indisponível. Atualize o aplicativo.',false);
 const id=editingId,btn=$('dfPAEditSave');
 savingEdit=true;if(btn){btn.disabled=true;btn.textContent='⏳ CONFIRMANDO EDIÇÃO...'}
 try{
  const r=await editOfficial(id,{production,scrap,machine});
  if(r?.state!=='ready')throw Error('D1 não confirmou a edição.');
  editMsg('✅ Produção e máquina atualizadas para toda a equipe.',true);
  // Não forçar mudança de aba nem posição da lista enquanto a edição está aberta.
  setTimeout(()=>{
   closeEdit();
   window.dispatchEvent(new CustomEvent('df-producao-team-synced',{detail:{editedOpId:id}}));
   render();
  },180);
 }catch(e){editMsg('⚠️ '+String(e?.message||e)+' Os valores anteriores foram preservados.',false)}
 finally{savingEdit=false;if(btn){btn.disabled=false;btn.textContent=machineOnly?'✅ SALVAR MÁQUINA E TRANSFERIR PRODUÇÃO':'✅ SALVAR E MANTER EM PRONTAS'}}
}
let machineOnly=false;
function openMachineEdit(id){openEdit(id);if(!$('dfPAEditModal')?.classList.contains('on'))return;machineOnly=true;const box=$('dfPAEditModal');box.querySelector('h3').textContent='Editar máquina da OP pronta';box.querySelector('.dfPAEditGrid').style.display='none';$('dfPAEditSave').textContent='✅ SALVAR MÁQUINA E TRANSFERIR PRODUÇÃO';}
function decorateReady(){const root=$('dfPAOkList');if(!root)return;root.querySelectorAll('.dfPAList').forEach(card=>{const del=card.querySelector('[data-pa-del]');if(!del)return;const id=del.getAttribute('data-pa-del')||'';let edit=card.querySelector('[data-pa-edit]');if(!edit){edit=document.createElement('button');edit.type='button';edit.className='dfPAEditBtn';edit.setAttribute('data-pa-edit',id);edit.textContent='EDITAR';card.insertBefore(edit,del)}else edit.setAttribute('data-pa-edit',id);let change=card.querySelector('[data-pa-machine-edit]');if(!change){change=document.createElement('button');change.type='button';change.className='dfPAEditBtn';change.setAttribute('data-pa-machine-edit',id);change.textContent='EDITAR MÁQUINA';edit.insertAdjacentElement('afterend',change)}else change.setAttribute('data-pa-machine-edit',id)})}
const periodDay=v=>{if(/^\d{4}-\d{2}-\d{2}$/.test(String(v)))return String(v);const d=new Date(v);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d):''};
function periodRange(){const start=$('dfPAReportStart')?.value,end=$('dfPAReportEnd')?.value;return start&&end&&start<=end?{start,end}:null}
function periodRecords(rows,r){return rows.filter(x=>{const d=periodDay(x.completedAt);return d&&d>=r.start&&d<=r.end})}
function periodLabel(r){return r.start.split('-').reverse().join('/')+' a '+r.end.split('-').reverse().join('/')}
let periodRequest=0;
async function renderPeriod(){const box=$('dfPAMonthReport');if(!box||!$('dfPAPaneMonth')?.classList.contains('on'))return;const token=++periodRequest,r=periodRange(),btn=$('dfPAMonthPdf');if(btn)btn.disabled=true;if(!r){box.textContent='Selecione um período válido.';return}box.textContent='Consultando produção oficial...';try{const rows=await officialMonthly();if(token!==periodRequest)return;const a=periodRecords(rows,r),p=a.reduce((t,x)=>t+num(x.production),0),s=a.reduce((t,x)=>t+num(x.scrap),0);box.innerHTML='<div class="dfPAKpis">'+[['PRODUÇÃO',fmt(p)+' kg'],['APARA',fmt(s)+' kg'],['LÍQUIDA',fmt(Math.max(0,p-s))+' kg'],['APARA (%)',fmt(p?s/p*100:0)+'%']].map(([k,v])=>'<div class="dfPAKpi"><span>'+k+'</span><b>'+v+'</b></div>').join('')+'</div>';if(btn)btn.disabled=false}catch(e){if(token===periodRequest)box.textContent='Não foi possível consultar o D1. Verifique a conexão.'}}
window.DFProductionPeriodRender=renderPeriod;
function ensurePeriodInputs(report){if($('dfPAReportStart'))return;const wrap=document.createElement('div');wrap.innerHTML='<label for="dfPAReportStart">Data inicial</label><input id="dfPAReportStart" type="date"><label for="dfPAReportEnd">Data final</label><input id="dfPAReportEnd" type="date"><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="dfPABtn gray" id="dfPAReportToday">Hoje</button><button type="button" class="dfPABtn gray" id="dfPAReportThis">Este mês</button><button type="button" class="dfPABtn gray" id="dfPAReportLast">Mês anterior</button></div>';report.before(wrap);const a=$('dfPAReportStart'),b=$('dfPAReportEnd'),set=(x,y)=>{a.value=x;b.value=y;renderPeriod()};a.onchange=b.onchange=renderPeriod;$('dfPAReportToday').onclick=()=>{const d=periodDay(new Date());set(d,d)};$('dfPAReportThis').onclick=()=>{const d=periodDay(new Date());set(d.slice(0,7)+'-01',d)};$('dfPAReportLast').onclick=()=>{const [y,m]=periodDay(new Date()).split('-').map(Number),d=new Date(Date.UTC(y,m-1,0,15)).toISOString().slice(0,10);set(d.slice(0,7)+'-01',d)};const d=periodDay(new Date());a.value=d.slice(0,7)+'-01';b.value=d;renderPeriod()}
function ensureMonthButton(){const pane=$('dfPAPaneMonth'),report=$('dfPAMonthReport');if(!pane||!report)return;ensurePeriodInputs(report);let btn=$('dfPAMonthPdf');if(!btn){btn=document.createElement('button');btn.id='dfPAMonthPdf';btn.type='button';btn.className='dfPAMonthPdfBtn';btn.textContent='GERAR RELATÓRIO';btn.onclick=generateMonthReport;report.insertAdjacentElement('afterend',btn)}}
async function generateMonthReport(){const range=periodRange();if(!range)return;const w=window.open('','_blank');if(!w){alert('Não foi possível abrir o relatório. Libere pop-ups e tente novamente.');return}try{await officialMonthly(true)}catch(e){w.close();alert('Sem acesso aos dados oficiais do D1. Tente atualizar a conexão.');return}const m=periodLabel(range),records=periodRecords(officialCache||[],range),totalProd=records.reduce((t,r)=>t+num(r.production),0),totalScrap=records.reduce((t,r)=>t+num(r.scrap),0),totalNet=Math.max(0,totalProd-totalScrap),byMachine=grouped(records,r=>r.machine||'Máquina não informada',machineKey),byProduct=grouped(records,r=>r.product||'Produto não informado',norm);const scrapPct=totalProd>0?totalScrap/totalProd*100:0;const pct=v=>Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';const machineRows=byMachine.length?byMachine.map((x,i)=>'<tr><td class="n">'+(i+1)+'</td><td class="name">'+esc(x.name)+'</td><td class="kg">'+fmt(x.production)+'</td><td class="kg">'+fmt(x.scrap)+'</td><td class="kg">'+pct(x.production>0?100*x.scrap/x.production:0)+'</td><td class="kg">'+fmt(Math.max(0,x.production-x.scrap))+'</td></tr>').join(''):'<tr><td colspan="6" class="empty">Nenhuma produção registrada neste mês.</td></tr>';const productRows=byProduct.length?byProduct.map((x,i)=>'<tr><td class="n">'+(i+1)+'</td><td class="name">'+esc(String(x.name||'').toLocaleUpperCase('pt-BR'))+'</td><td class="kg">'+fmt(x.production)+'</td><td class="kg">'+fmt(x.scrap)+'</td><td class="kg">'+pct(x.production>0?100*x.scrap/x.production:0)+'</td><td class="kg">'+fmt(Math.max(0,x.production-x.scrap))+'</td></tr>').join(''):'<tr><td colspan="6" class="empty">Nenhum produto registrado neste mês.</td></tr>';w.document.open();w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DF EXTRUSOR PRO — Fechamento por período</title><style>@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{margin:0;background:#edf2f9;color:#15243b;font:12px Arial,Helvetica,sans-serif}.sheet{width:min(1100px,100%);margin:18px auto;background:#fff;padding:28px 32px;box-shadow:0 6px 30px #10223f1b}.header{border-bottom:4px solid #e6a416;padding-bottom:16px;display:flex;justify-content:space-between;align-items:center;gap:15px}.brand{font-size:26px;font-weight:900;color:#10223f;letter-spacing:.5px}.brand span{color:#cf8f00}.subtitle{margin-top:5px;font-size:12px;letter-spacing:1.3px;font-weight:800;color:#65758c}.period{background:#10223f;color:#fff;border-radius:8px;padding:12px 18px;text-align:right}.period small{display:block;color:#c3d3eb;font-size:10px;letter-spacing:1px}.period b{display:block;font-size:15px;margin-top:4px;text-transform:capitalize}.section{margin:22px 0 10px;font-size:15px;color:#10223f;border-left:5px solid #e6a416;padding:4px 0 4px 10px}.cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.card{border:1px solid #dbe3ef;background:#f5f8fc;border-radius:8px;padding:14px;break-inside:avoid}.card small{display:block;font-size:10px;font-weight:800;color:#66758d;letter-spacing:.4px}.card strong{display:block;margin-top:7px;font-size:22px;color:#10223f;white-space:nowrap}.card.gold{background:#fff8e8;border-color:#e8c987}.card.gold strong{color:#996100}.explain{font-size:11px;color:#53647e;line-height:1.6;margin:9px 0 14px}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:11px}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}th{background:#10223f;color:white;font-size:10px;text-transform:uppercase;letter-spacing:.2px;padding:10px 8px;text-align:right}td{padding:9px 8px;border-bottom:1px solid #e0e7f0;vertical-align:top;overflow-wrap:anywhere}tbody tr:nth-child(even){background:#f3f7fc}th.name,td.name{text-align:left;width:35%;font-weight:600}th.n,td.n{width:4%;text-align:center}td.kg{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}tfoot td{background:#e9eff8;font-weight:900;border-top:2px solid #9daec8}tfoot td:first-child{text-align:right}.empty{text-align:center;color:#64748b}.foot{border-top:1px solid #dbe3ef;margin-top:22px;padding-top:11px;display:flex;justify-content:space-between;color:#68778f;font-size:10px}.actions{width:min(1100px,100%);margin:16px auto 0;display:flex;gap:10px}.actions button{background:#10223f;border:0;border-radius:8px;color:white;padding:12px 18px;font-weight:800}.actions button:first-child{background:#e6a416;color:#10223f}@media(max-width:700px){.sheet{padding:16px 10px;margin:8px auto}.header{align-items:flex-start}.brand{font-size:17px}.subtitle{font-size:9px}.period{padding:8px;min-width:105px}.period b{font-size:11px}.cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.card{padding:10px}.card strong{font-size:17px}.report-table{overflow-x:auto}table{min-width:700px}.actions{padding:0 8px;margin-top:8px}}@media print{body{background:#fff;print-color-adjust:exact;-webkit-print-color-adjust:exact}.actions{display:none}.sheet{width:100%;margin:0;padding:0;box-shadow:none}.report-table{overflow:visible}table{min-width:0}th,td{padding:7px 6px}.cards{grid-template-columns:repeat(4,minmax(0,1fr))}.section{break-after:avoid}.brand{font-size:24px}}</style></head><body><div class="actions"><button onclick="window.print()">IMPRIMIR / SALVAR PDF</button><button onclick="window.close()">FECHAR</button></div><main class="sheet"><header class="header"><div><div class="brand">DF EXTRUSOR <span>PRO</span></div><div class="subtitle">RELATÓRIO GERENCIAL DE PRODUÇÃO</div></div><div class="period"><small>FECHAMENTO DO PERÍODO</small><b>${esc(m)}</b></div></header><h2 class="section">Resumo geral do período</h2><div class="cards"><div class="card"><small>PRODUÇÃO BRUTA</small><strong>${fmt(totalProd)} kg</strong></div><div class="card"><small>APARA TOTAL</small><strong>${fmt(totalScrap)} kg</strong></div><div class="card"><small>PRODUÇÃO LÍQUIDA</small><strong>${fmt(totalNet)} kg</strong></div><div class="card gold"><small>ÍNDICE DE APARA</small><strong>${pct(scrapPct)}</strong></div></div><p class="explain">Produção bruta = total registrado nas baixas. Apara = perdas registradas. Produção líquida = produção bruta − apara. Índice de apara = apara ÷ produção bruta × 100.</p><h2 class="section">Desempenho por máquina</h2><div class="report-table"><table><thead><tr><th class="n">#</th><th class="name">Máquina</th><th>Produção (kg)</th><th>Apara (kg)</th><th>Apara (%)</th><th>Líquida (kg)</th></tr></thead><tbody>${machineRows}</tbody><tfoot><tr><td colspan="2">TOTAL DO PERÍODO</td><td class="kg">${fmt(totalProd)}</td><td class="kg">${fmt(totalScrap)}</td><td class="kg">${pct(scrapPct)}</td><td class="kg">${fmt(totalNet)}</td></tr></tfoot></table></div><h2 class="section">Desempenho por produto</h2><div class="report-table"><table><thead><tr><th class="n">#</th><th class="name">Produto</th><th>Produção (kg)</th><th>Apara (kg)</th><th>Apara (%)</th><th>Líquida (kg)</th></tr></thead><tbody>${productRows}</tbody></table></div><footer class="foot"><span>DF EXTRUSOR PRO • Relatório de produção por período</span><span>Emitido em ${new Date().toLocaleString('pt-BR')}</span></footer></main></body></html>`);w.document.close();setTimeout(()=>{try{w.focus();w.print()}catch(e){}},350)}
function boot(){addStyle();ensureEditModal();ensureMonthButton();document.addEventListener('click',e=>{const machineEdit=e.target.closest&&e.target.closest('[data-pa-machine-edit]');if(machineEdit){e.preventDefault();e.stopPropagation();openMachineEdit(machineEdit.getAttribute('data-pa-machine-edit'));return}const edit=e.target.closest&&e.target.closest('[data-pa-edit]');if(edit){e.preventDefault();e.stopPropagation();openEdit(edit.getAttribute('data-pa-edit'));return}if(e.target.closest&&e.target.closest('[data-pa-pane="now"]'))setTimeout(render,30);if(e.target.closest&&e.target.closest('[data-pa-pane="month"]'))setTimeout(()=>{ensureMonthButton();renderPeriod()},30)},false);window.addEventListener('storage',()=>{setTimeout(render,30);setTimeout(decorateReady,30);setTimeout(ensureMonthButton,30)});window.addEventListener('df-producao-catalog-local-changed',()=>setTimeout(render,20));window.addEventListener('df-producao-cadastros-sincronizados',()=>setTimeout(render,20));window.addEventListener('df-producao-auto-saved',()=>setTimeout(render,20));window.addEventListener('df-producao-team-synced',()=>setTimeout(render,30));window.addEventListener('df-production-month-changed',()=>setTimeout(render,30));/* Os botões EDITAR já são renderizados nos cartões: sem MutationObserver pesado. */setInterval(()=>{if(document.visibilityState==='hidden'||$('dfPAEditModal')?.classList.contains('on'))return;render();ensureMonthButton()},12000);setTimeout(()=>{render();decorateReady();ensureMonthButton()},200)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
window.addEventListener('pageshow',()=>setTimeout(()=>{render();decorateReady();ensureMonthButton()},150),true);
})();
