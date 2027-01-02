package com.wenarkhas.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import coil.compose.AsyncImage
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import java.util.concurrent.TimeUnit

private val Navy = Color(0xFF102B50)
private val Gold = Color(0xFFD9A72E)
private val Canvas = Color(0xFFF4F6F9)
private const val API = "https://nbvuucnhbnzncrzvxbgu.supabase.co"
private const val PUBLIC_KEY = "sb_publishable_tyIvjn3wykHBOle0jtDTPA_GyjoU6Yt"
private val client = OkHttpClient.Builder().connectTimeout(12, TimeUnit.SECONDS).readTimeout(20, TimeUnit.SECONDS).build()

private data class Ad(val id:String, val title:String, val price:String, val location:String, val category:String, val image:String, val description:String)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(16,43,80)
        window.navigationBarColor = android.graphics.Color.rgb(16,43,80)
        setContent { MaterialTheme { MarketplaceApp() } }
    }
}

@Composable
private fun MarketplaceApp() {
    var ads by remember { mutableStateOf<List<Ad>>(emptyList()) }
    var categories by remember { mutableStateOf<List<String>>(emptyList()) }
    var query by remember { mutableStateOf("") }
    var selectedCategory by remember { mutableStateOf("") }
    var selectedAd by remember { mutableStateOf<Ad?>(null) }
    var tab by remember { mutableStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf(false) }
    var reload by remember { mutableIntStateOf(0) }

    LaunchedEffect(reload) {
        loading = true; error = false
        try {
            val result = withContext(Dispatchers.IO) { fetchAds() to fetchCategories() }
            ads = result.first; categories = result.second
        } catch (_: Exception) { error = true }
        loading = false
    }

    Scaffold(
        containerColor = Canvas,
        bottomBar = {
            NavigationBar(containerColor = Color.White) {
                NavigationBarItem(selected = tab == 0, onClick = { tab=0; selectedAd=null }, icon={Text("⌂")}, label={Text("الرئيسية")})
                NavigationBarItem(selected = tab == 1, onClick = { tab=1; selectedAd=null }, icon={Text("▦")}, label={Text("الإعلانات")})
                NavigationBarItem(selected = tab == 2, onClick = { tab=2; selectedAd=null }, icon={Text("+")}, label={Text("نشر إعلان")})
                NavigationBarItem(selected = tab == 3, onClick = { tab=3; selectedAd=null }, icon={Text("♙")}, label={Text("حسابي")})
            }
        }
    ) { inset ->
        Column(Modifier.fillMaxSize().padding(inset)) {
            Row(Modifier.fillMaxWidth().background(Navy).padding(horizontal=18.dp, vertical=15.dp), verticalAlignment=Alignment.CenterVertically) {
                Text("وين ", color=Color.White, fontSize=26.sp, fontWeight=FontWeight.ExtraBold)
                Text("أرخص؟", color=Gold, fontSize=26.sp, fontWeight=FontWeight.ExtraBold)
                Spacer(Modifier.weight(1f))
                Text("السوق السوري", color=Color.White.copy(alpha=.8f), fontSize=12.sp)
            }
            if (selectedAd != null) {
                Column(Modifier.fillMaxSize().padding(18.dp)) {
                    Text("‹ رجوع", color=Navy, fontWeight=FontWeight.Bold, modifier=Modifier.clickable { selectedAd=null }.padding(bottom=18.dp))
                    if(selectedAd!!.image.isNotBlank()) AsyncImage(model=selectedAd!!.image, contentDescription=selectedAd!!.title, modifier=Modifier.fillMaxWidth().height(240.dp))\n                    Text(selectedAd!!.title, color=Navy, fontSize=24.sp, fontWeight=FontWeight.ExtraBold)
                    Text(selectedAd!!.price, color=Gold, fontSize=20.sp, fontWeight=FontWeight.Bold, modifier=Modifier.padding(top=12.dp))
                    Text(selectedAd!!.location, color=Color.Gray, modifier=Modifier.padding(top=8.dp))
                    Text(selectedAd!!.category, color=Navy, modifier=Modifier.padding(top=16.dp))
                    Text("تفاصيل الإعلان والتواصل مع البائع ستظهر هنا بعد ربط شاشة التفاصيل ببيانات الإعلان.", modifier=Modifier.padding(top=14.dp))
                }
            } else when(tab) {
                0,1 -> {
                    Column(Modifier.padding(horizontal=16.dp).padding(top=14.dp, bottom=8.dp)) {
                        Text(if(tab==0) "كل سوريا بسوق واحد" else "تصفّح الإعلانات", color=Navy, fontSize=23.sp, fontWeight=FontWeight.ExtraBold)
                        OutlinedTextField(query, {query=it}, modifier=Modifier.fillMaxWidth().padding(top=10.dp), singleLine=true, shape=RoundedCornerShape(14.dp), placeholder={Text("ابحث عن منتج أو خدمة")}, leadingIcon={Text("⌕", fontSize=22.sp)})
                        if(categories.isNotEmpty()) {
                            androidx.compose.foundation.lazy.LazyRow(horizontalArrangement=Arrangement.spacedBy(7.dp), modifier=Modifier.padding(top=8.dp)) {
                                item { FilterChip(selectedCategory.isEmpty(), {selectedCategory=""}, label={Text("الكل")}) }
                                items(categories) { name -> FilterChip(selectedCategory==name, {selectedCategory=if(selectedCategory==name) "" else name}, label={Text(name)}) }
                            }
                        }
                    }
                    when {
                        loading -> Box(Modifier.fillMaxSize(), contentAlignment=Alignment.Center) { CircularProgressIndicator(color=Gold) }
                        error -> Box(Modifier.fillMaxSize(), contentAlignment=Alignment.Center) { Column(horizontalAlignment=Alignment.CenterHorizontally) { Text("تعذّر تحميل الإعلانات", color=Navy); Button(onClick={reload++}, modifier=Modifier.padding(top=10.dp), colors=ButtonDefaults.buttonColors(containerColor=Navy)) { Text("إعادة المحاولة") } } }
                        else -> {
                            val filtered=ads.filter { (query.isBlank() || it.title.contains(query,true)) && (selectedCategory.isBlank() || it.category==selectedCategory) }
                            LazyColumn(contentPadding=PaddingValues(horizontal=16.dp, vertical=8.dp), verticalArrangement=Arrangement.spacedBy(10.dp)) {
                                item { Text("أحدث الإعلانات", color=Navy, fontSize=18.sp, fontWeight=FontWeight.Bold) }
                                if(filtered.isEmpty()) item { Text("لا توجد إعلانات مطابقة حالياً", color=Color.Gray, modifier=Modifier.padding(20.dp)) }
                                items(filtered) { ad ->
                                    Card(onClick={selectedAd=ad}, shape=RoundedCornerShape(15.dp), colors=CardDefaults.cardColors(containerColor=Color.White), modifier=Modifier.fillMaxWidth()) {
                                        Column(Modifier.padding(14.dp)) {
                                            if(ad.image.isNotBlank()) AsyncImage(model=ad.image, contentDescription=ad.title, modifier=Modifier.fillMaxWidth().height(170.dp))\n                                            Text(ad.category.ifBlank{"إعلان"}, color=Gold, fontSize=12.sp, fontWeight=FontWeight.Bold)
                                            Text(ad.title, color=Navy, fontSize=17.sp, fontWeight=FontWeight.Bold, maxLines=2, overflow=TextOverflow.Ellipsis, modifier=Modifier.padding(top=4.dp))
                                            Text(ad.price, color=Navy, fontWeight=FontWeight.ExtraBold, fontSize=16.sp, modifier=Modifier.padding(top=8.dp))
                                            if(ad.location.isNotBlank()) Text("📍 "+ad.location, color=Color.Gray, fontSize=12.sp, modifier=Modifier.padding(top=4.dp))
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                2 -> InfoPage("نشر إعلان", "واجهة النشر الأصلية وربط الصور والحساب قيد التطوير. لن نعرض نموذجاً لا يحفظ بياناته.")
                else -> InfoPage("حسابك", "سيتم ربط تسجيل الدخول وإعلاناتك والمفضلة بحسابك الحالي.")
            }
        }
    }
}

@Composable
private fun InfoPage(title:String, body:String) {
    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement=Arrangement.Center, horizontalAlignment=Alignment.CenterHorizontally) {
        Text(title, color=Navy, fontSize=25.sp, fontWeight=FontWeight.ExtraBold)
        Text(body, color=Color.DarkGray, modifier=Modifier.padding(top=12.dp))
    }
}

private fun fetchRows(table: String): List<org.json.JSONObject> {
    val req=Request.Builder().url("$API/rest/v1/$table?select=*&order=sort_order.asc&limit=500").header("apikey",PUBLIC_KEY).header("Authorization","Bearer $PUBLIC_KEY").build()
    client.newCall(req).execute().use { res ->
        if(!res.isSuccessful) return emptyList()
        val a=JSONArray(res.body?.string() ?: "[]")
        return (0 until a.length()).map { a.getJSONObject(it) }
    }
}

private fun fetchAds(): List<Ad> {
    val req=Request.Builder().url("$API/rest/v1/listings?select=*&status=eq.active&order=created_at.desc&limit=40").header("apikey",PUBLIC_KEY).header("Authorization","Bearer $PUBLIC_KEY").build()
    val cats=fetchRows("categories").associateBy { it.optString("id") }
    val govs=fetchRows("governorates").associateBy { it.optString("id") }
    val districts=fetchRows("districts").associateBy { it.optString("id") }
    val cities=fetchRows("cities").associateBy { it.optString("id") }
    client.newCall(req).execute().use { res ->
        if(!res.isSuccessful) error("HTTP ${res.code}")
        val a=JSONArray(res.body?.string() ?: "[]")
        return (0 until a.length()).map { i ->
            val o=a.getJSONObject(i)
            val raw=o.opt("price")?.toString()?.takeUnless { it=="null" || it.isBlank() }
            val currency=o.optString("currency_code","SYP")
            val price=if(o.optString("price_type")=="on_request" || raw==null) "السعر عند التواصل" else "$raw ${if(currency=="USD") "$" else "ل.س"}"
            val category=cats[o.optString("category_id")]?.optString("name").orEmpty()
            val governorate=govs[o.optString("governorate_id")]?.optString("name").orEmpty()
            val district=districts[o.optString("district_id")]?.optString("name").orEmpty()
            val city=cities[o.optString("city_id")]?.optString("name").orEmpty()
            val location=listOf(governorate, district.ifBlank { city }).filter { it.isNotBlank() }.joinToString(" · ")
            val images=o.optJSONArray("images")
            Ad(o.optString("id"),o.optString("title","إعلان"),price,location,category,images?.optString(0).orEmpty(),o.optString("description"))
        }
    }
}

private fun fetchCategories(): List<String> {
    val req=Request.Builder().url("$API/rest/v1/categories?select=name&is_active=eq.true&parent_id=is.null&order=sort_order.asc&limit=40").header("apikey",PUBLIC_KEY).header("Authorization","Bearer $PUBLIC_KEY").build()
    client.newCall(req).execute().use { res ->
        if(!res.isSuccessful) return emptyList()
        val a=JSONArray(res.body?.string() ?: "[]")
        return (0 until a.length()).map { a.getJSONObject(it).optString("name") }.filter { it.isNotBlank() }
    }
}
