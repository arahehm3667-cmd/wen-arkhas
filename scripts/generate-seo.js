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
 return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="index,follow,max-image-preview:large"><title>'+esc(title)+'</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+esc(canonical)+'"><meta property="og:type" content="website"><meta property="og:locale" content="ar_SY"><meta property="og:site_name" content="وين أرخص؟"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+esc(canonical)+'">'+(img?'<meta property="og:image" content="'+esc(img)+'">':'')+''+jsonLd({"@context":"https://schema.org","@type":"WebPage","name":title,"description":description,"url":canonical,"inLanguage":"ar","isPartOf":{"@type":"WebSite","name":"وين أرخص؟","url":SITE}})+'<meta name="twitter:card" content="summary_large_image"><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;800&display=swap" rel="stylesheet"><style>*{box-sizing:border-box}body{margin:0;background:#f7f8fa;color:#102f59;font-family:Tajawal,Arial,sans-serif;line-height:1.8}header,main,footer{max-width:1080px;margin:auto;padding:20px}header{display:flex;align-items:center;justify-content:space-between;background:#fff;border-bottom:1px solid #e4e8ef}a{color:#102f59;text-decoration:none}.brand{font-size:25px;font-weight:800}.gold{color:#e8a400}.hero{background:#102f59;color:#fff;padding:26px;border-radius:18px;margin:22px 0}.hero h1{margin:0 0 8px;font-size:30px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}.item{display:block;background:#fff;border:1px solid #e3e7ed;border-radius:16px;padding:14px;color:#102f59}.item img{width:100%;height:170px;object-fit:cover;border-radius:10px;background:#f1f3f6}.muted{color:#66758a;font-size:13px}.price{font-weight:800;color:#0e7544}.cta{display:inline-block;background:#f2ad00;color:#102f59;padding:10px 20px;border-radius:30px;font-weight:800}.crumb{font-size:13px;color:#65758a}footer{color:#66758a;text-align:center;font-size:13px}.legal{background:#fff;border:1px solid #e3e7ed;border-radius:18px;padding:22px;margin:20px 0}.legal h2{font-size:21px;font-weight:800;margin:26px 0 8px;color:#102f59}.legal p,.legal li{line-height:2}.legal ul{padding-right:22px;list-style:disc}.legal a{color:#0e659c;text-decoration:underline}.legal li{margin:4px 0}.legal .notice{background:#fff7df;border-right:4px solid #e8a400;padding:12px 16px;border-radius:10px}</style></head><body><header><a class="brand" href="'+SITE+'/">🛒 وين <span class="gold">أرخص؟</span></a><a class="cta" href="'+SITE+'/#/listings">تصفّح السوق</a></header><main>'+body+'</main><footer>وين أرخص؟ — كل سوريا بسوق واحد · <a href="'+SITE+'/">الصفحة الرئيسية</a> · <a href="'+SITE+'/about/">من نحن</a> · <a href="'+SITE+'/privacy-policy/">سياسة الخصوصية</a> · <a href="'+SITE+'/contact/">اتصل بنا</a></footer></body></html>';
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

 const legalPages=[
  {
   path:"about",title:"من نحن | وين أرخص؟",
   description:"تعرّف على منصة وين أرخص؟، سوق الإعلانات المبوبة الذي يجمع البائعين والمشترين في المحافظات السورية.",
   canonical:SITE+"/about/",
   body:`<p class="crumb"><a href="${SITE}/">الرئيسية</a> ← من نحن</p><section class="hero"><h1>من نحن</h1><p>وين أرخص؟ — كل سوريا بسوق واحد</p></section><article class="legal">
    <p><strong>وين أرخص؟</strong> منصة إعلانات مبوبة تهدف إلى تسهيل عرض المنتجات والخدمات والبحث عنها في المحافظات السورية، ومساعدة المستخدمين على الوصول إلى الخيارات ومقارنة الأسعار قبل التواصل.</p>
    <h2>ماذا تجد على وين أرخص؟</h2><p>يمكن للمستخدمين تصفح الإعلانات المنشورة ضمن أقسام متعددة، مثل السيارات والعقارات والإلكترونيات والأجهزة المنزلية والأثاث والملابس والأدوات ومواد البناء والخدمات، بحسب الأقسام المتاحة في الموقع.</p>
    <h2>كيف تعمل المنصة؟</h2><p>يستطيع المستخدم إنشاء حساب ونشر إعلان يتضمن الوصف والسعر والموقع والصور ووسائل التواصل التي يختار إظهارها. ويمكن للزوار تصفح الإعلانات والتواصل مع أصحابها باستخدام بيانات التواصل التي أتاحها صاحب الإعلان.</p>
    <h2>دور المنصة</h2><p>وين أرخص؟ منصة تقنية للإعلانات المبوبة، وليست بائعاً أو مشترياً للسلع المعروضة. تتم عملية البيع أو الاتفاق مباشرة بين المعلن والطرف المهتم. لذلك ننصح دائماً بالتحقق من المنتج والبائع والتفاصيل والسعر قبل الدفع أو إتمام أي اتفاق.</p>
    <h2>هدفنا</h2><p>نسعى إلى جعل البحث عن المنتجات والخدمات والإعلانات المحلية أسهل، مع تجربة واضحة وسهلة الاستخدام عبر الهاتف والحاسوب.</p>
   </article>`
  },
  {
   path:"privacy-policy",title:"سياسة الخصوصية | وين أرخص؟",
   description:"تعرّف على البيانات التي يتعامل معها موقع وين أرخص؟ وكيفية استخدامها ومشاركتها وملفات تعريف الارتباط والإعلانات.",
   canonical:SITE+"/privacy-policy/",
   body:`<p class="crumb"><a href="${SITE}/">الرئيسية</a> ← سياسة الخصوصية</p><section class="hero"><h1>سياسة الخصوصية</h1><p>كيف نتعامل مع بياناتك عند استخدام وين أرخص؟</p></section><article class="legal">
    <p><strong>آخر تحديث:</strong> 2 كانون الثاني 2027</p>
    <p>توضح هذه السياسة أنواع المعلومات التي قد نتعامل معها عند استخدام موقع <strong>وين أرخص؟</strong>، وأسباب استخدامها والجهات التقنية التي تساعد على تشغيل الموقع. باستخدامك للموقع، يرجى قراءة هذه السياسة بعناية.</p>
    <h2>1. المعلومات التي قد نجمعها</h2>
    <ul>
     <li><strong>بيانات الحساب:</strong> مثل البريد الإلكتروني والاسم الكامل، وأي معلومات ملف شخصي يضيفها المستخدم.</li>
     <li><strong>بيانات الإعلان:</strong> مثل عنوان الإعلان ووصفه وسعره والقسم والمحافظة والمنطقة والصور ورقم الهاتف ورقم واتساب، بحسب ما يدخله صاحب الإعلان.</li>
     <li><strong>بيانات الاستخدام داخل الحساب:</strong> مثل الإعلانات التي ينشرها المستخدم والمفضلة التي يحفظها.</li>
     <li><strong>بيانات تقنية:</strong> قد تعالج خدمات الاستضافة والمصادقة والإعلانات معلومات تقنية عن الجهاز والمتصفح والاتصال وملفات تعريف الارتباط وفق سياساتها وإعداداتها.</li>
    </ul>
    <h2>2. كيف نستخدم المعلومات</h2>
    <p>نستخدم المعلومات لتشغيل الحسابات وتسجيل الدخول، ونشر الإعلانات وعرضها، وتمكين البحث والتصفية وحفظ المفضلة، وربط المهتمين بأصحاب الإعلانات، وحماية الموقع من إساءة الاستخدام، وصيانة الخدمة وتحسينها.</p>
    <h2>3. المعلومات الظاهرة للعامة</h2>
    <p>الإعلانات المنشورة ومحتواها وصورها وأسعارها ومواقعها قد تكون متاحة للزوار. ويظهر رقم الهاتف وفق اختيار صاحب الإعلان إعداد «إظهار رقم الهاتف»، كما قد تظهر وسيلة واتساب إذا أضافها صاحب الإعلان وكانت متاحة في صفحة الإعلان. لا تنشر في الإعلان معلومات لا ترغب في إتاحتها للعموم.</p>
    <h2>4. مزودو الخدمات والجهات الخارجية</h2>
    <p>يعتمد الموقع على <a href="https://supabase.com/privacy" target="_blank" rel="noopener noreferrer">Supabase</a> لتقديم خدمات المصادقة وقاعدة البيانات وتخزين صور الإعلانات. كما يتضمن الموقع كود Google AdSense لعرض الإعلانات عند تفعيلها. وقد تعالج Google وشركاؤها بيانات مرتبطة بالإعلانات وملفات تعريف الارتباط أو تقنيات مشابهة وفق إعدادات الإعلانات والسياسات المعمول بها.</p>
    <p>لمعرفة كيفية استخدام Google للمعلومات الواردة من المواقع التي تستخدم خدماتها، راجع <a href="https://policies.google.com/technologies/partner-sites?hl=ar" target="_blank" rel="noopener noreferrer">كيف تستخدم Google المعلومات من المواقع أو التطبيقات التي تستخدم خدماتها</a>، وللاطلاع على خيارات الإعلانات راجع <a href="https://myadcenter.google.com/" target="_blank" rel="noopener noreferrer">مركز إعلانات Google</a>.</p>
    <h2>5. ملفات تعريف الارتباط والإعلانات</h2>
    <p>قد تستخدم خدمات تسجيل الدخول والإعلانات ملفات تعريف الارتباط أو التخزين المحلي وتقنيات مشابهة لتشغيل الوظائف الأساسية وقياس أداء الإعلانات أو تخصيصها، بحسب الخدمة والإعدادات والموافقات المطلوبة. ويمكن أن تختلف ملفات الارتباط التي تستخدمها الجهات الخارجية عن تلك التي يستخدمها الموقع مباشرة.</p>
    <h2>6. مشاركة المعلومات</h2>
    <p>تظهر بيانات الإعلان التي ينشرها المستخدم للزوار بحسب طبيعة الإعلان وإعدادات إظهار بيانات التواصل. كما تتم مشاركة أو معالجة المعلومات بالقدر اللازم لتشغيل الخدمات التقنية والإعلانات، أو عند وجود التزام قانوني، أو لحماية حقوق المستخدمين وأمن الموقع.</p>
    <h2>7. حماية المعلومات والاحتفاظ بها</h2>
    <p>نعتمد على مزودي خدمات تقنية لتشغيل الموقع وتخزين البيانات. لا توجد وسيلة نقل أو تخزين إلكتروني آمنة بصورة مطلقة، لذلك لا يمكن ضمان الأمان المطلق. نحتفظ بالمعلومات للمدة اللازمة لتشغيل الحسابات والإعلانات والخدمات، أو للمدة التي تقتضيها المتطلبات القانونية والأمنية.</p>
    <h2>8. اختياراتك وحقوقك</h2>
    <p>يمكنك مراجعة البيانات التي تدخلها في إعلانك وتعديلها أو إزالة الإعلان من خلال الوظائف المتاحة في حسابك. كما يمكنك التحكم في إعدادات الإعلانات من خلال أدوات Google المشار إليها أعلاه. وقد تكون لك حقوق إضافية في الوصول إلى بياناتك أو تصحيحها أو حذفها أو الاعتراض على بعض المعالجات وفق القانون الذي ينطبق عليك.</p>
    <h2>9. الروابط الخارجية</h2>
    <p>قد يحتوي الموقع على روابط لخدمات ومواقع خارجية. تخضع تلك المواقع لسياسات الخصوصية الخاصة بها، ولا يتحكم وين أرخص؟ في ممارساتها.</p>
    <h2>10. التعديلات على هذه السياسة</h2>
    <p>قد نحدّث هذه السياسة عند تغيير وظائف الموقع أو الخدمات المستخدمة. سيتم نشر النسخة المحدّثة في هذه الصفحة مع تعديل تاريخ آخر تحديث.</p>
   </article>`
  },
  {
   path:"contact",title:"اتصل بنا | وين أرخص؟",
   description:"طرق التواصل عبر إعلانات وين أرخص؟ ومعلومات مهمة عند التواصل مع أصحاب الإعلانات أو الاستفسار عن الموقع.",
   canonical:SITE+"/contact/",
   body:`<p class="crumb"><a href="${SITE}/">الرئيسية</a> ← اتصل بنا</p><section class="hero"><h1>اتصل بنا</h1><p>أرسل رسالتك إلى إدارة وين أرخص؟ وسنحاول الرد عليك عبر بريدك الإلكتروني.</p></section><article class="legal">
    <h2>راسل إدارة الموقع</h2><p>اكتب بياناتك ورسالتك في النموذج التالي. بريد إدارة الموقع غير ظاهر للزوار، وستُرسل الرسالة عبر قناة آمنة.</p>
    <form id="contact-form" class="contact-form" style="display:grid;gap:12px;max-width:680px" novalidate>
     <label>الاسم<input name="name" type="text" minlength="2" maxlength="80" required autocomplete="name" style="display:block;width:100%;padding:12px;border:1px solid #d5dce6;border-radius:10px"></label>
     <label>بريدك الإلكتروني<input name="email" type="email" maxlength="254" required autocomplete="email" style="display:block;width:100%;padding:12px;border:1px solid #d5dce6;border-radius:10px;direction:ltr;text-align:left"></label>
     <label>موضوع الرسالة<input name="subject" type="text" minlength="3" maxlength="120" required style="display:block;width:100%;padding:12px;border:1px solid #d5dce6;border-radius:10px"></label>
     <label>رسالتك<textarea name="message" rows="6" minlength="10" maxlength="5000" required style="display:block;width:100%;padding:12px;border:1px solid #d5dce6;border-radius:10px"></textarea></label>
     <div aria-hidden="true" style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden"><label>اترك هذا الحقل فارغاً<input name="website" type="text" tabindex="-1" autocomplete="off"></label></div>
     <button id="contact-submit" class="cta" type="submit" style="border:0;cursor:pointer;justify-self:start">إرسال الرسالة</button>
     <p id="contact-status" class="muted" role="status" aria-live="polite"></p>
    </form>
    <h2>التواصل بخصوص إعلان</h2><p>إذا كان لديك سؤال عن منتج أو خدمة معروضة، افتح صفحة الإعلان واستخدم وسيلة التواصل التي أتاحها صاحب الإعلان.</p>
    <h2>تنبيه أمني</h2><p>لا تشارك كلمة مرور حسابك أو رموز التحقق مع أي شخص.</p>
   </article>
   <script>
   (function(){
    const form=document.getElementById("contact-form"),status=document.getElementById("contact-status"),button=document.getElementById("contact-submit");
    if(!form)return;
    form.addEventListener("submit",async function(event){
     event.preventDefault();status.textContent="";
     if(!form.reportValidity())return;
     const data=Object.fromEntries(new FormData(form).entries());
     button.disabled=true;button.textContent="جارٍ الإرسال…";
     try{
      const response=await fetch("https://nbvuucnhbnzncrzvxbgu.supabase.co/functions/v1/contact-message",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error||"تعذر إرسال الرسالة حالياً. حاول مرة أخرى لاحقاً.");
      form.reset();status.textContent="تم إرسال رسالتك بنجاح. شكراً لتواصلك معنا.";
     }catch(error){status.textContent=error.message||"حدث خطأ أثناء الإرسال.";}
     finally{button.disabled=false;button.textContent="إرسال الرسالة";}
    });
   })();
   </script>`;
  }
 ];
 for(const page of legalPages){
  write(page.path,htmlPage(page.title,page.description,page.canonical,page.body));
  urls.push({loc:page.canonical,date:"2027-01-02"});
 }

  const uniqueUrls=[...new Map(urls.filter(x=>/^https:\/\//i.test(x.loc)).map(x=>[x.loc,x])).values()];
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+uniqueUrls.map(x=>'  <url>\n    <loc>'+esc(x.loc)+'</loc>\n    <lastmod>'+esc(/^\d{4}-\d{2}-\d{2}$/.test(x.date)?x.date:new Date().toISOString().slice(0,10))+'</lastmod>\n  </url>').join("\n")+'\n</urlset>\n';
 fs.writeFileSync(path.join(ROOT,"sitemap.xml"),xml,"utf8");
 const textSitemap=uniqueUrls.map(x=>x.loc).join("\n")+"\n";
 fs.writeFileSync(path.join(ROOT,"sitemap.txt"),textSitemap,"utf8");
 console.log("Generated "+top.length+" category pages, "+govs.length+" governorate pages, "+ads.length+" active listing pages; XML and TXT sitemap URLs: "+uniqueUrls.length);
})().catch(e=>{console.error(e);process.exit(1);});
