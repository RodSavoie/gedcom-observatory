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
// The soup photos have a strip from an adjoining picture below row 484.
// Keep that strip outside every frame, including thumbnails and offline views.
function frameClass(r){return r.id===12 || r.id===13 ? ' soup-frame' : ''}
function card(r,i){
 const m=r.meta,prep=m.findIndex(t=>/^Prép/.test(t)),serv=m[0]==='Portions'?m[1]+(m[1]==='1'?' portion':' portions'):m[0]==='Rendement'?m[1]:'';
 const hit=activeQuery.test&&r.times.find(activeQuery.test);
 const time=hit?hit.label+' '+hit.value:prep>=0?'Prép. '+m[prep+1].replace(/^Env\. /,''):m[4]==='Cuisson'?'Cuisson '+m[5]:'';
 return `<div class="card"><a href="#${r.slug}"><span class="photo${frameClass(r)}"><img src="images/${r.image}" alt="" loading="${i<4?'eager':'lazy'}" decoding="async"></span><div class="copy"><span class="eyebrow">${short[r.chapter]}</span><h3>${r.title}</h3><div class="rowmeta">${time?icon('clock')+'<span class="time-text">'+time+'</span>':icon('book')+'Nº '+r.id}${serv&&serv.length<22?'<b>·</b><span class="yield">'+icon('people')+' '+serv+'</span>':''}</div></div></a>${like(r)}</div>`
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
// Draw without replacement until the whole collection has been explored.
const shuffleChoices=livre.recipes.filter(r=>r.steps.length&&r.ingredients.length);
const seenRecipes=new Set();
function anotherRecipe(){
 const inRecipe=modal.open;
 let choices=shuffleChoices.filter(r=>!seenRecipes.has(r.id)&&r.id!==current);
 if(!choices.length){
  seenRecipes.clear();
  choices=shuffleChoices.filter(r=>r.id!==current);
 }
 if(!choices.length)return;
 if(current)seenRecipes.add(current);
 const next=choices[Math.floor(Math.random()*choices.length)];
 seenRecipes.add(next.id);
 navigate('#'+next.slug);
 if(inRecipe){
  $('#again').focus({preventScroll:true});
  $('#announcement').textContent=next.title;
 }
}
const viewer=$('#photoViewer');
function memoryPhoto(r){
 const family=r.id===5;
 const alt=family?'Préparation des poutines râpées en famille':r.id===2?'Les boulettes de pâte dans le fricot au poulet':'La garniture du pâté à la viande';
 return `<button type="button" class="memory-photo ${family?'family':r.id===4?'pie':'fricot'}" data-action="memory" aria-haspopup="dialog" aria-label="Agrandir la photo · ${alt}">
 <img class="snap" src="images/${r.extra}" alt="${alt}">
 <span class="enlarge" aria-hidden="true"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M10 7v6M7 10h6"/></svg></span>
 ${family?'<span class="caption">Les poutines râpées en famille</span>':''}</button>`;
}
function expandPhoto(button){
 const source=button.matches('img')?button:button.querySelector('img'),img=viewer.querySelector('img');
 img.classList.toggle('soup-frame',source.classList.contains('soup-frame'));
 img.style.setProperty('--ratio',source.style.getPropertyValue('--ratio') || source.naturalWidth/source.naturalHeight);
 img.src=source.currentSrc||source.src;
 img.alt=source.alt;
 viewer.setAttribute('aria-label',source.alt);
 viewer.showModal();
}
viewer.addEventListener('click',()=>viewer.close());
viewer.addEventListener('close',()=>viewer.querySelector('img').removeAttribute('src'));


// Use the decoded dimensions even when a photo is replaced or loaded offline.
modal.addEventListener('load',event=>{
 const img=event.target;
 if(img.matches('img.cover') && img.naturalHeight)
  img.style.setProperty('--ratio',img.classList.contains('soup-frame')?764/480:img.naturalWidth/img.naturalHeight);
},true);
function recipe(r){
 const pair=r.meta.map((m,i,a)=>i%2?'':`<div><small>${m}</small><span>${a[i+1]}</span></div>`).join('');
 const extra=r.extra?memoryPhoto(r):'';
 return `<div class="intro"><img class="cover${frameClass(r)}" role="button" aria-label="Agrandir la photo" aria-pressed="false" tabindex="0" data-action="zoom" src="images/${r.image}" alt="${r.title}"><div><div class="eyebrow">${short[r.chapter]} · Nº ${r.id}</div><h2 id="dialog-title">${r.title}</h2><p>${r.intro}</p></div></div>
 ${pair?'<div class="meta">'+pair+'</div>':''}
 ${r.ingredients.length&&r.steps.length?'<div class="jump"><button data-action="jumpIngredients">Ingrédients</button><button data-action="jumpSteps">Préparation</button></div>':''}
 ${r.ingredients.length?'<div class="cartToggle"><button data-action="ingredientAdd"></button><button data-action="openMarket">Voir la liste</button></div>':''}
 <div class="columns ${r.ingredients.length?'':'single'}">
 ${r.ingredients.length?'<section class="ingredients"><h3>Ingrédients</h3>'+group(r,'ingredients')+(r.id===4?extra:'')+'</section>':''}
 <section class="steps">${r.steps.length?'<h3>Préparation</h3>'+group(r,'steps'):''}
 ${r.notes.length?'<div class="notes">'+(r.steps.length?'':'<h3>Notre menu</h3>')+group(r,'notes')+'</div>':''}${r.id===2?extra:''}</section></div>
 ${r.id===5?extra:''}
 <aside class="advice"><img src="images/art${art[r.chapter]}.png" alt=""><div><h3>${r.tipTitle||'Petit conseil'}</h3><p>${r.tip}</p></div></aside>
 ${related[r.id]?'<h4 class="related">À retrouver dans le livre</h4><div class="more">'+related[r.id].map(n=>'<a href="#'+livre.recipes[n-1].slug+'">'+livre.recipes[n-1].title+'</a>').join('')+'</div>':''}`;
}
function openPage(){
 if(viewer.open)viewer.close();
 $('#announcement').textContent='';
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
 case 'random':anotherRecipe();break;
 case 'memory':expandPhoto(target);break;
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
 case 'zoom':{
  if(getComputedStyle(target.parentElement).display==='block'){expandPhoto(target);break}
  const big=target.classList.toggle('large');target.setAttribute('aria-pressed',big);target.setAttribute('aria-label',big?'Réduire la photo':'Agrandir la photo');break}
 }
});
// One batch per recipe. Preserve the printed line for every merged amount.
const marketRecipes=livre.recipes.filter(r=>r.ingredients.some(i=>typeof i==='string'));
const selected=new Set(storage.get('courses',[]).filter(id=>marketRecipes.some(r=>r.id===id)));
const bought=new Set(storage.get('panier',[]));

const departments=["Fruits et légumes", "Viandes et volailles", "Poissons et fruits de mer", "Produits laitiers et œufs", "Boulangerie", "Surgelés", "Pâtes, riz et céréales", "Épicerie et conserves", "Huiles, sauces et condiments", "Épices et assaisonnements", "Pâtisserie, noix et graines"];
const products={"ail": ["Ail", 0],
"asperge": ["Asperges", 0],
"avocat": ["Avocats", 0],
"banane": ["Bananes", 0],
"basilic": ["Basilic frais", 0],
"bok": ["Bok choy", 0],
"brocoli": ["Brocoli", 0],
"carotte": ["Carottes", 0],
"celeri": ["Céleri", 0],
"cerise": ["Tomates cerises", 0],
"champ": ["Champignons", 0],
"chou": ["Chou", 0],
"chouf": ["Chou-fleur", 0],
"chour": ["Chou rouge", 0],
"ciboulette": ["Ciboulette", 0],
"citron": ["Citrons", 0],
"concombre": ["Concombres", 0],
"coriandre": ["Coriandre fraîche", 0],
"courgette": ["Courgettes", 0],
"echalote": ["Échalotes", 0],
"epinard": ["Épinards", 0],
"fevejaune": ["Fèves jaunes", 0],
"fraise": ["Fraises", 0],
"fruit": ["Petits fruits", 0],
"germe": ["Germes de haricots", 0],
"gingembre": ["Gingembre frais", 0],
"harvert": ["Haricots verts", 0],
"herbes": ["Fines herbes", 0],
"jalapeno": ["Piments jalapeños", 0],
"jaune": ["Poivrons jaunes", 0],
"kiwi": ["Kiwis", 0],
"laitue": ["Laitue", 0],
"legumes": ["Légumes au choix", 0],
"lime": ["Limes", 0],
"mange": ["Pois mange-tout", 0],
"mangue": ["Mangues", 0],
"marjolaine": ["Marjolaine", 0],
"navet": ["Navets", 0],
"oignon": ["Oignons", 0],
"oignonr": ["Oignons rouges", 0],
"orange": ["Poivrons orange", 0],
"patate": ["Pommes de terre", 0],
"patated": ["Patates douces", 0],
"persil": ["Persil frais", 0],
"poivron": ["Poivrons au choix", 0],
"pomme": ["Pommes", 0],
"roma": ["Tomates Roma", 0],
"romaine": ["Laitue romaine", 0],
"romarin": ["Romarin frais", 0],
"rouge": ["Poivrons rouges", 0],
"thymf": ["Thym frais", 0],
"tomate": ["Tomates", 0],
"verdure": ["Verdure", 0],
"vert": ["Poivrons verts", 0],
"vertoignon": ["Oignons verts", 0],
"aile": ["Ailes de poulet", 1],
"bacon": ["Bacon", 1],
"bifteck": ["Faux-filet", 1],
"boeuf": ["Bœuf en lanières", 1],
"boeufcube": ["Bœuf en cubes", 1],
"boeufh": ["Bœuf haché", 1],
"cote": ["Côtes levées de porc", 1],
"cotelette": ["Côtelettes de porc", 1],
"cuisse": ["Cuisses de poulet désossées", 1],
"dinde": ["Dinde entière", 1],
"filetporc": ["Filet de porc", 1],
"haut": ["Hauts de cuisse désossés", 1],
"jambon": ["Jambon cuit", 1],
"jambonos": ["Jambon fumé avec os", 1],
"pilon": ["Pilons de poulet", 1],
"poitrine": ["Poitrines de poulet", 1],
"porccube": ["Porc en cubes", 1],
"porcsale": ["Porc salé", 1],
"poulet": ["Poulet en lanières", 1],
"pouletc": ["Poulet cuit", 1],
"pouletentier": ["Poulet entier", 1],
"pouleth": ["Poulet haché", 1],
"saucisse": ["Saucisses italiennes", 1],
"surlonge": ["Surlonge de bœuf", 1],
"aiglefin": ["Aiglefin", 2],
"crevette": ["Crevettes crues", 2],
"crevettecuite": ["Crevettes cuites", 2],
"homard": ["Homard cuit", 2],
"oeufpoisson": ["Œufs de poisson", 2],
"palourde": ["Palourdes", 2],
"petoncle": ["Pétoncles", 2],
"petonclec": ["Pétoncles cuits", 2],
"poisson": ["Poisson blanc", 2],
"saumon": ["Saumon", 2],
"saumonfume": ["Saumon fumé", 2],
"sushiPoisson": ["Saumon ou thon pour poké", 2],
"tilapia": ["Tilapia", 2],
"beurre": ["Beurre", 3],
"beurre0": ["Beurre non salé", 3],
"bocconcini": ["Bocconcini", 3],
"cheddar": ["Cheddar", 3],
"chevre": ["Fromage de chèvre", 3],
"colby": ["Colby-Monterey Jack", 3],
"cottage": ["Fromage cottage", 3],
"creamcheese": ["Fromage à la crème", 3],
"creme": ["Crème", 3],
"creme10": ["Crème 10 %", 3],
"creme15": ["Crème 15 %", 3],
"creme18": ["Crème 18 %", 3],
"creme35": ["Crème 35 %", 3],
"feta": ["Feta", 3],
"fromage": ["Fromage râpé", 3],
"fromageR": ["Fromages à raclette", 3],
"gruyere": ["Gruyère", 3],
"italiano": ["Fromage râpé Italiano", 3],
"lait": ["Lait", 3],
"oeuf": ["Œufs", 3],
"parmesan": ["Parmesan", 3],
"ricotta": ["Ricotta", 3],
"sure": ["Crème sûre", 3],
"yogourt": ["Yogourt grec", 3],
"abaisse": ["Abaisses de 9 po", 4],
"baguette": ["Baguette", 4],
"croissant": ["Croissants", 4],
"hotdog": ["Pains à hot-dog", 4],
"pain": ["Pain", 4],
"painble": ["Pain de blé entier", 4],
"paincroute": ["Pain croûté", 4],
"painmulti": ["Pain multigrains", 4],
"bleuet": ["Bleuets surgelés", 5],
"cool": ["Cool Whip", 5],
"edamame": ["Edamames", 5],
"fruitgel": ["Petits fruits surgelés", 5],
"maisg": ["Maïs surgelé", 5],
"mixleg": ["Macédoine de légumes", 5],
"patateg": ["Pommes de terre rissolées", 5],
"pois": ["Petits pois", 5],
"wonton": ["Mini-wontons", 5],
"avoine": ["Flocons d’avoine", 6],
"basmati": ["Riz basmati", 6],
"chapelure": ["Chapelure", 6],
"fettuccine": ["Fettuccines", 6],
"fusilli": ["Fusillis", 6],
"granola": ["Granola", 6],
"jasmin": ["Riz au jasmin", 6],
"lasagne": ["Pâtes à lasagne", 6],
"linguine": ["Linguines", 6],
"mac": ["Macaroni", 6],
"nouille": ["Nouilles aux œufs", 6],
"orzo": ["Orzo", 6],
"panko": ["Chapelure panko", 6],
"pate": ["Pâtes sèches", 6],
"patefraiche": ["Pâtes fraîches", 6],
"quinoa": ["Quinoa", 6],
"riz": ["Riz blanc", 6],
"rizlong": ["Riz à grains longs", 6],
"sushi": ["Riz à sushi", 6],
"taglia": ["Tagliatelles fraîches", 6],
"vermi": ["Vermicelles", 6],
"ananas": ["Ananas en morceaux", 7],
"ananasb": ["Ananas broyés", 7],
"biere": ["Bière", 7],
"bouillonb": ["Bouillon de bœuf", 7],
"bouillonc": ["Bouillon de coques", 7],
"bouillonp": ["Bouillon de poulet", 7],
"broye": ["Tomates broyées", 7],
"champboite": ["Champignons en conserve", 7],
"chips": ["Croustilles de tortilla", 7],
"collagene": ["Collagène", 7],
"compote": ["Compote de pommes", 7],
"concentre": ["Concentré de bouillon de poulet", 7],
"des": ["Tomates en dés en conserve", 7],
"farce": ["Farce", 7],
"harblanc": ["Haricots blancs secs", 7],
"harnoir": ["Haricots noirs", 7],
"harrouge": ["Haricots rouges", 7],
"juspal": ["Jus de palourdes", 7],
"levuren": ["Levure nutritionnelle", 7],
"mais": ["Maïs en conserve", 7],
"maiscreme": ["Maïs en crème", 7],
"mandarine": ["Mandarines", 7],
"olives": ["Olives", 7],
"passata": ["Passata", 7],
"patetom": ["Pâte de tomates", 7],
"poisChiche": ["Pois chiches", 7],
"poisjaune": ["Pois jaunes cassés", 7],
"proteine": ["Protéines à la vanille", 7],
"saucetom": ["Sauce tomate", 7],
"soupecel": ["Crème de céleri condensée", 7],
"soupechamp": ["Crème de champignons condensée", 7],
"soupeoignon": ["Mélange pour soupe à l’oignon", 7],
"soupep": ["Crème de poulet condensée", 7],
"spaghetti": ["Sauce spaghetti", 7],
"thon": ["Thon en conserve", 7],
"tomatesec": ["Tomates séchées", 7],
"vinblanc": ["Vin blanc", 7],
"vinrouge": ["Vin rouge", 7],
"avocathuile": ["Huile d’avocat", 8],
"balsamique": ["Vinaigre balsamique", 8],
"bbq": ["Sauce barbecue", 8],
"chilidoux": ["Sauce chili douce", 8],
"chiliheinz": ["Sauce chili Heinz", 8],
"cidre": ["Vinaigre de cidre", 8],
"classico": ["Sauce Classico", 8],
"cornichon": ["Cornichons sucrés", 8],
"dijon": ["Moutarde de Dijon", 8],
"graisse": ["Matière grasse", 8],
"huile": ["Huile végétale", 8],
"italienne": ["Vinaigrette italienne", 8],
"ketchup": ["Ketchup", 8],
"mayo": ["Mayonnaise", 8],
"mayoepice": ["Mayonnaise épicée", 8],
"melasse": ["Mélasse", 8],
"miel": ["Miel", 8],
"miracle": ["Miracle Whip", 8],
"moutarde": ["Moutarde jaune", 8],
"olive": ["Huile d’olive", 8],
"pavot": ["Vinaigrette aux graines de pavot", 8],
"pesto": ["Pesto", 8],
"piquante": ["Sauce piquante", 8],
"rizvin": ["Vinaigre de riz", 8],
"rizvina": ["Vinaigre de riz assaisonné", 8],
"salsa": ["Salsa", 8],
"sesame": ["Huile de sésame", 8],
"sirop": ["Sirop d’érable", 8],
"soya": ["Sauce soya", 8],
"sriracha": ["Sriracha", 8],
"tabasco": ["Tabasco", 8],
"vh": ["Sauce VH à l’ail", 8],
"vinaigre": ["Vinaigre blanc", 8],
"vinrougevin": ["Vinaigre de vin rouge", 8],
"worc": ["Sauce Worcestershire", 8],
"ailsec": ["Poudre d’ail", 9],
"aneth": ["Aneth séché", 9],
"basilicsec": ["Basilic séché", 9],
"bbqepice": ["Épices pour poulet BBQ", 9],
"cannelle": ["Cannelle", 9],
"cayenne": ["Poivre de Cayenne", 9],
"cumin": ["Cumin", 9],
"estragon": ["Estragon", 9],
"girofle": ["Clous de girofle", 9],
"grainec": ["Graines de coriandre", 9],
"graines": ["Graines de sésame", 9],
"italien": ["Épices italiennes", 9],
"laurier": ["Feuilles de laurier", 9],
"moutardes": ["Moutarde sèche", 9],
"muscade": ["Muscade", 9],
"oignonsec": ["Poudre d’oignon", 9],
"origan": ["Origan", 9],
"paprika": ["Paprika", 9],
"paprikaf": ["Paprika fumé", 9],
"persilsec": ["Persil séché", 9],
"piment": ["Flocons de piment", 9],
"poivre": ["Poivre", 9],
"poivreblanc": ["Poivre blanc", 9],
"poudrechili": ["Poudre de chili", 9],
"ranch": ["Assaisonnement ranch", 9],
"romarinsec": ["Romarin séché", 9],
"sarriette": ["Sarriette", 9],
"sauge": ["Sauge", 9],
"sel": ["Sel", 9],
"selail": ["Sel d’ail", 9],
"selceleri": ["Sel de céleri", 9],
"seloignon": ["Sel d’oignon", 9],
"tacos": ["Épices à tacos", 9],
"thym": ["Thym séché", 9],
"amande": ["Amandes effilées", 10],
"amandef": ["Farine d’amande", 10],
"cacao": ["Cacao", 10],
"canneberge": ["Canneberges séchées", 10],
"caramel": ["Sauce caramel", 10],
"cassonade": ["Cassonade", 10],
"ceriseboite": ["Garniture aux cerises", 10],
"chia": ["Graines de chia", 10],
"chocolat": ["Chocolat", 10],
"epeautre": ["Farine d’épeautre", 10],
"farine": ["Farine tout usage", 10],
"fecule": ["Fécule de maïs", 10],
"gateau": ["Mélange à gâteau jaune", 10],
"graham": ["Chapelure Graham", 10],
"grenoble": ["Noix de Grenoble", 10],
"guimauve": ["Grosses guimauves", 10],
"levure": ["Levure sèche active", 10],
"noix": ["Noix", 10],
"pacane": ["Pacanes", 10],
"pepite": ["Pépites de chocolat", 10],
"poudingc": ["Pouding au chocolat", 10],
"poudingv": ["Pouding à la vanille", 10],
"poudre": ["Poudre à pâte", 10],
"skor": ["Pépites Skor", 10],
"soda": ["Bicarbonate de soude", 10],
"sucre": ["Sucre", 10],
"sucreGlace": ["Sucre à glacer", 10],
"tournesol": ["Graines de tournesol", 10],
"vanille": ["Vanille", 10]};
const recipesToProducts={"1":[[["porcsale",2.5,"lb",0]],[],[["oignon",1.0,"",0]],[["laurier",3.0,"",0]],[["poivre",0.5,"t",0]],[["navet",1.0,"",0]],[["carotte",4.0,"",0]],[["patate",6.0,"",0]],[["chou",1.0,"",0]],[["fevejaune",1.0,"botte",0]],[["sel",0,"",0]]],
"2":[[["pouletentier",2,"lb",0]],[],[["beurre",2.0,"s",0]],[["oignon",1.0,"",0]],[["patate",5.0,"c",0]],[["carotte",3.0,"c",0]],[["navet",2.0,"c",0]],[["bouillonp",3.0,"boîte × 284 mL",0]],[["sarriette",1.0,"s",0]],[["sel",0,"",0],["poivre",0,"",0]],[["farine",1.0,"c",0]],[["sel",1.0,"t",0]],[["poudre",3.0,"t",0]],[["sarriette",0,"",0]],[]],
"3":[[["huile",2.0,"s",0]],[["oignon",1.0,"",0]],[["haut",8.0,"",0]],[["pilon",8.0,"",0]],[["paprika",0.5,"t",0]],[["cayenne",0.25,"t",0]],[["sel",0.5,"t",0]],[["ketchup",1.0,"s",0]],[["bouillonp",0,"",0]],[["nouille",1.0,"lb",0]]],
"4":[[["pouletentier",5,"lb",0]],[],[["oignon",1.0,"",0]],[["carotte",2.0,"",0]],[["sarriette",0,"",0],["sel",0,"",0],["poivre",0,"",0]],[["porccube",2.0,"lb",0]],[["boeufcube",2.0,"lb",0]],[["patate",5.0,"",0]],[["abaisse",20.0,"",0]]],
"5":[[["porcsale",1.0,"lb",0]],[["patate",20.0,"",0]],[["patate",10.0,"",0]],[["sel",0,"",0],["poivre",0,"",0]]],
"6":[[["croissant",6.0,"",0]],[["sel",0,"",0],["poivre",0,"",0]],[["oeuf",12.0,"",0]],[["beurre0",1.75,"oz",0]],[["creme",4.0,"s",0]],[["ciboulette",2.0,"s",0]],[["saumonfume",10.5,"oz",0]]],
"7":[[["farine",1.25,"c",0]],[["poudre",2.5,"t",0]],[["sucre",1.0,"s",0]],[["sel",0.5,"t",0]],[["oeuf",1.0,"",0]],[["lait",1.0,"c",0]],[["huile",2.0,"s",0]]],
"8":[[["yogourt",1.0,"c",0]],[["proteine",2.0,"s",0]],[["collagene",0,"",1]],[["chia",1.0,"s",0]],[["lait",3.0,"s",1]],[["fruit",0.75,"c",0]],[["granola",2.0,"s",0]]],
"9":[[["lait",1.0,"c",0]],[["proteine",1.0,"mesure",0]],[["fruitgel",1.0,"c",0]],[["banane",0.5,"",1]],[["chia",1.0,"s",0]],[["collagene",0,"",1]]],
"10":[[["oeuf",2.0,"",0]],[["painmulti",1.0,"tranche",0]],[["avocat",0.25,"",0]],[["salsa",0,"",0]],[["fruit",0,"",1]]],
"11":[[["oeuf",4.0,"",0]],[["lait",0.25,"c",0]],[["jambon",0.5,"c",0]],[["cheddar",0.333333,"c",0]],[["rouge",0.25,"c",0]],[["vertoignon",2.0,"s",0]],[["sel",0,"",0],["poivre",0,"",0],["graisse",0,"",0]]],
"12":[[["beurre",3.0,"s",0]],[["oignon",1.0,"",0]],[["ail",2.0,"gousse",0]],[["farine",2.0,"s",0]],[["patetom",1.0,"s",0]],[["bouillonc",2.0,"c",0]],[["bouillonp",1.0,"c",0]],[["creme35",1.0,"c",0]],[["creme10",0.5,"c",0]],[["paprika",0.5,"t",0]],[["selceleri",0.25,"t",0]],[["ailsec",0.25,"t",0]],[["poivre",0.25,"t",0]],[["cayenne",0,"",0]],[["citron",0.5,"z",0]],[["crevette",0.5,"lb",0]],[["petoncle",0.5,"lb",0]],[["poisson",0.5,"lb",0]],[["homard",0.5,"lb",0]],[["persil",0,"",0],["paincroute",0,"",0]]],
"13":[[["bacon",4.0,"tranche",0]],[["oignon",1.0,"",0]],[["sel",0,"",0],["poivre",0,"",0]],[["farine",3.0,"s",0]],[["palourde",2.0,"boîte × 142 g",0]],[["juspal",2.0,"bouteille × 240 mL",0]],[["patate",2.0,"",0]],[["laurier",2.0,"",0]],[["thym",1.0,"t",0]],[["creme18",1.0,"c",0]],[["worc",0,"",0]],[["sriracha",0,"",0]]],
"14":[[["olive",2.0,"s",0]],[["oignon",1.25,"",0]],[["carotte",3.0,"",0]],[["ail",2.0,"gousse",0]],[["boeufh",1.0,"lb",0]],[["sel",0,"",0],["poivre",0,"",0]],[["bouillonb",3.0,"c",0]],[["saucetom",473.0,"ml",0]],[["des",796.0,"ml",0]],[["worc",1.0,"s",0]],[["marjolaine",1.0,"s",0]],[["thymf",2.0,"t",0]],[["laurier",2.0,"",0]],[["mac",1.25,"c",0]],[["maisg",1.5,"c",1]],[["persil",0,"",0],["parmesan",0,"",0]]],
"15":[[["bouillonp",2.0,"contenant × 900 mL",0]],[["crevette",3.0,"c",0]],[["ailsec",1.0,"t",0]],[["soya",2.0,"s",0]],[["bok",5.0,"c",0]],[["champ",2.0,"c",0]],[["wonton",60.0,"",0]]],
"16":[[["huile",1.0,"s",0]],[["boeufh",1.0,"lb",0]],[["ail",4.0,"gousse",0]],[["harrouge",1.0,"boîte × 540 mL",0]],[["harnoir",1.0,"boîte × 540 mL",0]],[["maisg",1.0,"c",0]],[["vert",1.0,"",0]],[["oignon",1.0,"",0]],[["broye",796.0,"ml",0]],[["des",796.0,"ml",0]],[["chiliheinz",1.0,"bouteille × 455 mL",0]],[["bouillonb",1.0,"boîte × 284 mL",0]],[["patetom",0.5,"c",0]],[["poudrechili",4.0,"t",0]],[["cumin",2.0,"t",0]],[["grainec",2.0,"t",0]],[["cassonade",1.0,"s",0]],[["sel",0,"",0],["poivre",0,"",0]],[["cheddar",0,"",0]]],
"17":[[["boeufcube",1.0,"lb",0]],[["porccube",1.0,"lb",0]],[["oignon",1.0,"",0]],[["italienne",0.25,"c",0]],[["vert",1.0,"",0]],[["rouge",1.0,"",0]],[["bouillonb",1.0,"boîte × 284 mL",0]],[["salsa",2.0,"c",0]],[["poudrechili",1.0,"s",0]],[["harnoir",1.0,"boîte × 540 mL",0]],[["rizlong",5.333,"cuit",0]]],
"18":[[["poisjaune",2.0,"c",0]],[],[["carotte",2.0,"",0]],[["oignon",1.0,"",0]],[["sarriette",1.0,"t",0]],[],[["jambon",2.0,"c",0]],[["sel",0,"",0]]],
"19":[[["taglia",500.0,"g",0]],[["sel",0,"",0],["poivre",0,"",0]],[["crevette",1.0,"lb",0]],[["olive",2.0,"s",0]],[["beurre",3.0,"s",0]],[["ail",5.0,"gousse",0]],[["piment",0.5,"t",1]],[["vinblanc",0.5,"c",0]],[["citron",1.0,"z",0]],[["creme35",0.75,"c",1]],[["parmesan",0.5,"c",0]],[["citron",0.5,"",0]],[["persil",2.0,"s",0]]],
"20":[[["cuisse",8.0,"",0]],[["ananas",2.0,"c",0]],[],[["ketchup",1.0,"s",0]],[["soya",0.5,"c",0]],[["sriracha",2.0,"t",0]],[["ailsec",1.0,"t",0]]],
"21":[[["poitrine",6.0,"",0]],[["beurre",6.0,"s",0]],[["ail",4.0,"gousse",0]],[["italien",1.0,"s",0]],[["oignon",1.0,"",0]],[["champ",8.0,"oz",0]],[["farine",0.333333,"c",0]],[["sel",1.0,"s",0]],[["poivreblanc",0.75,"t",0]],[["lait",3.0,"c",0]],[["creme10",1.0,"c",0]],[["parmesan",0.75,"c",0]],[["colby",8.0,"oz",0]],[["roma",3.0,"",0]],[["sure",0.5,"c",0]],[["bacon",0.5,"lb",0]],[["fettuccine",8.0,"pers",0]]],
"22":[[["concentre",2.0,"t",0]],[],[["beurre",4.0,"s",0]],[["champ",2.0,"c",0]],[["farine",4.0,"s",0]],[["lait",1.5,"c",0]],[["creme35",0.5,"c",0]],[["sel",0.5,"t",0]],[["poivre",0.25,"t",0]],[["muscade",0.25,"t",0]],[["cayenne",0,"",0]],[["gruyere",0.5,"c",0]],[["citron",0.5,"t",0]],[["homard",1.0,"c",0]],[["crevettecuite",1.0,"c",0]],[["petonclec",1.0,"c",0]],[["lasagne",12.0,"",0]],[["italiano",320.0,"g",0]]],
"23":[[["lasagne",12.0,"",0]],[["spaghetti",2.5,"c",0]],[["italiano",320.0,"g",0]],[["cottage",0.5,"c",0]]],
"24":[[["mac",2.5,"c",0]],[["brocoli",4.0,"c",0]],[["beurre",0.25,"c",0]],[["farine",0.25,"c",0]],[["palourde",2.0,"bouteille × 250 mL",0]],[["lait",2.0,"c",0]],[["cheddar",2.0,"c",0]],[["sel",0,"",0],["poivre",0,"",0]],[["seloignon",0,"",0]]],
"25":[[["mac",2.0,"c",0]],[["bouillonb",1.0,"boîte × 284 mL",0]],[],[["porccube",1.0,"lb",0]],[["oignon",1.0,"",0]],[["celeri",3.0,"branche",0]],[["champ",8.0,"oz",0]],[["soya",0.25,"c",0]],[["vh",0.25,"c",0]],[["worc",1.0,"s",0]],[["sel",0,"",0],["poivre",0,"",0]]],
"26":[[["beurre0",2.0,"s",0]],[["oignon",1.0,"c",0]],[["celeri",1.0,"branche",0]],[["carotte",1.0,"",0]],[["vertoignon",0.5,"c",0]],[["ail",3.0,"gousse",0]],[["sel",1.5,"t",0]],[["poivre",0.5,"t",0]],[["worc",2.0,"t",0]],[["ketchup",0.666667,"c",0]],[["boeufh",1.5,"lb",0]],[["saucisse",0.75,"lb",0]],[["chapelure",1.0,"c",0]],[["oeuf",2.0,"",0]],[["persil",0.333333,"c",0]]],
"27":[[["pouletentier",4,"lb",0]],[["bbqepice",0,"",0]],[["biere",1.0,"canette",0]]],
"28":[[["dijon",0.5,"c",0]],[["sirop",0.25,"c",0]],[["rizvin",1.0,"s",0]],[["cuisse",8.0,"",0]],[["sel",0,"",0]],[["poivre",0,"",0]],[["romarin",0,"",0]]],
"29":[[["vermi",12.0,"oz",0]],[["beurre",2.0,"s",0]],[["ail",2.0,"t",0]],[["brocoli",1.0,"c",0]],[["carotte",1.0,"c",0]],[["champ",1.0,"c",0]],[["oignon",0.5,"c",0]],[["petoncle",0.5,"lb",0]],[["crevette",0.5,"lb",0]],[["homard",0.5,"lb",0]],[["pesto",0,"",0]]],
"30":[[["beurre",1.0,"s",0]],[["olive",1.0,"s",0]],[["oignon",1.0,"",0]],[["ail",3.0,"gousse",0]],[["classico",1.0,"bouteille × 600 mL",0]],[["bouillonp",3.25,"c",0]],[["piment",1.0,"t",0]],[["linguine",480.0,"g",0]],[["crevette",2.0,"lb",0]],[["persil",0,"",0]]],
"31":[[["patate",5.0,"",0]],[["lait",0.25,"c",0]],[["beurre",2.0,"s",0]],[["huile",1.0,"t",0]],[["oignon",0.5,"",0]],[["boeufh",0.5,"lb",0]],[["mixleg",3.0,"c",0]],[["sel",0,"",0]],[["poivre",0,"",0]],[["maiscreme",1.0,"boîte × 227 g",0]],[["paprika",0,"",0]]],
"32":[[["huile",1.0,"s",0]],[["carotte",4.0,"",0]],[["navet",1.0,"",0]],[["celeri",2.0,"branche",0]],[["oignon",1.0,"",0]],[["ail",6.0,"gousse",0]],[["boeufcube",1.0,"lb",0]],[["porccube",1.0,"lb",0]],[["bouillonb",3.5,"c",0]],[["patetom",2.0,"s",0]],[["worc",1.0,"s",0]],[["sel",0,"",0],["poivre",0,"",0]],[["patate",4.0,"",0]],[],[["fecule",1.0,"s",0]]],
"33":[[["haut",1.5,"lb",0]],[["sel",0.75,"t",0],["poivre",0.5,"t",0]],[["beurre0",2.0,"s",0]],[["champ",8.0,"oz",0]],[["echalote",2.0,"",0]],[["ail",3.0,"gousse",0]],[["thymf",4.0,"t",0]],[["farine",2.0,"s",0]],[["bouillonp",3.0,"c",0]],[["dijon",1.5,"t",0]],[["orzo",1.0,"c",0]],[["epinard",4.0,"c",0]],[["parmesan",0.333333,"c",0]],[["creme35",0.25,"c",0]],[["persil",2.0,"s",0]]],
"34":[[],[["harblanc",1.0,"lb",0]],[["olive",1.0,"s",0]],[["porcsale",6.0,"oz",0]],[["bacon",6.0,"oz",0]],[["oignon",1.0,"",0]],[],[],[["ketchup",0.25,"c",0]],[["melasse",0.333333,"c",0]],[["cassonade",0.25,"c",0]],[["moutarde",1.0,"s",0]]],
"35":[[["bifteck",2.0,"lb",0]],[["cassonade",2.0,"s",0]],[["piment",0,"",0]],[["ail",1.0,"gousse",0]],[["gingembre",0.5,"t",0]],[["oignon",0.25,"c",0]],[["compote",0.25,"c",0]],[["huile",6.0,"s",0]],[["soya",0.333333,"c",0]],[["poivre",0,"",0]],[["carotte",4.0,"c",0]],[["sel",0,"",0]],[["champ",1.0,"lb",0]],[["epinard",1.0,"botte",0]],[["cidre",1.0,"t",0]],[["germe",4.0,"c",0]],[["oeuf",4.0,"",0]],[["chilidoux",6.0,"s",0]],[["riz",6.0,"cuit",0]],[["chour",2.0,"c",0]],[["vertoignon",2.0,"",0]]],
"36":[[["boeufh",1.0,"lb",0]],[["oignon",0.25,"",0]],[["rouge",0.5,"",0]],[["tacos",3.0,"s",0]],[["tomate",1.0,"c",0]],[["chouf",1.0,"tête",0]],[["bouillonp",0.5,"c",0]],[["fromage",1.5,"c",0]],[["avocat",0.5,"",0]]],
"37":[[["cotelette",4.0,"",0]],[["sel",0,"",0],["poivre",0,"",0]],[["ail",1.0,"gousse",0]],[["olive",2.0,"s",0]],[["soupechamp",1.0,"boîte × 284 mL",0]],[["lait",0.5,"c",0]],[["patate",4.0,"",0]],[["estragon",2.0,"t",0]]],
"38":[[["sel",0,"",0],["poivre",0,"",0]],[["cotelette",4.0,"",0]],[["huile",2.0,"s",0]],[["bouillonp",1.0,"boîte × 284 mL",0]],[["lime",3.0,"s",0]],[["dijon",1.0,"t",0]],[],[["fecule",2.0,"s",0]]],
"39":[[["farine",0.5,"c",0]],[["cuisse",8.0,"",0]],[["sel",0,"",0],["poivre",0,"",0]],[["olive",2.0,"s",0]],[["champ",8.0,"oz",0]],[["vinblanc",0.5,"c",0]],[["bouillonp",0.5,"c",0]],[["harvert",1.0,"botte",0]],[["ciboulette",0,"",0]]],
"40":[[["beurre",1.75,"s",0]],[["echalote",1.75,"s",0]],[["homard",15.0,"oz",0]],[["ricotta",0.75,"c",0]],[["parmesan",3.5,"s",0]],[["citron",1.0,"z",0]],[["citron",1.75,"t",0]],[["ciboulette",1.75,"s",0]],[["sel",0,"",0]],[["poivre",0,"",0]],[["patefraiche",0,"",0]]],
"41":[[["olive",1.0,"s",0]],[["oignon",1.0,"",0]],[["ail",2.0,"gousse",0]],[["boeufh",1.0,"lb",0]],[["thym",1.0,"t",0]],[["origan",1.0,"t",0]],[["poivre",0.5,"t",0]],[["muscade",0.25,"t",1]],[["ricotta",1.0,"c",0]],[["parmesan",0.5,"c",0]],[["oeuf",1.0,"",0]],[["persil",2.0,"s",0]],[["patefraiche",0,"",0]]],
"42":[[["basmati",0.75,"c",0]],[["brocoli",2.0,"c",0],["chouf",1.0,"c",0],["poivron",1,"c",0]],[["olive",2.0,"t",0]],[["crevette",12.0,"oz",0]],[["paprika",0.5,"t",0]],[["italien",0.5,"t",0]],[["sel",0,"",0],["poivre",0,"",0],["persil",0,"",0]],[["ail",2.0,"gousse",0]],[["citron",0.5,"",0]]],
"43":[[["patate",400.0,"g",0]],[["persil",0,"",0],["sel",0,"",0],["poivre",0,"",0]],[["panko",0.25,"c",0]],[["parmesan",2.0,"s",0]],[["olive",1.0,"t",0]],[["citron",0.5,"z",0]],[["ailsec",0.5,"t",0]],[["aiglefin",2.0,"filet",0]],[["dijon",2.0,"t",0]],[["asperge",1.0,"botte",0]],[["citron",1.0,"",0]]],
"44":[[["patate",350.0,"g",0]],[["olive",4.0,"t",0]],[["dijon",2.0,"t",0]],[["sirop",2.0,"t",0]],[["citron",1.0,"t",0]],[["ail",1.0,"gousse",0]],[["thymf",0,"",0],["poivre",0,"",0]],[["saumon",2.0,"filet",0]],[["brocoli",4.0,"c",0]]],
"45":[[["basmati",0.75,"c",0]],[["legumes",4.0,"c",0]],[["olive",4.0,"t",0]],[["tilapia",2.0,"filet",0]],[["ail",0,"gousse",0],["citron",0,"",0],["paprika",0,"",0],["origan",0,"",0]],[["yogourt",0.25,"c",0]],[["dijon",0,"",0],["herbes",0,"",0],["poivre",0,"",0]]],
"46":[[["basmati",0.75,"c",0]],[["surlonge",10.0,"oz",0]],[["huile",2.0,"t",0]],[["rouge",1.0,"",0]],[["brocoli",2.0,"c",0]],[["champ",1.0,"c",0]],[["mange",1.0,"c",0]],[["ail",0,"gousse",0],["gingembre",0,"",0]],[["soya",1.0,"s",0]],[],[["rizvin",1.0,"s",0]],[["miel",1.0,"t",0]],[["fecule",1.0,"t",0]],[["sesame",0.5,"t",0]]],
"47":[[["basmati",0.75,"c",0]],[["legumes",4.0,"c",0]],[["filetporc",10.0,"oz",0]],[["pomme",1.0,"",0]],[["huile",2.0,"t",0]],[["ail",0,"gousse",0],["thymf",0,"",0]],[["dijon",2.0,"t",0]],[["sirop",2.0,"t",0]],[["cidre",2.0,"t",0]],[]],
"48":[[["pate",4.0,"oz",0]],[["olive",1.0,"t",0]],[["crevette",12.0,"oz",0]],[["ail",2.0,"gousse",0]],[["passata",1.0,"c",0]],[["italien",0,"",0],["poivre",0,"",0]],[["epinard",3.0,"c",0]],[["creme15",0.25,"c",0]],[["parmesan",2.0,"s",0]]],
"49":[[["linguine",5.0,"oz",0]],[],[["asperge",1.0,"botte",0]],[["beurre",1.0,"s",0]],[["ail",2.0,"gousse",0]],[["creme15",0.333333,"c",0]],[["citron",0.5,"z",0]],[["parmesan",0.25,"c",0]],[["homard",10.0,"oz",0]],[["citron",2.0,"s",0]],[["persil",0,"",0]]],
"50":[[["linguine",5.0,"oz",0]],[["pouleth",1.0,"lb",0]],[["panko",0.333333,"c",0]],[["parmesan",0.25,"c",0]],[["oeuf",1.0,"",0]],[["ail",2.0,"gousse",0]],[["italien",1.0,"t",0]],[["origan",0.5,"t",0]],[["sel",0.5,"t",0]],[["poivre",0,"",0]],[["huile",2.0,"t",0]],[["ail",1.0,"t",0]],[["passata",2.0,"c",0]],[["epinard",0,"",1]],[["creme15",0.5,"c",0]],[["parmesan",4.0,"s",0]]],
"51":[[["jasmin",0.5,"c",0]],[["poitrine",2.0,"",0]],[["ailsec",0.5,"t",0]],[["paprika",0.5,"t",0]],[["sel",0,"",0],["poivre",0,"",0]],[["avocathuile",2.0,"t",0]],[["mange",1.0,"c",0]],[["edamame",0.5,"c",0]],[["concombre",0.5,"c",0]],[["carotte",0.5,"c",0]],[["avocat",0.5,"",0]],[["soya",1.0,"s",0]],[["lime",1.0,"s",0]],[["miel",1.0,"t",0]],[["sesame",0.5,"t",1]],[["gingembre",0.5,"t",1]]],
"52":[[["sushi",4.0,"pers",0]],[["sushiPoisson",1,"lb",0]],[["concombre",0,"",0]],[["edamame",0,"",0]],[["oignonr",0,"",0]],[["carotte",0,"",0]],[["avocat",0,"",0]],[["mangue",0,"",0]],[["graines",0,"",0]],[["oeufpoisson",0,"",0]],[["mayoepice",0,"",0]],[["soya",0,"",0]],[["soya",4.0,"s",0]],[["sesame",2.0,"t",0]],[["rizvin",2.0,"t",0]],[["sriracha",1.0,"t",0]],[["gingembre",1.0,"t",0]],[["ail",0.5,"t",0]],[["graines",1.0,"t",0]],[["vertoignon",2.0,"",0]]],
"53":[[["saumon",720.0,"g",0]],[["mayo",3.0,"s",0]],[["dijon",1.0,"s",0]],[["echalote",1.0,"",0]],[["citron",1.0,"",0]]],
"54":[[["nouille",4,"cuit",0]],[["beurre0",1.0,"s",0]],[["oignon",1.0,"",0]],[["thon",1.0,"boîte × 200 g",0]],[["soupecel",1.0,"boîte × 284 mL",0]],[["lait",0.5,"c",0]],[["sel",0.5,"t",0]],[["poivre",0,"",0]],[["cheddar",120.0,"g",0]],[["pois",0.5,"c",0]],[["panko",0.333333,"c",0]],[["beurre",1.0,"s",0]],[["graisse",0,"",0]]],
"55":[[["poitrine",5.0,"",0]],[["patated",1.0,"",0]],[["oignon",1.0,"",0]],[["ail",3.0,"gousse",0]],[["citron",1.0,"",0]],[["olive",1.0,"s",0]],[["paprika",2.0,"t",0]],[["ailsec",2.0,"t",0]],[["cumin",2.0,"t",0]],[["cannelle",1.0,"t",0]],[["origan",1.0,"t",0]],[["sel",1.5,"t",0]]],
"56":[[["cassonade",1.0,"s",0]],[["paprikaf",1.0,"s",0]],[["poudrechili",2.0,"t",0]],[["sel",2.0,"t",0]],[["poivre",1.0,"t",0]],[["cayenne",0.5,"t",0]],[["oignonsec",2.0,"t",0]],[["ailsec",2.0,"t",0]],[["origan",1.0,"t",0]],[["cote",2,"carré",0]],[],[["cidre",0.5,"c",0]],[["bbq",1.0,"c",0]]],
"57":[[["olive",2.0,"s",0]],[["crevette",1.5,"lb",0]],[["ail",3.0,"gousse",0]],[["creme35",1.0,"c",0]],[["bouillonp",0.5,"c",0]],[["ailsec",1.0,"t",0]],[["italien",1.0,"t",0]],[["parmesan",0.5,"c",0]],[["epinard",1.0,"c",0]],[["tomatesec",0.5,"c",0]]],
"58":[[["patate",5.0,"",0]],[["lait",0.25,"c",0]],[["beurre",2.0,"s",0]],[["sel",0,"",0]],[["poivre",0,"",0]]],
"59":[[["patate",10,"",0]],[["oeuf",6.0,"",0]],[["oignon",1.0,"",0]],[["cornichon",0.333333,"c",0]],[["mayo",0.75,"c",0]],[["vinaigre",3.0,"s",0]],[["moutarde",2.0,"s",0]],[["sucre",1.0,"s",0]],[["sel",1.0,"t",0]],[["poivre",0.25,"t",0]],[["oeuf",1.0,"",0]],[["paprika",0,"",0]]],
"60":[[["epinard",170.0,"g",0]],[["cheddar",0.333333,"c",0]],[["pomme",1.0,"",0]],[["oignonr",0.333333,"c",0]],[["canneberge",0.25,"c",0]],[["amande",0.333333,"c",0]],[["pavot",3.0,"s",0]]],
"61":[[["fusilli",4.0,"c",0]],[["cerise",8.0,"oz",0]],[["bocconcini",8.0,"oz",0]],[["epinard",1.0,"c",0]],[["basilic",0.5,"c",0]],[["olive",0.5,"c",0]],[["balsamique",0.25,"c",0]],[["miel",1.0,"s",0]],[["ail",1.0,"gousse",0]],[["sel",0,"",0],["poivre",0,"",0]]],
"62":[[["olive",2.0,"s",0],["cidre",2.0,"s",0],["dijon",0.5,"t",0],["miel",1.0,"s",0],["poivre",0,"",0]],[["olive",1.0,"t",0]],[["pacane",3.0,"oz",0]],[["sel",0.5,"t",0]],[["sirop",1.0,"t",0]],[["pomme",1.0,"",0]],[["romaine",1.0,"tête",0]],[["chevre",3.0,"oz",0]]],
"63":[[["cerise",21.0,"oz",0]],[["cerise",10.5,"oz",0]],[["poisChiche",1.0,"boîte × 14,5 oz",0]],[["concombre",1.5,"",0]],[["avocat",2.0,"",0]],[["persil",0.25,"c",0]],[["feta",3.0,"oz",0]],[["crevettecuite",1.0,"c",1]],[["olive",0.5,"c",0]],[["citron",0.25,"c",0]],[["dijon",1.0,"t",0]],[["ail",2.0,"gousse",0]],[["sel",0.25,"t",0]],[["basilic",1.0,"s",0]],[["origan",0.75,"t",0]]],
"64":[[["mais",2.0,"boîte × 341 mL",0]],[["harnoir",2.0,"boîte × 540 mL",0]],[["roma",8.0,"",0]],[["oignonr",1.0,"",0]],[["coriandre",0.75,"c",0]],[["jalapeno",2.0,"",0]],[["lime",0.25,"c",0]],[["sel",0.5,"t",0]],[["chips",0,"",0]]],
"65":[[["miracle",1.0,"s",0]],[["sure",0.5,"c",0]],[["lait",3.0,"s",0]],[["sucre",2.0,"t",0]],[["citron",2.0,"t",0]],[["oeuf",4.0,"",0]],[["bacon",6.0,"tranche",0]],[["epinard",227.0,"g",0]],[["champ",1.0,"c",0]],[["parmesan",0.5,"c",0]]],
"66":[[["verdure",2.0,"c",0]],[["concombre",0.5,"c",0]],[["tomate",0.5,"c",0]],[["poivron",0.25,"",0]],[["thon",1.0,"boîte × 170 g",0]],[["poisChiche",0.5,"c",0]],[["feta",1.0,"s",1]],[["olive",1.0,"t",0]],[["citron",1.0,"s",0]],[["dijon",1.0,"t",0]],[["poivre",0,"",0],["ail",0,"gousse",0],["origan",0,"",0]]],
"67":[[["pouletc",4.0,"oz",0]],[["verdure",2.0,"c",0]],[["avocat",0.25,"",0]],[["concombre",0.5,"c",0]],[["cerise",0.5,"c",0]],[["vert",0.25,"c",0]],[["feta",0,"",1]],[["olive",1.0,"t",0]],[["citron",0,"",0],["poivre",0,"",0],["herbes",0,"",0]]],
"68":[[["quinoa",0.5,"c",0]],[],[["roma",2.0,"",0]],[["epinard",0.5,"c",0]],[["oignonr",0.333333,"c",0]],[["citron",2.0,"s",0]],[["olive",2.0,"s",0]],[["sel",0.5,"t",0]],[["epinard",0,"",0]],[["avocat",2.0,"",0]],[["feta",0.25,"c",0]],[["crevettecuite",16.0,"oz",0]]],
"69":[[["rizlong",2.0,"c",0]],[],[["soya",0.5,"c",0]],[["huile",0.5,"c",0]],[["soupeoignon",1.0,"sachet",0]],[["oignon",1.0,"",0]],[["champboite",1.0,"boîte × 284 mL",0]],[["vert",1.0,"",0]],[["celeri",1.0,"branche",0]],[["pouletc",3.0,"c",0]]],
"70":[[["patateg",1.0,"paquet × 650 g",0]],[["soupecel",1.0,"boîte × 284 mL",0]],[["soupep",1.0,"boîte × 284 mL",0]],[["cheddar",1.0,"c",0]],[["lait",1.0,"c",0]],[["sure",0.5,"c",0]],[["oignon",0.5,"c",0]],[["sel",0,"",0],["poivre",0,"",0]]],
"71":[[["olive",2.0,"s",0]],[["citron",1.0,"",0]],[],[["vinrougevin",2.0,"s",0]],[["persil",2.0,"s",0]],[["basilicsec",2.0,"t",0]],[["ail",2.0,"t",0]],[["origan",1.0,"t",0]],[["sel",1.0,"t",0]],[["poivre",0,"",0]],[["haut",1.0,"lb",0]],[["olive",1.0,"s",0]],[["romaine",4.0,"c",0]],[["concombre",1.0,"",0]],[["roma",2.0,"",0]],[["oignonr",1.0,"",0]],[["avocat",1.0,"",0]],[["olives",0.333333,"c",1]],[["citron",0.5,"",0]]],
"72":[[["boeufh",2.0,"lb",0]],[["oignon",1.0,"",0]],[["vert",1.0,"",0]],[["rouge",1.0,"",0]],[["champ",4.0,"c",0]],[["celeri",4.0,"branche",0]],[["chiliheinz",2.0,"bouteille × 750 mL",0]],[["des",2.0,"boîte × 540 mL",0]],[["saucetom",1.0,"boîte × 398 mL",0]],[["patetom",2.0,"boîte × 156 mL",0]],[["origan",1.0,"s",0]],[["thym",1.0,"t",0]],[["basilicsec",1.0,"t",0]],[["piment",1.0,"t",0]],[["marjolaine",1.0,"t",0]],[["cassonade",1.0,"s",0]],[["sel",0,"",0],["poivre",0,"",0]]],
"73":[[["mayo",0.5,"c",0]],[["ketchup",2.0,"s",0]],[["sriracha",2.0,"s",0]],[["worc",1.0,"t",0]],[["ailsec",0.5,"t",0]],[["poivre",0.25,"t",0]]],
"74":[[["miel",0.25,"c",0]],[["dijon",0.25,"c",0]],[["mayo",0.25,"c",0]],[["citron",1.0,"s",0]],[["paprika",0.25,"t",0]]],
"75":[[["beurre",6.0,"s",0]],[["citron",0.5,"",0]],[["ail",4.0,"gousse",0]],[["dijon",1.0,"s",0]],[["cayenne",0,"",0]],[["paprika",0.25,"t",0]],[["persil",2.0,"s",0]],[["ciboulette",1.0,"s",0]],[["thym",2.0,"t",0]],[["piment",0.25,"t",0]],[["sel",0,"",0],["poivre",0,"",0]]],
"76":[[["sure",0.75,"c",0]],[["mayo",0.25,"c",0]],[["avocat",1.0,"",0]],[["ranch",1.0,"s",0]],[["citron",1.0,"t",0]],[]],
"77":[[["sucre",0.5,"c",0]],[["ketchup",5.0,"s",0]],[["rizvina",0.5,"c",0]],[["soya",1.0,"s",0]],[["ailsec",0.5,"t",0]],[["sel",0.25,"t",0]]],
"78":[[["mayo",0.5,"c",0]],[["basilic",2.0,"c",0]],[["ail",3.0,"gousse",0]],[["citron",1.5,"s",0]]],
"79":[[["olive",1.0,"t",0]],[["ail",1.0,"gousse",0]],[["passata",1.0,"c",0]],[["creme15",0.25,"c",0]],[["parmesan",2.0,"s",0]],[["italien",1.0,"t",0]],[["sel",0,"",0],["poivre",0,"",0]],[["epinard",3.0,"c",1]],[["piment",0,"",1]],[["basilic",0,"",1]]],
"80":[[["olive",1.0,"t",0]],[["citron",1.0,"s",0]],[["dijon",1.0,"t",0]],[],[["poivre",0,"",0],["ail",0,"gousse",0],["origan",0,"",0]]],
"81":[[["cassonade",1.0,"c",0]],[["ketchup",1.0,"c",0]],[],[["vinaigre",0.333333,"c",0]],[["oignon",1.0,"",0]],[["worc",1.0,"s",0]]],
"82":[[["cornichon",1.0,"jus",0]],[["ketchup",1.0,"c",0]],[["moutardes",3.0,"t",0]],[["vert",0.5,"",0]],[["oignon",1.0,"",0]],[["cassonade",4.0,"t",0]]],
"83":[[["tomate",8.0,"c",0]],[["oignon",2.0,"",0]],[["jalapeno",3.0,"",1]],[["rouge",1.0,"",0]],[["jaune",1.0,"",0]],[["orange",1.0,"",0]],[["vert",3.0,"",0]],[["ail",4.0,"gousse",0]],[["patetom",2.0,"boîte × 156 mL",0]],[["cassonade",2.0,"s",0]],[["sel",1.0,"s",0]],[["paprika",2.0,"s",0]],[["origan",1.0,"s",0]],[["grainec",1.0,"s",0]],[["cidre",1.0,"c",0]],[["vinaigre",1.0,"c",0]]],
"84":[[["ail",1.0,"bulbe",0]],[["sel",0.25,"t",0]],[["olive",0.5,"t",0]],[["poivre",0,"",0]],[["mayo",1.0,"c",0]]],
"85":[[],[],[["bouillonp",1.0,"boîte × 284 mL",0]],[["fecule",2.0,"s",0]],[["sel",0,"",0],["poivre",0,"",0]]],
"86":[[],[],[["fecule",2.0,"s",0]],[]],
"87":[[["poudrechili",4.0,"s",0]],[["ailsec",1.0,"t",0]],[["oignonsec",1.0,"t",0]],[["piment",1.0,"t",0]],[["cayenne",0.25,"t",0]],[["origan",1.0,"t",0]],[["paprika",2.0,"t",0]],[["cumin",2.0,"s",0]],[["sel",3.0,"t",0]],[["poivre",4.0,"t",0]]],
"88":[[["oignonr",2.0,"",0]],[["huile",0.5,"c",0]],[["rizvin",0.25,"c",0]],[["sel",0,"",0],["poivre",0,"",0]]],
"89":[[["origan",2.0,"s",0]],[["basilicsec",1.5,"s",0]],[["persilsec",1.0,"s",0]],[["ailsec",2.0,"t",0]],[["oignonsec",1.0,"t",0]],[["aneth",1.0,"t",0]],[["thym",1.0,"t",0]],[["poivre",0.5,"t",0]],[["romarinsec",0.5,"t",1]]],
"90":[[["homard",1.0,"lb",0]],[["mayo",0.333333,"c",0]],[["citron",2.0,"t",0]],[["celeri",0.25,"c",0]],[["persil",1.0,"t",0]],[["vertoignon",2.0,"t",0]],[["sriracha",0,"",0]],[["sel",0,"",0]],[["poivre",0,"",0]],[["hotdog",4.0,"",0]],[["beurre",2.0,"s",0]],[["laitue",0,"",1]]],
"91":[[["thon",2.0,"boîte × 5 oz",0]],[["echalote",1.0,"",0]],[["mayo",2.0,"s",0]],[["citron",1.0,"s",0]],[["persil",1.0,"s",0]],[["sel",0.125,"t",0]],[["piquante",0,"",0]],[["poivre",0,"",0]],[["painble",4.0,"tranche",0]],[["tomate",2.0,"",0]],[["cheddar",0.5,"c",0]]],
"92":[[["tournesol",1.0,"c",0]],[["epeautre",0.5,"c",0]],[["levuren",0.5,"c",0]],[["sel",0.5,"t",0]],[["huile",0.5,"c",0]],[["citron",2.0,"s",0]],[["patate",1.0,"",0]],[["carotte",1.0,"",0]],[["oignon",1.0,"",0]],[["celeri",1.0,"branche",0]],[["ail",1.0,"gousse",0]],[],[["thym",0.5,"t",0]],[["basilicsec",0.5,"t",0]],[["sauge",0.5,"t",0]],[["sarriette",0.5,"t",0]],[["poivre",0.5,"t",0]],[["moutardes",0.5,"t",0]],[["graisse",0,"",0]]],
"93":[[["aile",2.0,"lb",0]],[["bbqepice",0,"",0]]],
"94":[[["bacon",3.0,"tranche",0]],[["painmulti",2.0,"tranche",0]],[["tomate",1.0,"",0]],[["sel",0,"",0]],[["poivre",0,"",0]],[["mayo",1.0,"s",0]],[["laitue",0,"",0]]],
"95":[[["sucre",2.0,"c",0]],[["beurre",0.5,"c",0]],[["lait",0.666667,"c",0]],[["guimauve",12.0,"",0]],[["pepite",2.0,"c",0]],[["vanille",1.0,"t",0]],[["noix",0,"",1]]],
"96":[[["pomme",5.0,"",0]],[["sirop",0.75,"c",0]],[["farine",0.5,"c",0]],[["avoine",0.5,"c",0]],[["cassonade",0.5,"c",0]],[["sel",0,"",0]],[["beurre",0.5,"c",0]]],
"97":[[["creamcheese",227.0,"g",0]],[["cassonade",0.5,"c",0]],[["caramel",2.0,"contenant × 227 g",0]],[["skor",2.0,"sachet × 200 g",0]],[["citron",1.0,"s",0]],[["pomme",8.0,"",0]]],
"98":[[["graham",2.0,"c",0]],[["beurre",0.5,"c",0]],[["creamcheese",250.0,"g",0]],[["sucre",1.0,"c",0]],[["cool",1.0,"contenant × 1 L",0]],[["ceriseboite",1.0,"boîte × 540 mL",0]]],
"99":[[["gateau",1.0,"boîte",0]],[["oeuf",4.0,"",0]],[["huile",1.0,"c",0]],[["mandarine",2.0,"boîte × 284 mL",0]],[["ananasb",1.0,"boîte × 398 mL",0]],[["poudingv",153,"g",0]],[["cool",1.0,"contenant × 1 L",0]],[],[["fraise",0,"",1],["kiwi",0,"",1]]],
"100":[[["farine",2.0,"c",0]],[["sucre",1.0,"c",0]],[["soda",1.0,"t",0]],[["sel",0.5,"t",0]],[["cacao",0.5,"c",0]],[["miracle",1.0,"c",0]],[["vanille",0.5,"t",0]],[["grenoble",1.0,"c",0]],[]],
"101":[[["avocat",1.0,"",0]],[["cacao",3.0,"s",0]],[["sirop",3.0,"s",0]],[["lait",3.0,"s",0]],[["vanille",1.0,"t",0]],[["fruit",1.0,"c",0]]],
"102":[[["farine",1.5,"c",0]],[["beurre",0.75,"c",0]],[["pacane",1.0,"c",0]],[["creamcheese",227.0,"g",0]],[["sucreGlace",1.0,"c",0]],[["cool",1.0,"contenant × 1 L",0]],[["poudingv",96,"g",0]],[["poudingc",1.0,"paquet × 3,4 oz",0]],[["lait",3.0,"c",0]],[],[["chocolat",0,"",1]]],
"103":[[["sucre",1.0,"c",0]],[["farine",2.0,"c",0]],[["soda",1.0,"t",0]],[["vanille",1.0,"t",0]],[["sure",3.0,"s",0]],[["oeuf",2.0,"",0]],[["beurre",0.5,"c",0]],[["banane",3.0,"",0]],[["pepite",0.75,"c",0]]],
"104":[[["farine",1.5,"c",0]],[["avoine",1.0,"c",0]],[["amandef",0.5,"c",0]],[["cassonade",1.5,"c",0]],[["sel",1.0,"t",0]],[["poudre",1.0,"s",0]],[["huile",0.5,"c",0]],[["oeuf",3.0,"",0]],[["lait",0.5,"c",0]],[["bleuet",2.0,"c",0]]],
"105":[[["sucre",3.0,"s",0]],[["cassonade",3.0,"s",0]],[["farine",11.0,"s",0]],[["cannelle",0.5,"t",0]],[["sel",0,"",0]],[["beurre0",5.0,"s",0]],[["farine",2.5,"c",0]],[["poudre",2.5,"t",0]],[["sel",1.0,"t",0]],[["cannelle",2.0,"t",0]],[["sucre",0.75,"c",0]],[["oeuf",2.0,"",0]],[["beurre0",4.0,"s",0]],[["huile",0.25,"c",0]],[["lait",1.0,"c",0]],[["vanille",1.5,"t",0]],[["pomme",1.0,"c",0]]],
"106":[[["poitrine",3.0,"",0]],[["olive",1.0,"s",0]],[["ailsec",1.5,"t",0]],[["oignonsec",1.0,"t",0]],[["paprika",1.0,"t",0]],[["origan",1.0,"t",0]],[["sel",0.75,"t",0]],[["poivre",0.5,"t",0]],[["citron",1.0,"s",0]]],
"107":[[["levure",2.0,"t",0]],[["sucre",1.0,"s",0]],[],[["farine",3.0,"c",0]],[["sel",1.0,"t",0]],[["olive",2.0,"s",0]]],
"108":[[["boeufh",1.5,"lb",0]],[["sel",0.25,"t",0]],[["selail",0.5,"t",0]],[["seloignon",0.5,"t",0]],[["paprika",0.5,"t",0]],[["poivre",0.25,"t",0]],[["cayenne",0.5,"t",0]],[["origan",0.5,"t",0]],[["chapelure",0.5,"c",0]]],
"109":[[["echalote",1.0,"",0]],[["ail",1.0,"t",0]],[["huile",0,"",0]],[["boeufh",1.0,"lb",0]],[["tacos",3.0,"s",0]],[],[["creamcheese",250.0,"g",0]],[["sure",0.5,"c",0]],[["tacos",1.5,"t",0]],[["salsa",1.0,"bouteille × 418 mL",0]],[["tomate",0,"",0],["poivron",0,"",0],["laitue",0,"",0],["cheddar",0,"",0]]],
"110":[[["farine",3.5,"c",0]],[["sel",0.5,"t",0]],[["oeuf",4.0,"",0]],[],[["olive",1.0,"t",0]]],
"114":[[["dinde",15,"lb",0]],[["carotte",2.0,"",0]],[["oignon",1.0,"",0]],[["celeri",1.0,"branche",0]],[["farce",0,"",0]],[["beurre",0,"",0]],[["bouillonp",1.0,"boîte × 284 mL",0]],[["sel",0,"",0],["poivre",0,"",0]]],
"115":[[["patate",3.0,"",0]],[["sel",0,"",0],["poivre",0,"",0]],[["beurre",2.0,"s",0]],[["bouillonp",0.25,"c",0]],[["oignon",1.0,"",0]],[["sarriette",1.0,"s",0]],[["pain",10.0,"tranche",0]],[["bouillonp",0,"",0]]],
"117":[[["jambonos",8,"lb",0]],[],[["cassonade",0.5,"c",0]],[["sirop",0.25,"c",0]],[["moutarde",2.0,"s",0]]],
"118":[[["patate",0,"",0]],[["champ",0,"",0]],[["brocoli",0,"",0]],[["chouf",0,"",0]],[["poivron",0,"",0]],[["oignon",0,"",0]],[["courgette",0,"",0]],[["boeuf",0,"",0]],[["poulet",0,"",0]],[["petoncle",0,"",0]],[["crevette",0,"",0]],[["bacon",0,"",0]],[["baguette",0,"",0]],[["fromageR",0,"",0]],[["sel",0,"",0],["poivre",0,"",0]]],
"119":[[["bouillonb",2.25,"c",0]],[["soupeoignon",1.0,"sachet",0]],[],[["vinrouge",1.0,"c",0]],[["ail",3.0,"gousse",0]],[["laurier",1.0,"",0]],[["girofle",3.0,"",0]],[["worc",1.0,"s",0]],[["tabasco",0,"",0]],[["chiliheinz",0.666667,"c",0]],[["patate",0,"",0]],[["champ",0,"",0]],[["brocoli",0,"",0]],[["chouf",0,"",0]],[["carotte",0,"",0]],[["asperge",0,"",0]],[["poivron",0,"",0]],[["courgette",0,"",0]],[["boeuf",0,"",0]],[["poulet",0,"",0]],[["petoncle",0,"",0]],[["crevette",0,"",0]],[["baguette",0,"",0]],[["sel",0,"",0],["poivre",0,"",0]]]};

// A canonical product can have several recipes, units and preparations.
// Convert compatible amounts before rounding once for the whole shopping trip.
function amount(x){
 const whole=Math.floor(x+1e-5),f=x-whole;
 if(f<.0001)return String(whole);
 const fraction=['','⅛','¼','⅜','½','⅝','¾','⅞'][Math.round(f*8)];
 if(Math.abs(f*8-Math.round(f*8))<.001&&fraction)return (whole?whole+' ':'')+fraction;
 if(Math.abs(f-1/3)<.001||Math.abs(f-2/3)<.001)return (whole?whole+' ':'')+(f<.5?'⅓':'⅔');
 return (Math.round(x*100)/100).toLocaleString('fr-CA');
}
const plural=(u,q)=>q>=2?u.replace(/^(boîte|contenant|paquet|sac|bouteille|mesure|gousse|filet|tête|branche|tranche|sachet|botte|bulbe|carré|canette)\b/,'$1s'):u;
const produce={poivron:1,oignon:1,oignonr:1,carotte:2,patate:1,navet:.5,rouge:1,vert:1,tomate:1.5,pomme:1,echalote:5,concombre:.5,vertoignon:6,celeri:3,romaine:.2,citron:4,lime:8};
const discrete=new Set('ail avocat banane oignon navet patate carotte rouge vert jaune orange tomate roma pomme lime citron echalote concombre vertoignon oignonr celeri romaine poivron jalapeno'.split(' '));
const liquid=new Set('bouillonp bouillonb chiliheinz salsa patetom des saucetom'.split(' '));
function volume(t){
 const cups=t/48;
 if(t>=12){
  const friendly=[0,1/8,1/4,1/3,3/8,1/2,5/8,2/3,3/4,7/8,1];
  const goal=Math.floor(cups)+friendly.find(f=>f>=cups%1-.00001);
  const rounded=goal>cups+.00001;
  if(!rounded||t>=24)return (rounded?'≈ ':'')+amount(goal)+(goal>=2?' tasses':' tasse');
 }
 if(t>=3&&t/3*8%1<.0001)return amount(t/3)+' c. à soupe';
 if(t<6)return amount(t)+' c. à thé';
 return Math.round(t*5)+' mL';
}
function summarize(item){
 const k=item.key,units=new Map();
 let approx=false;
 const add=(u,v)=>units.set(u,(units.get(u)||0)+v);
 for(const p of item.parts){
  let {qty:q,unit:u}=p;
  if(!q)continue;
  if(p.r.id===42&&['brocoli','chouf','poivron'].includes(k))approx=true;
  if(u==='c'||u==='s'||u==='t'){q*=u==='c'?48:u==='s'?3:1;u='t'}
  if(u==='lb'){q*=16;u='oz'}
  if(u==='oz'&&k==='beurre0'){q*=6;u='t'}
  if(u==='t'&&produce[k]){
   q=q*produce[k]/48;approx=true;
   u=k==='celeri'?'branche':k==='romaine'?'tête':'';
  }
  if(u==='t'&&k==='ail'){u='gousse';approx=true}
  if(u==='g'&&k==='patate'){q/=150;u='';approx=true}
  if(k==='citron'&&u==='z'){add('z',q);continue}
  
  if(k==='rizlong'&&u==='cuit'){q/=3;u='c';approx=true}
  if(k==='saumon'&&u==='filet'&&item.parts.some(x=>x.unit==='g')){q*=170;u='g';approx=true}
  if(k==='fromage'||k==='cheddar'){
   if(u==='t'){q=q*120/48;u='g';approx=true}
  }
  add(u,q);
 }
 // Both zest and juice can come from the same fruit.
 if(units.has('z')){units.set('',Math.max(units.get('')||0,units.get('z')));units.delete('z')}
 if(units.has('g')&&units.has('oz')){
  add('g',units.get('oz')*28.34952);units.delete('oz');
 }
 if(liquid.has(k)&&units.size>1){
  let total=0;
  for(const [u,q] of [...units]){
   const size=/× (\d+) mL/.exec(u);
   if(size||u==='ml'||u==='t'){
    total+=q*(size?Number(size[1]):u==='t'?5:1);units.delete(u);
   }
  }
  if(total)add('ml',total);
 }
 if(k==='thon'&&units.size>1){
  const n=[...units.values()].reduce((a,b)=>a+b,0);
  const w=[...units].reduce((v,[u,q])=>v+q*(u.endsWith('oz')?142:parseInt(u.split(' × ')[1])),0);
  units.clear();add('boîte',n);item.suffix=' ('+w+' g)';
 }
 const amounts=[];
 for(let [u,q] of units){
  if(discrete.has(k)&&['','branche','gousse','tête'].includes(u))q=Math.ceil(q-.00001);
  if(u==='t'){amounts.push(volume(q));continue}
  if(u==='ml'){amounts.push(q>=1000?amount(q/1000)+' L':Math.ceil(q-.0001)+' mL');continue}
  if(u==='g'){amounts.push(q>=1000?amount(q/1000)+' kg':Math.round(q)+' g');continue}
  if(u==='oz'&&q>=16){amounts.push(amount(q/16)+' lb');continue}
  if(u==='cuit'){amounts.push(amount(q)+(k==='nouille'?' tasses cuites':' tasses de riz cuit'));continue}
  if(u==='pers'){amounts.push('pour '+amount(q));continue}
  if(u==='jus'){amounts.push(amount(q)+' tasse de jus');continue}
  amounts.push((amount(q)+' '+plural(u,q)).trim());
 }
 item.optional=item.parts.every(p=>p.optional);
 item.summary=((approx&&amounts.length?'≈ ':'')+amounts.join(' + ')+(item.suffix||'')).replace('≈ ≈ ','≈ ');
 if(k==='pouletentier')item.summary=item.parts.length+' ('+item.summary+')';
 if(k==='haut'&&units.has('')&&units.size>1)item.summary=item.summary.replace(' + ',' morceaux + ');
 item.text=item.name+(item.summary?' — '+item.summary:'')+(item.optional?' (facultatif)':'');
 item.token='product.'+k+'@'+item.parts.map(p=>p.r.id).join(',');
 return item;
}
function shopping(){
 const items=new Map();
 for(const r of marketRecipes)if(selected.has(r.id)){
  const sources=r.ingredients.filter(x=>typeof x==='string');
  sources.forEach((source,index)=>{
   for(const [key,qty,unit,optional] of recipesToProducts[r.id][index]){
    if((key==='farce'&&selected.has(115))||(key==='spaghetti'&&selected.has(72))||(key==='patefraiche'&&selected.has(110)))continue;
    if(!items.has(key)){
     const [name,aisle]=products[key];
     items.set(key,{name,aisle,key,parts:[]});
    }
    items.get(key).parts.push({r,source,qty,unit,optional});
   }
  });
 }
 return [...items.values()].map(summarize).sort((a,b)=>a.aisle-b.aisle||a.name.localeCompare(b.name,'fr'));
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
  
  const groups=departments.map((name,k)=>{
   const rows=groceryRows.map((i,n)=>i.aisle!==k?'':`<div class="grocery">
    <label><input type="checkbox" data-item="${n}" ${bought.has(i.token)?'checked':''}><span class="product">${i.name}${i.optional?'<small>Facultatif</small>':''}</span><span class="quantity">${i.summary}</span></label>
    <details><summary aria-label="Détail pour ${i.text.replaceAll('"','&quot;')}">${icon('down')}</summary>
    ${i.parts.map(p=>'<p><strong>'+p.r.title+'</strong> · '+p.source+'</p>').join('')}</details>
    </div>`).join('');
   return rows?`<section class="department"><h3>${name}</h3>${rows}</section>`:'';
  }).join('');
  detail.innerHTML=`<div class="marketHead"><h2 id="dialog-title">Ma liste d’épicerie</h2>
   <p id="recipeNames">${shopCount()} · ${groceryRows.length} articles</p>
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
 $('#options').innerHTML=rows.map(r=>`<label class="shopOption"><input type="checkbox" data-choose="${r.id}" ${selected.has(r.id)?'checked':''}><span class="shop-thumb${frameClass(r)}"><img loading="lazy" alt="" src="images/${r.image}"></span><span>${r.title}<small>${short[r.chapter]} · Nº ${r.id}</small></span></label>`).join('')||'<p class="noChoice">'+(pickFavourites==='chosen'&&!selected.size?'Choisissez une recette dans « Toutes ».':pickFavourites==='fav'&&!favs.size?'Aucune recette dans vos favoris.':'Aucune recette trouvée.')+'</p>';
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


// Lay out only the two endpoints. Move the controls between them with
// fractional transforms so the browser never rounds a new font size per frame.
const cookbookBar=document.querySelector('body>header');
const menuParts=[...cookbookBar.querySelectorAll('.brand,.navitem,#fav,#basket')];
const phoneMenu=matchMedia('(max-width:680px),(max-aspect-ratio:2/3)');
let menuMoves=[];
function syncCookbookBar(event){
 const was=cookbookBar.classList.contains('compact');
 const small=scrollY>(phoneMenu.matches?24:56) || (was && scrollY>10);
 if(was===small)return;
 const animate=event?.type==='scroll' && !quietMotion.matches && !!cookbookBar.animate;
 const phone=phoneMenu.matches;
 const parts=phone?[...menuParts,cookbookBar.querySelector('#basket .ico'),cookbookBar.querySelector('.basket-face')]:menuParts;
 const measure=el=>el.getBoundingClientRect();
 const underline=el=>el.offsetHeight/2-parseFloat(getComputedStyle(el,'::after').bottom);
 const current=cookbookBar.querySelector('.navitem.active');
 const mark=animate&&current?underline(current):0;
 const from=animate?parts.map(measure):[];
 menuMoves.forEach(move=>move.cancel());
 menuMoves=[];
 cookbookBar.classList.toggle('compact',small);
 if(!animate)return;
 const to=parts.map(measure);
 const style=getComputedStyle(cookbookBar);
 const timing={duration:parseFloat(style.getPropertyValue('--bar-time')),easing:style.getPropertyValue('--bar-curve').trim()};
 const motion=(el,frames)=>menuMoves.push(el.animate(frames,timing));
 const basket=parts.indexOf(document.getElementById('basket'));
 // Keep the underline with the baseline even as the hit area changes height.
 if(current && window.KeyframeEffect && 'pseudoElement' in KeyframeEffect.prototype){
  const i=parts.indexOf(current);
  const delta=mark*(phone?1:to[i].width/from[i].width)-underline(current);
  if(Number.isFinite(delta))menuMoves.push(current.animate([{transform:'translateY('+delta+'px)'},{transform:'none'}],{...timing,pseudoElement:'::after'}));
 }
 parts.forEach((el,i)=>{
  const a=from[i],b=to[i];
  if(!a.width || !b.width)return;
  let x=a.left-b.left+(a.width-b.width)/2;
  const y=a.top-b.top+(a.height-b.height)/2;
  let scale=a.width/b.width;
  if(phone&&el.classList.contains('navitem')){
   // Pull the labels together below the other controls, then lift them.
   const lift=small?'cubic-bezier(.44,0,.36,1)':'cubic-bezier(.2,.4,.24,1)';
   motion(el,[{transform:'translateX('+x+'px)'},{transform:'none'}]);
   menuMoves.push(el.animate([{translate:'0 '+y+'px'},{translate:'0 0'}],{...timing,easing:lift}));
   return
  }
  if(phone&&i===basket){
   // The pill contracts toward the right; the cart glides independently.
   x=a.right-b.right;
   motion(el,[{transform:'translate('+x+'px,'+y+'px)'},{transform:'none'}]);
   return
  }
  if(phone&&el.classList.contains('basket-face')){
   return motion(el,[{right:from[basket].right-a.right+'px',width:a.width+'px',height:a.height+'px'},{right:to[basket].right-b.right+'px',width:b.width+'px',height:b.height+'px'}]);
  }
  if(phone&&el.classList.contains('cart')){
   x-=from[basket].right-to[basket].right;
   return motion(el,[{transform:'translateX('+x+'px) scale('+scale+')'},{transform:'none'}]);
  }
  // Let the button outline change height without stretching its text.
  const sy=!phone&&innerWidth<=1160&&el.closest('.quick')?a.height/b.height:scale;
  const start={transform:'translate('+x+'px,'+y+'px) scale('+scale+','+sy+')'};
  const finish={transform:'none'};
  if(!phone&&innerWidth>1160&&el.closest('.quick')){
   start.height=a.height/scale+'px';
   finish.height=b.height+'px';
  }
  motion(el,[start,finish]);
 });
}
window.addEventListener('scroll',syncCookbookBar,{passive:true});
window.addEventListener('pageshow',syncCookbookBar);
syncCookbookBar();

// Escape closes a dialog without turning a pointer click into keyboard navigation.
// Preserve the browser's focus restoration so Tab continues from the same control.
document.addEventListener('pointerdown',()=>{
 document.documentElement.classList.add('pointer-input');
},{capture:true,passive:true});
document.addEventListener('keydown',event=>{
 if(!['Escape','Shift','Control','Alt','Meta'].includes(event.key))
  document.documentElement.classList.remove('pointer-input');
},true);
