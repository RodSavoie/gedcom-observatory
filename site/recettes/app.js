'use strict';
const $=s=>document.querySelector(s);
const shapes={
 book:'<path d="M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15"/>',
 heart:'<path d="M20.7 5.8a5.45 5.45 0 0 0-7.7 0l-1 1-1-1a5.45 5.45 0 1 0-7.7 7.7L12 22l8.7-8.5a5.45 5.45 0 0 0 0-7.7Z" transform="translate(1 0) scale(.92)"/>',
 letter:'<rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="m3 6 8 6a1.6 1.6 0 0 0 2 0l8-6"/>',
 shuffle:'<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3.6-1.5 5-3.3M14 9c1.5-2 2.6-3 4-3h3m-3-3 3 3-3 3"/>',
 search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
 chapters:'<path d="M4 4v16M9 4v16M14 5l5 15M13.5 4l3-1 5.5 16-3 1"/>',
 sort:'<path d="M5 4v16m-3-3 3 3 3-3M10 5h12M10 10h9m-9 5h6"/>',
 down:'<path d="m5 9 7 7 7-7"/>',
 grid:'<g fill="currentColor" stroke="none">'+[3,13].flatMap(x=>[3,13].map(y=>'<rect width="8" height="8" rx="1.5" x="'+x+'" y="'+y+'"/>')).join('')+'</g>',
 list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h1m-1 7h1m-1 7h1"/>',
 x:'<path d="M5 5l14 14M5 19 19 5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 print:'<path d="M6 8V3h12v5M6 17H2V8h20v9h-4M6 13h12v8H6zM18 10.5h1"/>',
 people:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0m-1-15a3 3 0 0 1 0 6m2 3c3 1 5 3 5 6"/>'
};
function icon(k){return `<svg class="ico ${k}" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${shapes[k]}</svg>`}
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
$('#search button[type=submit]').insertAdjacentHTML('beforeend',icon('search'));
$('#search button[type=submit]').setAttribute('aria-label','Rechercher');
const short=['Patrimoine familial','Déjeuners et brunchs','Soupes et chaudrées','Plats principaux','Salades et accompagnements','Sauces et condiments','Entrées et collations','Desserts et douceurs','Un peu de tout','Fêtes et traditions'];
const art=[3,32,43,21,48,50,29,37,5,46];
const storage={
 get(k,def){try{return JSON.parse(localStorage.getItem('maman.v1.'+k))??def}catch{return def}},
 set(k,v){try{localStorage.setItem('maman.v1.'+k,JSON.stringify(v))}catch{}}
};
const favs=new Set(storage.get('favoris',[])),checks=new Set();
const q=$('#q'),chapter=$('#chapter'),sort=$('#sort'),modal=$('#modal'),results=$('#results');
let favOnly=false,view=storage.get('vue','grid'),current=0;
livre.chapters.forEach((name,i)=>chapter.add(new Option(name,i)));
const plain=s=>s.toLocaleLowerCase('fr-CA').replaceAll('œ','oe').replaceAll('æ','ae').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const words=s=>plain(s).split(/ +/).map(w=>w.length>3?w.replace(/s$/,''):w);
for(const r of livre.recipes){
 r.times=readTimes(r.meta);
 r.slug=r.id+'-'+plain(r.title).replaceAll(' ','-');
 r.index=[r.title, r.ingredients.map(x=>x.h||x).join(' '),[r.subtitle,r.intro,livre.chapters[r.chapter],...r.notes.map(x=>x.h||x)].join(' ')].map(plain);
}
// Only use published timing fields. Temperatures, servings and amounts aren't times.
function readTimes(meta){
 const times=[];
 for(let i=0;i<meta.length;i+=2){
  const label=meta[i], value=meta[i+1];
  if(!/\b(?:min|h)\b/i.test(value))continue;
  const pieces=value.replace(/^Env\.\s*|^Au moins\s*| par côté$| ou plus$/gi,'').split(/\s+à\s+/);
  const mins=pieces.map(t=>{
   const h=t.match(/^(\d+)\s*h(?:\s*(\d+))?$/);
   if(h)return +h[1]*60+Number(h[2]||0);
   return parseInt(t,10)*(/^\d+$/.test(t)&&/^\d+ h$/.test(pieces.at(-1))?60:1);
  });
  const kind=/^Prép/.test(label)?'prep':/^(Repos|Au frais|Levée|Marinade|Dessalage)/.test(label)?'wait':'cook';
  const title=kind==='prep'?'Prép.':label;
  times.push({kind, label:title, value:value.replace(/^Env\. /,''),lo:mins[0],hi:/au moins|ou plus/i.test(value)?Infinity:mins.at(-1)});
 }
 return times;
}
function searchTerms(input){
 let t=input.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const id=t.match(/^(?:#|n[°ºo]|numero|recette\s*(?:n[°ºo]|#)?)\s*(\d+)$/);
 if(id)return {id:+id[1],terms:[]};
 if(/\s\d+$/.test(t)&&livre.recipes.some(r=>r.index[0].includes(plain(t))))return {terms:words(input)};
 const kind=t.match(/\b(prep(?:aration)?|cuisson|cook(?:ing)?|repos|marinade|au four|mijotage)\b/);
 const op=t.match(/<=|>=|[<>≤≥]|\b(?:moins de|plus de|au plus|au moins|maximum|max|minimum|ou moins|ou plus|jusqu[ '’]a)\b/);
 const match=t.match(/\b(\d+)\s*(?:(?:heures?|hrs?|h)\s*(\d{1,2})?\s*(?:minutes?|mins?)?|minutes?|mins?|m)\b/);
 const number=match||t.match(/\b\d+\b/);
 if(!number||(!match&&!kind&&!op&&!/^\d+$/.test(t)&&!/(?:^|\s)\d+$/.test(t)))return {terms:words(input)};
 const minutes=match&&/h/.test(match[0])?Number(match[1])*60+Number(match[2]||0):Number(match?match[1]:number[0]);
 t=t.replace(number[0],' ');
 if(kind)t=t.replace(kind[0],' ');
 if(op)t=t.replace(op[0],' ');
 t=t.replace(/\b(de|en|temps|duree|time|des|pour|approx|minutes?|mins?)\b/g,' ');
 const part=kind?.[0]||'';
 const scope=part.startsWith('prep')?'prep':/cuisson|cook/.test(part)?'cook':'';
 const spec=/^(repos|marinade|au four|mijotage)$/.test(part)?part:'';
 const mode=op?.[0]||'';
 function test(d){
  if((scope&&d.kind!==scope)||(spec&&!plain(d.label).startsWith(spec)))return false;
  if(['<','moins de'].includes(mode))return d.hi<minutes;
  if(['>','plus de'].includes(mode))return d.lo>minutes;
  if(['>=','≥','au moins','minimum','ou plus'].includes(mode))return d.lo>=minutes;
  if(mode)return d.hi<=minutes;
  return minutes>=d.lo&&minutes<=(Number.isFinite(d.hi)?d.hi:d.lo);
 }
 return {terms:words(t).filter(Boolean),test,minutes};
}
let activeQuery;
function matched(){
 activeQuery=searchTerms(q.value);
 const {terms,test,id}=activeQuery;
 const rows=livre.recipes.filter(r=>{
  if((favOnly&&!favs.has(r.id))||(chapter.value&&r.chapter!==Number(chapter.value)))return false;
  if(id!==undefined)return id===r.id;
  if(test&&!r.times.some(test))return false;
  return terms.every(w=>r.index.some(s=>s.includes(w)));
 });
 if(sort.value!=='book')rows.sort((a,b)=>a.title.localeCompare(b.title,'fr-CA')*(sort.value==='az'?1:-1));
 else if(q.value.trim()){
  const score=r=>terms.reduce((v,w)=>v+r.index.findIndex(t=>t.includes(w)),0)*10+(test?r.times.find(test).kind==='prep'?0:1:0);
  rows.sort((a,b)=>score(a)-score(b));
 }
 return rows;
}

function like(r,cls='save'){
 const state=favs.has(r.id),label=state?'Retirer des favoris':'Ajouter aux favoris';
 return `<button class="${cls}" data-like="${r.id}" aria-pressed="${state}" title="${label}" aria-label="${label} · ${r.title}">${icon('heart')}</button>`
}
function card(r,i){
 const m=r.meta,prep=m.findIndex(t=>/^Prép/.test(t)),serv=m[0]==='Portions'?m[1]+(m[1]==='1'?' portion':' portions'):m[0]==='Rendement'?m[1]:'';
 const hit=activeQuery.test&&r.times.find(activeQuery.test);
 const time=hit?hit.label+' '+hit.value:prep>=0?'Prép. '+m[prep+1].replace(/^Env\. /,''):m[4]==='Cuisson'?'Cuisson '+m[5]:'';
 return `<div class="card"><a href="#${r.slug}"><span class="photo"><img src="images/${r.image}" alt="" loading="${i<4?'eager':'lazy'}" decoding="async"></span><div class="copy"><span class="eyebrow">${short[r.chapter]}</span><h3>${r.title}</h3><div class="rowmeta">${time?icon('clock')+'<span class="time-text">'+time+'</span>':icon('book')+'Nº '+r.id}${serv&&serv.length<22?'<b>·</b><span class="yield">'+icon('people')+' '+serv+'</span>':''}</div></div></a>${like(r)}</div>`
}
function favCount(){$('#favcount').textContent=favs.size||''}
function render(){
 const rows=matched();
 $('#clear').hidden=!q.value;
 const help=$('#time-help');
 help.hidden=!activeQuery.test;
 if(activeQuery.test){
  const n=activeQuery.minutes;
  const example=/^\d+$/.test(q.value.trim())&&n>0&&n<=livre.recipes.length;
  help.innerHTML=example?'Durées en minutes · <button type="button" data-action="byNumber">Voir la fiche nº '+n+'</button>':'Durées indiquées sur les fiches, plages comprises.';
 }
 $('#label').textContent=favOnly?'Mes favoris':q.value.trim()?'Résultats':chapter.value?short[chapter.value]:'Toutes les recettes';
 $('#count').textContent=rows.length;
 $('#count').setAttribute('aria-label',rows.length+' fiche'+(rows.length>1?'s':''));
 $('#fav').setAttribute('aria-pressed',favOnly);
 $('#recipes').classList.toggle('active',!favOnly);
 $('#chosen').textContent=chapter.value?short[chapter.value]:'Tous les chapitres';
 chapter.parentElement.classList.toggle('filtered',!!chapter.value);
 $('#sortname').textContent=sort.selectedOptions[0].text;
 favCount();
 results.innerHTML=rows.map(card).join('')||`<div class="empty"><img src="images/art5.png" alt=""><h3>${favOnly&&!favs.size?'Vos favoris sont encore vides':'Aucune recette trouvée'}</h3><p>${favOnly&&!favs.size?'Touchez le cœur sur une recette pour la retrouver ici.':'Essayez un autre ingrédient ou changez de chapitre.'}</p><button class="primary" data-action="home">Voir toutes les recettes</button></div>`;
 setView(view);
}
function setView(v){
 view=v;
 results.classList.toggle('list',v==='list');
 document.querySelectorAll('.switch button').forEach(b=>b.setAttribute('aria-pressed',v===b.dataset.action));
}
function gotoList(){ $('#collection').scrollIntoView({block:'start'}); }
function reset(fav=false){q.value='';chapter.value='';sort.value='book';favOnly=fav;render()}
q.addEventListener('input',render);
chapter.onchange=sort.onchange=render;
$('#search').onsubmit=e=>{e.preventDefault();q.blur();render();gotoList()};
const related={18:[117,86],40:[110,111,112,41],41:[110,111,112,40],110:[40,41,111,112],111:[110,40,41,112],112:[110,111,40,41],113:[114,115,58,85,96],114:[115,85,58],115:[114,85],116:[117,58,86],117:[86,58,18],118:[73,74,75,76,77,78],119:[73,74,75,76,77,78]};
function group(r,k){
 let n=0;
 return r[k].map(item=>{
 if(item.h)return '<h4>'+item.h+'</h4>';
 if(k==='notes')return '<p>'+item+'</p>';
 let id=r.id+'-'+k+'-'+(++n);
 return `<label><input type="checkbox" data-task="${id}" ${checks.has(id)?'checked':''}>${k==='steps'?'<b>'+n+'</b>':''}<span>${item}</span></label>`
 }).join('');
}
function recipe(r){
 const pair=r.meta.map((m,i,a)=>i%2?'':`<div><small>${m}</small><span>${a[i+1]}</span></div>`).join('');
 const extra=r.extra?`<img class="snap" src="images/${r.extra}" alt="Souvenir de famille"> `:'';
 return `<div class="intro"><img class="cover" role="button" aria-label="Agrandir la photo" aria-pressed="false" tabindex="0" data-action="zoom" src="images/${r.image}" alt="${r.title}"><div><div class="eyebrow">${short[r.chapter]} · Nº ${r.id}</div><h2 id="dialog-title">${r.title}</h2><p>${r.intro}</p></div></div>
 ${pair?'<div class="meta">'+pair+'</div>':''}
 ${r.ingredients.length&&r.steps.length?'<div class="jump"><button data-action="jumpIngredients">Ingrédients</button><button data-action="jumpSteps">Préparation</button></div>':''}
 <div class="columns ${r.ingredients.length?'':'single'}">
 ${r.ingredients.length?'<section class="ingredients"><h3>Ingrédients</h3>'+group(r,'ingredients')+extra+'</section>':''}
 <section class="steps">${r.steps.length?'<h3>Préparation</h3>'+group(r,'steps'):''}
 ${r.notes.length?'<div class="notes">'+(r.steps.length?'':'<h3>Notre menu</h3>')+group(r,'notes')+'</div>':''}</section></div>
 <aside class="advice"><img src="images/art${art[r.chapter]}.png" alt=""><div><h3>${r.tipTitle||'Petit conseil'}</h3><p>${r.tip}</p></div></aside>
 ${related[r.id]?'<h4 class="related">À retrouver dans le livre</h4><div class="more">'+related[r.id].map(n=>'<a href="#'+livre.recipes[n-1].slug+'">'+livre.recipes[n-1].title+'</a>').join('')+'</div>':''}`;
}
function openPage(){
 const hash=location.hash.slice(1),r=livre.recipes.find(x=>x.slug===hash),letter=hash==='maman';
 current=r?.id||0;
 if(!r&&!letter){modal.close();document.title='Des recettes et des souvenirs';return}
 modal.classList.toggle('letterview',letter);
 $('#detail').innerHTML=letter?`<div class="letter"><h2 id="dialog-title">Un mot de maman</h2><img src="images/art4.png" alt="">${livre.letter.slice(0,-1).map(p=>'<p>'+p+'</p>').join('')}<div class="signature">Maman</div></div>`:recipe(r);
 $('#actions').innerHTML=(r?like(r,'like'):'')+'<button data-action="print" aria-label="Imprimer" title="Imprimer">'+icon('print')+'</button>';
 document.title=(letter?'Un mot de maman':r.title)+' | Des recettes et des souvenirs';
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
 $('.close').focus({preventScroll:true});
}
function navigate(hash){
 if(modal.open)history.replaceState(history.state,'',hash);
 else history.pushState({inBook:true},'',hash);
 openPage();
}
function closePage(){
 if(history.state?.inBook)history.back();
 else{history.replaceState(null,'',location.pathname+location.search);openPage()}
}
window.addEventListener('popstate',openPage);
modal.oncancel=e=>{e.preventDefault();closePage()};
modal.addEventListener('change',e=>{const k=e.target.dataset.task;if(k)e.target.checked?checks.add(k):checks.delete(k)});
modal.addEventListener('keydown',e=>{if(e.target.classList.contains('cover')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click()}});
modal.addEventListener('click',e=>{
 if(e.target!==modal)return;
 const b=modal.getBoundingClientRect();
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closePage()
});
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-action],[data-like],a[href^="#"]');
 if(!target||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 const {action,like:id}=target.dataset;
 if(id){
 const n=Number(id);
 favs.has(n)?favs.delete(n):favs.add(n);storage.set('favoris',[...favs]);
 favCount();
 document.querySelectorAll('[data-like="'+n+'"]').forEach(b=>{
 const label=favs.has(n)?'Retirer des favoris':'Ajouter aux favoris';
 b.setAttribute('aria-pressed',favs.has(n));b.title=label;b.setAttribute('aria-label',label+' · '+livre.recipes[n-1].title)
 });
 if(favOnly)render();return
 }
 if(!action){
 if(target.classList.contains('skip'))return;
 e.preventDefault();navigate(target.getAttribute('href'));return
 }
 e.preventDefault();
 switch(action){
 case 'home':reset();window.scrollTo(0,0);break;
 case 'top':window.scrollTo(0,0);break;
 case 'favorites':reset(!favOnly);gotoList();break;
 case 'random':{const a=livre.recipes.filter(x=>x.steps.length&&x.ingredients.length);navigate('#'+a[Math.floor(Math.random()*a.length)].slug);break}
 case 'byNumber':q.value='#'+activeQuery.minutes;render();gotoList();break;
 case 'jumpIngredients':case 'jumpSteps':{
  const block=modal.querySelector(action==='jumpIngredients'?'.ingredients':'.steps');
  modal.scrollTop+=block.getBoundingClientRect().top-modal.querySelector('.dialogbar').getBoundingClientRect().bottom-12;
  break;
 }
 case 'clear':q.value='';render();q.focus();break;
 case 'grid':case 'list':storage.set('vue',action);setView(action);break;
 case 'close':closePage();break;
 case 'print':window.print();break;
 case 'zoom':{const big=target.classList.toggle('large');target.setAttribute('aria-pressed',big);target.setAttribute('aria-label',big?'Réduire la photo':'Agrandir la photo');break}
 }
});
render();openPage();

