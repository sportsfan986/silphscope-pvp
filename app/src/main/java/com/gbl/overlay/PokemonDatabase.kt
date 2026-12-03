package com.gbl.overlay

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.RectF
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.os.Process
import android.view.Gravity
import android.view.MotionEvent
import android.view.Surface
import android.view.WindowManager
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.lifecycleScope
import com.google.gson.Gson
import com.google.gson.JsonArray
import com.google.gson.JsonParser
import com.google.gson.reflect.TypeToken
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.coroutines.resume
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

import com.gbl.overlay.OverlayService.*
import com.gbl.overlay.OverlayService.Companion.activeTierLMax
import com.gbl.overlay.OverlayService.Companion.activeTierWMin
import com.gbl.overlay.OverlayService.Companion.ALL_SHIELD_PERMUTATIONS
import com.gbl.overlay.OverlayService.Companion.BASELINE_MOVE_BUFF_EFFECTS
import com.gbl.overlay.OverlayService.Companion.CACHED_ALL_POKEMON_META
import com.gbl.overlay.OverlayService.Companion.CANONICAL_MOVE_ID_MAP
import com.gbl.overlay.OverlayService.Companion.ChargedCycleSimResult
import com.gbl.overlay.OverlayService.Companion.COMMON_THIRD_CHARGED_MOVE
import com.gbl.overlay.OverlayService.Companion.CPM_TABLE
import com.gbl.overlay.OverlayService.Companion.DEFAULT_LIMITED_META_CATALOG
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_FAST_ENERGY
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_FAST_POWER
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_FAST_TURNS
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_FAST_TYPE
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_MOVE_BUFF_TABLE
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_MOVE_DATABASE
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_MOVE_ID_TO_NAME
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_POKEMON_DATABASE
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_SHADOW_ELIGIBLE_KEYS
import com.gbl.overlay.OverlayService.Companion.FALLBACK_SPECIES_CHARGED_POOL
import com.gbl.overlay.OverlayService.Companion.FALLBACK_SPECIES_FAST_POOL
import com.gbl.overlay.OverlayService.Companion.FAST_MOVE_ENERGY
import com.gbl.overlay.OverlayService.Companion.FAST_MOVE_TURNS
import com.gbl.overlay.OverlayService.Companion.fastMovePowerMapStatic
import com.gbl.overlay.OverlayService.Companion.fastMoveTypeMapStatic
import com.gbl.overlay.OverlayService.Companion.FormResolver
import com.gbl.overlay.OverlayService.Companion.getEnabledGblLeaguesStatic
import com.gbl.overlay.OverlayService.Companion.getEnabledShow6LeaguesStatic
import com.gbl.overlay.OverlayService.Companion.getLeagueCpCapStatic
import com.gbl.overlay.OverlayService.Companion.LimitedMetaFormat
import com.gbl.overlay.OverlayService.Companion.LIVE_RANKINGS_MAP
import com.gbl.overlay.OverlayService.Companion.MOVE_DATABASE
import com.gbl.overlay.OverlayService.Companion.MOVE_ENERGY_COST
import com.gbl.overlay.OverlayService.Companion.MoveBuffEffect
import com.gbl.overlay.OverlayService.Companion.MoveStats
import com.gbl.overlay.OverlayService.Companion.MoveUsage
import com.gbl.overlay.OverlayService.Companion.normalizeLeagueKeyStatic
import com.gbl.overlay.OverlayService.Companion.POKEMON_META_DATABASE
import com.gbl.overlay.OverlayService.Companion.PokemonAutocompleteSuggestion
import com.gbl.overlay.OverlayService.Companion.PokemonMeta
import com.gbl.overlay.OverlayService.Companion.PokemonRankingEntry
import com.gbl.overlay.OverlayService.Companion.RankingMoves
import com.gbl.overlay.OverlayService.Companion.RECOMMENDED_CHARGED_MOVES
import com.gbl.overlay.OverlayService.Companion.REQUIRED_LEAGUE_KEYS
import com.gbl.overlay.OverlayService.Companion.RESOLVED_SPECIES_CACHE
import com.gbl.overlay.OverlayService.Companion.SPECIES_CHARGED_MOVES_POOL
import com.gbl.overlay.OverlayService.Companion.SPECIES_FAST_MOVES_POOL
import com.gbl.overlay.OverlayService.Companion.SPECIES_LEGACY_SPECIAL_MOVES
import com.gbl.overlay.OverlayService.Companion.STATIC_MOVE_DATABASE_LOOKUP
import com.gbl.overlay.OverlayService.Companion.STATIC_MOVE_ENERGY_LOOKUP
import com.gbl.overlay.OverlayService.Companion.SUPER_MEGA_PLUS_MOVES
import com.gbl.overlay.OverlayService.Companion.DYNAMIC_SUPER_MEGA_PLUS_MOVES
import com.gbl.overlay.OverlayService.Companion.resolveMegaPlusMoveStatic
import com.gbl.overlay.OverlayService.Companion.TOP_30_RANKED_POOL_CACHE
import com.gbl.overlay.OverlayService.Companion.TOP_META_POOL_CACHE

// =============================================================================
// PokemonDatabase.kt - Static & Dynamic Species/Move Databases, Gamemaster &
// Rankings Parsers, and Turn-by-Turn 1v1/2v2 PvPoke Combat Math Simulator
// =============================================================================

internal object PokemonStaticData {
    // Compiled baseline of released Shadow Pokémon from PvPoke gamemaster.json (extended OTA by OverlayService.DYNAMIC_SHADOW_ELIGIBLE_KEYS)
    val STATIC_RELEASED_SHADOW_KEYS: Set<String> = setOf(
        "abomasnow", "abra", "absol", "accelgor", "aerodactyl", "aggron", "aipom", "alakazam", "altaria", "amaura",
        "ambipom", "amoonguss", "ampharos", "annihilape", "anorith", "araquanid", "arbok", "arcanine", "archen", "archeops",
        "armaldo", "aron", "articuno", "aurorus", "axew", "bagon", "baltoy", "banette", "barboach", "bastiodon",
        "bayleef", "beedrill", "beldum", "bellossom", "bellsprout", "bewear", "bibarel", "bidoof", "blastoise", "blaziken",
        "blitzle", "boldore", "braixen", "bulbasaur", "bunnelby", "butterfree", "cacnea", "cacturne", "camerupt", "carracosta",
        "carvanha", "caterpie", "chandelure", "charizard", "charjabug", "charmander", "charmeleon", "chesnaught", "chespin", "chikorita",
        "chimchar", "claydol", "cloyster", "cofagrigus", "combusken", "conkeldurr", "corphish", "corviknight", "corvisquire", "cradily",
        "cranidos", "crawdaunt", "cresselia", "croagunk", "crobat", "croconaw", "crustle", "cubone", "cyndaquil", "darkrai",
        "darmanitan (standard)", "darmanitan_standard", "darumaka", "deino", "delibird", "delphox", "dewgong", "dewott", "dewpider", "dialga",
        "diggersby", "diglett", "diglett (alolan)", "diglett_alolan", "donphan", "dragonair", "dragonite", "drapion", "dratini", "drifblim",
        "drifloon", "drilbur", "drowzee", "ducklett", "dugtrio", "dugtrio (alolan)", "dugtrio_alolan", "duosion", "dusclops", "dusknoir",
        "duskull", "dwebble", "ekans", "electabuzz", "electivire", "electrike", "electrode", "emboar", "empoleon", "entei",
        "escavalier", "excadrill", "exeggcute", "exeggutor", "exeggutor (alolan)", "exeggutor_alolan", "exploud", "feebas", "fennekin", "feraligatr",
        "ferroseed", "ferrothorn", "flaaffy", "fletchinder", "fletchling", "flygon", "fomantis", "foongus", "forretress", "fraxure",
        "froakie", "frogadier", "froslass", "gabite", "gallade", "galvantula", "garbodor", "garchomp", "gardevoir", "gastly",
        "gengar", "geodude", "geodude (alolan)", "geodude_alolan", "gible", "gigalith", "girafarig", "giratina (altered)", "giratina_altered", "glalie",
        "glameow", "gligar", "gliscor", "gloom", "golbat", "golduck", "golem", "golem (alolan)", "golem_alolan", "golett",
        "golisopod", "golurk", "gothita", "gothitelle", "gothorita", "granbull", "graveler", "graveler (alolan)", "graveler_alolan", "greninja",
        "grimer", "grimer (alolan)", "grimer_alolan", "grotle", "groudon", "grovyle", "growlithe", "grubbin", "grumpig", "gurdurr",
        "gyarados", "hariyama", "haunter", "haxorus", "heatran", "heliolisk", "helioptile", "hippopotas", "hippowdon", "hitmonchan",
        "hitmonlee", "hitmontop", "ho-oh", "ho_oh", "honchkrow", "hoothoot", "hoppip", "horsea", "houndoom", "houndour",
        "hydreigon", "hypno", "infernape", "inkay", "ivysaur", "joltik", "jumpluff", "kabuto", "kabutops", "kadabra",
        "kakuna", "karrablast", "kingdra", "kingler", "kirlia", "koffing", "krabby", "kyogre", "lairon", "lampent",
        "landorus (incarnate)", "landorus_incarnate", "lapras", "larvitar", "latias", "latios", "ledian", "ledyba", "liepard", "lileep",
        "linoone (galarian)", "linoone_galarian", "litwick", "loudred", "lugia", "lurantis", "luxio", "luxray", "machamp", "machoke",
        "machop", "magikarp", "magmar", "magmortar", "magnemite", "magneton", "magnezone", "makuhita", "malamar", "mamoswine",
        "manectric", "mankey", "mareep", "marowak", "marowak (alolan)", "marowak_alolan", "marshtomp", "mawile", "meganium", "meowth",
        "metagross", "metang", "metapod", "mewtwo", "mightyena", "milotic", "misdreavus", "mismagius", "moltres", "monferno",
        "mudkip", "muk", "muk (alolan)", "muk_alolan", "murkrow", "natu", "nidoking", "nidoqueen", "nidoran female", "nidoran male",
        "nidoran_female", "nidoran_male", "nidorina", "nidorino", "ninetales", "ninetales (alolan)", "ninetales_alolan", "noctowl", "noibat", "noivern",
        "nosepass", "numel", "nuzleaf", "obstagoon", "oddish", "omanyte", "omastar", "onix", "oshawott", "palkia",
        "palossand", "pancham", "pangoro", "patrat", "persian", "phanpy", "phantump", "pidgeot", "pidgeotto", "pidgey",
        "pidove", "pignite", "pikipek", "piloswine", "pineco", "pinsir", "piplup", "politoed", "poliwag", "poliwhirl",
        "poliwrath", "ponyta", "poochyena", "porygon", "porygon-z", "porygon2", "porygon_z", "primeape", "prinplup", "probopass",
        "psyduck", "pupitar", "purrloin", "purugly", "quagsire", "quilava", "quilladin", "qwilfish", "raikou", "ralts",
        "rampardos", "rapidash", "raticate", "raticate (alolan)", "raticate_alolan", "rattata", "rattata (alolan)", "rattata_alolan", "regice", "regigigas",
        "regirock", "registeel", "reshiram", "reuniclus", "rhydon", "rhyhorn", "rhyperior", "roggenrola", "rookidee", "sableye",
        "salamence", "samurott", "sandshrew", "sandshrew (alolan)", "sandshrew_alolan", "sandslash", "sandslash (alolan)", "sandslash_alolan", "sandygast", "sawk",
        "sceptile", "scizor", "scolipede", "scyther", "seadra", "sealeo", "seedot", "seel", "serperior", "servine",
        "sharpedo", "shelgon", "shellder", "shelmet", "shieldon", "shiftry", "shiinotic", "shinx", "shuckle", "shuppet",
        "skarmory", "skiploom", "skorupi", "skuntank", "slaking", "slakoth", "slowbro", "slowking", "slowpoke", "sneasel",
        "sneasel (hisuian)", "sneasel_hisuian", "sneasler", "snivy", "snorlax", "snorunt", "snover", "snubbull", "solosis", "spheal",
        "spoink", "squirtle", "stantler", "staraptor", "staravia", "starly", "starmie", "staryu", "steelix", "stufful",
        "stunky", "sudowoodo", "suicune", "swablu", "swampert", "swanna", "swellow", "swinub", "taillow", "talonflame",
        "tangela", "tangrowth", "teddiursa", "tentacool", "tentacruel", "tepig", "throh", "thundurus (incarnate)", "thundurus_incarnate", "timburr",
        "tirtouga", "torchic", "tornadus (incarnate)", "tornadus_incarnate", "torterra", "totodile", "toucannon", "toxicroak", "tranquill", "trapinch",
        "treecko", "trevenant", "trubbish", "trumbeak", "turtwig", "typhlosion", "tyranitar", "tyrantrum", "tyrunt", "unfezant",
        "ursaluna", "ursaring", "venipede", "venomoth", "venonat", "venusaur", "vibrava", "victreebel", "vigoroth", "vikavolt",
        "vileplume", "voltorb", "vulpix", "vulpix (alolan)", "vulpix_alolan", "wailmer", "wailord", "walrein", "wartortle", "watchog",
        "weavile", "weedle", "weepinbell", "weezing", "weezing (galarian)", "weezing_galarian", "whirlipede", "whiscash", "whismur", "wimpod",
        "wobbuffet", "wooper", "xatu", "yamask", "zapdos", "zebstrika", "zekrom", "zigzagoon (galarian)", "zigzagoon_galarian", "zubat",
        "zweilous"
    )

    // Default catalog aligned with live compiled PvPoke src/data/gamemaster.json formats
    val DEFAULT_LIMITED_META_CATALOG: List<LimitedMetaFormat> = listOf(
        // Forced Show 6 Battle Frontier Cups (ALL CAPS, dynamically matched via "Battle Frontier")
        LimitedMetaFormat("cauldron_2500", "BATTLE FRONTIER (CAULDRON)", "cauldron", 2500, "BATTLE FRONTIER (CAULDRON)", "battle_frontier", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/cauldron/overall/rankings-2500.json", "cauldron", 1793491200000L, true),
        LimitedMetaFormat("battlefrontiermaster_10000", "BATTLE FRONTIER (MASTER)", "battlefrontiermaster", 10000, "BATTLE FRONTIER (MASTER)", "battle_frontier", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/battlefrontiermaster/overall/rankings-10000.json", "master", 1793491200000L, true),
        LimitedMetaFormat("spectral_1500", "BATTLE FRONTIER (SPECTRAL)", "spectral", 1500, "BATTLE FRONTIER (SPECTRAL)", "battle_frontier", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/spectral/overall/rankings-1500.json", "spectral", 1793491200000L, false),
        // Optional Standard Open Leagues (User-selectable in Show 6 mode; forced as GREAT/ULTRA/MASTER LEAGUE in Blind 3 mode)
        LimitedMetaFormat("all_1500", "Great League", "all", 1500, "Great League", "standard_open", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/all/overall/rankings-1500.json", "great", 1793491200000L, false),
        LimitedMetaFormat("all_2500", "Ultra League", "all", 2500, "Ultra League", "standard_open", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/all/overall/rankings-2500.json", "ultra", 1793491200000L, false),
        LimitedMetaFormat("all_10000", "Master League", "all", 10000, "Master League", "standard_open", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/all/overall/rankings-10000.json", "master", 1793491200000L, false),
        // CURRENT (Live in PvPoke gamemaster.json["formats"])
        LimitedMetaFormat("mega_10000", "Mega Master League", "mega", 10000, "Mega Master League", "premier_mega", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/mega/overall/rankings-10000.json", "mega", 1793491200000L, true, requiresMega = true),
        LimitedMetaFormat("mega_1500", "Mega Great League", "mega", 1500, "Mega Great League", "premier_mega", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/mega/overall/rankings-1500.json", "megagreat", 1793491200000L, true, requiresMega = true),
        LimitedMetaFormat("mega_2500", "Mega Ultra League", "mega", 2500, "Mega Ultra League", "premier_mega", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/mega/overall/rankings-2500.json", "megaultra", 1793491200000L, true, requiresMega = true),
        LimitedMetaFormat("laic2027_1500", "LAIC 2027 Championship Series Cup", "laic2027", 1500, "LAIC 2027 Championship Series Cup", "battle_frontier", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/laic2027/overall/rankings-1500.json", "laic2027", 1793491200000L, true),
        LimitedMetaFormat("halloweenmega_1500", "Mega Halloween Cup", "halloweenmega", 1500, "Mega Halloween Cup", "gbl", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/halloweenmega/overall/rankings-1500.json", "halloweenmega", 1793491200000L, true),
        LimitedMetaFormat("fantasy_1500", "Fantasy Cup", "fantasy", 1500, "Fantasy Cup", "gbl", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/fantasy/overall/rankings-1500.json", "fantasy", 1793491200000L, false),
        LimitedMetaFormat("trail_1500", "Devon Trail Cup", "trail", 1500, "Devon Trail Cup", "battle_frontier", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/trail/overall/rankings-1500.json", "trail", 1793491200000L, false),
        LimitedMetaFormat("fable_1500", "Devon Fable Cup", "fable", 1500, "Devon Fable Cup", "battle_frontier", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/fable/overall/rankings-1500.json", "fable", 1793491200000L, false),
        LimitedMetaFormat("gymbreakers_1500", "Gymbreakers Invitational Season 7", "gymbreakers", 1500, "Gymbreakers Invitational Season 7", "battle_frontier", "CURRENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/gymbreakers/overall/rankings-1500.json", "gymbreakers", 1793491200000L, false),
        // RECENT (Within 4-week window by default)
        LimitedMetaFormat("colormega_1500", "Mega Color Cup", "colormega", 1500, "Mega Color Cup", "gbl", "RECENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/colormega/overall/rankings-1500.json", "colormega", System.currentTimeMillis() - 14L * 86400_000L, true),
        LimitedMetaFormat("halloween_1500", "Halloween Cup", "halloween", 1500, "Halloween Cup", "gbl", "RECENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/halloween/overall/rankings-1500.json", "halloween", System.currentTimeMillis() - 7L * 86400_000L, false),
        LimitedMetaFormat("sunshine_1500", "Sunshine Cup", "sunshine", 1500, "Sunshine Cup", "gbl", "RECENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/sunshine/overall/rankings-1500.json", "sunshine", System.currentTimeMillis() - 18L * 86400_000L, false),
        LimitedMetaFormat("little_500", "Little Cup", "little", 500, "Little Cup", "gbl", "RECENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/little/overall/rankings-500.json", "little", System.currentTimeMillis() - 12L * 86400_000L, false),
        LimitedMetaFormat("premier_10000", "Master League Premier", "premier", 10000, "Master League Premier", "premier_mega", "RECENT", "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/premier/overall/rankings-10000.json", "premier", System.currentTimeMillis() - 10L * 86400_000L, false)
    )

    val BASELINE_MOVE_BUFF_EFFECTS: Map<String, MoveBuffEffect> = mapOf(
        "acid armor" to MoveBuffEffect(0, 2, 0, 0, 1.0),
        "acid spray" to MoveBuffEffect(0, 0, 0, -2, 1.0),
        "acid spray+" to MoveBuffEffect(0, 0, 0, -2, 1.0),
        "aeroblast" to MoveBuffEffect(2, 0, 0, 0, 0.125),
        "air cutter" to MoveBuffEffect(1, 0, 0, 0, 0.125),
        "ancient power" to MoveBuffEffect(1, 1, 0, 0, 0.1),
        "aqua step" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "armor cannon" to MoveBuffEffect(0, -1, 0, 0, 1.0),
        "aura wheel" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "aurora beam" to MoveBuffEffect(0, 0, -1, 0, 0.1),
        "beak blast" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "blaze kick" to MoveBuffEffect(1, 0, 0, 0, 0.125),
        "bleakwind storm" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "brave bird" to MoveBuffEffect(0, -3, 0, 0, 1.0),
        "brave bird+" to MoveBuffEffect(0, -3, 0, 0, 1.0),
        "breaking swipe" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "brick break" to MoveBuffEffect(0, 0, 0, -1, 1.0),
        "brick break+" to MoveBuffEffect(0, 0, 0, -1, 1.0),
        "bubble beam" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "bug buzz" to MoveBuffEffect(0, 0, 0, -1, 0.3),
        "bulldoze" to MoveBuffEffect(0, 0, 0, -1, 1.0),
        "chilling water" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "clanging scales" to MoveBuffEffect(0, -1, 0, 0, 1.0),
        "close combat" to MoveBuffEffect(0, -2, 0, 0, 1.0),
        "crabhammer" to MoveBuffEffect(2, 0, 0, 0, 0.125),
        "cross poison" to MoveBuffEffect(2, 0, 0, 0, 0.125),
        "crunch" to MoveBuffEffect(0, 0, 0, -1, 0.2),
        "crush claw" to MoveBuffEffect(0, 0, 0, -1, 0.5),
        "defense curl" to MoveBuffEffect(0, 1, 0, 0, 1.0),
        "draco meteor" to MoveBuffEffect(-2, 0, 0, 0, 1.0),
        "dragon ascent" to MoveBuffEffect(0, -1, 0, 0, 1.0),
        "drain punch" to MoveBuffEffect(0, 1, 0, 0, 1.0),
        "draining kiss" to MoveBuffEffect(0, 1, 0, 0, 1.0),
        "drum beating" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "earth power" to MoveBuffEffect(0, 0, 0, -1, 0.1),
        "energy ball" to MoveBuffEffect(0, 0, 0, -1, 0.1),
        "feather dance" to MoveBuffEffect(0, 0, -2, 0, 1.0),
        "fell stinger" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "fell stinger+" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "flame charge" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "flash cannon" to MoveBuffEffect(0, 0, 0, -1, 0.1),
        "fleur cannon" to MoveBuffEffect(-2, 0, 0, 0, 1.0),
        "flower trick" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "focus blast" to MoveBuffEffect(0, 0, 0, -1, 0.1),
        "freeze shock" to MoveBuffEffect(0, 0, -1, 0, 0.3),
        "glaciate" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "glaive rush" to MoveBuffEffect(0, -1, 0, 0, 1.0),
        "headlong rush" to MoveBuffEffect(0, -1, 0, 0, 1.0),
        "high jump kick" to MoveBuffEffect(0, -4, 0, 0, 0.1),
        "ice burn" to MoveBuffEffect(0, 0, 0, -1, 0.3),
        "icy wind" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "iron defense" to MoveBuffEffect(0, 2, 0, 0, 1.0),
        "leaf storm" to MoveBuffEffect(-2, 0, 0, 0, 1.0),
        "leaf tornado" to MoveBuffEffect(0, 0, -2, 0, 0.5),
        "liquidation" to MoveBuffEffect(0, 0, 0, -1, 0.3),
        "liquidation+" to MoveBuffEffect(0, 0, 0, -1, 0.3),
        "lunge" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "luster purge" to MoveBuffEffect(0, 0, 0, -1, 0.5),
        "magma storm" to MoveBuffEffect(0, 0, 0, -1, 0.3),
        "make it rain" to MoveBuffEffect(-1, 0, 0, 0, 1.0),
        "memento" to MoveBuffEffect(0, 0, -2, 0, 1.0),
        "meteor beam" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "meteor mash" to MoveBuffEffect(1, 0, 0, 0, 0.2),
        "mind blown" to MoveBuffEffect(0, -4, 0, 0, 1.0),
        "mirror shot" to MoveBuffEffect(0, 0, -1, 0, 0.3),
        "mist ball" to MoveBuffEffect(0, 0, -1, 0, 0.5),
        "moonblast" to MoveBuffEffect(0, 0, -1, 0, 0.1),
        "moonblast+" to MoveBuffEffect(0, 0, -1, 0, 0.1),
        "muddy water" to MoveBuffEffect(0, 0, -1, 0, 0.3),
        "mystical fire" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "mystical fire+" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "mystical power" to MoveBuffEffect(1, 1, 0, 0, 1.0),
        "nature's madness" to MoveBuffEffect(0, 0, 0, -1, 1.0),
        "night slash" to MoveBuffEffect(1, 0, 0, 0, 0.125),
        "oblivion wing" to MoveBuffEffect(0, 1, 0, 0, 1.0),
        "obstruct" to MoveBuffEffect(0, 1, 0, -1, 1.0),
        "octazooka" to MoveBuffEffect(0, 0, -2, 0, 0.5),
        "ominous wind" to MoveBuffEffect(1, 1, 0, 0, 0.1),
        "ominous wind+" to MoveBuffEffect(1, 1, 0, 0, 0.1),
        "overheat" to MoveBuffEffect(-2, 0, 0, 0, 1.0),
        "parabolic charge" to MoveBuffEffect(0, 1, 0, 0, 1.0),
        "play rough" to MoveBuffEffect(0, 0, -1, 0, 0.1),
        "poison fang" to MoveBuffEffect(0, 0, 0, -1, 1.0),
        "power-up punch" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "psychic" to MoveBuffEffect(0, 0, 0, -1, 0.1),
        "psychic fangs" to MoveBuffEffect(0, 0, 0, -1, 1.0),
        "psycho boost" to MoveBuffEffect(-2, 0, 0, 0, 1.0),
        "rage fist" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "razor shell" to MoveBuffEffect(0, 0, 0, -1, 0.5),
        "rock tomb" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "sacred fire" to MoveBuffEffect(0, 0, -1, 0, 0.5),
        "sacred fire+" to MoveBuffEffect(0, 0, -1, 0, 0.5),
        "sacred fire++" to MoveBuffEffect(0, 0, -1, 0, 0.5),
        "sand tomb" to MoveBuffEffect(0, 0, 0, -1, 1.0),
        "sandsear storm" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "scald" to MoveBuffEffect(0, 0, -1, 0, 0.3),
        "scorching sands" to MoveBuffEffect(0, 0, -1, 0, 0.1),
        "seed flare" to MoveBuffEffect(0, 0, 0, -2, 0.4),
        "shadow ball" to MoveBuffEffect(0, 0, 0, -1, 0.1),
        "shadow bone" to MoveBuffEffect(0, 0, 0, -1, 0.2),
        "signal beam" to MoveBuffEffect(0, 0, -1, -1, 0.2),
        "silver wind" to MoveBuffEffect(1, 1, 0, 0, 0.1),
        "skull bash" to MoveBuffEffect(0, 1, 0, 0, 1.0),
        "snipe shot" to MoveBuffEffect(2, 0, 0, 0, 0.125),
        "spirit shackle" to MoveBuffEffect(0, 0, 0, -1, 0.33),
        "springtide storm" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "steel wing" to MoveBuffEffect(0, 1, 0, 0, 0.1),
        "superpower" to MoveBuffEffect(-1, -1, 0, 0, 1.0),
        "thunder cage" to MoveBuffEffect(0, 0, 0, -1, 1.0),
        "torch song" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "trailblaze" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "tri attack" to MoveBuffEffect(0, 0, -1, -1, 0.5),
        "triple axel" to MoveBuffEffect(1, 0, 0, 0, 1.0),
        "upper hand" to MoveBuffEffect(0, 0, 0, -1, 0.3),
        "v-create" to MoveBuffEffect(0, -3, 0, 0, 1.0),
        "volt tackle" to MoveBuffEffect(0, -1, 0, 0, 1.0),
        "volt tackle+" to MoveBuffEffect(0, -1, 0, 0, 1.0),
        "wild charge" to MoveBuffEffect(0, -2, 0, 0, 1.0),
        "wildbolt storm" to MoveBuffEffect(0, 0, -1, 0, 1.0),
        "wrap" to MoveBuffEffect(0, 0, 0, -1, 1.0),
        "zap cannon" to MoveBuffEffect(0, 0, -1, 0, 0.33),
        "zap cannon+" to MoveBuffEffect(0, 0, -1, 0, 1.0)
    )

    val SUPER_MEGA_PLUS_MOVES: Map<String, String> = mapOf(
        "beedrill_mega" to "Fell Stinger+",
        "beedrill (mega)" to "Fell Stinger+",
        "mega beedrill" to "Fell Stinger+",
        "raichu_mega_x" to "Volt Tackle+",
        "raichu (mega x)" to "Volt Tackle+",
        "mega raichu x" to "Volt Tackle+",
        "mega raichu (x)" to "Volt Tackle+",
        "raichu_mega_y" to "Zap Cannon+",
        "raichu (mega y)" to "Zap Cannon+",
        "mega raichu y" to "Zap Cannon+",
        "mega raichu (y)" to "Zap Cannon+",
        "victreebel_mega" to "Acid Spray+",
        "victreebel (mega)" to "Acid Spray+",
        "mega victreebel" to "Acid Spray+",
        "starmie_mega" to "Liquidation+",
        "starmie (mega)" to "Liquidation+",
        "mega starmie" to "Liquidation+",
        "dragonite_mega" to "Outrage+",
        "dragonite (mega)" to "Outrage+",
        "mega dragonite" to "Outrage+",
        "mewtwo_mega_x" to "Dynamic Punch+",
        "mewtwo (mega x)" to "Dynamic Punch+",
        "mega mewtwo x" to "Dynamic Punch+",
        "mega mewtwo (x)" to "Dynamic Punch+",
        "mewtwo_mega_y" to "Future Sight+",
        "mewtwo (mega y)" to "Future Sight+",
        "mega mewtwo y" to "Future Sight+",
        "mega mewtwo (y)" to "Future Sight+",
        "skarmory_mega" to "Drill Peck+",
        "skarmory (mega)" to "Drill Peck+",
        "mega skarmory" to "Drill Peck+",
        "houndoom_mega" to "Dark Pulse+",
        "houndoom (mega)" to "Dark Pulse+",
        "mega houndoom" to "Dark Pulse+",
        "sableye_mega" to "Night Shade+",
        "sableye (mega)" to "Night Shade+",
        "mega sableye" to "Night Shade+",
        "staraptor_mega" to "Brave Bird+",
        "staraptor (mega)" to "Brave Bird+",
        "mega staraptor" to "Brave Bird+",
        "chandelure_mega" to "Ominous Wind+",
        "chandelure (mega)" to "Ominous Wind+",
        "mega chandelure" to "Ominous Wind+",
        "chesnaught_mega" to "Seed Bomb+",
        "chesnaught (mega)" to "Seed Bomb+",
        "mega chesnaught" to "Seed Bomb+",
        "delphox_mega" to "Mystical Fire+",
        "delphox (mega)" to "Mystical Fire+",
        "mega delphox" to "Mystical Fire+",
        "greninja_mega" to "Surf+",
        "greninja (mega)" to "Surf+",
        "mega greninja" to "Surf+",
        "malamar_mega" to "Psybeam+",
        "malamar (mega)" to "Psybeam+",
        "mega malamar" to "Psybeam+",
        "falinks_mega" to "Brick Break+",
        "falinks (mega)" to "Brick Break+",
        "mega falinks" to "Brick Break+"
    )

    val RECOMMENDED_CHARGED_MOVES: Map<String, Triple<String, String, String>> = mapOf(
        "Rillaboom" to Triple("Drum Beating", "Earth Power", "Frenzy Plant"),
        "rillaboom" to Triple("Drum Beating", "Earth Power", "Frenzy Plant"),
        "Tinkaton" to Triple("Gigaton Hammer", "Bulldoze", "Play Rough"),
        "tinkaton" to Triple("Gigaton Hammer", "Bulldoze", "Play Rough"),
        "Kanto Ninetales" to Triple("Weather Ball (Fire)", "Scorching Sands", "Overheat"),
        "ninetales" to Triple("Weather Ball (Fire)", "Scorching Sands", "Overheat"),
        "Ninetales (Alolan)" to Triple("Weather Ball (Ice)", "Chilling Water", "Psyshock"),
        "Alolan Ninetales" to Triple("Weather Ball (Ice)", "Chilling Water", "Psyshock"),
        "ninetales_alolan" to Triple("Weather Ball (Ice)", "Chilling Water", "Psyshock"),
        "ninetales_alolan_shadow" to Triple("Weather Ball (Ice)", "Chilling Water", "Psyshock"),
        "Corviknight" to Triple("Air Cutter", "Iron Head", "Sky Attack"),
        "corviknight" to Triple("Air Cutter", "Iron Head", "Sky Attack"),
        "Dusknoir" to Triple("Shadow Punch", "Dynamic Punch", "Shadow Ball"),
        "dusknoir" to Triple("Shadow Punch", "Dynamic Punch", "Shadow Ball"),
        "dusknoir_shadow" to Triple("Shadow Punch", "Dynamic Punch", "Shadow Ball"),
        "Dusclops" to Triple("Ice Punch", "Shadow Punch", "Poltergeist"),
        "dusclops" to Triple("Ice Punch", "Shadow Punch", "Poltergeist"),
        "dusclops_shadow" to Triple("Ice Punch", "Shadow Punch", "Poltergeist"),
        "Lugia" to Triple("Aeroblast", "Earth Power", "Hydro Pump"),
        "lugia" to Triple("Aeroblast", "Earth Power", "Hydro Pump"),
        "Kyogre" to Triple("Origin Pulse", "Avalanche", "Surf"),
        "kyogre" to Triple("Origin Pulse", "Avalanche", "Surf"),
        "Fearow" to Triple("Drill Run", "Drill Peck", "Twister"),
        "fearow" to Triple("Drill Run", "Drill Peck", "Twister"),
        "Zacian (Crowned)" to Triple("Behemoth Blade", "Close Combat", "Play Rough"),
        "zacian_crowned" to Triple("Behemoth Blade", "Close Combat", "Play Rough"),
        "zacian" to Triple("Close Combat", "Play Rough", "Wild Charge"),
        "Zamazenta (Crowned)" to Triple("Behemoth Bash", "Close Combat", "Moonblast"),
        "zamazenta_crowned" to Triple("Behemoth Bash", "Close Combat", "Moonblast"),
        "zamazenta" to Triple("Close Combat", "Crunch", "Moonblast"),
        "Keldeo (Resolute)" to Triple("Secret Sword", "Aqua Jet", "Hydro Pump"),
        "keldeo_resolute" to Triple("Secret Sword", "Aqua Jet", "Hydro Pump"),
        "Keldeo (Ordinary)" to Triple("Sacred Sword", "Aqua Jet", "Hydro Pump"),
        "keldeo" to Triple("Sacred Sword", "Aqua Jet", "Hydro Pump"),
        "Kyurem (Black)" to Triple("Freeze Shock", "Fusion Bolt", "Outrage"),
        "kyurem_black" to Triple("Freeze Shock", "Fusion Bolt", "Outrage"),
        "Kyurem (White)" to Triple("Ice Burn", "Fusion Flare", "Blizzard"),
        "kyurem_white" to Triple("Ice Burn", "Fusion Flare", "Blizzard"),
        "Kyurem" to Triple("Glaciate", "Dragon Claw", "Blizzard"),
        "kyurem" to Triple("Glaciate", "Dragon Claw", "Blizzard"),
        "Zygarde" to Triple("Crunch", "Earthquake", "Outrage"),
        "zygarde" to Triple("Crunch", "Earthquake", "Outrage"),
        "Ampharos" to Triple("Brutal Swing", "Trailblaze", "Zap Cannon"),
        "ampharos" to Triple("Brutal Swing", "Trailblaze", "Zap Cannon"),
        "Dialga (Origin)" to Triple("Roar of Time", "Iron Head", "Thunder"),
        "dialga_origin" to Triple("Roar of Time", "Iron Head", "Thunder"),
        "Dialga" to Triple("Draco Meteor", "Iron Head", "Thunder"),
        "dialga" to Triple("Draco Meteor", "Iron Head", "Thunder"),
        "Palkia (Origin)" to Triple("Aqua Tail", "Spacial Rend", "Fire Blast"),
        "palkia_origin" to Triple("Aqua Tail", "Spacial Rend", "Fire Blast"),
        "Palkia" to Triple("Aqua Tail", "Draco Meteor", "Fire Blast"),
        "palkia" to Triple("Aqua Tail", "Draco Meteor", "Fire Blast"),
        "Groudon" to Triple("Precipice Blades", "Fire Punch", "Earthquake"),
        "groudon" to Triple("Precipice Blades", "Fire Punch", "Earthquake"),
        "Ho-Oh" to Triple("Sacred Fire", "Brave Bird", "Earthquake"),
        "ho_oh" to Triple("Sacred Fire", "Brave Bird", "Earthquake"),
        "ho-oh" to Triple("Sacred Fire", "Brave Bird", "Earthquake"),
        "Yveltal" to Triple("Dark Pulse", "Oblivion Wing", "Focus Blast"),
        "yveltal" to Triple("Dark Pulse", "Oblivion Wing", "Focus Blast"),
        "Xerneas" to Triple("Close Combat", "Moonblast", "Megahorn"),
        "xerneas" to Triple("Close Combat", "Moonblast", "Megahorn"),
        "Landorus (Therian)" to Triple("Sandsear Storm", "Stone Edge", "Superpower"),
        "landorus_therian" to Triple("Sandsear Storm", "Stone Edge", "Superpower"),
        "Necrozma (Dusk Mane)" to Triple("Sunsteel Strike", "Dark Pulse", "Iron Head"),
        "necrozma_dusk_mane" to Triple("Sunsteel Strike", "Dark Pulse", "Iron Head"),
        "Necrozma (Dawn Wings)" to Triple("Moongeist Beam", "Dark Pulse", "Iron Head"),
        "necrozma_dawn_wings" to Triple("Moongeist Beam", "Dark Pulse", "Iron Head"),
        "Mewtwo (Armored)" to Triple("Psystrike", "Dynamic Punch", "Earthquake"),
        "Armored Mewtwo" to Triple("Psystrike", "Dynamic Punch", "Earthquake"),
        "mewtwo_armored" to Triple("Psystrike", "Dynamic Punch", "Earthquake"),
        "Mewtwo" to Triple("Psystrike", "Shadow Ball", "Focus Blast"),
        "mewtwo" to Triple("Psystrike", "Shadow Ball", "Focus Blast"),
        "Mew" to Triple("Psyshock", "Wild Charge", "Surf"),
        "mew" to Triple("Psyshock", "Wild Charge", "Surf"),
        "Rhyperior" to Triple("Rock Wrecker", "Breaking Swipe", "Superpower"),
        "rhyperior" to Triple("Rock Wrecker", "Breaking Swipe", "Superpower"),
        "Dragonite" to Triple("Dragon Claw", "Superpower", "Outrage"),
        "dragonite" to Triple("Dragon Claw", "Superpower", "Outrage"),
        "Metagross" to Triple("Meteor Mash", "Earthquake", "Psychic"),
        "metagross" to Triple("Meteor Mash", "Earthquake", "Psychic"),
        "Melmetal" to Triple("Superpower", "Rock Slide", "Double Iron Bash"),
        "melmetal" to Triple("Superpower", "Rock Slide", "Double Iron Bash"),
        "Excadrill" to Triple("Drill Run", "Rock Slide", "Iron Head"),
        "excadrill" to Triple("Drill Run", "Rock Slide", "Iron Head"),
        "Mamoswine" to Triple("Avalanche", "High Horsepower", "Stone Edge"),
        "mamoswine" to Triple("Avalanche", "High Horsepower", "Stone Edge"),
        "Clodsire" to Triple("Earthquake", "Stone Edge", "Sludge Bomb"),
        "clodsire" to Triple("Earthquake", "Stone Edge", "Sludge Bomb"),
        "Feraligatr" to Triple("Hydro Cannon", "Ice Beam", "Crunch"),
        "feraligatr" to Triple("Hydro Cannon", "Ice Beam", "Crunch"),
        "Mandibuzz" to Triple("Dark Pulse", "Aerial Ace", "Foul Play"),
        "mandibuzz" to Triple("Dark Pulse", "Aerial Ace", "Foul Play"),
        "Azumarill" to Triple("Ice Beam", "Play Rough", "Hydro Pump"),
        "azumarill" to Triple("Ice Beam", "Play Rough", "Hydro Pump"),
        "Gastrodon" to Triple("Body Slam", "Earth Power", "Water Pulse"),
        "gastrodon" to Triple("Body Slam", "Earth Power", "Water Pulse"),
        "Annihilape" to Triple("Rage Fist", "Ice Punch", "Close Combat"),
        "annihilape" to Triple("Rage Fist", "Ice Punch", "Close Combat"),
        "Primeape" to Triple("Rage Fist", "Close Combat", "Ice Punch"),
        "primeape" to Triple("Rage Fist", "Close Combat", "Ice Punch"),
        "Cresselia" to Triple("Grass Knot", "Moonblast", "Future Sight"),
        "cresselia" to Triple("Grass Knot", "Moonblast", "Future Sight"),
        "Swampert" to Triple("Hydro Cannon", "Earthquake", "Sludge Wave"),
        "swampert" to Triple("Hydro Cannon", "Earthquake", "Sludge Wave"),
        "Quagsire" to Triple("Aqua Tail", "Stone Edge", "Mud Bomb"),
        "quagsire" to Triple("Aqua Tail", "Stone Edge", "Mud Bomb"),
        "Whiscash" to Triple("Scald", "Mud Bomb", "Blizzard"),
        "whiscash" to Triple("Scald", "Mud Bomb", "Blizzard"),
        "Talonflame" to Triple("Fly", "Flame Charge", "Brave Bird"),
        "talonflame" to Triple("Fly", "Flame Charge", "Brave Bird"),
        "Serperior" to Triple("Frenzy Plant", "Aerial Ace", "Leaf Tornado"),
        "serperior" to Triple("Frenzy Plant", "Aerial Ace", "Leaf Tornado"),
        "Skeledirge" to Triple("Torch Song", "Shadow Ball", "Disarming Voice"),
        "skeledirge" to Triple("Torch Song", "Shadow Ball", "Disarming Voice"),
        "Snorlax" to Triple("Body Slam", "Earthquake", "Superpower"),
        "snorlax" to Triple("Body Slam", "Earthquake", "Superpower"),
        "Shadow Snorlax" to Triple("Body Slam", "Superpower", "Earthquake"),
        "snorlax_shadow" to Triple("Body Slam", "Superpower", "Earthquake"),
        "Greninja" to Triple("Hydro Cannon", "Brutal Swing", "Night Slash"),
        "greninja" to Triple("Hydro Cannon", "Brutal Swing", "Night Slash"),
        "Shadow Greninja" to Triple("Hydro Cannon", "Night Slash", "Brutal Swing"),
        "greninja_shadow" to Triple("Hydro Cannon", "Night Slash", "Brutal Swing"),
        "Lickilicky" to Triple("Body Slam", "Shadow Ball", "Earthquake"),
        "lickilicky" to Triple("Body Slam", "Shadow Ball", "Earthquake"),
        "Lickitung" to Triple("Body Slam", "Power Whip", "Stomp"),
        "lickitung" to Triple("Body Slam", "Power Whip", "Stomp"),
        "Skarmory" to Triple("Brave Bird", "Sky Attack", "Flash Cannon"),
        "skarmory" to Triple("Brave Bird", "Sky Attack", "Flash Cannon"),
        "Registeel" to Triple("Zap Cannon", "Focus Blast", "Hyper Beam"),
        "registeel" to Triple("Zap Cannon", "Focus Blast", "Hyper Beam"),
        "Trevenant" to Triple("Seed Bomb", "Shadow Ball", "Foul Play"),
        "trevenant" to Triple("Seed Bomb", "Shadow Ball", "Foul Play"),
        "Morpeko" to Triple("Aura Wheel", "Psychic Fangs", "Outrage"),
        "morpeko" to Triple("Aura Wheel", "Psychic Fangs", "Outrage"),
        "Poliwrath" to Triple("Icy Wind", "Scald", "Dynamic Punch"),
        "poliwrath" to Triple("Icy Wind", "Scald", "Dynamic Punch"),
        "Pelipper" to Triple("Weather Ball", "Hurricane", "Hydro Pump"),
        "pelipper" to Triple("Weather Ball", "Hurricane", "Hydro Pump"),
        "Mantine" to Triple("Aerial Ace", "Ice Beam", "Water Pulse"),
        "mantine" to Triple("Aerial Ace", "Ice Beam", "Water Pulse"),
        "Dewgong" to Triple("Icy Wind", "Drill Run", "Blizzard"),
        "dewgong" to Triple("Icy Wind", "Drill Run", "Blizzard"),
        "Walrein" to Triple("Icicle Spear", "Earthquake", "Blizzard"),
        "walrein" to Triple("Icicle Spear", "Earthquake", "Blizzard"),
        "Mimikyu" to Triple("Shadow Sneak", "Play Rough", "Shadow Sneak"),
        "mimikyu" to Triple("Shadow Sneak", "Play Rough", "Shadow Sneak"),
        "Aegislash" to Triple("Shadow Ball", "Flash Cannon", "Gyro Ball"),
        "aegislash" to Triple("Shadow Ball", "Flash Cannon", "Gyro Ball"),
        "aegislash_shield" to Triple("Shadow Ball", "Flash Cannon", "Gyro Ball"),
        "Cramorant" to Triple("Drill Peck", "Feather Dance", "Hydro Pump"),
        "cramorant" to Triple("Drill Peck", "Feather Dance", "Hydro Pump"),
        "Blastoise" to Triple("Hydro Cannon", "Skull Bash", "Ice Beam"),
        "blastoise" to Triple("Hydro Cannon", "Skull Bash", "Ice Beam"),
        "Gholdengo" to Triple("Shadow Ball", "Focus Blast", "Dazzling Gleam"),
        "gholdengo" to Triple("Shadow Ball", "Focus Blast", "Dazzling Gleam"),
        "Baxcalibur" to Triple("Avalanche", "Dragon Claw", "Blizzard"),
        "baxcalibur" to Triple("Avalanche", "Dragon Claw", "Blizzard")
    )

    val COMMON_THIRD_CHARGED_MOVE: Map<String, String> = mapOf(
        "Dialga (Origin)" to "Thunder",
        "Dialga" to "Thunder",
        "Palkia (Origin)" to "Hydro Pump",
        "Palkia" to "Hydro Pump",
        "Zacian (Crowned)" to "Play Rough",
        "Zacian (Hero)" to "Wild Charge",
        "Zamazenta (Crowned)" to "Moonblast",
        "Zamazenta (Hero)" to "Moonblast",
        "Keldeo (Resolute)" to "Hydro Pump",
        "Keldeo (Ordinary)" to "Hydro Pump",
        "Zygarde" to "Outrage",
        "Lugia" to "Sky Attack",
        "Kyogre" to "Surf",
        "Groudon" to "Solar Beam",
        "Giratina (Origin)" to "Dragon Pulse",
        "Giratina (Altered)" to "Shadow Sneak",
        "Mewtwo (Armored)" to "Earthquake",
        "Armored Mewtwo" to "Earthquake",
        "Mewtwo" to "Shadow Ball",
        "Mew" to "Surf",
        "Xerneas" to "Megahorn",
        "Yveltal" to "Focus Blast",
        "Landorus (Therian)" to "Superpower",
        "Landorus (Incarnate)" to "Outrage",
        "Ho-Oh" to "Solar Beam",
        "Necrozma (Dusk Mane)" to "Outrage",
        "Necrozma (Dawn Wings)" to "Outrage",
        "Solgaleo" to "Solar Beam",
        "Lunala" to "Future Sight",
        "Dragonite" to "Hurricane",
        "Metagross" to "Psychic",
        "Excadrill" to "Iron Head",
        "Rhyperior" to "Surf",
        "Garchomp" to "Earth Power",
        "Mamoswine" to "Stone Edge",
        "Florges" to "Psychic",
        "Reshiram" to "Crunch",
        "Zekrom" to "Outrage",
        "Kyurem (Black)" to "Outrage",
        "Kyurem (White)" to "Blizzard",
        "Kyurem" to "Blizzard",
        "Primarina" to "Moonblast",
        "Ursaluna" to "Swift",
        "Togekiss" to "Ancient Power",
        "Gyarados" to "Outrage",
        "Melmetal" to "Thunderbolt",
        "Zarude" to "Energy Ball",
        "Marshadow" to "Close Combat",
        "Enamorus" to "Grass Knot",
        "Corviknight" to "Payback",
        "Mimikyu" to "Thunder",
        "Aegislash" to "Gyro Ball",
        "Cramorant" to "Dive",
        "Kanto Ninetales" to "Overheat",
        "Ninetales (Alolan)" to "Psyshock",
        "Fearow" to "Sky Attack",
        "Shadow Pidgeot" to "Feather Dance",
        "Pidgeot" to "Air Cutter",
        "Deoxys (Defense)" to "Thunderbolt",
        "Deoxys (Normal)" to "Hyper Beam",
        "Cresselia" to "Future Sight",
        "Registeel" to "Flash Cannon",
        "Swampert" to "Sludge Wave",
        "Feraligatr" to "Crunch",
        "Talonflame" to "Fly",
        "Clodsire" to "Megahorn",
        "Azumarill" to "Hydro Pump",
        "Bastiodon" to "Flash Cannon",
        "Lickilicky" to "Solar Beam",
        "Mandibuzz" to "Shadow Ball",
        "Umbreon" to "Psychic",
        "Annihilape" to "Close Combat",
        "Poliwrath" to "Dynamic Punch",
        "Medicham" to "Psychic",
        "Sableye" to "Shadow Sneak",
        "Carbink" to "Power Gem",
        "Skarmory" to "Flash Cannon",
        "Altaria" to "Dazzling Gleam",
        "Pelipper" to "Blizzard",
        "Mantine" to "Water Pulse",
        "Lanturn" to "Hydro Pump",
        "Whiscash" to "Blizzard",
        "Quagsire" to "Sludge Bomb",
        "Gastrodon" to "Water Pulse",
        "Dunsparce" to "Drill Run",
        "Wigglytuff" to "Disarming Voice",
        "Clefable" to "Psychic",
        "Charizard" to "Overheat",
        "Venusaur" to "Petal Blizzard",
        "Serperior" to "Aerial Ace",
        "Abomasnow" to "Outrage",
        "Walrein" to "Water Pulse",
        "Dewgong" to "Blizzard",
        "Lapras" to "Blizzard",
        "Sandslash (Alolan)" to "Blizzard",
        "Marowak (Alolan)" to "Fire Punch",
        "Trevenant" to "Foul Play",
        "Jellicent" to "Ice Beam",
        "Drifblim" to "Mystical Fire",
        "Froslass" to "Crunch",
        "Skeledirge" to "Disarming Voice",
        "Snorlax" to "Superpower",
        "Shadow Snorlax" to "Earthquake",
        "Typhlosion" to "Solar Beam",
        "Goodra" to "Power Whip",
        "Guzzlord" to "Sludge Bomb",
        "Zweilous" to "Dragon Pulse",
        "Virizion" to "Stone Edge",
        "Cobalion" to "Iron Head",
        "Tapu Fini" to "Ice Beam",
        "Tapu Lele" to "Future Sight",
        "Tapu Bulu" to "Megahorn",
        "Tapu Koko" to "Thunder",
        "Tentacruel" to "Blizzard",
        "Toxapex" to "Gunk Shot",
        "Drapion" to "Sludge Bomb",
        "Skuntank" to "Sludge Bomb",
        "Muk (Alolan)" to "Gunk Shot",
        "Obstagoon" to "Hyper Beam",
        "Scrafty" to "Acid Spray",
        "Machamp" to "Payback",
        "Primeape" to "Close Combat",
        "Pangoro" to "Iron Head",
        "Malamar" to "Hyper Beam",
        "Stunfisk" to "Muddy Water",
        "Stunfisk (Galarian)" to "Flash Cannon",
        "Steelix" to "Heavy Slam",
        "Empoleon" to "Blizzard",
        "Greninja" to "Night Slash",
        "Shadow Greninja" to "Brutal Swing",
        "Samurott" to "Blizzard",
        "Golisopod" to "Aerial Ace",
        "Araquanid" to "Water Pulse",
        "Ariados" to "Trailblaze",
        "Charjabug" to "Crunch",
        "Galvantula" to "Energy Ball",
        "Ampharos" to "Focus Blast",
        "Magnezone" to "Flash Cannon",
        "Togedemaru" to "Gyro Ball",
        "Morpeko" to "Outrage",
        "Raikou" to "Thunderbolt",
        "Entei" to "Overheat",
        "Suicune" to "Hydro Pump",
        "Zapdos" to "Ancient Power",
        "Zapdos (Galarian)" to "Payback",
        "Moltres" to "Overheat",
        "Moltres (Galarian)" to "Payback",
        "Articuno" to "Hurricane",
        "Articuno (Galarian)" to "Future Sight",
        "Jumpluff" to "Dazzling Gleam",
        "Tropius" to "Aerial Ace",
        "Noctowl" to "Psychic",
        "Gligar" to "Night Slash",
        "Gliscor" to "Sand Tomb"
    )

    val MOVE_DATABASE: Map<String, MoveStats> = mapOf(
        "Behemoth Blade" to MoveStats("Behemoth Blade", "steel", 100, 55),
        "Behemoth Bash" to MoveStats("Behemoth Bash", "steel", 80, 45),
        "Secret Sword" to MoveStats("Secret Sword", "fighting", 70, 35),
        "Aqua Jet" to MoveStats("Aqua Jet", "water", 70, 40),
        "Double Iron Bash" to MoveStats("Double Iron Bash", "steel", 70, 35),
        "Bleakwind Storm" to MoveStats("Bleakwind Storm", "flying", 60, 45),
        "Wildbolt Storm" to MoveStats("Wildbolt Storm", "electric", 60, 45),
        "Springtide Storm" to MoveStats("Springtide Storm", "fairy", 60, 45),
        "Roar of Time" to MoveStats("Roar of Time", "dragon", 150, 65),
        "Iron Head" to MoveStats("Iron Head", "steel", 85, 50),
        "Draco Meteor" to MoveStats("Draco Meteor", "dragon", 150, 65),
        "Thunder" to MoveStats("Thunder", "electric", 100, 60),
        "Aeroblast" to MoveStats("Aeroblast", "flying", 170, 75),
        "Sky Attack" to MoveStats("Sky Attack", "flying", 75, 50),
        "Future Sight" to MoveStats("Future Sight", "psychic", 110, 65),
        "Surf" to MoveStats("Surf", "water", 75, 45),
        "Origin Pulse" to MoveStats("Origin Pulse", "water", 130, 60),
        "Hydro Pump" to MoveStats("Hydro Pump", "water", 130, 75),
        "Blizzard" to MoveStats("Blizzard", "ice", 140, 75),
        "Close Combat" to MoveStats("Close Combat", "fighting", 100, 45),
        "Brave Bird" to MoveStats("Brave Bird", "flying", 130, 55),
        "Play Rough" to MoveStats("Play Rough", "fairy", 90, 60),
        "Wild Charge" to MoveStats("Wild Charge", "electric", 100, 45),
        "Shadow Ball" to MoveStats("Shadow Ball", "ghost", 90, 50),
        "Ominous Wind" to MoveStats("Ominous Wind", "ghost", 45, 45),
        "Dragon Claw" to MoveStats("Dragon Claw", "dragon", 80, 50),
        "Ancient Power" to MoveStats("Ancient Power", "rock", 60, 45),
        "Shadow Force" to MoveStats("Shadow Force", "ghost", 120, 65),
        "Spacial Rend" to MoveStats("Spacial Rend", "dragon", 95, 55),
        "Aqua Tail" to MoveStats("Aqua Tail", "water", 55, 35),
        "Precipice Blades" to MoveStats("Precipice Blades", "ground", 130, 60),
        "Fire Punch" to MoveStats("Fire Punch", "fire", 60, 40),
        "Psystrike" to MoveStats("Psystrike", "psychic", 90, 45),
        "Ice Beam" to MoveStats("Ice Beam", "ice", 90, 55),
        "Moonblast" to MoveStats("Moonblast", "fairy", 90, 50),
        "Dark Pulse" to MoveStats("Dark Pulse", "dark", 80, 45),
        "Oblivion Wing" to MoveStats("Oblivion Wing", "flying", 85, 50),
        "Crunch" to MoveStats("Crunch", "dark", 70, 45),
        "Earthquake" to MoveStats("Earthquake", "ground", 120, 65),
        "Sandsear Storm" to MoveStats("Sandsear Storm", "ground", 60, 45),
        "Stone Edge" to MoveStats("Stone Edge", "rock", 100, 55),
        "Superpower" to MoveStats("Superpower", "fighting", 85, 40),
        "Sacred Fire" to MoveStats("Sacred Fire", "fire", 130, 65),
        "Sunsteel Strike" to MoveStats("Sunsteel Strike", "steel", 135, 65),
        "Moongeist Beam" to MoveStats("Moongeist Beam", "ghost", 135, 65),
        "Rock Slide" to MoveStats("Rock Slide", "rock", 75, 45),
        "Earth Power" to MoveStats("Earth Power", "ground", 90, 50),
        "Outrage" to MoveStats("Outrage", "dragon", 110, 60),
        "Meteor Mash" to MoveStats("Meteor Mash", "steel", 100, 45),
        "Drill Run" to MoveStats("Drill Run", "ground", 70, 40),
        "Rock Wrecker" to MoveStats("Rock Wrecker", "rock", 110, 50),
        "Breaking Swipe" to MoveStats("Breaking Swipe", "dragon", 50, 50),
        "Avalanche" to MoveStats("Avalanche", "ice", 90, 45),
        "High Horsepower" to MoveStats("High Horsepower", "ground", 100, 55),
        "Ice Punch" to MoveStats("Ice Punch", "ice", 60, 40),
        "Fusion Flare" to MoveStats("Fusion Flare", "fire", 90, 45),
        "Overheat" to MoveStats("Overheat", "fire", 130, 55),
        "Fusion Bolt" to MoveStats("Fusion Bolt", "electric", 90, 45),
        "Glaciate" to MoveStats("Glaciate", "ice", 60, 40),
        "Disarming Voice" to MoveStats("Disarming Voice", "fairy", 70, 45),
        "Hydro Cannon" to MoveStats("Hydro Cannon", "water", 80, 40),
        "Weather Ball" to MoveStats("Weather Ball", "ice", 60, 35),
        "Weather Ball (Ice)" to MoveStats("Weather Ball (Ice)", "ice", 60, 35),
        "Weather Ball (Fire)" to MoveStats("Weather Ball (Fire)", "fire", 60, 35),
        "Weather Ball (Water)" to MoveStats("Weather Ball (Water)", "water", 60, 35),
        "Weather Ball (Rock)" to MoveStats("Weather Ball (Rock)", "rock", 60, 35),
        "Chilling Water" to MoveStats("Chilling Water", "water", 60, 45),
        "Dazzling Gleam" to MoveStats("Dazzling Gleam", "fairy", 90, 55),
        "Scorching Sands" to MoveStats("Scorching Sands", "ground", 80, 50),
        "Psycho Boost" to MoveStats("Psycho Boost", "psychic", 85, 35),
        "Thunderbolt" to MoveStats("Thunderbolt", "electric", 90, 55),
        "Grass Knot" to MoveStats("Grass Knot", "grass", 90, 50),
        "Sacred Sword" to MoveStats("Sacred Sword", "fighting", 60, 35),
        "Leaf Blade" to MoveStats("Leaf Blade", "grass", 70, 35),
        "Aerial Ace" to MoveStats("Aerial Ace", "flying", 60, 45),
        "Fly" to MoveStats("Fly", "flying", 80, 45),
        "Flame Charge" to MoveStats("Flame Charge", "fire", 65, 50),
        "Blast Burn" to MoveStats("Blast Burn", "fire", 110, 50),
        "Feather Dance" to MoveStats("Feather Dance", "flying", 35, 50),
        "Shadow Sneak" to MoveStats("Shadow Sneak", "ghost", 75, 50),
        "Twister" to MoveStats("Twister", "dragon", 50, 45),
        "Air Cutter" to MoveStats("Air Cutter", "flying", 45, 35),
        "Payback" to MoveStats("Payback", "dark", 110, 60),
        "Body Slam" to MoveStats("Body Slam", "normal", 65, 40),
        "Foul Play" to MoveStats("Foul Play", "dark", 65, 40),
        "Night Slash" to MoveStats("Night Slash", "dark", 50, 35),
        "Cross Chop" to MoveStats("Cross Chop", "fighting", 55, 35),
        "Dynamic Punch" to MoveStats("Dynamic Punch", "fighting", 90, 45),
        "Aura Sphere" to MoveStats("Aura Sphere", "fighting", 80, 40),
        "Focus Blast" to MoveStats("Focus Blast", "fighting", 150, 75),
        "Sludge Bomb" to MoveStats("Sludge Bomb", "poison", 80, 50),
        "Sludge Wave" to MoveStats("Sludge Wave", "poison", 110, 65),
        "Acid Spray" to MoveStats("Acid Spray", "poison", 20, 45),
        "Poison Fang" to MoveStats("Poison Fang", "poison", 50, 40),
        "Cross Poison" to MoveStats("Cross Poison", "poison", 50, 35),
        "Gunk Shot" to MoveStats("Gunk Shot", "poison", 130, 75),
        "Mud Bomb" to MoveStats("Mud Bomb", "ground", 65, 45),
        "Bone Club" to MoveStats("Bone Club", "ground", 55, 35),
        "Shadow Bone" to MoveStats("Shadow Bone", "ghost", 80, 45),
        "Hurricane" to MoveStats("Hurricane", "flying", 110, 60),
        "Acrobatics" to MoveStats("Acrobatics", "flying", 110, 55),
        "Drill Peck" to MoveStats("Drill Peck", "flying", 70, 40),
        "Psychic" to MoveStats("Psychic", "psychic", 75, 55),
        "Psyshock" to MoveStats("Psyshock", "psychic", 70, 40),
        "Psychic Fangs" to MoveStats("Psychic Fangs", "psychic", 40, 35),
        "Lunge" to MoveStats("Lunge", "bug", 70, 45),
        "Megahorn" to MoveStats("Megahorn", "bug", 110, 55),
        "X-Scissor" to MoveStats("X-Scissor", "bug", 65, 40),
        "Power Gem" to MoveStats("Power Gem", "rock", 85, 50),
        "Meteor Beam" to MoveStats("Meteor Beam", "rock", 120, 60),
        "Night Shade" to MoveStats("Night Shade", "ghost", 70, 45),
        "Icy Wind" to MoveStats("Icy Wind", "ice", 60, 45),
        "Triple Axel" to MoveStats("Triple Axel", "ice", 60, 45),
        "Icicle Spear" to MoveStats("Icicle Spear", "ice", 70, 40),
        "Freeze Shock" to MoveStats("Freeze Shock", "ice", 120, 60),
        "Ice Burn" to MoveStats("Ice Burn", "ice", 120, 60),
        "Dragon Pulse" to MoveStats("Dragon Pulse", "dragon", 90, 55),
        "Brutal Swing" to MoveStats("Brutal Swing", "dark", 55, 35),
        "Flash Cannon" to MoveStats("Flash Cannon", "steel", 110, 65),
        "Heavy Slam" to MoveStats("Heavy Slam", "steel", 70, 50),
        "Magnet Bomb" to MoveStats("Magnet Bomb", "steel", 70, 40),
        "Mirror Shot" to MoveStats("Mirror Shot", "steel", 35, 35),
        "Doom Desire" to MoveStats("Doom Desire", "steel", 80, 40),
        "Frenzy Plant" to MoveStats("Frenzy Plant", "grass", 100, 45),
        "Energy Ball" to MoveStats("Energy Ball", "grass", 80, 45),
        "Seed Bomb" to MoveStats("Seed Bomb", "grass", 55, 40),
        "Power Whip" to MoveStats("Power Whip", "grass", 90, 50),
        "Trailblaze" to MoveStats("Trailblaze", "grass", 65, 45),
        "Solar Beam" to MoveStats("Solar Beam", "grass", 150, 80),
        "Discharge" to MoveStats("Discharge", "electric", 55, 40),
        "Zap Cannon" to MoveStats("Zap Cannon", "electric", 150, 80),
        "Scald" to MoveStats("Scald", "water", 85, 50),
        "Liquidation" to MoveStats("Liquidation", "water", 70, 45),
        "Muddy Water" to MoveStats("Muddy Water", "water", 35, 35),
        "Water Pulse" to MoveStats("Water Pulse", "water", 80, 50),
        "Nature's Madness" to MoveStats("Nature's Madness", "fairy", 80, 50),
        "Swift" to MoveStats("Swift", "normal", 55, 35),
        "Hyper Beam" to MoveStats("Hyper Beam", "normal", 150, 80),
        "Aura Wheel" to MoveStats("Aura Wheel", "electric", 100, 45),
        "Rage Fist" to MoveStats("Rage Fist", "ghost", 55, 40),
        "Torch Song" to MoveStats("Torch Song", "fire", 70, 45),
        "Super Power" to MoveStats("Superpower", "fighting", 85, 40),
        "Drum Beating" to MoveStats("Drum Beating", "grass", 60, 35),
        "Gigaton Hammer" to MoveStats("Gigaton Hammer", "steel", 130, 60),
        "Bulldoze" to MoveStats("Bulldoze", "ground", 80, 55),
        "Air Cutter" to MoveStats("Air Cutter", "flying", 45, 35),
        "Rock Tomb" to MoveStats("Rock Tomb", "rock", 75, 50),
        "Sand Tomb" to MoveStats("Sand Tomb", "ground", 55, 45),
        "Thunder Punch" to MoveStats("Thunder Punch", "electric", 60, 40),
        "Flamethrower" to MoveStats("Flamethrower", "fire", 90, 55),
        "Fire Blast" to MoveStats("Fire Blast", "fire", 140, 80),
        "Last Resort" to MoveStats("Last Resort", "normal", 90, 55),
        "Brine" to MoveStats("Brine", "water", 100, 60),
        "Dig" to MoveStats("Dig", "ground", 70, 50),
        "Shadow Punch" to MoveStats("Shadow Punch", "ghost", 55, 35),
        "Spirit Shackle" to MoveStats("Spirit Shackle", "ghost", 50, 40),
        "Darkest Lariat" to MoveStats("Darkest Lariat", "dark", 120, 60),
        "Power-Up Punch" to MoveStats("Power-Up Punch", "fighting", 20, 35),
        "Bubble Beam" to MoveStats("Bubble Beam", "water", 50, 50),
        "Bug Buzz" to MoveStats("Bug Buzz", "bug", 100, 60),
        "Leaf Tornado" to MoveStats("Leaf Tornado", "grass", 45, 40),
        "Stomp" to MoveStats("Stomp", "normal", 55, 40),
        "Petal Blizzard" to MoveStats("Petal Blizzard", "grass", 110, 65),
        "Mystical Fire" to MoveStats("Mystical Fire", "fire", 60, 45),
        "Gyro Ball" to MoveStats("Gyro Ball", "steel", 80, 50),
        "Dive" to MoveStats("Dive", "water", 50, 40),
        "Skull Bash" to MoveStats("Skull Bash", "normal", 130, 75),
        "Beak Blast" to MoveStats("Beak Blast", "flying", 110, 55),
        "Rock Blast" to MoveStats("Rock Blast", "rock", 50, 40),
        "Brick Break" to MoveStats("Brick Break", "fighting", 40, 35),
        "Poltergeist" to MoveStats("Poltergeist", "ghost", 140, 75),
        "Boomburst" to MoveStats("Boomburst", "normal", 150, 70),
        "Fell Stinger" to MoveStats("Fell Stinger", "bug", 20, 35),
        "Volt Tackle" to MoveStats("Volt Tackle", "electric", 90, 40),
        "Psybeam" to MoveStats("Psybeam", "psychic", 70, 60),
        "Heat Wave" to MoveStats("Heat Wave", "fire", 75, 45),
        "Drain Punch" to MoveStats("Drain Punch", "fighting", 40, 40),
        "Fell Stinger+" to MoveStats("Fell Stinger+", "bug", 40, 35),
        "Volt Tackle+" to MoveStats("Volt Tackle+", "electric", 65, 35),
        "Zap Cannon+" to MoveStats("Zap Cannon+", "electric", 70, 45),
        "Acid Spray+" to MoveStats("Acid Spray+", "poison", 20, 40),
        "Liquidation+" to MoveStats("Liquidation+", "water", 55, 40),
        "Outrage+" to MoveStats("Outrage+", "dragon", 80, 50),
        "Dynamic Punch+" to MoveStats("Dynamic Punch+", "fighting", 130, 80),
        "Future Sight+" to MoveStats("Future Sight+", "psychic", 130, 80),
        "Drill Peck+" to MoveStats("Drill Peck+", "flying", 60, 35),
        "Dark Pulse+" to MoveStats("Dark Pulse+", "dark", 60, 40),
        "Night Shade+" to MoveStats("Night Shade+", "ghost", 55, 45),
        "Brave Bird+" to MoveStats("Brave Bird+", "flying", 70, 40),
        "Ominous Wind+" to MoveStats("Ominous Wind+", "ghost", 50, 40),
        "Seed Bomb+" to MoveStats("Seed Bomb+", "grass", 60, 40),
        "Mystical Fire+" to MoveStats("Mystical Fire+", "fire", 50, 40),
        "Surf+" to MoveStats("Surf+", "water", 55, 35),
        "Psybeam+" to MoveStats("Psybeam+", "psychic", 60, 45),
        "Brick Break+" to MoveStats("Brick Break+", "fighting", 40, 35)
    )

    val FAST_MOVE_TURNS: Map<String, Int> = mapOf(
        "ember" to 2,
        "dragon breath" to 1,
        "sand attack" to 1,
        "quick attack" to 2,
        "lock-on" to 1,
        "lock on" to 1,
        "water gun" to 1,
        "lick" to 1,
        "bite" to 1,
        "tackle" to 1,
        "fury cutter" to 1,
        "bug bite" to 1,
        "scratch" to 1,
        "cut" to 1,
        "psycho cut" to 2,
        "mud shot" to 2,
        "shadow claw" to 2,
        "counter" to 2,
        "powder snow" to 2,
        "wing attack" to 2,
        "peck" to 2,
        "poison sting" to 2,
        "thunder shock" to 2,
        "fairy wind" to 2,
        "bullet punch" to 2,
        "fire fang" to 2,
        "vine whip" to 2,
        "karate chop" to 2,
        "low kick" to 2,
        "ice fang" to 2,
        "thunder fang" to 2,
        "metal claw" to 2,
        "metal sound" to 2,
        "sucker punch" to 2,
        "poison jab" to 2,
        "spark" to 2,
        "leafage" to 2,
        "steel wing" to 2,
        "acid" to 2,
        "feint attack" to 2,
        "frost breath" to 2,
        "pound" to 2,
        "razor leaf" to 2,
        "psywave" to 1,
        "force palm" to 3,
        "dragon tail" to 3,
        "waterfall" to 3,
        "fire spin" to 3,
        "snarl" to 3,
        "geomancy" to 3,
        "mud-slap" to 3,
        "mud slap" to 3,
        "charm" to 3,
        "double kick" to 3,
        "air slash" to 3,
        "ice shard" to 3,
        "bubble" to 3,
        "rollout" to 3,
        "smack down" to 3,
        "astonish" to 3,
        "hex" to 3,
        "magical leaf" to 3,
        "bullet seed" to 3,
        "rock throw" to 2,
        "water shuriken" to 3,
        "charge beam" to 3,
        "extrasensory" to 3,
        "hidden power" to 3,
        "infestation" to 3,
        "iron tail" to 3,
        "present" to 3,
        "rock smash" to 3,
        "struggle bug" to 3,
        "take down" to 3,
        "zen headbutt" to 3,
        "gust" to 4,
        "confusion" to 4,
        "volt switch" to 4,
        "splash" to 4,
        "yawn" to 4,
        "incinerate" to 5
    )

    val POKEMON_META_DATABASE: List<PokemonMeta> = listOf<PokemonMeta>(
        // --- Multi-Form & Regional Variants ---
        PokemonMeta("Zacian (Crowned)", "zacian_crowned", "zacian", "Crowned", listOf("fairy", "steel"), 4620, "Metal Claw", 2, "Behemoth Blade", "Close Combat", 52, 48, atk = 332.0, def = 240.0, hp = 192, glRank = 400, ulRank = 300, mlRank = 2, chargedMove3 = "Play Rough", isRawBaseStats = true, defaultIvsGl = "7/9/12", defaultIvsUl = "6/13/15"),
        PokemonMeta("Zacian (Hero)", "zacian_hero", "zacian", "Hero", listOf("fairy"), 4329, "Quick Attack", 2, "Close Combat", "Play Rough", 44, 42, atk = 254.0, def = 236.0, hp = 192, glRank = 420, ulRank = 310, mlRank = 18, chargedMove3 = "Wild Charge", isRawBaseStats = true, defaultIvsGl = "5/7/14", defaultIvsUl = "5/10/13"),
        PokemonMeta("Zamazenta (Crowned)", "zamazenta_crowned", "zamazenta", "Crowned", listOf("fighting", "steel"), 4620, "Metal Claw", 2, "Behemoth Bash", "Close Combat", 46, 48, atk = 250.0, def = 292.0, hp = 192, glRank = 390, ulRank = 280, mlRank = 12, chargedMove3 = "Moonblast", isRawBaseStats = true, defaultIvsGl = "6/13/14", defaultIvsUl = "6/7/14"),
        PokemonMeta("Zamazenta (Hero)", "zamazenta_hero", "zamazenta", "Hero", listOf("fighting"), 4329, "Snarl", 3, "Close Combat", "Crunch", 46, 32, atk = 254.0, def = 236.0, hp = 192, glRank = 410, ulRank = 290, mlRank = 20, chargedMove3 = "Moonblast", isRawBaseStats = true, defaultIvsGl = "5/7/14", defaultIvsUl = "5/10/13"),
        PokemonMeta("Keldeo (Resolute)", "keldeo_resolute", "keldeo", "Resolute", listOf("water", "fighting"), 4181, "Low Kick", 2, "Secret Sword", "Aqua Jet", 42, 38, atk = 260.0, def = 192.0, hp = 209, glRank = 140, ulRank = 65, mlRank = 14, chargedMove3 = "Hydro Pump", isRawBaseStats = true, defaultIvsGl = "12/12/13", defaultIvsUl = "11/14/13"),
        PokemonMeta("Keldeo (Ordinary)", "keldeo_ordinary", "keldeo", "Ordinary", listOf("water", "fighting"), 4181, "Low Kick", 2, "Sacred Sword", "Aqua Jet", 38, 38, atk = 260.0, def = 192.0, hp = 209, glRank = 150, ulRank = 70, mlRank = 19, chargedMove3 = "Hydro Pump", isRawBaseStats = true, defaultIvsGl = "0/0/0", defaultIvsUl = "11/14/13"),
        PokemonMeta("Giratina (Origin)", "giratina_origin", "giratina", "Origin", listOf("ghost", "dragon"), 4164, "Shadow Claw", 2, "Shadow Ball", "Ominous Wind", 46, 22, atk = 225.0, def = 187.0, hp = 284, glRank = 180, ulRank = 35, mlRank = 9, isRawBaseStats = true, defaultIvsGl = "7/9/14", defaultIvsUl = "6/14/9"),
        PokemonMeta("Giratina (Altered)", "giratina_altered", "giratina", "Altered", listOf("ghost", "dragon"), 3820, "Shadow Claw", 2, "Dragon Claw", "Ancient Power", 28, 26, atk = 187.0, def = 225.0, hp = 284, glRank = 190, ulRank = 3, mlRank = 26, isRawBaseStats = true, defaultIvsGl = "6/15/6", defaultIvsUl = "5/15/8"),
        PokemonMeta("Ninetales (Alolan)", "ninetales_alolan", "ninetales", "Alolan", listOf("ice", "fairy"), 2610, "Powder Snow", 2, "Weather Ball (Ice)", "Chilling Water", 34, 46, atk = 170.0, def = 193.0, hp = 177, glRank = 28, ulRank = 25, mlRank = 320, chargedMove3 = "Psyshock", isRawBaseStats = true, defaultIvsGl = "5/15/15", defaultIvsUl = "13/15/14"),
        PokemonMeta("Kanto Ninetales", "ninetales", "ninetales", "Kanto", listOf("fire"), 1498, "Fire Spin", 3, "Weather Ball (Fire)", "Scorching Sands", 34, 44, atk = 169.0, def = 190.0, hp = 177, glRank = 11, ulRank = 34, mlRank = 350, chargedMove3 = "Overheat", isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "12/15/14"),
        PokemonMeta("Mewtwo (Armored)", "mewtwo_armored", "mewtwo", "Armored", listOf("psychic"), 2499, "Confusion", 4, "Psystrike", "Dynamic Punch", 45, 45, atk = 182.0, def = 278.0, hp = 214, glRank = 420, ulRank = 32, mlRank = 180, chargedMove3 = "Earthquake", isRawBaseStats = true, defaultIvsGl = "10/15/15", defaultIvsUl = "1/15/15"),
        PokemonMeta("Deoxys (Defense)", "deoxys_defense", "deoxys", "Defense", listOf("psychic"), 2570, "Counter", 2, "Psycho Boost", "Thunderbolt", 36, 44, atk = 144.0, def = 330.0, hp = 137, glRank = 24, ulRank = 48, mlRank = 390, isRawBaseStats = true, defaultIvsGl = "12/12/15", defaultIvsUl = "11/13/14"),
        PokemonMeta("Deoxys (Normal)", "deoxys_normal", "deoxys", "Normal", listOf("psychic"), 3573, "Counter", 2, "Psycho Boost", "Thunderbolt", 48, 56, atk = 345.0, def = 115.0, hp = 137, glRank = 650, ulRank = 600, mlRank = 450, isRawBaseStats = true, defaultIvsGl = "11/11/14", defaultIvsUl = "12/13/11"),
        PokemonMeta("Dialga (Origin)", "dialga_origin", "dialga", "Origin", listOf("steel", "dragon"), 4624, "Dragon Breath", 1, "Roar of Time", "Iron Head", 52, 34, atk = 270.0, def = 225.0, hp = 205, glRank = 350, ulRank = 240, mlRank = 3, isRawBaseStats = true, defaultIvsGl = "5/15/8", defaultIvsUl = "7/14/14"),
        PokemonMeta("Dialga", "dialga", "dialga", "Altered", listOf("steel", "dragon"), 4565, "Dragon Breath", 1, "Draco Meteor", "Iron Head", 50, 32, atk = 275.0, def = 211.0, hp = 205, glRank = 360, ulRank = 250, mlRank = 14, isRawBaseStats = true, defaultIvsGl = "7/11/14", defaultIvsUl = "6/14/12"),
        PokemonMeta("Palkia (Origin)", "palkia_origin", "palkia", "Origin", listOf("water", "dragon"), 4683, "Dragon Breath", 1, "Spacial Rend", "Aqua Tail", 46, 28, atk = 286.0, def = 223.0, hp = 189, glRank = 330, ulRank = 210, mlRank = 1, isRawBaseStats = true, defaultIvsGl = "7/15/13", defaultIvsUl = "11/13/15"),
        PokemonMeta("Palkia", "palkia", "palkia", "Altered", listOf("water", "dragon"), 4512, "Dragon Breath", 1, "Aqua Tail", "Draco Meteor", 28, 52, atk = 280.0, def = 215.0, hp = 189, glRank = 340, ulRank = 230, mlRank = 22, isRawBaseStats = true, defaultIvsGl = "5/15/4", defaultIvsUl = "5/10/13"),
        PokemonMeta("Landorus (Therian)", "landorus_therian", "landorus", "Therian", listOf("ground", "flying"), 4434, "Mud Shot", 2, "Sandsear Storm", "Stone Edge", 42, 46, atk = 289.0, def = 179.0, hp = 205, glRank = 280, ulRank = 190, mlRank = 5, isRawBaseStats = true, defaultIvsGl = "6/9/15", defaultIvsUl = "6/15/12"),
        PokemonMeta("Landorus (Incarnate)", "landorus", "landorus", "Incarnate", listOf("ground", "flying"), 4057, "Mud Shot", 2, "Earth Power", "Rock Slide", 44, 36, atk = 261.0, def = 182.0, hp = 205, glRank = 310, ulRank = 210, mlRank = 42, isRawBaseStats = true, defaultIvsGl = "10/13/14", defaultIvsUl = "5/8/11"),
        PokemonMeta("Necrozma (Dusk Mane)", "necrozma_dusk_mane", "necrozma", "Dusk Mane", listOf("psychic", "steel"), 4634, "Shadow Claw", 2, "Sunsteel Strike", "Dark Pulse", 54, 40, atk = 277.0, def = 220.0, hp = 200, glRank = 400, ulRank = 280, mlRank = 4, isRawBaseStats = true, defaultIvsGl = "4/9/14", defaultIvsUl = "4/15/9"),
        PokemonMeta("Necrozma (Dawn Wings)", "necrozma_dawn_wings", "necrozma", "Dawn Wings", listOf("psychic", "ghost"), 4634, "Shadow Claw", 2, "Moongeist Beam", "Dark Pulse", 54, 40, atk = 277.0, def = 220.0, hp = 200, glRank = 405, ulRank = 285, mlRank = 6, isRawBaseStats = true, defaultIvsGl = "4/9/14", defaultIvsUl = "4/15/9"),
        PokemonMeta("Necrozma", "necrozma", "necrozma", "Base", listOf("psychic"), 4163, "Shadow Claw", 2, "Dark Pulse", "Iron Head", 38, 30, atk = 251.0, def = 195.0, hp = 219, glRank = 450, ulRank = 310, mlRank = 65, isRawBaseStats = true, defaultIvsGl = "4/13/13", defaultIvsUl = "4/11/15"),
        PokemonMeta("Kyurem (Black)", "kyurem_black", "kyurem", "Black", listOf("dragon", "ice"), 4605, "Shadow Claw", 2, "Freeze Shock", "Fusion Bolt", 58, 48, atk = 310.0, def = 183.0, hp = 245, glRank = 200, ulRank = 80, mlRank = 1, chargedMove3 = "Outrage", isRawBaseStats = true, defaultIvsGl = "7/10/8", defaultIvsUl = "9/13/14"),
        PokemonMeta("Kyurem (White)", "kyurem_white", "kyurem", "White", listOf("dragon", "ice"), 4605, "Dragon Breath", 1, "Ice Burn", "Fusion Flare", 58, 48, atk = 310.0, def = 183.0, hp = 245, glRank = 210, ulRank = 85, mlRank = 2, chargedMove3 = "Blizzard", isRawBaseStats = true, defaultIvsGl = "7/10/8", defaultIvsUl = "9/13/14"),
        PokemonMeta("Kyurem", "kyurem", "kyurem", "Base", listOf("dragon", "ice"), 4041, "Dragon Breath", 1, "Glaciate", "Dragon Claw", 38, 30, atk = 246.0, def = 170.0, hp = 245, glRank = 310, ulRank = 95, mlRank = 18, chargedMove3 = "Blizzard", isRawBaseStats = true, defaultIvsGl = "9/15/14", defaultIvsUl = "5/8/14"),
        PokemonMeta("Enamorus (Incarnate)", "enamorus", "enamorus", "Incarnate", listOf("fairy", "flying"), 3873, "Fairy Wind", 2, "Fly", "Dazzling Gleam", 42, 48, atk = 281.0, def = 162.0, hp = 179, glRank = 280, ulRank = 130, mlRank = 17, isRawBaseStats = true, defaultIvsGl = "7/13/11", defaultIvsUl = "5/13/9"),
        PokemonMeta("Enamorus (Therian)", "enamorus_therian", "enamorus", "Therian", listOf("fairy", "flying"), 3873, "Fairy Wind", 2, "Fly", "Moonblast", 42, 50, atk = 250.0, def = 201.0, hp = 179, glRank = 290, ulRank = 140, mlRank = 25, isRawBaseStats = true, defaultIvsGl = "4/9/11", defaultIvsUl = "6/15/11"),
        PokemonMeta("Urshifu (Single Strike)", "urshifu_single", "urshifu", "Single", listOf("fighting", "dark"), 4077, "Counter", 2, "Dynamic Punch", "Payback", 44, 52, atk = 254.0, def = 177.0, hp = 225, glRank = 210, ulRank = 110, mlRank = 22, isRawBaseStats = true, defaultIvsGl = "10/12/10", defaultIvsUl = "13/13/14"),
        PokemonMeta("Urshifu (Rapid Strike)", "urshifu_rapid", "urshifu", "Rapid", listOf("fighting", "water"), 4077, "Counter", 2, "Aqua Jet", "Close Combat", 34, 48, atk = 254.0, def = 177.0, hp = 225, glRank = 215, ulRank = 115, mlRank = 24, isRawBaseStats = true, defaultIvsGl = "10/12/10", defaultIvsUl = "13/13/14"),
        PokemonMeta("Sandslash (Alolan)", "sandslash_alolan", "sandslash", "Alolan", listOf("ice", "steel"), 2432, "Powder Snow", 2, "Ice Punch", "Drill Run", 32, 42, atk = 177.0, def = 195.0, hp = 181, glRank = 9, ulRank = 16, mlRank = 350, isRawBaseStats = true, defaultIvsGl = "4/13/15", defaultIvsUl = "4/12/15"),
        PokemonMeta("Sandslash", "sandslash", "sandslash", "Kanto", listOf("ground"), 2374, "Mud Shot", 2, "Scorching Sands", "Night Slash", 42, 28, atk = 182.0, def = 175.0, hp = 181, glRank = 48, ulRank = 75, mlRank = 380, isRawBaseStats = true, defaultIvsGl = "4/15/13", defaultIvsUl = "4/13/14"),
        PokemonMeta("Marowak (Alolan)", "marowak_alolan", "marowak", "Alolan", listOf("fire", "ghost"), 1835, "Fire Spin", 3, "Bone Club", "Shadow Bone", 28, 44, atk = 144.0, def = 186.0, hp = 155, glRank = 35, ulRank = 310, mlRank = 450, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Marowak", "marowak", "marowak", "Kanto", listOf("ground"), 1835, "Mud-Slap", 3, "Bone Club", "Rock Slide", 28, 40, atk = 144.0, def = 186.0, hp = 155, glRank = 12, ulRank = 290, mlRank = 440, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Stunfisk (Galarian)", "stunfisk_galarian", "stunfisk", "Galarian", listOf("ground", "steel"), 2445, "Mud Shot", 2, "Rock Slide", "Earthquake", 38, 52, atk = 144.0, def = 171.0, hp = 240, glRank = 30, ulRank = 28, mlRank = 340, isRawBaseStats = true, defaultIvsGl = "5/15/13", defaultIvsUl = "15/15/15"),
        PokemonMeta("Stunfisk", "stunfisk", "stunfisk", "Unovan", listOf("ground", "electric"), 2445, "Thunder Shock", 2, "Mud Bomb", "Discharge", 34, 38, atk = 144.0, def = 171.0, hp = 240, glRank = 26, ulRank = 34, mlRank = 350, isRawBaseStats = true, defaultIvsGl = "5/15/13", defaultIvsUl = "15/15/15"),
        PokemonMeta("Muk (Alolan)", "muk_alolan", "muk", "Alolan", listOf("poison", "dark"), 2757, "Poison Jab", 2, "Dark Pulse", "Acid Spray", 40, 20, atk = 190.0, def = 172.0, hp = 233, glRank = 95, ulRank = 22, mlRank = 180, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "4/15/15"),
        PokemonMeta("Muk", "muk", "muk", "Kanto", listOf("poison"), 2757, "Poison Jab", 2, "Thunder Punch", "Dark Pulse", 32, 40, atk = 190.0, def = 172.0, hp = 233, glRank = 110, ulRank = 36, mlRank = 190, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "4/15/15"),
        PokemonMeta("Weezing (Galarian)", "weezing_galarian", "weezing", "Galarian", listOf("poison", "fairy"), 2488, "Fairy Wind", 2, "Brutal Swing", "Overheat", 34, 62, atk = 174.0, def = 197.0, hp = 163, glRank = 25, ulRank = 11, mlRank = 290, isRawBaseStats = true, defaultIvsGl = "4/14/13", defaultIvsUl = "12/14/13"),
        PokemonMeta("Weezing", "weezing", "weezing", "Kanto", listOf("poison"), 2488, "Tackle", 1, "Sludge Bomb", "Dark Pulse", 40, 40, atk = 174.0, def = 197.0, hp = 163, glRank = 240, ulRank = 210, mlRank = 420, isRawBaseStats = true, defaultIvsGl = "4/14/13", defaultIvsUl = "15/15/15"),
        PokemonMeta("Qwilfish (Hisuian)", "qwilfish_hisuian", "qwilfish", "Hisuian", listOf("dark", "poison"), 2290, "Poison Sting", 2, "Aqua Tail", "Shadow Ball", 30, 44, atk = 184.0, def = 151.0, hp = 163, glRank = 36, ulRank = 90, mlRank = 380, isRawBaseStats = true, defaultIvsGl = "4/14/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Qwilfish", "qwilfish", "qwilfish", "Johto", listOf("water", "poison"), 2290, "Poison Sting", 2, "Aqua Tail", "Sludge Wave", 30, 48, atk = 184.0, def = 138.0, hp = 163, glRank = 92, ulRank = 180, mlRank = 420, isRawBaseStats = true, defaultIvsGl = "4/14/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Tornadus (Therian)", "tornadus_therian", "tornadus", "Therian", listOf("flying"), 3635, "Gust", 4, "Bleakwind Storm", "Focus Blast", 44, 60, atk = 238.0, def = 189.0, hp = 188, glRank = 260, ulRank = 160, mlRank = 55, isRawBaseStats = true, defaultIvsGl = "6/13/14", defaultIvsUl = "6/14/13"),
        PokemonMeta("Tornadus (Incarnate)", "tornadus_incarnate", "tornadus", "Incarnate", listOf("flying"), 3782, "Air Slash", 3, "Bleakwind Storm", "Crunch", 44, 34, atk = 266.0, def = 164.0, hp = 188, glRank = 310, ulRank = 190, mlRank = 75, isRawBaseStats = true, defaultIvsGl = "6/13/14", defaultIvsUl = "6/14/13"),
        PokemonMeta("Thundurus (Therian)", "thundurus_therian", "thundurus", "Therian", listOf("electric", "flying"), 4137, "Volt Switch", 4, "Wildbolt Storm", "Focus Blast", 46, 60, atk = 295.0, def = 161.0, hp = 188, glRank = 320, ulRank = 180, mlRank = 48, isRawBaseStats = true, defaultIvsGl = "6/13/14", defaultIvsUl = "6/14/13"),
        PokemonMeta("Thundurus (Incarnate)", "thundurus_incarnate", "thundurus", "Incarnate", listOf("electric", "flying"), 3782, "Thunder Shock", 2, "Wildbolt Storm", "Crunch", 46, 34, atk = 266.0, def = 164.0, hp = 188, glRank = 290, ulRank = 175, mlRank = 65, isRawBaseStats = true, defaultIvsGl = "6/13/14", defaultIvsUl = "6/14/13"),
        PokemonMeta("Deoxys (Attack)", "deoxys_attack", "deoxys", "Attack", listOf("psychic"), 2916, "Poison Jab", 2, "Psycho Boost", "Dark Pulse", 48, 42, atk = 414.0, def = 46.0, hp = 137, glRank = 720, ulRank = 680, mlRank = 520, isRawBaseStats = true, defaultIvsGl = "10/14/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Deoxys (Speed)", "deoxys_speed", "deoxys", "Speed", listOf("psychic"), 3264, "Psycho Cut", 2, "Psycho Boost", "Thunderbolt", 38, 44, atk = 230.0, def = 218.0, hp = 137, glRank = 120, ulRank = 110, mlRank = 220, isRawBaseStats = true, defaultIvsGl = "10/14/14", defaultIvsUl = "10/15/14"),
        PokemonMeta("Hoopa (Confined)", "hoopa", "hoopa", "Confined", listOf("psychic", "ghost"), 3797, "Confusion", 4, "Shadow Ball", "Psybeam", 46, 36, atk = 261.0, def = 187.0, hp = 173, glRank = 320, ulRank = 190, mlRank = 75, isRawBaseStats = true, defaultIvsGl = "10/14/14", defaultIvsUl = "10/15/14"),
        PokemonMeta("Hoopa (Unbound)", "hoopa_unbound", "hoopa", "Unbound", listOf("psychic", "dark"), 4530, "Astonish", 3, "Dark Pulse", "Shadow Ball", 42, 46, atk = 311.0, def = 191.0, hp = 173, glRank = 340, ulRank = 210, mlRank = 42, isRawBaseStats = true, defaultIvsGl = "10/14/14", defaultIvsUl = "10/15/14"),
        PokemonMeta("Moltres (Galarian)", "moltres_galarian", "moltres", "Galarian", listOf("dark", "flying"), 3580, "Sucker Punch", 2, "Payback", "Brave Bird", 50, 52, atk = 202.0, def = 231.0, hp = 207, glRank = 28, ulRank = 8, mlRank = 120, isRawBaseStats = true, defaultIvsGl = "4/14/15", defaultIvsUl = "4/13/15"),
        PokemonMeta("Moltres", "moltres", "moltres", "Kanto", listOf("fire", "flying"), 3917, "Wing Attack", 2, "Sky Attack", "Overheat", 36, 60, atk = 251.0, def = 181.0, hp = 207, glRank = 190, ulRank = 110, mlRank = 95, isRawBaseStats = true, defaultIvsGl = "5/13/14", defaultIvsUl = "5/14/14"),
        PokemonMeta("Zapdos (Galarian)", "zapdos_galarian", "zapdos", "Galarian", listOf("fighting", "flying"), 4010, "Counter", 2, "Close Combat", "Brave Bird", 48, 52, atk = 252.0, def = 189.0, hp = 207, glRank = 65, ulRank = 42, mlRank = 85, isRawBaseStats = true, defaultIvsGl = "4/14/14", defaultIvsUl = "5/14/14"),
        PokemonMeta("Zapdos", "zapdos", "zapdos", "Kanto", listOf("electric", "flying"), 3987, "Thunder Shock", 2, "Drill Peck", "Thunderbolt", 34, 44, atk = 253.0, def = 185.0, hp = 207, glRank = 140, ulRank = 85, mlRank = 110, isRawBaseStats = true, defaultIvsGl = "5/14/13", defaultIvsUl = "6/13/14"),
        PokemonMeta("Articuno (Galarian)", "articuno_galarian", "articuno", "Galarian", listOf("psychic", "flying"), 4030, "Psycho Cut", 2, "Brave Bird", "Ancient Power", 52, 26, atk = 250.0, def = 197.0, hp = 207, glRank = 130, ulRank = 95, mlRank = 125, isRawBaseStats = true, defaultIvsGl = "5/14/13", defaultIvsUl = "6/13/14"),
        PokemonMeta("Articuno", "articuno", "articuno", "Kanto", listOf("ice", "flying"), 3450, "Ice Shard", 3, "Icy Wind", "Hurricane", 30, 52, atk = 192.0, def = 236.0, hp = 207, glRank = 160, ulRank = 75, mlRank = 160, isRawBaseStats = true, defaultIvsGl = "5/14/15", defaultIvsUl = "5/13/15"),
        PokemonMeta("Slowbro (Galarian)", "slowbro_galarian", "slowbro", "Galarian", listOf("poison", "psychic"), 2777, "Poison Jab", 2, "Surf", "Sludge Bomb", 34, 42, atk = 182.0, def = 156.0, hp = 216, glRank = 85, ulRank = 90, mlRank = 310, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "12/15/14"),
        PokemonMeta("Slowbro", "slowbro", "slowbro", "Kanto", listOf("water", "psychic"), 2877, "Water Gun", 1, "Surf", "Ice Beam", 34, 38, atk = 177.0, def = 180.0, hp = 216, glRank = 120, ulRank = 140, mlRank = 340, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "12/15/14"),
        PokemonMeta("Slowking (Galarian)", "slowking_galarian", "slowking", "Galarian", listOf("poison", "psychic"), 2777, "Acid", 2, "Surf", "Shadow Ball", 34, 44, atk = 190.0, def = 180.0, hp = 216, glRank = 110, ulRank = 120, mlRank = 330, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "12/15/14"),
        PokemonMeta("Slowking", "slowking", "slowking", "Johto", listOf("water", "psychic"), 2877, "Confusion", 4, "Surf", "Blizzard", 34, 52, atk = 177.0, def = 180.0, hp = 216, glRank = 170, ulRank = 190, mlRank = 360, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "12/15/14"),
        PokemonMeta("Electrode (Hisuian)", "electrode_hisuian", "electrode", "Hisuian", listOf("electric", "grass"), 2374, "Thunder Shock", 2, "Energy Ball", "Wild Charge", 42, 48, atk = 176.0, def = 176.0, hp = 155, glRank = 75, ulRank = 150, mlRank = 390, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Electrode", "electrode", "electrode", "Kanto", listOf("electric"), 2374, "Volt Switch", 4, "Discharge", "Foul Play", 34, 36, atk = 173.0, def = 173.0, hp = 155, glRank = 125, ulRank = 210, mlRank = 410, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Corsola (Galarian)", "corsola_galarian", "corsola", "Galarian", listOf("ghost"), 1824, "Astonish", 3, "Night Shade", "Power Gem", 34, 42, atk = 113.0, def = 182.0, hp = 155, glRank = 14, ulRank = 260, mlRank = 460, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Corsola", "corsola", "corsola", "Johto", listOf("water", "rock"), 1558, "Bubble", 3, "Power Gem", "Rock Blast", 42, 26, atk = 118.0, def = 156.0, hp = 163, glRank = 280, ulRank = 420, mlRank = 500, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Shaymin (Sky)", "shaymin_sky", "shaymin", "Sky", listOf("grass", "flying"), 4067, "Magical Leaf", 3, "Energy Ball", "Grass Knot", 42, 44, atk = 261.0, def = 166.0, hp = 225, glRank = 240, ulRank = 140, mlRank = 52, isRawBaseStats = true, defaultIvsGl = "10/14/14", defaultIvsUl = "10/15/15"),
        PokemonMeta("Shaymin (Land)", "shaymin_land", "shaymin", "Land", listOf("grass"), 3691, "Magical Leaf", 3, "Energy Ball", "Grass Knot", 42, 44, atk = 210.0, def = 210.0, hp = 225, glRank = 220, ulRank = 150, mlRank = 90, isRawBaseStats = true, defaultIvsGl = "10/14/14", defaultIvsUl = "10/15/15"),
        PokemonMeta("Meloetta (Pirouette)", "meloetta_pirouette", "meloetta", "Pirouette", listOf("normal", "fighting"), 4490, "Quick Attack", 2, "Close Combat", "Psyshock", 48, 34, atk = 269.0, def = 188.0, hp = 225, glRank = 270, ulRank = 130, mlRank = 35, isRawBaseStats = true, defaultIvsGl = "12/14/10", defaultIvsUl = "10/12/14"),

        // --- User Custom Great & Ultra League Team Pokémon ---
        PokemonMeta("Fearow", "fearow", "fearow", "Base", listOf("normal", "flying"), 1500, "Peck", 2, "Drill Run", "Drill Peck", 42, 34, atk = 182.0, def = 133.0, hp = 163, glRank = 85, ulRank = 250, mlRank = 420, isRawBaseStats = true, defaultIvsGl = "4/15/13", defaultIvsUl = "15/15/15"),
        PokemonMeta("Shadow Pidgeot", "pidgeot_shadow", "pidgeot", "Shadow", listOf("normal", "flying"), 1490, "Gust", 4, "Twister", "Brave Bird", 28, 62, atk = 166.0, def = 154.0, hp = 195, glRank = 28, ulRank = 18, mlRank = 310, isRawBaseStats = true, defaultIvsGl = "4/14/12", defaultIvsUl = "15/15/15"),
        PokemonMeta("Pidgeot", "pidgeot", "pidgeot", "Base", listOf("normal", "flying"), 1490, "Gust", 4, "Twister", "Brave Bird", 24, 52, atk = 166.0, def = 154.0, hp = 195, glRank = 32, ulRank = 15, mlRank = 300, isRawBaseStats = true, defaultIvsGl = "4/14/12", defaultIvsUl = "15/15/15"),
        PokemonMeta("Zygarde (Complete)", "zygarde_complete", "zygarde", "Complete", listOf("dragon", "ground"), 4208, "Dragon Tail", 3, "Crunch", "Earthquake", 32, 52, atk = 184.0, def = 207.0, hp = 389, glRank = 80, ulRank = 1, mlRank = 5, isRawBaseStats = true, defaultIvsGl = "0/0/0", defaultIvsUl = "13/10/15"),
        PokemonMeta("Zygarde (50% Forme)", "zygarde", "zygarde", "50% Forme", listOf("dragon", "ground"), 3853, "Dragon Tail", 3, "Crunch", "Earthquake", 32, 52, atk = 184.0, def = 207.0, hp = 216, glRank = 55, ulRank = 45, mlRank = 60, isRawBaseStats = true, defaultIvsGl = "2/15/14", defaultIvsUl = "1/15/15"),
        PokemonMeta("Zygarde (10% Forme)", "zygarde_10", "zygarde", "10% Forme", listOf("dragon", "ground"), 1498, "Dragon Tail", 3, "Crunch", "Earthquake", 32, 52, atk = 205.0, def = 173.0, hp = 144, glRank = 155, ulRank = 220, mlRank = 350, isRawBaseStats = true, defaultIvsGl = "2/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Corviknight", "corviknight", "corviknight", "Base", listOf("flying", "steel"), 2499, "Sand Attack", 1, "Air Cutter", "Iron Head", 32, 34, atk = 163.0, def = 192.0, hp = 221, glRank = 14, ulRank = 7, mlRank = 120, chargedMove3 = "Sky Attack", isRawBaseStats = true, defaultIvsGl = "4/12/14", defaultIvsUl = "4/14/13"),
        PokemonMeta("Mimikyu", "mimikyu", "mimikyu", "Disguised", listOf("ghost", "fairy"), 2497, "Shadow Claw", 2, "Shadow Sneak", "Play Rough", 44, 28, atk = 177.0, def = 199.0, hp = 146, glRank = 40, ulRank = 25, mlRank = 210, isRawBaseStats = true, defaultIvsGl = "4/14/15", defaultIvsUl = "13/15/15"),
        PokemonMeta("Aegislash", "aegislash", "aegislash", "Shield", listOf("steel", "ghost"), 1499, "Psycho Cut", 2, "Shadow Ball", "Flash Cannon", 46, 52, atk = 97.0, def = 291.0, hp = 155, glRank = 16, ulRank = 30, mlRank = 240, chargedMove3 = "Gyro Ball", isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Cramorant", "cramorant", "cramorant", "Gulping", listOf("flying", "water"), 1499, "Wing Attack", 2, "Drill Peck", "Feather Dance", 34, 42, atk = 173.0, def = 163.0, hp = 172, glRank = 26, ulRank = 38, mlRank = 320, chargedMove3 = "Hydro Pump", isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "15/15/15"),

        // --- Master League Core Meta ---
        PokemonMeta("Lugia", "lugia", "lugia", "Base", listOf("psychic", "flying"), 4179, "Dragon Tail", 3, "Aeroblast", "Earth Power", 54, 34, atk = 193.0, def = 310.0, hp = 235, glRank = 75, ulRank = 45, mlRank = 12, isRawBaseStats = true, defaultIvsGl = "5/13/12", defaultIvsUl = "5/13/12"),
        PokemonMeta("Kyogre", "kyogre", "kyogre", "Base", listOf("water"), 4652, "Waterfall", 3, "Origin Pulse", "Avalanche", 56, 40, atk = 270.0, def = 228.0, hp = 205, glRank = 310, ulRank = 180, mlRank = 10, isRawBaseStats = true, defaultIvsGl = "6/14/5", defaultIvsUl = "4/9/12"),
        PokemonMeta("Groudon", "groudon", "groudon", "Base", listOf("ground"), 4652, "Mud Shot", 2, "Precipice Blades", "Fire Punch", 55, 26, atk = 270.0, def = 228.0, hp = 205, glRank = 300, ulRank = 175, mlRank = 11, isRawBaseStats = true, defaultIvsGl = "6/14/5", defaultIvsUl = "4/9/12"),
        PokemonMeta("Ho-Oh", "ho_oh", "ho-oh", "Base", listOf("fire", "flying"), 4367, "Incinerate", 5, "Sacred Fire", "Brave Bird", 54, 52, atk = 239.0, def = 244.0, hp = 214, glRank = 140, ulRank = 70, mlRank = 7, isRawBaseStats = true, defaultIvsGl = "7/13/15", defaultIvsUl = "5/15/13"),
        PokemonMeta("Yveltal", "yveltal", "yveltal", "Base", listOf("dark", "flying"), 4275, "Snarl", 3, "Dark Pulse", "Oblivion Wing", 42, 42, atk = 250.0, def = 185.0, hp = 246, glRank = 260, ulRank = 95, mlRank = 8, isRawBaseStats = true, defaultIvsGl = "7/13/11", defaultIvsUl = "4/14/8"),
        PokemonMeta("Xerneas", "xerneas", "xerneas", "Base", listOf("fairy"), 4275, "Geomancy", 3, "Close Combat", "Moonblast", 44, 48, atk = 250.0, def = 185.0, hp = 246, glRank = 270, ulRank = 98, mlRank = 13, isRawBaseStats = true, defaultIvsGl = "7/13/11", defaultIvsUl = "4/14/8"),
        PokemonMeta("Solgaleo", "solgaleo", "solgaleo", "Base", listOf("psychic", "steel"), 4545, "Fire Spin", 3, "Psychic Fangs", "Iron Head", 24, 32, atk = 255.0, def = 191.0, hp = 264, glRank = 290, ulRank = 120, mlRank = 15, isRawBaseStats = true, defaultIvsGl = "4/15/12", defaultIvsUl = "5/13/5"),
        PokemonMeta("Lunala", "lunala", "lunala", "Base", listOf("psychic", "ghost"), 4545, "Shadow Claw", 2, "Shadow Ball", "Moonblast", 46, 48, atk = 255.0, def = 191.0, hp = 264, glRank = 310, ulRank = 140, mlRank = 18, isRawBaseStats = true, defaultIvsGl = "4/15/12", defaultIvsUl = "5/13/5"),
        PokemonMeta("Mewtwo", "mewtwo", "mewtwo", "Base", listOf("psychic"), 4724, "Psycho Cut", 2, "Psystrike", "Shadow Ball", 48, 44, atk = 300.0, def = 182.0, hp = 214, glRank = 380, ulRank = 210, mlRank = 8, isRawBaseStats = true, defaultIvsGl = "4/14/13", defaultIvsUl = "8/13/14"),
        PokemonMeta("Mew", "mew", "mew", "Base", listOf("psychic"), 3691, "Shadow Claw", 2, "Psyshock", "Wild Charge", 38, 45, atk = 210.0, def = 210.0, hp = 225, glRank = 92, ulRank = 78, mlRank = 58, chargedMove3 = "Surf", isRawBaseStats = true, defaultIvsGl = "10/15/13", defaultIvsUl = "10/15/15"),
        PokemonMeta("Rhyperior", "rhyperior", "rhyperior", "Base", listOf("ground", "rock"), 4221, "Mud-Slap", 3, "Rock Wrecker", "Breaking Swipe", 52, 25, atk = 241.0, def = 190.0, hp = 251, glRank = 210, ulRank = 110, mlRank = 9, isRawBaseStats = true, defaultIvsGl = "4/12/8", defaultIvsUl = "5/14/14"),
        PokemonMeta("Dragonite", "dragonite", "dragonite", "Base", listOf("dragon", "flying"), 4287, "Dragon Breath", 1, "Dragon Claw", "Superpower", 30, 42, atk = 263.0, def = 198.0, hp = 209, glRank = 95, ulRank = 52, mlRank = 19, isRawBaseStats = true, defaultIvsGl = "4/13/14", defaultIvsUl = "5/15/13"),
        PokemonMeta("Garchomp", "garchomp", "garchomp", "Base", listOf("dragon", "ground"), 4479, "Mud Shot", 2, "Earth Power", "Outrage", 48, 48, atk = 261.0, def = 193.0, hp = 239, glRank = 220, ulRank = 130, mlRank = 24, isRawBaseStats = true, defaultIvsGl = "4/10/14", defaultIvsUl = "4/15/14"),
        PokemonMeta("Metagross", "metagross", "metagross", "Base", listOf("steel", "psychic"), 4286, "Bullet Punch", 2, "Meteor Mash", "Earthquake", 48, 52, atk = 257.0, def = 228.0, hp = 190, glRank = 290, ulRank = 160, mlRank = 25, isRawBaseStats = true, defaultIvsGl = "4/12/15", defaultIvsUl = "5/14/15"),
        PokemonMeta("Melmetal", "melmetal", "melmetal", "Base", listOf("steel"), 4144, "Thunder Shock", 2, "Superpower", "Rock Slide", 42, 34, atk = 226.0, def = 190.0, hp = 264, glRank = 130, ulRank = 65, mlRank = 23, isRawBaseStats = true, defaultIvsGl = "4/10/14", defaultIvsUl = "4/15/14"),
        PokemonMeta("Florges", "florges", "florges", "Base", listOf("fairy"), 3657, "Fairy Wind", 2, "Disarming Voice", "Moonblast", 30, 48, atk = 212.0, def = 244.0, hp = 186, glRank = 110, ulRank = 38, mlRank = 20, isRawBaseStats = true, defaultIvsGl = "6/13/14", defaultIvsUl = "4/13/15"),
        PokemonMeta("Primarina", "primarina", "primarina", "Base", listOf("water", "fairy"), 3618, "Charm", 3, "Hydro Cannon", "Moonblast", 42, 48, atk = 232.0, def = 195.0, hp = 190, glRank = 90, ulRank = 42, mlRank = 21, isRawBaseStats = true, defaultIvsGl = "7/15/14", defaultIvsUl = "5/14/15"),
        PokemonMeta("Mamoswine", "mamoswine", "mamoswine", "Base", listOf("ice", "ground"), 3763, "Powder Snow", 2, "Avalanche", "High Horsepower", 44, 48, atk = 247.0, def = 146.0, hp = 242, glRank = 190, ulRank = 120, mlRank = 27, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "4/14/15"),
        PokemonMeta("Excadrill", "excadrill", "excadrill", "Base", listOf("ground", "steel"), 3667, "Mud Shot", 2, "Drill Run", "Rock Slide", 40, 32, atk = 255.0, def = 129.0, hp = 242, glRank = 230, ulRank = 140, mlRank = 28, isRawBaseStats = true, defaultIvsGl = "4/14/13", defaultIvsUl = "6/15/13"),
        PokemonMeta("Reshiram", "reshiram", "reshiram", "Base", listOf("dragon", "fire"), 4565, "Dragon Breath", 1, "Fusion Flare", "Overheat", 52, 70, atk = 275.0, def = 211.0, hp = 205, glRank = 350, ulRank = 220, mlRank = 29, isRawBaseStats = true, defaultIvsGl = "7/11/14", defaultIvsUl = "6/14/12"),
        PokemonMeta("Zekrom", "zekrom", "zekrom", "Base", listOf("dragon", "electric"), 4565, "Dragon Breath", 1, "Fusion Bolt", "Crunch", 50, 32, atk = 275.0, def = 211.0, hp = 205, glRank = 345, ulRank = 215, mlRank = 30, isRawBaseStats = true, defaultIvsGl = "7/11/14", defaultIvsUl = "6/14/12"),
        PokemonMeta("Raikou", "raikou", "raikou", "Base", listOf("electric"), 3902, "Thunder Shock", 2, "Wild Charge", "Shadow Ball", 48, 44, atk = 241.0, def = 195.0, hp = 207, glRank = 180, ulRank = 115, mlRank = 45, isRawBaseStats = true, defaultIvsGl = "6/12/11", defaultIvsUl = "5/13/13"),
        PokemonMeta("Entei", "entei", "entei", "Base", listOf("fire"), 3926, "Fire Fang", 2, "Flame Charge", "Overheat", 28, 72, atk = 235.0, def = 171.0, hp = 251, glRank = 240, ulRank = 165, mlRank = 55, isRawBaseStats = true, defaultIvsGl = "7/9/11", defaultIvsUl = "6/12/12"),
        PokemonMeta("Suicune", "suicune", "suicune", "Base", listOf("water"), 3372, "Snarl", 3, "Ice Beam", "Hydro Pump", 36, 52, atk = 180.0, def = 235.0, hp = 225, glRank = 170, ulRank = 95, mlRank = 75, isRawBaseStats = true, defaultIvsGl = "5/14/14", defaultIvsUl = "5/15/12"),
        PokemonMeta("Zarude", "zarude", "zarude", "Base", listOf("dark", "grass"), 4334, "Vine Whip", 2, "Dark Pulse", "Power Whip", 40, 44, atk = 242.0, def = 215.0, hp = 233, glRank = 210, ulRank = 95, mlRank = 17, isRawBaseStats = true, defaultIvsGl = "13/11/12", defaultIvsUl = "11/12/10"),
        PokemonMeta("Meloetta", "meloetta_aria", "meloetta", "Aria", listOf("normal", "psychic"), 4490, "Quick Attack", 2, "Psyshock", "Dazzling Gleam", 34, 46, atk = 250.0, def = 225.0, hp = 225, glRank = 260, ulRank = 110, mlRank = 16, isRawBaseStats = true, defaultIvsGl = "12/14/10", defaultIvsUl = "10/12/14"),
        PokemonMeta("Ursaluna", "ursaluna", "ursaluna", "Base", listOf("ground", "normal"), 4358, "Tackle", 1, "Ice Punch", "High Horsepower", 30, 50, atk = 243.0, def = 181.0, hp = 277, glRank = 250, ulRank = 130, mlRank = 21, isRawBaseStats = true, defaultIvsGl = "4/13/7", defaultIvsUl = "4/10/15"),
        PokemonMeta("Togekiss", "togekiss", "togekiss", "Base", listOf("fairy", "flying"), 3767, "Charm", 3, "Ancient Power", "Aura Sphere", 30, 46, atk = 225.0, def = 217.0, hp = 198, glRank = 150, ulRank = 48, mlRank = 24, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "5/13/15"),
        PokemonMeta("Gyarados", "gyarados", "gyarados", "Base", listOf("water", "flying"), 3834, "Dragon Breath", 1, "Aqua Tail", "Crunch", 28, 34, atk = 237.0, def = 186.0, hp = 216, glRank = 160, ulRank = 42, mlRank = 65, isRawBaseStats = true, defaultIvsGl = "4/14/7", defaultIvsUl = "5/13/15"),
        PokemonMeta("Snorlax", "snorlax", "snorlax", "Base", listOf("normal"), 3647, "Psywave", 1, "Body Slam", "Earthquake", 26, 52, atk = 190.0, def = 169.0, hp = 330, glRank = 95, ulRank = 38, mlRank = 30, chargedMove3 = "Superpower", isRawBaseStats = true, defaultIvsGl = "4/14/5", defaultIvsUl = "5/15/14"),
        PokemonMeta("Gholdengo", "gholdengo", "gholdengo", "Base", listOf("steel", "ghost"), 3976, "Hex", 3, "Shadow Ball", "Focus Blast", 46, 56, atk = 252.0, def = 190.0, hp = 202, glRank = 280, ulRank = 140, mlRank = 23, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "4/14/15"),
        PokemonMeta("Baxcalibur", "baxcalibur", "baxcalibur", "Base", listOf("dragon", "ice"), 4286, "Dragon Breath", 1, "Avalanche", "Dragon Claw", 44, 28, atk = 254.0, def = 168.0, hp = 229, glRank = 90, ulRank = 55, mlRank = 22, isRawBaseStats = true, defaultIvsGl = "4/14/14", defaultIvsUl = "6/15/15"),
        PokemonMeta("Tapu Bulu", "tapu_bulu", "tapu bulu", "Base", listOf("grass", "fairy"), 3865, "Bullet Seed", 3, "Nature's Madness", "Grass Knot", 42, 44, atk = 249.0, def = 215.0, hp = 172, glRank = 290, ulRank = 110, mlRank = 14, isRawBaseStats = true, defaultIvsGl = "4/13/5", defaultIvsUl = "5/8/14"),
        PokemonMeta("Tapu Fini", "tapu_fini", "tapu fini", "Base", listOf("water", "fairy"), 3230, "Water Gun", 1, "Surf", "Nature's Madness", 34, 42, atk = 189.0, def = 254.0, hp = 172, glRank = 32, ulRank = 3, mlRank = 55, isRawBaseStats = true, defaultIvsGl = "5/11/4", defaultIvsUl = "5/11/14"),
        PokemonMeta("Tapu Lele", "tapu_lele", "tapu lele", "Base", listOf("psychic", "fairy"), 3950, "Astonish", 3, "Nature's Madness", "Psyshock", 44, 36, atk = 259.0, def = 208.0, hp = 172, glRank = 300, ulRank = 120, mlRank = 19, isRawBaseStats = true, defaultIvsGl = "5/9/10", defaultIvsUl = "5/14/13"),
        PokemonMeta("Tapu Koko", "tapu_koko", "tapu koko", "Base", listOf("electric", "fairy"), 3582, "Volt Switch", 4, "Nature's Madness", "Brave Bird", 42, 52, atk = 250.0, def = 181.0, hp = 172, glRank = 270, ulRank = 95, mlRank = 35, isRawBaseStats = true, defaultIvsGl = "6/7/15", defaultIvsUl = "6/12/12"),

        // --- Great League & Ultra League Core Meta ---
        PokemonMeta("Clodsire", "clodsire", "clodsire", "Base", listOf("poison", "ground"), 1494, "Poison Sting", 2, "Earthquake", "Stone Edge", 46, 42, atk = 127.0, def = 151.0, hp = 277, glRank = 1, ulRank = 90, mlRank = 400, isRawBaseStats = true, defaultIvsGl = "4/14/10", defaultIvsUl = "15/15/15"),
        PokemonMeta("Feraligatr", "feraligatr", "feraligatr", "Base", listOf("water"), 2488, "Shadow Claw", 2, "Hydro Cannon", "Ice Beam", 44, 38, atk = 205.0, def = 188.0, hp = 198, glRank = 2, ulRank = 2, mlRank = 85, isRawBaseStats = true, defaultIvsGl = "5/11/14", defaultIvsUl = "4/15/11"),
        PokemonMeta("Mandibuzz", "mandibuzz", "mandibuzz", "Base", listOf("dark", "flying"), 2417, "Snarl", 3, "Dark Pulse", "Aerial Ace", 38, 28, atk = 129.0, def = 205.0, hp = 242, glRank = 3, ulRank = 12, mlRank = 280, isRawBaseStats = true, defaultIvsGl = "5/15/13", defaultIvsUl = "15/15/15"),
        PokemonMeta("Azumarill", "azumarill", "azumarill", "Base", listOf("water", "fairy"), 1499, "Bubble", 3, "Ice Beam", "Play Rough", 36, 40, atk = 112.0, def = 152.0, hp = 225, glRank = 4, ulRank = 350, mlRank = 500, isRawBaseStats = true, defaultIvsGl = "4/15/13", defaultIvsUl = "15/15/15"),
        PokemonMeta("Gastrodon", "gastrodon", "gastrodon", "Base", listOf("water", "ground"), 2485, "Mud-Slap", 3, "Body Slam", "Earth Power", 26, 44, atk = 169.0, def = 143.0, hp = 244, glRank = 5, ulRank = 24, mlRank = 310, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "12/15/13"),
        PokemonMeta("Malamar", "malamar", "malamar", "Base", listOf("dark", "psychic"), 2488, "Psywave", 1, "Foul Play", "Superpower", 36, 42, atk = 177.0, def = 165.0, hp = 200, glRank = 6, ulRank = 18, mlRank = 320, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "4/13/15"),
        PokemonMeta("Dunsparce", "dunsparce", "dunsparce", "Base", listOf("normal"), 1498, "Rollout", 3, "Rock Slide", "Drill Run", 36, 40, atk = 131.0, def = 128.0, hp = 225, glRank = 7, ulRank = 310, mlRank = 480, isRawBaseStats = true, defaultIvsGl = "4/15/13", defaultIvsUl = "15/15/15"),
        PokemonMeta("Annihilape", "annihilape", "annihilape", "Base", listOf("fighting", "ghost"), 3695, "Counter", 2, "Rage Fist", "Ice Punch", 32, 30, atk = 220.0, def = 178.0, hp = 242, glRank = 8, ulRank = 9, mlRank = 32, isRawBaseStats = true, defaultIvsGl = "4/13/13", defaultIvsUl = "5/14/15"),
        PokemonMeta("Primeape", "primeape", "primeape", "Base", listOf("fighting"), 2488, "Karate Chop", 2, "Rage Fist", "Close Combat", 32, 48, atk = 207.0, def = 138.0, hp = 163, glRank = 10, ulRank = 20, mlRank = 340, isRawBaseStats = true, defaultIvsGl = "5/15/15", defaultIvsUl = "12/15/14"),
        PokemonMeta("Cresselia", "cresselia", "cresselia", "Base", listOf("psychic"), 2488, "Psycho Cut", 2, "Grass Knot", "Moonblast", 36, 46, atk = 152.0, def = 258.0, hp = 260, glRank = 11, ulRank = 4, mlRank = 110, isRawBaseStats = true, defaultIvsGl = "4/11/9", defaultIvsUl = "4/11/11"),
        PokemonMeta("Jumpluff", "jumpluff", "jumpluff", "Base", listOf("grass", "flying"), 1498, "Fairy Wind", 2, "Aerial Ace", "Energy Ball", 28, 42, atk = 118.0, def = 183.0, hp = 181, glRank = 13, ulRank = 300, mlRank = 480, isRawBaseStats = true, defaultIvsGl = "4/15/12", defaultIvsUl = "15/15/15"),
        PokemonMeta("Swampert", "swampert", "swampert", "Base", listOf("water", "ground"), 2495, "Mud Shot", 2, "Hydro Cannon", "Earthquake", 44, 52, atk = 208.0, def = 175.0, hp = 225, glRank = 15, ulRank = 14, mlRank = 60, chargedMove3 = "Sludge Wave", chargedMove4 = "Surf", isRawBaseStats = true, defaultIvsGl = "6/15/12", defaultIvsUl = "4/15/14"),
        PokemonMeta("Quagsire", "quagsire", "quagsire", "Base", listOf("water", "ground"), 1499, "Mud Shot", 2, "Aqua Tail", "Stone Edge", 28, 46, atk = 152.0, def = 143.0, hp = 216, glRank = 17, ulRank = 280, mlRank = 450, isRawBaseStats = true, defaultIvsGl = "4/15/10", defaultIvsUl = "15/15/15"),
        PokemonMeta("Whiscash", "whiscash", "whiscash", "Base", listOf("water", "ground"), 1499, "Mud Shot", 2, "Scald", "Mud Bomb", 40, 32, atk = 151.0, def = 141.0, hp = 242, glRank = 19, ulRank = 290, mlRank = 450, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Talonflame", "talonflame", "talonflame", "Base", listOf("fire", "flying"), 2493, "Incinerate", 5, "Fly", "Flame Charge", 42, 28, atk = 176.0, def = 155.0, hp = 186, glRank = 18, ulRank = 10, mlRank = 180, isRawBaseStats = true, defaultIvsGl = "4/12/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Serperior", "serperior", "serperior", "Base", listOf("grass"), 2480, "Vine Whip", 2, "Frenzy Plant", "Aerial Ace", 44, 28, atk = 161.0, def = 204.0, hp = 181, glRank = 20, ulRank = 26, mlRank = 310, isRawBaseStats = true, defaultIvsGl = "4/9/14", defaultIvsUl = "13/15/15"),
        PokemonMeta("Wigglytuff", "wigglytuff", "wigglytuff", "Base", listOf("normal", "fairy"), 1499, "Charm", 3, "Icy Wind", "Swift", 30, 32, atk = 156.0, def = 90.0, hp = 295, glRank = 21, ulRank = 320, mlRank = 480, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Clefable", "clefable", "clefable", "Base", listOf("fairy"), 2488, "Fairy Wind", 2, "Meteor Mash", "Swift", 46, 30, atk = 178.0, def = 162.0, hp = 216, glRank = 23, ulRank = 13, mlRank = 240, isRawBaseStats = true, defaultIvsGl = "4/13/14", defaultIvsUl = "4/12/15"),
        PokemonMeta("Skeledirge", "skeledirge", "skeledirge", "Base", listOf("fire", "ghost"), 2491, "Incinerate", 5, "Torch Song", "Shadow Ball", 38, 46, atk = 207.0, def = 178.0, hp = 232, glRank = 22, ulRank = 15, mlRank = 70, chargedMove3 = "Disarming Voice", isRawBaseStats = true, defaultIvsGl = "4/13/11", defaultIvsUl = "6/15/13"),
        PokemonMeta("Lickilicky", "lickilicky", "lickilicky", "Base", listOf("normal"), 2488, "Rollout", 3, "Body Slam", "Shadow Ball", 26, 44, atk = 161.0, def = 181.0, hp = 242, glRank = 27, ulRank = 8, mlRank = 210, isRawBaseStats = true, defaultIvsGl = "4/15/8", defaultIvsUl = "4/13/13"),
        PokemonMeta("Lickitung", "lickitung", "lickitung", "Base", listOf("normal"), 1499, "Lick", 1, "Body Slam", "Power Whip", 26, 42, atk = 108.0, def = 137.0, hp = 207, glRank = 29, ulRank = 400, mlRank = 500, isRawBaseStats = true, defaultIvsGl = "7/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Bastiodon", "bastiodon", "bastiodon", "Base", listOf("rock", "steel"), 1499, "Smack Down", 3, "Stone Edge", "Flamethrower", 42, 38, atk = 94.0, def = 286.0, hp = 155, glRank = 31, ulRank = 400, mlRank = 500, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Carbink", "carbink", "carbink", "Base", listOf("rock", "fairy"), 1499, "Rock Throw", 2, "Rock Slide", "Moonblast", 36, 46, atk = 95.0, def = 285.0, hp = 137, glRank = 33, ulRank = 410, mlRank = 500, isRawBaseStats = true, defaultIvsGl = "5/15/13", defaultIvsUl = "15/15/15"),
        PokemonMeta("Registeel", "registeel", "registeel", "Base", listOf("steel"), 2488, "Lock-On", 1, "Focus Blast", "Zap Cannon", 56, 56, atk = 143.0, def = 285.0, hp = 190, glRank = 34, ulRank = 5, mlRank = 190, isRawBaseStats = true, defaultIvsGl = "8/15/14", defaultIvsUl = "4/6/14"),
        PokemonMeta("Skarmory", "skarmory", "skarmory", "Base", listOf("steel", "flying"), 2380, "Steel Wing", 2, "Sky Attack", "Brave Bird", 36, 52, atk = 148.0, def = 226.0, hp = 163, glRank = 37, ulRank = 65, mlRank = 360, isRawBaseStats = true, defaultIvsGl = "4/14/12", defaultIvsUl = "15/15/15"),
        PokemonMeta("Umbreon", "umbreon", "umbreon", "Base", listOf("dark"), 2416, "Snarl", 3, "Foul Play", "Last Resort", 34, 40, atk = 126.0, def = 240.0, hp = 216, glRank = 38, ulRank = 30, mlRank = 340, isRawBaseStats = true, defaultIvsGl = "4/15/9", defaultIvsUl = "15/15/15"),
        PokemonMeta("Lanturn", "lanturn", "lanturn", "Base", listOf("water", "electric"), 1499, "Spark", 2, "Surf", "Thunderbolt", 34, 44, atk = 146.0, def = 137.0, hp = 268, glRank = 39, ulRank = 260, mlRank = 450, isRawBaseStats = true, defaultIvsGl = "5/15/12", defaultIvsUl = "15/15/15"),
        PokemonMeta("Medicham", "medicham", "medicham", "Base", listOf("fighting", "psychic"), 1499, "Counter", 2, "Ice Punch", "Psychic", 28, 38, atk = 121.0, def = 152.0, hp = 155, glRank = 41, ulRank = 420, mlRank = 500, isRawBaseStats = true, defaultIvsGl = "7/15/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Sableye", "sableye", "sableye", "Base", listOf("dark", "ghost"), 1499, "Shadow Claw", 2, "Foul Play", "Power Gem", 36, 40, atk = 141.0, def = 136.0, hp = 137, glRank = 42, ulRank = 410, mlRank = 500, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Drapion", "drapion", "drapion", "Base", listOf("poison", "dark"), 2488, "Poison Sting", 2, "Crunch", "Aqua Tail", 34, 28, atk = 180.0, def = 202.0, hp = 172, glRank = 43, ulRank = 17, mlRank = 260, isRawBaseStats = true, defaultIvsGl = "6/14/15", defaultIvsUl = "4/15/15"),
        PokemonMeta("Toxapex", "toxapex", "toxapex", "Base", listOf("poison", "water"), 1499, "Poison Jab", 2, "Brine", "Sludge Wave", 28, 48, atk = 114.0, def = 273.0, hp = 137, glRank = 44, ulRank = 380, mlRank = 490, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Gligar", "gligar", "gligar", "Base", listOf("ground", "flying"), 1499, "Wing Attack", 2, "Aerial Ace", "Dig", 28, 44, atk = 143.0, def = 184.0, hp = 163, glRank = 45, ulRank = 360, mlRank = 490, isRawBaseStats = true, defaultIvsGl = "4/13/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Gliscor", "gliscor", "gliscor", "Base", listOf("ground", "flying"), 2492, "Wing Attack", 2, "Night Slash", "Earthquake", 28, 52, atk = 185.0, def = 222.0, hp = 181, glRank = 65, ulRank = 29, mlRank = 180, isRawBaseStats = true, defaultIvsGl = "4/14/9", defaultIvsUl = "4/15/11"),
        PokemonMeta("Poliwrath", "poliwrath", "poliwrath", "Base", listOf("water", "fighting"), 2495, "Counter", 2, "Icy Wind", "Scald", 30, 42, atk = 182.0, def = 184.0, hp = 207, glRank = 46, ulRank = 19, mlRank = 190, isRawBaseStats = true, defaultIvsGl = "5/13/15", defaultIvsUl = "4/14/15"),
        PokemonMeta("Pelipper", "pelipper", "pelipper", "Base", listOf("water", "flying"), 1499, "Wing Attack", 2, "Weather Ball", "Hurricane", 32, 52, atk = 175.0, def = 174.0, hp = 155, glRank = 47, ulRank = 280, mlRank = 460, isRawBaseStats = true, defaultIvsGl = "6/15/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Mantine", "mantine", "mantine", "Base", listOf("water", "flying"), 1499, "Wing Attack", 2, "Aerial Ace", "Ice Beam", 28, 38, atk = 148.0, def = 226.0, hp = 163, glRank = 49, ulRank = 240, mlRank = 440, isRawBaseStats = true, defaultIvsGl = "4/14/12", defaultIvsUl = "15/15/15"),
        PokemonMeta("Dewgong", "dewgong", "dewgong", "Base", listOf("water", "ice"), 1499, "Ice Shard", 3, "Icy Wind", "Drill Run", 30, 40, atk = 139.0, def = 177.0, hp = 207, glRank = 50, ulRank = 290, mlRank = 460, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Walrein", "walrein", "walrein", "Base", listOf("ice", "water"), 2492, "Powder Snow", 2, "Icicle Spear", "Earthquake", 32, 52, atk = 182.0, def = 176.0, hp = 242, glRank = 68, ulRank = 33, mlRank = 170, isRawBaseStats = true, defaultIvsGl = "4/14/14", defaultIvsUl = "4/13/14"),
        PokemonMeta("Abomasnow", "abomasnow", "abomasnow", "Base", listOf("grass", "ice"), 2485, "Powder Snow", 2, "Weather Ball", "Energy Ball", 32, 44, atk = 178.0, def = 158.0, hp = 207, glRank = 52, ulRank = 37, mlRank = 280, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "4/15/11"),
        PokemonMeta("Trevenant", "trevenant", "trevenant", "Base", listOf("ghost", "grass"), 2492, "Shadow Claw", 2, "Seed Bomb", "Shadow Ball", 32, 46, atk = 201.0, def = 154.0, hp = 198, glRank = 54, ulRank = 31, mlRank = 220, isRawBaseStats = true, defaultIvsGl = "3/13/12", defaultIvsUl = "4/14/10"),
        PokemonMeta("Goodra", "goodra", "goodra", "Base", listOf("dragon"), 2495, "Dragon Breath", 1, "Aqua Tail", "Thunder Punch", 28, 30, atk = 220.0, def = 242.0, hp = 207, glRank = 56, ulRank = 36, mlRank = 85, isRawBaseStats = true, defaultIvsGl = "4/9/12", defaultIvsUl = "5/15/15"),
        PokemonMeta("Guzzlord", "guzzlord", "guzzlord", "Base", listOf("dark", "dragon"), 2492, "Dragon Tail", 3, "Dragon Claw", "Crunch", 28, 34, atk = 188.0, def = 99.0, hp = 440, glRank = 60, ulRank = 21, mlRank = 160, isRawBaseStats = true, defaultIvsGl = "4/13/10", defaultIvsUl = "4/15/14"),
        PokemonMeta("Morpeko", "morpeko", "morpeko", "Full Belly", listOf("electric", "dark"), 1499, "Thunder Shock", 2, "Aura Wheel", "Psychic Fangs", 52, 24, atk = 192.0, def = 121.0, hp = 151, glRank = 15, ulRank = 340, mlRank = 480, isRawBaseStats = true, defaultIvsGl = "5/14/15", defaultIvsUl = "15/15/15"),
        PokemonMeta("Dusknoir", "dusknoir", "dusknoir", "Base", listOf("ghost"), 2480, "Astonish", 3, "Shadow Punch", "Dynamic Punch", 28, 42, atk = 180.0, def = 254.0, hp = 128, glRank = 55, ulRank = 40, mlRank = 290, isRawBaseStats = true, defaultIvsGl = "5/15/11", defaultIvsUl = "4/13/15"),
        PokemonMeta("Pangoro", "pangoro", "pangoro", "Base", listOf("fighting", "dark"), 2492, "Karate Chop", 2, "Night Slash", "Close Combat", 28, 48, atk = 226.0, def = 146.0, hp = 216, glRank = 59, ulRank = 27, mlRank = 180, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "4/15/15"),
        PokemonMeta("Greedent", "greedent", "greedent", "Base", listOf("normal"), 2485, "Mud Shot", 2, "Body Slam", "Crunch", 26, 34, atk = 160.0, def = 156.0, hp = 260, glRank = 64, ulRank = 23, mlRank = 290, isRawBaseStats = true, defaultIvsGl = "5/15/14", defaultIvsUl = "4/15/15"),
        PokemonMeta("Dubwool", "dubwool", "dubwool", "Base", listOf("normal"), 2478, "Double Kick", 3, "Body Slam", "Payback", 26, 50, atk = 159.0, def = 198.0, hp = 176, glRank = 66, ulRank = 39, mlRank = 300, isRawBaseStats = true, defaultIvsGl = "5/14/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Ampharos", "ampharos", "ampharos", "Base", listOf("electric"), 2495, "Volt Switch", 4, "Brutal Swing", "Trailblaze", 32, 34, atk = 211.0, def = 169.0, hp = 207, glRank = 92, ulRank = 41, mlRank = 210, isRawBaseStats = true, defaultIvsGl = "4/14/12", defaultIvsUl = "4/12/15"),
        PokemonMeta("Tentacruel", "tentacruel", "tentacruel", "Base", listOf("water", "poison"), 2485, "Poison Jab", 2, "Scald", "Acid Spray", 40, 20, atk = 166.0, def = 209.0, hp = 190, glRank = 70, ulRank = 18, mlRank = 260, isRawBaseStats = true, defaultIvsGl = "4/15/15", defaultIvsUl = "4/14/14"),
        PokemonMeta("Cobalion", "cobalion", "cobalion", "Base", listOf("steel", "fighting"), 2492, "Double Kick", 3, "Sacred Sword", "Stone Edge", 38, 42, atk = 192.0, def = 229.0, hp = 209, glRank = 95, ulRank = 6, mlRank = 90, isRawBaseStats = true, defaultIvsGl = "4/10/4", defaultIvsUl = "6/15/11"),
        PokemonMeta("Virizion", "virizion", "virizion", "Base", listOf("grass", "fighting"), 2490, "Double Kick", 3, "Sacred Sword", "Leaf Blade", 38, 36, atk = 192.0, def = 229.0, hp = 209, glRank = 110, ulRank = 8, mlRank = 95, isRawBaseStats = true, defaultIvsGl = "4/10/4", defaultIvsUl = "6/15/11"),
        PokemonMeta("Venusaur", "venusaur", "venusaur", "Base", listOf("grass", "poison"), 2495, "Vine Whip", 2, "Frenzy Plant", "Sludge Bomb", 46, 40, atk = 198.0, def = 189.0, hp = 190, glRank = 72, ulRank = 44, mlRank = 220, isRawBaseStats = true, defaultIvsGl = "4/13/14", defaultIvsUl = "4/14/15"),
        PokemonMeta("Charizard", "charizard", "charizard", "Base", listOf("fire", "flying"), 2495, "Wing Attack", 2, "Blast Burn", "Dragon Claw", 50, 28, atk = 223.0, def = 173.0, hp = 186, glRank = 78, ulRank = 46, mlRank = 190, isRawBaseStats = true, defaultIvsGl = "5/14/15", defaultIvsUl = "4/13/14"),
        PokemonMeta("Blastoise", "blastoise", "blastoise", "Base", listOf("water"), 2466, "Rollout", 3, "Hydro Cannon", "Ice Beam", 44, 38, atk = 171.0, def = 207.0, hp = 188, glRank = 62, ulRank = 43, mlRank = 250, isRawBaseStats = true, defaultIvsGl = "4/8/15", defaultIvsUl = "5/15/15"),
        PokemonMeta("Greninja", "greninja", "greninja", "Base", listOf("water", "dark"), 2492, "Water Shuriken", 3, "Hydro Cannon", "Brutal Swing", 44, 34, atk = 223.0, def = 152.0, hp = 176, glRank = 74, ulRank = 35, mlRank = 210, chargedMove3 = "Night Slash", isRawBaseStats = true, defaultIvsGl = "5/12/12", defaultIvsUl = "4/13/15"),
        PokemonMeta("Chesnaught", "chesnaught", "chesnaught", "Base", listOf("grass", "fighting"), 2492, "Vine Whip", 2, "Frenzy Plant", "Superpower", 46, 42, atk = 201.0, def = 204.0, hp = 204, glRank = 67, ulRank = 50, mlRank = 160, isRawBaseStats = true, defaultIvsGl = "4/14/9", defaultIvsUl = "4/15/11"),
        PokemonMeta("Typhlosion", "typhlosion", "typhlosion", "Base", listOf("fire"), 2495, "Incinerate", 5, "Blast Burn", "Thunder Punch", 50, 30, atk = 223.0, def = 173.0, hp = 186, glRank = 76, ulRank = 47, mlRank = 230, isRawBaseStats = true, defaultIvsGl = "5/14/15", defaultIvsUl = "4/13/14"),
        PokemonMeta("Decidueye", "decidueye", "decidueye", "Base", listOf("grass", "ghost"), 2492, "Astonish", 3, "Frenzy Plant", "Spirit Shackle", 46, 36, atk = 210.0, def = 179.0, hp = 186, glRank = 79, ulRank = 54, mlRank = 240, isRawBaseStats = true, defaultIvsGl = "4/14/14", defaultIvsUl = "4/14/12"),
        PokemonMeta("Incineroar", "incineroar", "incineroar", "Base", listOf("fire", "dark"), 2495, "Snarl", 3, "Blast Burn", "Darkest Lariat", 50, 44, atk = 214.0, def = 175.0, hp = 216, glRank = 88, ulRank = 52, mlRank = 170, isRawBaseStats = true, defaultIvsGl = "4/15/12", defaultIvsUl = "4/15/14"),
        PokemonMeta("Empoleon", "empoleon", "empoleon", "Base", listOf("water", "steel"), 2495, "Steel Wing", 2, "Hydro Cannon", "Drill Peck", 44, 34, atk = 210.0, def = 186.0, hp = 197, glRank = 71, ulRank = 49, mlRank = 180, isRawBaseStats = true, defaultIvsGl = "5/15/13", defaultIvsUl = "6/15/14"),
        PokemonMeta("Machamp", "machamp", "machamp", "Base", listOf("fighting"), 2495, "Karate Chop", 2, "Cross Chop", "Stone Edge", 28, 44, atk = 234.0, def = 159.0, hp = 207, glRank = 73, ulRank = 51, mlRank = 120, isRawBaseStats = true, defaultIvsGl = "5/15/12", defaultIvsUl = "4/15/14"),
        PokemonMeta("Scrafty", "scrafty", "scrafty", "Base", listOf("dark", "fighting"), 2283, "Counter", 2, "Foul Play", "Power-Up Punch", 36, 20, atk = 163.0, def = 222.0, hp = 163, glRank = 82, ulRank = 58, mlRank = 340, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "12/12/14"),
        PokemonMeta("Obstagoon", "obstagoon", "obstagoon", "Base", listOf("dark", "normal"), 2492, "Counter", 2, "Night Slash", "Cross Chop", 28, 28, atk = 180.0, def = 194.0, hp = 212, glRank = 84, ulRank = 56, mlRank = 210, isRawBaseStats = true, defaultIvsGl = "5/15/12", defaultIvsUl = "4/15/14"),
        PokemonMeta("Diggersby", "diggersby", "diggersby", "Base", listOf("normal", "ground"), 1499, "Quick Attack", 2, "Scorching Sands", "Fire Punch", 40, 28, atk = 112.0, def = 155.0, hp = 198, glRank = 36, ulRank = 380, mlRank = 490, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Jellicent", "jellicent", "jellicent", "Base", listOf("water", "ghost"), 2488, "Hex", 3, "Surf", "Shadow Ball", 34, 46, atk = 159.0, def = 178.0, hp = 225, glRank = 61, ulRank = 28, mlRank = 270, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "12/14/12"),
        PokemonMeta("Cofagrigus", "cofagrigus", "cofagrigus", "Base", listOf("ghost"), 2480, "Shadow Claw", 2, "Shadow Ball", "Dark Pulse", 46, 38, atk = 163.0, def = 237.0, hp = 151, glRank = 86, ulRank = 60, mlRank = 310, isRawBaseStats = true, defaultIvsGl = "6/13/14", defaultIvsUl = "12/12/15"),
        PokemonMeta("Runerigus", "runerigus", "runerigus", "Base", listOf("ground", "ghost"), 2480, "Shadow Claw", 2, "Sand Tomb", "Shadow Ball", 24, 46, atk = 163.0, def = 237.0, hp = 151, glRank = 89, ulRank = 62, mlRank = 315, isRawBaseStats = true, defaultIvsGl = "6/13/14", defaultIvsUl = "12/12/15"),
        PokemonMeta("Ferrothorn", "ferrothorn", "ferrothorn", "Base", listOf("grass", "steel"), 2480, "Bullet Seed", 3, "Power Whip", "Thunder", 42, 44, atk = 158.0, def = 223.0, hp = 179, glRank = 51, ulRank = 64, mlRank = 290, isRawBaseStats = true, defaultIvsGl = "4/8/15", defaultIvsUl = "13/14/15"),
        PokemonMeta("Galvantula", "galvantula", "galvantula", "Base", listOf("bug", "electric"), 2494, "Volt Switch", 4, "Lunge", "Discharge", 32, 36, atk = 201.0, def = 128.0, hp = 172, glRank = 87, ulRank = 68, mlRank = 350, isRawBaseStats = true, defaultIvsGl = "4/15/9", defaultIvsUl = "15/15/15"),
        PokemonMeta("Araquanid", "araquanid", "araquanid", "Base", listOf("water", "bug"), 1499, "Bug Bite", 1, "Bubble Beam", "Bug Buzz", 22, 44, atk = 126.0, def = 219.0, hp = 169, glRank = 53, ulRank = 320, mlRank = 480, isRawBaseStats = true, defaultIvsGl = "5/15/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Golisopod", "golisopod", "golisopod", "Base", listOf("bug", "water"), 2495, "Shadow Claw", 2, "Liquidation", "X-Scissor", 36, 32, atk = 218.0, def = 226.0, hp = 181, glRank = 69, ulRank = 24, mlRank = 150, isRawBaseStats = true, defaultIvsGl = "4/15/13", defaultIvsUl = "5/13/15"),
        PokemonMeta("Altaria", "altaria", "altaria", "Base", listOf("dragon", "flying"), 1499, "Dragon Breath", 1, "Sky Attack", "Moonblast", 36, 48, atk = 141.0, def = 201.0, hp = 181, glRank = 63, ulRank = 310, mlRank = 470, isRawBaseStats = true, defaultIvsGl = "4/12/13", defaultIvsUl = "15/15/15"),
        PokemonMeta("Noctowl", "noctowl", "noctowl", "Base", listOf("normal", "flying"), 1499, "Wing Attack", 2, "Sky Attack", "Shadow Ball", 36, 44, atk = 145.0, def = 156.0, hp = 225, glRank = 90, ulRank = 340, mlRank = 480, isRawBaseStats = true, defaultIvsGl = "4/14/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Vigoroth", "vigoroth", "vigoroth", "Base", listOf("normal"), 1499, "Counter", 2, "Body Slam", "Rock Slide", 26, 36, atk = 159.0, def = 145.0, hp = 190, glRank = 77, ulRank = 360, mlRank = 490, isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "15/15/15"),
        PokemonMeta("Toxicroak", "toxicroak", "toxicroak", "Base", listOf("poison", "fighting"), 2488, "Mud Shot", 2, "Mud Bomb", "Shadow Ball", 32, 44, atk = 211.0, def = 133.0, hp = 195, glRank = 81, ulRank = 57, mlRank = 290, isRawBaseStats = true, defaultIvsGl = "4/15/9", defaultIvsUl = "4/15/14"),
        PokemonMeta("Nidoqueen", "nidoqueen", "nidoqueen", "Base", listOf("poison", "ground"), 2488, "Poison Jab", 2, "Poison Fang", "Earth Power", 24, 46, atk = 180.0, def = 173.0, hp = 207, glRank = 83, ulRank = 59, mlRank = 260, isRawBaseStats = true, defaultIvsGl = "4/14/13", defaultIvsUl = "4/13/15"),
        PokemonMeta("Steelix", "steelix", "steelix", "Base", listOf("steel", "ground"), 2485, "Dragon Tail", 3, "Breaking Swipe", "Earthquake", 24, 52, atk = 148.0, def = 272.0, hp = 181, glRank = 80, ulRank = 30, mlRank = 250, isRawBaseStats = true, defaultIvsGl = "4/11/14", defaultIvsUl = "4/14/15"),
        PokemonMeta("Tinkaton", "tinkaton", "tinkaton", "Base", listOf("fairy", "steel"), 2488, "Fairy Wind", 2, "Gigaton Hammer", "Bulldoze", 42, 36, atk = 155.0, def = 196.0, hp = 198, glRank = 40, ulRank = 32, mlRank = 260, chargedMove3 = "Play Rough", chargedMove4 = "Heavy Slam", isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "12/15/15"),
        PokemonMeta("Rillaboom", "rillaboom", "rillaboom", "Base", listOf("grass"), 2485, "Scratch", 1, "Drum Beating", "Earth Power", 36, 44, atk = 239.0, def = 168.0, hp = 225, glRank = 82, ulRank = 45, mlRank = 88, chargedMove3 = "Frenzy Plant", isRawBaseStats = true, defaultIvsGl = "5/15/13", defaultIvsUl = "4/14/15"),
        PokemonMeta("Cetitan", "cetitan", "cetitan", "Base", listOf("ice"), 2495, "Powder Snow", 2, "Body Slam", "Avalanche", 26, 44, atk = 208.0, def = 123.0, hp = 347, glRank = 57, ulRank = 38, mlRank = 95, isRawBaseStats = true, defaultIvsGl = "4/13/10", defaultIvsUl = "4/15/15"),
        PokemonMeta("Bellibolt", "bellibolt", "bellibolt", "Base", listOf("electric"), 2492, "Sucker Punch", 2, "Discharge", "Zap Cannon", 34, 56, atk = 184.0, def = 165.0, hp = 240, glRank = 75, ulRank = 42, mlRank = 220, isRawBaseStats = true, defaultIvsGl = "4/15/12", defaultIvsUl = "4/15/15"),
        PokemonMeta("Toucannon", "toucannon", "toucannon", "Base", listOf("normal", "flying"), 2488, "Bullet Seed", 3, "Beak Blast", "Drill Peck", 42, 34, atk = 222.0, def = 146.0, hp = 190, glRank = 95, ulRank = 88, mlRank = 290, chargedMove3 = "Rock Blast", isRawBaseStats = true, defaultIvsGl = "4/14/15", defaultIvsUl = "4/15/15"),
        PokemonMeta("Golurk", "golurk", "golurk", "Base", listOf("ground", "ghost"), 2488, "Mud-Slap", 3, "Shadow Punch", "Dynamic Punch", 28, 42, atk = 222.0, def = 154.0, hp = 205, glRank = 45, ulRank = 42, mlRank = 240, chargedMove3 = "Earth Power", chargedMove4 = "Poltergeist", isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "4/15/15"),
        PokemonMeta("Dondozo", "dondozo", "dondozo", "Base", listOf("water"), 2488, "Waterfall", 3, "Surf", "Liquidation", 34, 38, atk = 178.0, def = 178.0, hp = 312, glRank = 55, ulRank = 35, mlRank = 180, chargedMove3 = "Body Slam", isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "4/15/15"),
        PokemonMeta("Volcanion", "volcanion", "volcanion", "Base", listOf("fire", "water"), 3985, "Incinerate", 5, "Overheat", "Earth Power", 64, 46, atk = 252.0, def = 216.0, hp = 190, glRank = 140, ulRank = 65, mlRank = 28, chargedMove3 = "Sludge Bomb", chargedMove4 = "Hydro Pump", isRawBaseStats = true, defaultIvsGl = "10/14/14", defaultIvsUl = "10/15/15"),
        PokemonMeta("Kommo-o", "kommo_o", "kommo-o", "Base", listOf("dragon", "fighting"), 2488, "Dragon Tail", 3, "Clanging Scales", "Close Combat", 48, 46, atk = 222.0, def = 240.0, hp = 181, glRank = 48, ulRank = 30, mlRank = 95, chargedMove3 = "Brick Break", chargedMove4 = "Boomburst", isRawBaseStats = true, defaultIvsGl = "4/14/15", defaultIvsUl = "4/15/14"),
        PokemonMeta("Regidrago", "regidrago", "regidrago", "Base", listOf("dragon"), 2488, "Dragon Breath", 1, "Breaking Swipe", "Outrage", 26, 48, atk = 202.0, def = 101.0, hp = 400, glRank = 62, ulRank = 36, mlRank = 110, chargedMove3 = "Dragon Pulse", isRawBaseStats = true, defaultIvsGl = "4/15/14", defaultIvsUl = "4/15/15"),
        // --- Super Mega (Mega Level 4 Fixed 3rd '+' Charged Move) Species ---
        PokemonMeta("Beedrill (Mega)", "beedrill_mega", "beedrill", "Mega", listOf("bug", "poison"), 3824, "Poison Jab", 2, "Drill Run", "X-Scissor", 38, 32, atk = 303.0, def = 148.0, hp = 163, glRank = 60, ulRank = 45, mlRank = 80, chargedMove3 = "Sludge Bomb", isRawBaseStats = true),
        PokemonMeta("Raichu (Mega X)", "raichu_mega_x", "raichu", "Mega X", listOf("electric"), 3768, "Volt Switch", 4, "Wild Charge", "Surf", 48, 34, atk = 277.0, def = 203.0, hp = 155, glRank = 40, ulRank = 30, mlRank = 50, chargedMove3 = "Brick Break", isRawBaseStats = true),
        PokemonMeta("Raichu (Mega Y)", "raichu_mega_y", "raichu", "Mega Y", listOf("electric"), 4020, "Volt Switch", 4, "Wild Charge", "Surf", 48, 34, atk = 339.0, def = 157.0, hp = 155, glRank = 42, ulRank = 32, mlRank = 48, chargedMove3 = "Trailblaze", isRawBaseStats = true),
        PokemonMeta("Victreebel (Mega)", "victreebel_mega", "victreebel", "Mega", listOf("grass", "poison"), 3762, "Magical Leaf", 3, "Leaf Blade", "Sludge Bomb", 38, 42, atk = 265.0, def = 181.0, hp = 190, glRank = 55, ulRank = 40, mlRank = 70, chargedMove3 = "Leaf Tornado", isRawBaseStats = true),
        PokemonMeta("Starmie (Mega)", "starmie_mega", "starmie", "Mega", listOf("water", "psychic"), 4125, "Psywave", 1, "Surf", "Power Gem", 34, 42, atk = 276.0, def = 229.0, hp = 155, glRank = 20, ulRank = 18, mlRank = 35, chargedMove3 = "Ice Beam", isRawBaseStats = true),
        PokemonMeta("Dragonite (Mega)", "dragonite_mega", "dragonite", "Mega", listOf("dragon", "flying"), 5280, "Dragon Breath", 1, "Dragon Claw", "Superpower", 34, 42, atk = 299.0, def = 255.0, hp = 209, glRank = 35, ulRank = 20, mlRank = 3, chargedMove3 = "Thunder Punch", isRawBaseStats = true),
        PokemonMeta("Mewtwo (Mega X)", "mewtwo_mega_x", "mewtwo", "Mega X", listOf("psychic", "fighting"), 6450, "Psycho Cut", 2, "Psystrike", "Shadow Ball", 50, 44, atk = 399.0, def = 215.0, hp = 228, glRank = 30, ulRank = 15, mlRank = 2, chargedMove3 = "Ice Beam", isRawBaseStats = true),
        PokemonMeta("Mewtwo (Mega Y)", "mewtwo_mega_y", "mewtwo", "Mega Y", listOf("psychic"), 6806, "Psycho Cut", 2, "Psystrike", "Shadow Ball", 52, 46, atk = 413.0, def = 223.0, hp = 228, glRank = 28, ulRank = 12, mlRank = 1, chargedMove3 = "Focus Blast", isRawBaseStats = true),
        PokemonMeta("Skarmory (Mega)", "skarmory_mega", "skarmory", "Mega", listOf("steel", "flying"), 3960, "Steel Wing", 2, "Sky Attack", "Drill Run", 36, 38, atk = 273.0, def = 228.0, hp = 163, glRank = 15, ulRank = 14, mlRank = 40, chargedMove3 = "Brave Bird", isRawBaseStats = true),
        PokemonMeta("Houndoom (Mega)", "houndoom_mega", "houndoom", "Mega", listOf("dark", "fire"), 4344, "Snarl", 3, "Foul Play", "Flamethrower", 36, 44, atk = 289.0, def = 194.0, hp = 181, glRank = 50, ulRank = 35, mlRank = 55, chargedMove3 = "Crunch", isRawBaseStats = true),
        PokemonMeta("Sableye (Mega)", "sableye_mega", "sableye", "Mega", listOf("dark", "ghost"), 2198, "Shadow Claw", 2, "Foul Play", "Power Gem", 36, 42, atk = 151.0, def = 216.0, hp = 137, glRank = 1, ulRank = 60, mlRank = 200, chargedMove3 = "Dazzling Gleam", isRawBaseStats = true),
        PokemonMeta("Staraptor (Mega)", "staraptor_mega", "staraptor", "Mega", listOf("fighting", "flying"), 4326, "Sand Attack", 1, "Close Combat", "Fly", 48, 42, atk = 278.0, def = 207.0, hp = 198, glRank = 25, ulRank = 22, mlRank = 38, chargedMove3 = "Brave Bird", isRawBaseStats = true),
        PokemonMeta("Chandelure (Mega)", "chandelure_mega", "chandelure", "Mega", listOf("ghost", "fire"), 4668, "Incinerate", 5, "Shadow Ball", "Flame Charge", 48, 36, atk = 335.0, def = 227.0, hp = 155, glRank = 45, ulRank = 28, mlRank = 25, chargedMove3 = "Overheat", isRawBaseStats = true),
        PokemonMeta("Chesnaught (Mega)", "chesnaught_mega", "chesnaught", "Mega", listOf("grass", "fighting"), 4656, "Vine Whip", 2, "Frenzy Plant", "Superpower", 46, 42, atk = 242.0, def = 282.0, hp = 204, glRank = 12, ulRank = 8, mlRank = 12, chargedMove3 = "Thunder Punch", isRawBaseStats = true),
        PokemonMeta("Delphox (Mega)", "delphox_mega", "delphox", "Mega", listOf("fire", "psychic"), 4915, "Fire Spin", 3, "Blast Burn", "Psyshock", 50, 38, atk = 331.0, def = 235.0, hp = 181, glRank = 38, ulRank = 24, mlRank = 18, chargedMove3 = "Flame Charge", isRawBaseStats = true),
        PokemonMeta("Greninja (Mega)", "greninja_mega", "greninja", "Mega", listOf("water", "dark"), 3964, "Water Shuriken", 3, "Hydro Cannon", "Night Slash", 44, 34, atk = 299.0, def = 180.0, hp = 176, glRank = 8, ulRank = 6, mlRank = 16, chargedMove3 = "Brutal Swing", isRawBaseStats = true),
        PokemonMeta("Malamar (Mega)", "malamar_mega", "malamar", "Mega", listOf("dark", "psychic"), 3540, "Psywave", 1, "Foul Play", "Superpower", 36, 42, atk = 208.0, def = 222.0, hp = 200, glRank = 4, ulRank = 5, mlRank = 32, chargedMove3 = "Hyper Beam", isRawBaseStats = true),
        PokemonMeta("Falinks (Mega)", "falinks_mega", "falinks", "Mega", listOf("fighting"), 3920, "Counter", 2, "Superpower", "Megahorn", 42, 48, atk = 267.0, def = 229.0, hp = 163, glRank = 18, ulRank = 15, mlRank = 42, chargedMove3 = "Brick Break", isRawBaseStats = true),
        // --- Core Mega & Primal Fallback Species (Overridden by PvPoke gamemaster.json when synced) ---
        PokemonMeta("Kyogre (Primal)", "kyogre_primal", "kyogre", "Primal", listOf("water"), 6672, "Waterfall", 3, "Origin Pulse", "Surf", 56, 40, atk = 353.0, def = 268.0, hp = 218, glRank = 200, ulRank = 90, mlRank = 3, chargedMove3 = "Avalanche", isRawBaseStats = true),
        PokemonMeta("Groudon (Primal)", "groudon_primal", "groudon", "Primal", listOf("ground", "fire"), 6672, "Mud Shot", 2, "Precipice Blades", "Fire Punch", 55, 26, atk = 353.0, def = 268.0, hp = 218, glRank = 180, ulRank = 80, mlRank = 2, chargedMove3 = "Earthquake", isRawBaseStats = true),
        PokemonMeta("Rayquaza (Mega)", "rayquaza_mega", "rayquaza", "Mega", listOf("dragon", "flying"), 6458, "Dragon Tail", 3, "Breaking Swipe", "Dragon Ascent", 30, 52, atk = 377.0, def = 210.0, hp = 227, glRank = 220, ulRank = 110, mlRank = 1, chargedMove3 = "Outrage", isRawBaseStats = true),
        PokemonMeta("Gyarados (Mega)", "gyarados_mega", "gyarados", "Mega", listOf("water", "dark"), 5332, "Dragon Breath", 1, "Aqua Tail", "Crunch", 28, 36, atk = 292.0, def = 247.0, hp = 216, glRank = 35, ulRank = 12, mlRank = 4, chargedMove3 = "Outrage", isRawBaseStats = true),
        PokemonMeta("Garchomp (Mega)", "garchomp_mega", "garchomp", "Mega", listOf("dragon", "ground"), 6132, "Mud Shot", 2, "Earth Power", "Outrage", 48, 48, atk = 339.0, def = 222.0, hp = 239, glRank = 120, ulRank = 45, mlRank = 5, chargedMove3 = "Sand Tomb", isRawBaseStats = true),
        PokemonMeta("Gardevoir (Mega)", "gardevoir_mega", "gardevoir", "Mega", listOf("psychic", "fairy"), 5101, "Charm", 3, "Triple Axel", "Shadow Ball", 38, 46, atk = 326.0, def = 229.0, hp = 169, glRank = 60, ulRank = 30, mlRank = 7, chargedMove3 = "Dazzling Gleam", isRawBaseStats = true),
        PokemonMeta("Metagross (Mega)", "metagross_mega", "metagross", "Mega", listOf("steel", "psychic"), 5573, "Bullet Punch", 2, "Meteor Mash", "Earthquake", 48, 52, atk = 300.0, def = 289.0, hp = 190, glRank = 90, ulRank = 32, mlRank = 8, chargedMove3 = "Psychic", isRawBaseStats = true),
        PokemonMeta("Swampert (Mega)", "swampert_mega", "swampert", "Mega", listOf("water", "ground"), 4975, "Mud Shot", 2, "Hydro Cannon", "Earthquake", 38, 52, atk = 283.0, def = 218.0, hp = 225, glRank = 18, ulRank = 10, mlRank = 9, chargedMove3 = "Sludge Wave", isRawBaseStats = true),
        PokemonMeta("Tyranitar (Mega)", "tyranitar_mega", "tyranitar", "Mega", listOf("rock", "dark"), 6045, "Dragon Breath", 1, "Brutal Swing", "Stone Edge", 34, 48, atk = 309.0, def = 276.0, hp = 225, glRank = 80, ulRank = 25, mlRank = 10, chargedMove3 = "Crunch", isRawBaseStats = true),
        PokemonMeta("Charizard (Mega X)", "charizard_mega_x", "charizard", "Mega X", listOf("fire", "dragon"), 4353, "Dragon Breath", 1, "Blast Burn", "Dragon Claw", 50, 34, atk = 273.0, def = 213.0, hp = 186, glRank = 22, ulRank = 14, mlRank = 32, chargedMove3 = "Fire Blast", isRawBaseStats = true),
        PokemonMeta("Blastoise (Mega)", "blastoise_mega", "blastoise", "Mega", listOf("water"), 4455, "Rollout", 3, "Hydro Cannon", "Ice Beam", 44, 42, atk = 264.0, def = 237.0, hp = 188, glRank = 16, ulRank = 11, mlRank = 34, chargedMove3 = "Flash Cannon", isRawBaseStats = true),
        PokemonMeta("Gengar (Mega)", "gengar_mega", "gengar", "Mega", listOf("ghost", "poison"), 4902, "Shadow Claw", 2, "Shadow Punch", "Shadow Ball", 32, 46, atk = 349.0, def = 199.0, hp = 155, glRank = 42, ulRank = 26, mlRank = 22, chargedMove3 = "Focus Blast", isRawBaseStats = true),
        PokemonMeta("Scizor (Mega)", "scizor_mega", "scizor", "Mega", listOf("bug", "steel"), 4634, "Bullet Punch", 2, "Night Slash", "Iron Head", 32, 38, atk = 279.0, def = 250.0, hp = 172, glRank = 24, ulRank = 16, mlRank = 28, chargedMove3 = "Trailblaze", isRawBaseStats = true),
        PokemonMeta("Gallade (Mega)", "gallade_mega", "gallade", "Mega", listOf("psychic", "fighting"), 5109, "Psycho Cut", 2, "Close Combat", "Leaf Blade", 48, 34, atk = 326.0, def = 230.0, hp = 169, glRank = 48, ulRank = 28, mlRank = 26, chargedMove3 = "Psychic", isRawBaseStats = true),
        PokemonMeta("Latias (Mega)", "latias_mega", "latias", "Mega", listOf("dragon", "psychic"), 5428, "Dragon Breath", 1, "Outrage", "Psychic", 48, 42, atk = 289.0, def = 297.0, hp = 190, glRank = 30, ulRank = 14, mlRank = 14, chargedMove3 = "Thunder", isRawBaseStats = true),
        PokemonMeta("Latios (Mega)", "latios_mega", "latios", "Mega", listOf("dragon", "psychic"), 5661, "Dragon Breath", 1, "Dragon Claw", "Psychic", 34, 42, atk = 335.0, def = 241.0, hp = 190, glRank = 70, ulRank = 35, mlRank = 16, chargedMove3 = "Luster Purge", isRawBaseStats = true),
        PokemonMeta("Aggron (Mega)", "aggron_mega", "aggron", "Mega", listOf("steel"), 4844, "Dragon Tail", 3, "Heavy Slam", "Stone Edge", 38, 48, atk = 247.0, def = 331.0, hp = 172, glRank = 20, ulRank = 9, mlRank = 24, chargedMove3 = "Thunder", isRawBaseStats = true),
        PokemonMeta("Audino (Mega)", "audino_mega", "audino", "Mega", listOf("normal", "fairy"), 2856, "Charge Beam", 3, "Body Slam", "Disarming Voice", 32, 38, atk = 147.0, def = 239.0, hp = 230, glRank = 3, ulRank = 20, mlRank = 140, chargedMove3 = "Hyper Beam", isRawBaseStats = true)
    )

    val FALLBACK_SPECIES_FAST_POOL: Map<String, List<String>> = mapOf(
        "tinkaton" to listOf("Fairy Wind", "Rock Smash"),
        "mimikyu" to listOf("Shadow Claw", "Charm", "Astonish"),
        "swampert" to listOf("Mud Shot", "Water Gun"),
        "blastoise" to listOf("Rollout", "Water Gun", "Bite"),
        "feraligatr" to listOf("Shadow Claw", "Waterfall", "Ice Fang"),
        "clodsire" to listOf("Poison Sting", "Mud Shot"),
        "azumarill" to listOf("Bubble", "Rock Smash"),
        "annihilape" to listOf("Counter", "Low Kick"),
        "primeape" to listOf("Karate Chop", "Counter"),
        "mandibuzz" to listOf("Snarl", "Air Slash"),
        "talonflame" to listOf("Incinerate", "Fire Spin", "Peck"),
        "skeledirge" to listOf("Incinerate", "Bite"),
        "cresselia" to listOf("Psycho Cut", "Confusion"),
        "giratina_altered" to listOf("Shadow Claw", "Dragon Breath"),
        "giratina_origin" to listOf("Shadow Claw", "Dragon Tail"),
        "poliwrath" to listOf("Counter", "Mud Shot", "Bubble"),
        "gastrodon" to listOf("Mud-Slap", "Hidden Power"),
        "quagsire" to listOf("Mud Shot", "Water Gun"),
        "whiscash" to listOf("Mud Shot", "Water Gun"),
        "lickilicky" to listOf("Rollout", "Lick"),
        "serperior" to listOf("Vine Whip", "Iron Tail"),
        "corviknight" to listOf("Sand Attack", "Steel Wing", "Air Slash"),
        "aegislash" to listOf("Psycho Cut", "Air Slash"),
        "cramorant" to listOf("Wing Attack", "Water Gun"),
        "morpeko" to listOf("Thunder Shock", "Bite", "Charge Beam"),
        "palkia_origin" to listOf("Dragon Breath", "Dragon Tail"),
        "dialga_origin" to listOf("Dragon Breath", "Metal Claw"),
        "zacian_crowned" to listOf("Metal Claw", "Snarl", "Quick Attack"),
        "zacian_hero" to listOf("Snarl", "Quick Attack", "Metal Claw"),
        "zamazenta_crowned" to listOf("Metal Claw", "Snarl", "Ice Fang"),
        "kyurem_black" to listOf("Shadow Claw", "Dragon Tail"),
        "kyurem_white" to listOf("Dragon Breath", "Ice Fang", "Steel Wing"),
        "landorus_therian" to listOf("Mud Shot", "Extrasensory"),
        "ho_oh" to listOf("Incinerate", "Hidden Power"),
        "necrozma_dusk_mane" to listOf("Shadow Claw", "Psycho Cut", "Metal Claw"),
        "necrozma_dawn_wings" to listOf("Shadow Claw", "Psycho Cut", "Metal Claw"),
        "rhyperior" to listOf("Mud-Slap", "Smack Down"),
        "yveltal" to listOf("Sucker Punch", "Snarl", "Gust"),
        "xerneas" to listOf("Geomancy", "Tackle"),
        "mewtwo" to listOf("Psycho Cut", "Confusion"),
        "mewtwo_armored" to listOf("Confusion", "Iron Tail"),
        "zygarde_complete" to listOf("Dragon Tail", "Bite"),
        "zygarde" to listOf("Dragon Tail", "Bite"),
        "zygarde_10" to listOf("Dragon Tail", "Bite"),
        "florges" to listOf("Fairy Wind", "Vine Whip"),
        "dragonite" to listOf("Dragon Breath", "Dragon Tail", "Steel Wing"),
        "metagross" to listOf("Bullet Punch", "Zen Headbutt"),
        "excadrill" to listOf("Mud Shot", "Mud-Slap", "Metal Claw"),
        "mamoswine" to listOf("Powder Snow", "Mud-Slap"),
        "groudon" to listOf("Mud Shot", "Dragon Tail"),
        "kyogre" to listOf("Waterfall"),
        "lugia" to listOf("Dragon Tail", "Extrasensory"),
        "snorlax" to listOf("Lick", "Zen Headbutt"),
        "greninja" to listOf("Water Shuriken", "Bubble", "Feint Attack"),
        "trevenant" to listOf("Shadow Claw", "Sucker Punch"),
        "dewgong" to listOf("Ice Shard", "Frost Breath"),
        "walrein" to listOf("Powder Snow", "Frost Breath", "Waterfall"),
        "sandslash_alolan" to listOf("Powder Snow", "Shadow Claw"),
        "ninetales_alolan" to listOf("Powder Snow", "Charm"),
        "ninetales" to listOf("Fire Spin", "Feint Attack", "Ember"),
        "weezing_galarian" to listOf("Fairy Wind", "Tackle"),
        "drapion" to listOf("Poison Sting", "Ice Fang", "Bite"),
        "dunsparce" to listOf("Rollout", "Astonish", "Bite"),
        "wigglytuff" to listOf("Charm", "Feint Attack"),
        "clefable" to listOf("Fairy Wind", "Charm"),
        "bastiodon" to listOf("Smack Down", "Iron Tail"),
        "carbink" to listOf("Rock Throw", "Tackle"),
        "umbreon" to listOf("Snarl", "Feint Attack"),
        "medicham" to listOf("Counter", "Psycho Cut"),
        "sableye" to listOf("Shadow Claw", "Feint Attack"),
        "skarmory" to listOf("Steel Wing", "Air Slash"),
        "altaria" to listOf("Dragon Breath", "Peck"),
        "pelipper" to listOf("Wing Attack", "Water Gun"),
        "mantine" to listOf("Wing Attack", "Bubble", "Bullet Seed"),
        "lanturn" to listOf("Spark", "Water Gun"),
        "jellicent" to listOf("Hex", "Bubble"),
        "abomasnow" to listOf("Powder Snow", "Leafage"),
        "venusaur" to listOf("Vine Whip", "Razor Leaf"),
        "charizard" to listOf("Wing Attack", "Dragon Breath", "Fire Spin"),
        "machamp" to listOf("Counter", "Karate Chop"),
        "scrafty" to listOf("Counter", "Snarl"),
        "obstagoon" to listOf("Counter", "Lick"),
        "malamar" to listOf("Psywave", "Psycho Cut"),
        "guzzlord" to listOf("Dragon Tail", "Snarl"),
        "cobalion" to listOf("Double Kick", "Metal Claw"),
        "virizion" to listOf("Double Kick", "Quick Attack"),
        "registeel" to listOf("Lock-On", "Metal Claw"),
        "melmetal" to listOf("Thunder Shock"),
        "tapu_fini" to listOf("Water Gun", "Hidden Power"),
        "toucannon" to listOf("Bullet Seed", "Peck", "Rock Smash"),
        "golurk" to listOf("Mud-Slap", "Astonish"),
        "dondozo" to listOf("Waterfall", "Tackle"),
        "volcanion" to listOf("Incinerate", "Water Gun"),
        "kommo_o" to listOf("Dragon Tail", "Poison Jab"),
        "regidrago" to listOf("Dragon Breath", "Bite")
    )

    val FALLBACK_SPECIES_CHARGED_POOL: Map<String, List<String>> = mapOf(
        "tinkaton" to listOf("Gigaton Hammer", "Play Rough", "Bulldoze", "Heavy Slam", "Flash Cannon"),
        "mimikyu" to listOf("Shadow Sneak", "Play Rough"),
        "swampert" to listOf("Hydro Cannon", "Earthquake", "Sludge Wave", "Surf", "Muddy Water"),
        "blastoise" to listOf("Hydro Cannon", "Skull Bash", "Ice Beam", "Flash Cannon"),
        "feraligatr" to listOf("Hydro Cannon", "Ice Beam", "Crunch", "Water Pulse"),
        "clodsire" to listOf("Earthquake", "Stone Edge", "Sludge Bomb", "Megahorn", "Acid Spray"),
        "azumarill" to listOf("Ice Beam", "Play Rough", "Hydro Pump"),
        "annihilape" to listOf("Rage Fist", "Ice Punch", "Close Combat", "Shadow Ball", "Night Slash"),
        "primeape" to listOf("Rage Fist", "Close Combat", "Ice Punch", "Night Slash"),
        "mandibuzz" to listOf("Dark Pulse", "Aerial Ace", "Foul Play", "Shadow Ball"),
        "talonflame" to listOf("Fly", "Flame Charge", "Brave Bird", "Incinerate"),
        "skeledirge" to listOf("Torch Song", "Shadow Ball", "Disarming Voice", "Crunch"),
        "cresselia" to listOf("Grass Knot", "Moonblast", "Future Sight", "Aurora Beam"),
        "giratina_altered" to listOf("Dragon Claw", "Ancient Power", "Shadow Sneak", "Shadow Force"),
        "giratina_origin" to listOf("Shadow Ball", "Ominous Wind", "Dragon Pulse", "Shadow Force"),
        "poliwrath" to listOf("Icy Wind", "Scald", "Dynamic Punch", "Ice Punch", "Power-Up Punch"),
        "gastrodon" to listOf("Body Slam", "Earth Power", "Water Pulse", "Earthquake"),
        "quagsire" to listOf("Aqua Tail", "Stone Edge", "Mud Bomb", "Sludge Bomb", "Earthquake"),
        "whiscash" to listOf("Scald", "Mud Bomb", "Blizzard", "Water Pulse"),
        "lickilicky" to listOf("Body Slam", "Shadow Ball", "Earthquake", "Solar Beam"),
        "serperior" to listOf("Frenzy Plant", "Aerial Ace", "Leaf Tornado"),
        "corviknight" to listOf("Air Cutter", "Iron Head", "Sky Attack", "Payback"),
        "dusknoir" to listOf("Shadow Punch", "Dynamic Punch", "Shadow Ball", "Dark Pulse", "Poltergeist", "Ominous Wind", "Psychic"),
        "dusclops" to listOf("Ice Punch", "Shadow Punch", "Poltergeist", "Fire Punch", "Return"),
        "zygarde" to listOf("Crunch", "Earthquake", "Bulldoze", "Outrage"),
        "aegislash" to listOf("Shadow Ball", "Flash Cannon", "Gyro Ball"),
        "cramorant" to listOf("Drill Peck", "Feather Dance", "Hydro Pump"),
        "morpeko" to listOf("Aura Wheel", "Psychic Fangs", "Outrage", "Seed Bomb"),
        "palkia_origin" to listOf("Aqua Tail", "Spacial Rend", "Fire Blast", "Hydro Pump", "Draco Meteor"),
        "dialga_origin" to listOf("Roar of Time", "Iron Head", "Thunder", "Flash Cannon"),
        "zacian_crowned" to listOf("Behemoth Blade", "Close Combat", "Play Rough", "Wild Charge"),
        "zacian_hero" to listOf("Close Combat", "Play Rough", "Wild Charge", "Iron Head"),
        "zamazenta_crowned" to listOf("Behemoth Bash", "Close Combat", "Moonblast", "Crunch"),
        "kyurem_black" to listOf("Freeze Shock", "Fusion Bolt", "Outrage", "Blizzard", "Iron Head"),
        "kyurem_white" to listOf("Ice Burn", "Fusion Flare", "Blizzard", "Dragon Pulse", "Focus Blast"),
        "landorus_therian" to listOf("Sandsear Storm", "Stone Edge", "Superpower", "Earthquake"),
        "ho_oh" to listOf("Sacred Fire", "Brave Bird", "Earthquake", "Solar Beam"),
        "necrozma_dusk_mane" to listOf("Sunsteel Strike", "Dark Pulse", "Iron Head", "Outrage"),
        "necrozma_dawn_wings" to listOf("Moongeist Beam", "Dark Pulse", "Iron Head", "Outrage"),
        "rhyperior" to listOf("Rock Wrecker", "Breaking Swipe", "Superpower", "Surf", "Earthquake"),
        "yveltal" to listOf("Dark Pulse", "Oblivion Wing", "Focus Blast", "Hurricane"),
        "xerneas" to listOf("Close Combat", "Moonblast", "Megahorn", "Thunder"),
        "mewtwo" to listOf("Psystrike", "Shadow Ball", "Focus Blast", "Ice Beam", "Flamethrower"),
        "mewtwo_armored" to listOf("Psystrike", "Dynamic Punch", "Earthquake", "Rock Slide"),
        "zygarde_complete" to listOf("Crunch", "Earthquake", "Outrage", "Bulldoze"),
        "zygarde" to listOf("Crunch", "Earthquake", "Outrage", "Bulldoze"),
        "zygarde_10" to listOf("Crunch", "Earthquake", "Outrage", "Bulldoze"),
        "florges" to listOf("Disarming Voice", "Moonblast", "Trailblaze", "Psychic"),
        "dragonite" to listOf("Dragon Claw", "Superpower", "Outrage", "Hurricane", "Draco Meteor"),
        "metagross" to listOf("Meteor Mash", "Earthquake", "Psychic", "Flash Cannon"),
        "excadrill" to listOf("Drill Run", "Rock Slide", "Iron Head", "Earthquake"),
        "mamoswine" to listOf("Avalanche", "High Horsepower", "Stone Edge", "Bulldoze"),
        "groudon" to listOf("Precipice Blades", "Fire Punch", "Earthquake", "Solar Beam"),
        "kyogre" to listOf("Surf", "Origin Pulse", "Blizzard", "Thunder", "Hydro Pump"),
        "lugia" to listOf("Sky Attack", "Aeroblast", "Hydro Pump", "Future Sight"),
        "snorlax" to listOf("Body Slam", "Superpower", "Earthquake", "Outrage"),
        "greninja" to listOf("Hydro Cannon", "Night Slash", "Brutal Swing", "Aerial Ace"),
        "trevenant" to listOf("Seed Bomb", "Shadow Ball", "Foul Play"),
        "dewgong" to listOf("Icy Wind", "Drill Run", "Blizzard", "Water Pulse"),
        "walrein" to listOf("Icicle Spear", "Earthquake", "Blizzard", "Water Pulse"),
        "sandslash_alolan" to listOf("Ice Punch", "Drill Run", "Blizzard", "Bulldoze"),
        "ninetales_alolan" to listOf("Weather Ball (Ice)", "Chilling Water", "Psyshock", "Dazzling Gleam"),
        "ninetales" to listOf("Weather Ball (Fire)", "Scorching Sands", "Overheat", "Psyshock", "Solar Beam"),
        "weezing_galarian" to listOf("Brutal Swing", "Overheat", "Play Rough", "Sludge"),
        "drapion" to listOf("Crunch", "Aqua Tail", "Sludge Bomb", "Fell Stinger"),
        "dunsparce" to listOf("Rock Slide", "Drill Run", "Ice Beam"),
        "wigglytuff" to listOf("Icy Wind", "Swift", "Disarming Voice", "Play Rough"),
        "clefable" to listOf("Swift", "Meteor Mash", "Moonblast", "Psychic"),
        "bastiodon" to listOf("Stone Edge", "Flamethrower", "Flash Cannon"),
        "carbink" to listOf("Rock Slide", "Moonblast", "Power Gem"),
        "umbreon" to listOf("Foul Play", "Last Resort", "Dark Pulse", "Psychic"),
        "medicham" to listOf("Ice Punch", "Dynamic Punch", "Psychic", "Power-Up Punch"),
        "sableye" to listOf("Foul Play", "Power Gem", "Shadow Sneak"),
        "skarmory" to listOf("Sky Attack", "Brave Bird", "Flash Cannon"),
        "altaria" to listOf("Sky Attack", "Moonblast", "Dazzling Gleam", "Dragon Pulse"),
        "pelipper" to listOf("Weather Ball", "Hurricane", "Blizzard", "Hydro Pump"),
        "mantine" to listOf("Aerial Ace", "Ice Beam", "Water Pulse", "Bubble Beam"),
        "lanturn" to listOf("Surf", "Thunderbolt", "Water Pulse", "Hydro Pump"),
        "jellicent" to listOf("Surf", "Shadow Ball", "Ice Beam", "Bubble Beam"),
        "abomasnow" to listOf("Weather Ball (Ice)", "Energy Ball", "Icy Wind", "Outrage"),
        "venusaur" to listOf("Frenzy Plant", "Sludge Bomb", "Petal Blizzard"),
        "charizard" to listOf("Blast Burn", "Dragon Claw", "Air Cutter", "Overheat"),
        "machamp" to listOf("Cross Chop", "Rock Slide", "Payback", "Close Combat"),
        "scrafty" to listOf("Thunder Punch", "Foul Play", "Power-Up Punch", "Acid Spray"),
        "obstagoon" to listOf("Night Slash", "Cross Chop", "Obstruct", "Hyper Beam"),
        "malamar" to listOf("Superpower", "Foul Play", "Psybeam", "Hyper Beam"),
        "guzzlord" to listOf("Dragon Claw", "Crunch", "Brutal Swing", "Sludge Bomb"),
        "cobalion" to listOf("Sacred Sword", "Stone Edge", "Iron Head"),
        "virizion" to listOf("Sacred Sword", "Leaf Blade", "Stone Edge"),
        "registeel" to listOf("Focus Blast", "Zap Cannon", "Flash Cannon"),
        "melmetal" to listOf("Double Iron Bash", "Superpower", "Rock Slide", "Thunderbolt", "Flash Cannon", "Hyper Beam"),
        "tapu_fini" to listOf("Surf", "Nature's Madness", "Moonblast", "Ice Beam"),
        "toucannon" to listOf("Beak Blast", "Drill Peck", "Rock Blast", "Flash Cannon"),
        "golurk" to listOf("Shadow Punch", "Dynamic Punch", "Earth Power", "Poltergeist"),
        "dondozo" to listOf("Surf", "Liquidation", "Body Slam", "Outrage", "Hydro Pump"),
        "volcanion" to listOf("Overheat", "Earth Power", "Sludge Bomb", "Hydro Pump"),
        "kommo_o" to listOf("Clanging Scales", "Close Combat", "Brick Break", "Boomburst", "Dragon Claw"),
        "regidrago" to listOf("Breaking Swipe", "Outrage", "Dragon Pulse", "Hyper Beam")
    )

    val FAST_MOVE_ENERGY: Map<String, Int> = mapOf(
        "dragon breath" to 4,
        "sand attack" to 4,
        "quick attack" to 8,
        "lock-on" to 5,
        "lock on" to 5,
        "water gun" to 3,
        "lick" to 3,
        "bite" to 4,
        "tackle" to 3,
        "fury cutter" to 4,
        "bug bite" to 3,
        "scratch" to 4,
        "cut" to 2,
        "psywave" to 4,
        "psycho cut" to 9,
        "mud shot" to 9,
        "shadow claw" to 8,
        "counter" to 6,
        "powder snow" to 8,
        "wing attack" to 8,
        "peck" to 8,
        "poison sting" to 9,
        "thunder shock" to 9,
        "fairy wind" to 9,
        "bullet punch" to 7,
        "fire fang" to 6,
        "vine whip" to 8,
        "karate chop" to 9,
        "low kick" to 8,
        "ice fang" to 6,
        "thunder fang" to 6,
        "metal claw" to 7,
        "metal sound" to 8,
        "sucker punch" to 7,
        "poison jab" to 7,
        "spark" to 7,
        "leafage" to 8,
        "steel wing" to 5,
        "rock throw" to 5,
        "acid" to 8,
        "feint attack" to 6,
        "frost breath" to 5,
        "pound" to 4,
        "razor leaf" to 4,
        "force palm" to 10,
        "dragon tail" to 12,
        "waterfall" to 10,
        "fire spin" to 10,
        "snarl" to 13,
        "geomancy" to 13,
        "mud-slap" to 10,
        "mud slap" to 10,
        "charm" to 8,
        "double kick" to 12,
        "air slash" to 9,
        "ice shard" to 10,
        "bubble" to 11,
        "rollout" to 13,
        "smack down" to 8,
        "astonish" to 10,
        "hex" to 13,
        "magical leaf" to 10,
        "bullet seed" to 13,
        "water shuriken" to 14,
        "charge beam" to 11,
        "extrasensory" to 10,
        "hidden power" to 8,
        "infestation" to 12,
        "iron tail" to 7,
        "present" to 12,
        "rock smash" to 7,
        "struggle bug" to 8,
        "take down" to 9,
        "zen headbutt" to 6,
        "gust" to 14,
        "confusion" to 14,
        "volt switch" to 16,
        "splash" to 12,
        "yawn" to 12,
        "incinerate" to 20,
        "ember" to 9
    )

    val MOVE_ENERGY_COST: Map<String, Int> = mapOf(

        "Drum Beating" to 35,
        "Gigaton Hammer" to 60,
        "Bulldoze" to 55,
        "Air Cutter" to 35,
        "Behemoth Blade" to 55,
        "Behemoth Bash" to 45,
        "Secret Sword" to 35,
        "Sacred Sword" to 35,
        "Aqua Jet" to 40,
        "Double Iron Bash" to 35,
        "Bleakwind Storm" to 45,
        "Wildbolt Storm" to 45,
        "Springtide Storm" to 45,
        "Roar of Time" to 65,
        "Iron Head" to 50,
        "Draco Meteor" to 65,
        "Thunder" to 60,
        "Aeroblast" to 75,
        "Sky Attack" to 50,
        "Future Sight" to 65,
        "Surf" to 45,
        "Origin Pulse" to 60,
        "Hydro Pump" to 75,
        "Blizzard" to 75,
        "Close Combat" to 45,
        "Brave Bird" to 55,
        "Play Rough" to 60,
        "Wild Charge" to 45,
        "Shadow Ball" to 50,
        "Ominous Wind" to 45,
        "Dragon Claw" to 50,
        "Ancient Power" to 45,
        "Shadow Force" to 65,
        "Spacial Rend" to 55,
        "Aqua Tail" to 35,
        "Precipice Blades" to 60,
        "Fire Punch" to 40,
        "Psystrike" to 45,
        "Ice Beam" to 55,
        "Moonblast" to 50,
        "Dark Pulse" to 45,
        "Oblivion Wing" to 50,
        "Crunch" to 45,
        "Earthquake" to 65,
        "Sandsear Storm" to 45,
        "Stone Edge" to 55,
        "Superpower" to 40,
        "Sacred Fire" to 65,
        "Sunsteel Strike" to 65,
        "Moongeist Beam" to 65,
        "Rock Slide" to 45,
        "Earth Power" to 50,
        "Outrage" to 60,
        "Meteor Mash" to 45,
        "Drill Run" to 40,
        "Rock Wrecker" to 50,
        "Breaking Swipe" to 50,
        "Avalanche" to 45,
        "High Horsepower" to 55,
        "Ice Punch" to 40,
        "Fusion Flare" to 45,
        "Overheat" to 55,
        "Fusion Bolt" to 45,
        "Glaciate" to 40,
        "Disarming Voice" to 45,
        "Hydro Cannon" to 40,
        "Weather Ball" to 35,
        "Weather Ball (Ice)" to 35,
        "Weather Ball (Fire)" to 35,
        "Weather Ball (Water)" to 35,
        "Weather Ball (Rock)" to 35,
        "Chilling Water" to 45,
        "Dazzling Gleam" to 55,
        "Scorching Sands" to 50,
        "Psycho Boost" to 35,
        "Thunderbolt" to 55,
        "Grass Knot" to 50,
        "Leaf Blade" to 35,
        "Aerial Ace" to 45,
        "Fly" to 45,
        "Flame Charge" to 50,
        "Blast Burn" to 50,
        "Feather Dance" to 50,
        "Shadow Sneak" to 50,
        "Twister" to 45,
        "Air Cutter" to 35,
        "Payback" to 60,
        "Body Slam" to 40,
        "Foul Play" to 40,
        "Night Slash" to 35,
        "Cross Chop" to 35,
        "Dynamic Punch" to 45,
        "Aura Sphere" to 40,
        "Focus Blast" to 75,
        "Sludge Bomb" to 50,
        "Sludge Wave" to 65,
        "Acid Spray" to 45,
        "Poison Fang" to 40,
        "Cross Poison" to 35,
        "Gunk Shot" to 75,
        "Mud Bomb" to 45,
        "Bone Club" to 35,
        "Shadow Bone" to 45,
        "Hurricane" to 60,
        "Acrobatics" to 55,
        "Drill Peck" to 40,
        "Psychic" to 55,
        "Psyshock" to 40,
        "Psychic Fangs" to 35,
        "Lunge" to 45,
        "Megahorn" to 55,
        "X-Scissor" to 40,
        "Power Gem" to 50,
        "Meteor Beam" to 60,
        "Night Shade" to 45,
        "Icy Wind" to 45,
        "Triple Axel" to 45,
        "Icicle Spear" to 40,
        "Freeze Shock" to 60,
        "Ice Burn" to 60,
        "Dragon Pulse" to 55,
        "Brutal Swing" to 35,
        "Flash Cannon" to 65,
        "Heavy Slam" to 50,
        "Magnet Bomb" to 40,
        "Mirror Shot" to 35,
        "Doom Desire" to 40,
        "Frenzy Plant" to 45,
        "Energy Ball" to 45,
        "Seed Bomb" to 40,
        "Power Whip" to 50,
        "Trailblaze" to 45,
        "Solar Beam" to 80,
        "Discharge" to 40,
        "Zap Cannon" to 80,
        "Scald" to 50,
        "Liquidation" to 45,
        "Muddy Water" to 35,
        "Water Pulse" to 50,
        "Nature's Madness" to 50,
        "Swift" to 35,
        "Hyper Beam" to 80,
        "Aura Wheel" to 45,
        "Rage Fist" to 40,
        "Torch Song" to 45,
        "Super Power" to 40,
        "Rock Tomb" to 50,
        "Sand Tomb" to 45,
        "Thunder Punch" to 40,
        "Flamethrower" to 55,
        "Fire Blast" to 80,
        "Last Resort" to 55,
        "Brine" to 60,
        "Dig" to 50,
        "Shadow Punch" to 35,
        "Spirit Shackle" to 40,
        "Darkest Lariat" to 60,
        "Power-Up Punch" to 35,
        "Bubble Beam" to 50,
        "Bug Buzz" to 60,
        "Leaf Tornado" to 40,
        "Stomp" to 40,
        "Petal Blizzard" to 65,
        "Mystical Fire" to 45,
        "Gyro Ball" to 50,
        "Dive" to 40,
        "Skull Bash" to 75,
        "Beak Blast" to 55,
        "Rock Blast" to 40,
        "Brick Break" to 35,
        "Poltergeist" to 75,
        "Boomburst" to 70,
        "Fell Stinger" to 35,
        "Volt Tackle" to 40,
        "Psybeam" to 60,
        "Heat Wave" to 45,
        "Drain Punch" to 40,
        "Fell Stinger+" to 35,
        "Volt Tackle+" to 35,
        "Zap Cannon+" to 45,
        "Acid Spray+" to 40,
        "Liquidation+" to 40,
        "Outrage+" to 50,
        "Dynamic Punch+" to 80,
        "Future Sight+" to 80,
        "Drill Peck+" to 35,
        "Dark Pulse+" to 40,
        "Night Shade+" to 45,
        "Brave Bird+" to 40,
        "Ominous Wind+" to 40,
        "Seed Bomb+" to 40,
        "Mystical Fire+" to 40,
        "Surf+" to 35,
        "Psybeam+" to 45,
        "Brick Break+" to 35
    )

    internal val CPM_TABLE: List<Pair<Double, Double>> = listOf(
        1.0 to 0.094, 1.5 to 0.135137432, 2.0 to 0.16639787, 2.5 to 0.192650919,
        3.0 to 0.21573247, 3.5 to 0.236572661, 4.0 to 0.25572005, 4.5 to 0.273530381,
        5.0 to 0.29024988, 5.5 to 0.306057377, 6.0 to 0.3210876, 6.5 to 0.335445036,
        7.0 to 0.34921268, 7.5 to 0.362457751, 8.0 to 0.37523559, 8.5 to 0.387592406,
        9.0 to 0.39956728, 9.5 to 0.411193551, 10.0 to 0.42250001, 10.5 to 0.432926419,
        11.0 to 0.44310755, 11.5 to 0.453059958, 12.0 to 0.46279839, 12.5 to 0.472336083,
        13.0 to 0.48168495, 13.5 to 0.4908558, 14.0 to 0.49985844, 14.5 to 0.508701765,
        15.0 to 0.51739395, 15.5 to 0.525942511, 16.0 to 0.53435433, 16.5 to 0.542635767,
        17.0 to 0.55079269, 17.5 to 0.558830576, 18.0 to 0.56675452, 18.5 to 0.574569153,
        19.0 to 0.58227891, 19.5 to 0.589887917, 20.0 to 0.59740001, 20.5 to 0.604818814,
        21.0 to 0.61215729, 21.5 to 0.619404122, 22.0 to 0.62656713, 22.5 to 0.633649143,
        23.0 to 0.64065295, 23.5 to 0.647580967, 24.0 to 0.65443563, 24.5 to 0.661219252,
        25.0 to 0.667934, 25.5 to 0.674581896, 26.0 to 0.68116492, 26.5 to 0.687684904,
        27.0 to 0.69414365, 27.5 to 0.70054287, 28.0 to 0.70688421, 28.5 to 0.713168999,
        29.0 to 0.71939909, 29.5 to 0.725575614, 30.0 to 0.7317, 30.5 to 0.734741009,
        31.0 to 0.73776948, 31.5 to 0.740785574, 32.0 to 0.74378943, 32.5 to 0.746781211,
        33.0 to 0.74976104, 33.5 to 0.752729087, 34.0 to 0.75568551, 34.5 to 0.758630378,
        35.0 to 0.76156384, 35.5 to 0.764486065, 36.0 to 0.76739717, 36.5 to 0.770297266,
        37.0 to 0.7731865, 37.5 to 0.776064962, 38.0 to 0.77893275, 38.5 to 0.781790055,
        39.0 to 0.78463697, 39.5 to 0.787473578, 40.0 to 0.7903, 40.5 to 0.792803968,
        41.0 to 0.79530001, 41.5 to 0.797800015, 42.0 to 0.8003, 42.5 to 0.802799995,
        43.0 to 0.8053, 43.5 to 0.8078, 44.0 to 0.81029999, 44.5 to 0.812799985,
        45.0 to 0.81529999, 45.5 to 0.81779999, 46.0 to 0.82029999, 46.5 to 0.82279999,
        47.0 to 0.82529999, 47.5 to 0.82779999, 48.0 to 0.83029999, 48.5 to 0.83279999,
        49.0 to 0.83529999, 49.5 to 0.83779999, 50.0 to 0.84029999, 50.5 to 0.84279999,
        51.0 to 0.84529999
    )

    internal val fastMovePowerMapStatic: Map<String, Int> = mapOf<String, Int>(
        "dragon breath" to 3, "sand attack" to 2, "quick attack" to 5, "lock-on" to 1, "lock on" to 1,
        "water gun" to 3, "lick" to 3, "bite" to 2, "tackle" to 3, "fury cutter" to 3, "bug bite" to 4,
        "scratch" to 3, "cut" to 3, "psywave" to 3, "psycho cut" to 4, "mud shot" to 3, "shadow claw" to 6,
        "counter" to 8, "powder snow" to 6, "wing attack" to 5, "peck" to 6, "poison sting" to 4,
        "thunder shock" to 4, "fairy wind" to 4, "bullet punch" to 7, "fire fang" to 8, "vine whip" to 5,
        "karate chop" to 5, "low kick" to 6, "ice fang" to 8, "thunder fang" to 8, "metal claw" to 5,
        "metal sound" to 5, "sucker punch" to 8, "poison jab" to 7, "spark" to 5, "leafage" to 6,
        "steel wing" to 7, "rock throw" to 8, "ember" to 4, "acid" to 6, "feint attack" to 6,
        "frost breath" to 7, "pound" to 4, "razor leaf" to 9, "force palm" to 13, "dragon tail" to 9,
        "waterfall" to 11, "fire spin" to 11, "snarl" to 5, "geomancy" to 8, "mud-slap" to 11,
        "mud slap" to 11, "charm" to 12, "double kick" to 8, "air slash" to 9, "ice shard" to 9,
        "bubble" to 8, "rollout" to 7, "smack down" to 11, "astonish" to 12, "hex" to 7,
        "magical leaf" to 10, "bullet seed" to 5, "water shuriken" to 6, "charge beam" to 6,
        "extrasensory" to 8, "hidden power" to 9, "infestation" to 10, "iron tail" to 10,
        "present" to 3, "rock smash" to 9, "struggle bug" to 9, "take down" to 14, "zen headbutt" to 8,
        "gust" to 16, "confusion" to 16, "volt switch" to 14, "splash" to 0, "yawn" to 0, "incinerate" to 20
    )

    internal val fastMoveTypeMapStatic: Map<String, String> = mapOf<String, String>(
        "dragon breath" to "dragon", "sand attack" to "ground", "quick attack" to "normal",
        "lock-on" to "normal", "lock on" to "normal", "water gun" to "water", "lick" to "ghost", "bite" to "dark",
        "tackle" to "normal", "fury cutter" to "bug", "bug bite" to "bug", "scratch" to "normal", "cut" to "normal",
        "psywave" to "psychic", "psycho cut" to "psychic", "mud shot" to "ground",
        "shadow claw" to "ghost", "counter" to "fighting", "powder snow" to "ice",
        "wing attack" to "flying", "peck" to "flying", "poison sting" to "poison",
        "thunder shock" to "electric", "fairy wind" to "fairy", "bullet punch" to "steel",
        "fire fang" to "fire", "vine whip" to "grass", "karate chop" to "fighting",
        "low kick" to "fighting", "ice fang" to "ice", "thunder fang" to "electric", "metal claw" to "steel",
        "metal sound" to "steel", "sucker punch" to "dark", "poison jab" to "poison", "spark" to "electric",
        "leafage" to "grass", "steel wing" to "steel", "rock throw" to "rock", "ember" to "fire",
        "acid" to "poison", "feint attack" to "dark", "frost breath" to "ice", "pound" to "normal", "razor leaf" to "grass",
        "force palm" to "fighting", "dragon tail" to "dragon", "waterfall" to "water",
        "fire spin" to "fire", "snarl" to "dark", "geomancy" to "fairy", "mud-slap" to "ground", "mud slap" to "ground",
        "charm" to "fairy", "double kick" to "fighting", "air slash" to "flying",
        "ice shard" to "ice", "bubble" to "water", "rollout" to "rock", "smack down" to "rock",
        "astonish" to "ghost", "hex" to "ghost", "magical leaf" to "grass",
        "bullet seed" to "grass", "water shuriken" to "water", "charge beam" to "electric",
        "extrasensory" to "psychic", "hidden power" to "normal", "infestation" to "bug", "iron tail" to "steel",
        "present" to "normal", "rock smash" to "fighting", "struggle bug" to "bug", "take down" to "normal",
        "zen headbutt" to "psychic", "gust" to "flying", "confusion" to "psychic", "volt switch" to "electric",
        "splash" to "water", "yawn" to "normal", "incinerate" to "fire"
    )

    val ALL_SHIELD_PERMUTATIONS: List<Triple<Int, Int, String>> = listOf(
        Triple(0, 0, "0v0"),
        Triple(0, 1, "0v1"),
        Triple(0, 2, "0v2"),
        Triple(1, 0, "1v0"),
        Triple(1, 1, "1v1"),
        Triple(1, 2, "1v2"),
        Triple(2, 0, "2v0"),
        Triple(2, 1, "2v1"),
        Triple(2, 2, "2v2")
    )
}

internal fun OverlayService.Companion.getPvpStageMultiplierStatic(stage: Int): Double {
    val s = stage.coerceIn(-4, 4)
    return if (s >= 0) {
        (4.0 + s.toDouble()) / 4.0
    } else {
        4.0 / (4.0 - s.toDouble())
    }
}

internal fun OverlayService.Companion.isMimikyuSpeciesStatic(name: String?): Boolean {
    if (name.isNullOrBlank()) return false
    return name.lowercase().contains("mimikyu")
}

internal fun OverlayService.Companion.isMorpekoSpeciesStatic(name: String?): Boolean {
    if (name.isNullOrBlank()) return false
    return FormResolver.extractBaseSpecies(name).equals("morpeko", ignoreCase = true) ||
        name.lowercase().contains("morpeko")
}

internal fun OverlayService.Companion.isAuraWheelMoveStatic(moveName: String?): Boolean {
    if (moveName.isNullOrBlank()) return false
    return moveName.trim().equals("Aura Wheel", ignoreCase = true)
}

internal fun OverlayService.Companion.resolveEffectiveChargedMoveTypeStatic(
    attackerSpecies: String?,
    moveName: String?,
    baseMoveType: String,
    isAttackerMorpekoHangry: Boolean
): String {
    if (isMorpekoSpeciesStatic(attackerSpecies) && isAuraWheelMoveStatic(moveName)) {
        return if (isAttackerMorpekoHangry) "dark" else "electric"
    }
    return baseMoveType
}

internal fun OverlayService.Companion.resolveMoveBuffEffectStatic(moveName: String): MoveBuffEffect {
    val clean = moveName.replace("*", "").trim().lowercase()
    if (clean.isEmpty()) return MoveBuffEffect()
    val idKey = clean.replace(" ", "_").replace("-", "_")
    return DYNAMIC_MOVE_BUFF_TABLE[clean]
        ?: DYNAMIC_MOVE_BUFF_TABLE[idKey]
        ?: BASELINE_MOVE_BUFF_EFFECTS[clean]
        ?: MoveBuffEffect()
}

internal fun OverlayService.Companion.isDominatedSameTypeChargedPairStatic(
    c1Name: String,
    c2Name: String,
    myTypes: List<String> = emptyList()
): Boolean {
    val clean1 = c1Name.replace("*", "").trim()
    val clean2 = c2Name.replace("*", "").trim()
    if (clean1.isEmpty() || clean2.isEmpty() || clean1.equals(clean2, ignoreCase = true)) {
        return false
    }
    val defaultType = myTypes.firstOrNull() ?: "normal"
    val s1 = resolveChargedMoveStatsStatic(clean1, defaultType)
    val s2 = resolveChargedMoveStatsStatic(clean2, defaultType)
    if (!s1.type.equals(s2.type, ignoreCase = true)) {
        return false
    }
    val b1 = resolveMoveBuffEffectStatic(clean1)
    val b2 = resolveMoveBuffEffectStatic(clean2)

    fun hasPositiveBuff(b: MoveBuffEffect): Boolean =
        b.chance >= 0.25 && (b.selfAtkDelta > 0 || b.selfDefDelta > 0 || b.oppAtkDelta < 0 || b.oppDefDelta < 0)

    fun hasSelfDebuff(b: MoveBuffEffect): Boolean =
        b.chance >= 0.50 && (b.selfAtkDelta < 0 || b.selfDefDelta < 0)

    val e1 = s1.energyCost.coerceIn(35, 80)
    val e2 = s2.energyCost.coerceIn(35, 80)
    val dpe1 = s1.power.toDouble() / e1.toDouble()
    val dpe2 = s2.power.toDouble() / e2.toDouble()

    // Check if s2 is dominated by s1
    val s2DominatedByS1 = !hasPositiveBuff(b2) && !hasSelfDebuff(b1) && (
        (e2 >= e1 && s2.power <= s1.power) ||
            (e1 - e2 < 15 && dpe1 >= dpe2 * 1.15 && s1.power >= s2.power)
        )
    // Check if s1 is dominated by s2
    val s1DominatedByS2 = !hasPositiveBuff(b1) && !hasSelfDebuff(b2) && (
        (e1 >= e2 && s1.power <= s2.power) ||
            (e2 - e1 < 15 && dpe2 >= dpe1 * 1.15 && s2.power >= s1.power)
        )
    return s2DominatedByS1 || s1DominatedByS2
}

internal fun OverlayService.Companion.isPoolDominatedOrIllegalAltChargedMoveStatic(
    moveName: String,
    poolMoveNames: List<String>,
    recommendedMoveNames: List<String> = emptyList(),
    speciesTypes: List<String> = emptyList(),
    cpCap: Int = 1500
): Boolean {
    val clean = moveName.replace("*", "").trim()
    if (clean.isEmpty()) return true
    val low = clean.lowercase()
    if (low == "struggle" || low == "frustration") return true
    if (low == "return") {
        if (cpCap >= 10000) return true
        val isOfficiallyRec = recommendedMoveNames.any { it.replace("*", "").trim().equals("return", ignoreCase = true) }
        if (!isOfficiallyRec) return true
    }

    val defType = speciesTypes.firstOrNull() ?: "normal"
    val s = resolveChargedMoveStatsStatic(clean, defType)
    val b = resolveMoveBuffEffectStatic(clean)
    val hasPosBuff = b.chance >= 0.25 && (b.selfAtkDelta > 0 || b.selfDefDelta > 0 || b.oppAtkDelta < 0 || b.oppDefDelta < 0)
    if (hasPosBuff) return false

    val e = s.energyCost.coerceIn(35, 80)
    val p = max(1, s.power)
    val dpe = p.toDouble() / e.toDouble()
    val stab = if (speciesTypes.any { it.equals(s.type, ignoreCase = true) }) 1.2 else 1.0

    for (rawOther in poolMoveNames) {
        val other = rawOther.replace("*", "").trim()
        if (other.isEmpty() || other.equals(clean, ignoreCase = true)) continue
        val oLow = other.lowercase()
        if (oLow == "struggle" || oLow == "frustration") continue
        if (oLow == "return" && cpCap >= 10000) continue

        val sO = resolveChargedMoveStatsStatic(other, defType)
        val bO = resolveMoveBuffEffectStatic(other)
        val oHasSelfDebuff = bO.chance >= 0.50 && (bO.selfAtkDelta < 0 || bO.selfDefDelta < 0)
        if (oHasSelfDebuff) continue

        val eO = sO.energyCost.coerceIn(35, 80)
        val pO = max(1, sO.power)
        val dpeO = pO.toDouble() / eO.toDouble()

        if (sO.type.equals(s.type, ignoreCase = true)) {
            val sameCostOrBetter = eO <= e && pO >= p && (eO < e || pO > p)
            val muchBetterSameType = (eO - e <= 10) && dpeO >= dpe * 1.22 && pO >= p + 15
            if (sameCostOrBetter || muchBetterSameType) return true
        }
        val stabO = if (speciesTypes.any { it.equals(sO.type, ignoreCase = true) }) 1.2 else 1.0
        if (p <= 55 && e >= 45 && eO <= e - 5 && pO * stabO >= p * stab * 1.15) {
            return true
        }
    }
    return false
}

internal fun OverlayService.Companion.simulateTurnByTurnChargedCycleStatic(
    c1Name: String,
    c1Pct: Int,
    c1Stats: MoveStats,
    c2Name: String,
    c2Pct: Int,
    c2Stats: MoveStats,
    fastEpt: Double,
    defShields: Int,
    attackerTypes: List<String>,
    c3Name: String? = null,
    c3Pct: Int = 0,
    c3Stats: MoveStats? = null,
    isMorpeko: Boolean = false,
    auraWheelElectricPct: Int = 0,
    auraWheelDarkPct: Int = 0
): ChargedCycleSimResult {
    data class SimMoveCandidate(
        val name: String,
        val pct: Int,
        val energy: Int,
        val type: String,
        val atkStage: Double,
        val defStage: Double,
        val effPace: Double,
        var debuffRepeatMult: Double = 1.0
    )

    fun pctForThrow(m: SimMoveCandidate, isHangry: Boolean): Int {
        if (isMorpeko && isAuraWheelMoveStatic(m.name) && auraWheelElectricPct > 0 && auraWheelDarkPct > 0) {
            return if (isHangry) auraWheelDarkPct else auraWheelElectricPct
        }
        return m.pct
    }

    fun buildCandidate(name: String, pct: Int, stats: MoveStats): SimMoveCandidate {
        val e = stats.energyCost.coerceIn(35, 80)
        val b = resolveMoveBuffEffectStatic(name)
        val atkStg = (b.selfAtkDelta - b.oppDefDelta).toDouble() * b.chance
        val defStg = (b.selfDefDelta - b.oppAtkDelta).toDouble() * b.chance
        val pace = Math.pow(50.0 / e.toDouble(), 0.28).coerceIn(0.84, 1.22)
        return SimMoveCandidate(
            name = name.trim(),
            pct = pct.coerceIn(5, 100),
            energy = e,
            type = stats.type.lowercase().trim(),
            atkStage = atkStg,
            defStage = defStg,
            effPace = pace
        )
    }

    val moves = mutableListOf<SimMoveCandidate>()
    val m1 = buildCandidate(c1Name, c1Pct, c1Stats)
    moves.add(m1)
    if (c2Name.isNotBlank() && !c2Name.trim().equals(c1Name.trim(), ignoreCase = true)) {
        moves.add(buildCandidate(c2Name, c2Pct, c2Stats))
    } else if (moves.size == 1) {
        moves.add(buildCandidate(c2Name, c2Pct, c2Stats))
    }
    if (moves.size == 2) {
        moves.sortWith(
            compareBy<SimMoveCandidate> { it.energy }
                .thenByDescending { it.pct }
                .thenBy { it.name.lowercase() }
        )
    }
    val hasDistinctThirdMove = !c3Name.isNullOrBlank() && c3Pct > 0 && c3Stats != null &&
        moves.none { it.name.equals(c3Name.trim(), ignoreCase = true) }
    if (hasDistinctThirdMove) {
        moves.add(buildCandidate(c3Name!!, c3Pct, c3Stats!!))
    }

    for (m in moves) {
        val b = resolveMoveBuffEffectStatic(m.name)
        val isHeavySelf = b.chance >= 0.5 && (b.selfAtkDelta <= -2 || b.selfDefDelta <= -2)
        if (!isHeavySelf) continue
        val hasEqualTypeNonDebuff = moves.any { o ->
            if (o === m || o.type != m.type) return@any false
            val bO = resolveMoveBuffEffectStatic(o.name)
            !(bO.chance >= 0.5 && (bO.selfAtkDelta <= -2 || bO.selfDefDelta <= -2))
        }
        if (!hasEqualTypeNonDebuff) {
            val rhoAtk = min(1.0, (max(0, -b.selfAtkDelta).toDouble() * b.chance) / 2.0)
            val rhoDef = min(1.0, (max(0, -b.selfDefDelta).toDouble() * b.chance) / 2.0)
            m.debuffRepeatMult = max(0.55, 1.0 - 0.30 * (rhoAtk + rhoDef))
        }
    }

    data class SequenceEval(
        val label: String,
        val pressure: Double,
        val activeEnergy: Double
    )

    val sequenceEvals = mutableListOf<SequenceEval>()

    // Helper: evaluate unshielded single throw OR rapid back-to-back 2-throw sequence (mA -> mB, including mA == mB spam!)
    fun evalUnshieldedPayload(
        mA: SimMoveCandidate,
        mB: SimMoveCandidate? = null,
        priorAtkStage: Double = 0.0,
        startHangry: Boolean = false
    ): Triple<Double, Double, Double> {
        val firstMult = (1.0 + 0.16 * priorAtkStage).coerceIn(0.74, 1.45)
        val aPct = pctForThrow(mA, startHangry).toDouble()
        if (mB == null) {
            val base = (aPct * firstMult) * mA.effPace
            val buffVal = max(0.0, mA.atkStage) * 8.0 + max(0.0, mA.defStage) * 7.5 -
                max(0.0, -mA.defStage) * 4.5 - max(0.0, -mA.atkStage) * 4.0
            return Triple(base, buffVal, mA.energy.toDouble())
        }
        val totalE = (mA.energy + mB.energy).toDouble()
        val d1 = aPct * firstMult
        val secondMult = (1.0 + 0.18 * (priorAtkStage + mA.atkStage)).coerceIn(0.72, 1.48)
        val bPct = pctForThrow(mB, !startHangry).toDouble()
        val d2 = bPct * secondMult
        val totalDmg = d1 + d2
        // Normalize 2-throw cumulative damage to a 50E cycle while rewarding low total energy (e.g. 35E+35E=70E vs 75E-80E nuke)
        val seqPace = (50.0 / totalE) * Math.pow(76.0 / totalE, 0.22).coerceIn(0.82, 1.18)
        val koReachBonus = if (totalDmg >= 96.0 && totalE <= 80.0) {
            (85.0 - totalE).coerceAtLeast(3.0) * 0.24
        } else 0.0
        val earlyReleaseBonus = if (mA.energy <= 40 && totalE <= 80.0) {
            (45 - mA.energy).toDouble() * 0.18
        } else 0.0
        val base = totalDmg * seqPace + koReachBonus + earlyReleaseBonus
        val buffVal = mA.atkStage * 8.5 + mA.defStage * 7.5 +
            max(0.0, mB.atkStage) * 4.0 + max(0.0, mB.defStage) * 3.5 -
            max(0.0, -mB.defStage) * 3.2 - max(0.0, -mB.atkStage) * 2.8
        val effEnergy = mA.energy * 0.55 + mB.energy * 0.45
        return Triple(base, buffVal, effEnergy)
    }

    when {
        defShields <= 0 -> {
            // 0 Shields: flexibly compare single throws AND all ordered 2-throw sequences (including 35E -> 35E back-to-back)
            for (i in moves.indices) {
                val mA = moves[i]
                val (singleBase, singleBuff, singleE) = evalUnshieldedPayload(mA, null, 0.0, false)
                sequenceEvals.add(
                    SequenceEval(
                        label = "1x:${mA.name}",
                        pressure = singleBase * 1.70 + singleBuff,
                        activeEnergy = singleE
                    )
                )
                for (j in moves.indices) {
                    val mB = moves[j]
                    if (mA.energy + mB.energy <= 95) {
                        val (pairBase, pairBuff, pairE) = evalUnshieldedPayload(mA, mB, 0.0, false)
                        sequenceEvals.add(
                            SequenceEval(
                                label = "2x:${mA.name}->${mB.name}",
                                pressure = pairBase * 1.70 + pairBuff,
                                activeEnergy = pairE
                            )
                        )
                    }
                }
            }
        }
        defShields == 1 -> {
            // 1 Shield: evaluate all ordered (mA [shielded] -> mB) AND rapid 3-throw (mA [shielded] -> mB -> mC) sequences
            for (i in moves.indices) {
                val mA = moves[i]
                val mAPct0 = pctForThrow(mA, false)
                val credibilityMult = if (mAPct0 < 18 && mA.atkStage <= 0.0 && mA.defStage <= 0.0) 0.55 else 1.0
                val shieldThrowStatVal = mA.defStage * 9.5 + max(0.0, mA.atkStage) * 6.5 -
                    max(0.0, -mA.defStage) * 11.0 - max(0.0, -mA.atkStage) * 8.5
                for (j in moves.indices) {
                    val mB = moves[j]
                    val (followBase, followBuff, followE) = evalUnshieldedPayload(mB, null, mA.atkStage, true)
                    val energySavings = max(0.0, followE - mA.energy.toDouble())
                    val tempoBonus = (energySavings * 0.45 + (55.0 - mA.energy.toDouble()) * 0.22) * credibilityMult * mA.debuffRepeatMult
                    val totalPressure = (followBase * 1.24 * mB.debuffRepeatMult) + tempoBonus + shieldThrowStatVal + followBuff * 0.50
                    sequenceEvals.add(
                        SequenceEval(
                            label = "1S:${mA.name}->${mB.name}",
                            pressure = totalPressure,
                            activeEnergy = mA.energy * 0.55 + followE * 0.45
                        )
                    )
                    // Also check rapid post-shield double-tap (mA [shielded] -> mB -> mC) when mB + mC <= 80E
                    for (k in moves.indices) {
                        val mC = moves[k]
                        if (mB.energy + mC.energy <= 80) {
                            val (dblBase, dblBuff, dblE) = evalUnshieldedPayload(mB, mC, mA.atkStage, true)
                            val dblSavings = max(0.0, (mB.energy + mC.energy) * 0.55 - mA.energy.toDouble())
                            val dblTempo = (dblSavings * 0.45 + (55.0 - mA.energy.toDouble()) * 0.22) * credibilityMult * mA.debuffRepeatMult
                            sequenceEvals.add(
                                SequenceEval(
                                    label = "1S-3x:${mA.name}->${mB.name}->${mC.name}",
                                    pressure = (dblBase * 1.24 * min(mB.debuffRepeatMult, mC.debuffRepeatMult)) + dblTempo + shieldThrowStatVal + dblBuff * 0.45,
                                    activeEnergy = mA.energy * 0.52 + dblE * 0.48
                                )
                            )
                        }
                    }
                }
            }
        }
        else -> {
            // 2 Shields: evaluate all ordered (mA [shielded] -> mB [shielded] -> mC [or mC->mC spam]) sequences
            for (i in moves.indices) {
                val mA = moves[i]
                for (j in moves.indices) {
                    val mB = moves[j]
                    val burnEnergy = (mA.energy + mB.energy) * 0.5
                    val avgBurnAtk = (mA.atkStage + mB.atkStage) * 0.5
                    val avgBurnDef = (mA.defStage + mB.defStage) * 0.5
                    val cycle3Reach = ((fastEpt / 3.5) * (50.0 / burnEnergy)).coerceIn(0.68, 1.34)
                    val compoundedStatValue = avgBurnDef * 13.5 + avgBurnAtk * 9.5 -
                        max(0.0, -avgBurnDef) * 9.0 - max(0.0, -avgBurnAtk) * 7.0
                    for (k in moves.indices) {
                        val mC = moves[k]
                        val (followBase, _, followE) = if (mC.energy <= 38) {
                            val (sBase, sBuff, sE) = evalUnshieldedPayload(mC, null, avgBurnAtk * 1.55, false)
                            val (dBase, dBuff, dE) = evalUnshieldedPayload(mC, mC, avgBurnAtk * 1.55, false)
                            if (dBase >= sBase) Triple(dBase, dBuff, dE) else Triple(sBase, sBuff, sE)
                        } else {
                            evalUnshieldedPayload(mC, null, avgBurnAtk * 1.55, false)
                        }
                        val energySavings = max(0.0, followE - burnEnergy)
                        val twoShieldTempoBonus = (energySavings * 0.60 + (55.0 - burnEnergy) * 0.34) * min(mA.debuffRepeatMult, mB.debuffRepeatMult)
                        val totalPressure = (followBase * 0.82 * cycle3Reach * mC.debuffRepeatMult) + twoShieldTempoBonus + compoundedStatValue
                        sequenceEvals.add(
                            SequenceEval(
                                label = "2S:${mA.name}->${mB.name}->${mC.name}",
                                pressure = totalPressure,
                                activeEnergy = burnEnergy * 0.72 + followE * 0.28
                            )
                        )
                    }
                }
            }
        }
    }

    val sortedSeqs = sequenceEvals.sortedWith(
        compareByDescending<SequenceEval> { it.pressure }
            .thenBy { it.activeEnergy }
            .thenBy { it.label }
    )
    val topSeq = sortedSeqs.firstOrNull() ?: SequenceEval("default", 35.0, 50.0)
    val secondSeq = sortedSeqs.firstOrNull { it.label != topSeq.label } ?: topSeq
    val blendedPressure = topSeq.pressure * 0.85 + secondSeq.pressure * 0.15
    val activeCycleEnergy = topSeq.activeEnergy * 0.85 + secondSeq.activeEnergy * 0.15

    // 3-Move coverage & pacing versatility bonus when Super Mega has 3 active moves
    val threeMoveVersatilityBonus = if (hasDistinctThirdMove) {
        val distinctTypesCount = moves.map { it.type }.distinct().size
        val energySpread = (moves.maxOf { it.energy } - moves.minOf { it.energy }).coerceAtLeast(0)
        (distinctTypesCount - 1).coerceAtLeast(0) * 2.2 + (energySpread.coerceAtMost(35) * 0.06)
    } else 0.0

    val dominatedPenalty = if (!hasDistinctThirdMove && isDominatedSameTypeChargedPairStatic(c1Name, c2Name, attackerTypes)) {
        6.5
    } else {
        0.0
    }
    val pacingFactor = ((fastEpt / 3.5) * (50.0 / activeCycleEnergy.coerceIn(35.0, 80.0))).coerceIn(0.78, 1.26)
    val freqMult = 0.82 + 0.18 * pacingFactor
    val bestMovePct = moves.maxOf { it.pct }
    val minEnergy = moves.minOf { it.energy }
    val fastestPct = moves.filter { it.energy == minEnergy }.minOf { it.pct }

    return ChargedCycleSimResult(
        effectivePressure = (blendedPressure + threeMoveVersatilityBonus - dominatedPenalty).coerceAtLeast(10.0),
        effectiveFreqMult = freqMult,
        bestMovePct = bestMovePct,
        fastestMovePct = fastestPct
    )
}

internal fun OverlayService.Companion.applyRecommendedMoves(meta: PokemonMeta): PokemonMeta {
    val cleanSpeciesId = meta.speciesId.lowercase().removeSuffix("_shadow")
    val isBaseForm = cleanSpeciesId == meta.baseSpecies.lowercase() &&
        (meta.formLabel.equals("Base", ignoreCase = true) ||
            meta.formLabel.equals("Kanto", ignoreCase = true) ||
            meta.formLabel.equals("Shadow", ignoreCase = true))
    val rec = RECOMMENDED_CHARGED_MOVES[meta.name]
        ?: RECOMMENDED_CHARGED_MOVES[meta.speciesId.lowercase()]
        ?: RECOMMENDED_CHARGED_MOVES[cleanSpeciesId]
        ?: if (isBaseForm) RECOMMENDED_CHARGED_MOVES[meta.baseSpecies.lowercase()] else null
    if (rec == null) return meta

    val legalPool = SPECIES_CHARGED_MOVES_POOL[meta.speciesId.lowercase()]
        ?: SPECIES_CHARGED_MOVES_POOL[cleanSpeciesId]
        ?: SPECIES_CHARGED_MOVES_POOL[meta.name.lowercase()]
    if (!legalPool.isNullOrEmpty()) {
        val candidateOrder = listOf(
            rec.first,
            rec.second,
            rec.third,
            meta.chargedMove1,
            meta.chargedMove2,
            meta.chargedMove3,
            meta.chargedMove4
        )
        val validOrdered = mutableListOf<String>()
        for (cand in candidateOrder) {
            val matched = legalPool.firstOrNull { it.equals(cand.trim(), ignoreCase = true) }
            if (matched != null && validOrdered.none { it.equals(matched, ignoreCase = true) }) {
                validOrdered.add(matched)
            }
        }
        for (legalMove in legalPool) {
            if (validOrdered.none { it.equals(legalMove, ignoreCase = true) }) {
                validOrdered.add(legalMove)
            }
        }
        val (orderedC1, orderedC2) = orderDefaultChargedMovesStatic(
            meta.speciesId.ifBlank { meta.name },
            validOrdered.getOrNull(0) ?: meta.chargedMove1,
            validOrdered.getOrNull(1) ?: validOrdered.getOrNull(0) ?: meta.chargedMove2
        )
        return meta.copy(
            chargedMove1 = orderedC1,
            chargedMove2 = orderedC2,
            chargedMove3 = validOrdered.getOrNull(2) ?: "",
            chargedMove4 = validOrdered.getOrNull(3) ?: ""
        )
    }

    val (orderedRecC1, orderedRecC2) = orderDefaultChargedMovesStatic(
        meta.speciesId.ifBlank { meta.name },
        rec.first,
        rec.second
    )
    return meta.copy(
        chargedMove1 = orderedRecC1,
        chargedMove2 = orderedRecC2,
        chargedMove3 = rec.third
    )
}

private val FALLBACK_SPECIES_LEGACY_SPECIAL_MOVES: Map<String, List<String>> = mapOf(
    "palkia_origin" to listOf("spacial rend"),
    "dialga_origin" to listOf("roar of time"),
    "zacian_crowned" to listOf("behemoth blade"),
    "zacian_crowned_sword" to listOf("behemoth blade"),
    "zamazenta_crowned" to listOf("behemoth bash"),
    "zamazenta_crowned_shield" to listOf("behemoth bash"),
    "necrozma_dusk_mane" to listOf("sunsteel strike"),
    "necrozma_dawn_wings" to listOf("moongeist beam"),
    "kyurem_black" to listOf("freeze shock"),
    "kyurem_white" to listOf("ice burn"),
    "kyurem" to listOf("glaciate"),
    "groudon" to listOf("precipice blades", "fire punch"),
    "groudon_primal" to listOf("precipice blades", "fire punch"),
    "kyogre" to listOf("origin pulse"),
    "kyogre_primal" to listOf("origin pulse"),
    "landorus_therian" to listOf("sandsear storm"),
    "ho_oh" to listOf("sacred fire", "earthquake"),
    "rhyperior" to listOf("rock wrecker"),
    "metagross" to listOf("meteor mash", "shadow claw"),
    "swampert" to listOf("hydro cannon"),
    "feraligatr" to listOf("hydro cannon", "water gun"),
    "greninja" to listOf("hydro cannon"),
    "primarina" to listOf("hydro cannon"),
    "charizard" to listOf("blast burn", "wing attack", "dragon breath", "ember", "flamethrower"),
    "venusaur" to listOf("frenzy plant"),
    "serperior" to listOf("frenzy plant"),
    "blastoise" to listOf("hydro cannon"),
    "mewtwo" to listOf("psystrike", "shadow ball"),
    "rayquaza" to listOf("dragon ascent", "breaking swipe"),
    "rayquaza_mega" to listOf("dragon ascent", "breaking swipe"),
    "lugia" to listOf("aeroblast"),
    "dewgong" to listOf("ice shard", "icy wind", "aqua jet"),
    "lapras" to listOf("ice shard", "ice beam"),
    "walrein" to listOf("powder snow", "icicle spear"),
    "marowak_alolan" to listOf("shadow bone"),
    "sandslash_alolan" to listOf("shadow claw"),
    "tyranitar" to listOf("smack down"),
    "hydreigon" to listOf("brutal swing"),
    "garchomp" to listOf("earth power"),
    "conkeldurr" to listOf("brutal swing"),
    "umbreon" to listOf("last resort", "psychic"),
    "cresselia" to listOf("grass knot"),
    "cobalion" to listOf("sacred sword"),
    "virizion" to listOf("sacred sword"),
    "terrakion" to listOf("sacred sword"),
    "keldeo" to listOf("sacred sword", "secret sword"),
    "keldeo_resolute" to listOf("sacred sword", "secret sword")
)

internal fun OverlayService.Companion.registerSpeciesLegacySpecialMovesStatic(
    speciesId: String,
    displayName: String,
    moveNames: List<String>
) {
    val norm: Set<String> = moveNames.map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
    val idLower = speciesId.trim().lowercase()
    val baseId = idLower.removeSuffix("_shadow")
    val nameLower = displayName.trim().lowercase().removePrefix("shadow ").trim()
    if (norm.isNotEmpty()) {
        SPECIES_LEGACY_SPECIAL_MOVES[idLower] = norm
        SPECIES_LEGACY_SPECIAL_MOVES[baseId] = norm
        SPECIES_LEGACY_SPECIAL_MOVES[nameLower] = norm
    } else {
        SPECIES_LEGACY_SPECIAL_MOVES.remove(idLower)
        SPECIES_LEGACY_SPECIAL_MOVES.remove(baseId)
        SPECIES_LEGACY_SPECIAL_MOVES.remove(nameLower)
    }
}

internal fun OverlayService.Companion.isSpeciesLegacyOrSpecialMoveStatic(speciesNameOrId: String, moveName: String): Boolean {
    val mLow = moveName.replace("*", "").trim().lowercase()
    if (mLow.isEmpty()) return false
    val sLow = speciesNameOrId.trim().lowercase()
    val cleanName = sLow.replace(Regex("^shadow\\s+"), "").replace(Regex("\\s*\\(shadow\\)"), "").trim()
    val matched = getAllPokemonMeta().firstOrNull {
        it.name.equals(cleanName, ignoreCase = true) || it.speciesId.equals(cleanName, ignoreCase = true)
    }
    val idLow = (matched?.speciesId ?: cleanName.replace(Regex("[()]"), "").replace(Regex("\\s+"), "_")).lowercase()
    val baseId = idLow.removeSuffix("_shadow")
    val dynSet = SPECIES_LEGACY_SPECIAL_MOVES[idLow]
        ?: SPECIES_LEGACY_SPECIAL_MOVES[baseId]
        ?: SPECIES_LEGACY_SPECIAL_MOVES[cleanName]
    if (dynSet != null) return mLow in dynSet
    val fbList = FALLBACK_SPECIES_LEGACY_SPECIAL_MOVES[idLow]
        ?: FALLBACK_SPECIES_LEGACY_SPECIAL_MOVES[baseId]
        ?: FALLBACK_SPECIES_LEGACY_SPECIAL_MOVES[cleanName.replace(Regex("[()]"), "").replace(Regex("\\s+"), "_")]
    return fbList != null && fbList.any { it == mLow }
}

internal fun OverlayService.Companion.stripLegacyMoveMarkStatic(moveName: String?): String {
    return (moveName ?: "").replace("*", "").trim()
}

internal fun OverlayService.Companion.isReturnMoveStatic(moveName: String?): Boolean {
    return stripLegacyMoveMarkStatic(moveName).equals("return", ignoreCase = true)
}

internal fun OverlayService.Companion.isLegacyOrReturnMoveStatic(speciesNameOrId: String, moveName: String?): Boolean {
    val clean = stripLegacyMoveMarkStatic(moveName)
    if (clean.isEmpty()) return false
    return isReturnMoveStatic(clean) || isSpeciesLegacyOrSpecialMoveStatic(speciesNameOrId, clean)
}

internal fun OverlayService.Companion.formatMoveNameWithLegacyMarkStatic(speciesNameOrId: String, moveName: String?): String {
    val clean = stripLegacyMoveMarkStatic(moveName)
    if (clean.isEmpty()) return ""
    return if (isLegacyOrReturnMoveStatic(speciesNameOrId, clean)) "${clean}*" else clean
}

internal fun OverlayService.Companion.orderDefaultChargedMovesStatic(
    speciesNameOrId: String,
    c1: String,
    c2: String
): Pair<String, String> {
    val clean1 = stripLegacyMoveMarkStatic(c1)
    val clean2 = stripLegacyMoveMarkStatic(c2)
    if (clean1.isEmpty() || clean2.isEmpty()) return clean1 to clean2
    if (isReturnMoveStatic(clean2) && !isReturnMoveStatic(clean1)) {
        return clean2 to clean1
    }
    if (!isReturnMoveStatic(clean1) &&
        !isReturnMoveStatic(clean2) &&
        isSpeciesLegacyOrSpecialMoveStatic(speciesNameOrId, clean2) &&
        !isSpeciesLegacyOrSpecialMoveStatic(speciesNameOrId, clean1)
    ) {
        return clean2 to clean1
    }
    return clean1 to clean2
}

internal fun OverlayService.Companion.enforceReturnInSlot1Static(c1: String, c2: String): Pair<String, String> {
    val clean1 = stripLegacyMoveMarkStatic(c1)
    val clean2 = stripLegacyMoveMarkStatic(c2)
    return if (isReturnMoveStatic(clean2) && !isReturnMoveStatic(clean1)) {
        clean2 to clean1
    } else {
        clean1 to clean2
    }
}

internal fun OverlayService.Companion.resolveChargedMoveStatsStatic(moveName: String, fallbackType: String = "normal"): MoveStats {
    val trimmed = moveName.trim()
    if (trimmed.isEmpty()) {
        return MoveStats(trimmed, fallbackType.lowercase().ifBlank { "normal" }, 80, 50)
    }
    val lower = trimmed.lowercase()
    val spaceKey = lower.replace('-', ' ')
    val hyphenKey = lower.replace(' ', '-')
    val underscoreKey = spaceKey.replace(' ', '_')
    if (DYNAMIC_MOVE_DATABASE.isNotEmpty()) {
        DYNAMIC_MOVE_DATABASE[trimmed]?.let { return it }
        DYNAMIC_MOVE_DATABASE[lower]?.let { return it }
        DYNAMIC_MOVE_DATABASE[spaceKey]?.let { return it }
        DYNAMIC_MOVE_DATABASE[hyphenKey]?.let { return it }
        DYNAMIC_MOVE_DATABASE[underscoreKey]?.let { return it }
    }
    MOVE_DATABASE[trimmed]?.let { return it }
    STATIC_MOVE_DATABASE_LOOKUP[lower]?.let { return it }
    STATIC_MOVE_DATABASE_LOOKUP[spaceKey]?.let { return it }
    STATIC_MOVE_DATABASE_LOOKUP[hyphenKey]?.let { return it }
    STATIC_MOVE_DATABASE_LOOKUP[underscoreKey]?.let { return it }
    val fallbackCost = MOVE_ENERGY_COST[trimmed]
        ?: STATIC_MOVE_ENERGY_LOOKUP[lower]
        ?: STATIC_MOVE_ENERGY_LOOKUP[spaceKey]
        ?: STATIC_MOVE_ENERGY_LOOKUP[hyphenKey]
        ?: 50
    return MoveStats(trimmed, fallbackType.lowercase().ifBlank { "normal" }, 80, fallbackCost)
}

internal fun OverlayService.Companion.resolveFastTurnsStatic(moveName: String, fallback: Int = 2): Int {
    val k = moveName.lowercase().trim()
    if (k.isEmpty()) return fallback
    val spaceK = k.replace('-', ' ')
    val hyphenK = spaceK.replace(' ', '-')
    return DYNAMIC_FAST_TURNS[k]
        ?: DYNAMIC_FAST_TURNS[spaceK]
        ?: DYNAMIC_FAST_TURNS[hyphenK]
        ?: FAST_MOVE_TURNS[k]
        ?: FAST_MOVE_TURNS[spaceK]
        ?: FAST_MOVE_TURNS[hyphenK]
        ?: fallback
}

internal fun OverlayService.Companion.resolveFastEnergyStatic(moveName: String, fallbackTurns: Int = 2): Int {
    val k = moveName.lowercase().trim()
    val defaultEnergy = (fallbackTurns * 4).coerceAtLeast(3)
    if (k.isEmpty()) return defaultEnergy
    val spaceK = k.replace('-', ' ')
    val hyphenK = spaceK.replace(' ', '-')
    return DYNAMIC_FAST_ENERGY[k]
        ?: DYNAMIC_FAST_ENERGY[spaceK]
        ?: DYNAMIC_FAST_ENERGY[hyphenK]
        ?: FAST_MOVE_ENERGY[k]
        ?: FAST_MOVE_ENERGY[spaceK]
        ?: FAST_MOVE_ENERGY[hyphenK]
        ?: defaultEnergy
}

internal fun OverlayService.Companion.resolveFastPowerStatic(moveName: String, fallbackTurns: Int = 2): Int {
    val k = moveName.lowercase().trim()
    val defaultPower = (fallbackTurns * 3).coerceAtLeast(3)
    if (k.isEmpty()) return defaultPower
    val spaceK = k.replace('-', ' ')
    val hyphenK = spaceK.replace(' ', '-')
    return DYNAMIC_FAST_POWER[k]
        ?: DYNAMIC_FAST_POWER[spaceK]
        ?: DYNAMIC_FAST_POWER[hyphenK]
        ?: fastMovePowerMapStatic[k]
        ?: fastMovePowerMapStatic[spaceK]
        ?: fastMovePowerMapStatic[hyphenK]
        ?: defaultPower
}

internal fun OverlayService.Companion.resolveFastTypeStatic(moveName: String, fallbackType: String = "normal"): String {
    val k = moveName.lowercase().trim()
    if (k.isEmpty()) return fallbackType
    val spaceK = k.replace('-', ' ')
    val hyphenK = spaceK.replace(' ', '-')
    return DYNAMIC_FAST_TYPE[k]
        ?: DYNAMIC_FAST_TYPE[spaceK]
        ?: DYNAMIC_FAST_TYPE[hyphenK]
        ?: fastMoveTypeMapStatic[k]
        ?: fastMoveTypeMapStatic[spaceK]
        ?: fastMoveTypeMapStatic[hyphenK]
        ?: fallbackType
}

internal fun OverlayService.Companion.clearSimulationCachesStatic() {
    simulationCacheEpoch++
    CACHED_ALL_POKEMON_META = null
    RESOLVED_SPECIES_CACHE.clear()
    TOP_META_POOL_CACHE.clear()
    TOP_30_RANKED_POOL_CACHE.clear()
    PRECOMPUTED_TOP200_9X9_CACHE.clear()
    lastPrecomputedTeamSignature = ""
    FormResolver.clearBaseSpeciesCache()
    clearTeamAndMetaCachesStatic()
}

internal fun OverlayService.Companion.getAllPokemonMeta(): List<PokemonMeta> {
    CACHED_ALL_POKEMON_META?.let { return it }
    val merged = if (DYNAMIC_POKEMON_DATABASE.isEmpty()) {
        POKEMON_META_DATABASE
    } else {
        val dynIds = DYNAMIC_POKEMON_DATABASE.map { it.speciesId.lowercase() }.toSet()
        DYNAMIC_POKEMON_DATABASE + POKEMON_META_DATABASE.filter { !dynIds.contains(it.speciesId.lowercase()) }
    }
    if (DYNAMIC_POKEMON_DATABASE.isNotEmpty()) {
        CACHED_ALL_POKEMON_META = merged
    }
    return merged
}

internal fun OverlayService.Companion.areAllFourLeaguesLoaded(): Boolean {
    return REQUIRED_LEAGUE_KEYS.all { key ->
        val map = LIVE_RANKINGS_MAP[key] ?: LIVE_RANKINGS_MAP[key.removeSuffix(" (10000)")]
        map != null && map.isNotEmpty()
    }
}

internal fun OverlayService.Companion.getGamemasterLoadedCount(): Int {
    return if (DYNAMIC_POKEMON_DATABASE.isNotEmpty()) {
        POKEMON_META_DATABASE.size + DYNAMIC_POKEMON_DATABASE.size
    } else {
        0
    }
}

internal fun OverlayService.Companion.getLeagueRankingsCount(leagueKey: String): Int {
    val trimmed = leagueKey.trim()
    if (trimmed.isEmpty()) return 0
    val upper = trimmed.uppercase()
    LIVE_RANKINGS_MAP[upper]?.size?.takeIf { it > 0 }?.let { return it }
    val norm = normalizeLeagueKeyStatic(trimmed).uppercase()
    LIVE_RANKINGS_MAP[norm]?.size?.takeIf { it > 0 }?.let { return it }
    val withoutCp = upper.replace(Regex("\\s*\\(\\d+\\)\\s*$"), "").trim()
    return LIVE_RANKINGS_MAP[withoutCp]?.size ?: 0
}

internal fun OverlayService.Companion.formatShortSelectedLeagueLabelStatic(leagueKey: String): String {
    val upper = leagueKey.trim().uppercase()
    return when {
        upper == "GREAT LEAGUE" || upper == "GREAT LEAGUE (1500)" -> "GL"
        upper == "ULTRA LEAGUE" || upper == "ULTRA LEAGUE (2500)" -> "UL"
        upper == "MASTER LEAGUE" || upper == "MASTER LEAGUE (10000)" -> "ML"
        upper.contains("MEGA MASTER") || upper == "MASTER LEAGUE (MEGA) (10000)" -> "Mega ML"
        upper.contains("BATTLE FRONTIER") && upper.contains("SPECTRAL") -> "BF (Spectral)"
        upper.contains("BATTLE FRONTIER") && upper.contains("CAULDRON") -> "BF (Cauldron)"
        upper.contains("BATTLE FRONTIER") && upper.contains("MASTER") -> "BF (Master)"
        else -> OverlayService.stripLeagueCpSuffixStatic(leagueKey)
    }
}

internal fun OverlayService.Companion.getSelectedLeaguesRankingsCountsStatic(prefs: SharedPreferences): List<Pair<String, Int>> {
    val allSelected = (getEnabledGblLeaguesStatic(prefs) + getEnabledShow6LeaguesStatic(prefs))
        .map { it.trim() }
        .filter { it.isNotEmpty() }
    val deduped = LinkedHashMap<String, String>()
    for (lg in allSelected) {
        val shortLabel = formatShortSelectedLeagueLabelStatic(lg)
        val dedupKey = shortLabel.uppercase()
        if (!deduped.containsKey(dedupKey)) {
            deduped[dedupKey] = lg
        }
    }
    return deduped.entries.map { (shortUpper, rawKey) ->
        val displayLabel = formatShortSelectedLeagueLabelStatic(rawKey).ifBlank { shortUpper }
        displayLabel to getLeagueRankingsCount(rawKey)
    }
}

internal fun OverlayService.Companion.formatSelectedLeaguesStatusSummaryStatic(prefs: SharedPreferences): String {
    val counts = getSelectedLeaguesRankingsCountsStatic(prefs)
    if (counts.isEmpty()) return "GL: ${getLeagueRankingsCount("GREAT LEAGUE")} • UL: ${getLeagueRankingsCount("ULTRA LEAGUE")} • ML: ${getLeagueRankingsCount("MASTER LEAGUE")}"
    return counts.joinToString(" • ") { (label, count) -> "$label: $count" }
}

internal fun OverlayService.Companion.formatMoveIdDisplay(moveId: String): String {
    if (moveId.isBlank()) return ""
    val upper = moveId.trim().uppercase()
    CANONICAL_MOVE_ID_MAP[upper]?.let { return it }
    DYNAMIC_MOVE_ID_TO_NAME[moveId]?.let { return it }
    DYNAMIC_MOVE_ID_TO_NAME[upper]?.let { return it }
    if (upper.endsWith("_PLUS")) {
        val baseId = upper.removeSuffix("_PLUS")
        val baseDisplay = CANONICAL_MOVE_ID_MAP[baseId]
            ?: DYNAMIC_MOVE_ID_TO_NAME[baseId]
            ?: baseId.lowercase().split("_").joinToString(" ") { w -> w.replaceFirstChar { c -> c.uppercase() } }
        return if (baseDisplay.endsWith("+")) baseDisplay else "$baseDisplay+"
    }
    return moveId.lowercase().split("_").joinToString(" ") { w ->
        w.replaceFirstChar { c -> c.uppercase() }
    }
}

internal fun com.google.gson.JsonObject.optString(key: String): String? =
    get(key)?.takeIf { !it.isJsonNull && it.isJsonPrimitive }?.let { runCatching { it.asString }.getOrNull() }

internal fun com.google.gson.JsonObject.optInt(key: String): Int? =
    get(key)?.takeIf { !it.isJsonNull && it.isJsonPrimitive }?.let { runCatching { it.asDouble.toInt() }.getOrNull() }

internal fun com.google.gson.JsonObject.optDouble(key: String): Double? =
    get(key)?.takeIf { !it.isJsonNull && it.isJsonPrimitive }?.let { runCatching { it.asDouble }.getOrNull() }

internal fun com.google.gson.JsonObject.optJsonArray(key: String): com.google.gson.JsonArray? =
    get(key)?.takeIf { !it.isJsonNull && it.isJsonArray }?.asJsonArray

internal fun com.google.gson.JsonObject.optJsonObject(key: String): com.google.gson.JsonObject? =
    get(key)?.takeIf { !it.isJsonNull && it.isJsonObject }?.asJsonObject

internal fun OverlayService.Companion.parseRankingsJsonStatic(leagueKey: String, jsonStr: String): Int {
    return try {
        val arr = JsonParser.parseString(jsonStr).asJsonArray
        val leagueMap = java.util.concurrent.ConcurrentHashMap<String, PokemonRankingEntry>()
        var rankCounter = 1
        for (el in arr) {
            try {
                if (!el.isJsonObject) continue
                val obj = el.asJsonObject
                val speciesId = obj.optString("speciesId")?.takeIf { it.isNotBlank() } ?: continue
                if (speciesId.endsWith("_shadow", ignoreCase = true)) {
                    DYNAMIC_SHADOW_ELIGIBLE_KEYS.add(speciesId.lowercase().removeSuffix("_shadow"))
                }
                val score = obj.optDouble("score") ?: 80.0
                val entryRank = rankCounter++
                val movesObj = obj.optJsonObject("moves")

                val fastList = mutableListOf<MoveUsage>()
                val rawFast = movesObj?.optJsonArray("fastMoves")
                if (rawFast != null) {
                    for (fm in rawFast) {
                        if (!fm.isJsonObject) continue
                        val fmObj = fm.asJsonObject
                        val mId = fmObj.optString("moveId")?.takeIf { it.isNotBlank() } ?: continue
                        val uses = fmObj.optInt("uses")
                        fastList.add(MoveUsage(mId, uses))
                    }
                }
                fastList.sortByDescending { it.uses ?: 0 }

                val chargedList = mutableListOf<MoveUsage>()
                val rawCharged = movesObj?.optJsonArray("chargedMoves")
                if (rawCharged != null) {
                    for (cm in rawCharged) {
                        if (!cm.isJsonObject) continue
                        val cmObj = cm.asJsonObject
                        val mId = cmObj.optString("moveId")?.takeIf { it.isNotBlank() } ?: continue
                        val uses = cmObj.optInt("uses")
                        chargedList.add(MoveUsage(mId, uses))
                    }
                }
                chargedList.sortByDescending { it.uses ?: 0 }

                val movesetList = mutableListOf<String>()
                val movesetArr = obj.optJsonArray("moveset")
                if (movesetArr != null && movesetArr.size() > 0) {
                    for (i in 0 until movesetArr.size()) {
                        val msEl = movesetArr.get(i)
                        val msId = if (msEl != null && !msEl.isJsonNull && msEl.isJsonPrimitive) msEl.asString else null
                        if (!msId.isNullOrBlank()) movesetList.add(msId)
                    }
                    if (fastList.isEmpty() && movesetList.isNotEmpty()) {
                        fastList.add(MoveUsage(movesetList[0], 100))
                    }
                    if (chargedList.isEmpty() && movesetList.size > 1) {
                        for (i in 1 until movesetList.size) {
                            chargedList.add(MoveUsage(movesetList[i], 100 - i))
                        }
                    }
                }

                val moveCountList = mutableListOf<Int>()
                val mcArr = obj.optJsonArray("moveCount")
                if (mcArr != null) {
                    for (mc in mcArr) {
                        if (mc != null && !mc.isJsonNull && mc.isJsonPrimitive) {
                            runCatching { mc.asDouble.toInt() }.getOrNull()?.let { moveCountList.add(it) }
                        }
                    }
                }

                leagueMap[speciesId.lowercase()] = PokemonRankingEntry(
                    speciesId = speciesId,
                    score = score,
                    moves = RankingMoves(fastMoves = fastList, chargedMoves = chargedList),
                    moveCount = moveCountList.takeIf { it.isNotEmpty() },
                    moveset = movesetList.takeIf { it.isNotEmpty() },
                    rank = entryRank
                )
            } catch (_: Exception) {
                // Skip individual malformed entry without aborting league parsing
            }
        }
        val upperKey = leagueKey.uppercase()
        LIVE_RANKINGS_MAP[upperKey] = leagueMap
        val withoutCp = upperKey.replace(Regex("\\s*\\(\\d+\\)\\s*$"), "").trim()
        if (withoutCp.isNotEmpty()) LIVE_RANKINGS_MAP[withoutCp] = leagueMap
        when (upperKey) {
            "GREAT LEAGUE", "GREAT LEAGUE (1500)" -> {
                LIVE_RANKINGS_MAP["GREAT LEAGUE"] = leagueMap
                LIVE_RANKINGS_MAP["GREAT LEAGUE (1500)"] = leagueMap
            }
            "ULTRA LEAGUE", "ULTRA LEAGUE (2500)" -> {
                LIVE_RANKINGS_MAP["ULTRA LEAGUE"] = leagueMap
                LIVE_RANKINGS_MAP["ULTRA LEAGUE (2500)"] = leagueMap
            }
            "MASTER LEAGUE", "MASTER LEAGUE (10000)" -> {
                LIVE_RANKINGS_MAP["MASTER LEAGUE"] = leagueMap
                LIVE_RANKINGS_MAP["MASTER LEAGUE (10000)"] = leagueMap
            }
            "MEGA GREAT LEAGUE", "MEGA GREAT LEAGUE (1500)" -> {
                LIVE_RANKINGS_MAP["MEGA GREAT LEAGUE"] = leagueMap
                LIVE_RANKINGS_MAP["MEGA GREAT LEAGUE (1500)"] = leagueMap
            }
            "MEGA ULTRA LEAGUE", "MEGA ULTRA LEAGUE (2500)" -> {
                LIVE_RANKINGS_MAP["MEGA ULTRA LEAGUE"] = leagueMap
                LIVE_RANKINGS_MAP["MEGA ULTRA LEAGUE (2500)"] = leagueMap
            }
            "MEGA MASTER LEAGUE", "MEGA MASTER LEAGUE (10000)", "MASTER LEAGUE (MEGA) (10000)" -> {
                LIVE_RANKINGS_MAP["MEGA MASTER LEAGUE"] = leagueMap
                LIVE_RANKINGS_MAP["MEGA MASTER LEAGUE (10000)"] = leagueMap
            }
        }
        clearSimulationCachesStatic()
        leagueMap.size
    } catch (_: Exception) {
        0
    }
}

internal fun OverlayService.Companion.resolveRankingsMapForLeagueStatic(league: String): Map<String, PokemonRankingEntry>? {
    val normLeague = normalizeLeagueKeyStatic(league)
    LIVE_RANKINGS_MAP[normLeague]?.takeIf { it.isNotEmpty() }?.let { return it }
    val upperRaw = league.trim().uppercase()
    LIVE_RANKINGS_MAP[upperRaw]?.takeIf { it.isNotEmpty() }?.let { return it }
    val withoutCp = normLeague.replace(Regex("\\s*\\(\\d+\\)\\s*$"), "").trim().uppercase()
    LIVE_RANKINGS_MAP[withoutCp]?.takeIf { it.isNotEmpty() }?.let { return it }
    val stdLeague = getSameCpStandardLeagueKeyStatic(league)
    return LIVE_RANKINGS_MAP[stdLeague]?.takeIf { it.isNotEmpty() }
        ?: LIVE_RANKINGS_MAP[normalizeLeagueKeyStatic(stdLeague)]?.takeIf { it.isNotEmpty() }
}

internal fun OverlayService.Companion.stripShadowAndBattleFormSuffixStatic(idOrName: String): String =
    PokemonSpeciesUtils.stripShadowAndBattleFormSuffix(idOrName)

internal val CANONICAL_SPECIES_DEX_MAP: Map<String, Int> = mapOf(
    "blastoise" to 9, "pidgeot" to 18, "ninetales" to 38, "poliwrath" to 62,
    "gyarados" to 130, "snorlax" to 143, "mewtwo" to 150, "feraligatr" to 160,
    "ampharos" to 181, "azumarill" to 184, "politoed" to 186, "quagsire" to 195,
    "dunsparce" to 206, "skarmory" to 227, "hooh" to 250, "ho_oh" to 250,
    "swampert" to 260, "pelipper" to 279, "sableye" to 302, "medicham" to 308,
    "altaria" to 334, "whiscash" to 340, "dusclops" to 356, "registeel" to 379,
    "kyogre" to 382, "groudon" to 383, "rayquaza" to 384, "deoxys" to 386,
    "empoleon" to 395, "bastiodon" to 411, "gastrodon" to 423, "garchomp" to 445,
    "mamoswine" to 473, "dusknoir" to 477, "dialga" to 483, "palkia" to 484,
    "giratina" to 487, "cresselia" to 488, "serperior" to 497, "excadrill" to 530,
    "mandibuzz" to 630, "reshiram" to 643, "zekrom" to 644, "landorus" to 645,
    "kyurem" to 646, "keldeo" to 647, "meloetta" to 648, "greninja" to 658,
    "talonflame" to 663, "florges" to 671, "pangoro" to 675, "malamar" to 687,
    "trevenant" to 709, "xerneas" to 716, "yveltal" to 717, "zygarde" to 718,
    "primarina" to 730, "mimikyu" to 778, "tapufini" to 788, "solgaleo" to 791,
    "lunala" to 792, "necrozma" to 800, "melmetal" to 809, "greedent" to 820,
    "corviknight" to 823, "dubwool" to 832, "cramorant" to 845, "morpeko" to 877,
    "zacian" to 888, "zamazenta" to 889, "eternatus" to 890, "urshifu" to 892,
    "ursaluna" to 901, "skeledirge" to 911, "bellibolt" to 939, "tinkaton" to 959,
    "dondozo" to 977, "annihilape" to 979, "clodsire" to 980, "gholdengo" to 1000,
    "sandslash" to 28, "clefable" to 36, "wigglytuff" to 40, "primeape" to 57,
    "tentacruel" to 73, "muk" to 89, "marowak" to 105, "weezing" to 110,
    "dragonite" to 149, "mew" to 151, "jumpluff" to 189, "qwilfish" to 211,
    "raikou" to 243, "entei" to 244, "suicune" to 245, "lugia" to 249,
    "metagross" to 376, "lickilicky" to 463, "rhyperior" to 464, "togekiss" to 468,
    "stunfisk" to 618, "aegislash" to 681, "goodra" to 706, "tapukoko" to 785,
    "tapu_koko" to 785, "tapulele" to 786, "tapu_lele" to 786, "tapubulu" to 787,
    "tapu_bulu" to 787, "tapu_fini" to 788, "zarude" to 893, "enamorus" to 905,
    "baxcalibur" to 998, "venusaur" to 3, "charizard" to 6, "beedrill" to 15,
    "fearow" to 22, "raichu" to 26, "nidoqueen" to 31, "alakazam" to 65,
    "machamp" to 68, "victreebel" to 71, "slowbro" to 80, "dewgong" to 87,
    "gengar" to 94, "lickitung" to 108, "starmie" to 121, "typhlosion" to 157,
    "noctowl" to 164, "lanturn" to 171, "umbreon" to 197, "gligar" to 207,
    "steelix" to 208, "scizor" to 212, "piloswine" to 221, "mantine" to 226,
    "houndoom" to 229, "tyranitar" to 248, "gardevoir" to 282, "vigoroth" to 288,
    "aggron" to 306, "swalot" to 317, "walrein" to 365, "latias" to 380,
    "latios" to 381, "staraptor" to 398, "drapion" to 452, "toxicroak" to 454,
    "abomasnow" to 460, "gliscor" to 472, "gallade" to 475, "audino" to 531,
    "scrafty" to 560, "cofagrigus" to 563, "jellicent" to 593, "galvantula" to 596,
    "ferrothorn" to 598, "chandelure" to 609, "golurk" to 623, "cobalion" to 638,
    "virizion" to 640, "chesnaught" to 652, "delphox" to 655, "diggersby" to 660,
    "carbink" to 703, "volcanion" to 721, "decidueye" to 724, "incineroar" to 727,
    "toucannon" to 733, "toxapex" to 748, "araquanid" to 752, "golisopod" to 768,
    "kommoo" to 784, "kommo_o" to 784, "guzzlord" to 799, "rillaboom" to 812,
    "obstagoon" to 862, "runerigus" to 867, "falinks" to 870, "regidrago" to 895,
    "grafaiai" to 945, "cetitan" to 975
)

internal fun OverlayService.Companion.lookupCanonicalPokemonDexStatic(nameOrId: String, fallbackDex: Int = 0): Int {
    if (fallbackDex > 0) return fallbackDex
    val trimmed = nameOrId.trim().lowercase()
    if (trimmed.isEmpty()) return 0
    val stanceClean = stripShadowAndBattleFormSuffixStatic(trimmed)
    CANONICAL_SPECIES_DEX_MAP[trimmed]?.let { return it }
    CANONICAL_SPECIES_DEX_MAP[stanceClean]?.let { return it }
    val dynMap = DYNAMIC_SPECIES_DEX_MAP
    dynMap[trimmed]?.takeIf { it > 0 }?.let { return it }
    dynMap[stanceClean]?.takeIf { it > 0 }?.let { return it }
    val cleanBase = FormResolver.extractBaseSpecies(stripMegaOrPrimalToBaseNameStatic(stanceClean)).lowercase()
    val alnum = cleanBase.replace(Regex("[^a-z0-9]"), "")
    CANONICAL_SPECIES_DEX_MAP[cleanBase]?.let { return it }
    CANONICAL_SPECIES_DEX_MAP[alnum]?.let { return it }
    dynMap[cleanBase]?.takeIf { it > 0 }?.let { return it }
    val metaHit = POKEMON_META_DATABASE.firstOrNull {
        it.name.equals(trimmed, true) || it.speciesId.equals(trimmed, true) || it.baseSpecies.equals(cleanBase, true)
    }
    return metaHit?.dex?.takeIf { it > 0 } ?: 0
}

internal fun OverlayService.Companion.applyRankingMovesForLeague(meta: PokemonMeta, league: String, isShadow: Boolean = false): PokemonMeta {
    val isSkeledirge = meta.baseSpecies.equals("skeledirge", ignoreCase = true) ||
        meta.speciesId.startsWith("skeledirge", ignoreCase = true)

    val map = resolveRankingsMapForLeagueStatic(league)
    val stdLeagueKey = getSameCpStandardLeagueKeyStatic(league)
    val parentMap = LIVE_RANKINGS_MAP[stdLeagueKey]
        ?: LIVE_RANKINGS_MAP[normalizeLeagueKeyStatic(stdLeagueKey)]
    val baseKey = meta.speciesId.lowercase().removeSuffix("_shadow")
    val stanceKey = stripShadowAndBattleFormSuffixStatic(baseKey)
    val effectiveShadow = isShadow || meta.name.startsWith("Shadow ", ignoreCase = true) || meta.speciesId.endsWith("_shadow", ignoreCase = true)
    fun lookupEntryInMap(m: Map<String, PokemonRankingEntry>?): PokemonRankingEntry? {
        if (m == null) return null
        return if (effectiveShadow) {
            m["${baseKey}_shadow"] ?: m[baseKey] ?: m["${stanceKey}_shadow"] ?: m[stanceKey]
        } else {
            m[baseKey] ?: m["${baseKey}_shadow"] ?: m[stanceKey] ?: m["${stanceKey}_shadow"]
        }
    }
    val entry = lookupEntryInMap(map) ?: lookupEntryInMap(parentMap)

    if (entry == null) {
        if (isSkeledirge) {
            return meta.copy(
                defaultFastMove = "Incinerate",
                fastTurns = 5,
                chargedMove1 = "Torch Song",
                chargedMove2 = "Shadow Ball",
                chargedMove3 = "Disarming Voice"
            )
        }
        return applyRecommendedMoves(meta)
    }

    val cleanSpeciesId = stripShadowAndBattleFormSuffixStatic(meta.speciesId)
    val speciesBaseKey = FormResolver.extractBaseSpecies(meta.name).lowercase()
    val isBaseKanto = cleanSpeciesId == speciesBaseKey

    val gmFastPool = SPECIES_FAST_MOVES_POOL[meta.speciesId.lowercase()]
        ?: SPECIES_FAST_MOVES_POOL[baseKey]
        ?: SPECIES_FAST_MOVES_POOL[cleanSpeciesId]
        ?: SPECIES_FAST_MOVES_POOL[meta.name.lowercase()]
        ?: SPECIES_FAST_MOVES_POOL["${cleanSpeciesId}_shield"]
        ?: SPECIES_FAST_MOVES_POOL["${cleanSpeciesId}_full_belly"]
        ?: if (isBaseKanto) SPECIES_FAST_MOVES_POOL[speciesBaseKey] else null

    val effectiveFastPool = if (!gmFastPool.isNullOrEmpty()) {
        gmFastPool
    } else {
        FALLBACK_SPECIES_FAST_POOL[baseKey]
            ?: FALLBACK_SPECIES_FAST_POOL[cleanSpeciesId]
            ?: FALLBACK_SPECIES_FAST_POOL[meta.name.lowercase()]
            ?: if (isBaseKanto) FALLBACK_SPECIES_FAST_POOL[speciesBaseKey] else null
    }

    // Priority 1: Official recommended moveset[0] for Fast Move, fallback to highest-uses fastMoves[0]
    val topFastId = entry.moveset?.getOrNull(0)?.takeIf { it.isNotBlank() }
        ?: entry.moves.fastMoves.firstOrNull()?.moveId

    val validFastCandidate = topFastId?.let { formatMoveIdDisplay(it) }?.takeIf { cand ->
        cand.isNotBlank() && (effectiveFastPool.isNullOrEmpty() || effectiveFastPool.any { it.equals(cand, ignoreCase = true) })
    }
    val fastName = validFastCandidate ?: meta.defaultFastMove
    val fastTurns = resolveFastTurnsStatic(fastName, meta.fastTurns)

    if (isSkeledirge) {
        return meta.copy(
            defaultFastMove = fastName,
            fastTurns = fastTurns,
            chargedMove1 = "Torch Song",
            chargedMove2 = "Shadow Ball",
            chargedMove3 = "Disarming Voice"
        )
    }

    val gmChargedPool = SPECIES_CHARGED_MOVES_POOL[meta.speciesId.lowercase()]
        ?: SPECIES_CHARGED_MOVES_POOL[baseKey]
        ?: SPECIES_CHARGED_MOVES_POOL[cleanSpeciesId]
        ?: SPECIES_CHARGED_MOVES_POOL[meta.name.lowercase()]
        ?: SPECIES_CHARGED_MOVES_POOL["${cleanSpeciesId}_shield"]
        ?: SPECIES_CHARGED_MOVES_POOL["${cleanSpeciesId}_full_belly"]
        ?: if (isBaseKanto) SPECIES_CHARGED_MOVES_POOL[speciesBaseKey] else null

    val effectiveChargedPool = if (!gmChargedPool.isNullOrEmpty()) {
        gmChargedPool
    } else {
        FALLBACK_SPECIES_CHARGED_POOL[baseKey]
            ?: FALLBACK_SPECIES_CHARGED_POOL[cleanSpeciesId]
            ?: FALLBACK_SPECIES_CHARGED_POOL[meta.name.lowercase()]
            ?: if (isBaseKanto) FALLBACK_SPECIES_CHARGED_POOL[speciesBaseKey] else null
    }

    val orderedChargedNames = mutableListOf<String>()
    fun addCandidate(raw: String?) {
        if (raw != null && raw.trim().uppercase().endsWith("_PLUS")) return
        val formatted = raw?.let { formatMoveIdDisplay(it) }?.trim().orEmpty()
        if (formatted.isBlank() || formatted.endsWith("+") || formatted.equals("Struggle", ignoreCase = true) || formatted.equals("Frustration", ignoreCase = true)) return
        if (effectiveShadow && isReturnMoveStatic(formatted)) return
        if (!effectiveChargedPool.isNullOrEmpty() && effectiveChargedPool.none { it.equals(formatted, ignoreCase = true) }) return
        if (orderedChargedNames.none { it.equals(formatted, ignoreCase = true) }) {
            orderedChargedNames.add(formatted)
        }
    }

    entry.moveset?.drop(1)?.forEach { mId -> addCandidate(mId) }
    entry.moves.chargedMoves.forEach { cm -> addCandidate(cm.moveId) }
    addCandidate(meta.chargedMove1)
    addCandidate(meta.chargedMove2)
    addCandidate(meta.chargedMove3)
    addCandidate(meta.chargedMove4)
    effectiveChargedPool?.forEach { addCandidate(it) }

    val rawC1Name = orderedChargedNames.getOrNull(0) ?: meta.chargedMove1
    val rawC2Name = orderedChargedNames.getOrNull(1) ?: orderedChargedNames.getOrNull(0) ?: meta.chargedMove2
    val (c1Name, c2Name) = orderDefaultChargedMovesStatic(meta.speciesId.ifBlank { meta.name }, rawC1Name, rawC2Name)
    val c3Name = orderedChargedNames.getOrNull(2) ?: ""
    val c4Name = orderedChargedNames.getOrNull(3) ?: ""

    return meta.copy(
        defaultFastMove = fastName,
        fastTurns = fastTurns,
        chargedMove1 = c1Name,
        chargedMove2 = c2Name,
        chargedMove3 = c3Name,
        chargedMove4 = c4Name
    )
}

/**
 * Returns autocomplete suggestions for the Team Builder UI.
 * When typing a base form (e.g. "giratina", "ninetales", "feraligatr", "zacian"),
 * returns Base + all Alternate Forms + Shadow variants.
 */
internal fun OverlayService.Companion.getAutocompletePokemonSuggestions(
    rawQuery: String,
    league: String = "GREAT LEAGUE",
    limit: Int = 20
): List<PokemonAutocompleteSuggestion> {
    val query = rawQuery.trim().lowercase()
    if (query.isEmpty()) return emptyList()

    val isTypingShadow = query.startsWith("shadow") || query.contains(" shadow")
    val strippedQuery = query.removePrefix("shadow").trim()
    val searchToken = strippedQuery.ifEmpty { query }

    val allMeta = getAllPokemonMeta()
    val poolByName = LinkedHashMap<String, PokemonAutocompleteSuggestion>()

    for (meta in allMeta) {
        val isShadow = meta.name.startsWith("Shadow ", ignoreCase = true) || meta.speciesId.endsWith("_shadow", ignoreCase = true)
        val isMegaOrPrimal = meta.name.startsWith("Mega ", ignoreCase = true) || meta.name.startsWith("Primal ", ignoreCase = true) || meta.speciesId.contains("_mega") || meta.speciesId.contains("_primal")
        val baseKey = FormResolver.extractBaseSpecies(meta.name)
        val rankedMeta = computeEffectiveCombatStats(applyRankingMovesForLeague(applyRecommendedMoves(meta), league, isShadow), league)
        val plusMove = resolveMegaPlusMoveStatic(meta.name, league)
        val badge = when {
            isShadow && meta.formLabel != "Base" && meta.formLabel != "Shadow" -> "Shadow • ${meta.formLabel}"
            isShadow -> "Shadow"
            isMegaOrPrimal -> {
                val baseMegaBadge = if (meta.name.startsWith("Primal", ignoreCase = true)) "Primal" else "Mega"
                if (plusMove != null) "$baseMegaBadge • +$plusMove" else baseMegaBadge
            }
            else -> meta.formLabel
        }
        val isAlt = badge != "Base" && badge != "Shadow"

        val keyLower = meta.name.lowercase()
        if (!poolByName.containsKey(keyLower)) {
            poolByName[keyLower] = PokemonAutocompleteSuggestion(
                name = meta.name,
                speciesId = meta.speciesId,
                baseSpecies = baseKey,
                formBadge = badge,
                cp = rankedMeta.defaultCp,
                fastMove = rankedMeta.defaultFastMove,
                chargedMove1 = rankedMeta.chargedMove1,
                chargedMove2 = rankedMeta.chargedMove2,
                isShadow = isShadow,
                isAlternateForm = isAlt
            )
        }

        // Synthesize Shadow option for eligible non-Shadow, non-Mega/Primal Pokémon
        if (!isShadow && !isMegaOrPrimal) {
            val shadowName = "Shadow ${meta.name}"
            val shadowKey = shadowName.lowercase()
            if (!poolByName.containsKey(shadowKey)) {
                val shadowRanked = computeEffectiveCombatStats(applyRankingMovesForLeague(applyRecommendedMoves(meta), league, true), league)
                poolByName[shadowKey] = PokemonAutocompleteSuggestion(
                    name = shadowName,
                    speciesId = "${meta.speciesId}_shadow",
                    baseSpecies = baseKey,
                    formBadge = if (meta.formLabel != "Base") "Shadow • ${meta.formLabel}" else "Shadow",
                    cp = shadowRanked.defaultCp,
                    fastMove = shadowRanked.defaultFastMove,
                    chargedMove1 = shadowRanked.chargedMove1,
                    chargedMove2 = shadowRanked.chargedMove2,
                    isShadow = true,
                    isAlternateForm = isAlt
                )
            }
        }
    }

    val matchedFamilies = HashSet<String>()
    for (opt in poolByName.values) {
        if (opt.baseSpecies.startsWith(searchToken) || opt.baseSpecies.contains(searchToken) || opt.name.lowercase().contains(searchToken)) {
            matchedFamilies.add(opt.baseSpecies)
        }
    }

    val results = poolByName.values.filter { opt ->
        matchedFamilies.contains(opt.baseSpecies) || opt.name.lowercase().contains(query)
    }.sortedWith(
        Comparator { a, b ->
            val aStarts = if (a.baseSpecies.startsWith(searchToken)) 0 else 1
            val bStarts = if (b.baseSpecies.startsWith(searchToken)) 0 else 1
            if (aStarts != bStarts) return@Comparator aStarts - bStarts
            val famCmp = a.baseSpecies.compareTo(b.baseSpecies)
            if (famCmp != 0) return@Comparator famCmp
            if (isTypingShadow) {
                if (a.isShadow != b.isShadow) return@Comparator if (a.isShadow) -1 else 1
            } else {
                if (a.isShadow != b.isShadow) return@Comparator if (a.isShadow) 1 else -1
            }
            if (a.isAlternateForm != b.isAlternateForm) return@Comparator if (a.isAlternateForm) 1 else -1
            a.name.compareTo(b.name)
        }
    )

    return results.take(limit)
}

internal fun OverlayService.Companion.solveLeagueLevelAndCpm(
    uAtk: Double,
    uDef: Double,
    uHp: Double,
    leagueCap: Int,
    maxLevel: Double = 50.0
): Triple<Double, Double, Int> {
    var bestLevel = 1.0
    var bestCpm = 0.094
    var bestCp = 10
    for ((lvl, cpm) in CPM_TABLE) {
        if (lvl > maxLevel + 1e-6) break
        val cp = floor(uAtk * kotlin.math.sqrt(uDef * uHp) * cpm * cpm / 10.0).toInt().coerceAtLeast(10)
        if (cp <= leagueCap) {
            bestLevel = lvl
            bestCpm = cpm
            bestCp = cp
        } else {
            break
        }
    }
    return Triple(bestLevel, bestCpm, bestCp)
}

internal fun OverlayService.Companion.solveLeagueLevelCpm(
    uAtk: Double,
    uDef: Double,
    uHp: Double,
    leagueCap: Int,
    maxLevel: Double = 50.0
): Pair<Double, Int> {
    val (_, cpm, cp) = solveLeagueLevelAndCpm(uAtk, uDef, uHp, leagueCap, maxLevel)
    return cpm to cp
}

/**
 * Resolves PvPoke recommended Fast Move, Charged Move 1, Charged Move 2, and default CP for a Pokémon name,
 * prioritizing live rankings JSON moves when available.
 */
internal fun OverlayService.Companion.resolveRecommendedMovesForSpecies(
    rawName: String,
    league: String = "GREAT LEAGUE",
    customCp: Int? = null,
    customIvs: String? = null,
    isBestBuddy: Boolean = false
): PokemonMeta? {
    val trimmed = rawName.trim()
    if (trimmed.isEmpty()) return null
    val normLeague = normalizeLeagueKeyStatic(league)
    val cacheKey = "${trimmed.lowercase()}|$normLeague|${customCp ?: -1}|${customIvs?.trim()?.lowercase().orEmpty()}|${if (isBestBuddy) 1 else 0}"
    RESOLVED_SPECIES_CACHE[cacheKey]?.let { return it }

    val isShadowInput = isShadowPokemonNameStatic(trimmed)
    val rawCleanNoShadow = stripShadowPrefixStatic(trimmed)
    val cleanNoShadow = Regex("^(.+?)\\s+(alolan|galarian|hisuian|paldean)$", RegexOption.IGNORE_CASE)
        .replace(rawCleanNoShadow) { m ->
            val reg = m.groupValues[2].lowercase().replaceFirstChar { it.uppercase() }
            "${m.groupValues[1].trim()} ($reg)"
        }
    val allMeta = getAllPokemonMeta()
    val cleanUnderscoreId = cleanNoShadow.lowercase().replace("(", "").replace(")", "").replace(Regex("\\s+"), "_")

    fun finalizeShadowResolved(resolved: PokemonMeta): PokemonMeta {
        val withRankMoves = applyRankingMovesForLeague(applyRecommendedMoves(resolved), normLeague, isShadowInput)
        val scaled = computeEffectiveCombatStats(withRankMoves, normLeague, customCp, customIvs, isBestBuddy)
        val displayName = if (isShadowInput && !scaled.name.startsWith("Shadow ", ignoreCase = true)) {
            "Shadow ${scaled.name}"
        } else {
            scaled.name
        }
        return if (displayName != scaled.name) scaled.copy(name = displayName) else scaled
    }

    fun cacheAndReturn(resolved: PokemonMeta?): PokemonMeta? {
        if (resolved != null) {
            if (RESOLVED_SPECIES_CACHE.size > 6000) RESOLVED_SPECIES_CACHE.clear()
            RESOLVED_SPECIES_CACHE[cacheKey] = resolved
        }
        return resolved
    }

    val altFormQuery = when {
        Regex("^Mega\\s+(.+?)\\s+([XY])$", RegexOption.IGNORE_CASE).matches(cleanNoShadow) ->
            Regex("^Mega\\s+(.+?)\\s+([XY])$", RegexOption.IGNORE_CASE).replace(cleanNoShadow) { m ->
                "${m.groupValues[1].trim()} (Mega ${m.groupValues[2].uppercase()})"
            }
        Regex("^Mega\\s+(.+)$", RegexOption.IGNORE_CASE).matches(cleanNoShadow) ->
            Regex("^Mega\\s+(.+)$", RegexOption.IGNORE_CASE).replace(cleanNoShadow) { m ->
                "${m.groupValues[1].trim()} (Mega)"
            }
        Regex("^Primal\\s+(.+)$", RegexOption.IGNORE_CASE).matches(cleanNoShadow) ->
            Regex("^Primal\\s+(.+)$", RegexOption.IGNORE_CASE).replace(cleanNoShadow) { m ->
                "${m.groupValues[1].trim()} (Primal)"
            }
        Regex("^(.+?)\\s*\\(Mega(?:\\s+([XY]))?\\)$", RegexOption.IGNORE_CASE).matches(cleanNoShadow) ->
            Regex("^(.+?)\\s*\\(Mega(?:\\s+([XY]))?\\)$", RegexOption.IGNORE_CASE).replace(cleanNoShadow) { m ->
                val xy = m.groupValues[2].uppercase()
                if (xy.isNotEmpty()) "Mega ${m.groupValues[1].trim()} $xy" else "Mega ${m.groupValues[1].trim()}"
            }
        Regex("^(.+?)\\s*\\(Primal\\)$", RegexOption.IGNORE_CASE).matches(cleanNoShadow) ->
            Regex("^(.+?)\\s*\\(Primal\\)$", RegexOption.IGNORE_CASE).replace(cleanNoShadow) { m ->
                "Primal ${m.groupValues[1].trim()}"
            }
        else -> ""
    }

    val zLower = cleanNoShadow.lowercase()
    if (zLower == "zygarde" || zLower.startsWith("zygarde ") || zLower.startsWith("zygarde(") || zLower.startsWith("zygarde_")) {
        val zChosen = when {
            zLower.contains("10%") || zLower.endsWith("_10") ->
                allMeta.firstOrNull { it.speciesId.equals("zygarde_10", ignoreCase = true) }
            zLower.contains("50%") || zLower.endsWith("_50") || zLower == "zygarde (50%)" ->
                allMeta.firstOrNull { it.speciesId.equals("zygarde", ignoreCase = true) || it.speciesId.equals("zygarde_50", ignoreCase = true) }
            zLower.contains("complete") ->
                allMeta.firstOrNull { it.speciesId.equals("zygarde_complete", ignoreCase = true) }
            getLeagueCpCapStatic(normLeague) > 1500 ->
                allMeta.firstOrNull { it.speciesId.equals("zygarde_complete", ignoreCase = true) }
            else ->
                FormResolver.getVariantsForSpecies("zygarde", normLeague).firstOrNull()
                    ?: allMeta.firstOrNull { it.speciesId.equals("zygarde_complete", ignoreCase = true) }
        }
        if (zChosen != null) {
            return cacheAndReturn(finalizeShadowResolved(zChosen))
        }
    }

    val exactByName = allMeta.find {
        it.name.equals(trimmed, ignoreCase = true) ||
            it.name.equals(cleanNoShadow, ignoreCase = true) ||
            (altFormQuery.isNotEmpty() && it.name.equals(altFormQuery, ignoreCase = true)) ||
            it.speciesId.equals(cleanUnderscoreId, ignoreCase = true) ||
            (cleanNoShadow.contains("zygarde", ignoreCase = true) && cleanNoShadow.contains("complete", ignoreCase = true) && it.speciesId.equals("zygarde_complete", ignoreCase = true))
    }
    if (exactByName != null) {
        return cacheAndReturn(finalizeShadowResolved(exactByName))
    }

    val base = FormResolver.extractBaseSpecies(cleanNoShadow)
    val variants = FormResolver.getVariantsForSpecies(base, normLeague)
    if (variants.isNotEmpty()) {
        val chosen = FormResolver.resolveBestDefaultVariant(variants.first(), cleanNoShadow, normLeague)
        return cacheAndReturn(finalizeShadowResolved(chosen))
    }

    val exactById = allMeta.find {
        it.speciesId.equals(cleanNoShadow.replace(" ", "_"), ignoreCase = true)
    }
    if (exactById != null) {
        return cacheAndReturn(finalizeShadowResolved(exactById))
    }

    val partial = if (cleanNoShadow.length >= 4) {
        val wantMega = isMegaOrPrimalSpeciesStatic(cleanNoShadow)
        val pool = allMeta.filter { cand ->
            val candBase = cand.baseSpecies.lowercase()
            val queryBase = base.lowercase()
            if ((candBase == "mew" && queryBase == "mewtwo") || (candBase == "mewtwo" && queryBase == "mew")) {
                false
            } else if (!wantMega && (isMegaOrPrimalSpeciesStatic(cand.name) || isMegaOrPrimalSpeciesStatic(cand.speciesId))) {
                false
            } else {
                true
            }
        }
        pool.filter {
            it.baseSpecies.startsWith(cleanNoShadow, ignoreCase = true) ||
                it.name.startsWith(cleanNoShadow, ignoreCase = true)
        }.minByOrNull { it.name.length }
            ?: pool.firstOrNull {
                it.name.lowercase().contains(cleanNoShadow.lowercase()) ||
                    (it.baseSpecies.length >= 4 && cleanNoShadow.lowercase().contains(it.baseSpecies.lowercase()))
            }
    } else null
    return cacheAndReturn(partial?.let { finalizeShadowResolved(it) })
}

/**
 * Parses user IV string (e.g. "0/15/15", "15-15-15", "15 15 15") or returns PvPoke default IVs for the league.
 */
internal fun OverlayService.Companion.parseIvTriplet(ivStr: String?, league: String, meta: PokemonMeta): Triple<Int, Int, Int> {
    if (!ivStr.isNullOrBlank()) {
        val parts = ivStr.trim().split(Regex("[/\\-,\\s]+")).mapNotNull { it.toIntOrNull() }
        if (parts.size >= 3) {
            return Triple(
                parts[0].coerceIn(0, 15),
                parts[1].coerceIn(0, 15),
                parts[2].coerceIn(0, 15)
            )
        }
    }
    val cpCap = getLeagueCpCapStatic(league)
    return when {
        cpCap <= 1500 -> {
            val glParts = meta.defaultIvsGl.split("/").mapNotNull { it.toIntOrNull() }
            if (glParts.size >= 3) Triple(glParts[0], glParts[1], glParts[2]) else Triple(1, 15, 15)
        }
        cpCap == 2500 -> {
            val ulParts = meta.defaultIvsUl.split("/").mapNotNull { it.toIntOrNull() }
            if (ulParts.size >= 3) Triple(ulParts[0], ulParts[1], ulParts[2]) else Triple(1, 15, 15)
        }
        else -> Triple(15, 15, 15)
    }
}

internal fun OverlayService.Companion.formatDefaultIvsForLeague(meta: PokemonMeta?, league: String): String {
    if (meta == null) {
        val cpCap = getLeagueCpCapStatic(league)
        return if (cpCap > 2500) "15/15/15" else "1/15/15"
    }
    val (a, d, s) = parseIvTriplet(null, league, meta)
    return "$a/$d/$s"
}

/**
 * Computes League CP-scaled and IV-adjusted effective combat stats (Atk, Def, HP, and CP).
 * Automatically defaults to PvPoke standard IVs and official half-level CPM when customIvs/customCp is blank.
 */
internal fun OverlayService.Companion.computeEffectiveCombatStats(
    meta: PokemonMeta,
    league: String,
    customCp: Int? = null,
    customIvs: String? = null,
    isBestBuddy: Boolean = false
): PokemonMeta {
    val cpCap = getLeagueCpCapStatic(league)
    val isLittle = cpCap == 500
    val isGreat = cpCap == 1500
    val isUltra = cpCap == 2500
    val leagueCap = when {
        isLittle -> 500
        isGreat -> 1500
        isUltra -> 2500
        else -> 10000
    }

    val actualIvs = parseIvTriplet(customIvs, league, meta)
    val maxLvl = if (isBestBuddy) 51.0 else 50.0

    if (meta.isRawBaseStats) {
        val uAtk = (meta.atk + actualIvs.first).coerceAtLeast(20.0)
        val uDef = (meta.def + actualIvs.second).coerceAtLeast(20.0)
        val uHp = (meta.hp.toDouble() + actualIvs.third).coerceAtLeast(20.0)
        val solved = solveLeagueLevelAndCpm(uAtk, uDef, uHp, leagueCap, maxLvl)
        var targetCp = solved.third
        var cpm = solved.second

        if (customCp != null && customCp in 100..(leagueCap + 250) && customCp != solved.third) {
            var exactCpm: Double? = null
            for (i in CPM_TABLE.lastIndex downTo 0) {
                val (lvl, lvlCpm) = CPM_TABLE[i]
                if (lvl > maxLvl + 1e-6) continue
                val lvlCp = floor(uAtk * kotlin.math.sqrt(uDef * uHp) * lvlCpm * lvlCpm / 10.0).toInt().coerceAtLeast(10)
                if (lvlCp == customCp) {
                    exactCpm = lvlCpm
                    break
                }
            }
            if (exactCpm == null && !isBestBuddy && customCp <= leagueCap) {
                for (i in CPM_TABLE.lastIndex downTo 0) {
                    val (lvl, lvlCpm) = CPM_TABLE[i]
                    if (lvl <= maxLvl + 1e-6) break
                    val lvlCp = floor(uAtk * kotlin.math.sqrt(uDef * uHp) * lvlCpm * lvlCpm / 10.0).toInt().coerceAtLeast(10)
                    if (lvlCp == customCp) {
                        exactCpm = lvlCpm
                        break
                    }
                }
            }
            if (exactCpm != null) {
                cpm = exactCpm
                targetCp = customCp
            } else if (customIvs.isNullOrBlank()) {
                cpm = kotlin.math.sqrt((customCp * 10.0) / (uAtk * kotlin.math.sqrt(uDef * uHp))).coerceIn(0.094, 0.8453)
                targetCp = customCp
            }
        }
        return meta.copy(
            defaultCp = targetCp,
            atk = uAtk * cpm,
            def = uDef * cpm,
            hp = floor(uHp * cpm).toInt().coerceAtLeast(10),
            isRawBaseStats = false
        )
    }

    // Static POKEMON_META_DATABASE entries: derive true reference CP from actual (atk, def, hp) stat product
    val statRefCp = floor(meta.atk * kotlin.math.sqrt(meta.def * meta.hp.toDouble()) / 10.0).coerceAtLeast(100.0)
    val refCpm = when {
        statRefCp > 2500.0 -> 0.8403
        statRefCp > 1550.0 -> 0.7903
        else -> 0.7317
    }
    val refIvs = when {
        statRefCp > 2500.0 -> Triple(15, 15, 15)
        else -> Triple(1, 15, 15)
    }

    val adjAtkAtRef = (meta.atk + (actualIvs.first - refIvs.first) * refCpm).coerceAtLeast(20.0)
    val adjDefAtRef = (meta.def + (actualIvs.second - refIvs.second) * refCpm).coerceAtLeast(20.0)
    val adjHpAtRef = (meta.hp.toDouble() + (actualIvs.third - refIvs.third) * refCpm).coerceAtLeast(20.0)

    val refProd = (meta.atk * kotlin.math.sqrt(meta.def * meta.hp.toDouble())).coerceAtLeast(1.0)
    val adjProd = (adjAtkAtRef * kotlin.math.sqrt(adjDefAtRef * adjHpAtRef)).coerceAtLeast(1.0)
    val ivCpRatio = adjProd / refProd

    val defaultLeagueCp = when {
        isLittle -> min(500, max(100, (statRefCp * 0.33).roundToInt()))
        isGreat -> if (meta.defaultCp <= 1500) meta.defaultCp else 1498
        isUltra -> when {
            meta.defaultCp in 1501..2500 -> meta.defaultCp
            meta.defaultCp > 2500 -> 2496
            else -> min(2500, (statRefCp * 1.65).roundToInt())
        }
        else -> if (meta.defaultCp > 2500) meta.defaultCp else (statRefCp * 1.45).roundToInt().coerceAtMost(4720)
    }

    val targetCp = if (customCp != null && customCp in 100..(leagueCap + 100)) {
        customCp
    } else if (!isLittle && !isGreat && !isUltra) {
        (defaultLeagueCp * ivCpRatio).roundToInt().coerceAtLeast(100)
    } else {
        defaultLeagueCp
    }

    val effectiveRefCp = (statRefCp * ivCpRatio).coerceAtLeast(100.0)
    val cpmScale = kotlin.math.sqrt(targetCp.toDouble() / effectiveRefCp).coerceIn(0.35, 1.45)

    return meta.copy(
        defaultCp = targetCp,
        atk = adjAtkAtRef * cpmScale,
        def = adjDefAtRef * cpmScale,
        hp = (adjHpAtRef * cpmScale).roundToInt().coerceAtLeast(10)
    )
}

internal fun OverlayService.Companion.parseGamemasterJsonStatic(jsonStr: String) {
    try {
        val root = JsonParser.parseString(jsonStr).asJsonObject
        val movesArr: JsonArray? = root.optJsonArray("moves")
        val fastMoveNames = HashMap<String, String>()
        if (movesArr != null) {
            for (el in movesArr) {
                try {
                    if (!el.isJsonObject) continue
                    val obj = el.asJsonObject
                    val moveId = obj.optString("moveId")?.takeIf { it.isNotBlank() } ?: continue
                    val rawName = obj.optString("name")?.takeIf { it.isNotBlank() } ?: moveId
                    val name = CANONICAL_MOVE_ID_MAP[moveId.uppercase()] ?: rawName
                    val type = obj.optString("type")?.lowercase() ?: "normal"
                    val power = obj.optInt("power") ?: 0
                    val energyGain = obj.optInt("energyGain") ?: 0
                    val energyCost = obj.optInt("energy") ?: 50
                    val turns = (obj.optInt("turns")?.takeIf { it in 1..5 }
                        ?: ((obj.optInt("cooldown") ?: 1000) / 500)).coerceIn(1, 5)
                    DYNAMIC_MOVE_ID_TO_NAME[moveId] = name
                    if (energyGain > 0) {
                        fastMoveNames[moveId] = name
                        val idKey = moveId.lowercase().trim()
                        DYNAMIC_FAST_TURNS[idKey] = turns
                        DYNAMIC_FAST_ENERGY[idKey] = energyGain
                        DYNAMIC_FAST_POWER[idKey] = power
                        DYNAMIC_FAST_TYPE[idKey] = type
                        if (!moveId.startsWith("AEGISLASH_CHARGE_", ignoreCase = true)) {
                            val nameKey = name.lowercase().trim()
                            val rawKey = rawName.lowercase().trim()
                            val spaceKey = nameKey.replace("-", " ")
                            val hyphenKey = nameKey.replace(Regex("\\s+"), "-")
                            for (k in listOf(nameKey, rawKey, spaceKey, hyphenKey).distinct()) {
                                if (k.isNotBlank()) {
                                    DYNAMIC_FAST_TURNS[k] = turns
                                    DYNAMIC_FAST_ENERGY[k] = energyGain
                                    DYNAMIC_FAST_POWER[k] = power
                                    DYNAMIC_FAST_TYPE[k] = type
                                }
                            }
                        }
                    } else {
                        val chargedPower = if (power > 0) power else 50
                        val chargedStats = MoveStats(name, type, chargedPower, energyCost)
                        DYNAMIC_MOVE_DATABASE[name] = chargedStats
                        val nameKey = name.lowercase().trim()
                        val rawKey = rawName.lowercase().trim()
                        val idKey = moveId.lowercase().trim()
                        val spaceKey = nameKey.replace("-", " ")
                        val hyphenKey = nameKey.replace(Regex("\\s+"), "-")
                        val underscoreKey = nameKey.replace(Regex("[\\s-]+"), "_")
                        for (k in listOf(nameKey, rawKey, idKey, spaceKey, hyphenKey, underscoreKey).distinct()) {
                            if (k.isNotBlank()) {
                                DYNAMIC_MOVE_DATABASE[k] = chargedStats
                            }
                        }
                        val rawChance = obj.optDouble("buffApplyChance")
                            ?: obj.optString("buffApplyChance")?.toDoubleOrNull()
                            ?: 0.0
                        var selfAtk = 0
                        var selfDef = 0
                        var oppAtk = 0
                        var oppDef = 0
                        val buffsSelfArr = obj.optJsonArray("buffsSelf")
                        val buffsOppArr = obj.optJsonArray("buffsOpponent")
                        val buffsArr = obj.optJsonArray("buffs")
                        val buffTarget = obj.optString("buffTarget")?.lowercase()?.trim() ?: ""
                        if (buffsSelfArr != null && buffsSelfArr.size() >= 2) {
                            selfAtk = runCatching { buffsSelfArr.get(0).asInt }.getOrDefault(0)
                            selfDef = runCatching { buffsSelfArr.get(1).asInt }.getOrDefault(0)
                        }
                        if (buffsOppArr != null && buffsOppArr.size() >= 2) {
                            oppAtk = runCatching { buffsOppArr.get(0).asInt }.getOrDefault(0)
                            oppDef = runCatching { buffsOppArr.get(1).asInt }.getOrDefault(0)
                        }
                        if (buffsArr != null && buffsArr.size() >= 2 && selfAtk == 0 && selfDef == 0 && oppAtk == 0 && oppDef == 0) {
                            val b0 = runCatching { buffsArr.get(0).asInt }.getOrDefault(0)
                            val b1 = runCatching { buffsArr.get(1).asInt }.getOrDefault(0)
                            when (buffTarget) {
                                "opponent" -> {
                                    oppAtk = b0
                                    oppDef = b1
                                }
                                "self" -> {
                                    selfAtk = b0
                                    selfDef = b1
                                }
                                "both" -> {
                                    selfAtk = b0
                                    selfDef = b1
                                    oppAtk = b0
                                    oppDef = b1
                                }
                            }
                        }
                        val normChance = if (rawChance > 1.0) (rawChance / 100.0).coerceIn(0.0, 1.0) else rawChance.coerceIn(0.0, 1.0)
                        if (normChance > 0.0 && (selfAtk != 0 || selfDef != 0 || oppAtk != 0 || oppDef != 0)) {
                            val parsedBuff = MoveBuffEffect(selfAtk, selfDef, oppAtk, oppDef, normChance)
                            DYNAMIC_MOVE_BUFF_TABLE[name.lowercase().trim()] = parsedBuff
                            DYNAMIC_MOVE_BUFF_TABLE[moveId.lowercase().trim()] = parsedBuff
                        } else {
                            DYNAMIC_MOVE_BUFF_TABLE.remove(name.lowercase().trim())
                            DYNAMIC_MOVE_BUFF_TABLE.remove(moveId.lowercase().trim())
                        }
                    }
                } catch (_: Exception) {}
            }
        }

        val pokemonArr: JsonArray? = root.optJsonArray("pokemon")
        if (pokemonArr != null) {
            val existingById = POKEMON_META_DATABASE.associateBy { it.speciesId.lowercase() }
            val parsedList = mutableListOf<PokemonMeta>()
            for (el in pokemonArr) {
                try {
                    if (!el.isJsonObject) continue
                    val obj = el.asJsonObject
                    val speciesId = obj.optString("speciesId")?.takeIf { it.isNotBlank() } ?: continue
                    val existingStatic = existingById[speciesId.lowercase()]
                    val dexNum: Int = obj.optInt("dex") ?: (existingStatic?.dex ?: 0)

                    val rawSpeciesName = obj.optString("speciesName")?.takeIf { it.isNotBlank() } ?: continue
                    val idLowerRaw = speciesId.trim().lowercase()
                    val isMegaOrPrimalGm = idLowerRaw.contains("_mega") || idLowerRaw.contains("_primal") ||
                        rawSpeciesName.startsWith("Mega ", ignoreCase = true) ||
                        rawSpeciesName.startsWith("Primal ", ignoreCase = true)
                    if (!isMegaOrPrimalGm) {
                        val tagsArr = obj.optJsonArray("tags")
                        var hasShadowTag = idLowerRaw.endsWith("_shadow")
                        if (!hasShadowTag && tagsArr != null) {
                            for (ti in 0 until tagsArr.size()) {
                                val tEl = tagsArr.get(ti)
                                if (tEl != null && !tEl.isJsonNull && tEl.isJsonPrimitive &&
                                    tEl.asString.equals("shadoweligible", ignoreCase = true)
                                ) {
                                    hasShadowTag = true
                                    break
                                }
                            }
                        }
                        if (hasShadowTag) {
                            val cleanBaseId = idLowerRaw.removeSuffix("_shadow").trim()
                            if (cleanBaseId.isNotEmpty()) DYNAMIC_SHADOW_ELIGIBLE_KEYS.add(cleanBaseId)
                            val cleanDisplay = rawSpeciesName
                                .replace(Regex("\\s*\\(Shadow\\)\\s*$", RegexOption.IGNORE_CASE), "")
                                .replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "")
                                .trim()
                                .lowercase()
                            if (cleanDisplay.isNotEmpty()) DYNAMIC_SHADOW_ELIGIBLE_KEYS.add(cleanDisplay)
                        }
                    }
                    val baseGmName = if (rawSpeciesName.endsWith(" (Shadow)")) {
                        "Shadow " + rawSpeciesName.removeSuffix(" (Shadow)").trim()
                    } else {
                        rawSpeciesName
                    }
                    val gmHasShadPrefix = baseGmName.startsWith("Shadow ", ignoreCase = true)
                    val gmBodyNoShad = baseGmName.replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "").trim()
                    val canonGmBody = when {
                        idLowerRaw == "zygarde_complete" || idLowerRaw == "zygarde_complete_shadow" -> "Zygarde (Complete)"
                        idLowerRaw == "zygarde" || idLowerRaw == "zygarde_50" -> "Zygarde (50% Forme)"
                        idLowerRaw == "zygarde_10" -> "Zygarde (10% Forme)"
                        isMegaOrPrimalGm -> OverlayService.canonicalizeMegaFormDisplayNameStatic(gmBodyNoShad)
                        else -> gmBodyNoShad
                    }
                    val speciesName = if (gmHasShadPrefix && !canonGmBody.startsWith("Shadow ", ignoreCase = true)) {
                        "Shadow $canonGmBody"
                    } else {
                        canonGmBody
                    }
                    val baseSpecies = FormResolver.extractBaseSpecies(speciesName)

                    val formLabel = when (idLowerRaw) {
                        "zygarde_complete" -> "Complete"
                        "zygarde", "zygarde_50" -> "50% Forme"
                        "zygarde_10" -> "10% Forme"
                        else -> Regex("\\((.*?)\\)").find(canonGmBody)?.groupValues?.getOrNull(1)
                            ?: if (canonGmBody.startsWith("Mega ", ignoreCase = true)) "Mega"
                            else if (canonGmBody.startsWith("Primal ", ignoreCase = true)) "Primal"
                            else "Base"
                    }

                    val typesArr = obj.optJsonArray("types")
                    val types = mutableListOf<String>()
                    if (typesArr != null) {
                        for (t in typesArr) {
                            if (t != null && !t.isJsonNull && t.isJsonPrimitive) {
                                val ts = t.asString
                                if (ts != "none") types.add(ts.lowercase())
                            }
                        }
                    }
                    if (types.isEmpty()) types.add("normal")

                    val baseStats = obj.optJsonObject("baseStats")
                    val atk = baseStats?.optDouble("atk") ?: 180.0
                    val def = baseStats?.optDouble("def") ?: 170.0
                    val hp = baseStats?.optInt("hp") ?: 160

                    var defaultIvsGl = "1/15/15"
                    var defaultIvsUl = "1/15/15"
                    val defaultIvsObj = obj.optJsonObject("defaultIVs")
                    if (defaultIvsObj != null) {
                        val cp1500 = defaultIvsObj.optJsonArray("cp1500")
                        if (cp1500 != null && cp1500.size() >= 4) {
                            runCatching {
                                defaultIvsGl = "${cp1500.get(1).asDouble.toInt()}/${cp1500.get(2).asDouble.toInt()}/${cp1500.get(3).asDouble.toInt()}"
                            }
                        }
                        val cp2500 = defaultIvsObj.optJsonArray("cp2500")
                        if (cp2500 != null && cp2500.size() >= 4) {
                            runCatching {
                                defaultIvsUl = "${cp2500.get(1).asDouble.toInt()}/${cp2500.get(2).asDouble.toInt()}/${cp2500.get(3).asDouble.toInt()}"
                            }
                        }
                    }

                    val sidLower = speciesId.lowercase()
                    val stanceKeyGm = stripShadowAndBattleFormSuffixStatic(sidLower)
                    val rankEntry = listOf("GREAT LEAGUE", "ULTRA LEAGUE", "MASTER LEAGUE", "MEGA MASTER LEAGUE")
                        .mapNotNull { lgKey -> LIVE_RANKINGS_MAP[lgKey]?.get(sidLower) ?: LIVE_RANKINGS_MAP[lgKey]?.get(stanceKeyGm) }
                        .minByOrNull { it.rank }

                    val fastMovesArr = obj.optJsonArray("fastMoves")
                    val eliteArr = obj.optJsonArray("eliteMoves")
                    val legacyArr = obj.optJsonArray("legacyMoves")
                    val specialIds = LinkedHashSet<String>()
                    if (eliteArr != null) {
                        for (em in eliteArr) {
                            if (em != null && !em.isJsonNull && em.isJsonPrimitive) {
                                val emId = em.asString.trim()
                                if (emId.isNotEmpty() && !emId.uppercase().endsWith("_PLUS")) specialIds.add(emId)
                            }
                        }
                    }
                    if (legacyArr != null) {
                        for (lm in legacyArr) {
                            if (lm != null && !lm.isJsonNull && lm.isJsonPrimitive) {
                                val lmId = lm.asString.trim()
                                if (lmId.isNotEmpty() && !lmId.uppercase().endsWith("_PLUS")) specialIds.add(lmId)
                            }
                        }
                    }
                    if (specialIds.isNotEmpty()) {
                        val legacyDisplayNames = specialIds.map { spId ->
                            fastMoveNames[spId] ?: formatMoveIdDisplay(spId)
                        }.filter { it.isNotBlank() && !it.endsWith("+") }
                        registerSpeciesLegacySpecialMovesStatic(speciesId, speciesName, legacyDisplayNames)
                    } else {
                        val baseFallbackLegacy = FALLBACK_SPECIES_LEGACY_SPECIAL_MOVES[sidLower]
                            ?: FALLBACK_SPECIES_LEGACY_SPECIAL_MOVES[sidLower.removeSuffix("_shadow")]
                        if (!baseFallbackLegacy.isNullOrEmpty()) {
                            registerSpeciesLegacySpecialMovesStatic(speciesId, speciesName, baseFallbackLegacy)
                        }
                    }

                    val orderedFastIds = mutableListOf<String>()
                    rankEntry?.moveset?.getOrNull(0)?.takeIf { it.isNotBlank() }?.let { orderedFastIds.add(it) }
                    rankEntry?.moves?.fastMoves?.forEach { fm ->
                        if (fm.moveId.isNotBlank() && !orderedFastIds.contains(fm.moveId)) {
                            orderedFastIds.add(fm.moveId)
                        }
                    }
                    for (spId in specialIds) {
                        if (fastMoveNames.containsKey(spId) && !orderedFastIds.contains(spId)) {
                            orderedFastIds.add(spId)
                        }
                    }
                    if (fastMovesArr != null) {
                        for (fm in fastMovesArr) {
                            if (fm != null && !fm.isJsonNull && fm.isJsonPrimitive) {
                                val fmId = fm.asString
                                if (fmId.isNotBlank() && !orderedFastIds.contains(fmId)) {
                                    orderedFastIds.add(fmId)
                                }
                            }
                        }
                    }
                    val firstFastId = orderedFastIds.firstOrNull() ?: "TACKLE"
                    val fastMoveName = fastMoveNames[firstFastId]
                        ?: formatMoveIdDisplay(firstFastId)
                    val fastTurns = resolveFastTurnsStatic(fastMoveName, 2)

                    val chargedArr = obj.optJsonArray("chargedMoves")
                    val extraChargedArr = obj.optJsonArray("extraChargedMoves")
                    if (extraChargedArr != null) {
                        for (ecm in extraChargedArr) {
                            if (ecm != null && !ecm.isJsonNull && ecm.isJsonPrimitive) {
                                val ecmId = ecm.asString.trim()
                                if (ecmId.uppercase().endsWith("_PLUS")) {
                                    val plusDisplay = formatMoveIdDisplay(ecmId)
                                    DYNAMIC_SUPER_MEGA_PLUS_MOVES[speciesId.lowercase()] = plusDisplay
                                    DYNAMIC_SUPER_MEGA_PLUS_MOVES[speciesName.lowercase()] = plusDisplay
                                    existingStatic?.name?.lowercase()?.let { DYNAMIC_SUPER_MEGA_PLUS_MOVES[it] = plusDisplay }
                                }
                            }
                        }
                    }
                    val orderedChargedIds = mutableListOf<String>()
                    rankEntry?.moveset?.drop(1)?.forEach { msId ->
                        if (msId.isNotBlank() && !msId.uppercase().endsWith("_PLUS") && !orderedChargedIds.contains(msId)) {
                            orderedChargedIds.add(msId)
                        }
                    }
                    rankEntry?.moves?.chargedMoves?.forEach { cm ->
                        if (cm.moveId.isNotBlank() && !cm.moveId.uppercase().endsWith("_PLUS") && !orderedChargedIds.contains(cm.moveId)) {
                            orderedChargedIds.add(cm.moveId)
                        }
                    }
                    for (spId in specialIds) {
                        if (!fastMoveNames.containsKey(spId) && !spId.uppercase().endsWith("_PLUS") && !orderedChargedIds.contains(spId)) {
                            orderedChargedIds.add(spId)
                        }
                    }
                    if (chargedArr != null) {
                        for (cm in chargedArr) {
                            if (cm != null && !cm.isJsonNull && cm.isJsonPrimitive) {
                                val cmId = cm.asString
                                if (!cmId.uppercase().endsWith("_PLUS") && !orderedChargedIds.contains(cmId)) {
                                    orderedChargedIds.add(cmId)
                                }
                            }
                        }
                    }

                    val formattedFastPool = orderedFastIds.map { fastMoveNames[it] ?: formatMoveIdDisplay(it) }
                        .filter { it.isNotBlank() && !it.equals("Struggle", ignoreCase = true) }.distinct()
                    val formattedChargedPool = orderedChargedIds.map { formatMoveIdDisplay(it) }
                        .filter { it.isNotBlank() && !it.endsWith("+") && !it.equals("Struggle", ignoreCase = true) && !it.equals("Frustration", ignoreCase = true) }.distinct()
                    if (formattedFastPool.isNotEmpty()) {
                        SPECIES_FAST_MOVES_POOL[speciesId.lowercase()] = formattedFastPool
                        SPECIES_FAST_MOVES_POOL[speciesName.lowercase()] = formattedFastPool
                        if (stanceKeyGm.isNotBlank()) SPECIES_FAST_MOVES_POOL.putIfAbsent(stanceKeyGm, formattedFastPool)
                    }
                    if (formattedChargedPool.isNotEmpty()) {
                        SPECIES_CHARGED_MOVES_POOL[speciesId.lowercase()] = formattedChargedPool
                        SPECIES_CHARGED_MOVES_POOL[speciesName.lowercase()] = formattedChargedPool
                        if (stanceKeyGm.isNotBlank()) SPECIES_CHARGED_MOVES_POOL.putIfAbsent(stanceKeyGm, formattedChargedPool)
                    }

                    val staticFastOk = rankEntry == null && existingStatic != null &&
                        formattedFastPool.any { it.equals(existingStatic.defaultFastMove, ignoreCase = true) }
                    val effFastName = if (staticFastOk) existingStatic!!.defaultFastMove else fastMoveName
                    val effFastTurns = resolveFastTurnsStatic(effFastName, fastTurns)

                    val c1Id = orderedChargedIds.getOrNull(0) ?: "BODY_SLAM"
                    val c2Id = orderedChargedIds.getOrNull(1) ?: c1Id
                    val c3Id = orderedChargedIds.getOrNull(2) ?: ""
                    val c4Id = orderedChargedIds.getOrNull(3) ?: ""
                    val staticC1Ok = rankEntry == null && existingStatic != null &&
                        formattedChargedPool.any { it.equals(existingStatic.chargedMove1, ignoreCase = true) } &&
                        formattedChargedPool.any { it.equals(existingStatic.chargedMove2, ignoreCase = true) }
                    val c1Name = if (staticC1Ok) existingStatic!!.chargedMove1 else formatMoveIdDisplay(c1Id)
                    val c2Name = if (staticC1Ok) existingStatic!!.chargedMove2 else formatMoveIdDisplay(c2Id)
                    val c3Name = if (c3Id.isNotBlank()) formatMoveIdDisplay(c3Id) else (existingStatic?.chargedMove3.orEmpty())
                    val c4Name = if (c4Id.isNotBlank()) formatMoveIdDisplay(c4Id) else (existingStatic?.chargedMove4.orEmpty())

                    if (dexNum > 0) {
                        val cleanNameKey = speciesName.lowercase().removePrefix("shadow ").trim()
                        val idNoShadow = speciesId.lowercase().removeSuffix("_shadow")
                        DYNAMIC_SPECIES_DEX_MAP[speciesId.lowercase()] = dexNum
                        DYNAMIC_SPECIES_DEX_MAP[idNoShadow] = dexNum
                        DYNAMIC_SPECIES_DEX_MAP[cleanNameKey] = dexNum
                        if (stanceKeyGm.isNotBlank()) DYNAMIC_SPECIES_DEX_MAP[stanceKeyGm] = dexNum
                        DYNAMIC_SPECIES_DEX_MAP[baseSpecies.lowercase()] = dexNum
                    }

                    val baseMeta = PokemonMeta(
                        name = existingStatic?.name ?: speciesName,
                        speciesId = speciesId,
                        baseSpecies = existingStatic?.baseSpecies ?: baseSpecies,
                        formLabel = existingStatic?.formLabel ?: formLabel,
                        types = types,
                        defaultCp = existingStatic?.defaultCp ?: 2500,
                        defaultFastMove = effFastName,
                        fastTurns = effFastTurns,
                        chargedMove1 = c1Name,
                        chargedMove2 = c2Name,
                        atk = atk,
                        def = def,
                        hp = hp,
                        glRank = existingStatic?.glRank ?: 500,
                        ulRank = existingStatic?.ulRank ?: 500,
                        mlRank = existingStatic?.mlRank ?: 500,
                        chargedMove3 = c3Name,
                        chargedMove4 = c4Name,
                        isRawBaseStats = true,
                        defaultIvsGl = defaultIvsGl,
                        defaultIvsUl = defaultIvsUl,
                        dex = dexNum
                    )
                    parsedList.add(applyRecommendedMoves(baseMeta))
                } catch (_: Exception) {}
            }
            DYNAMIC_POKEMON_DATABASE.clear()
            DYNAMIC_POKEMON_DATABASE.addAll(parsedList)
            updateActiveGamemasterRevisionHashStatic(
                moveCount = movesArr?.size() ?: 0,
                speciesCount = parsedList.size
            )
            clearSimulationCachesStatic()
        }
    } catch (_: Exception) {}
}

internal fun OverlayService.Companion.getTypeEffectivenessStatic(moveType: String, defenderTypes: List<String>): Double {
    var multiplier = 1.0
    val atk = moveType.lowercase().trim()
    for (def in defenderTypes.map { it.lowercase().trim() }.filter { it.isNotEmpty() && it != "none" }.distinct()) {
        val eff = when (atk) {
            "normal" -> when (def) { "rock", "steel" -> 0.625; "ghost" -> 0.390625; else -> 1.0 }
            "fire" -> when (def) { "grass", "ice", "bug", "steel" -> 1.6; "fire", "water", "rock", "dragon" -> 0.625; else -> 1.0 }
            "water" -> when (def) { "fire", "ground", "rock" -> 1.6; "water", "grass", "dragon" -> 0.625; else -> 1.0 }
            "electric" -> when (def) { "water", "flying" -> 1.6; "electric", "grass", "dragon" -> 0.625; "ground" -> 0.390625; else -> 1.0 }
            "grass" -> when (def) { "water", "ground", "rock" -> 1.6; "fire", "grass", "poison", "flying", "bug", "dragon", "steel" -> 0.625; else -> 1.0 }
            "ice" -> when (def) { "grass", "ground", "flying", "dragon" -> 1.6; "fire", "water", "ice", "steel" -> 0.625; else -> 1.0 }
            "fighting" -> when (def) { "normal", "ice", "rock", "dark", "steel" -> 1.6; "poison", "flying", "psychic", "bug", "fairy" -> 0.625; "ghost" -> 0.390625; else -> 1.0 }
            "poison" -> when (def) { "grass", "fairy" -> 1.6; "poison", "ground", "rock", "ghost" -> 0.625; "steel" -> 0.390625; else -> 1.0 }
            "ground" -> when (def) { "fire", "electric", "poison", "rock", "steel" -> 1.6; "grass", "bug" -> 0.625; "flying" -> 0.390625; else -> 1.0 }
            "flying" -> when (def) { "grass", "fighting", "bug" -> 1.6; "electric", "rock", "steel" -> 0.625; else -> 1.0 }
            "psychic" -> when (def) { "fighting", "poison" -> 1.6; "psychic", "steel" -> 0.625; "dark" -> 0.390625; else -> 1.0 }
            "bug" -> when (def) { "grass", "psychic", "dark" -> 1.6; "fire", "fighting", "poison", "flying", "ghost", "steel", "fairy" -> 0.625; else -> 1.0 }
            "rock" -> when (def) { "fire", "ice", "flying", "bug" -> 1.6; "fighting", "ground", "steel" -> 0.625; else -> 1.0 }
            "ghost" -> when (def) { "psychic", "ghost" -> 1.6; "dark" -> 0.625; "normal" -> 0.390625; else -> 1.0 }
            "dragon" -> when (def) { "dragon" -> 1.6; "steel" -> 0.625; "fairy" -> 0.390625; else -> 1.0 }
            "dark" -> when (def) { "psychic", "ghost" -> 1.6; "fighting", "dark", "fairy" -> 0.625; else -> 1.0 }
            "steel" -> when (def) { "ice", "rock", "fairy" -> 1.6; "fire", "water", "electric", "steel" -> 0.625; else -> 1.0 }
            "fairy" -> when (def) { "fighting", "dragon", "dark" -> 1.6; "fire", "poison", "steel" -> 0.625; else -> 1.0 }
            else -> 1.0
        }
        multiplier *= eff
    }
    return multiplier
}

internal fun OverlayService.Companion.getPlusMovePowerMultiplierStatic(level: Int): Double = when {
    level <= 0 -> 0.0
    level == 1 -> 1.00
    level == 2 -> 1.10
    level == 3 -> 1.20
    else -> 1.30
}

internal fun OverlayService.Companion.resolveEffectiveChargedMovePowerStatic(
    rawPower: Double,
    moveName: String?,
    plusMoveLevel: Int = 4
): Double {
    val cleanName = (moveName ?: "").trim()
    val isPlusMove = cleanName.endsWith("+") || cleanName.uppercase().endsWith("_PLUS")
    if (!isPlusMove) return rawPower
    val plusMult = getPlusMovePowerMultiplierStatic(plusMoveLevel)
    if (plusMult <= 0.0) return 0.0
    if (kotlin.math.abs(plusMult - 1.30) < 1e-6) return rawPower
    return ((rawPower / 1.3) * plusMult).roundToInt().toDouble()
}

internal fun OverlayService.Companion.calculateChargedMoveDamagePctStatic(
    attacker: PokemonMeta,
    defender: PokemonMeta,
    moveName: String,
    isAttackerShadow: Boolean,
    isDefenderShadow: Boolean,
    plusMoveLevel: Int = 4,
    isMorpekoHangry: Boolean = false
): Int {
    val moveStats = resolveChargedMoveStatsStatic(moveName, attacker.types.firstOrNull() ?: "normal")
    val isMorpeko = isMorpekoSpeciesStatic(attacker.baseSpecies)
    val isAuraWheel = isMorpeko && isAuraWheelMoveStatic(moveName)
    val isAegislash = attacker.baseSpecies.equals("aegislash", ignoreCase = true)
    val isDefenderAegislash = defender.baseSpecies.equals("aegislash", ignoreCase = true)
    val isAttackerCramorant = attacker.baseSpecies.equals("cramorant", ignoreCase = true)
    val isDefenderCramorant = defender.baseSpecies.equals("cramorant", ignoreCase = true)

    val effectiveType = resolveEffectiveChargedMoveTypeStatic(
        attackerSpecies = attacker.baseSpecies,
        moveName = moveName,
        baseMoveType = moveStats.type,
        isAttackerMorpekoHangry = isMorpekoHangry
    )
    val stab = if (isAuraWheel || attacker.types.any { it.equals(effectiveType, ignoreCase = true) }) 1.2 else 1.0
    val typeEff = getTypeEffectivenessStatic(effectiveType, defender.types)

    // Aegislash Stance Change: Shield Forme (97 Base Atk / 291 Base Def) swaps into fragile Blade Forme (291 Base Atk / 97 Base Def) when attacking.
    // Because Shield Forme's 291 Base Def is already modeled in effectiveDef, use a balanced 1.22x net Stance Change factor (never 2.85x, which would grant 291 Atk and 291 Def simultaneously).
    val stanceAtkMultiplier = if (isAegislash && attacker.atk < attacker.def * 0.65) 1.22 else 1.0
    val stanceDefMultiplier = if (isDefenderAegislash && defender.def > defender.atk * 1.15) 0.82 else 1.0
    // Morpeko Aura Wheel (+1 Atk stage) & Cramorant Gulp Missile Gulping Form (-1 Opp Def stage after Surf catch)
    val buffAtkMultiplier = when {
        isAuraWheel -> 1.20
        isMorpeko -> 1.12
        isAttackerCramorant -> 1.12
        else -> 1.0
    }
    // Cramorant Gulp Missile Gorging Form (-1 Opp Atk stage at <=50% HP)
    val defenderGulpMultiplier = if (isDefenderCramorant) 1.08 else 1.0

    val effectiveAtk = attacker.atk * (if (isAttackerShadow) 1.2 else 1.0) * stanceAtkMultiplier * buffAtkMultiplier
    val effectiveDef = defender.def * (if (isDefenderShadow) 0.8333333 else 1.0) * stanceDefMultiplier * defenderGulpMultiplier
    val isPlusMove = moveName.trim().endsWith("+") || moveName.trim().uppercase().endsWith("_PLUS")
    val effectivePower = resolveEffectiveChargedMovePowerStatic(moveStats.power.toDouble(), moveName, plusMoveLevel)
    if (isPlusMove && effectivePower <= 0.0) return 0
    val rawDamage = floor(0.5 * effectivePower * (effectiveAtk / effectiveDef) * stab * typeEff * 1.3) + 1.0
    return ((rawDamage / defender.hp.toDouble()) * 100.0).roundToInt().coerceIn(5, 100)
}

internal fun OverlayService.Companion.getAvailableMovePoolForSpeciesStatic(
    rawName: String,
    league: String = "GREAT LEAGUE"
): Pair<List<String>, List<String>> {
    val meta = resolveRecommendedMovesForSpecies(rawName, league)
        ?: POKEMON_META_DATABASE.first()
    val cleanSpeciesId = stripShadowAndBattleFormSuffixStatic(meta.speciesId)
    val baseKey = meta.baseSpecies.lowercase()
    val formLower = meta.formLabel.trim().lowercase()
    val isBaseOrKantoForm = (formLower.isEmpty() || formLower == "base" || formLower == "kanto" || formLower == "shadow") &&
        cleanSpeciesId == baseKey
    val formSlug = formLower
        .takeIf { it.isNotEmpty() && it != "base" && it != "kanto" && it != "shadow" }
        ?.replace(Regex("[^a-z0-9]+"), "_")
        ?.trim('_')
    val aliasId = when (cleanSpeciesId) {
        "urshifu_single" -> "urshifu_single_strike"
        "urshifu_rapid" -> "urshifu_rapid_strike"
        else -> null
    }
    val qualifiedId = if (formSlug != null && !cleanSpeciesId.endsWith("_$formSlug")) {
        "${cleanSpeciesId}_$formSlug"
    } else null
    val candidatePoolKeys = buildList {
        add(meta.speciesId.lowercase())
        add(meta.speciesId.lowercase().removeSuffix("_shadow"))
        add(cleanSpeciesId)
        if (aliasId != null) add(aliasId)
        if (qualifiedId != null) add(qualifiedId)
        add(meta.name.lowercase())
        add("${cleanSpeciesId}_shield")
        add("${cleanSpeciesId}_full_belly")
        if (isBaseOrKantoForm) add(baseKey)
    }.distinct()

    val rankEntry = resolveRankingsMapForLeagueStatic(league)?.let { map ->
        map[meta.speciesId.lowercase()]
            ?: map[meta.speciesId.lowercase().removeSuffix("_shadow")]
            ?: map[cleanSpeciesId]
            ?: map["${cleanSpeciesId}_shadow"]
            ?: aliasId?.let { map[it] ?: map["${it}_shadow"] }
            ?: qualifiedId?.let { map[it] ?: map["${it}_shadow"] }
    }

    val gmFastPool = candidatePoolKeys.firstNotNullOfOrNull { SPECIES_FAST_MOVES_POOL[it] }
    val effectiveFastPool = gmFastPool
        ?: candidatePoolKeys.firstNotNullOfOrNull { FALLBACK_SPECIES_FAST_POOL[it] }

    val fastList = mutableListOf<String>()
    fun addFast(name: String?) {
        val trimmed = name?.trim().orEmpty()
        if (trimmed.isEmpty() || trimmed.equals("Struggle", ignoreCase = true)) return
        if (!effectiveFastPool.isNullOrEmpty() && effectiveFastPool.none { it.equals(trimmed, ignoreCase = true) }) {
            return
        }
        if (fastList.none { it.equals(trimmed, ignoreCase = true) }) {
            fastList.add(trimmed)
        }
    }

    rankEntry?.moveset?.getOrNull(0)?.let { addFast(formatMoveIdDisplay(it)) }
    addFast(meta.defaultFastMove)
    rankEntry?.moves?.fastMoves?.forEach { addFast(formatMoveIdDisplay(it.moveId)) }
    effectiveFastPool?.forEach { addFast(it) }
    if (fastList.isEmpty() && meta.defaultFastMove.isNotBlank()) {
        fastList.add(meta.defaultFastMove.trim())
    }

    val gmChargedPool = candidatePoolKeys.firstNotNullOfOrNull { SPECIES_CHARGED_MOVES_POOL[it] }
    val effectiveChargedPool = gmChargedPool
        ?: candidatePoolKeys.firstNotNullOfOrNull { FALLBACK_SPECIES_CHARGED_POOL[it] }

    val chargedList = mutableListOf<String>()
    fun addCharged(name: String?) {
        val trimmed = name?.trim().orEmpty()
        if (trimmed.isEmpty() || trimmed.equals("Struggle", ignoreCase = true) || trimmed.equals("Frustration", ignoreCase = true) || trimmed.endsWith("+")) return
        if (!effectiveChargedPool.isNullOrEmpty() && effectiveChargedPool.none { it.equals(trimmed, ignoreCase = true) }) {
            return
        }
        if (chargedList.none { it.equals(trimmed, ignoreCase = true) }) {
            chargedList.add(trimmed)
        }
    }

    rankEntry?.moveset?.drop(1)?.forEach { addCharged(formatMoveIdDisplay(it)) }
    addCharged(meta.chargedMove1)
    addCharged(meta.chargedMove2)
    addCharged(meta.chargedMove3)
    addCharged(meta.chargedMove4)
    rankEntry?.moves?.chargedMoves?.forEach { addCharged(formatMoveIdDisplay(it.moveId)) }
    effectiveChargedPool?.forEach { addCharged(it) }
    if (chargedList.size < 3) {
        val common3rd = COMMON_THIRD_CHARGED_MOVE[meta.name]
            ?: COMMON_THIRD_CHARGED_MOVE.entries.firstOrNull { it.key.equals(meta.name, ignoreCase = true) }?.value
        if (!common3rd.isNullOrBlank()) {
            addCharged(common3rd)
        }
    }
    if (chargedList.isEmpty() && meta.chargedMove1.isNotBlank()) {
        chargedList.add(meta.chargedMove1.trim())
    }

    return fastList to chargedList
}

internal data class MoveAutocompleteSuggestion(
    val name: String,
    val isFast: Boolean,
    val moveType: String,
    val isRecommended: Boolean,
    val isLegalForSpecies: Boolean,
    val summaryText: String,
    val isLegacyOrReturn: Boolean = false
)

private fun titleCaseMoveDisplayNameStatic(rawKey: String): String {
    return rawKey.trim().split(Regex("\\s+")).joinToString(" ") { word ->
        when {
            word.isEmpty() -> ""
            word.startsWith("(") && word.length > 1 ->
                "(" + word[1].uppercaseChar() + word.substring(2)
            else -> word.split("-").joinToString("-") { part ->
                if (part.isEmpty()) "" else part[0].uppercaseChar() + part.substring(1)
            }
        }
    }
}

internal fun OverlayService.Companion.getMoveAutocompleteSuggestionsStatic(
    speciesDisplay: String,
    league: String,
    isFast: Boolean,
    rawQuery: String,
    showAllLegal: Boolean = false
): List<MoveAutocompleteSuggestion> {
    val cleanSp: String = speciesDisplay.trim()
    val (fastPool, chargedPool) = if (cleanSp.isNotEmpty()) {
        getAvailableMovePoolForSpeciesStatic(cleanSp, league)
    } else {
        emptyList<String>() to emptyList()
    }

    fun buildSuggestion(moveName: String, rec: Boolean, legal: Boolean): MoveAutocompleteSuggestion {
        val isLegacyMark = cleanSp.isNotEmpty() && isLegacyOrReturnMoveStatic(cleanSp, moveName)
        return if (isFast) {
            val t: Int = resolveFastTurnsStatic(moveName).coerceAtLeast(1)
            val p: Int = resolveFastPowerStatic(moveName, t)
            val e: Int = resolveFastEnergyStatic(moveName, t)
            val tp: String = resolveFastTypeStatic(moveName, "normal").ifBlank { "normal" }
            val dptStr: String = String.format(java.util.Locale.US, "%.1f", p.toDouble() / t)
            val eptStr: String = String.format(java.util.Locale.US, "%.1f", e.toDouble() / t)
            MoveAutocompleteSuggestion(
                name = moveName,
                isFast = true,
                moveType = tp.lowercase(java.util.Locale.US),
                isRecommended = rec,
                isLegalForSpecies = legal,
                summaryText = "${tp.uppercase(java.util.Locale.US)} • ${t}t • $dptStr DPT • $eptStr EPT",
                isLegacyOrReturn = isLegacyMark
            )
        } else {
            val st: MoveStats = resolveChargedMoveStatsStatic(moveName, "normal")
            val cost: Int = st.energyCost.coerceAtLeast(1)
            val dpeStr: String = String.format(java.util.Locale.US, "%.2f", st.power.toDouble() / cost)
            val tp: String = st.type.ifBlank { "normal" }
            MoveAutocompleteSuggestion(
                name = moveName,
                isFast = false,
                moveType = tp.lowercase(java.util.Locale.US),
                isRecommended = rec,
                isLegalForSpecies = legal,
                summaryText = "${tp.uppercase(java.util.Locale.US)} • ${st.energyCost}E • ${st.power}D ($dpeStr DPE)",
                isLegacyOrReturn = isLegacyMark
            )
        }
    }

    val rawLegalNames: List<String> = if (isFast) fastPool else chargedPool
    val legalSuggestions: List<MoveAutocompleteSuggestion> = rawLegalNames.mapIndexed { idx, mv ->
        val isRec: Boolean = if (isFast) idx == 0 else idx <= 1
        buildSuggestion(mv, rec = isRec, legal = true)
    }

    val query: String = rawQuery.trim().lowercase(java.util.Locale.US)
    if (showAllLegal || query.isEmpty()) {
        if (legalSuggestions.isNotEmpty()) return legalSuggestions
    }

    val prefixLegal = ArrayList<MoveAutocompleteSuggestion>()
    val subLegal = ArrayList<MoveAutocompleteSuggestion>()
    for (s in legalSuggestions) {
        val nLow: String = s.name.lowercase(java.util.Locale.US)
        val tLow: String = s.moveType.lowercase(java.util.Locale.US)
        when {
            nLow.startsWith(query) -> prefixLegal.add(s)
            nLow.contains(query) || tLow.contains(query) -> subLegal.add(s)
        }
    }
    val matchedLegal: MutableList<MoveAutocompleteSuggestion> = ArrayList(prefixLegal.size + subLegal.size)
    matchedLegal.addAll(prefixLegal)
    matchedLegal.addAll(subLegal)

    if (matchedLegal.size >= 5 || (legalSuggestions.isNotEmpty() && query.length < 2)) {
        return matchedLegal
    }

    val seenLower: HashSet<String> = matchedLegal.map { it.name.lowercase(java.util.Locale.US) }.toHashSet()
    val prefixOther = ArrayList<MoveAutocompleteSuggestion>()
    val subOther = ArrayList<MoveAutocompleteSuggestion>()

    if (isFast) {
        val allFastNames = LinkedHashMap<String, String>()
        for (k in FAST_MOVE_TURNS.keys) {
            val disp = titleCaseMoveDisplayNameStatic(k)
            val lk = disp.lowercase(java.util.Locale.US)
            if (!allFastNames.containsKey(lk)) allFastNames[lk] = disp
        }
        for (k in DYNAMIC_FAST_TURNS.keys) {
            val disp = titleCaseMoveDisplayNameStatic(k)
            val lk = disp.lowercase(java.util.Locale.US)
            if (!allFastNames.containsKey(lk)) allFastNames[lk] = disp
        }
        for ((lk, disp) in allFastNames) {
            if (lk in seenLower || lk == "struggle") continue
            val s = buildSuggestion(disp, rec = false, legal = false)
            if (query.isEmpty()) {
                subOther.add(s)
                if (subOther.size >= 25) break
            } else if (lk.startsWith(query)) {
                prefixOther.add(s)
            } else if (lk.contains(query) || s.moveType.contains(query)) {
                subOther.add(s)
            }
        }
    } else {
        val allChargedNames = LinkedHashMap<String, String>()
        for (ms in DYNAMIC_MOVE_DATABASE.values) {
            val lk = ms.name.trim().lowercase(java.util.Locale.US)
            if (lk.isNotEmpty() && !allChargedNames.containsKey(lk)) allChargedNames[lk] = ms.name.trim()
        }
        for (ms in MOVE_DATABASE.values) {
            val lk = ms.name.trim().lowercase(java.util.Locale.US)
            if (lk.isNotEmpty() && !allChargedNames.containsKey(lk)) allChargedNames[lk] = ms.name.trim()
        }
        for ((lk, disp) in allChargedNames) {
            if (lk in seenLower || lk.endsWith("+") || lk == "struggle" || lk == "frustration") continue
            val s = buildSuggestion(disp, rec = false, legal = false)
            if (query.isEmpty()) {
                subOther.add(s)
                if (subOther.size >= 25) break
            } else if (lk.startsWith(query)) {
                prefixOther.add(s)
            } else if (lk.contains(query) || s.moveType.contains(query)) {
                subOther.add(s)
            }
        }
    }

    val combined = ArrayList<MoveAutocompleteSuggestion>(25)
    combined.addAll(matchedLegal)
    for (o in prefixOther) {
        if (combined.size >= 25) break
        combined.add(o)
    }
    for (o in subOther) {
        if (combined.size >= 25) break
        combined.add(o)
    }
    return combined
}

/**
 * Phase 1: Evaluates discrete battle rating across all 9 shield permutations
 * (s_user v s_opp in {0, 1, 2}^2): 0v0, 0v1, 0v2, 1v0, 1v1, 1v2, 2v0, 2v1, 2v2
 * using a weighted average of opponent PvPoke move combinations:
 *  - 1a (75% weight): default PvPoke moveset (fast1 / charge1 / charge2)
 *  - 1b (25% weight split equally = 5% each):
 *      fast1/charge1/charge3, fast1/charge1/charge4, fast1/charge2/charge3,
 *      fast1/charge2/charge4, fast2/charge1/charge2
 * Explicitly models unique PvP mechanics for Morpeko (Hunger Switch + Aura Wheel),
 * Mimikyu (Disguise free 1st unshielded charged block + Busted Form -1 Def stage),
 * Aegislash (Stance Change Shield ⇄ Blade Forme), and Cramorant (Gulp Missile Gulping/Gorging Form).
 */
internal fun OverlayService.Companion.calculateMatchupRatingStatic(
    myName: String,
    oppName: String,
    userShields: Int,
    oppShields: Int,
    league: String,
    myFastMove: String? = null,
    myCharged1: String? = null,
    myCharged2: String? = null,
    myCp: Int? = null,
    myIvs: String? = null,
    myPlusMoveLevel: Int? = 4,
    myIsBestBuddy: Boolean = false,
    oppIvs: String? = null,
    oppCp: Int? = null,
    oppIsBestBuddy: Boolean = false,
    oppFastMove: String? = null,
    oppCharged1: String? = null,
    oppCharged2: String? = null
): Int {
    val sUser = userShields.coerceIn(0, 2)
    val sOpp = oppShields.coerceIn(0, 2)

    val myShadow = myName.trim().startsWith("Shadow ", ignoreCase = true) || myName.contains("(Shadow)", ignoreCase = true)
    val oppShadow = oppName.trim().startsWith("Shadow ", ignoreCase = true) || oppName.contains("(Shadow)", ignoreCase = true)

    val myMeta = resolveRecommendedMovesForSpecies(myName, league, myCp, myIvs, myIsBestBuddy)
        ?: POKEMON_META_DATABASE.first().let { computeEffectiveCombatStats(it, league, myCp, myIvs, myIsBestBuddy) }
    val oppMeta = resolveRecommendedMovesForSpecies(oppName, league, oppCp, oppIvs, oppIsBestBuddy)
        ?: POKEMON_META_DATABASE.first().let { computeEffectiveCombatStats(it, league, oppCp, oppIvs, oppIsBestBuddy) }

    val myIsMimikyu = myMeta.baseSpecies.equals("mimikyu", ignoreCase = true)
    val oppIsMimikyu = oppMeta.baseSpecies.equals("mimikyu", ignoreCase = true)
    val myIsAegislash = myMeta.baseSpecies.equals("aegislash", ignoreCase = true)
    val oppIsAegislash = oppMeta.baseSpecies.equals("aegislash", ignoreCase = true)
    val myIsMorpeko = isMorpekoSpeciesStatic(myMeta.baseSpecies)
    val oppIsMorpeko = isMorpekoSpeciesStatic(oppMeta.baseSpecies)

    val uFast = myFastMove?.takeIf { it.isNotBlank() } ?: myMeta.defaultFastMove
    val uC1 = myCharged1?.takeIf { it.isNotBlank() } ?: myMeta.chargedMove1
    val uC2 = myCharged2?.takeIf { it.isNotBlank() } ?: myMeta.chargedMove2
    val effectiveUserPlusLvl = (myPlusMoveLevel ?: 4).coerceIn(0, 4)
    val userPlusMove = if (effectiveUserPlusLvl <= 0) null else (resolveMegaPlusMoveStatic(myMeta.name, league) ?: resolveMegaPlusMoveStatic(myName, league))
    val oppPlusMove = resolveMegaPlusMoveStatic(oppMeta.name, league) ?: resolveMegaPlusMoveStatic(oppName, league)

    val userC1Stats = resolveChargedMoveStatsStatic(uC1, myMeta.types.firstOrNull() ?: "normal")
    val userC2Stats = resolveChargedMoveStatsStatic(uC2, myMeta.types.firstOrNull() ?: "normal")
    val userC3Stats = userPlusMove?.let { resolveChargedMoveStatsStatic(it, myMeta.types.firstOrNull() ?: "normal") }
    val userC1Pct = calculateChargedMoveDamagePctStatic(myMeta, oppMeta, uC1, myShadow, oppShadow)
    val userC2Pct = calculateChargedMoveDamagePctStatic(myMeta, oppMeta, uC2, myShadow, oppShadow)
    val userC3Pct = userPlusMove?.let { calculateChargedMoveDamagePctStatic(myMeta, oppMeta, it, myShadow, oppShadow, effectiveUserPlusLvl) } ?: 0
    val userAwElecPct = if (myIsMorpeko) calculateChargedMoveDamagePctStatic(myMeta, oppMeta, "Aura Wheel", myShadow, oppShadow, isMorpekoHangry = false) else 0
    val userAwDarkPct = if (myIsMorpeko) calculateChargedMoveDamagePctStatic(myMeta, oppMeta, "Aura Wheel", myShadow, oppShadow, isMorpekoHangry = true) else 0
    val userHasAw = myIsMorpeko && (isAuraWheelMoveStatic(uC1) || isAuraWheelMoveStatic(uC2))
    val bestUserCharged = if (userHasAw && sOpp >= 1) {
        max(max(max(userC1Pct, userC2Pct), userC3Pct), max(userAwElecPct, userAwDarkPct))
    } else {
        max(max(userC1Pct, userC2Pct), userC3Pct)
    }
    val minUserCharged = if (userC3Pct > 0) min(min(userC1Pct, userC2Pct), userC3Pct) else min(userC1Pct, userC2Pct)
    val fastestUserChargedPct = listOfNotNull(
        userC1Stats.energyCost to userC1Pct,
        userC2Stats.energyCost to userC2Pct,
        if (userC3Stats != null && userC3Pct > 0) userC3Stats.energyCost to userC3Pct else null
    ).minByOrNull { it.first }?.second ?: minUserCharged

    fun computeScaledFastEff(
        fastNameKey: String,
        fastType: String,
        fastTurns: Int,
        atkMeta: PokemonMeta,
        atkShadow: Boolean,
        defMeta: PokemonMeta,
        defShadow: Boolean
    ): Double {
        val fPower = resolveFastPowerStatic(fastNameKey, fastTurns).coerceAtLeast(1)
        val stab = if (atkMeta.types.any { it.equals(fastType, ignoreCase = true) }) 1.2 else 1.0
        val dptNorm = ((fPower.toDouble() * stab) / (fastTurns.coerceAtLeast(1) * 3.0)).coerceIn(0.55, 1.55)
        val atkEff = atkMeta.atk * (if (atkShadow) 1.2 else 1.0)
        val defBulk = defMeta.def * (if (defShadow) 0.8333333 else 1.0) *
            kotlin.math.sqrt((defMeta.hp.toDouble() / 160.0).coerceIn(0.65, 1.85))
        val statRatioRaw = atkEff / defBulk.coerceAtLeast(40.0)
        val statRatio = if (atkShadow || defShadow) {
            statRatioRaw.coerceIn(0.55, 1.85)
        } else {
            statRatioRaw.coerceIn(0.65, 1.55)
        }
        val typeEff = getTypeEffectivenessStatic(fastType, defMeta.types)
        val shadowFastBoost = if (atkShadow) 1.0 + 0.08 * max(0.0, dptNorm - 0.85) else 1.0
        val shadowFastVuln = if (defShadow) 1.0 + 0.06 * max(0.0, dptNorm - 0.85) else 1.0
        return typeEff * (0.65 + 0.35 * dptNorm) * (0.78 + 0.22 * statRatio) * shadowFastBoost * shadowFastVuln
    }

    val uFastKey = uFast.lowercase().trim()
    val userFastType = resolveFastTypeStatic(uFastKey, myMeta.types.firstOrNull() ?: "normal")
    val userFastTurns = resolveFastTurnsStatic(uFastKey, myMeta.fastTurns).coerceAtLeast(1)
    val userFastEnergy = resolveFastEnergyStatic(uFastKey, userFastTurns).coerceAtLeast(1)
    val userFastEpt = userFastEnergy.toDouble() / userFastTurns.toDouble()
    val rawUserFastEff = computeScaledFastEff(uFastKey, userFastType, userFastTurns, myMeta, myShadow, oppMeta, oppShadow)

    fun getAegislashFastDmgMult(shields: Int): Double = when (shields) {
        2 -> 0.42
        1 -> 0.68
        else -> 1.12
    }

    val userFastEff = if (myIsAegislash) rawUserFastEff * getAegislashFastDmgMult(sUser) else rawUserFastEff

    fun chargedPressureAgainstShields(bestPct: Int, minPct: Int, defShields: Int): Double = when (defShields) {
        0 -> bestPct * 1.7
        1 -> ((bestPct + minPct) * 0.5) * 1.4
        else -> minPct * 1.0
    }

    fun computeMimikyuIncomingEvaluation(
        mimiShields: Int,
        oppBestPct: Int,
        oppMinPct: Int,
        oppFastestPct: Int
    ): Pair<Double, Double> {
        val cheaperBaitRatio = (oppFastestPct.toDouble() / max(1, oppBestPct).toDouble()).coerceIn(0.42, 1.0)
        val baitTempoTax = (1.0 - cheaperBaitRatio) * 18.0

        val pressureAllShieldsFirst = when (mimiShields) {
            0 -> ((oppFastestPct * 0.30 + oppBestPct * 0.70) * 1.22) - baitTempoTax
            1 -> ((oppFastestPct * 0.55 + oppMinPct * 0.45) * 0.90) - baitTempoTax * 1.25
            else -> (oppFastestPct * 0.62) - baitTempoTax * 1.45
        }
        val bonusAllShieldsFirst = when (mimiShields) {
            0 -> 28.0 + oppBestPct * 0.20 - 11.0
            1 -> 26.0 + oppBestPct * 0.18 - 6.0
            else -> 22.0 + oppBestPct * 0.15 - 3.0
        }

        val bustedMult = 1.25 // Exact -1 Defense stage multiplier (1.0 / 0.80 = 1.25x incoming damage)
        val pressureDisguiseFirst = when (mimiShields) {
            0 -> ((oppFastestPct * 0.30 + oppBestPct * 0.70 * bustedMult) * 1.28) - baitTempoTax * 0.85
            1 -> ((oppFastestPct * 0.45 + ((oppBestPct + oppMinPct) * 0.5 * bustedMult) * 0.55) * 1.04) - baitTempoTax * 0.90
            else -> (oppFastestPct * 0.76 * bustedMult) - baitTempoTax * 0.95
        }
        val bonusDisguiseFirst = when (mimiShields) {
            0 -> 24.0 + oppBestPct * 0.18 - 14.0
            1 -> 19.0 + oppBestPct * 0.15 - 13.0
            else -> 14.0 + oppBestPct * 0.12 - 12.0
        }

        return ((pressureAllShieldsFirst + pressureDisguiseFirst) * 0.5) to ((bonusAllShieldsFirst + bonusDisguiseFirst) * 0.5)
    }

    val userSim = simulateTurnByTurnChargedCycleStatic(
        c1Name = uC1,
        c1Pct = userC1Pct,
        c1Stats = userC1Stats,
        c2Name = uC2,
        c2Pct = userC2Pct,
        c2Stats = userC2Stats,
        fastEpt = userFastEpt,
        defShields = sOpp,
        attackerTypes = myMeta.types,
        c3Name = userPlusMove,
        c3Pct = userC3Pct,
        c3Stats = userC3Stats,
        isMorpeko = myIsMorpeko,
        auraWheelElectricPct = userAwElecPct,
        auraWheelDarkPct = userAwDarkPct
    )
    val userChargedFreqMult = userSim.effectiveFreqMult

    val userRawPressure: Double
    val oppMimikyuDelta: Double
    if (oppIsMimikyu) {
        val (incPressure, mimiBonus) = computeMimikyuIncomingEvaluation(sOpp, bestUserCharged, minUserCharged, fastestUserChargedPct)
        userRawPressure = incPressure
        oppMimikyuDelta = mimiBonus
    } else {
        userRawPressure = userSim.effectivePressure
        oppMimikyuDelta = 0.0
    }

    val avgShields = (sUser + sOpp) * 0.5
    val fastWeight = if (avgShields <= 1.0) {
        95.0 + avgShields * 25.0
    } else {
        120.0 + (avgShields - 1.0) * 35.0
    }
    val shieldDiff = (sUser - sOpp).toDouble()

    val oppC3Stats = oppPlusMove?.let { resolveChargedMoveStatsStatic(it, oppMeta.types.firstOrNull() ?: "normal") }
    val oppC3Pct = oppPlusMove?.let { calculateChargedMoveDamagePctStatic(oppMeta, myMeta, it, oppShadow, myShadow) } ?: 0

    val oppAwElecPct = if (oppIsMorpeko) calculateChargedMoveDamagePctStatic(oppMeta, myMeta, "Aura Wheel", oppShadow, myShadow, isMorpekoHangry = false) else 0
    val oppAwDarkPct = if (oppIsMorpeko) calculateChargedMoveDamagePctStatic(oppMeta, myMeta, "Aura Wheel", oppShadow, myShadow, isMorpekoHangry = true) else 0

    fun evaluateAgainstOppMoveset(oFastName: String, oC1Name: String, oC2Name: String): Double {
        val oppC1Stats = resolveChargedMoveStatsStatic(oC1Name, oppMeta.types.firstOrNull() ?: "normal")
        val oppC2Stats = resolveChargedMoveStatsStatic(oC2Name, oppMeta.types.firstOrNull() ?: "normal")
        val oppC1Pct = calculateChargedMoveDamagePctStatic(oppMeta, myMeta, oC1Name, oppShadow, myShadow)
        val oppC2Pct = calculateChargedMoveDamagePctStatic(oppMeta, myMeta, oC2Name, oppShadow, myShadow)
        val oppHasAw = oppIsMorpeko && (isAuraWheelMoveStatic(oC1Name) || isAuraWheelMoveStatic(oC2Name))
        val bestOppCharged = if (oppHasAw && sUser >= 1) {
            max(max(max(oppC1Pct, oppC2Pct), oppC3Pct), max(oppAwElecPct, oppAwDarkPct))
        } else {
            max(max(oppC1Pct, oppC2Pct), oppC3Pct)
        }
        val minOppCharged = if (oppC3Pct > 0) min(min(oppC1Pct, oppC2Pct), oppC3Pct) else min(oppC1Pct, oppC2Pct)
        val fastestOppChargedPct = listOfNotNull(
            oppC1Stats.energyCost to oppC1Pct,
            oppC2Stats.energyCost to oppC2Pct,
            if (oppC3Stats != null && oppC3Pct > 0) oppC3Stats.energyCost to oppC3Pct else null
        ).minByOrNull { it.first }?.second ?: minOppCharged

        val oFastKey = oFastName.lowercase().trim()
        val oppFastType = resolveFastTypeStatic(oFastKey, oppMeta.types.firstOrNull() ?: "normal")
        val oppFastTurns = resolveFastTurnsStatic(oFastKey, oppMeta.fastTurns).coerceAtLeast(1)
        val oppFastEnergy = resolveFastEnergyStatic(oFastKey, oppFastTurns).coerceAtLeast(1)
        val oppFastEpt = oppFastEnergy.toDouble() / oppFastTurns.toDouble()
        val rawOppFastEff = computeScaledFastEff(oFastKey, oppFastType, oppFastTurns, oppMeta, oppShadow, myMeta, myShadow)
        val oppFastEff = if (oppIsAegislash) rawOppFastEff * getAegislashFastDmgMult(sOpp) else rawOppFastEff

        val oppSim = simulateTurnByTurnChargedCycleStatic(
            c1Name = oC1Name,
            c1Pct = oppC1Pct,
            c1Stats = oppC1Stats,
            c2Name = oC2Name,
            c2Pct = oppC2Pct,
            c2Stats = oppC2Stats,
            fastEpt = oppFastEpt,
            defShields = sUser,
            attackerTypes = oppMeta.types,
            c3Name = oppPlusMove,
            c3Pct = oppC3Pct,
            c3Stats = oppC3Stats,
            isMorpeko = oppIsMorpeko,
            auraWheelElectricPct = oppAwElecPct,
            auraWheelDarkPct = oppAwDarkPct
        )
        val oppChargedFreqMult = oppSim.effectiveFreqMult

        val oppRawPressure: Double
        val myMimikyuDelta: Double
        if (myIsMimikyu) {
            val (incPressure, mimiBonus) = computeMimikyuIncomingEvaluation(sUser, bestOppCharged, minOppCharged, fastestOppChargedPct)
            oppRawPressure = incPressure
            myMimikyuDelta = mimiBonus
        } else {
            oppRawPressure = oppSim.effectivePressure
            myMimikyuDelta = 0.0
        }

        val userChargedImpact = userRawPressure * userChargedFreqMult
        val oppChargedImpact = oppRawPressure * oppChargedFreqMult
        val chargedDelta = 2.0 * (userChargedImpact - oppChargedImpact)
        val fastDelta = (userFastEff - oppFastEff) * fastWeight
        val shieldAdvantageDelta = shieldDiff * (85.0 + 0.65 * ((bestOppCharged + bestUserCharged) * 0.5))

        // Special mechanics (Morpeko Aura Wheel, Cramorant Gulp Missile, Aegislash Stance Change)
        // are already modeled in calculateChargedMoveDamagePctStatic & getAegislashFastDmgMult.
        // Do not add flat rating double-bonuses here.
        val uniqueMechanicsDelta = (myMimikyuDelta - oppMimikyuDelta)

        val totalDelta = chargedDelta + fastDelta + shieldAdvantageDelta + uniqueMechanicsDelta
        return (500.0 + totalDelta).coerceIn(150.0, 850.0)
    }

    val hasExplicitOppOverride = !oppFastMove.isNullOrBlank() || !oppCharged1.isNullOrBlank() || !oppCharged2.isNullOrBlank()
    if (hasExplicitOppOverride) {
        val effFast = oppFastMove?.takeIf { it.isNotBlank() } ?: oppMeta.defaultFastMove
        val effC1 = oppCharged1?.takeIf { it.isNotBlank() } ?: oppMeta.chargedMove1
        val effC2 = oppCharged2?.takeIf { it.isNotBlank() } ?: oppMeta.chargedMove2.ifBlank { effC1 }
        return evaluateAgainstOppMoveset(effFast, effC1, effC2).roundToInt().coerceIn(150, 850)
    }

    val (oppFastPool, oppChargedPool) = getAvailableMovePoolForSpeciesStatic(oppMeta.name, league)
    val fast1 = oppFastPool.getOrNull(0) ?: oppMeta.defaultFastMove
    val fast2 = oppFastPool.getOrNull(1)?.takeIf { !it.equals(fast1, ignoreCase = true) }
    val charge1 = oppChargedPool.getOrNull(0) ?: oppMeta.chargedMove1
    val charge2 = oppChargedPool.getOrNull(1)?.takeIf { !it.equals(charge1, ignoreCase = true) }
    val charge3 = oppChargedPool.getOrNull(2)?.takeIf {
        !it.equals(charge1, ignoreCase = true) && (charge2 == null || !it.equals(charge2, ignoreCase = true))
    }
    val charge4 = oppChargedPool.getOrNull(3)?.takeIf {
        !it.equals(charge1, ignoreCase = true) &&
            (charge2 == null || !it.equals(charge2, ignoreCase = true)) &&
            (charge3 == null || !it.equals(charge3, ignoreCase = true))
    }
    val effectiveCharge2 = charge2 ?: charge1

    // 1a. 75% weight to default PvPoke moveset (fast1 / charge1 / charge2)
    val br1a = evaluateAgainstOppMoveset(fast1, charge1, effectiveCharge2)

    // 1b. Equally weight the valid alternate PvPoke move combinations that actually exist for this species:
    //     fast1/charge1/charge3, fast1/charge1/charge4, fast1/charge2/charge3, fast1/charge2/charge4, fast2/charge1/charge2
    val altCombos1b = mutableListOf<Double>()
    if (charge3 != null) {
        altCombos1b.add(evaluateAgainstOppMoveset(fast1, charge1, charge3))
    }
    if (charge4 != null) {
        altCombos1b.add(evaluateAgainstOppMoveset(fast1, charge1, charge4))
    }
    if (charge2 != null && charge3 != null) {
        altCombos1b.add(evaluateAgainstOppMoveset(fast1, charge2, charge3))
    }
    if (charge2 != null && charge4 != null) {
        altCombos1b.add(evaluateAgainstOppMoveset(fast1, charge2, charge4))
    }
    if (fast2 != null) {
        altCombos1b.add(evaluateAgainstOppMoveset(fast2, charge1, effectiveCharge2))
    }

    val weightedBr = if (altCombos1b.isNotEmpty()) {
        0.75 * br1a + 0.25 * (altCombos1b.sum() / altCombos1b.size.toDouble())
    } else {
        br1a
    }
    return weightedBr.roundToInt().coerceIn(150, 850)
}

internal fun OverlayService.Companion.calculateAllShieldPermutationsStatic(
    myName: String,
    oppName: String,
    league: String,
    myFastMove: String? = null,
    myCharged1: String? = null,
    myCharged2: String? = null,
    myCp: Int? = null,
    myIvs: String? = null,
    myPlusMoveLevel: Int? = 4,
    myIsBestBuddy: Boolean = false
): Map<String, Int> {
    return ALL_SHIELD_PERMUTATIONS.associate { (sUser, sOpp, code) ->
        code to calculateMatchupRatingStatic(
            myName = myName,
            oppName = oppName,
            userShields = sUser,
            oppShields = sOpp,
            league = league,
            myFastMove = myFastMove,
            myCharged1 = myCharged1,
            myCharged2 = myCharged2,
            myCp = myCp,
            myIvs = myIvs,
            myPlusMoveLevel = myPlusMoveLevel,
            myIsBestBuddy = myIsBestBuddy
        )
    }
}

internal fun OverlayService.Companion.calculate1v1And2v2RatingsStatic(
    myName: String,
    oppName: String,
    league: String,
    myFastMove: String? = null,
    myCharged1: String? = null,
    myCharged2: String? = null,
    myCp: Int? = null,
    myIvs: String? = null,
    myPlusMoveLevel: Int? = 4,
    myIsBestBuddy: Boolean = false
): Pair<Int, Int> {
    val r1v1 = calculateMatchupRatingStatic(
        myName, oppName, 1, 1, league, myFastMove, myCharged1, myCharged2, myCp, myIvs, myPlusMoveLevel, myIsBestBuddy
    )
    val r2v2 = calculateMatchupRatingStatic(
        myName, oppName, 2, 2, league, myFastMove, myCharged1, myCharged2, myCp, myIvs, myPlusMoveLevel, myIsBestBuddy
    )
    return r1v1 to r2v2
}

/**
 * Computes the unweighted average 1v1 battle rating (R_bar) of a given Pokémon
 * against the active league's top meta list.
 */
internal fun OverlayService.Companion.computeMetaAverage1v1RatingStatic(
    pokemonName: String,
    league: String,
    myFastMove: String? = null,
    myCharged1: String? = null,
    myCharged2: String? = null,
    myCp: Int? = null,
    myIvs: String? = null,
    metaPool: List<String>? = null,
    myPlusMoveLevel: Int? = 4,
    myIsBestBuddy: Boolean = false
): Double {
    val activeMetaPool = metaPool?.takeIf { it.isNotEmpty() } ?: getTopMetaPoolForLeagueStatic(league)
    if (activeMetaPool.isEmpty()) return 500.0
    return activeMetaPool.map { metaMon ->
        calculateMatchupRatingStatic(
            myName = pokemonName,
            oppName = metaMon,
            userShields = 1,
            oppShields = 1,
            league = league,
            myFastMove = myFastMove,
            myCharged1 = myCharged1,
            myCharged2 = myCharged2,
            myCp = myCp,
            myIvs = myIvs,
            myPlusMoveLevel = myPlusMoveLevel,
            myIsBestBuddy = myIsBestBuddy
        ).toDouble()
    }.average()
}

internal fun OverlayService.Companion.calculateAutoLeadMatchupStatic(
    myLead: String,
    oppLead: String,
    league: String,
    myFastMove: String? = null,
    myCharged1: String? = null,
    myCharged2: String? = null,
    myCp: Int? = null,
    myIvs: String? = null,
    myPlusMoveLevel: Int? = 4,
    myIsBestBuddy: Boolean = false
): String {
    if (myLead.isBlank() || oppLead.isBlank()) return "NEUTRAL"
    val rating1s = calculateMatchupRatingStatic(
        myName = myLead,
        oppName = oppLead,
        userShields = 1,
        oppShields = 1,
        league = league,
        myFastMove = myFastMove,
        myCharged1 = myCharged1,
        myCharged2 = myCharged2,
        myCp = myCp,
        myIvs = myIvs,
        myPlusMoveLevel = myPlusMoveLevel,
        myIsBestBuddy = myIsBestBuddy
    )
    return when {
        rating1s >= activeTierWMin -> "FAVORABLE"
        rating1s <= activeTierLMax -> "NEGATIVE"
        else -> "NEUTRAL"
    }
}

internal fun OverlayService.Companion.getTopMetaPoolForLeagueStatic(league: String): List<String> {
    val normLeague = normalizeLeagueKeyStatic(league)
    TOP_META_POOL_CACHE[normLeague]?.let { return it }
    val candidates = getTop100MetaCandidatesForLeagueStatic(normLeague, 100).map { it.name }
    if (candidates.isNotEmpty()) {
        if (DYNAMIC_POKEMON_DATABASE.isNotEmpty()) {
            TOP_META_POOL_CACHE[normLeague] = candidates
        }
        return candidates
    }
    val isGreat = normLeague == "GREAT LEAGUE" || normLeague == "BATTLE FRONTIER (SPECTRAL)"
    val isUltra = normLeague == "ULTRA LEAGUE" || normLeague == "BATTLE FRONTIER (CAULDRON)"
    val sorted = getAllPokemonMeta()
        .filter {
            !it.speciesId.endsWith("_shadow", ignoreCase = true) &&
                !it.name.startsWith("Shadow ", ignoreCase = true) &&
                !(!isGreat && (
                    it.speciesId.equals("zygarde", ignoreCase = true) ||
                        it.speciesId.equals("zygarde_50", ignoreCase = true) ||
                        it.speciesId.equals("zygarde_10", ignoreCase = true)
                    ))
        }
        .sortedBy {
            when {
                isGreat -> it.glRank
                isUltra -> it.ulRank
                else -> it.mlRank
            }
        }
        .take(100)
        .map { it.name }
    val result = if (sorted.isNotEmpty()) sorted else listOf("Azumarill", "Clodsire", "Annihilape", "Feraligatr", "Mandibuzz", "Gastrodon")
    if (DYNAMIC_POKEMON_DATABASE.isNotEmpty()) {
        TOP_META_POOL_CACHE[normLeague] = result
    }
    return result
}

@Volatile
internal var activeGamemasterRevisionHashValue: String = "static_gm_v9"

internal fun OverlayService.Companion.updateActiveGamemasterRevisionHashStatic(
    moveCount: Int = 0,
    speciesCount: Int = 0
): String {
    var h = 2166136261u
    fun feed(s: String) {
        for (i in s.indices) {
            h = h xor s[i].code.toUInt()
            h = (h * 16777619u)
        }
    }
    feed("m:$moveCount|s:$speciesCount|")
    val dynMoveKeys = DYNAMIC_MOVE_DATABASE.keys.sorted().take(80)
    for (k in dynMoveKeys) {
        val m = DYNAMIC_MOVE_DATABASE[k]
        if (m != null) feed("$k:${m.power}:${m.energyCost}|")
    }
    val plusKeys = DYNAMIC_SUPER_MEGA_PLUS_MOVES.keys.sorted()
    for (k in plusKeys) {
        feed("+$k:${DYNAMIC_SUPER_MEGA_PLUS_MOVES[k]}|")
    }
    val res = "gm_${h.toString(36)}_${moveCount}_${speciesCount}"
    activeGamemasterRevisionHashValue = res
    return res
}

internal fun OverlayService.Companion.getActiveGamemasterRevisionHashStatic(): String = activeGamemasterRevisionHashValue

internal data class LeagueTempoConfig(
    val league: String,
    val cpCap: Int,
    val cupKey: String,
    val allowMegas: Boolean,
    val requireMega: Boolean,
    val isMasterLeague: Boolean,
    val isShow6Native: Boolean
)

internal fun OverlayService.Companion.resolveLeagueTempoConfigStatic(
    league: String?,
    prefs: SharedPreferences? = null
): LeagueTempoConfig {
    val normLeague = normalizeLeagueKeyStatic(league ?: "GREAT LEAGUE")
    val cpCap = getLeagueCpCapStatic(normLeague, prefs)
    val cat = (OverlayService.LAST_LOADED_META_CATALOG.ifEmpty { DEFAULT_LIMITED_META_CATALOG })
        .firstOrNull {
            it.leagueKey.equals(normLeague, ignoreCase = true) ||
                it.title.equals(normLeague, ignoreCase = true)
        }
    val u = normLeague.uppercase()
    val isMegaMaster = u == "MEGA MASTER LEAGUE" || u.contains("MEGA MASTER")
    val isMegaEdition = u == "MEGA GREAT LEAGUE" ||
        u == "MEGA ULTRA LEAGUE" ||
        isMegaMaster ||
        (cat?.cup?.equals("mega", ignoreCase = true) == true)
    val allowMegas = OverlayService.isMegaAllowedInLeagueStatic(normLeague, prefs) ||
        (cat?.allowsMega == true) ||
        isMegaEdition
    val isShow6 = cat?.category.equals("battle_frontier", ignoreCase = true) ||
        u.contains("BATTLE FRONTIER") ||
        u.contains("SPECTRAL") ||
        u.contains("CAULDRON")
    val requireMega = (cat?.requiresMega == true) || (isMegaEdition && !isShow6)
    val cupKey = cat?.cup ?: when {
        isMegaEdition -> "mega"
        else -> "all"
    }
    return LeagueTempoConfig(
        league = normLeague,
        cpCap = cpCap,
        cupKey = cupKey,
        allowMegas = allowMegas,
        requireMega = requireMega,
        isMasterLeague = cpCap >= 10000,
        isShow6Native = isShow6
    )
}

internal fun OverlayService.Companion.resolveMegaScaledMemberStatic(
    member: OverlayService.TeamMember,
    league: String,
    useRaidHundoMegaIv: Boolean = false,
    isBestBuddy: Boolean? = null
): OverlayService.TeamMember {
    val normLeague = normalizeLeagueKeyStatic(league)
    val cap = getLeagueCpCapStatic(normLeague)
    val bb = isBestBuddy ?: (member.isBestBuddy == true)
    val targetName = (member.megaFormName?.takeIf { it.isNotBlank() } ?: member.name).trim()
    val isMega = OverlayService.isMegaOrPrimalSpeciesStatic(targetName)
    val meta = getAllPokemonMeta().firstOrNull {
        it.name.equals(targetName, ignoreCase = true) ||
            it.speciesId.equals(targetName.replace(" ", "_"), ignoreCase = true)
    } ?: return member.copy(isBestBuddy = bb)

    val useHundo = cap >= 10000 || (isMega && useRaidHundoMegaIv)
    val presetMode = if (useHundo) IvMatrixEngine.IvPresetMode.HUNDO else IvMatrixEngine.IvPresetMode.RANK_1
    val ivEval = if (member.ivs.isNullOrBlank()) {
        IvMatrixEngine.getPresetIvSpread(meta.name, normLeague, presetMode, bb)
    } else {
        val (a, d, s) = parseIvTriplet(member.ivs, normLeague, meta)
        IvMatrixEngine.evaluateIvSpreadDetails(meta.name, a, d, s, normLeague, bb)
    }
    val resolvedIvs = ivEval?.ivs ?: if (cap >= 10000 || (isMega && useRaidHundoMegaIv)) "15/15/15" else (member.ivs ?: "1/15/15")
    val scaled = OverlayService.resolveRecommendedMovesForSpecies(
        meta.name,
        normLeague,
        null,
        resolvedIvs,
        bb
    ) ?: computeEffectiveCombatStats(POKEMON_META_DATABASE.first(), normLeague, null, resolvedIvs, bb)
    return member.copy(
        cp = ivEval?.cp ?: scaled.defaultCp.takeIf { it >= 100 } ?: member.cp,
        ivs = resolvedIvs,
        isBestBuddy = bb
    )
}

private fun getPokemonMetaStaticOrResolved(rawName: String, league: String, isShadow: Boolean): PokemonMeta {
    return OverlayService.resolveRecommendedMovesForSpecies(rawName, league, null, null, false)
        ?: POKEMON_META_DATABASE.first()
}

internal fun OverlayService.Companion.synthesizeFallbackMegaRankingsStatic(league: String): List<PokemonRankingEntry> {
    val norm = normalizeLeagueKeyStatic(league)
    val cap = getLeagueCpCapStatic(norm)
    if (cap >= 10000) return emptyList()
    val baseLeagueKey = if (cap == 2500) "ULTRA LEAGUE" else "GREAT LEAGUE"
    val baseMap = LIVE_RANKINGS_MAP[baseLeagueKey]
    val combined = LinkedHashMap<String, PokemonRankingEntry>()
    for (meta in getAllPokemonMeta()) {
        if (!OverlayService.isMegaOrPrimalSpeciesStatic(meta.name) &&
            !OverlayService.isMegaOrPrimalSpeciesStatic(meta.speciesId)
        ) continue
        val scaled = computeEffectiveCombatStats(meta, norm, null, "1/15/15", false)
        if (scaled.defaultCp < (cap * 0.72).toInt() || scaled.defaultCp > cap) continue
        val statProd = scaled.atk * scaled.def * scaled.hp.toDouble()
        val normScore = (68.0 + kotlin.math.log10(statProd.coerceAtLeast(100_000.0)) * 3.8).coerceIn(72.0, 96.5)
        val fastId = meta.defaultFastMove.uppercase().replace(Regex("[^A-Z0-9]+"), "_")
        val cIds = listOf(meta.chargedMove1, meta.chargedMove2)
            .filter { it.isNotBlank() }
            .map { it.uppercase().replace(Regex("[^A-Z0-9]+"), "_") }
        combined[meta.speciesId.lowercase()] = PokemonRankingEntry(
            speciesId = meta.speciesId.lowercase(),
            score = (normScore * 10.0).roundToInt() / 10.0,
            moves = RankingMoves(
                fastMoves = listOf(MoveUsage(fastId, 1500)),
                chargedMoves = cIds.mapIndexed { idx, mId -> MoveUsage(mId, if (idx == 0) 1500 else 1200) }
            ),
            moveset = listOf(fastId) + cIds
        )
    }
    if (baseMap != null) {
        val topBase = baseMap.values.sortedByDescending { it.score }.take(120)
        for (entry in topBase) {
            val k = entry.speciesId.lowercase()
            if (!combined.containsKey(k)) {
                combined[k] = entry
            }
        }
    }
    return combined.values.sortedByDescending { it.score }
}

internal fun OverlayService.Companion.getBestBuddySlotIndexStatic(slots: List<PokemonSlot>): Int {
    return slots.indexOfFirst { it.isBestBuddy == true }
}

internal fun OverlayService.Companion.withExclusiveBestBuddySlotStatic(
    preset: TeamPreset,
    targetIdx: Int
): TeamPreset {
    val currentIdx = getBestBuddySlotIndexStatic(preset.pokemon)
    val nextIdx = if (currentIdx == targetIdx) -1 else targetIdx
    val league = preset.league.ifBlank { "MASTER LEAGUE" }
    val nextPokemon = preset.pokemon.mapIndexed { idx, slot ->
        val shouldBeBb = idx == nextIdx
        val baseMeta = resolveRecommendedMovesForSpecies(slot.name, league, null, slot.ivs, shouldBeBb)
        val nextCp = baseMeta?.defaultCp?.takeIf { it >= 100 } ?: slot.cp
        slot.copy(cp = nextCp, isBestBuddy = shouldBeBb)
    }
    return preset.copy(pokemon = nextPokemon, updatedAt = System.currentTimeMillis())
}

internal data class ShadowToggleMemberResultKt(
    val member: OverlayService.TeamMember,
    val moveAdjustedNote: String? = null,
    val matchedBuiltEntry: BuiltPokemonEntry? = null
)

internal fun OverlayService.Companion.isShadowPokemonNameStatic(name: String?): Boolean {
    val trimmed = name?.trim().orEmpty()
    if (trimmed.isEmpty()) return false
    return trimmed.startsWith("Shadow ", ignoreCase = true) ||
        trimmed.contains("(Shadow)", ignoreCase = true) ||
        trimmed.endsWith("_shadow", ignoreCase = true) ||
        Regex("\\s+shadow$", RegexOption.IGNORE_CASE).containsMatchIn(trimmed)
}

internal fun OverlayService.Companion.stripShadowPrefixStatic(name: String?): String {
    return name?.trim().orEmpty()
        .replace(Regex("^Shadow\\s+", RegexOption.IGNORE_CASE), "")
        .replace(Regex("\\s*\\(Shadow\\)", RegexOption.IGNORE_CASE), "")
        .replace(Regex("_shadow$", RegexOption.IGNORE_CASE), "")
        .replace(Regex("\\s+shadow$", RegexOption.IGNORE_CASE), "")
        .trim()
}

internal fun OverlayService.Companion.toShadowVariantNameStatic(name: String, targetShadow: Boolean): String {
    val base = stripShadowPrefixStatic(name)
    if (base.isEmpty()) return name
    return if (targetShadow) "Shadow $base" else base
}

internal fun OverlayService.Companion.getShadowEligibilityForMemberStatic(
    member: OverlayService.TeamMember
): Pair<Boolean, String?> {
    val rawName = member.name.trim()
    if (rawName.isEmpty()) return false to "Empty slot"
    if (isMegaOrPrimalSpeciesStatic(rawName) || !member.megaFormName.isNullOrBlank()) {
        return false to "Mega/Primal forms cannot be Shadow"
    }
    if (isShadowPokemonNameStatic(rawName)) return true to null
    val clean = stripShadowPrefixStatic(rawName)
    val meta = getAllPokemonMeta().find {
        it.name.equals(clean, ignoreCase = true) ||
            it.speciesId.equals(clean.replace(" ", "_"), ignoreCase = true)
    } ?: resolveRecommendedMovesForSpecies(clean)
    val ok = meta != null && FormResolver.isShadowEligibleVariant(meta)
    return if (ok) true to null else false to "Shadow form unreleased in Pokémon GO"
}

internal fun OverlayService.Companion.getShadowEligibilityForSlotStatic(
    slot: PokemonSlot
): Pair<Boolean, String?> = getShadowEligibilityForMemberStatic(
    OverlayService.TeamMember(
        name = slot.name,
        cp = slot.cp,
        fastMove = slot.fastMove,
        chargedMove1 = slot.chargedMove1,
        chargedMove2 = slot.chargedMove2,
        ivs = slot.ivs,
        plusMoveLevel = slot.plusMoveLevel,
        isBestBuddy = slot.isBestBuddy,
        builtPokemonId = slot.builtPokemonId,
        megaFormName = slot.megaFormName
    )
)

internal fun OverlayService.Companion.buildShadowToggledMemberStatic(
    member: OverlayService.TeamMember,
    targetShadow: Boolean,
    league: String,
    builtRoster: List<BuiltPokemonEntry> = emptyList()
): ShadowToggleMemberResultKt {
    val curShadow = isShadowPokemonNameStatic(member.name)
    if (curShadow == targetShadow && !(targetShadow && (isReturnMoveStatic(member.chargedMove1) || isReturnMoveStatic(member.chargedMove2)))) {
        return ShadowToggleMemberResultKt(member = member)
    }
    val (eligible, _) = getShadowEligibilityForMemberStatic(member)
    if (!eligible) return ShadowToggleMemberResultKt(member = member)

    val normLeague = normalizeLeagueKeyStatic(league)
    val targetName = toShadowVariantNameStatic(member.name, targetShadow)
    val rec = resolveRecommendedMovesForSpecies(targetName, normLeague, null, member.ivs, member.isBestBuddy == true)
    val cleanName = stripShadowPrefixStatic(rec?.name ?: targetName)

    val ownedMatches: List<BuiltPokemonEntry> = if (builtRoster.isNotEmpty()) {
        IvMatrixEngine.findMatchingBuiltPokemon(builtRoster, cleanName, normLeague, preferredShadow = targetShadow)
    } else emptyList()
    val bestOwned = ownedMatches.maxWithOrNull(compareBy<BuiltPokemonEntry> { it.cp }.thenBy { it.updatedAt })

    val fast = bestOwned?.fastMove?.takeIf { it.isNotBlank() } ?: member.fastMove.ifBlank { rec?.defaultFastMove ?: "Quick Attack" }
    var c1 = bestOwned?.chargedMove1?.takeIf { it.isNotBlank() } ?: member.chargedMove1.ifBlank { rec?.chargedMove1 ?: "Body Slam" }
    var c2 = bestOwned?.chargedMove2?.takeIf { it.isNotBlank() } ?: member.chargedMove2.ifBlank { rec?.chargedMove2 ?: "Surf" }
    var moveNote: String? = null

    if (targetShadow) {
        val fallbackPool: List<String> = listOfNotNull(
            rec?.chargedMove1?.takeIf { !isReturnMoveStatic(it) },
            rec?.chargedMove2?.takeIf { !isReturnMoveStatic(it) },
            rec?.chargedMove3?.takeIf { !isReturnMoveStatic(it) },
            rec?.chargedMove4?.takeIf { !isReturnMoveStatic(it) }
        )
        if (isReturnMoveStatic(c1)) {
            val rep = fallbackPool.firstOrNull { !it.equals(c2, ignoreCase = true) } ?: fallbackPool.firstOrNull() ?: c2
            moveNote = "Return → $rep (Shadows cannot learn Return)"
            c1 = rep
        }
        if (isReturnMoveStatic(c2)) {
            val rep = fallbackPool.firstOrNull { !it.equals(c1, ignoreCase = true) } ?: fallbackPool.firstOrNull() ?: c1
            moveNote = if (moveNote != null) "$moveNote; Return → $rep" else "Return → $rep (Shadows cannot learn Return)"
            c2 = rep
        }
    }

    val ivsToUse = bestOwned?.ivs?.takeIf { it.isNotBlank() } ?: member.ivs
    val bbToUse = bestOwned?.isBestBuddy ?: (member.isBestBuddy == true)
    val rawNext = member.copy(
        name = if (targetShadow) "Shadow $cleanName" else cleanName,
        cp = bestOwned?.cp?.takeIf { it >= 100 } ?: member.cp,
        fastMove = fast,
        chargedMove1 = c1,
        chargedMove2 = c2,
        ivs = ivsToUse,
        isBestBuddy = bbToUse,
        builtPokemonId = bestOwned?.id
    )
    val scaled = resolveMegaScaledMemberStatic(rawNext, normLeague, useRaidHundoMegaIv = false, isBestBuddy = bbToUse)
    return ShadowToggleMemberResultKt(
        member = scaled.copy(
            name = if (targetShadow) "Shadow $cleanName" else cleanName,
            builtPokemonId = bestOwned?.id
        ),
        moveAdjustedNote = moveNote,
        matchedBuiltEntry = bestOwned
    )
}

internal fun OverlayService.Companion.withToggledShadowMaskStatic(
    preset: TeamPreset,
    mask: Int,
    leagueOverride: String? = null,
    builtRoster: List<BuiltPokemonEntry> = emptyList()
): TeamPreset {
    val league = leagueOverride?.takeIf { it.isNotBlank() } ?: preset.league.ifBlank { "GREAT LEAGUE" }
    val nextPokemon = preset.pokemon.mapIndexed { idx, slot ->
        if (idx >= 3) return@mapIndexed slot
        val wantShadow = ((mask shr idx) and 1) == 1
        val asMember = OverlayService.TeamMember(
            name = slot.name,
            cp = slot.cp,
            fastMove = slot.fastMove,
            chargedMove1 = slot.chargedMove1,
            chargedMove2 = slot.chargedMove2,
            ivs = slot.ivs,
            plusMoveLevel = slot.plusMoveLevel,
            isBestBuddy = slot.isBestBuddy,
            builtPokemonId = slot.builtPokemonId,
            megaFormName = slot.megaFormName
        )
        val toggled = buildShadowToggledMemberStatic(asMember, wantShadow, league, builtRoster).member
        slot.copy(
            name = toggled.name,
            cp = toggled.cp,
            fastMove = toggled.fastMove,
            chargedMove1 = toggled.chargedMove1,
            chargedMove2 = toggled.chargedMove2,
            ivs = toggled.ivs,
            isBestBuddy = toggled.isBestBuddy,
            builtPokemonId = toggled.builtPokemonId
        )
    }
    return preset.copy(pokemon = nextPokemon, updatedAt = System.currentTimeMillis())
}
