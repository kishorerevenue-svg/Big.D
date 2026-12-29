// ▶️ HABIT'S OWN YOUTUBE CHANNEL (15 Dec, the owner: "do YouTube too — public; if I don't like one I'll delete it").
// The same evening Reel that goes to Instagram goes up as a YouTube Short (vertical, under 60 s, #Shorts), public.
// Google sign-in once: the owner opens a link (made by Claude, id "yt-connect-link"), picks Habit's channel and allows;
// the server keeps only the refresh key (DATA_DIR/yt.json). Needs YT_CLIENT_ID + YT_CLIENT_SECRET (Google Cloud, steps on
// the Team Board). Since 2 Nov 2026 YouTube no longer locks uploads from unverified API projects to private.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

module.exports = function makeYtUpload({ DATA_DIR, baseUrl }) {
  const F = path.join(DATA_DIR, "yt.json");
  let st = { refresh: "", channel: "", title: "", uploads: [], lastErr: "", states: {} };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F, JSON.stringify(st, null, 1)); } catch (e) { } };
  const id = () => process.env.YT_CLIENT_ID || "", secret = () => process.env.YT_CLIENT_SECRET || "";
  const redirect = () => (baseUrl || "https://bigdai.tech") + "/api/yt/callback";
  // (26 Dec, the owner: "a separate channel for each — news, facts, Gita…") one sign-in per channel; "news" (Vennela
  // News, the first one) keeps living in st itself, the others in st.accounts[key]
  const A = k => (!k || k === "news") ? st : ((st.accounts = st.accounts || {})[k] = st.accounts[k] || { refresh: "", channel: "", title: "", lastErr: "" });
  // (29 Dec) + youtube: making a bad Short private (videos.update) needs it — upload/readonly alone gave "insufficient scopes"
  const SCOPES = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube";
  const LINK_LIFE = 24 * 3600e3;   // (29 Dec) the owner sees the link in a phone message, often hours later

  /** A one-time sign-in link (good for 24 hours). */
  const stT = v => typeof v === "number" ? v : (v && v.t) || 0;
  function connectLink(key = "news") {
    if (!id() || !secret()) return "YT_CLIENT_ID / YT_CLIENT_SECRET aren't set yet (the owner's steps are on the Team Board).";
    const s = crypto.randomBytes(16).toString("hex");
    st.states = Object.fromEntries(Object.entries(st.states || {}).filter(([, v]) => Date.now() - stT(v) < LINK_LIFE)); st.states[s] = { t: Date.now(), key: String(key || "news") }; save();
    return "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: id(), redirect_uri: redirect(), response_type: "code",
      scope: SCOPES, access_type: "offline", prompt: "consent select_account", state: s, include_granted_scopes: "true" });
  }
  /** Google sends the person back here after "Allow". */
  async function callback(q) {
    const s = q.get("state") || "", code = q.get("code") || "";
    if (!st.states || !st.states[s] || Date.now() - stT(st.states[s]) > LINK_LIFE) return { ok: false, msg: "This link is old. Ask Claude for a new one." };
    const key = (typeof st.states[s] === "object" && st.states[s].key) || "news", a = A(key);
    delete st.states[s]; save();
    if (!code) return { ok: false, msg: "Google didn't give permission (" + (q.get("error") || "cancelled") + ")." };
    const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ code, client_id: id(), client_secret: secret(), redirect_uri: redirect(), grant_type: "authorization_code" }), signal: AbortSignal.timeout(30e3) });
    const j = await r.json().catch(() => ({}));
    if (!j.refresh_token) return { ok: false, msg: "Google didn't give a long-term key (" + (j.error_description || j.error || r.status) + "). Try the link again." };
    a.refresh = j.refresh_token; a.lastErr = ""; a.title = ""; delete access[key]; save();
    try { const ch = await api("GET", "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", null, key); const c = (ch.items || [])[0]; if (c) { a.channel = c.id; a.title = c.snippet.title; save(); } } catch (e) { }
    return { ok: true, msg: "✅ Habit's YouTube is connected" + (a.title ? ": " + a.title : "") + " (" + key + "). Habit's Shorts for this channel start by themselves." };
  }
  const access = {};
  async function token(key = "news") {
    const a = A(key), c = access[key];
    if (c && c.token && Date.now() < c.until - 60e3) return c.token;
    if (!a.refresh) throw new Error("YouTube channel '" + key + "' isn't connected yet");
    const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ refresh_token: a.refresh, client_id: id(), client_secret: secret(), grant_type: "refresh_token" }), signal: AbortSignal.timeout(30e3) });
    const j = await r.json().catch(() => ({}));
    if (!j.access_token) {
      if (j.error === "invalid_grant") { a.refresh = ""; save(); throw new Error("Google's key for '" + key + "' expired or was removed — the owner needs to sign in again"); }
      throw new Error("Google sign-in: " + (j.error_description || j.error || r.status));
    }
    access[key] = { token: j.access_token, until: Date.now() + (j.expires_in || 3600) * 1000 };
    return j.access_token;
  }
  async function api(method, url, body, key = "news") {
    const r = await fetch(url, { method, headers: { Authorization: "Bearer " + await token(key), "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60e3) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || ("HTTP " + r.status));
    return j;
  }
  /** Uploads one Short (public). */
  async function upload(file, { title, description, tags }, key = "news") {
    const size = fs.statSync(file).size;
    const meta = { snippet: { title: String(title || "Habit AI").slice(0, 95), description: String(description || "").slice(0, 4900), tags: (tags || []).slice(0, 25), categoryId: "28", defaultLanguage: "te", defaultAudioLanguage: "te" },
      status: { privacyStatus: "public", selfDeclaredMadeForKids: false, containsSyntheticMedia: true, embeddable: true } };
    const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", { method: "POST",
      headers: { Authorization: "Bearer " + await token(key), "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": String(size) },
      body: JSON.stringify(meta), signal: AbortSignal.timeout(60e3) });
    if (!start.ok) { const j = await start.json().catch(() => ({})); throw new Error((j.error && j.error.message) || ("upload start HTTP " + start.status)); }
    const loc = start.headers.get("location"); if (!loc) throw new Error("YouTube gave no upload address");
    const put = await fetch(loc, { method: "PUT", headers: { "Content-Type": "video/mp4", "Content-Length": String(size) }, body: fs.readFileSync(file), signal: AbortSignal.timeout(10 * 60e3) });
    const v = await put.json().catch(() => ({}));
    if (!put.ok || !v.id) throw new Error((v.error && v.error.message) || ("upload HTTP " + put.status));
    const link = "https://youtube.com/shorts/" + v.id;
    st.uploads.unshift({ at: new Date().toISOString(), id: v.id, title: meta.snippet.title, link, key, privacy: (v.status && v.status.privacyStatus) || "public", desc: meta.snippet.description.slice(0, 1500) });
    st.uploads = st.uploads.slice(0, 300); st.lastErr = ""; save();
    console.log("YouTube (" + key + "): uploaded a Short “" + meta.snippet.title + "” " + link);
    return { id: v.id, link, privacy: (v.status && v.status.privacyStatus) || "" };
  }
  /** 📈 views / likes / comments of the recent Shorts (shown in the status, fed into what works). */
  async function stats() {
    if (!st.refresh || !st.uploads.length) return;
    const keys = [...new Set(st.uploads.slice(0, 120).map(u => u.key || "news"))];
    for (const key of keys) {
      if (!A(key).refresh) continue;
      const ids = st.uploads.filter(u => (u.key || "news") === key).slice(0, 40).map(u => u.id).join(",");
      try {
        const j = await api("GET", "https://www.googleapis.com/youtube/v3/videos?part=statistics,status&id=" + ids, null, key);
        for (const it of j.items || []) { const u = st.uploads.find(x => x.id === it.id); if (u) { u.stats = it.statistics; u.privacy = it.status && it.status.privacyStatus; } }
        save();
      } catch (e) { }
      try {   // 👥 the channel itself: subscribers, all views, videos
        const c = ((await api("GET", "https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true", null, key)).items || [])[0];
        if (c && c.statistics) { A(key).chStats = { subs: Number(c.statistics.subscriberCount || 0), hidden: !!c.statistics.hiddenSubscriberCount, views: Number(c.statistics.viewCount || 0), videos: Number(c.statistics.videoCount || 0), at: new Date().toISOString() }; save(); }
      } catch (e) { }
    }
  }
  setInterval(() => stats().catch(() => {}), 3 * 3600e3).unref();
  setTimeout(() => stats().catch(() => {}), 60e3).unref();
  const ready = (key = "news") => !!(A(key).refresh && id() && secret());
  const accounts = () => ["news", ...Object.keys(st.accounts || {})].map(k => ({ key: k, title: A(k).title || "", connected: !!A(k).refresh }));
  function status() {
    const out = ["▶️ Habit's YouTube — " + (ready() ? "connected ✓" + (st.title ? " (" + st.title + ")" : "") : (!id() ? "no Google keys yet (YT_CLIENT_ID / YT_CLIENT_SECRET)" : "keys ✓ — waiting for the owner to sign in (id yt-connect-link)"))];
    if (st.lastErr) out.push("⚠️ last problem: " + st.lastErr);
    for (const u of st.uploads.slice(0, 8)) out.push("• " + u.at.slice(0, 16).replace("T", " ") + " — " + u.title + " (" + (u.privacy || "") + ")" +
      (u.stats ? " · ▶ " + (u.stats.viewCount || 0) + " · 👍 " + (u.stats.likeCount || 0) + " · 💬 " + (u.stats.commentCount || 0) : "") + " " + u.link);
    return out.join("\n");
  }
  /** (26 Dec) the status, after asking Google which channel the sign-in reached (the name was missing after connecting) */
  async function check() {
    for (const { key } of accounts()) {
      const a = A(key);
      if (a.refresh && (!a.title || /channel check|has not been used|disabled/.test(a.lastErr || ""))) {
        try { const ch = await api("GET", "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", null, key); const c = (ch.items || [])[0];
          if (c) { a.channel = c.id; a.title = c.snippet.title; a.lastErr = ""; save(); } else a.lastErr = "Google says this sign-in has no YouTube channel"; }
        catch (e) { a.lastErr = "channel check: " + e.message; }
      }
    }
    return status() + "\n" + accounts().map(a => "• " + a.key + ": " + (a.connected ? "connected ✓ " + a.title : "not connected")).join("\n");
  }
  const uploadsFor = k => st.uploads.filter(u => (u.key || "news") === k);
  /** 🙈 (29 Dec, Claude's daily review) a bad Short is made private (not deleted: the owner can still look at it) */
  async function setPrivacy(videoId, privacy = "private") {
    const u = st.uploads.find(x => x.id === videoId); if (!u) throw new Error("not one of our uploads");
    await api("PUT", "https://www.googleapis.com/youtube/v3/videos?part=status", { id: videoId, status: { privacyStatus: privacy, selfDeclaredMadeForKids: false } }, u.key || "news");
    u.privacy = privacy; save(); return u;
  }
  const recent = (h = 48) => st.uploads.filter(u => Date.now() - Date.parse(u.at) < h * 3600e3);
  return { connectLink, callback, upload, ready, status, check, accounts, api, uploadsFor, setPrivacy, recent, channelStats: k => A(k).refresh ? A(k).chStats || null : null, refreshStats: stats, note: e => { st.lastErr = String(e || "").slice(0, 300); save(); } };
};
