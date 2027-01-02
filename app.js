(function(){
"use strict";
const tg=window.Telegram&&window.Telegram.WebApp;
if(tg){try{tg.ready();tg.expand();tg.setHeaderColor("#09090b");tg.setBackgroundColor("#09090b")}catch(e){}}
const catalog=window.FRAME_CATALOG||[];
const byId=id=>catalog.find(m=>m.id===id);
function mergeMovie(m){const i=catalog.findIndex(x=>x.id===m.id);if(i<0)catalog.push(m);else catalog[i]=m;}
const root=document.getElementById("app");
const imgBase="https://image.tmdb.org/t/p/w500";
const icons={
calendar:'<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M7 3v4M17 3v4M3 10h18M8 14h1M12 14h1M16 14h1M8 17h1M12 17h1"/>',
disc:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M5 10a7 7 0 0 1 5-5m4 14a7 7 0 0 0 5-5"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2-2z"/>',
search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
filter:'<path d="M4 7h16M7 12h10M10 17h4"/>',
left:'<path d="m14 5-7 7 7 7"/>',
right:'<path d="m10 5 7 7-7 7"/>',
close:'<path d="m6 6 12 12M18 6 6 18"/>'
};
const svg=n=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+(icons[n]||"")+'</svg>';
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const photo=m=>'<img loading="lazy" src="'+imgBase+esc(m.poster)+'" alt="'+esc(m.title)+'" onerror="this.style.opacity=0">';
const months=["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
let state={entries:[],folders:["Хочу посмотреть","Фавориты"]};
const ui={tab:"diary",month:new Date().getMonth(),year:new Date().getFullYear(),date:today(),id:null,open:false,folder:null,mode:"collections",searchOpen:false,filterOpen:false,query:"",genre:"",sort:"default",addQuery:""};
const telegramStore=!!(tg&&tg.initData&&tg.CloudStorage&&typeof tg.CloudStorage.getItem==="function");
let savedQueue=Promise.resolve(),toastTimer;
function notify(msg){let e=document.querySelector(".toast");if(!e){e=document.createElement("div");e.className="toast";document.body.appendChild(e)}e.textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.remove(),3000)}
const get=(key)=>new Promise((resolve,reject)=>tg.CloudStorage.getItem(key,(err,value)=>err?reject(err):resolve(value)));
const set=(key,value)=>new Promise((resolve,reject)=>tg.CloudStorage.setItem(key,value,err=>err?reject(err):resolve()));
async function load(){
 try{
  if(telegramStore){
   const bank=(await get("frame_active_bank"))||"a";
   const n=Number((await get("frame_"+bank+"_count"))||0);
   if(n<0||n>500)throw Error("Некорректный архив");
   if(n){let text="";for(let i=0;i<n;i++)text+=await get("frame_"+bank+"_"+i);state=JSON.parse(decodeURIComponent(text))}
  }else{
   const json=localStorage.getItem("frame_state_v2");if(json)state=JSON.parse(json);
  }
  if(!Array.isArray(state.entries))state.entries=[];
  for(const e of state.entries)if(e.movie&&e.movie.id===e.id)mergeMovie(e.movie);
  if(!Array.isArray(state.folders))state.folders=["Хочу посмотреть"];if(!state.folders.includes("Фавориты"))state.folders.push("Фавориты");
 }catch(err){console.error("Storage read",err);notify("Не удалось загрузить сохранённые данные")}
 render();
}
async function persist(snapshot){
 const json=JSON.stringify(snapshot);
 if(!telegramStore){localStorage.setItem("frame_state_v2",json);return}
 // Alternate banks: commit pointer only after all chunks were written.
 const encoded=encodeURIComponent(json);
 const active=(await get("frame_active_bank"))||"a",bank=active==="a"?"b":"a";
 const chunks=encoded.match(/.{1,2800}/g)||[""];
 if(chunks.length>500)throw Error("Превышен лимит хранения");
 for(let i=0;i<chunks.length;i++)await set("frame_"+bank+"_"+i,chunks[i]);
 await set("frame_"+bank+"_count",String(chunks.length));
 await set("frame_active_bank",bank);
}
function save(){for(const e of state.entries){const m=byId(e.id);if(m)e.movie=m;}const snapshot=JSON.parse(JSON.stringify(state));savedQueue=savedQueue.catch(()=>{}).then(()=>persist(snapshot)).catch(e=>{console.error("Storage write",e);notify("Не получилось сохранить — проверь Telegram")});return savedQueue}
const entry=id=>state.entries.find(e=>e.id===id);
const viewed=e=>!!(e&&e.views&&e.views.length);
const watched=()=>state.entries.filter(viewed).map(e=>byId(e.id)).filter(Boolean);
const planned=()=>state.entries.filter(e=>e.planned&&!viewed(e)).map(e=>byId(e.id)).filter(Boolean);
const viewsOn=date=>state.entries.flatMap(e=>(e.views||[]).filter(v=>v.date===date).map(v=>({movie:byId(e.id),view:v}))).filter(x=>x.movie).sort((a,b)=>(a.view.created||0)-(b.view.created||0));
function haptic(){try{tg&&tg.HapticFeedback&&tg.HapticFeedback.selectionChanged()}catch(e){}}
function monthMove(delta){ui.month+=delta;if(ui.month>11){ui.month=0;ui.year++}if(ui.month<0){ui.month=11;ui.year--}ui.date=ui.year+"-"+String(ui.month+1).padStart(2,"0")+"-01"}
function round(name,action,label){return '<button class="round" data-action="'+action+'" aria-label="'+esc(label||action)+'">'+svg(name)+'</button>'}
function diary(){
 const first=(new Date(ui.year,ui.month,1).getDay()+6)%7;
 const count=new Date(ui.year,ui.month+1,0).getDate();
 let cells='<span></span>'.repeat(first);
 for(let d=1;d<=count;d++){
  const date=ui.year+"-"+String(ui.month+1).padStart(2,"0")+"-"+String(d).padStart(2,"0"),items=viewsOn(date);
  cells+='<button class="day '+(ui.date===date?"current":"")+'" data-date="'+date+'" aria-label="'+d+' '+months[ui.month]+', '+items.length+' просмотров">'+(items.length?photo(items[0].movie):"")+'<span class="num">'+d+'</span>'+(items.length>1?'<span class="more">+'+(items.length-1)+'</span>':"")+'</button>';
 }
 const dateViews=viewsOn(ui.date);
 return '<h1>Дневник</h1><div class="toolbar"><div><h2>'+months[ui.month]+'</h2><span class="muted small">'+ui.year+'</span></div><div class="actions">'+round("left","month-prev","Предыдущий месяц")+round("right","month-next","Следующий месяц")+'</div></div><div class="calendar">'+["ПН","ВТ","СР","ЧТ","ПТ","СБ","ВС"].map(w=>'<div class="week">'+w+'</div>').join("")+cells+'</div><section class="history"><div class="history-top"><strong>'+ui.date.split("-").reverse().join(".")+'</strong><span class="muted small">'+dateViews.length+' просмотров</span></div>'+(dateViews.length?dateViews.map(({movie,view})=>'<button class="history-item" data-film="'+movie.id+'" data-view="'+view.created+'">'+photo(movie)+'<span class="grow"><strong class="line">'+esc(movie.title)+'</strong><span class="muted small" style="display:block">'+movie.year+' · '+esc(movie.genres.join(", "))+'</span><span class="small">★ '+view.rating+'/10</span></span>'+svg("right")+'</button>').join(""):'<p class="muted small">Пока нет просмотров за этот день.</p><button class="secondary" data-action="add-day">Добавить фильм</button>')+'</section>';
}
function archiveMovies(g){return ui.mode==="genres"?[...watched(),...planned()].filter(m=>m.genres.includes(g)):g==="Хочу посмотреть"?planned():state.entries.filter(e=>(e.folders||[]).includes(g)).map(e=>byId(e.id)).filter(Boolean)}
function archiveFolders(){
 const groups=ui.mode==="genres"?[...new Set([...watched(),...planned()].flatMap(m=>m.genres))].sort((a,b)=>a.localeCompare(b,"ru")):state.folders;
 return '<h1>Архив</h1><div class="toggle"><button class="'+(ui.mode==="collections"?"active":"")+'" data-mode="collections">Подборки</button><button class="'+(ui.mode==="genres"?"active":"")+'" data-mode="genres">Жанры</button></div><div class="file-drawers">'+groups.map(g=>'<button class="file-drawer" data-folder="'+esc(g)+'"><strong>'+esc(g)+'</strong><small>'+archiveMovies(g).length+'</small><span class="file-handle"></span></button>').join("")+'</div>'+(ui.mode==="collections"?'<div class="panel"><label class="field-label" for="folderName">Новая подборка</label><input id="folderName" class="search-field" placeholder="Например, Кино на вечер"><button class="secondary" data-action="create-folder" style="margin-top:10px">Создать папку</button></div>':"");
}
function archiveDrawer(){const movies=archiveMovies(ui.folder);return '<div class="toolbar">'+round("left","folder-back","К ящикам")+'<h2 class="grow">'+esc(ui.folder)+'</h2></div><p class="muted small">'+movies.length+' фильмов</p><div class="file-stack" id="fileStack">'+(movies.length?movies.map((m,i)=>'<button class="file-card" style="--offset:'+([3,18,31][i%3])+'%" data-dossier="'+esc(m.id)+'"><span class="file-tab">'+esc(m.title)+'</span><span class="file-strip">'+esc(m.year)+' · '+esc(m.genres.join(" / "))+'</span></button>').join(""):'<p class="muted">Ящик пока пуст</p>')+'</div><div class="file-front"><span class="file-handle"></span></div>'}
function dossier(movie){const html=showCase(movie);const end=html.indexOf('</section>')+10;return '<section class="file-dossier"><div class="eyebrow">FRAME. / ДОСЬЕ</div><div class="file-dossier-head">'+photo(movie)+'<div><h2>'+esc(movie.title)+'</h2><p>'+esc(movie.original)+' · '+movie.year+'</p><strong>TMDB '+esc(movie.imdb)+'/10</strong><p>'+esc(movie.genres.join(" · "))+'</p></div></div><p>'+esc(movie.description||"")+'</p></section>'+html.slice(end)}
function shelfItems(){let a=ui.tab==="collection"?watched():planned().filter(m=>ui.mode==="genres"?m.genres.includes(ui.folder):ui.folder==="Хочу посмотреть"||(entry(m.id).folders||[]).includes(ui.folder));if(ui.genre)a=a.filter(m=>m.genres.includes(ui.genre));if(ui.sort==="title")a.sort((x,y)=>x.title.localeCompare(y.title,"ru"));if(ui.sort==="year")a.sort((x,y)=>y.year-x.year);if(ui.sort==="rating")a.sort((x,y)=>{const ex=entry(x.id),ey=entry(y.id);return ((ey.views||[]).at(-1)?.rating||Number(y.imdb))-((ex.views||[]).at(-1)?.rating||Number(x.imdb))});return a}
function showCase(movie){
 const e=entry(movie.id),v=ui.activeView?e?.views?.find(x=>x.created===ui.activeView):e?.views?.at(-1);
 const dvd='<div class="disc" style="background-color:'+esc(movie.color)+';background-image:url('+imgBase+esc(movie.backdrop||movie.poster)+')"></div>';
 return '<section class="film-detail"><div class="case"><div class="case-leaf"><span class="eyebrow">'+movie.year+' · DVD</span><h3>'+esc(movie.original.toUpperCase())+'</h3><span class="eyebrow">'+(movie.source==="tmdb"?"TMDB":"IMDb (демо)")+'</span><div class="imdb">'+esc(movie.imdb)+'<span class="muted small"> / 10</span></div><p>'+esc(movie.genres.join(" · "))+'</p><span class="eyebrow" style="margin-top:auto">FRAME. / FILM ARCHIVE</span></div><div class="hinge"></div><div class="case-tray">'+dvd+'</div></div><div class="movie-title">'+esc(movie.title)+'</div><p class="center muted small">'+esc(movie.original)+' · '+movie.year+'</p>'+(movie.description?'<details class="film-summary"><summary><span class="film-description">'+esc(movie.description)+'</span><span class="read-more">Читать полностью</span><span class="read-less">Свернуть</span></summary></details>':'')+'</section>'+(v?'<div class="panel"><div class="toolbar"><div><span class="field-label">МОЯ ОЦЕНКА</span><strong style="font-size:30px" id="scoreValue">'+v.rating+'</strong><span class="muted"> / 10</span></div><button class="subtle-button" data-action="rewatch">+ Повторный просмотр</button></div><input class="rating" type="range" min="1" max="10" value="'+v.rating+'" id="rating" aria-label="Личная оценка"><label class="field-label" for="viewDate">Дата просмотра</label><input type="date" id="viewDate" value="'+esc(v.date)+'"><label class="field-label" for="note">Заметки</label><textarea id="note" rows="3" placeholder="Что запомнилось?">'+esc(v.note||"")+'</textarea><button class="subtle-button muted" data-action="remove-view">Удалить этот просмотр</button></div>':'<div class="panel"><label class="field-label" for="newDate">Дата просмотра</label><input id="newDate" type="date" value="'+today()+'"><button class="primary" data-action="watch" style="margin-top:12px">✓ Отметить просмотренным</button><button class="secondary" data-action="plan" style="margin-top:9px">'+(e?.planned?"Убрать из планов":"Добавить в планы")+'</button></div>')+(e&&state.folders.length>1?'<div class="panel"><div class="muted small">Подборки</div>'+state.folders.filter(x=>x!=="Хочу посмотреть").map(x=>'<button class="chip '+((e.folders||[]).includes(x)?"on":"")+'" data-assign="'+esc(x)+'">'+esc(x)+'</button>').join("")+'</div>':"");
}
function shelf(){
 const items=shelfItems();
 if(items.length&&!items.some(m=>m.id===ui.id))ui.id=items[0].id;
 const m=byId(ui.id);
 const heading=ui.tab==="collection"?"Коллекция":ui.folder;
 let content='<div class="toolbar">'+(ui.tab==="archive"?round("left","folder-back","К папкам"):"")+'<h2 class="grow">'+esc(heading)+'</h2><div class="actions">'+round("search","search-toggle","Поиск")+round("filter","filter-toggle","Фильтр")+'</div></div>';
 if(ui.searchOpen)content+='<input class="search-field" id="shelfSearch" placeholder="Найти диск на полке..." autocomplete="off" value="'+esc(ui.query)+'"><div class="hint" id="shelfHint"></div>';
 if(ui.filterOpen)content+='<div class="filters"><select id="genreFilter"><option value="">Все жанры</option>'+[...new Set(items.flatMap(x=>x.genres))].sort().map(g=>'<option '+(ui.genre===g?"selected":"")+'>'+esc(g)+'</option>').join("")+'</select><select id="sortFilter"><option value="default">По умолчанию</option><option value="title" '+(ui.sort==="title"?"selected":"")+'>По названию</option><option value="year" '+(ui.sort==="year"?"selected":"")+'>По году</option><option value="rating" '+(ui.sort==="rating"?"selected":"")+'>По оценке</option></select></div>';
 content+='<p class="muted small">'+items.length+' DVD · '+(ui.tab==="collection"?"Просмотрено":"В планах")+'</p>';
 if(!items.length)return content+'<div class="empty">Здесь пока нет фильмов.</div><button class="primary" data-tab="add">Найти фильм</button>';
 if(ui.open&&m)return content+showCase(m);
 content+='<div class="shelf" id="shelf">'+items.map(movie=>'<button class="dvd '+(movie.id===ui.id?"selected":"")+'" data-dvd="'+movie.id+'" aria-label="'+esc(movie.title)+'"><span class="spine" style="background:'+esc(movie.color)+'"><strong>'+esc(movie.original.toUpperCase())+'</strong></span><span class="cover">'+photo(movie)+'<span class="cover-label">DVD VIDEO · '+movie.year+'</span></span></button>').join("")+'</div>';
 if(m){const e=entry(m.id),v=e?.views?.at(-1);content+='<div class="movie-title">'+esc(m.title)+'</div><div class="center muted small">'+esc(m.original)+' · '+m.year+'</div><p class="center small">'+(v?"★ "+v.rating+"/10":"В планах")+'</p><div class="shelf-nav">'+round("left","shelf-prev","Предыдущий диск")+'<button class="subtle-button" data-action="open-case">Открыть DVD</button>'+round("right","shelf-next","Следующий диск")+'</div>'}
 return content;
}
const endpoint=window.FRAME_TMDB_ENDPOINT||"";
const genreNames={28:"Боевик",12:"Приключения",16:"Мультфильм",35:"Комедия",80:"Криминал",99:"Документальный",18:"Драма",10751:"Семейный",14:"Фэнтези",36:"История",27:"Ужасы",10402:"Музыка",9648:"Детектив",10749:"Мелодрама",878:"Фантастика",53:"Триллер",10752:"Военный",37:"Вестерн"};
function rows(movies){return movies.map(m=>'<button class="result-row" data-pick="'+esc(m.id)+'">'+photo(m)+'<span class="grow"><strong>'+esc(m.title)+'</strong><span class="muted small" style="display:block">'+esc(m.year)+' · '+esc(m.genres.join(", "))+'</span></span>'+svg("right")+'</button>').join("")}
function localResults(q){return catalog.filter(m=>(m.title+" "+m.original).toLowerCase().includes(q.toLowerCase()))}
let remoteTimer,remoteSeq=0;
function searchRemote(q){
 clearTimeout(remoteTimer);const seq=++remoteSeq;
 const target=document.querySelector("#addResults");if(!target)return;
 target.innerHTML=rows(localResults(q));
 if(!endpoint||q.trim().length<2)return;
 remoteTimer=setTimeout(async()=>{
 try{
 const response=await fetch(endpoint.replace(/\/$/,"")+"/search?q="+encodeURIComponent(q.trim()));
 if(!response.ok)throw Error("Search unavailable");
 const data=await response.json();
 if(seq!==remoteSeq||ui.tab!=="add"||ui.addQuery!==q)return;
 const path=v=>typeof v==="string"&&/^\/[a-zA-Z0-9_.-]+$/.test(v)?v:"";
 const movies=(data.results||[]).filter(x=>Number.isSafeInteger(x.id)).map(x=>({id:"tmdb:"+x.id,title:String(x.title||x.original_title||""),original:String(x.original_title||x.title||""),year:Number(String(x.release_date||"").slice(0,4))||0,genres:(x.genre_ids||[]).map(id=>genreNames[id]).filter(Boolean),imdb:Number(x.vote_count)>0?Number(x.vote_average).toFixed(1):"—",source:"tmdb",color:"#555761",poster:path(x.poster_path),backdrop:path(x.backdrop_path),description:String(x.overview||"Описание пока отсутствует.")}));
 movies.forEach(mergeMovie);
 const el=document.querySelector("#addResults");if(el)el.innerHTML=movies.length?rows(movies):'<p class="muted">Фильмы не найдены.</p>';
 }catch(e){if(seq===remoteSeq&&ui.tab==="add"){const el=document.querySelector("#addResults");if(el)el.innerHTML=rows(localResults(q))+'<p class="muted">TMDB временно недоступен.</p>'}}
 },350);
}
function add(){
 return '<h1>Добавить фильм</h1><input class="search-field" id="addSearch" placeholder="Поиск по названию" autocomplete="off" value="'+esc(ui.addQuery)+'"><p class="muted small">'+(endpoint?'Поиск TMDB · This product uses the TMDB API but is not endorsed or certified by TMDB.':'Демонстрационный каталог. TMDB ожидает подключения.')+'</p><div id="addResults">'+rows(localResults(ui.addQuery))+'</div>';
}
function render(){
 if(ui.open&&byId(ui.id)){root.classList.add("detail-screen");root.innerHTML='<header class="detail-nav"><span>Фильм</span><button data-action="close-case">Закрыть</button></header><main id="main">'+(ui.tab==="archive"?dossier(byId(ui.id)):showCase(byId(ui.id)))+'</main>';try{tg?.BackButton?.show()}catch(e){}return}root.classList.remove("detail-screen");try{if(ui.tab==="archive"&&ui.folder)tg?.BackButton?.show();else tg?.BackButton?.hide()}catch(e){}
 root.innerHTML='<header class="top"><div class="brand">frame.</div><div class="eyebrow">ЛИЧНЫЙ КИНОАРХИВ</div></header><main id="main">'+(ui.tab==="diary"?diary():ui.tab==="collection"?shelf():ui.tab==="archive"?(ui.folder?archiveDrawer():archiveFolders()):ui.tab==="detail"?showCase(byId(ui.id)):add())+'</main><nav class="nav" aria-label="Разделы">'+[["diary","calendar","Дневник"],["collection","disc","Коллекция"],["add","plus","Добавить"],["archive","folder","Архив"]].map(([key,icon,label])=>'<button class="'+(ui.tab===key?"active":"")+'" data-tab="'+key+'" title="'+label+'" aria-label="'+label+'">'+(key==="add"?'<span class="add-icon">'+svg(icon)+'</span>':svg(icon))+'</button>').join("")+'</nav>';
 centerShelf(false);bindShelf();
}
let shelfFrame=0;
function centerShelf(smooth){const shelf=document.querySelector("#shelf"),item=shelf?.querySelector(".selected");if(shelf&&item)shelf.scrollTo({left:item.offsetLeft+item.offsetWidth/2-shelf.clientWidth/2,behavior:smooth?"smooth":"instant"})}
function select(id){const m=byId(id);if(!m)return;ui.id=id;ui.open=false;ui.activeView=null;const shelf=document.querySelector("#shelf");if(!shelf){render();return}cancelAnimationFrame(shelfFrame);shelf._program=true;shelf.querySelectorAll(".dvd").forEach(el=>el.classList.toggle("selected",el.dataset.dvd===id));const title=shelf.nextElementSibling,meta=title?.nextElementSibling,score=meta?.nextElementSibling;if(title)title.textContent=m.title;if(meta)meta.textContent=m.original+" · "+m.year;const v=entry(id)?.views?.at(-1);if(score)score.textContent=v?"★ "+v.rating+"/10":"В планах";const from=shelf.scrollLeft,t0=performance.now(),duration=matchMedia("(prefers-reduced-motion: reduce)").matches?0:560;function tick(now){if(!shelf.isConnected)return;const item=shelf.querySelector(".selected");if(!item)return;const p=duration?Math.min(1,(now-t0)/duration):1;const target=item.offsetLeft+item.offsetWidth/2-shelf.clientWidth/2;shelf.scrollLeft=from+(target-from)*(1-Math.pow(1-p,3));if(p<1)shelfFrame=requestAnimationFrame(tick);else{centerShelf(false);setTimeout(()=>{shelf._program=false},120)}}shelfFrame=requestAnimationFrame(tick)}
function bindShelf(){const shelf=document.querySelector("#shelf");if(!shelf)return;let timer,drag=false,x=0; shelf.addEventListener("pointerdown",e=>{cancelAnimationFrame(shelfFrame);shelf._program=false;drag=false;x=e.clientX;clearTimeout(timer)});shelf.addEventListener("pointermove",e=>{if(Math.abs(e.clientX-x)>8)drag=true});shelf.addEventListener("scroll",()=>{clearTimeout(timer);if(shelf._program)return;timer=setTimeout(()=>{if(!shelf.isConnected||shelf._program)return;const center=shelf.scrollLeft+shelf.clientWidth/2;const items=[...shelf.querySelectorAll(".dvd")];const nearest=items.reduce((best,el)=>!best||Math.abs(el.offsetLeft+el.offsetWidth/2-center)<Math.abs(best.offsetLeft+best.offsetWidth/2-center)?el:best,null);if(nearest&&nearest.dataset.dvd!==ui.id)select(nearest.dataset.dvd);else centerShelf(true)},150)},{passive:true});shelf.addEventListener("click",e=>{if(drag){e.stopPropagation();e.preventDefault();drag=false}},true)}

let diaryAddDate=null;let detailReturn=null;const tabStates={};
function openDetail(id,view=null){clearTimeout(searchTimer);detailReturn={...ui,scroll:window.scrollY,historyScroll:document.querySelector(".history")?.scrollTop||0};ui.id=id;ui.activeView=view;ui.open=true;render();window.scrollTo(0,0)}
function closeDetail(){const prev=detailReturn;detailReturn=null;if(prev){Object.assign(ui,prev);ui.open=false;render();if(ui.tab==="add"&&ui.addQuery)searchRemote(ui.addQuery);window.scrollTo(0,prev.scroll);const h=document.querySelector(".history");if(h)h.scrollTop=prev.historyScroll;const fs=document.querySelector("#fileStack");if(fs)fs.scrollTop=prev.fileScroll||0}else{ui.open=false;ui.activeView=null;render();window.scrollTo(0,0)}}
function goTab(tab){if(tab===ui.tab&&!ui.open)return;tabStates[ui.tab]={...ui,open:false};if(tabStates[tab]){Object.assign(ui,tabStates[tab]);render();if(tab==="add"&&ui.addQuery)searchRemote(ui.addQuery);window.scrollTo(0,0);return}ui.tab=tab;ui.folder=null;ui.open=false;ui.id=null;ui.query="";ui.searchOpen=false;ui.filterOpen=false;ui.genre="";ui.sort="default";render();if(tab==="add"&&ui.addQuery)searchRemote(ui.addQuery);window.scrollTo(0,0)}
function addWatch(id,date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date||"")){notify("Выбери дату просмотра");return}let e=entry(id);if(!e){e={id,views:[],planned:false,folders:[]};state.entries.push(e)}e.views.push({date,rating:8,note:"",created:Date.now()+Math.random()});e.planned=false;ui.id=id;ui.activeView=e.views.at(-1).created;ui.open=true;save();render();notify("Фильм добавлен в коллекцию")}
function addPlan(id){let e=entry(id);if(!e){e={id,views:[],planned:true,folders:[]};state.entries.push(e)}else e.planned=!e.planned;ui.id=id;ui.open=true;save();render();notify(e.planned?"Добавлен в планы":"Убран из планов")}
function resetSearch(){ui.query="";ui.searchOpen=false;ui.filterOpen=false;ui.genre="";ui.sort="default";ui.open=false;ui.activeView=null}
let searchTimer;
root.addEventListener("click",event=>{
 const button=event.target.closest("button");if(!button)return;haptic();const d=button.dataset;
 if(d.tab){diaryAddDate=null;goTab(d.tab);return}
 if(d.date){ui.date=d.date;render();return}
 if(d.film){openDetail(d.film,Number(d.view)||null);return}
 if(d.dvd){if(ui.id===d.dvd){openDetail(d.dvd)}else select(d.dvd);return}
 if(d.pick){openDetail(d.pick);if(diaryAddDate&&ui.tab==="add"){const date=diaryAddDate;diaryAddDate=null;addWatch(d.pick,date);if(detailReturn){detailReturn.tab="diary";detailReturn.date=date;detailReturn.open=false;detailReturn.scroll=0}}return}
 if(d.dossier){const id=d.dossier;const scroll=document.querySelector("#fileStack")?.scrollTop||0;button.classList.add("pulling");setTimeout(()=>{if(!button.isConnected)return;openDetail(id);if(detailReturn)detailReturn.fileScroll=scroll},matchMedia("(prefers-reduced-motion: reduce)").matches?0:240);return}
 if(d.folder){ui.folder=d.folder;ui.id=null;resetSearch();render();return}
 if(d.mode){ui.mode=d.mode;render();return}
 if(d.assign){let e=entry(ui.id);if(e){e.folders=e.folders||[];e.folders=e.folders.includes(d.assign)?e.folders.filter(x=>x!==d.assign):[...e.folders,d.assign];save();render()}return}
 if(!d.action)return;
 switch(d.action){
 case "month-prev":monthMove(-1);break;
 case "month-next":monthMove(1);break;
 case "folder-back":ui.folder=null;resetSearch();break;
 case "search-toggle":ui.searchOpen=!ui.searchOpen;ui.open=false;break;
 case "filter-toggle":ui.filterOpen=!ui.filterOpen;ui.open=false;break;
 case "open-case":openDetail(ui.id);return;
 case "close-case":closeDetail();return;
 case "shelf-prev":case "shelf-next":{const a=shelfItems(),i=a.findIndex(x=>x.id===ui.id),step=d.action==="shelf-next"?1:-1;select(a[(i+step+a.length)%a.length].id);return}
 case "add-day":diaryAddDate=ui.date;goTab("add");return;
 case "watch":addWatch(ui.id,document.querySelector("#newDate")?.value||today());return;
 case "rewatch":addWatch(ui.id,today());return;
 case "plan":addPlan(ui.id);return;
 case "remove-view":{const e=entry(ui.id),v=ui.activeView?e?.views.find(x=>x.created===ui.activeView):e?.views.at(-1);if(e&&v&&window.confirm("Удалить просмотр этого фильма?")){e.views=e.views.filter(x=>x!==v);ui.activeView=null;if(!e.views.length&&!e.planned)state.entries=state.entries.filter(x=>x!==e);save();closeDetail();return}break}
 case "create-folder":{const name=document.querySelector("#folderName")?.value.trim();if(name&&name.length<=50&&!state.folders.includes(name)){state.folders.push(name);save()}else notify("Введите новое название до 50 символов");break}
 }
 render();
 if(d.action==="search-toggle"&&ui.searchOpen)document.querySelector("#shelfSearch")?.focus();
});
root.addEventListener("input",event=>{
 const t=event.target;
 if(t.id==="rating"){document.querySelector("#scoreValue").textContent=t.value;return}
 if(t.id==="addSearch"){ui.addQuery=t.value;searchRemote(t.value);return}
 if(t.id==="shelfSearch"){
  ui.query=t.value;clearTimeout(searchTimer);
  const target=shelfItems().find(m=>(m.title+" "+m.original).toLowerCase().includes(ui.query.trim().toLowerCase()));
  const hint=document.querySelector("#shelfHint");
  if(hint)hint.textContent=ui.query?(target?"Найден: "+target.title:"Ничего не найдено"):"";
  if(ui.query.trim()&&target)searchTimer=setTimeout(()=>{ui.id=target.id;ui.open=false;render();centerShelf(true);},500);
 }
});
root.addEventListener("change",event=>{
 const t=event.target;
 if(t.id==="genreFilter"){ui.genre=t.value;ui.open=false;render();return}
 if(t.id==="sortFilter"){ui.sort=t.value;ui.open=false;render();return}
 if(["rating","note","viewDate"].includes(t.id)){
  const e=entry(ui.id),v=ui.activeView?e?.views.find(x=>x.created===ui.activeView):e?.views.at(-1);
  if(!v)return;
  if(t.id==="rating")v.rating=Number(t.value);
  if(t.id==="note")v.note=t.value.slice(0,2500);
  if(t.id==="viewDate"){if(!/^\d{4}-\d{2}-\d{2}$/.test(t.value))return;v.date=t.value}
  save();notify("Сохранено");return;
 }
});
try{tg?.BackButton?.onClick(()=>{if(ui.open)closeDetail();else if(ui.tab==="archive"&&ui.folder){ui.folder=null;resetSearch();render()}})}catch(e){}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")save()});
render();load();
})();
{const style=document.createElement("style");style.textContent=".file-drawers{display:grid;gap:14px;margin:20px 0}.file-drawer{width:100%;display:block;text-align:left;background:linear-gradient(#e9e9eb,#bfc0c5);color:#171719;border:1px solid #fff8;border-radius:12px;padding:18px 16px 13px;box-shadow:0 6px 0 #777980;}.file-drawer strong{font-size:17px}.file-drawer small{float:right}.file-handle{display:block;width:60px;height:7px;background:#202024;border-radius:8px;margin:16px auto 0}.file-stack{max-height: min(52dvh,460px);overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:12px 5px 0;scroll-padding:20px;animation:drawer-rise .45s cubic-bezier(.2,.8,.2,1) both}.file-card{position:relative;display:block;width:100%;height:88px;margin-bottom:-28px;border:0;background:none;text-align:left;padding:0;isolation:isolate;transition:transform .28s;touch-action:pan-y;color:#151515}.file-card:last-child{margin-bottom:0}.file-card:before{content:'';position:absolute;inset:23px 0 0;background:#e8e8eb;border:1px solid #555;border-radius:9px;z-index:-1}.file-tab{position:absolute;top:0;left:var(--offset);width:66%;height:44px;background:#e8e8eb;border:1px solid #555;border-bottom:0;border-radius:10px 10px 0 0;padding:8px 10px;box-sizing:border-box;font-size:13px;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.file-strip{position:absolute;top:43px;left:12px;right:12px;font-size:11px;opacity:.7}.file-card:nth-child(3n):before,.file-card:nth-child(3n) .file-tab{background:#aeb3bb}.file-card.pulling{transform:translateY(-28px) scale(1.02);z-index:100}.file-front{position:relative;background:linear-gradient(#e5e5e8,#a9abb1);border-radius:8px;padding:12px;color:#151515;text-align:center;box-shadow:0 6px 0 #777980}.file-dossier{background:#e8e7e3;color:#171719;padding:18px;border-radius:8px;animation:dossier-open .4s ease both}.file-dossier .muted{color:#555}.file-dossier img{width:100%;max-width:145px;aspect-ratio:2/3;object-fit:cover;border-radius:4px}.file-dossier-head{display:flex;gap:16px;align-items:flex-start}.file-dossier h2{font-size:20px;margin:8px 0}.file-dossier p{line-height:1.55}.file-dossier .eyebrow{color:#555}@keyframes drawer-rise{from{transform:translateY(45px);opacity:0}to{transform:translateY(0);opacity:1}}@keyframes dossier-open{from{transform:translateY(30px) scale(.96);opacity:0}to{transform:none;opacity:1}}@media(prefers-reduced-motion:reduce){.file-stack,.file-dossier{animation:none}.file-card{transition:none}}";document.head.appendChild(style);}
