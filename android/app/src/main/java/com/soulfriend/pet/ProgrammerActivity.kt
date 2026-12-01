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
                when (req.url.toString().removePrefix("habit-action:")) {
                    "close" -> finish()
                    "refresh" -> load()
                    "school" -> SchoolActivity.open(this@ProgrammerActivity)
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
</style></head><body>
<header><h1>👨‍💻 Programmer room</h1><button onclick="location.href='habit-action:school'">🏫</button><button onclick="location.href='habit-action:refresh'">⟳</button><button onclick="location.href='habit-action:close'">✕</button></header>
<div class="top" id="top">⏳</div><div id="list"></div>
<script>
let F=null, te=false, filt="all";
const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const T=(e,t)=>te?t:e;
const KINDS=[["all",T("All","అన్నీ")],["code",T("Code","కోడ్")],["update",T("Updates","అప్‌డేట్లు")],["junior",T("Junior","జూనియర్")],["test",T("Tests","పరీక్షలు")],["report",T("Your reports","మీ రిపోర్టులు")]];
const group=k=>({app:"code",fix:"code",server:"code",board:"code",update:"update",rollback:"update",junior:"junior",workshop:"junior",test:"test",exam:"test",diary:"test",report:"report"}[k]||"all");
function show(json, isTe){
  te=isTe; F=JSON.parse(json);
  if(F.error){ document.getElementById("top").textContent=""; document.getElementById("list").innerHTML="<div class='err'>⚠️ "+esc(F.error)+"</div>"; return; }
  draw();
}
function pick(k){ filt=k; draw(); }
function diff(d){ return d.split("\n").map(l=>"<span class='"+(l[0]==="+"&&l[1]!=="+"?"add":l[0]==="-"&&l[1]!=="-"?"del":"")+"'>"+esc(l)+"</span>").join("\n"); }
function draw(){
  const now=new Date();
  document.getElementById("top").innerHTML=KINDS.map(k=>"<span class='chip"+(filt===k[0]?" on":"")+"' onclick=\"pick('"+k[0]+"')\">"+esc(k[1])+"</span>").join("")+
    "<span style='flex:1'></span><span>"+T("Live code","ప్రస్తుత కోడ్")+": "+esc((F.version||"").split(" ")[0])+" · "+T("updated","తాజా")+" "+now.toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit"})+"</span>";
  let h="", day="";
  for(const e of F.items.filter(e=>filt==="all"||group(e.kind)===filt)){
    const d=new Date(e.at), dk=d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
    if(dk!==day){ day=dk; h+="<div class='day'>"+esc(dk)+"</div>"; }
    h+="<div class='ev'><div class='i'>"+esc(e.icon||"•")+"</div><div class='b'><div class='t'>"+esc(e.title)+"</div><div class='m'>"+d.toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit"})+(e.ref?" · "+esc(e.ref):"")+"</div>"+
      (e.detail?"<div class='d'>"+esc(e.detail)+"</div>":"")+(e.diff?"<pre>"+diff(e.diff)+"</pre>":"")+"</div></div>";
  }
  document.getElementById("list").innerHTML=h||"<div class='err' style='color:#93a3bd'>"+T("Nothing here yet.","ఇక్కడ ఇంకా ఏమీ లేదు.")+"</div>";
}
</script></body></html>"""
}
