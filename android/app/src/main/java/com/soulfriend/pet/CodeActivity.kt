package com.soulfriend.pet

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.webkit.WebView
import android.widget.Toast
import org.json.JSONObject

/**
 * 💻 Habit's programming help (Habit Workshop, phase 2): when someone asks for code, the pet says one short line and
 * this page shows the code: copy, share, save it as a file (Downloads › Habit AI), and RUN small JavaScript or HTML
 * safely on the phone. Running is sandboxed: no internet, no files, no app data; output and errors are shown below.
 * Python and other languages can be copied or saved (they need a computer or an app like Pydroid to run).
 */
class CodeActivity : Activity() {
    private lateinit var web: WebView

    companion object {
        fun open(ctx: Context, a: JSONObject): Boolean = try {
            ctx.startActivity(Intent(ctx, CodeActivity::class.java)
                .putExtra("lang", a.optString("lang", "text").take(20))
                .putExtra("title", a.optString("title", "Code").take(80))
                .putExtra("code", a.optString("code").take(60_000))
                .putExtra("explain", a.optString("explain").take(4000))
                .putExtra("noSave", a.optBoolean("noSave"))           // (a Model box design is only tried, not added to My programs)
                .putExtra("modelId", a.optString("modelId").take(24))   // 💬 a Model box design can be changed by chat
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
            true
        } catch (e: Exception) { false }

        /** (14 Dec, the owner: "parts of the pictures are blank") Some designs set white text on a light card (the design kit's
         *  colours under the page's own): any text that can't be read against what is behind it gets a readable colour. */
        const val FIX_JS = "(function(){function rgb(s){var m=String(s).match(/rgba?\\(([^)]+)\\)/);if(!m)return null;var p=m[1].split(',').map(Number);return{r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1};}" +
            "function lum(c){function f(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)}return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b);}" +
            "function bg(el){while(el&&el.nodeType===1){var cs=getComputedStyle(el);if(cs.backgroundImage&&cs.backgroundImage!=='none')return null;var c=rgb(cs.backgroundColor);if(c&&c.a>.5)return c;el=el.parentElement;}return{r:255,g:255,b:255,a:1};}" +
            "function fix(){var all=document.querySelectorAll('body *');for(var i=0;i<all.length;i++){var el=all[i],t=false;for(var j=0;j<el.childNodes.length;j++){var n=el.childNodes[j];if(n.nodeType===3&&n.textContent.trim()){t=true;break;}}if(!t)continue;" +
            "var fg=rgb(getComputedStyle(el).color),b=bg(el);if(!fg||!b)continue;var a=lum(fg),c=lum(b),r=(Math.max(a,c)+.05)/(Math.min(a,c)+.05);if(r<2.2)el.style.setProperty('color',c>.4?'#1d2033':'#ffffff','important');}}" +
            "if(document.readyState!=='loading')fix();else document.addEventListener('DOMContentLoaded',fix);setTimeout(fix,700);setTimeout(fix,2500);document.addEventListener('click',function(){setTimeout(fix,60)},true);})();"
        /** The page with the readability fix put in (before </body>, or at the end). */
        fun withFix(html: String): String {
            val tag = "<script>" + FIX_JS + "</script>"
            val i = html.lastIndexOf("</body>", ignoreCase = true)
            return if (i >= 0) html.substring(0, i) + tag + html.substring(i) else html + tag
        }
        /** Save a text file into Downloads › Habit AI (› folder), with its real type so the name keeps its ending. */
        fun saveTo(ctx: Context, name: String, text: String, folder: String = ""): Boolean = try {
            val ext = name.substringAfterLast('.', "txt").lowercase()
            val mime = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
            val sub = if (folder.isBlank()) "" else "/" + folder.replace(Regex("[^\\p{L}\\p{N} _-]"), "").trim().take(40)
            if (Build.VERSION.SDK_INT >= 29) {
                val v = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name); put(MediaStore.Downloads.MIME_TYPE, mime)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Habit AI" + sub)
                }
                val uri = ctx.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v) ?: throw Exception("no place")
                ctx.contentResolver.openOutputStream(uri)?.use { it.write(text.toByteArray()) }
            } else {
                val dir = java.io.File(ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: throw Exception("no place"), sub.trimStart('/'))
                dir.mkdirs(); java.io.File(dir, name).writeText(text)
            }
            true
        } catch (e: Exception) { false }

        private val EXT = mapOf("python" to "py", "py" to "py", "javascript" to "js", "js" to "js", "html" to "html", "css" to "css", "java" to "java",
            "kotlin" to "kt", "c" to "c", "cpp" to "cpp", "c++" to "cpp", "sql" to "sql", "excel" to "txt", "bash" to "sh", "shell" to "sh", "json" to "json", "php" to "php")
    }

    /** "HTML + JavaScript", "html5", "Node.js", "Python 3" … → html / javascript / python …; a page is known by its tags too */
    private fun normLang(raw: String, code: String): String {
        val l = raw.lowercase().trim()
        val looksHtml = Regex("<!doctype html|<html|<body|<head>|<script|<div|<h[1-6][ >]|<button|<input", RegexOption.IGNORE_CASE).containsMatchIn(code.take(4000))
        return when {
            l.contains("python") || l == "py" -> "python"
            l.contains("html") || l == "htm" || ((l.isBlank() || l == "text" || l == "code" || l.contains("web")) && looksHtml) -> "html"
            l.contains("javascript") || l == "js" || l.contains("node") || l == "jsx" -> if (looksHtml && code.trimStart().startsWith("<")) "html" else "javascript"
            l.contains("c++") || l == "cpp" -> "cpp"
            l.contains("kotlin") -> "kotlin"
            l.contains("java") -> "java"
            l.contains("sql") -> "sql"
            l.contains("excel") || l.contains("sheet") || l.contains("formula") -> "excel"
            l.contains("bash") || l.contains("shell") -> "bash"
            l.isBlank() || l == "text" -> if (looksHtml) "html" else "text"
            else -> l.take(20)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val lang = normLang(intent.getStringExtra("lang").orEmpty(), intent.getStringExtra("code").orEmpty())
        val data = JSONObject().put("lang", lang).put("title", intent.getStringExtra("title").orEmpty())
            .put("code", intent.getStringExtra("code").orEmpty()).put("explain", intent.getStringExtra("explain").orEmpty())
            .put("te", Store(this).lang == "te").put("fix", FIX_JS).put("model", intent.getStringExtra("modelId").orEmpty())
        if (!intent.getBooleanExtra("noSave", false)) ProgramPage.remember(this, data.optString("title"), lang, data.optString("code"), data.optString("explain"))   // 📂 My programs (Program tab)
        web = WebView(this)
        web.settings.apply {
            javaScriptEnabled = true
            blockNetworkLoads = true                 // the code can't reach the internet
            allowFileAccess = false; allowContentAccess = false
            domStorageEnabled = false; databaseEnabled = false
        }
        // the buttons ask the app by a link (habit-action:copy …); the app uses its OWN copy of the code. No JavaScript bridge:
        // the code that runs (in a sandboxed frame) can't reach the app at all.
        var code = intent.getStringExtra("code").orEmpty()
        var modelId = intent.getStringExtra("modelId").orEmpty()
        val store = Store(this)
        // 💬 one change asked in words → the server makes a new version → it runs again here
        fun askChange(ask: String) {
            Thread {
                val hdr = if (store.teamKey.isNotBlank()) mapOf("X-Admin-Key" to store.teamKey) else emptyMap()
                val r = try { Net.post(store, "/api/models/change", JSONObject().put("id", modelId).put("ask", ask).put("files", true), hdr, 240_000) } catch (e: Exception) { null }
                runOnUiThread {
                    if (r != null && r.ok && r.json.optString("html").isNotBlank()) {
                        // 📄 (20 Dec) "PDF చెయ్యి" on a document of the kit: the file goes to Downloads › Habit AI
                        r.json.optJSONObject("file")?.let { f -> Actions(this@CodeActivity) { _, _ -> }.downloadFile(f.optString("url"), f.optString("name", "Habit.pdf")) }
                        code = r.json.optString("html"); modelId = r.json.optString("id", modelId)
                        web.evaluateJavascript("onChanged(" + JSONObject().put("html", code).put("done", r.json.optString("done")).toString() + ")", null)
                    } else web.evaluateJavascript("onChangeFail(" + JSONObject.quote((r?.json?.optString("error")).orEmpty().ifBlank { if (data.optBoolean("te")) "ఇప్పుడు మార్చలేకపోయింది, మళ్ళీ ప్రయత్నించండి" else "Couldn't change it now; try again" }) + ")", null)
                }
            }.start()
        }
        web.webViewClient = object : android.webkit.WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, req: android.webkit.WebResourceRequest): Boolean {
                if (!req.isForMainFrame) return true
                when (req.url.toString().removePrefix("habit-action:")) {
                    "copy" -> {
                        (getSystemService(CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("code", code))
                        Toast.makeText(this@CodeActivity, if (data.optBoolean("te")) "కాపీ అయింది" else "Copied", Toast.LENGTH_SHORT).show()
                    }
                    "share" -> try { startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, code), "Share code")) } catch (e: Exception) { }
                    "save" -> saveFile(code, data.optString("title"), lang)
                    "app" -> MiniAppActivity.make(this@CodeActivity, data.optString("title"), lang, code)   // 📲 its own icon on the home screen
                    "close" -> finish()
                    else -> {
                        val u = req.url.toString().removePrefix("habit-action:")
                        if (u.startsWith("change:") && modelId.isNotBlank()) {
                            askChange(try { java.net.URLDecoder.decode(u.removePrefix("change:"), "UTF-8") } catch (e: Exception) { "" })
                        } else if (u.startsWith("fix:") && modelId.isNotBlank()) {
                            val err = try { java.net.URLDecoder.decode(u.removePrefix("fix:"), "UTF-8") } catch (e: Exception) { "" }
                            web.evaluateJavascript("onAsked(" + JSONObject.quote("🛠 " + err.take(200)) + ")", null)
                            askChange("Fix this error: " + err)
                        } else if (u.startsWith("fix:")) {
                            val err = try { java.net.URLDecoder.decode(u.removePrefix("fix:"), "UTF-8") } catch (e: Exception) { "" }
                            val te = data.optBoolean("te")
                            val msg = (if (te) "ఈ ప్రోగ్రామ్‌లో ఎర్రర్ వస్తోంది, సరిచేయి.\nఎర్రర్: " else "This program gives an error, please fix it.\nError: ") + err.take(1500) + "\n\n" + code.take(20000)
                            (getSystemService(CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("fix", msg))
                            Toast.makeText(this@CodeActivity, if (te) "కాపీ అయింది: ప్రోగ్రామ్ చాట్‌లో పేస్ట్ చేసి పంపండి, Habit సరిచేస్తుంది" else "Copied: paste it in the program chat and send; Habit will fix it", Toast.LENGTH_LONG).show()
                        }
                    }
                }
                return true
            }
        }
        web.loadDataWithBaseURL("https://code.habit.local/", page(data), "text/html", "utf-8", null)
        setContentView(web)
    }

    private fun saveFile(text: String, title: String, lang: String) {
        val ext = EXT[lang] ?: "txt"
        val name = (title.replace(Regex("[^\\p{L}\\p{N} _-]"), "").trim().replace(' ', '_').ifBlank { "habit-code" }).take(40) + "." + ext
        val te = Store(this).lang == "te"
        if (saveTo(this, name, text)) Toast.makeText(this, (if (te) "సేవ్ అయింది: Downloads › Habit AI › " else "Saved: Downloads › Habit AI › ") + name +
            (if (ext == "html") (if (te) "\nదాన్ని నొక్కితే Chrome లో తెరుచుకుంటుంది" else "\nTap it to open in Chrome") else ""), Toast.LENGTH_LONG).show()
        else Toast.makeText(this, if (te) "సేవ్ కాలేదు" else "Couldn't save", Toast.LENGTH_SHORT).show()
    }

    override fun onDestroy() { try { web.destroy() } catch (e: Exception) { }; super.onDestroy() }

    private fun page(d: JSONObject): String = """<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--navy:#0f2a4d;--gold:#d9a521;--ink:#16213a;--sub:#5b6680;--line:#e3e7f0}
body{margin:0;font-family:system-ui,"Noto Sans Telugu",sans-serif;background:#f5f6fa;color:var(--ink)}
header{background:var(--navy);color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px}
header h1{font-size:18px;margin:0;flex:1}header button{background:none;border:0;color:#fff;font-size:22px}
.box{margin:12px;background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.ex{padding:12px 14px;font-size:15px;line-height:1.5;white-space:pre-wrap}
.lang{font-size:12px;font-weight:700;color:var(--sub);padding:8px 14px 0;text-transform:uppercase}
pre{margin:0;padding:12px 14px;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;overflow:auto;background:#0b1220;color:#e6edf6;white-space:pre}
.bar{display:flex;gap:8px;padding:10px 12px;flex-wrap:wrap}
.bar button{flex:1;min-width:90px;padding:11px;border-radius:10px;border:1px solid var(--line);background:#fff;font-weight:700;font-size:14px}
.bar .run{background:var(--gold);border-color:var(--gold)}
.bar .app{background:var(--navy);border-color:var(--navy);color:#fff}
#out{margin:0 12px 12px;display:none}#out pre{background:#111;color:#b8f5c6;min-height:40px}#out.err pre{color:#ffb4b4}
iframe{width:100%;height:320px;border:0;background:#fff}
textarea{box-sizing:border-box;width:calc(100% - 28px);margin:6px 14px 12px;font:14px/1.4 ui-monospace,Menlo,monospace;border:1px solid var(--line);border-radius:8px;padding:8px}
.note{font-size:12.5px;color:var(--sub);padding:0 14px 12px}
.how{margin:0 14px 12px;border:1px solid var(--line);border-radius:10px;padding:8px 10px;background:#fbfcff}.how summary{font-weight:700;font-size:14px}
.how ol{margin:8px 0 2px;padding-left:20px;font-size:14px;line-height:1.5}.how li{margin-bottom:5px}
body.runmode{padding-bottom:64px}body.runmode.chat iframe{height:calc(100vh - 52px - 64px - 58px)}
#chat{display:none;position:fixed;left:0;right:0;bottom:62px;background:#f4f6fb;border-top:1px solid var(--line);padding:8px 10px;z-index:5}
body.chat #chat{display:block}#chat .in{display:flex;gap:8px}#chat input{flex:1;border:1.5px solid var(--line);border-radius:22px;padding:10px 14px;font:inherit;font-size:14px;background:#fff;outline:none}
#chat .send{border:0;border-radius:50%;width:42px;height:42px;background:#1d4ed8;color:#fff;font-size:18px}
#msgs{max-height:34vh;overflow:auto;display:none;flex-direction:column;gap:6px;margin-bottom:8px}#msgs.on{display:flex}
.mb{max-width:86%;padding:8px 12px;border-radius:14px;font-size:13.5px;line-height:1.4}.mb.me{align-self:flex-end;background:#1d4ed8;color:#fff}.mb.h{align-self:flex-start;background:#fff;border:1px solid var(--line)}
body.runmode #frameBox{display:block!important;margin:0;border:0;border-radius:0}
body.runmode iframe{height:calc(100vh - 52px - 64px)}body.runmode header{padding:10px 14px}
#dock{display:none;position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid var(--line);padding:8px 6px;gap:4px;z-index:5}
body.runmode #dock{display:flex}#dock button{flex:1;border:0;background:none;font-size:12px;font-weight:700;color:var(--ink);display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 0}
#dock button b{font-size:19px;font-weight:400}body.runmode .codepart{display:none}body.runmode.showcode .codepart{display:block}
#errLine{display:none;position:fixed;left:8px;right:8px;bottom:70px;z-index:6;box-shadow:0 6px 18px rgba(0,0,0,.18);padding:10px 12px;border-radius:10px;background:#fdeaea;color:#a32121;font-size:13px}
#fixB{display:none;margin:8px 0 0;width:100%;padding:11px;border-radius:10px;border:0;background:#c0392b;color:#fff;font-weight:700;font-size:14px}
</style></head><body>
<header><h1 id="t"></h1><button onclick="go('close')">✕</button></header>
<div class="box" id="frameTop"></div>
<div id="errLine"></div>
<div class="box codepart" id="exBox"><div class="ex" id="ex"></div></div>
<div class="box codepart"><div class="lang" id="lg"></div><pre id="code"></pre>
<div class="bar"><button onclick="go('copy')" id="b1"></button><button onclick="go('share')" id="b2"></button><button onclick="go('save')" id="b3"></button><button class="run" id="run" onclick="run()"></button></div>
<div class="bar" id="appBar" style="display:none;padding-top:0"><button class="app" onclick="go('app')" id="b4"></button></div>
<div class="note" id="note"></div><details class="how"><summary id="howT"></summary><ol id="how"></ol></details></div>
<div class="box" id="inBox" style="display:none"><div class="lang" id="inL"></div><textarea id="inp" rows="3"></textarea></div>
<div id="out" class="codepart"><pre id="o"></pre><button id="fixB" onclick="fixIt()"></button></div><div class="box" id="frameBox" style="display:none"><iframe id="f" sandbox="allow-scripts allow-forms allow-modals"></iframe></div>
<div id="chat"><div id="msgs"></div><div class="in"><input id="ask" enterkeyhint="send"><button class="send" onclick="sendAsk()">➤</button></div></div>
<div id="dock"><button onclick="go('save')"><b>💾</b><span id="d1"></span></button><button onclick="go('app')"><b>📲</b><span id="d2"></span></button><button onclick="go('share')"><b>📤</b><span id="d3"></span></button><button onclick="run()"><b>🔄</b><span id="d4"></span></button><button onclick="toggleCode()"><b>&lt;/&gt;</b><span id="d5"></span></button></div>
<script>
const D=${d.toString().replace("</", "<\\/")}; let C=D.code; const go=a=>{location.href="habit-action:"+a;}; const te=D.te; const L=(D.lang||"").toLowerCase();
const T=(e,t)=>te?t:e;
document.getElementById("t").textContent="💻 "+(D.title||T("Code","కోడ్"));
document.getElementById("ex").textContent=D.explain||""; if(!D.explain) document.getElementById("exBox").style.display="none";
document.getElementById("lg").textContent=L||"code"; document.getElementById("code").textContent=C;
document.getElementById("b1").textContent="📋 "+T("Copy","కాపీ"); document.getElementById("b2").textContent="📤 "+T("Share","షేర్");
document.getElementById("b3").textContent="💾 "+T("Save","సేవ్");
const canRun=/^(javascript|js|html)$/.test(L);
const r=document.getElementById("run"); r.textContent="▶ "+T("Run","రన్ చేయి"); if(!canRun) r.style.display="none";
if(canRun){ document.getElementById("appBar").style.display="flex"; document.getElementById("b4").textContent="📲 "+T("Make it an app (icon on your home screen)","యాప్‌గా చేయి (హోమ్ స్క్రీన్‌పై ఐకాన్)"); }
// a program that asks questions (prompt / readline): its answers are typed here first, one per line
const asks=/prompt\s*\(|readline|rl\.question|process\.stdin/.test(C);
if(canRun && L!=="html" && asks){ document.getElementById("inBox").style.display="block";
  document.getElementById("inL").textContent=T("Answers for its questions (one per line), then ▶ Run","దాని ప్రశ్నలకు జవాబులు (ఒక్కో లైన్‌లో ఒకటి), తర్వాత ▶ రన్"); }
document.getElementById("note").textContent=canRun?T("Runs safely on this phone: no internet, no files.","ఈ ఫోన్‌లో సురక్షితంగా నడుస్తుంది: ఇంటర్నెట్, ఫైల్స్ ఉండవు.")
 :T("This "+(L||"code")+" can't run inside Habit: follow the steps below ↓","ఈ "+(L||"కోడ్")+" Habit లోపల నడవదు: కింది దశలు చూడండి ↓");
// 🪜 how to run it, step by step, for someone who has never done it (install → open → paste → run → errors → updates)
const HOW={
 html:[T("Press ▶ Run above: the page opens below, right here on the phone.","పైన ▶ రన్ నొక్కండి: పేజీ ఇక్కడే కింద తెరుచుకుంటుంది."),
  T("Want it like an app? Press 📲 Make it an app: an icon comes on your home screen.","యాప్‌లా కావాలా? 📲 యాప్‌గా చేయి నొక్కండి: హోమ్ స్క్రీన్‌పై ఐకాన్ వస్తుంది."),
  T("On a computer: press 💾 Save, then open the file (Downloads › Habit AI) in Chrome.","కంప్యూటర్‌లో: 💾 సేవ్ నొక్కి, ఆ ఫైల్‌ను (Downloads › Habit AI) Chrome లో తెరవండి."),
  T("If it shows a red error or doesn't work: press 🛠 Ask Habit to fix, open the program chat, paste and send.","ఎర్ర ఎర్రర్ వస్తే లేదా పని చేయకపోతే: 🛠 Habit తో సరిచేయించు నొక్కి, ప్రోగ్రామ్ చాట్‌లో పేస్ట్ చేసి పంపండి.")],
 python:[T("Install the free app “Pydroid 3” from the Play Store (one time).","Play Store నుంచి ఉచిత యాప్ “Pydroid 3” ఇన్‌స్టాల్ చేయండి (ఒక్కసారే)."),
  T("Open Pydroid 3 once and wait until it finishes setting up.","Pydroid 3 ఒకసారి తెరిచి, సెటప్ పూర్తయ్యే వరకు ఆగండి."),
  T("Come back here and press 📋 Copy.","ఇక్కడికి వచ్చి 📋 కాపీ నొక్కండి."),
  T("In Pydroid: long-press the empty page → Paste.","Pydroid లో: ఖాళీ పేజీపై నొక్కి పట్టుకుని → Paste."),
  T("Press the yellow ▶ button (bottom right). The answer shows on the next screen.","పసుపు ▶ బటన్ నొక్కండి (కింద కుడివైపు). జవాబు తర్వాతి స్క్రీన్‌లో వస్తుంది."),
  T("“No module named …”? In Pydroid: ☰ menu → Pip → type that name → Install, then ▶ again.","“No module named …” వస్తే: Pydroid లో ☰ మెనూ → Pip → ఆ పేరు టైప్ చేసి → Install, తర్వాత మళ్ళీ ▶."),
  T("Any other red error: long-press it → Copy, then tell Habit in the program chat: “fix this error” and paste.","వేరే ఎర్ర ఎర్రర్ వస్తే: దానిపై నొక్కి పట్టుకుని Copy చేసి, ప్రోగ్రామ్ చాట్‌లో “ఈ ఎర్రర్ సరిచేయి” అని పేస్ట్ చేసి పంపండి."),
  T("If the Play Store says Pydroid has an update, press Update: new versions fix problems.","Play Store లో Pydroid కి అప్‌డేట్ ఉంటే Update నొక్కండి: కొత్త వెర్షన్లు సమస్యలు సరిచేస్తాయి.")],
 cpp:[T("Install the free app “Cxxdroid” from the Play Store, open it once.","Play Store నుంచి ఉచిత “Cxxdroid” ఇన్‌స్టాల్ చేసి ఒకసారి తెరవండి."),
  T("Press 📋 Copy here, paste it in Cxxdroid, press ▶.","ఇక్కడ 📋 కాపీ నొక్కి, Cxxdroid లో పేస్ట్ చేసి ▶ నొక్కండి."),
  T("A red error: copy it and tell Habit “fix this error” in the program chat.","ఎర్ర ఎర్రర్ వస్తే: కాపీ చేసి ప్రోగ్రామ్ చాట్‌లో “ఈ ఎర్రర్ సరిచేయి” అని పంపండి.")],
 excel:[T("Open Excel or Google Sheets.","Excel లేదా Google Sheets తెరవండి."),
  T("Press 📋 Copy here.","ఇక్కడ 📋 కాపీ నొక్కండి."),
  T("Tap an empty cell, paste, press Enter.","ఒక ఖాళీ సెల్ నొక్కి, పేస్ట్ చేసి, Enter నొక్కండి."),
  T("#NAME? or #VALUE!: check the column letters match your sheet, or tell Habit what your columns are.","#NAME? లేదా #VALUE! వస్తే: కాలమ్ అక్షరాలు మీ షీట్‌తో సరిపోతున్నాయో చూడండి, లేదా మీ కాలమ్స్ ఏంటో Habit కి చెప్పండి.")],
 other:[T("Press 📋 Copy here.","ఇక్కడ 📋 కాపీ నొక్కండి."),
  T("In Chrome open onecompiler.com, choose the language ("+(L||"code")+").","Chrome లో onecompiler.com తెరిచి, భాష ("+(L||"code")+") ఎంచుకోండి."),
  T("Delete the sample there, paste yours, press Run.","అక్కడి నమూనా తీసేసి, మీది పేస్ట్ చేసి, Run నొక్కండి."),
  T("A red error: copy it and tell Habit “fix this error” in the program chat.","ఎర్ర ఎర్రర్ వస్తే: కాపీ చేసి ప్రోగ్రామ్ చాట్‌లో “ఈ ఎర్రర్ సరిచేయి” అని పంపండి.")]};
HOW.javascript=HOW.html; HOW.js=HOW.html; HOW.c=HOW.cpp;
(function(){ const steps=HOW[L]||HOW.other; document.getElementById("howT").textContent="🪜 "+T("How to run it, step by step","ఎలా నడపాలి, దశలవారీగా");
  const ol=document.getElementById("how"); steps.forEach(x=>{const li=document.createElement("li");li.textContent=x;ol.appendChild(li);});
  if(!canRun) document.querySelector(".how").open=true;
  document.getElementById("fixB").textContent="🛠 "+T("Ask Habit to fix","Habit తో సరిచేయించు"); })();
// (14 Dec, the owner: "why show all the code? keep it in the background; the app must open and run") — a web page
// opens running, full screen; the code, copy and the steps stay behind </> Code
// 💬 (14 Dec, the owner: "a chat box under the model, to keep changing it") — say what to change; Habit makes a new version
const msgs=()=>document.getElementById("msgs");
function bubble(t,me){const m=msgs();m.classList.add("on");const b=document.createElement("div");b.className="mb "+(me?"me":"h");b.textContent=t;m.appendChild(b);m.scrollTop=m.scrollHeight;return b;}
let waitB=null;
function onAsked(t){bubble(t,true);waitB=bubble(T("⏳ Habit is changing it…","⏳ Habit మారుస్తోంది…"),false);}
function sendAsk(){const i=document.getElementById("ask");const t=(i.value||"").trim();if(!t||waitB)return;i.value="";onAsked(t);go("change:"+encodeURIComponent(t));}
function onChanged(j){if(waitB){waitB.textContent="✅ "+(j.done||T("Changed","మార్చింది"));waitB=null;}C=j.html;document.getElementById("code").textContent=C;run();}
function onChangeFail(t){if(waitB){waitB.textContent="⚠️ "+t;waitB=null;}}
function toggleCode(){ document.body.classList.toggle("showcode"); if(document.body.classList.contains("showcode")) setTimeout(()=>document.getElementById("exBox").scrollIntoView({behavior:"smooth"}),50); }
if(L==="html"){ document.body.classList.add("runmode");
  const ft=document.getElementById("frameTop"); ft.replaceWith(document.getElementById("frameBox"));
  [["d1","Save","సేవ్"],["d2","App icon","యాప్ ఐకాన్"],["d3","Share","షేర్"],["d4","Restart","మళ్ళీ"],["d5","Code","కోడ్"]].forEach(x=>document.getElementById(x[0]).textContent=T(x[1],x[2]));
  if(D.model){ document.body.classList.add("chat"); const i=document.getElementById("ask"); i.placeholder=T("💬 Say what to change… (e.g. make the button green)","💬 ఏం మార్చాలో చెప్పండి… (ఉదా: బటన్ ఆకుపచ్చగా చేయి)"); i.addEventListener("keydown",e=>{if(e.key==="Enter")sendAsk();}); }
  setTimeout(run,30); }
function fixIt(){ const t=document.getElementById("o").textContent||""; go("fix:"+encodeURIComponent(t.slice(0,1500))); }
function run(){
  const out=document.getElementById("out"),o=document.getElementById("o"),fb=document.getElementById("frameBox"),f=document.getElementById("f");
  o.textContent=""; out.className=""; out.style.display="block"; document.getElementById("fixB").style.display="none";
  if(L==="html"){ fb.style.display="block"; document.getElementById("errLine").style.display="none"; out.style.display="none";
    // the page's own errors come back here (a red line + 🛠 fix), and unreadable text is made readable
    const pre="<script>window.onerror=function(m,s,l){parent.postMessage({k:'err',t:'Error: '+m+(l?' (line '+l+')':'')},'*')};<\/script>";
    const fixTag="<script>"+(D.fix||"")+"<\/script>";
    let h=C; const hi=h.search(/<head[^>]*>/i);
    h = hi>=0 ? h.replace(/<head[^>]*>/i, m=>m+pre) : pre+h;
    const bi=h.toLowerCase().lastIndexOf("</body>"); h = bi>=0 ? h.slice(0,bi)+fixTag+h.slice(bi) : h+fixTag;
    f.srcdoc=h; return; }
  fb.style.display="none";
  const ins=JSON.stringify((document.getElementById("inp").value||"").split("\n")).replace(/</g,"\\u003c");
  // alert / confirm / prompt and a small readline + process work on the phone too; what the program draws on the page is shown below
  const shim="let IN_i=0;const IN_a="+ins+";const IN_next=()=>IN_i<IN_a.length?IN_a[IN_i++]:'';"+
    "window.alert=m=>send('log',['🔔 '+m]);window.confirm=m=>{send('log',['❓ '+m+' → OK']);return true;};"+
    "window.prompt=(m,d)=>{let v=IN_next();if(v===''&&d!=null)v=String(d);send('log',['⌨️ '+(m||'')+' '+v]);return v;};"+
    "var process={argv:[],env:{},exit:()=>{},stdout:{write:x=>send('log',[String(x)])},stdin:{on:()=>{}}};"+
    "var require=n=>{if(n==='readline'||n==='node:readline')return{createInterface:()=>{const h={};const rl={"+
      "question:(q,cb)=>{const v=IN_next();send('log',[q+v]);setTimeout(()=>cb(v),0);},"+
      "on:(e,cb)=>{h[e]=cb;if(e==='line')setTimeout(()=>{while(IN_i<IN_a.length)cb(IN_a[IN_i++]);if(h.close){const c=h.close;h.close=null;c();}},0);return rl;},"+
      "close:()=>{if(h.close){const c=h.close;h.close=null;c();}},prompt:()=>{},setPrompt:()=>{}};return rl;}};"+
      "throw new Error(T0+n);};";
  const T0=JSON.stringify(T("This runs on the phone like a web page; this part needs a computer with Node.js: ","ఇది ఫోన్‌లో వెబ్ పేజీలా నడుస్తుంది; ఈ భాగానికి Node.js ఉన్న కంప్యూటర్ కావాలి: "));
  const wrap="<body><script>const T0="+T0+";const send=(k,a)=>parent.postMessage({k,t:a.map(x=>{try{return typeof x==='object'?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(' ')},'*');"+
    "console.log=(...a)=>send('log',a);console.info=console.log;console.error=(...a)=>send('err',a);console.warn=(...a)=>send('log',a);"+
    "window.onerror=(m,s,l)=>{send('err',['Error: '+m+(l?' (line '+(l-1)+')':'')]);};"+shim+"<\/script><script>\n"+C.replace(/<\/script/gi,"<\\/script")+"\n<\/script>"+
    "<script>const DOMN=()=>[...document.body.children].filter(e=>e.tagName!=='SCRIPT').length+(document.body.innerText||'').trim().length;"+
    "parent.postMessage({k:'end',n:DOMN()},'*');setTimeout(()=>parent.postMessage({k:'end',n:DOMN()},'*'),1500)<\/script></body>";
  f.srcdoc=wrap;
  setTimeout(()=>{ if(!o.textContent && fb.style.display==="none") o.textContent=T("(no output: use console.log to show something)","(ఏమీ రాలేదు: చూపించడానికి console.log వాడండి)"); },3000);
}
window.addEventListener("message",e=>{const o=document.getElementById("o"),out=document.getElementById("out");
  if(!e.data)return; if(e.data.k==="end"){ if(e.data.n>0) document.getElementById("frameBox").style.display="block"; return; } if(e.data.k==="err"){out.className="err";document.getElementById("fixB").style.display="block";
    if(L==="html"){const el=document.getElementById("errLine");el.style.display="block";el.textContent="⚠️ "+e.data.t+" — "+T("tap here: Habit fixes it","ఇక్కడ నొక్కండి: Habit సరిచేస్తుంది");el.onclick=()=>go("fix:"+encodeURIComponent(e.data.t.slice(0,1500)));return;}} o.textContent+=(o.textContent?"\n":"")+e.data.t;});
</script></body></html>"""
}
