package com.soulfriend.pet

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * 🏫 Habit Code School: Habit teaches programming step by step (Telugu / English). The course (lessons, tasks, automatic
 * checks) comes from the Habit server; the learner's code runs only on this phone, in a sandboxed frame with no internet
 * and no access to the app. "🙋 Ask the teacher" sends the code and its output to Habit's teacher for a hint.
 * Progress (finished lessons, the learner's code) stays on the phone.
 */
class SchoolActivity : Activity() {
    private lateinit var web: WebView
    private val store by lazy { Store(this) }
    private val prefs by lazy { getSharedPreferences("habit-school", MODE_PRIVATE) }

    companion object {
        fun open(ctx: Context): Boolean = try {
            ctx.startActivity(Intent(ctx, SchoolActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)); true
        } catch (e: Exception) { false }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        web.settings.apply {
            javaScriptEnabled = true
            blockNetworkLoads = true                  // the page and the learner's code can't reach the internet; the app fetches
            allowFileAccess = false; allowContentAccess = false
            domStorageEnabled = false; databaseEnabled = false
        }
        // the page asks the app by a link (habit-action:…); only the main page can (the code runs in a sandboxed frame)
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                if (!req.isForMainFrame) return true
                val u = Uri.parse(req.url.toString().replaceFirst("habit-action:", "habit-action://x/"))
                val d = try { JSONObject(u.getQueryParameter("d") ?: "{}") } catch (e: Exception) { JSONObject() }
                when (u.path?.trim('/')) {
                    "close" -> finish()
                    "done" -> { val s = done(); s.put(d.optString("id"), true); prefs.edit().putString("done", s.toString()).apply() }
                    "code" -> { val c = codes(); c.put(d.optString("id"), d.optString("code").take(20000)); prefs.edit().putString("code", c.toString()).apply() }
                    "help" -> askTeacher(d)
                }
                return true
            }
        }
        setContentView(web)
        web.loadDataWithBaseURL("https://school.habit.local/", shell(), "text/html", "utf-8", null)
        load()
    }

    private fun done() = try { JSONObject(prefs.getString("done", "{}") ?: "{}") } catch (e: Exception) { JSONObject() }
    private fun codes() = try { JSONObject(prefs.getString("code", "{}") ?: "{}") } catch (e: Exception) { JSONObject() }

    private fun http(path: String, body: JSONObject? = null): JSONObject {
        val c = URL(store.server + path).openConnection() as HttpURLConnection
        c.connectTimeout = 15_000; c.readTimeout = 70_000
        if (body != null) {
            c.requestMethod = "POST"; c.doOutput = true; c.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        }
        val ok = c.responseCode in 200..299
        val text = (if (ok) c.inputStream else c.errorStream)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: "{}"
        c.disconnect()
        return JSONObject(text).also { if (!ok) throw Exception(it.optString("error", "error")) }
    }

    /** The course comes from the server; when there's no internet, the last copy kept on the phone is used. */
    private fun load() = thread {
        val course = try { http("/api/school/track?id=js").also { prefs.edit().putString("course", it.toString()).apply() } }
            catch (e: Exception) { prefs.getString("course", null)?.let { JSONObject(it) } }
        val start = JSONObject().put("course", course ?: JSONObject.NULL).put("done", done()).put("code", codes()).put("te", store.lang == "te")
        runOnUiThread { web.evaluateJavascript("start(" + JSONObject.quote(start.toString()) + ")", null) }
    }

    private fun askTeacher(d: JSONObject) = thread {
        val ans = try {
            http("/api/school/help", JSONObject().put("track", "js").put("lesson", d.optString("id")).put("code", d.optString("code"))
                .put("output", d.optString("output")).put("error", d.optString("error")).put("question", d.optString("question"))
                .put("lang", if (store.lang == "te") "te" else "en")).optString("text")
        } catch (e: Exception) { "⚠️ " + (e.message ?: "The teacher couldn't answer now.") }
        runOnUiThread { web.evaluateJavascript("teacher(" + JSONObject.quote(ans) + ")", null) }
    }

    override fun onBackPressed() { web.evaluateJavascript("back()") { if (it == "false") super.onBackPressed() } }
    override fun onDestroy() { try { web.destroy() } catch (e: Exception) { }; super.onDestroy() }

    private fun shell(): String = """<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--navy:#0f2a4d;--gold:#d9a521;--ink:#16213a;--sub:#5b6680;--line:#e3e7f0;--green:#16a34a}
body{margin:0;font-family:system-ui,"Noto Sans Telugu",sans-serif;background:#f5f6fa;color:var(--ink)}
header{background:var(--navy);color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px;position:sticky;top:0;z-index:2}
header h1{font-size:18px;margin:0;flex:1}header button{background:none;border:0;color:#fff;font-size:22px}
.wrap{padding:12px}.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px}
.les{display:flex;align-items:center;gap:12px;padding:12px 14px;background:#fff;border:1px solid var(--line);border-radius:12px;margin-bottom:8px}
.les .n{width:32px;height:32px;border-radius:50%;background:#eef2fb;color:var(--navy);display:flex;align-items:center;justify-content:center;font-weight:800;flex:none}
.les.done .n{background:var(--green);color:#fff}.les.lock{opacity:.5}
.bar{height:10px;background:#e7ebf3;border-radius:6px;overflow:hidden;margin-top:8px}.bar i{display:block;height:100%;background:var(--green)}
h2{font-size:17px;margin:0 0 8px}p{line-height:1.55;margin:6px 0}
pre,textarea{font:13.5px/1.5 ui-monospace,Menlo,Consolas,monospace;border-radius:10px}
pre{background:#0b1220;color:#e6edf6;padding:12px;overflow:auto;margin:8px 0;white-space:pre}
textarea{width:100%;box-sizing:border-box;min-height:190px;padding:12px;border:1px solid #c9d2e3;background:#0b1220;color:#e6edf6}
.btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.btns button{flex:1;min-width:110px;padding:12px;border-radius:10px;border:1px solid var(--line);background:#fff;font-weight:700;font-size:14px}
.btns .go{background:var(--gold);border-color:var(--gold)}
.out{background:#111;color:#b8f5c6;padding:10px 12px;border-radius:10px;white-space:pre-wrap;font:13px/1.5 ui-monospace,monospace;min-height:24px}
.out.err{color:#ffb4b4}.ok{background:#ecfdf5;border-left:4px solid var(--green);padding:10px;border-radius:8px;margin-top:8px}
.no{background:#fff7ed;border-left:4px solid #f97316;padding:10px;border-radius:8px;margin-top:8px}
.tch{background:#eef4ff;border-left:4px solid #2563eb;padding:10px;border-radius:8px;margin-top:8px;white-space:pre-wrap}
iframe{display:none}
</style></head><body>
<header><h1 id="h">🏫 Habit Code School</h1><button onclick="act('close')">✕</button></header>
<div class="wrap" id="main"><p>⏳</p></div>
<iframe id="f" sandbox="allow-scripts"></iframe>
<script>
let S=null, te=false, cur=null, outLines=[], err="", busy=false;
const T=(en,tl)=>te?tl:en, X=a=>te&&a[1]?a[1]:a[0];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function act(a,d){ location.href="habit-action:"+a+(d?"?d="+encodeURIComponent(JSON.stringify(d)):""); }
function start(json){ S=JSON.parse(json); te=!!S.te; home(); }
function back(){ if(cur){ home(); return true; } return false; }
function home(){
  cur=null; const L=S.course?S.course.lessons:[]; const m=document.getElementById("main");
  if(!L.length){ m.innerHTML="<div class='card'>"+T("Couldn't load the course. Check the internet and open again.","కోర్సు రాలేదు. ఇంటర్నెట్ చూసి మళ్ళీ తెరవండి.")+"</div>"; return; }
  const n=L.filter(l=>S.done[l.id]).length;
  let h="<div class='card'><h2>💻 "+esc(X(S.course.title))+"</h2><p>"+T("Learn step by step. Write code, run it, and Habit checks it. Stuck? Ask the teacher.","అడుగడుగునా నేర్చుకోండి. కోడ్ రాసి, నడిపితే హ్యాబిట్ సరిచూస్తుంది. ఇరుక్కుపోతే టీచర్‌ని అడగండి.")+"</p>"+
    "<b>"+n+" / "+L.length+" "+T("lessons done","పాఠాలు పూర్తి")+"</b><div class='bar'><i style='width:"+Math.round(n*100/L.length)+"%'></i></div></div>";
  L.forEach((l,i)=>{ const open=i===0||S.done[L[i-1].id]||S.done[l.id];
    h+="<div class='les "+(S.done[l.id]?"done":open?"":"lock")+"' "+(open?"onclick='lesson("+i+")'":"")+"><div class='n'>"+(S.done[l.id]?"✓":(i+1))+"</div><div>"+esc(X(l.title))+(open?"":" 🔒")+"</div></div>"; });
  m.innerHTML=h; window.scrollTo(0,0);
}
function lesson(i){
  const l=S.course.lessons[i]; cur={l,i}; const code=S.code[l.id]||l.starter;
  document.getElementById("main").innerHTML=
   "<div class='card'><h2>"+(i+1)+". "+esc(X(l.title))+"</h2><p>"+esc(X(l.explain))+"</p><pre>"+esc(l.example)+"</pre>"+
   "<div class='btns'><button onclick='runEx()'>▶ "+T("Run the example","ఉదాహరణ నడపండి")+"</button></div><div class='out' id='exo' style='display:none'></div></div>"+
   "<div class='card'><h2>✍️ "+T("Your task","మీ పని")+"</h2><p>"+esc(X(l.task))+"</p><textarea id='ed' spellcheck='false' autocapitalize='off' autocorrect='off'>"+esc(code)+"</textarea>"+
   "<div class='btns'><button class='go' onclick='check()'>▶ "+T("Run & check","నడిపి సరిచూడు")+"</button><button onclick='ask()'>🙋 "+T("Ask the teacher","టీచర్‌ని అడుగు")+"</button></div>"+
   "<div class='out' id='o' style='display:none'></div><div id='res'></div><div id='tch'></div></div>";
  window.scrollTo(0,0);
}
function runCode(code, done){
  outLines=[]; err="";
  const f=document.getElementById("f");
  const w="<script>const s=(k,a)=>parent.postMessage({k,t:a.map(x=>{try{return typeof x==='object'?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(' ')},'*');"+
    "console.log=(...a)=>s('log',a);console.error=(...a)=>s('err',a);window.onerror=(m)=>{s('err',[String(m)]);};<\/script><script>\n"+code.replace(/<\/script/gi,"<\\/script")+"\n<\/script><script>parent.postMessage({k:'end'},'*')<\/script>";
  let fin=false; const end=()=>{ if(fin) return; fin=true; window.removeEventListener("message",on); done(); };
  const on=e=>{ if(!e.data) return; if(e.data.k==="end") return end(); if(e.data.k==="err") err=e.data.t; else outLines.push(e.data.t); };
  window.addEventListener("message",on); f.srcdoc=w; setTimeout(end,3000);
}
function show(id){ const o=document.getElementById(id); o.style.display="block"; o.className="out"+(err?" err":""); o.textContent=outLines.join("\n")+(err?(outLines.length?"\n":"")+"⚠️ "+err:"")||T("(nothing printed)","(ఏమీ ప్రింట్ కాలేదు)"); }
function runEx(){ runCode(cur.l.example, ()=>show("exo")); }
function check(){
  const l=cur.l, code=document.getElementById("ed").value; act("code",{id:l.id,code}); S.code[l.id]=code;
  runCode(code+"\n"+(l.check.add||""), ()=>{
    show("o"); const ex=l.check.expect, lines=outLines.map(x=>String(x).trim()).filter(x=>x!=="");
    const got=l.check.exactLines?lines:lines.slice(-ex.length);
    let ok=!err && (!l.check.exactLines||lines.length===ex.length) && got.length===ex.length && ex.every((r,k)=>new RegExp(r,l.check.caseSensitive?"":"i").test(got[k]||""));
    const r=document.getElementById("res");
    if(ok){ S.done[l.id]=true; act("done",{id:l.id}); const last=cur.i===S.course.lessons.length-1;
      r.innerHTML="<div class='ok'>✅ "+T("Correct! Well done.","సరైనది! చాలా బాగుంది.")+"</div><div class='btns'><button class='go' onclick='"+(last?"home()":"lesson("+(cur.i+1)+")")+"'>"+(last?T("🎉 Course finished!","🎉 కోర్సు పూర్తి!"):T("Next lesson →","తర్వాతి పాఠం →"))+"</button></div>"; }
    else r.innerHTML="<div class='no'>"+(err?T("There's an error in the code (see above).","కోడ్‌లో పొరపాటు ఉంది (పైన చూడండి).")
      :T("Not yet: the output isn't what the task asks. Look again, or ask the teacher.","ఇంకా కాలేదు: పని అడిగిన ఫలితం రాలేదు. మళ్ళీ చూడండి, లేదా టీచర్‌ని అడగండి."))+"</div>";
  });
}
function ask(){
  if(busy) return; const l=cur.l, code=document.getElementById("ed").value; busy=true;
  document.getElementById("tch").innerHTML="<div class='tch'>⏳ "+T("The teacher is looking at your code…","టీచర్ మీ కోడ్ చూస్తున్నారు…")+"</div>";
  runCode(code+"\n"+(l.check.add||""), ()=>act("help",{id:l.id,code,output:outLines.join("\n").slice(0,1500),error:err}));
}
function teacher(t){ busy=false; const d=document.getElementById("tch"); if(d) d.innerHTML="<div class='tch'>🧑‍🏫 "+esc(t)+"</div>"; }
</script></body></html>"""
}
