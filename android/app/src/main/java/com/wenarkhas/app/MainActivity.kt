package com.wenarkhas.app

import android.content.Intent
import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import androidx.activity.compose.rememberLauncherForActivityResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.concurrent.TimeUnit

private val Emerald = Color(0xFF073F35)
private val Gold = Color(0xFFD8AA42)
private val Page = Color(0xFFF5F7F5)
private const val API = "https://nbvuucnhbnzncrzvxbgu.supabase.co"
private const val PUBLIC_KEY = "sb_publishable_tyIvjn3wykHBOle0jtDTPA_GyjoU6Yt"
private val http = OkHttpClient.Builder().connectTimeout(12, TimeUnit.SECONDS).readTimeout(20, TimeUnit.SECONDS).build()

private data class AuthSession(val accessToken: String, val refreshToken: String, val userId: String, val email: String)
private data class SelectOption(val id: String, val name: String, val parentId: String? = null)

private data class Listing(
    val id: String, val title: String, val description: String, val price: String,
    val location: String, val category: String, val image: String, val images: List<String>, val phone: String,
    val whatsapp: String, val currency: String, val status: String = "active"
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        appContext = applicationContext
        window.statusBarColor = android.graphics.Color.rgb(7, 63, 53)
        window.navigationBarColor = android.graphics.Color.rgb(7, 63, 53)
        setContent { MaterialTheme(colorScheme = lightColorScheme(primary = Emerald, secondary = Gold, background = Page)) { WenArkhasApp() } }
    }
}

@Composable
private fun WenArkhasApp() {
    var listings by remember { mutableStateOf<List<Listing>>(emptyList()) }
    var categories by remember { mutableStateOf<List<String>>(emptyList()) }
    var categoryOptions by remember { mutableStateOf<List<SelectOption>>(emptyList()) }
    var governorateOptions by remember { mutableStateOf<List<SelectOption>>(emptyList()) }
    var districtOptions by remember { mutableStateOf<List<SelectOption>>(emptyList()) }
    var subdistrictOptions by remember { mutableStateOf<List<SelectOption>>(emptyList()) }
    var cityOptions by remember { mutableStateOf<List<SelectOption>>(emptyList()) }
    var search by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("") }
    var selected by remember { mutableStateOf<Listing?>(null) }
    var editingListing by remember { mutableStateOf<Listing?>(null) }
    var tab by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf("") }
    var refresh by remember { mutableIntStateOf(0) }
    val context = androidx.compose.ui.platform.LocalContext.current
    var session by remember { mutableStateOf(loadSession(context)) }
    var favoriteIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var favoriteBusy by remember { mutableStateOf(false) }
    var myListings by remember { mutableStateOf<List<Listing>>(emptyList()) }
    var myListingsBusy by remember { mutableStateOf(false) }
    var myListingsError by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    LaunchedEffect(session?.accessToken) {
        favoriteIds = if (session == null) emptySet() else try { withContext(Dispatchers.IO) { loadFavoriteIds(session!!) } } catch (_: Exception) { emptySet() }
    }

    LaunchedEffect(refresh) {
        loading = true
        error = ""
        try {
            val result = withContext(Dispatchers.IO) { Triple(loadListings(), loadCategories(), loadPublishOptions()) }
            listings = result.first
            categories = result.second
            categoryOptions = result.third.categories
            governorateOptions = result.third.governorates
            districtOptions = result.third.districts
            subdistrictOptions = result.third.subdistricts
            cityOptions = result.third.cities
        } catch (e: Exception) {
            error = e.message ?: "تعذّر الاتصال بالخدمة"
        }
        loading = false
    }

    val shown = listings.filter {
        (search.isBlank() || it.title.contains(search, true) || it.description.contains(search, true) || it.location.contains(search, true)) &&
        (category.isBlank() || it.category == category)
    }

    Scaffold(
        containerColor = Page,
        bottomBar = {
            NavigationBar(containerColor = Color.White) {
                NavigationBarItem(tab == 0, { tab = 0; selected = null }, icon = { Icon(Icons.Default.Home, null) }, label = { Text("الرئيسية") })
                NavigationBarItem(tab == 1, { tab = 1; selected = null }, icon = { Icon(Icons.Default.Home, null) }, label = { Text("السوق") })
                NavigationBarItem(tab == 2, { tab = 2; selected = null }, icon = { Icon(Icons.Default.Add, null) }, label = { Text("انشر") })
                NavigationBarItem(tab == 3, { tab = 3; selected = null }, icon = { Icon(Icons.Default.Person, null) }, label = { Text("حسابي") })
                NavigationBarItem(tab == 4, { tab = 4; selected = null }, icon = { Icon(Icons.Default.FavoriteBorder, null) }, label = { Text("المفضلة") })
                NavigationBarItem(tab == 5, { tab = 5; selected = null }, icon = { Icon(Icons.Default.Person, null) }, label = { Text("إعلاناتي") })
            }
        }
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            Row(
                Modifier.fillMaxWidth().background(Emerald).padding(horizontal = 18.dp, vertical = 17.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("وين ", color = Color.White, fontSize = 27.sp, fontWeight = FontWeight.ExtraBold)
                        Text("أرخص؟", color = Gold, fontSize = 27.sp, fontWeight = FontWeight.ExtraBold)
                    }
                    Text("سوقك السوري… كل شيء بمكان واحد", color = Color.White.copy(alpha = .8f), fontSize = 11.sp)
                }
                Spacer(Modifier.weight(1f))
                Surface(color = Color.White.copy(alpha = .12f), shape = RoundedCornerShape(50)) {
                    Text("سوريا", color = Color.White, modifier = Modifier.padding(horizontal = 13.dp, vertical = 7.dp), fontSize = 12.sp)
                }
            }

            when {
                selected != null -> ListingDetails(selected!!, onBack = { selected = null })
                tab == 0 || tab == 1 -> {
                    Column(Modifier.padding(horizontal = 16.dp).padding(top = 16.dp, bottom = 8.dp)) {
                        Text(if (tab == 0) "اكتشف أفضل العروض" else "تصفّح الإعلانات", color = Emerald, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
                        Text("ابحث وقارن واعثر على ما تحتاجه", color = Color.Gray, fontSize = 13.sp, modifier = Modifier.padding(top = 3.dp, bottom = 12.dp))
                        OutlinedTextField(
                            value = search, onValueChange = { search = it }, modifier = Modifier.fillMaxWidth(),
                            singleLine = true, shape = RoundedCornerShape(15.dp),
                            placeholder = { Text("شو عم تدوّر؟") }, leadingIcon = { Icon(Icons.Default.Search, null) }
                        )
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 10.dp)) {
                            item { FilterChip(selected = category.isBlank(), onClick = { category = "" }, label = { Text("الكل") }) }
                            items(categories) { name -> FilterChip(selected = category == name, onClick = { category = if (category == name) "" else name }, label = { Text(name) }) }
                        }
                    }
                    when {
                        loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Gold) }
                        error.isNotBlank() -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(24.dp)) {
                                Text("ما قدرنا نحمّل الإعلانات", color = Emerald, fontWeight = FontWeight.Bold)
                                Text(error, color = Color.Gray, fontSize = 12.sp)
                                Button(onClick = { refresh++ }, modifier = Modifier.padding(top = 12.dp)) { Text("إعادة المحاولة") }
                            }
                        }
                        else -> LazyColumn(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(11.dp)) {
                            item { Text("أحدث الإعلانات  ·  ${shown.size}", color = Emerald, fontWeight = FontWeight.Bold, fontSize = 17.sp) }
                            if (shown.isEmpty()) item { EmptyState("ما في إعلانات مطابقة حالياً", "جرّب تغيير البحث أو التصنيف.") }
                            items(shown, key = { it.id }) { listing -> ListingCard(listing, favoriteIds.contains(listing.id), onFavorite = {
                                if (session != null && !favoriteBusy) scope.launch {
                                    favoriteBusy = true
                                    try {
                                        val wasFavorite = favoriteIds.contains(listing.id)
                                        withContext(Dispatchers.IO) { if (wasFavorite) removeFavorite(session!!, listing.id) else addFavorite(session!!, listing.id) }
                                        favoriteIds = if (wasFavorite) favoriteIds - listing.id else favoriteIds + listing.id
                                    } catch (_: Exception) { } finally { favoriteBusy = false }
                                }
                            }) { selected = listing } }
                        }
                    }
                }
                tab == 2 -> PublishListingScreen(session, categoryOptions, governorateOptions, districtOptions, subdistrictOptions, cityOptions, myListingsBusy, onPublish = { values, imageUris ->
                    if (session != null && !myListingsBusy) scope.launch {
                        myListingsBusy = true; myListingsError = ""
                        try {
                            withContext(Dispatchers.IO) { publishListing(session!!, values, imageUris, context) }
                            myListings = withContext(Dispatchers.IO) { loadMyListings(session!!) }
                            refresh++
                            tab = 5
                        } catch (e: Exception) { myListingsError = e.message ?: "تعذّر نشر الإعلان" }
                        myListingsBusy = false
                    }
                })
                tab == 4 -> FavoritesScreen(listings.filter { favoriteIds.contains(it.id) }, session != null, onOpen = { selected = it }, onRemove = { id ->
                    if (session != null && !favoriteBusy) scope.launch { favoriteBusy = true; try { withContext(Dispatchers.IO) { removeFavorite(session!!, id) }; favoriteIds = favoriteIds - id } catch (_: Exception) { } finally { favoriteBusy = false } }
                })
                tab == 5 && editingListing != null -> EditListingScreen(editingListing!!, myListingsBusy, onCancel = { editingListing = null }, onSave = { updated ->
                    if (session != null && !myListingsBusy) scope.launch { myListingsBusy = true; myListingsError = ""; try { withContext(Dispatchers.IO) { updateMyListing(session!!, updated) }; myListings = myListings.map { if (it.id == updated.id) updated else it }; listings = listings.map { if (it.id == updated.id) updated else it }; editingListing = null } catch (e: Exception) { myListingsError = e.message ?: "تعذّر حفظ التعديلات" }; myListingsBusy = false }
                })
                tab == 5 -> MyListingsScreen(myListings, session != null, myListingsBusy, myListingsError, onRefresh = {
                    if (session != null && !myListingsBusy) scope.launch { myListingsBusy = true; myListingsError = ""; try { myListings = withContext(Dispatchers.IO) { loadMyListings(session!!) } } catch (e: Exception) { myListingsError = e.message ?: "تعذّر تحميل إعلاناتك" }; myListingsBusy = false }
                }, onDelete = { listing ->
                    if (session != null && !myListingsBusy) scope.launch { myListingsBusy = true; try { withContext(Dispatchers.IO) { deleteMyListing(session!!, listing.id) }; myListings = myListings.filterNot { it.id == listing.id }; listings = listings.filterNot { it.id == listing.id } } catch (e: Exception) { myListingsError = e.message ?: "تعذّر حذف الإعلان" }; myListingsBusy = false }
                }, onOpen = { selected = it }, onEdit = { editingListing = it })
                else -> AccountScreen(session = session, onSession = { session = it }, onSignOut = { clearSession(context); session = null; favoriteIds = emptySet(); myListings = emptyList(); editingListing = null })
            }
        }
    }
}





@Composable
private fun PublishListingScreen(
    session: AuthSession?,
    categories: List<SelectOption>,
    governorates: List<SelectOption>,
    districts: List<SelectOption>,
    subdistricts: List<SelectOption>,
    cities: List<SelectOption>,
    busy: Boolean,
    onPublish: (JSONObject, List<Uri>) -> Unit
) {
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var price by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var whatsapp by remember { mutableStateOf("") }
    var currency by remember { mutableStateOf("SYP") }
    var priceType by remember { mutableStateOf("fixed") }
    var category by remember { mutableStateOf<SelectOption?>(null) }
    var subcategory by remember { mutableStateOf<SelectOption?>(null) }
    var governorate by remember { mutableStateOf<SelectOption?>(null) }
    var district by remember { mutableStateOf<SelectOption?>(null) }
    var subdistrict by remember { mutableStateOf<SelectOption?>(null) }
    var city by remember { mutableStateOf<SelectOption?>(null) }
    var categoryExpanded by remember { mutableStateOf(false) }
    var subcategoryExpanded by remember { mutableStateOf(false) }
    var governorateExpanded by remember { mutableStateOf(false) }
    var districtExpanded by remember { mutableStateOf(false) }
    var subdistrictExpanded by remember { mutableStateOf(false) }
    var cityExpanded by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var selectedImages by remember { mutableStateOf<List<Uri>>(emptyList()) }
    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { uris -> selectedImages = (selectedImages + uris).distinct().take(8) }
    if (session == null) {
        EmptyState("سجّل الدخول لنشر إعلان", "استخدم حسابك نفسه الموجود على موقع وين أرخص؟")
        return
    }
    Column(Modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 14.dp)) {
        Text("انشر إعلانك", color = Emerald, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
        Text("سيظهر إعلانك بعد مراجعته، على الموقع والتطبيق معاً.", color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(vertical = 7.dp))
        LazyColumn(verticalArrangement = Arrangement.spacedBy(9.dp), contentPadding = PaddingValues(bottom = 22.dp)) {
            item {
                OutlinedTextField(title, { title = it }, label = { Text("عنوان الإعلان *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(description, { description = it }, label = { Text("وصف الإعلان") }, minLines = 3, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
            }
            item {
                Box {
                    OutlinedTextField(category?.name ?: "", {}, readOnly = true, label = { Text("التصنيف *") }, placeholder = { Text("اختر التصنيف") }, modifier = Modifier.fillMaxWidth().clickable { categoryExpanded = true })
                    DropdownMenu(expanded = categoryExpanded, onDismissRequest = { categoryExpanded = false }) {
                        categories.forEach { option -> DropdownMenuItem(text = { Text(option.name) }, onClick = { category = option; subcategory = null; categoryExpanded = false }) }
                    }
                }
                val matchingSubcategories = categories.filter { it.parentId == category?.id }
                Box(Modifier.padding(top = 8.dp)) {
                    OutlinedTextField(subcategory?.name ?: "", {}, readOnly = true, enabled = category != null && matchingSubcategories.isNotEmpty(), label = { Text("التصنيف الفرعي (اختياري)") }, placeholder = { Text("اختر تصنيفاً فرعياً") }, modifier = Modifier.fillMaxWidth().clickable { subcategoryExpanded = true })
                    DropdownMenu(expanded = subcategoryExpanded, onDismissRequest = { subcategoryExpanded = false }) {
                        matchingSubcategories.forEach { option -> DropdownMenuItem(text = { Text(option.name) }, onClick = { subcategory = option; subcategoryExpanded = false }) }
                    }
                }
                Box(Modifier.padding(top = 8.dp)) {
                    OutlinedTextField(governorate?.name ?: "", {}, readOnly = true, label = { Text("المحافظة *") }, placeholder = { Text("اختر المحافظة") }, modifier = Modifier.fillMaxWidth().clickable { governorateExpanded = true })
                    DropdownMenu(expanded = governorateExpanded, onDismissRequest = { governorateExpanded = false }) {
                        governorates.forEach { option -> DropdownMenuItem(text = { Text(option.name) }, onClick = { governorate = option; district = null; subdistrict = null; city = null; governorateExpanded = false }) }
                    }
                }
                val matchingDistricts = districts.filter { it.parentId == governorate?.id }
                val matchingCities = cities.filter { it.parentId == governorate?.id }
                Box(Modifier.padding(top = 8.dp)) {
                    OutlinedTextField(district?.name ?: "", {}, readOnly = true, enabled = governorate != null && matchingDistricts.isNotEmpty(), label = { Text("المنطقة / القضاء") }, placeholder = { Text("اختر المنطقة") }, modifier = Modifier.fillMaxWidth().clickable { districtExpanded = true })
                    DropdownMenu(expanded = districtExpanded, onDismissRequest = { districtExpanded = false }) {
                        matchingDistricts.forEach { option -> DropdownMenuItem(text = { Text(option.name) }, onClick = { district = option; subdistrict = null; districtExpanded = false }) }
                    }
                }
                Box(Modifier.padding(top = 8.dp)) {
                    val matchingSubdistricts = subdistricts.filter { it.parentId == district?.id }
                    OutlinedTextField(subdistrict?.name ?: "", {}, readOnly = true, enabled = district != null && matchingSubdistricts.isNotEmpty(), label = { Text("الناحية") }, placeholder = { Text("اختر الناحية") }, modifier = Modifier.fillMaxWidth().clickable { subdistrictExpanded = true })
                    DropdownMenu(expanded = subdistrictExpanded, onDismissRequest = { subdistrictExpanded = false }) {
                        matchingSubdistricts.forEach { option -> DropdownMenuItem(text = { Text(option.name) }, onClick = { subdistrict = option; subdistrictExpanded = false }) }
                    }
                }
                Box(Modifier.padding(top = 8.dp)) {
                    OutlinedTextField(city?.name ?: "", {}, readOnly = true, enabled = governorate != null && matchingCities.isNotEmpty(), label = { Text("المدينة / البلدة") }, placeholder = { Text("اختر المدينة أو البلدة") }, modifier = Modifier.fillMaxWidth().clickable { cityExpanded = true })
                    DropdownMenu(expanded = cityExpanded, onDismissRequest = { cityExpanded = false }) {
                        matchingCities.forEach { option -> DropdownMenuItem(text = { Text(option.name) }, onClick = { city = option; cityExpanded = false }) }
                    }
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(price, { price = it }, label = { Text("السعر") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f), enabled = priceType == "fixed")
                    var currencyExpanded by remember { mutableStateOf(false) }
                    Box {
                        OutlinedButton(onClick = { currencyExpanded = true }, modifier = Modifier.padding(top = 7.dp)) { Text(currency) }
                        DropdownMenu(expanded = currencyExpanded, onDismissRequest = { currencyExpanded = false }) {
                            listOf("SYP", "USD", "EUR", "TRY").forEach { code -> DropdownMenuItem(text = { Text(code) }, onClick = { currency = code; currencyExpanded = false }) }
                        }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(selected = priceType == "fixed", onClick = { priceType = "fixed" })
                    Text("سعر محدد")
                    RadioButton(selected = priceType == "on_request", onClick = { priceType = "on_request"; price = "" })
                    Text("السعر عند التواصل")
                }
                OutlinedTextField(phone, { phone = it }, label = { Text("رقم الهاتف للتواصل *") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(whatsapp, { whatsapp = it }, label = { Text("رقم واتساب (اختياري)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
            }
            item {
                OutlinedButton(onClick = { imagePicker.launch("image/*") }, modifier = Modifier.fillMaxWidth()) { Text("＋ اختيار الصور (" + selectedImages.size + "/8)") }
                if (selectedImages.isNotEmpty()) Text(selectedImages.joinToString("، ") { it.lastPathSegment?.takeLast(22) ?: "صورة" }, fontSize = 11.sp, color = Color.Gray, maxLines = 2)
                if (error.isNotBlank()) Text(error, color = Color(0xFFB3261E), fontSize = 12.sp)
                Button(
                    onClick = {
                        val parsed = price.replace(",", ".").toDoubleOrNull()
                        when {
                            title.isBlank() -> error = "اكتب عنوان الإعلان."
                            category == null -> error = "اختر تصنيف الإعلان."
                            governorate == null -> error = "اختر المحافظة."
                            phone.isBlank() -> error = "أدخل رقم هاتف للتواصل."
                            priceType == "fixed" && (parsed == null || parsed < 0.0) -> error = "أدخل سعراً صحيحاً أو اختر السعر عند التواصل."
                            else -> {
                                error = ""
                                onPublish(JSONObject()
                                    .put("title", title.trim())
                                    .put("description", description.trim())
                                    .put("category_id", category!!.id)
                                    .put("subcategory_id", subcategory?.id?.let { it } ?: JSONObject.NULL)
                                    .put("governorate_id", governorate!!.id)
                                    .put("district_id", district?.id?.let { it } ?: JSONObject.NULL)
                                    .put("subdistrict_id", subdistrict?.id?.let { it } ?: JSONObject.NULL)
                                    .put("city_id", city?.id?.let { it } ?: JSONObject.NULL)
                                    .put("price_type", priceType)
                                    .put("price", if (priceType == "fixed") parsed else JSONObject.NULL)
                                    .put("currency_code", currency)
                                    .put("contact_phone", phone.trim())
                                    .put("whatsapp", whatsapp.trim().ifBlank { phone.trim() })
                                    .put("show_phone", true), selectedImages)
                            }
                        }
                    },
                    enabled = !busy && categories.isNotEmpty() && governorates.isNotEmpty(),
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Emerald)
                ) {
                    if (busy) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    else Text("إرسال الإعلان للمراجعة")
                }
                if (categories.isEmpty() || governorates.isEmpty()) Text("تعذّر تحميل التصنيفات أو المحافظات. أعد تحميل التطبيق وحاول مجدداً.", color = Color(0xFFB3261E), fontSize = 12.sp)
            }
        }
    }
}

private data class PublishOptions(val categories: List<SelectOption>, val governorates: List<SelectOption>, val districts: List<SelectOption>, val subdistricts: List<SelectOption>, val cities: List<SelectOption>)

private fun loadPublishOptions(): PublishOptions {
    fun options(table: String, parentColumn: String? = null): List<SelectOption> {
        val fields = if (parentColumn == null) "id,name" else "id,name,$parentColumn"
        val rows = request("$API/rest/v1/$table?select=$fields&is_active=eq.true&order=sort_order.asc&limit=1500")
        return (0 until rows.length()).map { index ->
            val row = rows.getJSONObject(index)
            SelectOption(row.optString("id"), row.optString("name"), if (parentColumn == null || row.isNull(parentColumn)) null else row.optString(parentColumn))
        }.filter { it.id.isNotBlank() && it.name.isNotBlank() }
    }
    return PublishOptions(
        categories = options("categories", "parent_id").filter { option -> option.parentId == null },
        governorates = options("governorates"),
        districts = options("districts", "governorate_id"),
        subdistricts = options("subdistricts", "district_id"),
        cities = options("cities", "governorate_id")
    )
}

private fun publishListing(session: AuthSession, values: JSONObject, imageUris: List<Uri>, context: Context) {
    val imageUrls = JSONArray()
    imageUris.take(8).forEach { uri ->
        val mime = context.contentResolver.getType(uri)?.lowercase().orEmpty()
        val ext = when (mime) { "image/jpeg" -> "jpg"; "image/png" -> "png"; "image/webp" -> "webp"; else -> throw IllegalStateException("نوع الصورة غير مدعوم. استخدم JPG أو PNG أو WEBP.") }
        val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: throw IllegalStateException("تعذّرت قراءة إحدى الصور.")
        if (bytes.size > 5 * 1024 * 1024) throw IllegalStateException("حجم كل صورة يجب ألا يتجاوز 5 ميغابايت.")
        val objectName = session.userId + "/" + java.util.UUID.randomUUID().toString() + "." + ext
        val upload = Request.Builder().url("$API/storage/v1/object/listing-images/" + objectName).header("apikey", PUBLIC_KEY).header("Authorization", "Bearer " + session.accessToken).header("Content-Type", mime).header("x-upsert", "false").put(bytes.toRequestBody(mime.toMediaType())).build()
        http.newCall(upload).execute().use { response -> if (!response.isSuccessful) throw IllegalStateException("فشل رفع الصورة (" + response.code + ").") }
        imageUrls.put("$API/storage/v1/object/public/listing-images/" + objectName)
    }
    val body = JSONObject(values.toString()).put("user_id", session.userId).put("images", imageUrls).put("status", "pending")
    val builder = Request.Builder()
        .url("$API/rest/v1/listings")
        .header("apikey", PUBLIC_KEY)
        .header("Authorization", "Bearer " + session.accessToken)
        .header("Content-Type", "application/json")
        .header("Prefer", "return=minimal")
        .post(body.toString().toRequestBody("application/json".toMediaType()))
    http.newCall(builder.build()).execute().use { response ->
        val raw = response.body?.string().orEmpty()
        if (!response.isSuccessful) {
            val detail = try { JSONObject(raw).optString("message").ifBlank { JSONObject(raw).optString("details") } } catch (_: Exception) { "" }
            throw IllegalStateException(detail.ifBlank { "تعذّر إرسال الإعلان (" + response.code + ")." })
        }
    }
}

@Composable
private fun EditListingScreen(item: Listing, busy: Boolean, onCancel: () -> Unit, onSave: (Listing) -> Unit) {
    var title by remember(item.id) { mutableStateOf(item.title) }
    var description by remember(item.id) { mutableStateOf(item.description) }
    var price by remember(item.id) { mutableStateOf(item.price.takeWhile { it.isDigit() || it == '.' || it == ',' }) }
    var phone by remember(item.id) { mutableStateOf(item.phone) }
    var whatsapp by remember(item.id) { mutableStateOf(item.whatsapp) }
    var error by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        Text("تعديل الإعلان", color = Emerald, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
        Text("يمكنك تعديل بيانات الإعلان الأساسية. تغيير الصور والموقع سيكون في مرحلة لاحقة.", color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(vertical = 8.dp))
        OutlinedTextField(title, { title = it }, label = { Text("عنوان الإعلان") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(description, { description = it }, label = { Text("الوصف") }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), minLines = 3)
        OutlinedTextField(price, { price = it }, label = { Text("السعر") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        OutlinedTextField(phone, { phone = it }, label = { Text("رقم الهاتف") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        OutlinedTextField(whatsapp, { whatsapp = it }, label = { Text("رقم واتساب") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        if (error.isNotBlank()) Text(error, color = Color(0xFFB3261E), fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
        Row(Modifier.fillMaxWidth().padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(onClick = onCancel, enabled = !busy, modifier = Modifier.weight(1f)) { Text("إلغاء") }
            Button(onClick = {
                val parsed = price.replace(",", ".").toDoubleOrNull()
                if (title.isBlank()) error = "اكتب عنوان الإعلان."
                else if (price.isNotBlank() && (parsed == null || parsed < 0.0)) error = "أدخل سعراً صحيحاً."
                else { error = ""; onSave(item.copy(title = title.trim(), description = description.trim(), price = if (price.isBlank()) "السعر عند التواصل" else price + " " + item.currency, phone = phone.trim(), whatsapp = whatsapp.trim())) }
            }, enabled = !busy, modifier = Modifier.weight(1f), colors = ButtonDefaults.buttonColors(containerColor = Emerald)) {
                if (busy) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp), strokeWidth = 2.dp) else Text("حفظ التعديلات")
            }
        }
    }
}

@Composable
private fun MyListingsScreen(items: List<Listing>, signedIn: Boolean, busy: Boolean, error: String, onRefresh: () -> Unit, onDelete: (Listing) -> Unit, onOpen: (Listing) -> Unit, onEdit: (Listing) -> Unit) {
    var deleteTarget by remember { mutableStateOf<Listing?>(null) }
    LaunchedEffect(signedIn) { if (signedIn) onRefresh() }
    Column(Modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 18.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text("إعلاناتي", color = Emerald, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
            IconButton(onClick = onRefresh, enabled = !busy) { Icon(Icons.Default.Home, contentDescription = "تحديث") }
        }
        if (!signedIn) EmptyState("سجّل الدخول أولاً", "يمكنك متابعة إعلاناتك وإدارتها من حسابك.")
        else if (busy && items.isEmpty()) Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Gold) }
        else if (error.isNotBlank() && items.isEmpty()) {
            EmptyState("تعذّر تحميل إعلاناتك", error)
            TextButton(onClick = onRefresh) { Text("إعادة المحاولة") }
        } else if (items.isEmpty()) EmptyState("لم تنشر أي إعلان بعد", "عندما تنشر إعلاناً سيظهر هنا مع حالة المراجعة.")
        else LazyColumn(contentPadding = PaddingValues(top = 8.dp, bottom = 20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(items, key = { it.id }) { listing ->
                Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
                    Column(Modifier.padding(12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.weight(1f)) { ListingCard(listing, onClick = { onOpen(listing) }) }
                            Text(when(listing.status) { "active" -> "منشور"; "pending" -> "قيد المراجعة"; "rejected" -> "مرفوض"; "sold" -> "مباع"; "archived" -> "مؤرشف"; else -> listing.status }, color = if (listing.status == "active") Emerald else Gold, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                            TextButton(onClick = { onOpen(listing) }) { Text("عرض") }
                            TextButton(onClick = { onEdit(listing) }, enabled = !busy) { Text("تعديل") }
                            TextButton(onClick = { deleteTarget = listing }, enabled = !busy) { Text("حذف", color = Color(0xFFB3261E)) }
                        }
                    }
                }
            }
        }
        if (error.isNotBlank() && items.isNotEmpty()) Text(error, color = Color(0xFFB3261E), fontSize = 12.sp)
    }
    if (deleteTarget != null) AlertDialog(onDismissRequest = { deleteTarget = null }, title = { Text("حذف الإعلان؟") }, text = { Text("سيُحذف الإعلان من الموقع والتطبيق، ولا يمكن التراجع عن ذلك.") }, confirmButton = { TextButton(onClick = { val target = deleteTarget!!; deleteTarget = null; onDelete(target) }) { Text("حذف", color = Color(0xFFB3261E)) } }, dismissButton = { TextButton(onClick = { deleteTarget = null }) { Text("إلغاء") } })
}

@Composable
private fun FavoritesScreen(items: List<Listing>, signedIn: Boolean, onOpen: (Listing) -> Unit, onRemove: (String) -> Unit) {
    Column(Modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 18.dp)) {
        Text("إعلاناتك المفضّلة", color = Emerald, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
        if (!signedIn) {
            EmptyState("سجّل الدخول أولاً", "المفضّلة محفوظة في حسابك لتظهر على الموقع والتطبيق معاً.")
        } else if (items.isEmpty()) {
            EmptyState("قائمتك فارغة حالياً", "اضغط على القلب في الإعلان لإضافته إلى المفضّلة.")
        } else {
            LazyColumn(contentPadding = PaddingValues(top = 12.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(items, key = { it.id }) { listing ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.weight(1f)) { ListingCard(listing, isFavorite = true, onFavorite = { onRemove(listing.id) }) { onOpen(listing) } }
                    }
                }
            }
        }
    }
}

@Composable
private fun AccountScreen(session: AuthSession?, onSession: (AuthSession) -> Unit, onSignOut: () -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var fullName by remember { mutableStateOf("") }
    var createAccount by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().padding(22.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Text("حسابك في وين أرخص؟", color = Emerald, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
        if (session != null) {
            Text("تم تسجيل الدخول", color = Emerald, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 20.dp))
            Text(session.email, color = Color.Gray, modifier = Modifier.padding(8.dp))
            OutlinedButton(onClick = onSignOut) { Text("تسجيل الخروج") }
        } else {
            Text("استخدم حسابك نفسه على الموقع والتطبيق", color = Color.Gray, modifier = Modifier.padding(vertical = 10.dp))
            if (createAccount) OutlinedTextField(value = fullName, onValueChange = { fullName = it }, label = { Text("الاسم الكامل") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("البريد الإلكتروني") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
            OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("كلمة المرور") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
            Button(enabled = !busy && email.contains("@") && password.length >= 6 && (!createAccount || fullName.isNotBlank()), onClick = {
                busy = true; message = ""
                scope.launch {
                    try {
                        val result = withContext(Dispatchers.IO) { authenticate(email.trim(), password, createAccount, fullName.trim()) }
                        val ctx = appContext ?: throw IllegalStateException("تعذّر الوصول إلى تخزين الجلسة.")
                        saveSession(ctx, result)
                        onSession(result)
                        message = if (createAccount) "تم إنشاء الحساب. إذا كان تأكيد البريد مفعّلاً، أكّد بريدك ثم سجّل الدخول." else "تم تسجيل الدخول بنجاح."
                    } catch (e: Exception) { message = e.message ?: "تعذّر تسجيل الدخول." }
                    busy = false
                }
            }, modifier = Modifier.fillMaxWidth().padding(top = 14.dp), colors = ButtonDefaults.buttonColors(containerColor = Emerald)) {
                if (busy) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp), strokeWidth = 2.dp) else Text(if (createAccount) "إنشاء حساب" else "تسجيل الدخول")
            }
            TextButton(onClick = { createAccount = !createAccount; message = "" }) { Text(if (createAccount) "لديك حساب؟ سجّل الدخول" else "ليس لديك حساب؟ أنشئ حساباً") }
            if (message.isNotBlank()) Text(message, color = if (message.contains("نجاح") || message.contains("تم إنشاء")) Emerald else Color(0xFFB3261E), modifier = Modifier.padding(top = 8.dp))
        }
    }
}

private fun authenticate(email: String, password: String, signup: Boolean, fullName: String): AuthSession {
    val endpoint = if (signup) "$API/auth/v1/signup" else "$API/auth/v1/token?grant_type=password"
    val body = JSONObject().put("email", email).put("password", password)
    if (signup) body.put("data", JSONObject().put("full_name", fullName))
    val req = Request.Builder().url(endpoint).header("apikey", PUBLIC_KEY).header("Content-Type", "application/json").post(body.toString().toRequestBody("application/json".toMediaType())).build()
    http.newCall(req).execute().use { response ->
        val raw = response.body?.string().orEmpty()
        if (!response.isSuccessful) {
            val detail = try { JSONObject(raw).optString("msg").ifBlank { JSONObject(raw).optString("message") } } catch (_: Exception) { "" }
            throw IllegalStateException(detail.ifBlank { "تعذّر إتمام الطلب (" + response.code + ")." })
        }
        val obj = JSONObject(raw)
        val user = obj.optJSONObject("user") ?: throw IllegalStateException("تم إنشاء الحساب. تحقق من بريدك الإلكتروني ثم سجّل الدخول.")
        val access = obj.optString("access_token")
        if (access.isBlank()) throw IllegalStateException("لم تُرجع الخدمة جلسة دخول. قد يحتاج الحساب إلى تأكيد البريد.")
        return AuthSession(access, obj.optString("refresh_token"), user.optString("id"), email)
    }
}

private fun sessionKey(): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    val existing = store.getKey("wenarkhas_session_key", null) as? SecretKey
    if (existing != null) return existing
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    generator.init(KeyGenParameterSpec.Builder("wenarkhas_session_key", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build())
    return generator.generateKey()
}

private fun saveSession(context: Context, session: AuthSession) {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, sessionKey())
    val payload = JSONObject().put("access", session.accessToken).put("refresh", session.refreshToken).put("id", session.userId).put("email", session.email).toString().toByteArray(Charsets.UTF_8)
    val encrypted = cipher.doFinal(payload)
    context.getSharedPreferences("secure_session", Context.MODE_PRIVATE).edit().putString("iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP)).putString("data", Base64.encodeToString(encrypted, Base64.NO_WRAP)).apply()
}

private fun loadSession(context: Context): AuthSession? = try {
    val prefs = context.getSharedPreferences("secure_session", Context.MODE_PRIVATE)
    val iv = Base64.decode(prefs.getString("iv", null), Base64.NO_WRAP)
    val data = Base64.decode(prefs.getString("data", null), Base64.NO_WRAP)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, sessionKey(), javax.crypto.spec.GCMParameterSpec(128, iv))
    val obj = JSONObject(String(cipher.doFinal(data), Charsets.UTF_8))
    AuthSession(obj.getString("access"), obj.optString("refresh"), obj.getString("id"), obj.getString("email"))
} catch (_: Exception) { null }

private fun clearSession(context: Context) {
    context.getSharedPreferences("secure_session", Context.MODE_PRIVATE).edit().clear().apply()
}

@Composable
private fun ListingCard(item: Listing, isFavorite: Boolean = false, onFavorite: () -> Unit = {}, onClick: () -> Unit) {
    Card(onClick = onClick, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(17.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
        Row(Modifier.padding(11.dp), verticalAlignment = Alignment.CenterVertically) {
            if (item.image.isNotBlank()) {
                AsyncImage(model = item.image, contentDescription = item.title, modifier = Modifier.size(112.dp).background(Page, RoundedCornerShape(12.dp)))
            } else {
                Box(Modifier.size(112.dp).background(Page, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) { Icon(Icons.Default.Home, null, tint = Emerald.copy(alpha = .45f), modifier = Modifier.size(34.dp)) }
            }
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text(item.category.ifBlank { "إعلان" }, color = Gold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Text(item.title, color = Emerald, fontWeight = FontWeight.Bold, fontSize = 16.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp))
                Text(item.price, color = Emerald, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, modifier = Modifier.padding(top = 7.dp))
                if (item.location.isNotBlank()) Text("📍 ${item.location}", color = Color.Gray, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    IconButton(onClick = onFavorite, modifier = Modifier.size(34.dp)) { Icon(if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder, contentDescription = "إضافة إلى المفضلة", tint = if (isFavorite) Color(0xFFB3261E) else Emerald) }
                }
            }
        }
    }
}

@Composable
private fun ListingDetails(item: Listing, onBack: () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var activeImage by remember(item.id) { mutableStateOf(item.images.firstOrNull() ?: item.image) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(18.dp)) {
        item { Text("‹ رجوع للسوق", color = Emerald, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onBack() }.padding(bottom = 14.dp)) }
        item {
            if (activeImage.isNotBlank()) AsyncImage(model = activeImage, contentDescription = item.title, modifier = Modifier.fillMaxWidth().height(260.dp).background(Color.White, RoundedCornerShape(16.dp)))
            if (item.images.size > 1) LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 10.dp)) { items(item.images) { photo -> AsyncImage(model = photo, contentDescription = "صورة من الإعلان", modifier = Modifier.size(76.dp).background(Color.White, RoundedCornerShape(10.dp)).clickable { activeImage = photo }) } }
            Row(Modifier.fillMaxWidth().padding(top = 14.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(item.category, color = Gold, fontWeight = FontWeight.Bold)
                IconButton(onClick = { val send = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, "شاهد هذا الإعلان على وين أرخص؟\\n${item.title}\\n${item.price}") }; context.startActivity(Intent.createChooser(send, "مشاركة الإعلان")) }) { Icon(Icons.Default.Share, contentDescription = "مشاركة الإعلان", tint = Emerald) }
            }
            Text(item.title, color = Emerald, fontSize = 25.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 6.dp))
            Text(item.price, color = Emerald, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 12.dp))
            if (item.location.isNotBlank()) Text("📍 ${item.location}", color = Color.Gray, modifier = Modifier.padding(top = 8.dp))
            Text("تفاصيل الإعلان", color = Emerald, fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 22.dp))
            Text(item.description.ifBlank { "لم يضف البائع وصفاً لهذا الإعلان." }, color = Color.DarkGray, modifier = Modifier.padding(top = 7.dp))
            if (item.whatsapp.isNotBlank()) {
                Button(onClick = { openWhatsApp(item.whatsapp, item.title) }, modifier = Modifier.fillMaxWidth().padding(top = 22.dp), colors = ButtonDefaults.buttonColors(containerColor = Emerald)) { Text("تواصل مع البائع عبر واتساب") }
            } else if (item.phone.isNotBlank()) {
                OutlinedButton(onClick = { openDialer(item.phone) }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) { Text("اتصال بالبائع") }
            } else {
                Text("لم يضف البائع رقم تواصل.", color = Color.Gray, modifier = Modifier.padding(top = 18.dp))
            }
        }
    }
}

@Composable
private fun EmptyState(title: String, message: String) {
    Column(Modifier.fillMaxSize().padding(28.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Icon(Icons.Default.FavoriteBorder, null, tint = Gold, modifier = Modifier.size(42.dp))
        Text(title, color = Emerald, fontSize = 21.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 14.dp))
        Text(message, color = Color.Gray, modifier = Modifier.padding(top = 8.dp))
    }
}

private fun openWhatsApp(raw: String, title: String) {
    val digits = raw.filter { it.isDigit() }
    val message = URLEncoder.encode("مرحباً، أنا مهتم بإعلان: $title", StandardCharsets.UTF_8.toString())
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$digits?text=$message"))
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    appContext?.startActivity(intent)
}

private fun openDialer(phone: String) {
    appContext?.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phone")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

private var appContext: android.content.Context? = null


private fun authenticatedRequest(session: AuthSession, url: String, method: String, body: JSONObject? = null): String {
    val builder = Request.Builder().url(url).header("apikey", PUBLIC_KEY).header("Authorization", "Bearer " + session.accessToken)
    when (method) {
        "POST" -> builder.post((body ?: JSONObject()).toString().toRequestBody("application/json".toMediaType()))
        "DELETE" -> builder.delete()
        "PATCH" -> builder.patch((body ?: JSONObject()).toString().toRequestBody("application/json".toMediaType()))
        else -> builder.get()
    }
    http.newCall(builder.build()).execute().use { response ->
        val raw = response.body?.string().orEmpty()
        if (!response.isSuccessful) throw IllegalStateException("تعذّر تحديث المفضلة (" + response.code + ").")
        return raw
    }
}

private fun loadFavoriteIds(session: AuthSession): Set<String> {
    val raw = authenticatedRequest(session, "$API/rest/v1/favorites?select=listing_id&user_id=eq." + session.userId, "GET")
    val rows = JSONArray(raw)
    return (0 until rows.length()).map { rows.getJSONObject(it).optString("listing_id") }.toSet()
}

private fun addFavorite(session: AuthSession, listingId: String) {
    authenticatedRequest(session, "$API/rest/v1/favorites", "POST", JSONObject().put("user_id", session.userId).put("listing_id", listingId))
}

private fun removeFavorite(session: AuthSession, listingId: String) {
    authenticatedRequest(session, "$API/rest/v1/favorites?user_id=eq." + session.userId + "&listing_id=eq." + listingId, "DELETE")
}

private fun request(url: String): JSONArray {
    val req = Request.Builder().url(url).header("apikey", PUBLIC_KEY).header("Authorization", "Bearer $PUBLIC_KEY").build()
    http.newCall(req).execute().use { response ->
        if (!response.isSuccessful) throw IllegalStateException("HTTP ${response.code}")
        return JSONArray(response.body?.string() ?: "[]")
    }
}


private fun loadMyListings(session: AuthSession): List<Listing> {
    val rows = JSONArray(authenticatedRequest(session, "$API/rest/v1/listings?select=*&user_id=eq." + session.userId + "&order=created_at.desc&limit=100", "GET"))
    val categories = loadNameMap("categories")
    val governorates = loadNameMap("governorates")
    val districts = loadNameMap("districts")
    val cities = loadNameMap("cities")
    return (0 until rows.length()).map { i ->
        val row = rows.getJSONObject(i)
        val images = row.optJSONArray("images")?.let { arr -> (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() } }.orEmpty()
        val rawPrice = row.opt("price")?.toString()?.takeUnless { it == "null" || it.isBlank() }
        val currency = row.optString("currency_code", "SYP")
        Listing(row.optString("id"), row.optString("title"), row.optString("description"),
            if (row.optString("price_type") == "on_request" || rawPrice == null) "السعر عند التواصل" else rawPrice + " " + if (currency == "USD") "$" else "ل.س",
            listOf(governorates[row.optString("governorate_id")], districts[row.optString("district_id")].orEmpty().ifBlank { cities[row.optString("city_id")].orEmpty() }).filter { !it.isNullOrBlank() }.joinToString(" · "),
            categories[row.optString("category_id")].orEmpty(), images.firstOrNull().orEmpty(), images,
            row.optString("contact_phone"), row.optString("whatsapp"), currency, row.optString("status", "pending"))
    }
}


private fun updateMyListing(session: AuthSession, listing: Listing) {
    val old = JSONArray(authenticatedRequest(session, "$API/rest/v1/listings?id=eq." + listing.id + "&user_id=eq." + session.userId + "&select=price_type", "GET"))
    if (old.length() == 0) throw IllegalStateException("الإعلان غير موجود أو لا تملك صلاحية تعديله.")
    val priceText = listing.price.takeWhile { it.isDigit() || it == '.' || it == ',' }.replace(",", ".")
    val price = priceText.toDoubleOrNull()
    val body = JSONObject().put("title", listing.title).put("description", listing.description)
        .put("contact_phone", listing.phone).put("whatsapp", listing.whatsapp)
    if (price == null) { body.put("price", JSONObject.NULL).put("price_type", "on_request") }
    else { body.put("price", price).put("price_type", "fixed") }
    authenticatedRequest(session, "$API/rest/v1/listings?id=eq." + listing.id + "&user_id=eq." + session.userId, "PATCH", body)
}

private fun deleteMyListing(session: AuthSession, listingId: String) {
    authenticatedRequest(session, "$API/rest/v1/listings?id=eq." + listingId + "&user_id=eq." + session.userId, "DELETE")
}

private fun loadListings(): List<Listing> {
    val rows = request("$API/rest/v1/listings?select=*&status=eq.active&order=created_at.desc&limit=80")
    val categories = loadNameMap("categories")
    val governorates = loadNameMap("governorates")
    val districts = loadNameMap("districts")
    val cities = loadNameMap("cities")
    return (0 until rows.length()).map { index ->
        val row = rows.getJSONObject(index)
        val rawPrice = row.opt("price")?.toString()?.takeUnless { it == "null" || it.isBlank() }
        val currency = row.optString("currency_code", "SYP")
        val price = if (row.optString("price_type") == "on_request" || rawPrice == null) "السعر عند التواصل" else "$rawPrice ${if (currency == "USD") "$" else "ل.س"}"
        val imageArray = row.optJSONArray("images")
        val images = imageArray?.let { arr -> (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() && it != "null" } }.orEmpty()
        val image = images.firstOrNull().orEmpty()
        val gov = governorates[row.optString("governorate_id")].orEmpty()
        val district = districts[row.optString("district_id")].orEmpty()
        val city = cities[row.optString("city_id")].orEmpty()
        Listing(
            id = row.optString("id"), title = row.optString("title", "إعلان"),
            description = row.optString("description"), price = price,
            location = listOf(gov, district.ifBlank { city }).filter { it.isNotBlank() }.joinToString(" · "),
            category = categories[row.optString("category_id")].orEmpty(), image = image, images = images,
            phone = row.optString("contact_phone").takeUnless { it == "null" }.orEmpty(),
            whatsapp = row.optString("whatsapp").takeUnless { it == "null" }.orEmpty(),
            currency = currency
        )
    }
}

private fun loadNameMap(table: String): Map<String, String> {
    val rows = request("$API/rest/v1/$table?select=id,name&limit=500")
    return (0 until rows.length()).associate { i ->
        val row = rows.getJSONObject(i)
        row.optString("id") to row.optString("name")
    }
}

private fun loadCategories(): List<String> {
    val rows = request("$API/rest/v1/categories?select=name&is_active=eq.true&parent_id=is.null&order=sort_order.asc&limit=60")
    return (0 until rows.length()).map { rows.getJSONObject(it).optString("name") }.filter { it.isNotBlank() }
}
