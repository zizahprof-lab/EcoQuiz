'use strict';
/* Vue d'ensemble de la classe pour un quiz :
 * chiffres clés, réussite par question (avec l'erreur la plus fréquente)
 * et grille élèves × questions. Calculé sur la dernière tentative de chaque élève.
 * Seuils : 75 % et plus = acquis, 40 à 74 % = à consolider, moins de 40 % = non compris.
 */
(()=>{
 const css=`
#quizOverview{margin:6px 0 22px}
#quizOverview .qoMetrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:8px 0 18px}
#quizOverview .qoMetric{background:#f5f3ff;border-radius:12px;padding:12px 14px}
#quizOverview .qoMetric small{display:block;font-size:12px;color:#5b5a72}
#quizOverview .qoMetric b{display:block;font-size:24px;color:#2e1065;margin-top:2px}
#quizOverview .qoMetric.alert b{color:#b91c1c}
#quizOverview .qoHead{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
#quizOverview .qoHead h3{margin:8px 0}
#quizOverview .qoSort button{font-size:12px;padding:7px 10px}
#quizOverview .qoSort button.on{background:#4c1d95!important;color:#fff!important;border-color:#4c1d95!important}
#quizOverview .qoLegend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:#5b5a72;margin:4px 0 10px}
#quizOverview .qoLegend i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:5px;vertical-align:-1px}
#quizOverview .qoRow{display:grid;grid-template-columns:40px minmax(0,1fr) minmax(90px,170px) 54px;gap:12px;align-items:center;padding:9px 0;border-bottom:1px solid #ece9f7}
#quizOverview .qoRow b.qn{color:#4c1d95}
#quizOverview .qoPrompt{color:#1e293b;font-size:13px;line-height:1.35}
#quizOverview .qoErr{font-size:12px;color:#64748b;margin-top:3px}
#quizOverview .qoBar{height:13px;border-radius:7px;background:#eeedf3;overflow:hidden}
#quizOverview .qoBar i{display:block;height:100%;border-radius:7px}
#quizOverview .qoPct{font-size:12px;font-weight:700;text-align:center;border-radius:7px;padding:3px 0}
#quizOverview .qoGridWrap{overflow-x:auto;margin-top:4px;padding-bottom:4px}
#quizOverview .qoGrid{display:grid;gap:3px;font-size:11px;color:#334155;min-width:min-content}
#quizOverview .qoGrid .c{height:20px;border-radius:3px;min-width:16px}
#quizOverview .qoGrid .h{text-align:center;font-weight:700;color:#4c1d95}
#quizOverview .qoGrid .n{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;align-self:center;padding-right:6px}
#quizOverview .qoGrid .s{align-self:center;text-align:right;font-weight:700;white-space:nowrap}
#quizOverview .qoGrid .p{text-align:center;font-weight:700;font-size:10px}
#quizOverview .qoNote{font-size:12px;color:#64748b;margin:8px 0 0}
`;
 const st=document.createElement('style');st.textContent=css;document.head.append(st);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const level=p=>p>=75?{bar:'#16a34a',bg:'#dcfce7',fg:'#166534'}:p>=40?{bar:'#f59e0b',bg:'#fef3c7',fg:'#92400e'}:{bar:'#dc2626',bg:'#fee2e2',fg:'#991b1b'};
 const fr=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:1});
 let sortByFail=false,last=null;

 function render(){
  const box=document.getElementById('quizOverview');if(!box||!last)return;
  const {qs,attempts,responses,students,byId}=last;
  // Dernière tentative de chaque élève
  const latest=new Map();
  [...attempts].sort((a,b)=>new Date(b.completed_at)-new Date(a.completed_at)).forEach(a=>{if(!latest.has(a.learner_id))latest.set(a.learner_id,a)});
  const lat=[...latest.values()];
  if(!lat.length||!qs.length){box.innerHTML='<h3>Vue d’ensemble de la classe</h3><p class="qoNote">Aucune participation pour l’instant : la vue d’ensemble apparaîtra dès le premier quiz terminé.</p>';return}
  const ids=new Set(lat.map(a=>a.id));
  const resp=new Map();// attemptId -> Map(questionId -> response)
  responses.forEach(r=>{if(!ids.has(r.attempt_id))return;if(!resp.has(r.attempt_id))resp.set(r.attempt_id,new Map());resp.get(r.attempt_id).set(r.question_id,r)});
  const n=lat.length;
  const stats=qs.map((q,i)=>{
   let ok=0;const wrong={};
   lat.forEach(a=>{const r=resp.get(a.id)?.get(q.id);if(!r)return;if(r.is_correct)ok++;else if(r.answer_index!=null)wrong[r.answer_index]=(wrong[r.answer_index]||0)+1});
   const top=Object.entries(wrong).sort((x,y)=>y[1]-x[1])[0];
   return {i,q,pct:Math.round(ok/n*100),err:top?{text:(q.options||[])[top[0]],count:top[1]}:null};
  });
  const avg=lat.reduce((s,a)=>s+(a.max_score?a.score/a.max_score*20:0),0)/n;
  let good=0,total=0;lat.forEach(a=>{qs.forEach(q=>{total++;if(resp.get(a.id)?.get(q.id)?.is_correct)good++})});
  const red=stats.filter(s=>s.pct<40).length;
  const list=sortByFail?[...stats].sort((a,b)=>a.pct-b.pct||a.i-b.i):stats;
  const learners=lat.map(a=>({a,name:byId[a.learner_id]||'Élève'})).sort((x,y)=>(typeof ecoquizCompareFamilyNames==='function'?ecoquizCompareFamilyNames(x.name,y.name):x.name.localeCompare(y.name,'fr')));
  const cols='minmax(90px,150px) repeat('+qs.length+',minmax(16px,1fr)) 50px';
  let grid='<div></div>'+qs.map((_,i)=>'<div class="h">Q'+(i+1)+'</div>').join('')+'<div class="s">Note</div>';
  learners.forEach(({a,name})=>{
   grid+='<div class="n" title="'+esc(name)+'">'+esc(name)+'</div>'+qs.map((q,i)=>{const r=resp.get(a.id)?.get(q.id);const bg=!r?'#eeedf3':r.is_correct?'#86d39b':'#f4a3a3';return '<div class="c" style="background:'+bg+'" title="'+esc(name)+' · Q'+(i+1)+' : '+(!r?'pas répondu':r.is_correct?'juste':'faux')+'"></div>'}).join('')+'<div class="s">'+fr(a.max_score?a.score/a.max_score*20:0)+'/20</div>';
  });
  grid+='<div class="n"><b>Classe</b></div>'+stats.map(s=>'<div class="p" style="color:'+level(s.pct).fg+'">'+s.pct+'%</div>').join('')+'<div></div>';
  box.innerHTML=
   '<h3>Vue d’ensemble de la classe</h3>'+
   '<div class="qoMetrics">'+
    '<div class="qoMetric"><small>Moyenne de la classe</small><b>'+fr(avg)+'/20</b></div>'+
    '<div class="qoMetric"><small>Taux de bonnes réponses</small><b>'+(total?Math.round(good/total*100):0)+' %</b></div>'+
    '<div class="qoMetric"><small>Participants</small><b>'+n+' / '+(students.length||n)+'</b></div>'+
    '<div class="qoMetric'+(red?' alert':'')+'"><small>Questions à retravailler</small><b>'+red+'</b></div>'+
   '</div>'+
   '<div class="qoHead"><h3>Réussite par question</h3><div class="qoSort"><button type="button" class="secondary'+(sortByFail?'':' on')+'" data-sort="0">Ordre du quiz</button> <button type="button" class="secondary'+(sortByFail?' on':'')+'" data-sort="1">Les plus ratées d’abord</button></div></div>'+
   '<div class="qoLegend"><span><i style="background:#16a34a"></i>Acquis (75 % et plus)</span><span><i style="background:#f59e0b"></i>À consolider (40 à 74 %)</span><span><i style="background:#dc2626"></i>Non compris (moins de 40 %)</span></div>'+
   list.map(s=>{const c=level(s.pct);return '<div class="qoRow"><b class="qn">Q'+(s.i+1)+'</b><div><div class="qoPrompt">'+esc(s.q.prompt)+'</div>'+(s.pct<75&&s.err?'<div class="qoErr">Erreur la plus fréquente : « '+esc(s.err.text)+' » ('+s.err.count+' élève'+(s.err.count>1?'s':'')+')</div>':'')+'</div><div class="qoBar"><i style="width:'+s.pct+'%;background:'+c.bar+'"></i></div><span class="qoPct" style="background:'+c.bg+';color:'+c.fg+'">'+s.pct+' %</span></div>'}).join('')+
   '<h3 style="margin-top:22px">Grille élèves × questions</h3>'+
   '<div class="qoLegend"><span><i style="background:#86d39b"></i>Juste</span><span><i style="background:#f4a3a3"></i>Faux</span><span><i style="background:#eeedf3"></i>Pas répondu</span></div>'+
   '<div class="qoGridWrap"><div class="qoGrid" style="grid-template-columns:'+cols+'">'+grid+'</div></div>'+
   '<p class="qoNote">Calculé sur la dernière tentative de chaque élève.</p>';
  box.querySelectorAll('[data-sort]').forEach(b=>b.addEventListener('click',()=>{sortByFail=b.dataset.sort==='1';render()}));
 }
 window.ecoquizOverview=(qs,attempts,responses,students,byId)=>{
  last={qs:qs||[],attempts:attempts||[],responses:responses||[],students:students||[],byId:byId||{}};
  try{render()}catch(e){console.error('Vue d’ensemble',e)}
 };
})();
