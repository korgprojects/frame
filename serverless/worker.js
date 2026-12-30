export default {async fetch(request,env){
const u=new URL(request.url), origin=request.headers.get("Origin");
const allowed="https://korgprojects.github.io";
const headers={"Access-Control-Allow-Origin":allowed,"Vary":"Origin","Content-Type":"application/json"};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
if(origin&&origin!==allowed)return reply({error:"Forbidden"},403);
if(request.method!=="GET")return reply({error:"Method not allowed"},405);
if(!env.TMDB_TOKEN)return reply({error:"Missing TMDB_TOKEN"},503);
const q=(u.searchParams.get("q")||"").trim();
if(u.pathname!=="/search"||q.length<2||q.length>120)return reply({error:"Invalid query"},400);
const target=new URL("https://api.themoviedb.org/3/search/movie");
target.search=new URLSearchParams({query:q,language:"ru-RU",include_adult:"false",page:"1"});
try{const r=await fetch(target,{headers:{Authorization:"Bearer "+env.TMDB_TOKEN,Accept:"application/json"}});
if(!r.ok)return reply({error:"TMDB unavailable"},r.status===429?429:502);
const data=await r.json();return reply({results:data.results||[]});
}catch{return reply({error:"Upstream unavailable"},502)}
}};