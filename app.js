"use strict";
const APP_ID = "6b34683809d829ea6aabb6da"; // retained only for the existing hero image asset
const HERO = "https://media.base44.com/images/public/" + APP_ID + "/375ac64367fe2c82afecd43b26930515_generated_image.png";
const MAX_MB = 5;
const MONTHS = ["كانون الثاني","شباط","آذار","نيسان","أيار","حزيران","تموز","آب","أيلول","تشرين الأول","تشرين الثاني","كانون الأول"];

const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeImg = (u) => (/^https:\/\//i.test(String(u || "")) ? String(u) : "");
const num = (n) => Number(n).toLocaleString("en-US");
const price = (l) => l.price_type === "on_request" || l.price == null || l.price === "" || !Number.isFinite(Number(l.price))
  ? "السعر عند التواصل" : num(l.price) + " " + (l.currency === "USD" ? "$" : "ل.س");
const date = (v) => { const d = new Date(v); return !v || isNaN(d) ? "" : d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear(); };

async function optimizeListingImage(file) {
  // Keep small images untouched; compress larger uploads before sending them to Storage.
  if (!file || file.size < 300 * 1024 || typeof createImageBitmap !== "function") return file;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 700 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.split(".").slice(0, -1).join(".") || "listing-image";
    return new File([blob], baseName + ".webp", { type: "image/webp", lastModified: Date.now() });
  } catch (_) {
    return file;
  } finally {
    bitmap?.close?.();
  }
}

let user = null, refsPromise = null, seq = 0, recoveryMode = false;
let deferredInstallPrompt = null;
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  toast("تم تثبيت وين أرخص بنجاح");
});
async function installApp() {
  if (/Android/i.test(navigator.userAgent)) {
    window.location.href = "https://github.com/arahehm3667-cmd/wen-arkhas/releases/latest/download/app-debug.apk";
    return;
  }
  if (isStandalone()) return toast("وين أرخص مثبت بالفعل على جهازك");
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const result = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (result.outcome === "accepted") toast("جاري تثبيت وين أرخص");
    return;
  }
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIOS) {
    alert("لتثبيت وين أرخص على جهازك:\n1. اضغط زر المشاركة في Safari.\n2. اختر «إضافة إلى الشاشة الرئيسية».\n3. اضغط «إضافة».");
  } else {
    alert("لتثبيت وين أرخص:\nافتح قائمة المتصفح ⋮ ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».");
  }
}
const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
const lowDataMode = !!(connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || ""));

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.remove("hidden");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.add("hidden"), 3500);
}

const SUPABASE_URL = "https://nbvuucnhbnzncrzvxbgu.supabase.co";
const SUPABASE_KEY = "sb_publishable_tyIvjn3wykHBOle0jtDTPA_GyjoU6Yt";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
async function currentUser() {
  const { data: { user: u }, error } = await db.auth.getUser();
  if (error || !u) return null;
  const { data: p } = await db.from("profiles").select("id,full_name,phone,whatsapp,avatar_url,is_admin").eq("id",u.id).maybeSingle();
  return { id:u.id, email:u.email, full_name:p?.full_name || u.email, avatar_url:p?.avatar_url || "", phone:p?.phone || "", whatsapp:p?.whatsapp || "", is_admin:p?.is_admin === true };
}
async function api(path, { method = "GET", body, form } = {}) {
  const [route, queryString=""] = path.split("?");
  if (route === "/entities/User/me") {
    const u = await currentUser(); if (!u) throw new Error("يرجى تسجيل الدخول"); return u;
  }
  if (route.startsWith("/integration-endpoints/Core/UploadPublicFile")) {
    const file = form?.get("file"); if (!file) throw new Error("لم يتم اختيار صورة");
    const { data:{user:u} } = await db.auth.getUser(); if (!u) throw new Error("يرجى تسجيل الدخول");
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g,"") || "jpg";
    const path = u.id + "/" + crypto.randomUUID() + "." + ext;
    const { error } = await db.storage.from("listing-images").upload(path,file,{ upsert:false, contentType:file.type });
    if (error) throw error;
    const { data } = db.storage.from("listing-images").getPublicUrl(path);
    return { file_url:data.publicUrl };
  }
  const m = route.match(/^\/entities\/(Listing|Favorite|Category|Governorate|City|District|Subdistrict|Currency|ExchangeRate)(?:\/([^/]+))?$/);
  if (!m) throw new Error("عملية غير مدعومة: " + route);
  const table = ({Listing:"listings",Favorite:"favorites",Category:"categories",Governorate:"governorates",City:"cities",District:"districts",Subdistrict:"subdistricts",Currency:"currencies",ExchangeRate:"exchange_rates"})[m[1]];
  const id = m[2] ? decodeURIComponent(m[2]) : null;
  if (method === "GET" && id) {
    const {data,error}=await db.from(table).select("*").eq("id",id).single(); if(error) throw error; return normalizeRow(m[1],data);
  }
  if (method === "DELETE" && id) { const {error}=await db.from(table).delete().eq("id",id); if(error) throw error; return {}; }
  if (method === "POST" || method === "PUT") {
    const payload = mapPayload(m[1],body || {});
    let q = method === "POST" ? db.from(table).insert(payload) : db.from(table).update(payload).eq("id",id);
    const {data,error}=await q.select("*").single(); if(error) throw error; return normalizeRow(m[1],data);
  }
  let q = db.from(table).select("*");
  const params = new URLSearchParams(queryString), filters = params.get("q") ? JSON.parse(params.get("q")) : {};
  for (const [k,v] of Object.entries(filters)) {
    const col = k === "created_by_id" ? "user_id" : k === "created_date" ? "created_at" : k;
    if (v && typeof v === "object" && "$in" in v) q=q.in(col,v.$in);
    else if (v && typeof v === "object" && "$regex" in v) q=q.ilike(col,"%" + String(v.$regex).replace(/\\\\/g,"") + "%");
    else if (v && typeof v === "object") { if("$gte" in v) q=q.gte(col,v.$gte); if("$lte" in v) q=q.lte(col,v.$lte); }
    else q=q.eq(col,v);
  }
  const sort=params.get("sort");
  if(sort) { const field=sort.replace(/^-/,""); const col=field==="created_date"?"created_at":field; q=q.order(col,{ascending:!sort.startsWith("-")}); }
  const limit=Number(params.get("limit") || 100); q=q.limit(Math.min(limit,500));
  const {data,error}=await q; if(error) throw error;
  return (data || []).map(x=>normalizeRow(m[1],x));
}
function normalizeRow(kind,row) {
  if(!row) return row;
  if(kind==="Listing") return {...row,created_by_id:row.user_id,created_date:row.created_at,currency:row.currency_code};
  if(kind==="Favorite") return {...row,created_by_id:row.user_id,created_date:row.created_at};
  return row;
}
function mapPayload(kind,body) {
  const p={...body};
  if(kind==="Listing") {
    p.user_id=user.id; p.currency_code=p.currency || p.currency_code || "SYP";
    delete p.currency; delete p.category_slug; delete p.seller_name;
    if(p.price_type==="on_request") p.price=null;
    if(p.price_type!=="on_request" && p.price_syp==null && p.currency_code==="SYP") p.price_syp=p.price;
    // Keep the requested status: new listings are published as active immediately.
  }
  if(kind==="Favorite") { p.user_id=user.id; delete p.created_by_id; }
  delete p.created_by_id; delete p.created_date;
  return p;
}

const list = async (entity, { q, sort, limit = 100 } = {}) => {
  const p = new URLSearchParams({ limit });
  if (q) p.set("q", JSON.stringify(q));
  if (sort) p.set("sort", sort);
  const r = await api(`/entities/${entity}?${p}`);
  return Array.isArray(r) ? r : (r && r.items) || [];
};

function refs() {
  return refsPromise ||= Promise.all([
    list("Category", { sort: "sort_order", limit: 400 }),
    list("Governorate", { sort: "sort_order" }),
    list("City", { sort: "sort_order", limit: 500 }),
    list("District", { sort: "sort_order", limit: 100 }),
    list("Subdistrict", { sort: "sort_order", limit: 400 }),
    list("Currency", { sort: "sort_order" }),
    list("ExchangeRate", { sort: "-created_at" }),
  ]).then(([c, g, ci, di, su, cu, r]) => {
    const on = (x) => x.is_active !== false;
    return {
      cats: c.filter((x) => on(x) && !x.parent_id), subs: c.filter((x) => on(x) && x.parent_id),
      govs: g.filter(on), cities: ci.filter(on), districts: di.filter(on), subdistricts: su.filter(on), curs: cu.filter(on),
      rate: r.find((x) => x.currency_code === "USD"),
    };
  }).catch((e) => { refsPromise = null; throw e; });
}

/* ---------- layout ---------- */
const LOGO = (s = "text-2xl") => `<span class="${s} font-extrabold leading-none"><span class="text-navy">وين</span> <span class="text-gold">أرخص؟</span></span>`;

function chrome(route) {
  const links = [["#/", "الرئيسية"], ["#/listings", "الإعلانات"], ["#/publish", "نشر إعلان"], ["#/my", "إعلاناتي"], ["#/favorites", "المفضلة"], ["#/account", "حسابي"], ...(user?.is_admin ? [["#/admin", "لوحة الإدارة"]] : [])];
  const account = user
    ? `<span class="text-sm font-bold">${esc(user.full_name || user.email)}</span> <button data-act="logout" class="btn-gold !px-4 !py-1.5">خروج</button>`
    : `<a href="#/login" class="btn-gold !px-4 !py-1.5">دخول / تسجيل</a>`;
  $("#header").innerHTML = `
  <div class="sticky top-0 z-40 border-b border-line bg-white">
    <div class="shell flex h-[72px] items-center justify-between gap-3">
      <a href="#/listings" class="flex h-10 w-10 items-center justify-center text-2xl text-navy lg:hidden" aria-label="بحث">⌕</a>
      <a href="#/" class="mx-auto flex items-center gap-2 lg:mx-0" aria-label="وين أرخص؟"><span class="text-[27px] font-extrabold leading-none tracking-tight"><span class="text-navy">وين</span> <span class="text-gold">أرخص؟</span></span><svg aria-hidden="true" viewBox="0 0 64 52" class="h-10 w-11 shrink-0" fill="none" stroke="#8b9298" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h8l6 29h34l8-22H14"/><path d="M19 18h37M22 26h31M27 5l-3 29M39 5l-1 29M50 5l-1 29"/><circle cx="23" cy="43" r="4" fill="#8b9298"/><circle cx="49" cy="43" r="4" fill="#8b9298"/></svg></a>
      <button type="button" data-act="menu" aria-label="القائمة" aria-expanded="false" class="flex h-10 w-10 items-center justify-center text-3xl text-navy lg:hidden">☰</button>
      <form data-form="search" class="hidden max-w-md flex-1 gap-2 lg:flex"><input name="q" class="field" placeholder="ابحث عن منتج أو خدمة..." aria-label="بحث"><button class="btn-gold">بحث</button></form>
      <div class="hidden items-center gap-2 lg:flex">${account}</div>
    </div>
    <div id="mobile-menu" class="hidden border-t border-line bg-white px-4 py-3 lg:hidden">
      <form data-form="search" class="mb-3 flex gap-2"><input name="q" class="field min-w-0 flex-1" placeholder="ابحث عن منتج أو خدمة..." aria-label="بحث"><button class="btn-gold shrink-0">بحث</button></form>
      <div class="grid grid-cols-2 gap-2">${links.map(([h,t]) => `<a href="${h}" class="rounded-xl bg-surface px-4 py-3 text-center text-sm font-bold text-navy">${t}</a>`).join("")}</div>
      <div class="mt-3 grid grid-cols-2 gap-2">${account}<button type="button" data-act="install" class="btn-navy !px-3 !py-2">تثبيت التطبيق</button></div>
    </div>
    <div class="hidden bg-navy lg:block"><nav class="shell flex gap-1 overflow-x-auto py-2">${links.map(([h, t]) =>
      `<a href="${h}" class="whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-bold ${route === h.slice(2) ? "bg-white/10 text-gold" : "text-white/85"}">${t}</a>`).join("")}</nav></div>
  </div>`;
  $("#footer").innerHTML = `
  <div id="contact" class="mt-12 bg-navy-deep text-center text-white">
    <div class="flex h-1.5"><span class="flex-1 bg-[#0E7A3B]"></span><span class="flex-1 bg-white"></span><span class="flex-1 bg-black"></span></div>
    <div class="shell space-y-4 py-8"><p class="text-lg font-extrabold">وين <span class="text-gold">أرخص؟</span> | دائماً الخيار الأفضل</p>
    <p class="text-sm text-white/70">كل سوريا بسوق واحد</p>
    <nav aria-label="روابط الموقع" class="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-white/80">
      <a href="/about/" class="hover:text-gold">من نحن</a>
      <a href="/privacy-policy/" class="hover:text-gold">سياسة الخصوصية</a>
      <a href="/contact/" class="hover:text-gold">اتصل بنا</a>
    </nav>
    <p class="text-xs text-white/60">© ${new Date().getFullYear()} وين أرخص؟</p></div>
  </div>`;
  const tabs = [[user ? "#/my" : "#/login", "حسابي", "♙"], ["#/favorites", "المفضلة", "♡"], ["#/listings", "الإعلانات", "⚑"], ["#/", "الرئيسية", "⌂"]];
  $("#bottom").innerHTML = `<div class="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 items-center rounded-t-[18px] border-t border-line bg-white px-2 pt-1 pb-1 shadow-[0_-6px_18px_rgba(15,35,70,0.08)] lg:hidden">${tabs.map(([h, t, i]) =>
    `<a href="${h}" class="flex min-h-[50px] flex-col items-center justify-center gap-0.5 font-bold ${route === h.slice(2) ? "text-gold" : "text-navy/60"}"><span aria-hidden="true" class="text-[20px] leading-none">${i}</span><span class="text-[11px]">${t}</span></a>`).join("")}</div>`;
}

function card(l, r) {
  const name = (arr, id) => (arr.find((x) => x.id === id) || {}).name || "";
  const img = safeImg((l.images || [])[0]);
  const category = name(r.cats, l.category_id);
  const locationName = [name(r.govs, l.governorate_id), name(r.districts, l.district_id) || name(r.cities, l.city_id), name(r.subdistricts, l.subdistrict_id)].filter(Boolean).join(" · ");
  const priceHint = l.price_type === "negotiable" ? "قابل للتفاوض" : l.price_type === "on_request" ? "السعر عند التواصل" : "";
  return `<a href="#/listing/${encodeURIComponent(l.id)}" class="group block min-w-0 overflow-hidden rounded-2xl border border-line bg-white transition hover:-translate-y-0.5 hover:border-gold hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-gold focus:ring-offset-2">
    <div class="relative aspect-[4/3] overflow-hidden bg-surface">${img ? `<img src="${esc(img)}" alt="${esc(l.title)}" width="640" height="480" loading="lazy" decoding="async" fetchpriority="low" class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]">` : `<div class="flex h-full items-center justify-center text-xs text-muted">لا توجد صورة</div>`}
    <div class="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/25 to-transparent"></div>
    ${l.is_featured ? `<span class="absolute right-2 top-2 rounded-full bg-gold px-2.5 py-1 text-[11px] font-extrabold text-navy shadow-sm">إعلان مميز</span>` : ""}</div>
    <div class="space-y-2 p-3">
      ${category ? `<p class="truncate text-[11px] font-bold text-muted">${esc(category)}</p>` : ""}
      <h3 class="line-clamp-2 min-h-[2.6rem] text-sm font-bold leading-5">${esc(l.title)}</h3>
      <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1"><p class="text-base font-extrabold text-gold-dark">${esc(price(l))}</p>${priceHint ? `<span class="text-[10px] font-semibold text-muted">${priceHint}</span>` : ""}</div>
      <p class="flex min-h-4 items-center gap-1 truncate text-[11px] text-muted"><span aria-hidden="true">📍</span><span class="truncate">${esc(locationName || "الموقع غير محدد")}</span></p>
      <p class="border-t border-line pt-2 text-[10px] text-muted">نُشر: ${esc(date(l.created_date))}</p>
    </div></a>`;
}
const grid = (items, r) => `<div class="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">${items.map((l) => card(l, r)).join("")}</div>`;
const empty = (t, extra = "") => `<div class="rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center"><p class="font-extrabold">${t}</p>${extra}</div>`;
const title = (t) => `<h2 class="mb-4 text-center text-xl font-extrabold"><span class="text-gold">—</span> ${t} <span class="text-gold">—</span></h2>`;
const options = (arr, value, label, first) => `<option value="">${first}</option>` + arr.map((x) => `<option value="${esc(x[value])}">${esc(x[label])}</option>`).join("");

/* ---------- pages ---------- */
async function home() {
  const [r, items] = await Promise.all([refs(), list("Listing", { q: { status: "active" }, sort: "-created_date", limit: 24 })]);
  const featured = items.filter((l) => l.is_featured).slice(0, 8);
  return { html: `
  <section class="relative bg-navy">
    ${lowDataMode ? "" : `<img src="${HERO}" alt="قلعة حلب" width="1066" height="595" loading="eager" fetchpriority="high" decoding="async" class="absolute inset-0 h-full w-full object-cover">`}
    <div class="absolute inset-0 bg-gradient-to-b from-navy-deep/80 via-navy/60 to-navy-deep/90"></div>
    <div class="shell relative flex min-h-[340px] flex-col items-center justify-center py-10 text-center">
      <h1 class="text-4xl font-extrabold text-white lg:text-6xl">وين <span class="text-gold">أرخص؟</span></h1>
      <p class="mt-2 text-lg text-white">كل سوريا بسوق واحد</p>
      <a href="#/listings" class="btn-gold mt-6 min-w-56 !px-8 !py-4 text-base">ابدأ البحث الآن <span aria-hidden="true">⌕</span></a>
      <a href="https://github.com/arahehm3667-cmd/wen-arkhas/releases/download/android-latest/app-debug.apk" class="mt-3 inline-flex min-h-11 items-center justify-center rounded-full border border-white/60 px-6 py-3 text-sm font-extrabold text-white hover:bg-white/10" download>تحميل تطبيق Android <span class="mr-2" aria-hidden="true">↓</span></a>
      <p class="mt-2 text-xs text-white/80">متوفر حالياً لهواتف Android</p>
    </div>
  </section>
  <section class="shell py-8">${title("أقسام الموقع")}
    <div class="grid grid-cols-3 gap-3 lg:grid-cols-8">${r.cats.slice(0, 8).map((c) => `
      <a href="#/listings?category=${encodeURIComponent(c.slug)}" class="flex min-h-48 flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface p-4 hover:border-gold">
        ${safeImg(c.image_url) ? `<img src="${esc(c.image_url)}" alt="${esc(c.name)}" width="80" height="80" loading="lazy" decoding="async" fetchpriority="low" class="h-20 w-20 rounded-2xl border border-line bg-white object-contain p-1">` : `<span role="img" aria-label="${esc(c.name)}" class="flex h-20 w-20 items-center justify-center rounded-2xl bg-navy text-[42px] leading-none text-white shadow-inner">${/سيارات|مركبات/.test(c.name) ? "🚗" : /عقار|منازل|بيوت/.test(c.name) ? "🏠" : /أزياء|ملابس|ألبسة/.test(c.name) ? "👕" : /أثاث|مفروشات/.test(c.name) ? "🛋️" : /موبايل|هاتف|إلكترون/.test(c.name) ? "📱" : /أجهزة منزلية/.test(c.name) ? "🧺" : /معدات|أدوات/.test(c.name) ? "🛠️" : /طعام|غذاء|مواد غذائية/.test(c.name) ? "🥫" : /خدمات/.test(c.name) ? "🧰" : "🛍️"}</span>`}
        <span class="text-center text-sm font-bold">${esc(c.name)}</span></a>`).join("")}
      <a href="#/listings" class="flex min-h-48 flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface p-4 text-navy hover:border-gold">
        <span class="flex h-20 w-20 items-center justify-center rounded-2xl bg-navy text-3xl font-extrabold text-white">•••</span>
        <span class="text-center text-sm font-bold">المزيد</span>
      </a></div></section>
  ${featured.length ? `<section class="shell py-4">${title("إعلانات مميزة")}${grid(featured, r)}</section>` : ""}
  <section class="shell py-4">${title("أحدث الإعلانات")}${items.length ? grid(items.slice(0, 12), r) : empty("لا توجد إعلانات بعد", `<a href="#/publish" class="btn-gold mt-4">كن أول من ينشر</a>`)}</section>` };
}

async function listings(params) {
  const r = await refs();
  const f = Object.fromEntries(params);
  const q = { status: "active" };
  const bySlug = (arr, s) => (arr.find((x) => x.slug === s) || { id: "none" }).id;
  if (f.category) q.category_id = bySlug(r.cats, f.category);
  if (f.gov) q.governorate_id = bySlug(r.govs, f.gov);
  if (f.district) q.district_id = bySlug(r.districts, f.district);
  if (f.subdistrict) q.subdistrict_id = bySlug(r.subdistricts, f.subdistrict);
  // Search both title and description, then merge duplicate matches.
  const selectedCurrency = f.cur === "USD" ? "USD" : "SYP";
  q.currency_code = selectedCurrency;
  if (f.min || f.max) {
    q.price = {};
    if (f.min) q.price.$gte = Number(f.min);
    if (f.max) q.price.$lte = Number(f.max);
  }
  const sort = f.sort === "price_asc" ? "price" : f.sort === "price_desc" ? "-price" : "-created_date";
  let items;
  if (f.q && f.q.trim()) {
    const term = f.q.trim().slice(0, 80).replace(/[\\%_]/g, " ").replace(/\s+/g, " ");
    const pattern = "%" + term + "%";
    const build = (column) => {
      let query = db.from("listings").select("*");
      for (const [key, value] of Object.entries(q)) {
        if (value && typeof value === "object" && "$gte" in value) query = query.gte(key, value.$gte);
        else if (value && typeof value === "object" && "$lte" in value) query = query.lte(key, value.$lte);
        else query = query.eq(key, value);
      }
      return query.ilike(column, pattern).order(sort.replace(/^-/, ""), { ascending: !sort.startsWith("-") }).limit(48);
    };
    const [byTitle, byDescription] = await Promise.all([build("title"), build("description")]);
    if (byTitle.error) throw byTitle.error;
    if (byDescription.error) throw byDescription.error;
    const unique = new Map();
    for (const row of [...(byTitle.data || []), ...(byDescription.data || [])]) unique.set(row.id, normalizeRow("Listing", row));
    items = [...unique.values()].sort((a, b) => {
      const av = sort.includes("price") ? Number(a.price || 0) : new Date(a.created_at || 0).getTime();
      const bv = sort.includes("price") ? Number(b.price || 0) : new Date(b.created_at || 0).getTime();
      return sort.startsWith("-") ? bv - av : av - bv;
    }).slice(0, 48);
  } else {
    items = await list("Listing", { q, sort, limit: 48 });
  }
  const govId = f.gov && bySlug(r.govs, f.gov);
  return {
    html: `<div class="shell py-6"><div class="grid gap-6 lg:grid-cols-[260px_1fr]">
    <form data-form="filter" class="card h-fit space-y-3">
      <div><label for="listing-search" class="lbl">ابحث عن إعلان</label><input id="listing-search" name="q" value="${esc(f.q || "")}" maxlength="80" class="field" placeholder="مثلاً: سيارة، منزل، موبايل..." aria-label="ابحث عن إعلان"></div>
      <select name="category" class="field" aria-label="القسم">${options(r.cats, "slug", "name", "جميع الأقسام")}</select>
      <select name="gov" class="field" aria-label="المحافظة">${options(r.govs, "slug", "name", "جميع المحافظات")}</select>
      <select name="district" class="field" aria-label="المنطقة">${options(r.districts.filter((d) => !govId || d.governorate_id === govId), "slug", "name", "جميع المناطق")}</select>
      <select name="subdistrict" class="field" aria-label="الناحية">${options(r.subdistricts.filter((n) => !f.district || n.district_id === bySlug(r.districts, f.district)), "slug", "name", "جميع النواحي")}</select>
      <div class="grid grid-cols-2 gap-2"><input name="min" type="number" min="0" class="field" placeholder="السعر من"><input name="max" type="number" min="0" class="field" placeholder="السعر إلى"></div>
      <select name="cur" class="field" aria-label="العملة"><option value="">ليرة سورية</option><option value="USD">دولار</option></select>
      <select name="sort" class="field" aria-label="الترتيب"><option value="">الأحدث أولاً</option><option value="price_asc">السعر: من الأقل</option><option value="price_desc">السعر: من الأعلى</option></select>
      <button class="btn-navy w-full">تطبيق</button><a href="#/listings" class="btn-line w-full">مسح الفلاتر</a>
    </form>
    <div>${f.q ? `<div class="mb-3 flex flex-wrap items-center justify-between gap-2"><p class="text-sm text-muted">نتائج البحث عن «<strong>${esc(f.q)}</strong>» — ${items.length} إعلان</p><a href="#/listings" class="text-sm font-bold text-gold underline">مسح البحث</a></div>` : `<p class="mb-3 text-sm text-muted">${items.length} إعلان متاح</p>`}${items.length ? grid(items, r) : empty(f.q ? "لم نعثر على إعلانات تطابق بحثك" : "لا توجد إعلانات مطابقة", f.q ? `<a href="#/listings" class="btn-line mt-4">عرض جميع الإعلانات</a>` : "")}</div></div></div>`,
    after() { const form = $('[data-form="filter"]'); for (const [k, v] of params) if (form.elements[k]) form.elements[k].value = v; const gov=form.elements.gov, district=form.elements.district, sub=form.elements.subdistrict; gov.onchange=()=>{district.innerHTML=options(r.districts.filter(d=>!gov.value||d.governorate_id===gov.value||d.governorate_id===bySlug(r.govs,gov.value)), "slug","name","جميع المناطق"); district.value=""; sub.innerHTML=options(r.subdistricts.filter(n=>!district.value||n.district_id===bySlug(r.districts,district.value)), "slug","name","جميع النواحي");}; district.onchange=()=>{sub.innerHTML=options(r.subdistricts.filter(n=>!district.value||n.district_id===bySlug(r.districts,district.value)), "slug","name","جميع النواحي");}; if(gov.value){district.innerHTML=options(r.districts.filter(d=>d.governorate_id===bySlug(r.govs,gov.value)), "slug","name","جميع المناطق");district.value=params.get("district")||"";} if(district.value){sub.innerHTML=options(r.subdistricts.filter(n=>n.district_id===bySlug(r.districts,district.value)), "slug","name","جميع النواحي");sub.value=params.get("subdistrict")||"";} },
  };
}

async function detail(id) {
  const [r, l] = await Promise.all([refs(), api("/entities/Listing/" + encodeURIComponent(id))]);
  const imgs = (l.images || []).map(safeImg).filter(Boolean);
  const { data: seller } = await db.from("profiles").select("full_name").eq("id", l.user_id).maybeSingle();
  l.seller_name = seller?.full_name || "بائع";
  const {data:reviews,error:reviewsError}=await db.from("seller_reviews").select("id,rating,comment,created_at,listing_id,reviewer_id").eq("seller_id",l.user_id).order("created_at",{ascending:false}).limit(30);
  if(reviewsError)throw reviewsError;
  const avgRating=reviews.length?reviews.reduce((n,r)=>n+Number(r.rating),0)/reviews.length:0;
  const alreadyReviewed=user&&reviews.some(r=>r.reviewer_id===user.id&&r.listing_id===l.id);
  let fav = null;
  if (user) fav = (await list("Favorite", { q: { listing_id: l.id, created_by_id: user.id }, limit: 1 }))[0] || null;
  const phone = String(l.contact_phone || "").replace(/[^\d+]/g, "");
  let wa = String(l.whatsapp || l.contact_phone || "").replace(/\D/g, "");
  if (wa.startsWith("00")) wa = wa.slice(2); else if (wa.startsWith("0")) wa = "963" + wa.slice(1);
  const url = location.href;
  const msg = encodeURIComponent(`مرحباً، أنا مهتم بإعلانك على وين أرخص؟: ${l.title}\n${url}`);
  const name = (arr, x) => (arr.find((y) => y.id === x) || {}).name || "";
  let related = [];
  if (l.category_id) {
    try {
      related = (await list("Listing", { q: { status: "active", category_id: l.category_id }, sort: "-created_date", limit: 12 }))
        .filter((item) => item.id !== l.id)
        .sort((a, b) => Number(b.governorate_id === l.governorate_id) - Number(a.governorate_id === l.governorate_id))
        .slice(0, 4);
    } catch (error) { console.warn("تعذر تحميل الإعلانات المشابهة", error); }
  }
  return {
    html: `<div class="shell py-6"><a href="#/listings" class="text-xs font-bold text-muted">→ العودة إلى الإعلانات</a>
    <div class="mt-3 grid gap-6 lg:grid-cols-[1fr_360px]"><div>
      <div class="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-surface">${imgs[0] ? `<img id="main-img" src="${esc(imgs[0])}" alt="${esc(l.title)} - الصورة 1" fetchpriority="high" class="h-full w-full object-contain">${imgs.length>1?`<span id="gallery-count" class="absolute bottom-3 left-3 rounded-full bg-navy/85 px-3 py-1 text-xs font-bold text-white" aria-live="polite">1 / ${imgs.length}</span>`:""}` : `<div class="flex h-full items-center justify-center text-muted">لا توجد صورة</div>`}</div>
      ${imgs.length > 1 ? `<div class="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="صور الإعلان">${imgs.map((u,i) => `<button type="button" data-act="img" data-src="${esc(u)}" data-index="${i}" aria-label="عرض الصورة ${i+1} من ${imgs.length}" aria-pressed="${i===0}" class="h-20 w-24 shrink-0 overflow-hidden rounded-xl border-2 ${i===0?"border-gold":"border-line"} focus:outline-none focus:ring-2 focus:ring-gold"><img src="${esc(u)}" alt="" loading="lazy" class="h-full w-full object-cover"></button>`).join("")}</div>` : ""}
      <div class="mt-5 flex flex-wrap items-center gap-2"><span class="rounded-full bg-gold/10 px-3 py-1 text-xs font-extrabold text-gold-dark">${esc([name(r.cats, l.category_id), name(r.subs, l.subcategory_id)].filter(Boolean).join(" · ") || "إعلان")}</span><span class="rounded-full bg-surface px-3 py-1 text-xs font-bold text-muted">${l.status==="sold"?"تم البيع":l.status==="active"?"متاح":esc(l.status||"حالة الإعلان")}</span></div>
      <h1 class="mt-3 text-2xl font-extrabold leading-snug">${esc(l.title)}</h1>
      <div class="mt-3 rounded-2xl border border-gold/30 bg-gold/5 p-4"><p class="text-xs font-bold text-muted">السعر المعروض</p><p class="mt-1 text-3xl font-extrabold text-gold-dark">${esc(price(l))}</p>${l.price_type==="negotiable"?'<p class="mt-1 text-xs font-bold text-muted">السعر قابل للتفاوض مع البائع</p>':l.price_type==="on_request"?'<p class="mt-1 text-xs font-bold text-muted">يرجى التواصل مع البائع لمعرفة السعر</p>':""}</div>
      <div class="mt-3 grid gap-2 rounded-xl bg-surface p-3 text-sm sm:grid-cols-2"><p>📍 <span class="font-bold">${esc([name(r.govs, l.governorate_id), name(r.districts, l.district_id) || name(r.cities, l.city_id), name(r.subdistricts, l.subdistrict_id)].filter(Boolean).join(" · ") || "الموقع غير محدد")}</span></p><p class="text-muted">🗓️ تاريخ النشر: ${esc(date(l.created_date))}</p>${l.price_updated_at?'<p class="text-muted sm:col-span-2">آخر تحديث للسعر: '+esc(date(l.price_updated_at))+'</p>':""}</div>
      ${l.description ? `<div class="card mt-4"><p class="mb-2 font-extrabold">تفاصيل الإعلان</p><p class="whitespace-pre-line text-sm">${esc(l.description)}</p></div>` : ""}
    </div>
    <aside class="card h-fit space-y-3"><div class="flex items-center gap-3"><div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gold/15 text-lg font-extrabold text-gold-dark">${esc((l.seller_name || "ب").trim().slice(0,1) || "ب")}</div><div class="min-w-0"><p class="text-xs text-muted">البائع</p><p class="truncate font-extrabold">${esc(l.seller_name || "بائع")}</p><p class="text-xs text-muted">صاحب هذا الإعلان</p></div></div>
      <div class="rounded-xl bg-surface p-3"><p class="text-xs font-bold text-muted">تقييم البائع</p><div class="mt-1 flex flex-wrap items-center gap-2"><span class="font-extrabold text-gold-dark">${reviews.length ? "★ "+avgRating.toFixed(1)+" / 5" : "لا يوجد تقييم"}</span><span class="text-xs text-muted">${reviews.length ? "("+reviews.length+" تقييم)" : "كن أول من يقيّمه"}</span></div>${reviews.length?'<p class="mt-1 text-xs text-muted">'+("★".repeat(Math.round(avgRating))+"☆".repeat(5-Math.round(avgRating)))+'</p>':""}</div>
      ${l.show_phone !== false && phone ? (wa ? `<a href="https://wa.me/${wa}?text=${msg}" target="_blank" rel="noopener noreferrer" class="btn w-full bg-[#128C4B] text-white">تواصل عبر واتساب <span dir="ltr">${esc(l.contact_phone)}</span></a>` : `<a href="tel:${esc(phone)}" class="btn-navy w-full">اتصال <span dir="ltr">${esc(l.contact_phone)}</span></a>`) : '<p class="rounded-xl bg-surface p-3 text-center text-xs text-muted">وسيلة التواصل غير متاحة لهذا الإعلان.</p>'}
      <button data-act="fav" data-id="${esc(l.id)}" data-fav="${esc(fav?.id || "")}" class="btn-line w-full">${fav ? "❤️ في المفضلة (إزالة)" : "🤍 إضافة إلى المفضلة"}</button>
      <button data-act="share" class="btn-line w-full">مشاركة الإعلان</button>
      <button data-act="report" data-id="${esc(l.id)}" class="w-full py-2 text-sm font-bold text-red-700">الإبلاغ عن إعلان مخالف</button>
      <div class="mt-4 border-t border-line pt-4"><p class="font-extrabold">تقييم البائع</p><p class="mt-1 text-sm text-muted">${reviews.length ? "★ "+avgRating.toFixed(1)+" من 5 · "+reviews.length+" تقييم" : "لا توجد تقييمات بعد"}</p>${user && user.id!==l.user_id && !alreadyReviewed ? `<form data-form="seller-review" class="mt-3 space-y-2"><input type="hidden" name="listing_id" value="${esc(l.id)}"><input type="hidden" name="seller_id" value="${esc(l.user_id)}"><label class="lbl">تقييمك</label><select class="field" name="rating" required><option value="5">5 - ممتاز</option><option value="4">4 - جيد جداً</option><option value="3">3 - جيد</option><option value="2">2 - مقبول</option><option value="1">1 - سيئ</option></select><textarea class="field" name="comment" maxlength="1000" placeholder="اكتب تجربتك (اختياري)"></textarea><button class="btn-line w-full">إرسال التقييم</button></form>` : !user ? `<a href="#/login" class="mt-3 block text-sm font-bold text-gold-dark">سجّل الدخول لتقييم البائع</a>` : ""}</div>
    </aside></div>
    ${related.length ? `<section class="mt-8"><div class="mb-3 flex items-center justify-between"><h2 class="text-lg font-extrabold">إعلانات مشابهة</h2><a href="#/listings?category=${esc((r.cats.find(c=>c.id===l.category_id)||{}).slug||"")}" class="text-xs font-bold text-gold-dark">المزيد من الإعلانات ←</a></div>${grid(related,r)}</section>` : ""}
    </div>`,
  };
}

async function adminDashboard() {
  if (!user?.is_admin) throw new Error("هذه الصفحة مخصصة للإدارة فقط");
  const [all, profiles, categories, rates, reports] = await Promise.all([
    list("Listing", { sort: "-created_date", limit: 200 }),
    db.from("profiles").select("id,full_name,created_at").order("created_at", { ascending: false }).limit(200),
    db.from("categories").select("id,name,parent_id,is_active,sort_order").order("sort_order").order("name"),
    db.from("exchange_rates").select("currency_code,rate_to_syp,source,created_at").order("created_at", { ascending: false }).limit(12),
    db.from("listing_reports").select("id,listing_id,reason,details,status,created_at,listings(title)").eq("status","open").order("created_at",{ascending:false}).limit(100)
  ]);
  if (profiles.error) throw profiles.error;
  if (categories.error) throw categories.error;
  if (rates.error) throw rates.error;
  if (reports.error) throw reports.error;
  const counts = { active:0, pending:0, rejected:0, sold:0, archived:0 };
  all.forEach(x => { if (x.status in counts) counts[x.status]++; });
  const status = { active:"منشور", pending:"قيد المراجعة", rejected:"مرفوض", sold:"مباع", archived:"مؤرشف" };
  const parents = categories.data.filter(c=>!c.parent_id);
  return { html:`<div class="shell py-6"><h1 class="mb-5 text-2xl font-extrabold">لوحة الإدارة</h1>
    <div class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">${[["إجمالي الإعلانات",all.length],["المنشورة",counts.active],["قيد المراجعة",counts.pending],["المستخدمون",profiles.data.length]].map(([k,v])=>`<div class="card"><p class="text-sm text-muted">${k}</p><p class="mt-1 text-2xl font-extrabold">${num(v)}</p></div>`).join("")}</div>
    <section class="card mb-5"><h2 class="mb-3 text-lg font-extrabold">إدارة الأقسام والتصنيفات</h2>
      <form data-form="admin-category" class="mb-4 grid gap-3 sm:grid-cols-3">
        <input class="field" name="name" required maxlength="80" placeholder="اسم التصنيف الجديد">
        <select class="field" name="parent_id"><option value="">قسم رئيسي</option>${parents.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>
        <button class="btn-gold">إضافة التصنيف</button>
      </form>
      <div class="grid gap-2 sm:grid-cols-2">${categories.data.map(c=>`<div class="flex items-center justify-between gap-2 rounded-xl border p-3"><span class="min-w-0 truncate text-sm font-bold">${esc(c.name)} ${c.parent_id?"(فرعي)":"(رئيسي)"}</span><button class="btn-line" data-act="admin-category-toggle" data-id="${c.id}" data-active="${c.is_active}">${c.is_active?"تعطيل":"تفعيل"}</button></div>`).join("")}</div>
    </section>
    <section class="card mb-5"><h2 class="mb-3 text-lg font-extrabold">أسعار الصرف</h2>
      <form data-form="admin-rate" class="grid gap-3 sm:grid-cols-3">
        <select class="field" name="currency_code" required><option value="USD">الدولار الأمريكي (USD)</option><option value="EUR">اليورو (EUR)</option><option value="TRY">الليرة التركية (TRY)</option></select>
        <input class="field" name="rate_to_syp" type="number" min="0.000001" step="any" required placeholder="كم تساوي بالليرة السورية">
        <button class="btn-gold">حفظ سعر الصرف</button>
        <input class="field sm:col-span-3" name="source" maxlength="120" placeholder="مصدر السعر (اختياري)">
      </form>
      <div class="mt-4 space-y-2">${rates.data.map(r=>`<div class="flex justify-between gap-3 border-b py-2 text-sm"><span>${esc(r.currency_code)} — ${num(r.rate_to_syp)} ل.س</span><span class="text-muted">${esc(r.source||"غير محدد")} · ${esc(date(r.created_at))}</span></div>`).join("")||empty("لا توجد أسعار صرف مسجلة")}</div>
    </section>
    <section class="card mb-5"><h2 class="mb-3 text-lg font-extrabold">بلاغات المستخدمين <span class="text-sm text-red-700">(${reports.data.length} مفتوح)</span></h2>
      ${reports.data.length?reports.data.map(r=>`<article class="mb-3 rounded-xl border border-line p-3"><p class="font-bold">${esc(r.listings?.title||"إعلان محذوف")}</p><p class="mt-1 text-sm text-red-700">${esc(r.reason)}</p>${r.details?`<p class="mt-1 text-sm text-muted">${esc(r.details)}</p>`:""}<div class="mt-3 flex gap-2"><button class="btn-gold" data-act="admin-report-status" data-id="${r.id}" data-status="reviewed">تمت المراجعة</button><button class="btn-line" data-act="admin-report-status" data-id="${r.id}" data-status="dismissed">إغلاق البلاغ</button></div></article>`).join(""):empty("لا توجد بلاغات مفتوحة")}</section>
    <h2 class="mb-3 text-lg font-extrabold">إدارة الإعلانات</h2>
    ${all.length ? all.map(x=>`<article class="card mb-3 flex flex-wrap items-center justify-between gap-3"><div class="min-w-0"><p class="text-xs font-bold text-gold-dark">${esc(status[x.status]||x.status||"غير محدد")}</p><p class="truncate font-bold">${esc(x.title)}</p><p class="text-xs text-muted">${esc(price(x))} · ${esc(date(x.created_at||x.created_date))}</p></div><div class="flex flex-wrap gap-2"><a class="btn-line" href="#/listing/${encodeURIComponent(x.id)}">عرض</a>${x.status!=="active"?`<button class="btn-gold" data-act="admin-approve" data-id="${esc(x.id)}">نشر</button>`:""}${x.status!=="rejected"?`<button class="btn-line !text-red-700" data-act="admin-reject" data-id="${esc(x.id)}">رفض</button>`:""}</div></article>`).join(""):empty("لا توجد إعلانات")}</div>` };
}

async function accountPage() {
  if (!user) throw new Error("سجّل الدخول أولاً");
  const {data:p,error}=await db.from("profiles").select("full_name,phone,whatsapp,avatar_url").eq("id",user.id).single();
  if(error)throw error;
  return {html:`<div class="shell max-w-2xl py-7"><h1 class="mb-5 text-2xl font-extrabold">حسابي</h1><section class="card"><div class="mb-5 flex items-center gap-3"><div class="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-surface text-xl font-extrabold text-navy">${p.avatar_url?`<img src="${safeImg(p.avatar_url)}" alt="" class="h-full w-full object-cover">`:esc((p.full_name||"م").slice(0,1))}</div><div><p class="font-extrabold">${esc(p.full_name)}</p><p class="text-sm text-muted" dir="ltr">${esc(user.email)}</p></div></div><form data-form="account" class="space-y-4"><label class="block"><span class="lbl">الاسم الكامل</span><input class="field" name="full_name" required minlength="2" maxlength="100" value="${esc(p.full_name)}"></label><label class="block"><span class="lbl">رقم الهاتف</span><input class="field" name="phone" type="tel" maxlength="30" dir="ltr" value="${esc(p.phone||"")}" placeholder="+963..."></label><label class="block"><span class="lbl">رقم واتساب</span><input class="field" name="whatsapp" type="tel" maxlength="30" dir="ltr" value="${esc(p.whatsapp||"")}" placeholder="+963..."></label><button class="btn-gold w-full">حفظ بيانات الحساب</button></form></section><a href="#/my" class="btn-line mt-4 inline-flex">إدارة إعلاناتي</a></div>`};
}

async function favorites() {
  const [r, favs] = await Promise.all([refs(), list("Favorite", { q: { created_by_id: user.id }, sort: "-created_date" })]);
  const items = favs.length ? await list("Listing", { q: { id: { $in: favs.map((f) => f.listing_id) } } }) : [];
  return { html: `<div class="shell py-6"><h1 class="mb-4 text-2xl font-extrabold">المفضلة</h1>${items.length ? grid(items, r) : empty("لا توجد إعلانات في المفضلة")}</div>` };
}

async function mine() {
  const items = await list("Listing", { q: { created_by_id: user.id }, sort: "-created_date" });
  const status = { active: "منشور", pending: "قيد المراجعة", rejected: "مرفوض", sold: "مباع", archived: "مؤرشف" };
  const statusStyle = { active: "bg-emerald-50 text-emerald-800", pending: "bg-amber-50 text-amber-800", rejected: "bg-red-50 text-red-800", sold: "bg-slate-100 text-slate-700", archived: "bg-slate-100 text-slate-600" };
  const counts = Object.fromEntries(Object.keys(status).map((key) => [key, items.filter((item) => item.status === key).length]));
  const summary = [["الكل",items.length],["منشور",counts.active],["قيد المراجعة",counts.pending],["مباع",counts.sold]];
  const name = (arr, id) => (arr.find((x) => x.id === id) || {}).name || "";
  const r = await refs();
  return { html: `<div class="shell py-6">
    <div class="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h1 class="text-2xl font-extrabold">إعلاناتي</h1><p class="mt-1 text-sm text-muted">تابع إعلاناتك وحالتها من مكان واحد.</p></div><a href="#/publish" class="btn-gold">＋ نشر إعلان جديد</a></div>
    <div class="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">${summary.map(([label,count]) => `<div class="rounded-xl border border-line bg-surface p-3"><p class="text-xs text-muted">${label}</p><p class="mt-1 text-2xl font-extrabold tabular-nums">${count}</p></div>`).join("")}</div>
    ${items.length ? items.map((l) => {
      const img = safeImg((l.images || [])[0]);
      const locationName = [name(r.govs,l.governorate_id),name(r.districts,l.district_id)||name(r.cities,l.city_id)].filter(Boolean).join(" · ");
      return `<article class="card mb-3 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div class="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-surface sm:w-28">${img ? `<img src="${esc(img)}" alt="${esc(l.title)}" loading="lazy" decoding="async" class="h-full w-full object-cover">` : `<div class="flex h-full items-center justify-center text-xs text-muted">لا توجد صورة</div>`}</div>
        <div class="min-w-0 flex-1">
          <div class="mb-1 flex flex-wrap items-center gap-2"><span class="rounded-full px-2.5 py-1 text-[11px] font-extrabold ${statusStyle[l.status] || "bg-surface text-muted"}">${esc(status[l.status] || "حالة غير معروفة")}</span><span class="text-[11px] text-muted">${esc(date(l.created_date))}</span></div>
          <h2 class="line-clamp-2 font-extrabold">${esc(l.title)}</h2>
          <p class="mt-1 font-bold text-gold-dark">${esc(price(l))}</p>
          <p class="mt-1 truncate text-xs text-muted">${locationName ? "📍 "+esc(locationName) : "الموقع غير محدد"}</p>
        </div>
        <div class="grid grid-cols-3 gap-2 sm:w-56 sm:grid-cols-1">
          <a href="#/listing/${encodeURIComponent(l.id)}" class="btn-line text-center text-xs">عرض</a>
          <a href="#/edit/${encodeURIComponent(l.id)}" class="btn-line text-center text-xs">تعديل</a>
          <button data-act="delete" data-id="${esc(l.id)}" class="btn-line text-xs !text-red-700">حذف</button>
        </div>
      </article>`;
    }).join("") : empty("لم تنشر أي إعلان بعد", '<a href="#/publish" class="btn-gold mt-4 inline-flex">ابدأ بنشر أول إعلان</a>')}
  </div>` };
}

async function publish(id) {
  const r = await refs();
  const l = id ? await api("/entities/Listing/" + encodeURIComponent(id)) : null;
  if (l && l.created_by_id !== user.id) throw new Error("هذا الإعلان ليس لك");
  let images = (l?.images || []).slice();
  return {
    html: `<div class="shell max-w-2xl py-6"><h1 class="mb-4 text-2xl font-extrabold">${l ? "تعديل الإعلان" : "نشر إعلان"}</h1>
    <form data-form="listing" class="card space-y-4" novalidate>
      <label class="block"><span class="lbl">عنوان الإعلان *</span><input name="title" minlength="3" maxlength="120" required class="field"></label>
      <label class="block"><span class="lbl">الوصف</span><textarea name="description" rows="4" maxlength="2000" class="field"></textarea></label>
      <div class="grid gap-3 sm:grid-cols-2">
        <label><span class="lbl">القسم *</span><select name="category_id" required class="field">${options(r.cats, "id", "name", "اختر القسم")}</select></label>
        <label><span class="lbl">التصنيف الفرعي</span><select name="subcategory_id" class="field"></select></label>
        <label><span class="lbl">المحافظة *</span><select name="governorate_id" required class="field">${options(r.govs, "id", "name", "اختر المحافظة")}</select></label>
        <label><span class="lbl">المنطقة *</span><select name="district_id" required class="field"></select></label>
        <label><span class="lbl">الناحية</span><select name="subdistrict_id" class="field"></select></label>
        <label><span class="lbl">نوع السعر</span><select name="price_type" class="field"><option value="fixed">سعر محدد</option><option value="negotiable">قابل للتفاوض</option><option value="on_request">السعر عند التواصل</option></select></label>
        <div class="grid grid-cols-2 gap-2"><label><span class="lbl">السعر</span><input name="price" type="number" min="0" class="field"></label>
          <label><span class="lbl">العملة</span><select name="currency" class="field"><option value="SYP">ل.س</option><option value="USD">$</option></select></label></div>
        <label><span class="lbl">رقم التواصل *</span><input name="contact_phone" type="tel" dir="ltr" maxlength="20" class="field"></label>
        <label><span class="lbl">واتساب (اختياري)</span><input name="whatsapp" type="tel" dir="ltr" maxlength="20" class="field"></label>
      </div>
      <label class="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="show_phone" checked> إظهار رقم الهاتف</label>
      <div><span class="lbl">صور الإعلان (JPG / PNG / WEBP، حتى ${MAX_MB} ميغابايت للصورة، 8 صور كحد أقصى)</span><p id="image-count" class="mb-2 text-xs text-muted" aria-live="polite"></p><div id="thumbs" class="mb-2 flex flex-wrap gap-2"></div><label for="files" class="btn-line inline-flex cursor-pointer">＋ اختيار الصور</label><input id="files" type="file" accept="image/jpeg,image/png,image/webp" multiple class="sr-only"></div>
      <button class="btn-gold">${l ? "حفظ التعديلات" : "نشر الإعلان"}</button>
    </form></div>`,
    after() {
      const form = $('[data-form="listing"]'), el = form.elements;
      const deps = () => {
        const s = el.subcategory_id.value, d = el.district_id.value, n = el.subdistrict_id.value;
        el.subcategory_id.innerHTML = options(r.subs.filter((x) => x.parent_id === el.category_id.value), "id", "name", "—");
        el.district_id.innerHTML = options(r.districts.filter((x) => x.governorate_id === el.governorate_id.value), "id", "name", "اختر المنطقة");
        el.district_id.value = d;
        el.subdistrict_id.innerHTML = options(r.subdistricts.filter((x) => x.district_id === el.district_id.value), "id", "name", "اختر الناحية");
        el.subcategory_id.value = s; el.subdistrict_id.value = n;
      };
      if (l) {
        for (const k of ["title", "description", "category_id", "governorate_id", "price_type", "price", "currency", "contact_phone", "whatsapp"]) if (l[k] != null) el[k].value = l[k];
        el.show_phone.checked = l.show_phone !== false;
      }
      deps();
      el.category_id.onchange = el.governorate_id.onchange = deps;
      el.district_id.onchange = () => { const selected = el.subdistrict_id.value; el.subdistrict_id.innerHTML = options(r.subdistricts.filter((x) => x.district_id === el.district_id.value), "id", "name", "اختر الناحية"); el.subdistrict_id.value = selected; };
      if (l) { el.subcategory_id.value = l.subcategory_id || ""; el.district_id.value = l.district_id || ""; el.district_id.onchange(); el.subdistrict_id.value = l.subdistrict_id || ""; }
      const thumbs = () => {
        $("#image-count").textContent = images.length + " من 8 صور مضافة" + (images.length ? " · اسحب الترتيب بالأزرار" : "");
        $("#thumbs").innerHTML = images.map((u, i) => `<div class="w-24 overflow-hidden rounded-xl border border-line bg-surface">
          <div class="relative aspect-square"><img src="${esc(safeImg(u))}" alt="صورة الإعلان رقم ${i+1}" loading="lazy" decoding="async" class="h-full w-full object-cover"><span class="absolute right-1 top-1 rounded-full bg-navy/85 px-2 py-0.5 text-[10px] font-bold text-white">${i+1}</span></div>
          <div class="grid grid-cols-3 gap-1 p-1">
            <button type="button" data-move="${i}" data-dir="-1" ${i===0?"disabled":""} aria-label="تحريك الصورة رقم ${i+1} لليسار" class="rounded-md py-1 text-xs font-bold disabled:opacity-30 focus:outline-none focus:ring-2 focus:ring-gold">←</button>
            <button type="button" data-remove="${i}" aria-label="حذف الصورة رقم ${i+1}" class="rounded-md py-1 text-xs font-bold text-red-700 focus:outline-none focus:ring-2 focus:ring-red-500">✕</button>
            <button type="button" data-move="${i}" data-dir="1" ${i===images.length-1?"disabled":""} aria-label="تحريك الصورة رقم ${i+1} لليمين" class="rounded-md py-1 text-xs font-bold disabled:opacity-30 focus:outline-none focus:ring-2 focus:ring-gold">→</button>
          </div></div>`).join("");
      };
      thumbs();
      $("#thumbs").onclick = (e) => {
        const remove = e.target.closest("[data-remove]");
        const move = e.target.closest("[data-move]");
        if (remove) { images.splice(Number(remove.dataset.remove), 1); thumbs(); return; }
        if (move && !move.disabled) {
          const from = Number(move.dataset.move), to = from + Number(move.dataset.dir);
          if (to < 0 || to >= images.length) return;
          [images[from], images[to]] = [images[to], images[from]];
          thumbs();
        }
      };
      let uploading = false;
      $("#files").onchange = async (e) => {
        const files = [...e.target.files]; e.target.value = ""; uploading = true;
        for (const file of files) {
          if (images.length >= 8) { toast("الحد الأقصى 8 صور"); break; }
          if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > MAX_MB * 1048576) { toast("صورة غير مدعومة أو كبيرة: " + file.name); continue; }
          try {
            const optimized = await optimizeListingImage(file);
            toast(optimized.size < file.size
              ? "تم تحسين حجم الصورة، جارٍ رفعها..."
              : "جارٍ رفع الصورة...");
            const fd = new FormData(); fd.append("file", optimized);
            const out = await api("/integration-endpoints/Core/UploadPublicFile", { method: "POST", form: fd });
            if (out?.file_url) { images.push(out.file_url); thumbs(); toast("تم رفع الصورة"); }
          } catch (err) { toast(err.message); }
        }
        uploading = false;
      };
      form.onsubmit = async (e) => {
        e.preventDefault();
        if (uploading) return toast("انتظر انتهاء رفع الصور");
        const v = Object.fromEntries(new FormData(form));
        const onReq = v.price_type === "on_request";
        if (v.title.trim().length < 3 || !v.category_id || !v.governorate_id || !v.district_id) return toast("أدخل عنواناً من 3 أحرف على الأقل، واختر القسم والمحافظة والمنطقة");
        if (!onReq && (v.price === "" || !Number.isFinite(Number(v.price)) || Number(v.price) < 0)) return toast("أدخل سعراً صحيحاً");
        if (!/^\+?[\d\s-]{7,20}$/.test(v.contact_phone.trim())) return toast("رقم التواصل غير صحيح");
        const p = onReq ? null : Number(v.price);
        const payload = {
          ...v, title: v.title.trim(), description: v.description.trim(), contact_phone: v.contact_phone.trim(),
          whatsapp: v.whatsapp.trim() || v.contact_phone.trim(), show_phone: el.show_phone.checked, price: p,
          price_syp: p === null ? null : v.currency === "SYP" ? p : r.rate ? p * r.rate.rate_to_syp : null,
          category_slug: (r.cats.find((c) => c.id === v.category_id) || {}).slug || "", images,
          seller_name: l?.seller_name || user.full_name || "",
        };
        if (!l || p !== l.price || v.currency !== l.currency) payload.price_updated_at = new Date().toISOString();
        if (!l) payload.status = "active";
        const btn = e.submitter; btn.disabled = true;
        try {
          const saved = await api("/entities/Listing" + (l ? "/" + encodeURIComponent(l.id) : ""), { method: l ? "PUT" : "POST", body: payload });
          toast(l ? "تم حفظ التعديلات" : "تم نشر الإعلان بنجاح");
          location.hash = l ? "#/my" : "#/listing/" + encodeURIComponent(saved.id);
        } catch (err) { toast(err.message); btn.disabled = false; }
      };
    },
  };
}

function authErrorMessage(err){
  const msg=String(err?.message||"");
  if(/invalid login credentials/i.test(msg))return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  if(/email not confirmed/i.test(msg))return "يجب تأكيد البريد الإلكتروني من الرسالة التي وصلتك أولاً.";
  if(/already registered|already been registered|user already exists/i.test(msg))return "هذا البريد مسجّل مسبقاً. استخدم زر «لدي حساب».";
  if(/password.*(weak|short)|weak password/i.test(msg))return "كلمة المرور ضعيفة؛ استخدم 8 أحرف على الأقل.";
  if(/rate limit|too many requests/i.test(msg))return "محاولات كثيرة. انتظر قليلاً ثم حاول مجدداً.";
  if(/signup is disabled|signups not allowed/i.test(msg))return "إنشاء الحسابات متوقف حالياً في إعدادات الخدمة.";
  if(/failed to fetch|network|load failed/i.test(msg))return "تعذّر الاتصال بالخدمة. تحقق من الإنترنت وحاول مجدداً.";
  return msg||"تعذّرت العملية. حاول مرة أخرى.";
}

function auth() {
  if (recoveryMode) return {
    html: '<div class="shell max-w-md py-8"><form data-form="recovery" class="card space-y-4"><h1 class="text-xl font-extrabold">تعيين كلمة مرور جديدة</h1><p class="text-sm text-muted">أدخل كلمة مرور جديدة لحسابك.</p><label class="block"><span class="lbl">كلمة المرور الجديدة</span><input name="password" type="password" required minlength="8" autocomplete="new-password" dir="ltr" class="field"></label><label class="block"><span class="lbl">تأكيد كلمة المرور</span><input name="confirm_password" type="password" required minlength="8" autocomplete="new-password" dir="ltr" class="field"></label><button class="btn-gold w-full">حفظ كلمة المرور</button></form></div>',
    after() {
      const form = $('[data-form="recovery"]');
      form.onsubmit = async (e) => {
        e.preventDefault(); const v = Object.fromEntries(new FormData(form));
        if (v.password.length < 8) return toast("كلمة المرور يجب ألا تقل عن 8 أحرف");
        if (v.password !== v.confirm_password) return toast("كلمتا المرور غير متطابقتين");
        const btn = e.submitter; btn.disabled = true;
        try {
          const { error } = await db.auth.updateUser({ password: v.password });
          if (error) throw error;
          recoveryMode = false; await db.auth.signOut(); user = null;
          toast("تم تغيير كلمة المرور. سجّل الدخول من جديد."); location.hash = "#/login";
        } catch (err) { toast(err.message || "تعذّر تغيير كلمة المرور"); btn.disabled = false; }
      };
    }
  };
  return {
    html: `<div class="shell max-w-md py-8"><form data-form="auth" class="card space-y-4">
      <h1 class="text-xl font-extrabold">أهلاً بك في وين أرخص؟</h1><p class="text-sm text-muted">سجّل دخولك وتابع البيع والشراء بسهولة.</p>
      <label class="block"><span class="lbl">البريد الإلكتروني</span><input name="email" type="email" required autocomplete="email" placeholder="أدخل بريدك الإلكتروني" dir="ltr" class="field"></label>
      <label class="block"><span class="lbl">كلمة المرور</span><input name="password" type="password" required minlength="8" autocomplete="current-password" placeholder="أدخل كلمة المرور الخاصة بحسابك" dir="ltr" class="field"></label>
      <button class="btn-gold w-full">تسجيل الدخول</button>
      <button type="button" data-mode="register" class="btn-line w-full">ليس لديك حساب؟ إنشاء حساب جديد</button>
      <button type="button" data-mode="reset" class="w-full text-xs font-bold text-muted underline">نسيت كلمة المرور؟</button>
    </form></div>`,
    after() {
      const form=$('[data-form="auth"]');
      const fields=()=>`<h1 class="text-xl font-extrabold">أهلاً بك في وين أرخص؟</h1><p class="text-sm text-muted">انضم إلينا وابدأ البيع والشراء بسهولة.</p>
        <label class="block"><span class="lbl">الاسم الكامل</span><input name="full_name" required maxlength="100" placeholder="الاسم الكامل" class="field"></label>
        <label class="block"><span class="lbl">البريد الإلكتروني</span><input name="email" type="email" required placeholder="example@gmail.com" dir="ltr" class="field"></label>
        <label class="block"><span class="lbl">كلمة المرور (8 أحرف على الأقل)</span><input name="password" type="password" required minlength="8" placeholder="اختر كلمة مرور من 8 أحرف على الأقل" dir="ltr" class="field"></label>
        <button class="btn-gold w-full">إنشاء حساب جديد</button><button type="button" data-mode="login" class="btn-line w-full">لديك حساب؟ تسجيل الدخول</button>`;
      form.onclick=async e=>{
        const mode=e.target.closest("[data-mode]")?.dataset.mode; if(!mode)return;
        if(mode==="reset"){
          const email=String(form.elements.email?.value||"").trim();
          if(!email)return toast("اكتب بريدك الإلكتروني أولاً");
          if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return toast("اكتب بريداً إلكترونياً صحيحاً");
          const resetBtn=e.target.closest("[data-mode]"); resetBtn.disabled=true;
          try{
            const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
            if(error)throw error;
            toast("إذا كان البريد مسجلاً فستصلك رسالة استعادة كلمة المرور");
          }catch(err){toast(authErrorMessage(err));}
          finally{resetBtn.disabled=false;}
          return;
        }
        if(mode==="register"){form.innerHTML=fields();form.dataset.authMode="register";}
        else {location.hash="#/login";render();}
      };
      form.onsubmit=async e=>{
        e.preventDefault();
        const v=Object.fromEntries(new FormData(form));
        const email=String(v.email||"").trim().toLowerCase();
        const password=String(v.password||"");
        const registering=form.dataset.authMode==="register";
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return toast("اكتب بريداً إلكترونياً صحيحاً");
        if(password.length<8)return toast("كلمة المرور يجب ألا تقل عن 8 أحرف");
        if(registering&&String(v.full_name||"").trim().length<2)return toast("اكتب اسمك الكامل");
        const btn=e.submitter||form.querySelector('button[type="submit"],button:not([type])');
        if(btn){btn.disabled=true;btn.textContent=registering?"جارٍ إنشاء الحساب...":"جارٍ تسجيل الدخول...";}
        try{
          if(registering){
            const {data,error}=await db.auth.signUp({
              email,password,
              options:{data:{full_name:String(v.full_name||"").trim()},emailRedirectTo:location.origin+location.pathname}
            });
            if(error)throw error;
            if(data.session){
              user=await currentUser();
              toast("تم إنشاء الحساب وتسجيل الدخول بنجاح");
              location.hash="#/";
            }else{
              toast("تم إرسال رابط تأكيد إلى بريدك الإلكتروني. افتح الرسالة وأكّد الحساب قبل تسجيل الدخول.");
            }
          }else{
            const {error}=await db.auth.signInWithPassword({email,password});
            if(error)throw error;
            user=await currentUser();
            location.hash="#/";
          }
        }catch(err){toast(authErrorMessage(err));}
        finally{if(btn){btn.disabled=false;btn.textContent=registering?"إنشاء حساب جديد":"تسجيل الدخول";}}
      };
    }
  };
}

/* ---------- router & actions ---------- */
async function render() {
  const mySeq = ++seq;
  const [path, qs] = location.hash.replace(/^#\/?/, "").split("?");
  const [page, id] = path.split("/");
  const params = new URLSearchParams(qs);
  chrome(path);
  const app = $("#app");
  app.innerHTML = !page ? `
    <section class="relative min-h-[340px] bg-navy" aria-busy="true">
      ${lowDataMode ? "" : `<img src="${HERO}" alt="قلعة حلب" width="1066" height="595" loading="eager" fetchpriority="high" decoding="async" class="absolute inset-0 h-full w-full object-cover">`}
      <div class="absolute inset-0 bg-gradient-to-b from-navy-deep/80 via-navy/60 to-navy-deep/90"></div>
      <div class="shell relative flex min-h-[340px] flex-col items-center justify-center py-10 text-center">
        <h1 class="text-4xl font-extrabold text-white lg:text-6xl">وين <span class="text-gold">أرخص؟</span></h1>
        <p class="mt-2 text-lg text-white">كل سوريا بسوق واحد</p>
        <span class="btn-gold mt-6 min-w-56 !px-8 !py-4 text-base opacity-80">جارٍ تجهيز الصفحة...</span>
      </div>
    </section>` : `<p class="p-10 text-center">جارٍ التحميل...</p>`;
  try {
    const protectedPage = ["publish", "edit", "my", "favorites", "admin", "account"].includes(page);
    const view = protectedPage && !user ? auth()
      : page === "listings" ? await listings(params)
      : page === "listing" ? await detail(id)
      : page === "publish" ? await publish()
      : page === "edit" ? await publish(id)
      : page === "my" ? await mine()
      : page === "favorites" ? await favorites()
      : page === "admin" ? await adminDashboard()
      : page === "account" ? await accountPage()
      : page === "login" ? auth()
      : await home();
    if (mySeq !== seq) return;
    app.innerHTML = view.html; view.after?.(); window.scrollTo(0, 0);
  } catch (err) {
    if (mySeq === seq) app.innerHTML = `<div class="shell py-10">${empty(esc(err.message), `<button data-act="reload" class="btn-navy mt-4">إعادة المحاولة</button>`)}</div>`;
  }
}

document.addEventListener("submit", async (e) => {
  const kind = e.target.dataset.form;
  if (kind !== "search" && kind !== "filter" && kind !== "admin-category" && kind !== "admin-rate" && kind !== "account" && kind !== "seller-review") return;
  e.preventDefault();
  if (kind === "search" || kind === "filter") {
    const p = new URLSearchParams([...new FormData(e.target)].filter(([, v]) => v));
    const next = "#/listings" + (p.size ? "?" + p : "");
    location.hash === next ? render() : (location.hash = next);
    return;
  }
  if (kind === "seller-review") {
    if(!user)return location.hash="#/login";
    const v=Object.fromEntries(new FormData(e.target));
    const rating=Number(v.rating);
    if(!Number.isInteger(rating)||rating<1||rating>5)return toast("اختر تقييماً من 1 إلى 5");
    const btn=e.submitter;if(btn)btn.disabled=true;
    try{const {error}=await db.from("seller_reviews").insert({listing_id:v.listing_id,seller_id:v.seller_id,reviewer_id:user.id,rating,comment:String(v.comment||"").trim()});if(error?.code==="23505")throw new Error("سبق أن قيّمت هذا البائع على هذا الإعلان");if(error)throw error;toast("شكراً لك، تم إرسال تقييمك");await render();}
    catch(err){toast(err.message||"تعذّر إرسال التقييم");}finally{if(btn)btn.disabled=false;}
    return;
  }
  if (kind === "account") {
    if (!user) return toast("سجّل الدخول أولاً");
    const v=Object.fromEntries(new FormData(e.target));
    const full_name=String(v.full_name||"").trim();
    if(full_name.length<2)return toast("الاسم يجب ألا يقل عن حرفين");
    const phone=String(v.phone||"").trim(); const whatsapp=String(v.whatsapp||"").trim();
    const btn=e.submitter; if(btn)btn.disabled=true;
    try { const {error}=await db.from("profiles").update({full_name,phone:phone||null,whatsapp:whatsapp||null}).eq("id",user.id); if(error)throw error; user=await currentUser(); toast("تم تحديث بيانات حسابك"); await render(); }
    catch(err){toast(err.message||"تعذّر حفظ الحساب");} finally{if(btn)btn.disabled=false;}
    return;
  }
  if (!user?.is_admin) return toast("غير مصرح لك");
  const values = Object.fromEntries(new FormData(e.target));
  const submit = e.submitter; if (submit) submit.disabled = true;
  try {
    if (kind === "admin-category") {
      const name = String(values.name||"").trim();
      if (name.length < 2) throw new Error("اسم التصنيف قصير");
      const slug = "category-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2,8);
      const {error} = await db.from("categories").insert({name,slug,parent_id:values.parent_id||null,is_active:true});
      if (error) throw error;
      toast("تمت إضافة التصنيف");
    } else {
      const rate = Number(values.rate_to_syp);
      if (!Number.isFinite(rate) || rate <= 0) throw new Error("أدخل سعر صرف صحيحاً");
      const {error} = await db.from("exchange_rates").insert({currency_code:values.currency_code,rate_to_syp:rate,source:String(values.source||"إدخال الإدارة").trim()||"إدخال الإدارة",updated_by:user.id});
      if (error) throw error;
      toast("تم حفظ سعر الصرف الجديد");
    }
    await render();
  } catch (err) { toast(err.message || "تعذّر حفظ التغييرات"); }
  finally { if (submit) submit.disabled = false; }
});

document.addEventListener("click", async (e) => {
  const menuLink = e.target.closest("#mobile-menu a");
  if (menuLink) { $("#mobile-menu").classList.add("hidden"); $('[data-act="menu"]')?.setAttribute("aria-expanded", "false"); return; }
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const { act, id } = b.dataset;
  try {
    if (act === "menu") { const menu = $("#mobile-menu"); const open = menu.classList.toggle("hidden") === false; b.setAttribute("aria-expanded", String(open)); }
    else if (act === "install") await installApp();
    else if (act === "logout") { await db.auth.signOut(); user = null; location.hash === "#/" ? render() : (location.hash = "#/"); }
    else if (act === "reload") render();
    else if (act === "img") {
      const main = $("#main-img");
      if (main) {
        main.src = b.dataset.src;
        main.alt = main.alt.replace(/ - الصورة \d+$/, "") + " - الصورة " + (Number(b.dataset.index) + 1);
        $("#gallery-count").textContent = (Number(b.dataset.index) + 1) + " / " + document.querySelectorAll('[data-act="img"]').length;
        document.querySelectorAll('[data-act="img"]').forEach((thumb) => {
          const active = thumb === b;
          thumb.classList.toggle("border-gold", active);
          thumb.classList.toggle("border-line", !active);
          thumb.setAttribute("aria-pressed", String(active));
        });
      }
    }
    else if (act === "share") {
      if (navigator.share) await navigator.share({ title: document.title, url: location.href }).catch(() => {});
      else { await navigator.clipboard.writeText(location.href); toast("تم نسخ الرابط"); }
    } else if (act === "fav") {
      if (!user) return void (location.hash = "#/login");
      b.disabled = true;
      if (b.dataset.fav) await api("/entities/Favorite/" + encodeURIComponent(b.dataset.fav), { method: "DELETE" });
      else await api("/entities/Favorite", { method: "POST", body: { listing_id: id } });
      render();
    } else if (act === "report") {
      if (!user) { location.hash = "#/login"; return; }
      const reason = prompt("ما سبب الإبلاغ؟ (معلومات مضللة، إعلان مكرر، محتوى مخالف، احتيال، سبب آخر)");
      if (reason === null) return;
      if (reason.trim().length < 3) return toast("يرجى كتابة سبب واضح للإبلاغ");
      const details = prompt("تفاصيل إضافية (اختياري):") || null;
      const {error}=await db.from("listing_reports").insert({listing_id:id,reporter_id:user.id,reason:reason.trim().slice(0,80),details:details?.trim().slice(0,1000)||null});
      if(error?.code==="23505")return toast("سبق أن أبلغت عن هذا الإعلان");
      if(error)throw error;
      toast("وصل بلاغك إلى فريق الإدارة، شكراً لمساعدتك");
    } else if (act === "admin-report-status") {
      if (!user?.is_admin) throw new Error("غير مصرح لك");
      const status=b.dataset.status;
      if(!["reviewed","dismissed"].includes(status))throw new Error("حالة غير صالحة");
      const {error}=await db.from("listing_reports").update({status}).eq("id",id);
      if(error)throw error; toast("تم تحديث حالة البلاغ"); render();
    } else if (act === "admin-category-toggle") {
      if (!user?.is_admin) throw new Error("غير مصرح لك");
      const {error}=await db.from("categories").update({is_active:b.dataset.active!=="true"}).eq("id",id);
      if(error)throw error; toast("تم تحديث حالة التصنيف"); render();
    } else if (act === "admin-approve" || act === "admin-reject") {
      if (!user?.is_admin) throw new Error("غير مصرح لك");
      const reason = act === "admin-reject" ? prompt("اكتب سبب رفض الإعلان:") : null;
      if (act === "admin-reject" && reason === null) return;
      if (act === "admin-reject" && !reason.trim()) return toast("اكتب سبب الرفض");
      const patch = act === "admin-approve" ? { status:"active", rejection_reason:null } : { status:"rejected", rejection_reason:reason.trim() };
      const { error } = await db.from("listings").update(patch).eq("id", id);
      if (error) throw error;
      toast(act === "admin-approve" ? "تم نشر الإعلان" : "تم رفض الإعلان"); render();
    } else if (act === "delete" && confirm("حذف الإعلان نهائياً؟ لا يمكن التراجع.")) {
      await api("/entities/Listing/" + encodeURIComponent(id), { method: "DELETE" });
      toast("تم الحذف"); render();
    }
  } catch (err) { b.disabled = false; toast(err.message); }
});

db.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") {
    recoveryMode = true;
    user = session?.user ? { id: session.user.id, email: session.user.email } : null;
    render();
  }
});

addEventListener("hashchange", render);
(async () => {
  // Render the public page immediately; session/profile lookup must not block first paint.
  render();
  user = await currentUser().catch(() => null);
  const [path] = location.hash.replace(/^#\/?/, "").split("?");
  if (!path) chrome(path);
  else render();
})();
