'use strict';
const $=s=>document.querySelector(s);
const shapes={
 cart:'<path d="M2 3h3l3 13h11l3-10H6M9.5 20a1 1 0 1 0-2 0 1 1 0 1 0 2 0M20 20a1 1 0 1 0-2 0 1 1 0 1 0 2 0"/>',
 clipboard:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>',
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
// Search-only titles in book order. Keep the visible recipe in its original language.
const englishNames=[
 "Traditional Acadian boiled dinner salt pork vegetables",
 "Chicken fricot soup stew with dumplings",
 "Hungarian chicken with egg noodles",
 "Acadian meat pie",
 "Traditional Acadian grated potato dumplings poutine rapee",
 "Smoked salmon scrambled egg croissants",
 "Homemade pancakes crepes",
 "Greek yogurt berry bowl",
 "Vanilla berry smoothie",
 "Avocado egg toast",
 "Ham and cheese egg muffins",
 "Creamy seafood bisque soup",
 "Clam chowder soup",
 "Macaroni beef tomato soup",
 "Shrimp wonton soup",
 "Chili con carne",
 "Four star Texas chili",
 "Grandma split pea soup",
 "Fresh tagliatelle with Argentine pink shrimp",
 "Baked Hawaiian chicken thighs",
 "Chicken fettuccine Alfredo",
 "Seafood lasagna",
 "Lasagna",
 "Clam macaroni casserole",
 "Chinese macaroni",
 "Meatloaf meat loaf",
 "Beer can chicken",
 "Maple Dijon mustard chicken",
 "Seafood pesto pasta",
 "One pot shrimp pasta",
 "Shepherds shepherd s pie cottage pie",
 "Beef pork vegetable stew",
 "Creamy mushroom orzo chicken",
 "Instant pot baked beans with pork",
 "Korean beef bibimbap",
 "Mexican beef cauliflower rice",
 "Mushroom pork chops with potatoes",
 "Lime pork chops",
 "Chicken with mushroom sauce",
 "Lobster ravioli",
 "Beef ravioli",
 "Lemon garlic shrimp",
 "Crispy Parmesan Dijon mustard haddock",
 "Maple Dijon mustard salmon",
 "Lemon herb tilapia",
 "Beef vegetable stir fry stirfry",
 "Apple Dijon mustard pork",
 "Shrimp pasta with rose pink sauce",
 "Garlic lemon lobster linguine",
 "Chicken meatballs in rose sauce",
 "Chicken rice power bowls",
 "Salmon or tuna poke bowls",
 "Salmon with mayonnaise and Dijon mustard",
 "Tuna noodle casserole",
 "Sheet pan chicken shawarma",
 "Easy instant pot barbecue bbq ribs",
 "Creamy Tuscan garlic shrimp",
 "Mashed potatoes",
 "Potato salad",
 "Super 7 spinach salad",
 "Caprese pasta salad",
 "Apple pecan goat cheese salad",
 "Avocado cucumber chickpea salad with Greek lemon dressing",
 "Black bean corn salsa",
 "Spinach salad dressing",
 "Tuna chickpea salad",
 "Chicken avocado salad",
 "Greek quinoa with avocado and shrimp",
 "Oven baked chicken fried rice",
 "Hash brown potato casserole hashbrowns",
 "Mediterranean lemon herb chicken salad",
 "Spaghetti sauce",
 "Comeback sauce",
 "Honey mustard sauce",
 "Cowboy butter sauce",
 "Avocado ranch dressing",
 "Sweet and sour sauce",
 "Lemon basil aioli",
 "Quick rose pink sauce",
 "Lemon Dijon dressing",
 "Homemade barbecue bbq sauce",
 "Danny burger sauce",
 "Homemade salsa",
 "Garlic sauce",
 "Turkey or chicken gravy",
 "Grandma ham gravy",
 "Homemade taco chili seasoning blend",
 "Pickled red onions",
 "Mediterranean Greek seasoning blend",
 "Lobster roll sandwich",
 "Tuna melt sandwich",
 "Vegetarian vegetable pate spread",
 "Barbecue bbq chicken wings",
 "Garden tomato bacon lettuce sandwich BLT",
 "Carole chocolate fudge",
 "Maple apple crisp crumble",
 "Creamy Skor apple dip",
 "No bake cherry cheesecake cheese cake",
 "Island cake with pineapple frosting icing",
 "Homemade brownies",
 "Chocolate avocado pudding",
 "Sex in a pan",
 "Banana chocolate chip muffins",
 "Blueberry muffins",
 "Apple muffins with crumble topping",
 "Roast chicken for salads and wraps",
 "Basic pizza dough",
 "Donair meat",
 "Nacho dip",
 "Homemade fresh pasta",
 "Ravioli assembly",
 "Cooking ravioli",
 "Christmas and Thanksgiving meals",
 "Roast turkey or chicken",
 "Turkey stuffing",
 "Easter dinner",
 "Grandma maple ham",
 "Raclette",
 "Fondue"
];
const englishChapters=['Acadian heritage family traditions','Breakfast brunch','Soup chowder','Main dish course dinner','Salad side dish','Sauces condiments','Appetizer starter snack lunch','Dessert sweets','Other basics','Holidays traditions'];
const glossary=[["noodle","nouille"],
["egg","oeuf"],
["pasta","pate a lasagne|pates|macaroni|ravioli|linguine|fettuccine|nouille|tagliatelle|vermicelle|fusilli|spaghetti|orzo"],
["lasagna","lasagne"],
["rice","riz"],
["oat oatmeal","avoine"],
["whole","entier|entiere"],["wheat","ble"],
["flour","farine"],
["spelt","epeautre"],
["dough","pate"],
["bread","pain|baguette"],
["breadcrumb","chapelure|miette de pain|panko"],
["crust","abaisse|croute"],
["yeast","levure"],
["baking powder","poudre a pate"],
["baking soda","bicarbonate"],
["cornstarch","fecule de mai"],
["starch","fecule"],
["sugar","sucre|cassonade"],
["brown sugar","cassonade"],
["icing sugar","sucre a glacer"],
["maple","erable"],
["syrup","sirop"],
["honey","miel"],
["molasses","melasse"],
["vanilla","vanille"],
["cocoa","cacao"],
["chocolate","chocolat"],
["marshmallow","guimauve"],
["chip","pepite|croustille"],
["cracker","biscuit graham"],
["nut","noix|pacane|amande"],
["walnut","noix de grenoble"],
["pecan","pacane"],
["almond","amande"],
["seed","graine"],
["sunflower","tournesol"],
["pumpkin","citrouille"],
["sesame","sesame"],
["poppy","pavot"],
["milk","lait"],
["butter","beurre"],
["margarine","margarine"],
["cheese","fromage|cheddar|parmesan|feta|ricotta|gruyere|bocconcini"],
["cream","creme"],
["sour cream","creme sure"],
["whipped cream","cool whip|creme fouettee"],
["cream cheese","fromage a la creme"],
["yogurt yoghurt","yogourt"],
["greek","grec|grecque"],
["goat","chevre"],
["meat","viande|poulet|boeuf|porc|dinde|jambon|saucisse|bacon|bifteck|surlonge"],
["chicken","poulet"],
["thigh","cuisse"],
["breast","poitrine"],
["wing","aile"],
["drumstick","pilon"],
["turkey","dinde"],
["pork","porc|bacon|jambon"],
["chop","cotelette"],
["rib","cote levee"],
["ham","jambon"],
["sausage","saucisse"],
["beef","boeuf|bifteck|surlonge"],
["steak","bifteck|surlonge"],
["tenderloin","filet de porc"],
["ground minced","hache|hachee"],
["seafood","fruit de mer|homard|crevette|petoncle|palourde|coque"],
["fish","poisson|morue|tilapia|saumon|thon|aiglefin"],
["shrimp prawn","crevette"],
["scallop","petoncle"],
["lobster","homard"],
["clam","palourde|coque"],
["haddock","aiglefin"],
["cod","morue"],
["salmon","saumon"],
["tuna","thon"],
["smoked","fume|fumee"],
["stock broth","bouillon"],
["gravy","sauce brune|suc de cuisson"],
["beer","biere"],
["wine","vin"],
["water","eau"],
["vegetable veggie","legume"],
["potato potatoes","patate|pomme de terre"],
["sweet potato","patate douce"],
["onion","oignon"],
["scallion","oignon vert"],
["shallot","echalote"],
["garlic","ail"],
["carrot","carotte"],
["turnip rutabaga","navet"],
["cabbage","chou"],
["bean","feve|haricot"],
["pea","pois"],
["chickpea garbanzo","pois chiche"],
["snap","mange tout"],
["corn","mai"],
["cauliflower","chou fleur"],
["broccoli","brocoli"],
["asparagus","asperge"],
["celery","celeri"],
["cucumber","concombre"],
["zucchini courgette","courgette"],
["lettuce","laitue"],
["greens","verdure"],
["spinach","epinard"],
["mushroom","champignon"],
["pepper","poivre|poivron|piment"],
["bell pepper","poivron"],
["tomato tomatoes","tomate|passata"],
["pickle","cornichon"],
["avocado","avocat"],
["fruit","fruit"],
["berry berries","petit fruit|bleuet|fraise|canneberge"],
["blueberry blueberries","bleuet"],
["cranberry cranberries","canneberge"],
["strawberry strawberries","fraise"],
["cherry cherries","cerise"],
["banana","banane"],
["apple","pomme"],
["applesauce","compote de pomme"],
["pineapple","ananas"],
["mango","mangue"],
["mandarin","mandarine"],
["lemon","citron"],
["juice","jus"],
["zest","zeste"],
["oil","huile"],
["vinegar","vinaigre"],
["mustard","moutarde"],
["soy","soya"],
["mayo","mayonnaise"],
["dressing","vinaigrette"],
["salt","sel"],
["black","noir|noire"],
["white","blanc|blanche"],
["red","rouge"],
["green","vert|verte"],
["yellow","jaune"],
["sweet","doux|douce|sucre|sucree"],
["hot spicy","piquant|piquante|epicee|fort"],
["spice seasoning","epice|assaisonnement"],
["herb","herbe|basilic|origan|persil|romarin|sarriette|ciboulette|thym|aneth|estragon|sauge"],
["bay leaf","laurier"],
["savory savoury","sarriette"],
["thyme","thym"],
["parsley","persil"],
["basil","basilic"],
["chive","ciboulette"],
["oregano","origan"],
["ginger","gingembre"],
["cilantro coriander","coriandre"],
["rosemary","romarin"],
["dill","aneth"],
["tarragon","estragon"],
["sage","sauge"],
["marjoram","marjolaine"],
["cinnamon","cannelle"],
["nutmeg","muscade"],
["clove","girofle|gousse"],
["powder","poudre"],
["fresh","frais|fraiche"],
["frozen","surgele|surgelee|congele|congelee"],
["dried","seche|sechee"],
["protein","proteine"],
["collagen","collagene"],
["low sodium","faible teneur en sel|faible en sodium|reduit en sodium|reduite en sodium"],
["light","legere"],
["unsalted","non sale|non salee"]];

const vocabulary=new Map();
const tokens=s=>words(s).filter(Boolean);
for(const r of livre.recipes){
 r.lex=r.index.map((field,i)=>{
  field=field.replace(/\bc a (soupe|the)\b/g,' ');
  const fr=' '+tokens(field).join(' ')+' ';
  const en=glossary.filter(([key,alts])=>alts.split('|').some(a=>{
   const source=key==='apple'?fr.replaceAll(' pomme de terre ',' '):fr;
   return source.includes(' '+a+' ');
  })).map(([key])=>key);
  if(!i)en.push(englishNames[r.id-1]||'');
  if(i===2)en.push(englishChapters[r.chapter]);
  const terms=[...new Set(tokens(field+' '+en.join(' ')))];
  for(const w of terms)if(w.length>=3&&/^[a-z]+$/.test(w))vocabulary.set(w,Math.max(vocabulary.get(w)||0,3-i));
  return terms;
 });
}
// Compare prefixes too, so a transposition needn't wait for the complete word.
function typoCost(a,b,limit){
 let row=Array.from({length:b.length+1},(_,j)=>j),prev;
 for(let i=1;i<=a.length;i++){
  const next=[i];
  for(let j=1;j<=b.length;j++){
   next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+Number(a[i-1]!==b[j-1]));
   if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])next[j]=Math.min(next[j],prev[j-2]+1);
  }
  prev=row;row=next;
 }
 return Math.min(...row.slice(Math.max(1,a.length-limit)));
}
const fuzzyCache=new Map();
function alternatives(w){
 if(fuzzyCache.has(w))return fuzzyCache.get(w);
 if(w.length<4||w.length>32||!/^[a-z]+$/.test(w))return [];
 const limit=w.length>=7?2:1;
 let best=Infinity,out=[];
 for(const [word,weight] of vocabulary){
  if(word.length<w.length-limit)continue;
  const d=typoCost(w,word.slice(0,w.length+limit),limit);
  if(!d||d>limit)continue;
  const cost=d*100+(word[0]!==w[0]?6:0)+Math.abs(word.length-w.length)*2-weight;
  if(cost<best){best=cost;out=[]}
  if(cost===best)out.push(word);
 }
 if(fuzzyCache.size>240)fuzzyCache.clear();
 fuzzyCache.set(w,out);return out;
}
function lookup(query,pool,order='book'){
 const {terms,test,id}=query;
 const usable=pool.filter(r=>id!==undefined?id===r.id:!test||r.times.some(test));
 const keys=terms.filter(w=>w&&!(terms.length>1&&['with','and','of','the','et','aux','au','de','des','du','a','l','d','s','en','or'].includes(w)));
 if(!keys.length&&terms.length)keys.push(...terms.filter(Boolean));
 const exact=new Set(['ham','corn','ail','apple','egg','pea','nut','rice','bean','oil','milk','salt','pie','jam','cod','pork','herb','tea','soup','butter','bread']);
 const find=approx=>{
  const options=keys.map(w=>[w,...(approx?alternatives(w):[])]);
  const matches=[];
  for(const r of usable){
   let score=0,corrected=[],ok=true;
   for(const choices of options){
    let pick='';
    for(const [j,w] of choices.entries()){
     const i=r.lex.findIndex(field=>field.some(t=>t===w||(!exact.has(w)&&t.startsWith(w))));
     if(i>=0){score+=i+(j?10:0);pick=w;break}
    }
    if(!pick){ok=false;break}
    if(pick!==choices[0])corrected.push(pick);
   }
   if(ok)matches.push({r,score:score*10+(test&&r.times.find(test).kind!=='prep'?1:0),corrected});
  }
  return matches;
 };
 let hits=find(false);
 if(!hits.length&&keys.length)hits=find(true);
 hits.sort((a,b)=>a.score-b.score);
 query.correction=hits[0]?.corrected.join(' · ')||'';
 if(order!=='book')hits.sort((a,b)=>a.r.title.localeCompare(b.r.title,'fr-CA')*(order==='az'?1:-1));
 return hits.map(h=>h.r);
}
let activeQuery;
function matched(){
 activeQuery=searchTerms(q.value);
 return lookup(activeQuery,livre.recipes.filter(r=>(!favOnly||favs.has(r.id))&&(!chapter.value||r.chapter===Number(chapter.value))),sort.value);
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
 $('#spelling').hidden=!activeQuery.correction;
 $('#spelling').textContent=activeQuery.correction?'Résultats proches de « '+activeQuery.correction+' »':'';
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
 ${r.ingredients.length?'<div class="cartToggle"><button data-action="ingredientAdd"></button><button data-action="openMarket">Voir la liste</button></div>':''}
 <div class="columns ${r.ingredients.length?'':'single'}">
 ${r.ingredients.length?'<section class="ingredients"><h3>Ingrédients</h3>'+group(r,'ingredients')+extra+'</section>':''}
 <section class="steps">${r.steps.length?'<h3>Préparation</h3>'+group(r,'steps'):''}
 ${r.notes.length?'<div class="notes">'+(r.steps.length?'':'<h3>Notre menu</h3>')+group(r,'notes')+'</div>':''}</section></div>
 <aside class="advice"><img src="images/art${art[r.chapter]}.png" alt=""><div><h3>${r.tipTitle||'Petit conseil'}</h3><p>${r.tip}</p></div></aside>
 ${related[r.id]?'<h4 class="related">À retrouver dans le livre</h4><div class="more">'+related[r.id].map(n=>'<a href="#'+livre.recipes[n-1].slug+'">'+livre.recipes[n-1].title+'</a>').join('')+'</div>':''}`;
}
function openPage(){
 const hash=location.hash.slice(1),r=livre.recipes.find(x=>x.slug===hash),letter=hash==='maman';
 if(hash==='epicerie'){showMarket();return}
 modal.classList.remove('market');
 current=r?.id||0;
 if(!r&&!letter){modal.close();document.title='Des recettes et des souvenirs';return}
 modal.classList.toggle('letterview',letter);
 $('#detail').innerHTML=letter?`<div class="letter"><h2 id="dialog-title">Un mot de maman</h2><img src="images/art4.png" alt="">${livre.letter.slice(0,-1).map(p=>'<p>'+p+'</p>').join('')}<div class="signature">Maman</div></div>`:recipe(r);
 updateBasket();
 $('#actions').innerHTML=(r&&r.ingredients.length?'<button data-action="openMarket" title="Liste d’épicerie" aria-label="Liste d’épicerie">'+icon('cart')+'</button>':'')+(r?like(r,'like'):'')+'<button data-action="print" aria-label="Imprimer" title="Imprimer">'+icon('print')+'</button>';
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
 case 'top':toTop();break;
 default:marketAction(action,target);break;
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
// One batch per recipe. Preserve the printed line for every merged amount.
const marketRecipes=livre.recipes.filter(r=>r.ingredients.some(i=>typeof i==='string'));
const selected=new Set(storage.get('courses',[]).filter(id=>marketRecipes.some(r=>r.id===id)));
const bought=new Set(storage.get('panier',[]));
const departments=['Fruits et légumes','Viandes et volailles','Poissons et fruits de mer','Produits laitiers et œufs','Boulangerie','Surgelés','Épicerie et conserves','Huiles, sauces et condiments','Épices et assaisonnements','Pâtisserie et collations','À vérifier à la maison'];
function aisle(s){
 const t=plain(s).replace(/^un peu de /,'').replace(/^un peu d /,'');
 if(/^(eau\b(?!.* ou )|suc[s]? de cuisson|jus de cuisson|le reste|jus des ananas|du jus de mandarine|l os du|matiere grasse|legumes rotis|bouillon de cuisson)/.test(t))return 10;
 if(/surgel|congele|cool whip|edamame/.test(t))return 5;
 if(/^(?:produit )?(?:huile|vinaigr|sauce(?! tomate)|salsa|moutarde|mayonnaise|ketchup|sriracha|miracle whip|pesto|miel|sirop|goutte|cornichon|petits cornichon|olive|jus de petits)/.test(t))return 7;
 if(/^(sel|poivre|sarriette|paprika|assaisonnement|origan|epice|poudre (?!a pate)|flocon.*piment|piment rouge broye|muscade|graines? de coriandre|cumin|cannelle|une pincee|pincee|feuilles? de laurier|clou|ail en poudre)|seche\b|sechees?\b/.test(t)&&!/tomates|levure|pates|linguines|canneberges/.test(t))return 8;
 if(/bouillon|soupe a l oignon|creme de (champignon|celeri|poulet)|en conserve|pate de tomate|puree de tomate|passata|sauce tomate|^boite.*(?:tomate|mais|haricot|champignon|pois|ananas|mandarine)|^(riz|macaroni|tagliatelle|linguine|fettuccine|nouille|pates|fusilli|cheveux d ange|orzo|quinoa|pois jaune|pois chiche|petits haricot|mais en creme|chapelure panko|panko|biere|vin |canette|farce)/.test(t))return 6;
 if(/^(crevet|petite.*crevet|grosse.*crevet|petoncle|chair de homard|homard|poisson|saumon|thon|oeufs de poisson)|palourde|filet.*(saumon|tilapia|aiglefin)|boite.*thon|jus de coque/.test(t))return 2;
 if(/^(oeuf|gros oeuf|fromage|creme|beurre|lait|cheddar|ricotta|feta|parmesan|yogourt)|fromage (a la creme|rape)/.test(t))return 3;
 if(/poulet|boeuf|porc|bacon|saucisse|bifteck|surlonge|dinde|jambon/.test(t))return 1;
 if(/pain|baguette|croissant|abaisse|tortilla/.test(t))return 4;
 if(/farine|sucre|avoine|cassonade|chocolat|cacao|noix|pacane|amande|levure|fecule|bicarbonate|poudre a pate|vanille|extrait|melasse|biscuit|caramel|pouding|gateau|guimauve|pepite|granola|garniture pour tarte|canneberge|compote/.test(t))return 9;
 if(/patate|pomme|oignon|^ail\b|gousse|bulbe|chou|laitue|feve|epinard|tomate|lime|citron|piment|brocoli|echalote|gingembre|avocat|carotte|navet|courgette|concombre|poivron|fruit|champignon|asperge|celeri|haricot vert|germe|legume|verdure|pois mange|ciboulette|persil|thym|basilic|romarin|aneth|coriandre|fraise|banane|mangue|kiwi/.test(t))return 0;
 return 6;
}
const fractions={'⅛':3,'¼':6,'⅓':8,'⅜':9,'½':12,'⅝':15,'⅔':16,'¾':18,'⅞':21};
const unitNames={'tasse':'tasse','tasses':'tasse','c. à soupe':'c. à soupe','c. à thé':'c. à thé','gousse':'gousse','gousses':'gousse','branche':'branche','branches':'branche','tranche':'tranche','tranches':'tranche','botte':'botte','bottes':'botte','boîte':'boîte','boîtes':'boîte','bouteille':'bouteille','bouteilles':'bouteille','paquets':'paquet','paquet':'paquet','sacs':'sac','sac':'sac','contenants':'contenant','contenant':'contenant','g':'g','oz':'oz','lb':'lb','kg':'kg','ml':'mL'};
function amount(n){
 const rest=n%24,whole=Math.floor(n/24);
 if(!rest)return String(whole);
 let x=rest,y=24;
 while(y)[x,y]=[y,x%y];
 return (whole?whole+' ':'')+(Object.keys(fractions).find(f=>fractions[f]===rest)||rest/x+'/'+24/x);
}
function splitLine(line){
 if(line.startsWith('Vinaigrette : '))return line.slice(14).replace(' et du poivre',', poivre').split(', ');
 if(line.startsWith('Garnitures : '))return line.slice(13).split(', ').map(x=>x.replace(' (au goût)','')+' (garniture au goût)');
 if(line.startsWith('Sel, poivre et matière'))return ['Sel','Poivre','Matière grasse pour le moule'];
 if(line==='Sarriette, sel et poivre au goût')return ['Sarriette au goût','Sel au goût','Poivre au goût'];
 if(/^(Sel(?: de mer| kasher)? et poivre|Ail et (thym|gingembre)$)/.test(line))return line.split(' et ');
 if(line==='Eau, poivre, ail et origan, au goût')return ['Eau','Poivre au goût','Ail au goût','Origan au goût'];
 if(line==='Ail, citron, paprika et origan')return ['Ail','Citron','Paprika','Origan'];
 if(line==='Jus de citron, poivre et herbes')return ['Jus de citron','Poivre','Herbes'];
 if(line==='Sel, poivre et persil')return ['Sel','Poivre','Persil'];
 if(line==='Persil frais et pain croûté')return ['Persil frais','Pain croûté'];
 if(line.startsWith('Fraises et kiwi'))return ['Fraises (facultatif)','Kiwi (facultatif)'];
 return [line];
}
function parseLine(source){
 const raw=source.trim();
 const weight=raw.match(/^([\d⅛¼⅓⅜½⅝⅔¾⅞ ]+) (lb|oz) \((\d+) g\) (?:de |d’)(.+)$/);
 if(weight&&!/\bou\b|\d|[()]/.test(weight[4])){
  const name=weight[4].replace(/, (?:décortiquées|en dés|pelées|en lardons|coupé en petits morceaux|en petits morceaux).*$/,'').replace(', crus',' crus').replace(', crues',' crues');
  const unit=weight[2],num=weight[1].split(' ');
  const qty=num.reduce((s,v)=>s+(fractions[v]||Number(v)*24),0);
  return {key:plain(name)+'|'+unit+'g',name,unit,qty,grams:+weight[3],aisle:aisle(name)};
 }
 const hit=raw.match(/^(?:(\d+)(?:\s+([⅛¼⅓⅜½⅝⅔¾⅞]))?|([⅛¼⅓⅜½⅝⅔¾⅞]))\s+(?:(c\. à soupe|c\. à thé|tasses?|gousses?|branches?|tranches?|bottes?|boîtes?|bouteilles?|paquets?|sacs?|contenants?|lb|oz|mL|kg|g)\s+)?(?:de |d’)?(.+)$/i);
 let name=hit?hit[5]:raw,unit=hit&&hit[4]?unitNames[hit[4].toLowerCase()]:'';
 const qty=hit?(+(hit[1]||0)*24+(fractions[hit[2]||hit[3]]||0)):0;
 const ambiguous=!hit||/^du |^des |^d’environ/.test(name)||/^(?:à |ou |et )|(?:\bou\b|\bet\b|facultati|au besoin|environ|au goût|[()%;:]|\d|pour | ou plus)/i.test(name);
 if(ambiguous){
  const label=hit?raw.replace(/^[\d⅛¼⅓⅜½⅝⅔¾⅞ ]+(?:(?:ou|à) [\d⅛¼⅓⅜½⅝⅔¾⅞ ]+)?(?:(?:c\. à (?:soupe|thé)|tasses?|lb|oz|g|mL) )?(?:\([^)]+\) )?(?:de |d’)?/,''):raw;
  return {key:(hit?'line:':'free:')+plain(raw)+(hit?':'+raw:''),name:raw,unit:'',qty:0,aisle:aisle(label.replace(/^Environ [\d⅛¼⅓⅜½⅝⅔¾⅞ ]+(?:oz|lb) \([^)]+\) de /,'')),literal:!!hit};
 }
 name=name.replace(/,\s*(?:finement |grossièrement )?(?:haché|coupé|râpé|tranché|pelé|émincé|battu|en dés|en petits|en gros|en rondelle|en julienne|en morceaux|divisé|ramolli|décortiqué|égoutté|épépiné).*$/i,'')
  .replace(/ (?:finement |fraîchement |grossièrement )?(?:haché|émincé|râpé|battu|ramolli|fondu|tranché|pelé|pressé|coupé)[es]*(?: finement| en (?:dés|cubes|morceaux|deux))?$/i,'')
  .replace(/^œufs?(?: légèrement)?(?: cuits? durs?)?$/i,'œuf')
  .replace(/^(oignon|carotte|tomate|poivron|avocat|concombre|pomme|patate|banane|navet|échalote|citron|œuf)s$/i,'$1')
  .replace(/^pommes? de terre$/i,'patate').replace(/^farine tout usage$/i,'farine').replace(/^sucre blanc$/i,'sucre');
 const key=plain(name)+'|'+unit;
 return {name,unit,qty,key,aisle:aisle((['gousse','branche','boîte','bouteille'].includes(unit)?unit+' ':'')+name)};
}
function describe(item){
 let {name,unit,qty,literal,parts}=item;
 if(!qty)return (literal&&parts.length>1?parts.length+' × (':'')+name+(literal&&parts.length>1?')':'');
 const many=qty>=48;
 if(item.grams)return amount(qty)+' '+unit+' ('+item.grams.toLocaleString('fr-CA')+' g)'+(/^[aehiouyéèœ]/i.test(name)?' d’':' de ')+name;
 if(unit){
  if(many&&!/^(c\.|lb$|oz$|g$|kg$|mL$)/.test(unit))unit+='s';
  return amount(qty)+' '+unit+(/^(lb|oz|g|kg|mL)$/.test(unit)?' ':/^[aehiouyéèœ]/i.test(name)?' d’':' de ')+name;
 }
 if(many&&/^(gros oignon|petit oignon|oignon moyen|poivron rouge|poivron vert|oignon jaune|oignon rouge|gros poivron rouge|gros poivron vert|petit navet|grosse carotte|pomme moyenne|patate moyenne|grosse échalote|oignon blanc)$/.test(name))name=name.split(' ').map(w=>w.endsWith('s')?w:w+'s').join(' ');
 if(many&&/^(oignon|carotte|tomate|poivron|avocat|concombre|pomme|patate|banane|navet|échalote|citron|œuf)$/i.test(name))name+='s';
 return amount(qty)+(qty<24&&/^[aeiouéœ]/i.test(name)?' d’':' ')+name;
}
function shopping(){
 const map=new Map();
 for(const r of marketRecipes)if(selected.has(r.id)){
  for(const line of r.ingredients)if(typeof line==='string')for(const source of splitLine(line)){
   const item=parseLine(source);
   const group=map.get(item.key)||{...item,qty:0,grams:0,parts:[]};
   group.qty+=item.qty;group.grams+=item.grams||0;
   group.parts.push({r,source});
   map.set(item.key,group);
  }
 }
 const rows=[...map.values()];
 for(const item of rows){
  item.text=describe(item);
  item.token=item.key+'@'+item.parts.map(p=>p.r.id).join(',');
 }
 return rows.sort((a,b)=>a.aisle-b.aisle||a.name.localeCompare(b.name,'fr'));
}


let groceryRows=[],pickFavourites=false;
const shopCount=()=>selected.size+' recette'+(selected.size<=1?'':'s');
function updateBasket(){
 $('#basketCount').textContent=selected.size||'';
 $('#basket').setAttribute('aria-label','Liste d’épicerie · '+shopCount());
 const btn=$('[data-action="ingredientAdd"]');
 if(btn){
  btn.setAttribute('aria-pressed',selected.has(current));
  btn.innerHTML=icon('cart')+(selected.has(current)?'Retirer de la liste d’épicerie':'Ajouter à la liste d’épicerie');
 }
}
function toggleRecipe(id){
 if(selected.has(id))selected.delete(id);else selected.add(id);
 storage.set('courses',[...selected]);
 const valid=new Set(shopping().map(i=>i.token));
 for(const t of bought)if(!valid.has(t))bought.delete(t);
 storage.set('panier',[...bought]);updateBasket();
 if($('#showList')){
  $('#showList').disabled=!selected.size;
  $('#showList').textContent='Voir la liste · '+shopCount();
  $('#selectedOnly').textContent='Choisies ('+selected.size+')';
 }
}
function showMarket(pick=false){
 current=0;
 document.title='Liste d’épicerie | Des recettes et des souvenirs';
 modal.classList.remove('letterview');
 modal.classList.add('market');
 $('#actions').innerHTML='';
 const detail=$('#detail');
 if(!selected.size||pick){
  pickFavourites=false;
  detail.innerHTML=`<div class="marketHead"><h2 id="dialog-title">Ma liste d’épicerie</h2>
   <p>Choisissez les recettes à préparer.</p>
   <div class="shopfind">${icon('search')}<input type="search" id="shopQuery" placeholder="Recette, ingrédient, durée…" aria-label="Chercher parmi les recettes" autocomplete="off"></div>
   <div class="shopfilters"><button data-action="shopFilter" data-kind="all" aria-pressed="true">Toutes</button><button data-action="shopFilter" data-kind="fav" aria-pressed="false">Favoris</button><button id="selectedOnly" data-action="shopFilter" data-kind="chosen" aria-pressed="false">Choisies (${selected.size})</button></div>
   <div id="shopHint" role="status"></div></div>
   <div id="options"></div>
   <div class="shopBottom"><button class="primary" id="showList" data-action="showList" ${selected.size?'':'disabled'}>Voir la liste · ${shopCount()}</button></div>`;
  $('#shopQuery').oninput=pickerResults;
  pickerResults();
 }else{
  groceryRows=shopping();
  $('#actions').innerHTML='<button data-action="print" aria-label="Imprimer la liste" title="Imprimer">'+icon('print')+'</button>';
  const recipes=marketRecipes.filter(r=>selected.has(r.id));
  const groups=departments.map((name,k)=>{
   const rows=groceryRows.map((i,n)=>i.aisle!==k?'':`<div class="grocery">
    <label><input type="checkbox" data-item="${n}" ${bought.has(i.token)?'checked':''}><span>${i.text}</span></label>
    <details><summary aria-label="Détail pour ${i.text.replaceAll('"','&quot;')}">${i.parts.length>1?i.parts.length+' '+icon('book'):''}${icon('down')}</summary>
    ${i.parts.map(p=>'<p><strong>'+p.r.title+'</strong> · '+p.source+'</p>').join('')}</details>
    </div>`).join('');
   return rows?`<section class="department"><h3>${name}</h3>${rows}</section>`:'';
  }).join('');
  detail.innerHTML=`<div class="marketHead"><h2 id="dialog-title">Ma liste d’épicerie</h2>
   <p id="recipeNames">${recipes.map(r=>r.title).join(' · ')}</p>
   <div class="listControls"><button class="primary" data-action="editList">Modifier les recettes</button><button class="soft" data-action="copyList">${icon('clipboard')} Copier</button></div>
   <div id="copied" role="status"></div></div>
   <div class="progress"><div id="progressLabel" role="status"></div><progress id="progress"></progress></div>
   ${groups}<div class="listEnd"><button data-action="uncheck">Tout décocher</button><button data-action="clearList">Vider la liste</button></div>`;
  setProgress();
 }
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;$('.close').focus({preventScroll:true});
}
function pickerResults(){
 const query=searchTerms($('#shopQuery').value);
 const rows=lookup(query,marketRecipes.filter(r=>pickFavourites==='fav'?favs.has(r.id):pickFavourites==='chosen'?selected.has(r.id):true));
 $('#shopHint').textContent=query.correction?'Résultats proches de « '+query.correction+' »':'';
 $('#options').innerHTML=rows.map(r=>`<label class="shopOption"><input type="checkbox" data-choose="${r.id}" ${selected.has(r.id)?'checked':''}><img loading="lazy" alt="" src="images/${r.image}"><span>${r.title}<small>${short[r.chapter]} · Nº ${r.id}</small></span></label>`).join('')||'<p class="noChoice">'+(pickFavourites==='chosen'&&!selected.size?'Choisissez une recette dans « Toutes ».':pickFavourites==='fav'&&!favs.size?'Aucune recette dans vos favoris.':'Aucune recette trouvée.')+'</p>';
}
function setProgress(){
 const n=groceryRows.filter(i=>bought.has(i.token)).length;
 $('#progress').max=groceryRows.length;$('#progress').value=n;
 $('#progressLabel').textContent=n===groceryRows.length?'Tout est dans le panier !':n+' sur '+groceryRows.length+' articles cochés';
 $('[data-action=uncheck]').disabled=!n;
}
modal.addEventListener('change',e=>{
 const el=e.target;
 if(el.dataset.choose){
  toggleRecipe(Number(el.dataset.choose));
  if(pickFavourites==='chosen')pickerResults();
 }
 if(el.dataset.item!==undefined){
  const token=groceryRows[Number(el.dataset.item)].token;
  if(el.checked)bought.add(token);else bought.delete(token);
  storage.set('panier',[...bought]);setProgress();
 }
});
async function copyList(){
 const msg=$('#copied');
 const body=['Ma liste d’épicerie',$('#recipeNames').textContent];
 let last=-1;
 for(const i of groceryRows){
  if(last!==i.aisle){last=i.aisle;body.push('\n'+departments[last])}
  body.push((bought.has(i.token)?'☑ ':'☐ ')+i.text);
 }
 const text=body.join('\n');
 try{await navigator.clipboard.writeText(text);msg.textContent='Liste copiée.'}
 catch{
  const field=document.createElement('textarea');field.value=text;field.readOnly=true;field.setAttribute('aria-label','Liste à copier');msg.replaceChildren(field);field.select();
  try{if(document.execCommand('copy'))msg.textContent='Liste copiée.'}catch{}
 }
}
function marketAction(action,target){
 switch(action){
 case 'ingredientAdd':toggleRecipe(current);break;
 case 'openMarket':navigate('#epicerie');break;
 case 'shopFilter':
  pickFavourites=target.dataset.kind;
  for(const b of document.querySelectorAll('.shopfilters button'))b.setAttribute('aria-pressed',b===target);
  pickerResults();break;
 case 'showList':showMarket();break;
 case 'editList':showMarket(true);break;
 case 'copyList':copyList();break;
 case 'uncheck':bought.clear();storage.set('panier',[]);document.querySelectorAll('[data-item]').forEach(el=>el.checked=false);setProgress();break;
 case 'clearList':
  if(confirm('Vider la liste d’épicerie et retirer les recettes choisies ?')){
   selected.clear();bought.clear();storage.set('courses',[]);storage.set('panier',[]);updateBasket();showMarket(true);
  }
  break;
 }
}


// Put the checklist in normal document flow so it can break across printed pages.
window.addEventListener('beforeprint',()=>{
 if(!modal.open||!modal.classList.contains('market')||!$('#recipeNames'))return;
 $('#marketPaper')?.remove();
 const paper=document.createElement('article');paper.id='marketPaper';
 const title=document.createElement('h2');title.textContent='Ma liste d’épicerie';
 const note=document.createElement('p');note.textContent=$('#recipeNames').textContent;
 paper.append(title,note);
 let section,last=-1;
 for(const item of groceryRows){
  if(item.aisle!==last){
   last=item.aisle;section=document.createElement('section');section.className='department';
   const h=document.createElement('h3');h.textContent=departments[last];section.append(h);paper.append(section);
  }
  const row=document.createElement('div');row.className='paperLine'+(bought.has(item.token)?' done':'');
  row.textContent=item.text;section.append(row);
 }
 document.body.append(paper);
});
window.addEventListener('afterprint',()=>$('#marketPaper')?.remove());


// The same timing and easing as Family Observatory.
const quietMotion=matchMedia('(prefers-reduced-motion: reduce)');
let glide=0;
function toTop(el=window){
 cancelAnimationFrame(glide);
 const from=el===window?scrollY:el.scrollTop;
 if(!from||quietMotion.matches){el.scrollTo(0,0);return}
 const dur=Math.min(650,280+from/12),start=performance.now();
 function step(now){
  const t=Math.max(0,Math.min(1,(now-start)/dur));
  const ease=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  el.scrollTo(0,from*(1-ease));
  if(t<1)glide=requestAnimationFrame(step);
 }
 glide=requestAnimationFrame(step);
}
for(const event of ['wheel','touchstart','pointerdown','keydown','popstate'])window.addEventListener(event,()=>cancelAnimationFrame(glide),{passive:true});
for(const surface of [window,modal]){
 const btn=document.createElement('button');
 btn.className='to-top';btn.type='button';btn.title='Retour en haut';btn.setAttribute('aria-label',btn.title);
 btn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14l6-6 6 6"/></svg>';
 (surface===window?document.body:modal).append(btn);
 const update=()=>{const show=(surface===window?scrollY:modal.scrollTop)>320;btn.classList.toggle('show',show);btn.tabIndex=show?0:-1;btn.setAttribute('aria-hidden',!show)};
 surface.addEventListener('scroll',update,{passive:true});update();
 btn.onclick=()=>toTop(surface);
}
// The tiny scene uses the exact canvas proportions of the unchanged coastal painting.
const flag=$('#tricolore');
function breeze(t){
 const wave=x=>5*Math.sin(x/18-t)*Math.min(1,x/35)+x*.075+Math.sin(t*.5)*x*.025;
 const edge=(a,b,base)=>Array.from({length:13},(_,i)=>{
  const x=a+(b-a)*i/12;return x.toFixed(1)+' '+(base+wave(x)).toFixed(1);
 }).join(' L');
 const shape=(a,b)=>'M'+edge(a,b,0)+' L'+edge(b,a,57)+' Z';
 flag.children[0].setAttribute('d',shape(0,96));
 flag.children[1].setAttribute('d',shape(0,32));
 flag.children[2].setAttribute('d',shape(64,96));
 flag.children[3].setAttribute('transform','translate(15 '+(15+wave(15))+')');
 flag.children[4].setAttribute('d',shape(0,96));
}
let timer;
function wind(){
 clearInterval(timer);breeze(0);
 if(!quietMotion.matches&&!document.hidden&&!modal.open)timer=setInterval(()=>breeze(performance.now()/660),75);
}
quietMotion.addEventListener('change',wind);document.addEventListener('visibilitychange',wind);
new MutationObserver(wind).observe(modal,{attributes:true,attributeFilter:['open']});wind();


updateBasket();render();openPage();

