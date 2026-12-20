package com.soulfriend.pet

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * 👨‍💻 The Programmer room (owner only): watch the team work, newest first, like watching a programmer at work:
 * code written (with what it does), tests, server updates (✅ or rolled back), the junior programmer's fixes with the exact
 * change, the workshop's lessons, your problem reports, the daily self-test and exam, and app problems from the diary.
 * It refreshes by itself every 30 seconds while open.
 */
class ProgrammerActivity : Activity() {
    private lateinit var web: WebView
    private val store by lazy { Store(this) }
    private val main = Handler(Looper.getMainLooper())
    private var open = false

    companion object {
        fun open(ctx: Context): Boolean = try {
            ctx.startActivity(Intent(ctx, ProgrammerActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)); true
        } catch (e: Exception) { false }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        web.settings.apply { javaScriptEnabled = true; blockNetworkLoads = true; allowFileAccess = false; allowContentAccess = false }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                val a = req.url.toString().removePrefix("habit-action:")
                when {
                    a == "close" -> finish()
                    a == "refresh" -> load()
                    a == "school" -> SchoolActivity.open(this@ProgrammerActivity)
                    // 📲 the test app (only our own GitHub downloads)
                    a.startsWith("open:") -> a.removePrefix("open:").takeIf { it.startsWith("https://github.com/kishorerevenue-svg/") }?.let {
                        try { startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(it))) } catch (e: Exception) { }
                    }
                    // ▶ build · 🚀 release · 🗑 drop (the self-build loop)
                    a.startsWith("sb:") -> a.split(":").let { p -> if (p.size == 3) step(p[2], p[1]) }
                }
                return true
            }
        }
        setContentView(web)
        web.loadDataWithBaseURL("https://dev.habit.local/", PAGE, "text/html", "utf-8", null)
    }

    override fun onResume() { super.onResume(); open = true; tick() }
    override fun onPause() { open = false; main.removeCallbacksAndMessages(null); super.onPause() }
    private fun tick() { load(); main.postDelayed({ if (open) tick() }, 30_000) }

    private fun load() = thread {
        val out = try {
            val c = URL(store.server + "/api/dev/feed?n=80").openConnection() as HttpURLConnection
            c.connectTimeout = 15_000; c.readTimeout = 30_000
            c.setRequestProperty("X-Admin-Key", store.teamKey)
            val ok = c.responseCode in 200..299
            val t = (if (ok) c.inputStream else c.errorStream)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: "{}"
            c.disconnect()
            if (ok) t else JSONObject().put("error", JSONObject(t).optString("error", "error")).toString()
        } catch (e: Exception) { JSONObject().put("error", "No connection to the Habit server").toString() }
        runOnUiThread { web.evaluateJavascript("show(" + JSONObject.quote(out) + "," + (store.lang == "te") + ")", null) }
    }

    private fun step(id: String, act: String) {
        val te = store.lang == "te"
        val ask = when (act) {
            "build" -> if (te) "ఈ ఫిక్స్‌తో టెస్ట్ యాప్ తయారు చేయాలా? (మీకు మాత్రమే, ఎవరికీ మారదు)" else "Build a test of this fix? (only for you; nothing changes for anyone)"
            "release" -> if (te) "అందరికీ విడుదల చేయాలా? టెస్ట్ యాప్‌లో ప్రయత్నించారా?" else "Release this fix to everyone? Did you try it in the test app?"
            "labrun" -> if (te) "ల్యాబ్ ఇప్పుడే ఒక రౌండ్ ఆలోచించాలా?" else "Run a Lab round now?"
            "labpause" -> if (te) "ల్యాబ్ ఆపాలా?" else "Pause the Lab?"
            "labresume" -> if (te) "ల్యాబ్ మళ్ళీ మొదలుపెట్టాలా?" else "Resume the Lab?"
            "labok" -> if (te) "ఈ లక్ష్యం సరైనదా? (తదుపరి ఆలోచనలో గుర్తుంటుంది)" else "Mark this goal ✅ right? (it remembers for its next thinking)"
            "labwrong" -> if (te) "ఈ లక్ష్యం తప్పా? (తదుపరి ఆలోచనలో గుర్తుంటుంది)" else "Mark this goal ❌ wrong? (it remembers for its next thinking)"
            "labmpause" -> if (te) "ఈ మిషన్ ఆపాలా?" else "Pause this mission?"
            "labmresume" -> if (te) "ఈ మిషన్ మళ్ళీ మొదలుపెట్టాలా?" else "Resume this mission?"
            "labmreplan" -> if (te) "ఈ మిషన్‌ను మళ్ళీ కొత్తగా ఆలోచించాలా? (చేసిన భాగాలు ఉంటాయి)" else "Think this mission through again? (parts already tried stay)"
            "labmdrop" -> if (te) "ఈ మిషన్ వద్దా?" else "Drop this mission?"
            else -> if (te) "ఈ ఫిక్స్ వద్దా?" else "Drop this fix?"
        }
        android.app.AlertDialog.Builder(this).setMessage(ask)
            .setPositiveButton(if (te) "అవును" else "Yes") { _, _ ->
                thread {
                    val r = Net.post(store, "/api/selfbuild/act", JSONObject().put("id", id).put("act", act), mapOf("X-Admin-Key" to store.teamKey), 20_000)
                    runOnUiThread {
                        android.widget.Toast.makeText(this, if (r.ok) (if (te) "సరే, మొదలైంది" else "OK, started") else r.error("Couldn't do it. Try again."), android.widget.Toast.LENGTH_LONG).show()
                        load()
                    }
                }
            }.setNegativeButton(if (te) "వద్దు" else "No", null).show()
    }

    override fun onDestroy() { main.removeCallbacksAndMessages(null); try { web.destroy() } catch (e: Exception) { }; super.onDestroy() }

    private val PAGE = """<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--navy:#0f2a4d;--gold:#d9a521;--ink:#e6edf6;--sub:#93a3bd;--line:#1f2b44;--bg:#0b1220;--card:#111a2e;--green:#22c55e}
body{margin:0;font-family:system-ui,"Noto Sans Telugu",sans-serif;background:var(--bg);color:var(--ink)}
header{background:var(--navy);padding:14px 16px;display:flex;align-items:center;gap:10px;position:sticky;top:0;z-index:2}
header h1{font-size:18px;margin:0;flex:1}header button{background:none;border:0;color:#fff;font-size:20px}
.top{padding:12px 14px;color:var(--sub);font-size:13px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.chip{background:var(--card);border:1px solid var(--line);border-radius:999px;padding:4px 10px;font-size:12.5px;color:var(--ink)}
.chip.on{background:var(--gold);color:#111;border-color:var(--gold)}
.day{padding:12px 16px 4px;font-weight:800;color:var(--gold);font-size:13px;letter-spacing:.5px}
.ev{display:flex;gap:10px;padding:10px 14px;border-left:2px solid var(--line);margin-left:22px;position:relative}
.ev .i{position:absolute;left:-15px;top:8px;width:26px;height:26px;border-radius:50%;background:var(--card);border:1px solid var(--line);display:flex;align-items:center;justify-content:center;font-size:14px}
.ev .b{margin-left:14px;flex:1}.ev .t{font-size:14.5px;line-height:1.4}.ev .m{color:var(--sub);font-size:12px;margin-top:2px}
.ev .d{color:#c3cfe2;font-size:13px;margin-top:5px;line-height:1.45}
pre{background:#060b14;border:1px solid var(--line);border-radius:8px;padding:8px;font:12px/1.45 ui-monospace,monospace;overflow:auto;white-space:pre;margin:6px 0 0;max-height:240px}
.add{color:#86efac}.del{color:#fca5a5}.err{padding:20px;color:#fca5a5}
.st{margin-top:6px;font-size:13px;color:var(--gold);font-weight:700}
.acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.acts a{padding:7px 12px;border-radius:999px;border:1px solid var(--line);color:var(--ink);text-decoration:none;font-size:13px;font-weight:700}
.acts a.go{background:var(--gold);color:#111;border-color:var(--gold)}
.wait{margin:12px 12px 4px;background:#14233f;border:2px solid var(--gold);border-radius:14px;padding:12px 14px}
.wait h2{margin:0 0 4px;font-size:16px;color:var(--gold)}.wait .none{color:var(--sub);font-size:13px}
.wc{border-top:1px solid var(--line);padding:10px 0 4px}.wc:first-of-type{border-top:0}
.wc .t{font-size:14.5px;font-weight:700;line-height:1.4}.wc .s{font-size:13px;color:var(--gold);font-weight:700;margin-top:4px}
.wc p{margin:6px 0 0;font-size:13.5px;line-height:1.5;color:#dbe4f2}.wc .adv{margin-top:6px;padding:6px 10px;border-radius:8px;font-size:13.5px;font-weight:700}
.adv.ok{background:#12351f;color:#86efac}.cv{margin-top:8px;padding:8px 10px;border:1px solid #3b5b8f;border-radius:10px;background:#0f1d36}.cv b{color:#93c5fd;font-size:13.5px}.cv .none{color:var(--sub)}.adv.no{background:#3b1414;color:#fca5a5}
</style></head><body>
<header><h1>👨‍💻 Programmer room</h1><button onclick="location.href='habit-action:school'">🏫</button><button onclick="location.href='habit-action:refresh'">⟳</button><button onclick="location.href='habit-action:close'">✕</button></header>
<div id="wait"></div><div class="top" id="top">⏳</div><div id="list"></div>
<script>
let F=null, te=false, filt="all";
const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const T=(e,t)=>te?t:e;
const KINDS=[["all",T("All","అన్నీ")],["code",T("Code","కోడ్")],["update",T("Updates","అప్‌డేట్లు")],["junior",T("Junior","జూనియర్")],["test",T("Tests","పరీక్షలు")],["learn",T("📘 Skills","📘 నైపుణ్యాలు")],["report",T("Your reports","మీ రిపోర్టులు")]];
const group=k=>({app:"code",fix:"code",server:"code",board:"code",update:"update",rollback:"update",junior:"junior",workshop:"junior",test:"test",exam:"test",diary:"test",learn:"learn",report:"report"}[k]||"all");
function show(json, isTe){
  te=isTe; F=JSON.parse(json);
  if(F.error){ document.getElementById("top").textContent=""; document.getElementById("list").innerHTML="<div class='err'>⚠️ "+esc(F.error)+"</div>"; return; }
  draw();
}
function pick(k){ filt=k; draw(); }
function diff(d){ return d.split("\n").map(l=>"<span class='"+(l[0]==="+"&&l[1]!=="+"?"add":l[0]==="-"&&l[1]!=="-"?"del":"")+"'>"+esc(l)+"</span>").join("\n"); }
function waitBox(){
  // 🧪 only what waits for the owner's tap, on top and apart from the long list (16 Dec)
  const W=F.waiting||[];
  let h="<div class='wait'><h2>🧪 "+T("Waiting for you","మీ కోసం వేచి ఉన్నవి")+" ("+W.length+")</h2>";
  if(!W.length) h+="<div class='none'>"+T("Nothing to try now. When a test app is ready it shows here.","ఇప్పుడు ప్రయత్నించాల్సింది ఏమీ లేదు. టెస్ట్ యాప్ రెడీ అయితే ఇక్కడ కనిపిస్తుంది.")+"</div>";
  for(const w of W){
    h+="<div class='wc'><div class='t'>"+esc(w.title)+"</div><div class='s'>"+esc(w.state)+"</div>"+
      (w.what?"<p>📝 "+esc(w.what)+"</p>":"")+(w.see?"<p>👀 "+esc(w.see)+"</p>":"")+
      (w.advice?"<div class='adv "+(w.advice==="release"?"ok":"no")+"'>🤖 "+(w.advice==="release"?T("Habit's check: release","Habit చెక్: రిలీజ్ చేయొచ్చు"):w.advice==="fix"?T("Habit's check: needs a fix first","Habit చెక్: ముందు సరిచేయాలి"):T("Habit's check: drop","Habit చెక్: వద్దు"))+(w.why?" — "+esc(w.why):"")+"</div>":"")+
      // 🔍 Claude's own verification, on its own (the owner and Claude decide together, 16 Dec)
      "<div class='cv'><b>🔍 "+T("Claude's verification","Claude వెరిఫికేషన్")+"</b>"+(w.claude&&w.claude.found?
        "<p>"+esc(w.claude.found)+"</p><div class='adv "+(w.claude.advice==="release"?"ok":"no")+"'>"+(w.claude.advice==="release"?"✅ "+T("Claude: go ahead, release","Claude సలహా: ముందుకు వెళ్ళొచ్చు, రిలీజ్ చేయండి"):w.claude.advice==="fix"?"🔁 "+T("Claude: the junior is redoing it","Claude సలహా: జూనియర్ మళ్ళీ సరిగ్గా చేస్తోంది, ఇది వద్దు"):"⛔ "+T("Claude: drop","Claude సలహా: వద్దు (Drop)"))+"</div>"
        :"<p class='none'>⏳ "+T("Not checked yet. Tell Claude: review","ఇంకా చూడలేదు. Claude కి “రివ్యూ” అని చెప్పండి")+"</p>")+"</div>"+
      (w.acts&&w.acts.length?"<div class='acts'>"+w.acts.map((a,i)=>"<a class='"+(i===0&&!/^🗑/.test(a.label)?"go":"")+"' href='habit-action:"+esc(a.act)+"'>"+esc(te?a.label:(a.en||a.label))+"</a>").join("")+"</div>":"")+"</div>";
  }
  document.getElementById("wait").innerHTML=h+"</div>";
}
function draw(){
  const now=new Date();
  waitBox();
  document.getElementById("top").innerHTML=KINDS.map(k=>"<span class='chip"+(filt===k[0]?" on":"")+"' onclick=\"pick('"+k[0]+"')\">"+esc(k[1])+"</span>").join("")+
    "<span style='flex:1'></span><span>"+T("Live code","ప్రస్తుత కోడ్")+": "+esc((F.version||"").split(" ")[0])+" · "+T("updated","తాజా")+" "+now.toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit"})+"</span>";
  let h="", day="";
  for(const e of F.items.filter(e=>filt==="all"||group(e.kind)===filt)){
    const d=new Date(e.at), dk=d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
    if(dk!==day){ day=dk; h+="<div class='day'>"+esc(dk)+"</div>"; }
    h+="<div class='ev'><div class='i'>"+esc(e.icon||"•")+"</div><div class='b'><div class='t'>"+esc(e.title)+"</div><div class='m'>"+d.toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit"})+(e.ref?" · "+esc(e.ref):"")+"</div>"+
      (e.state?"<div class='st'>"+esc(e.state)+"</div>":"")+
      (e.acts&&e.acts.length?"<div class='acts'>"+e.acts.map((a,i)=>"<a class='"+(i===0&&!/^🗑/.test(a.label)?"go":"")+"' href='habit-action:"+esc(a.act)+"'>"+esc(a.label)+"</a>").join("")+"</div>":"")+
      (e.detail?"<div class='d'>"+esc(e.detail)+"</div>":"")+(e.diff?"<pre>"+diff(e.diff)+"</pre>":"")+"</div></div>";
  }
  document.getElementById("list").innerHTML=h||"<div class='err' style='color:#93a3bd'>"+T("Nothing here yet.","ఇక్కడ ఇంకా ఏమీ లేదు.")+"</div>";
}
</script></body></html>"""
}
