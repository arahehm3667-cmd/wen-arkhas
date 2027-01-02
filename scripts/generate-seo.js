"use strict";
const fs=require("node:fs"),path=require("node:path");
const SITE="https://sp-today5.com",ROOT=process.cwd();
const APP=fs.readFileSync(path.join(ROOT,"app.js"),"utf8");
const KEY=APP.match(/const SUPABASE_KEY = "([^"]+)"/)?.[1];
const PROJECT="https://nbvuucnhbnzncrzvxbgu.supabase.co";
if(!KEY) throw new Error("Missing public Supabase key in app.js");
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clean=v=>String(v??"").replace(/\s+/g," ").trim();
const slug=v=>String(v??"").toLowerCase().replace(/[^a-z0-9\u0600-\u06ff-]+/g,"-").replace(/^-|-$/g,"")||"item";
const abs=v=>/^https:\/\//i.test(String(v||""))?String(v):"";
const jsonLd=v=>'<script type="application/ld+json">'+JSON.stringify(v).replace(/</g,'\\u003c')+'</script>';
const price=x=>x.price_type==="on_request"||x.price==null?"السعر عند التواصل":Number(x.price).toLocaleString("en-US")+(x.currency_code==="USD"?" دولار":" ليرة سورية");
async function table(name,extra={}){
 const rows=[];
 for(let offset=0;offset<10000;offset+=1000){
  const q=new URLSearchParams(Object.assign({select:"*",limit:"1000"},extra));
  const res=await fetch(PROJECT+"/rest/v1/"+name+"?"+q,{headers:{apikey:KEY,Authorization:"Bearer "+KEY,Range:offset+"-"+(offset+999),"Range-Unit":"items"}});
  if(!res.ok)throw new Error(name+" API "+res.status+": "+(await res.text()).slice(0,250));
  const batch=await res.json();rows.push(...batch);if(batch.length<1000)break;
 }
 return rows;
}
function htmlPage(title,description,canonical,body,image){
 const img=abs(image);
 return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="index,follow,max-image-preview:large"><title>'+esc(title)+'</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+esc(canonical)+'"><meta property="og:type" content="website"><meta property="og:locale" content="ar_SY"><meta property="og:site_name" content="وين أرخص؟"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+esc(canonical)+'">'+(img?'<meta property="og:image" content="'+esc(img)+'">':'')+''+jsonLd({"@context":"https://schema.org","@type":"WebPage","name":title,"description":description,"url":canonical,"inLanguage":"ar","isPartOf":{"@type":"WebSite","name":"وين أرخص؟","url":SITE}})+'<meta name="twitter:card" content="summary_large_image"><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;800&display=swap" rel="stylesheet"><style>*{box-sizing:border-box}body{margin:0;background:#f7f8fa;color:#102f59;font-family:Tajawal,Arial,sans-serif;line-height:1.8}header,main,footer{max-width:1080px;margin:auto;padding:20px}header{display:flex;align-items:center;justify-content:space-between;background:#fff;border-bottom:1px solid #e4e8ef}a{color:#102f59;text-decoration:none}.brand{font-size:25px;font-weight:800}.gold{color:#e8a400}.hero{background:#102f59;color:#fff;padding:26px;border-radius:18px;margin:22px 0}.hero h1{margin:0 0 8px;font-size:30px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}.item{display:block;background:#fff;border:1px solid #e3e7ed;border-radius:16px;padding:14px;color:#102f59}.item img{width:100%;height:170px;object-fit:cover;border-radius:10px;background:#f1f3f6}.muted{color:#66758a;font-size:13px}.price{font-weight:800;color:#0e7544}.cta{display:inline-block;background:#f2ad00;color:#102f59;padding:10px 20px;border-radius:30px;font-weight:800}.crumb{font-size:13px;color:#65758a}footer{color:#66758a;text-align:center;font-size:13px}</style></head><body><header><a class="brand" href="'+SITE+'/">🛒 وين <span class="gold">أرخص؟</span></a><a class="cta" href="'+SITE+'/#/listings">تصفّح السوق</a></header><main>'+body+'</main><footer>وين أرخص؟ — كل سوريا بسوق واحد · <a href="'+SITE+'/">الصفحة الرئيسية</a></footer></body></html>';
}
function write(rel,content){const file=path.join(ROOT,rel,"index.html");fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,content+"\n","utf8");}
(async()=>{
 const [cats,govs,ads]=await Promise.all([table("categories",{is_active:"eq.true"}),table("governorates",{is_active:"eq.true"}),table("listings",{status:"eq.active",order:"created_at.desc"})]);
 const top=cats.filter(x=>!x.parent_id),by=(rows,id)=>rows.find(x=>x.id===id);
 const generated=path.join(ROOT,"seo-generated");fs.rmSync(generated,{recursive:true,force:true});fs.mkdirSync(generated,{recursive:true});
 const urls=[{loc:SITE+"/",date:new Date().toISOString().slice(0,10)}];
 for(const c of top){
  const slugC=slug(c.slug||c.name),items=ads.filter(x=>x.category_id===c.id);
  const cards=items.slice(0,60).map(x=>'<a class="item" href="'+SITE+'/listing/'+encodeURIComponent(x.id)+'/"><h3>'+esc(x.title)+'</h3><p class="price">'+esc(price(x))+'</p><p class="muted">'+esc(by(govs,x.governorate_id)?.name||"سوريا")+'</p></a>').join("");
  const body='<p class="crumb"><a href="'+SITE+'/">الرئيسية</a> ← الأقسام</p><section class="hero"><h1>إعلانات '+esc(c.name)+' في سوريا</h1><p>تصفّح أحدث إعلانات '+esc(c.name)+' وقارن الخيارات والأسعار في المحافظات السورية.</p><a class="cta" href="'+SITE+'/#/listings?category='+encodeURIComponent(c.slug||"")+'">عرض كل الإعلانات</a></section><h2>أحدث الإعلانات في '+esc(c.name)+'</h2><div class="grid">'+(cards||"<p>لا توجد إعلانات منشورة حالياً في هذا القسم.</p>")+'</div>';
  const url=SITE+"/seo-generated/category/"+slugC+"/";write("seo-generated/category/"+slugC,htmlPage(c.name+" في سوريا | وين أرخص؟","تصفح إعلانات "+c.name+" في سوريا وقارن الأسعار على وين أرخص؟",url,body));urls.push({loc:url,date:new Date().toISOString().slice(0,10)});
 }
 for(const g of govs){
  const slugG=slug(g.slug||g.name),items=ads.filter(x=>x.governorate_id===g.id);
  const cards=items.slice(0,80).map(x=>'<a class="item" href="'+SITE+'/listing/'+encodeURIComponent(x.id)+'/"><h3>'+esc(x.title)+'</h3><p class="price">'+esc(price(x))+'</p><p class="muted">'+esc(by(top,x.category_id)?.name||"إعلان")+'</p></a>').join("");
  const body='<p class="crumb"><a href="'+SITE+'/">الرئيسية</a> ← المحافظات</p><section class="hero"><h1>إعلانات '+esc(g.name)+' — سوريا</h1><p>سوق '+esc(g.name)+' المحلي: سيارات وعقارات وإلكترونيات ومنتجات وخدمات.</p><a class="cta" href="'+SITE+'/#/listings?gov='+encodeURIComponent(g.slug||"")+'">عرض إعلانات المحافظة</a></section><h2>أحدث الإعلانات في '+esc(g.name)+'</h2><div class="grid">'+(cards||"<p>لا توجد إعلانات منشورة حالياً في هذه المحافظة.</p>")+'</div>';
  const url=SITE+"/seo-generated/governorate/"+slugG+"/";write("seo-generated/governorate/"+slugG,htmlPage("إعلانات "+g.name+" | وين أرخص؟","تصفح أحدث الإعلانات في محافظة "+g.name+" السورية.",url,body));urls.push({loc:url,date:new Date().toISOString().slice(0,10)});
 }
 for(const x of ads){
  if(!x.id||!clean(x.title))continue;
  const c=by(top,x.category_id),g=by(govs,x.governorate_id),img=abs((Array.isArray(x.images)?x.images:[])[0]);
  const desc=clean(x.description).slice(0,280)||"إعلان "+x.title+" على وين أرخص؟";
  const location=g?.name||"سوريا",canonical=SITE+"/listing/"+encodeURIComponent(x.id)+"/";
  const body='<p class="crumb"><a href="'+SITE+'/">الرئيسية</a> ← '+esc(c?.name||"الإعلانات")+'</p><section class="hero"><h1>'+esc(x.title)+'</h1><p>'+esc(location)+' · '+esc(c?.name||"إعلان")+'</p><p class="price">'+esc(price(x))+'</p><a class="cta" href="'+SITE+'/#/listing/'+encodeURIComponent(x.id)+'">فتح الإعلان والتواصل مع البائع</a></section>'+(img?'<p><img src="'+esc(img)+'" alt="'+esc(x.title)+'" style="display:block;max-width:100%;max-height:520px;object-fit:contain;margin:auto;border-radius:14px"></p>':'')+'<h2>تفاصيل الإعلان</h2><p>'+esc(clean(x.description)||"لم يضف صاحب الإعلان وصفاً إضافياً.")+'</p><a class="cta" href="'+SITE+'/#/listing/'+encodeURIComponent(x.id)+'">عرض الإعلان</a>';
  write("listing/"+x.id,htmlPage(x.title+" | "+(c?.name||"إعلانات")+" | وين أرخص؟",desc,canonical,body,img));
  urls.push({loc:canonical,date:String(x.updated_at||x.created_at||"").slice(0,10)||new Date().toISOString().slice(0,10)});
 }
  const uniqueUrls=[...new Map(urls.filter(x=>/^https:\/\//i.test(x.loc)).map(x=>[x.loc,x])).values()];
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+uniqueUrls.map(x=>'  <url>\n    <loc>'+esc(x.loc)+'</loc>\n    <lastmod>'+esc(/^\d{4}-\d{2}-\d{2}$/.test(x.date)?x.date:new Date().toISOString().slice(0,10))+'</lastmod>\n  </url>').join("\n")+'\n</urlset>\n';
 fs.writeFileSync(path.join(ROOT,"sitemap.xml"),xml,"utf8");
 const textSitemap=uniqueUrls.map(x=>x.loc).join("\n")+"\n";
 fs.writeFileSync(path.join(ROOT,"sitemap.txt"),textSitemap,"utf8");
 console.log("Generated "+top.length+" category pages, "+govs.length+" governorate pages, "+ads.length+" active listing pages; XML and TXT sitemap URLs: "+uniqueUrls.length);
})().catch(e=>{console.error(e);process.exit(1);});
