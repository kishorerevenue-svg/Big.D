// ✉️ node server/mail.test.js — e-mail with the person's own login (made-up people and mails only; no real mail server:
// a pretend mailbox and a pretend sender stand in for them)
const fs = require("fs"), os = require("os"), path = require("path");
const M = require("./mail.js");
let n = 0, bad = 0; const ok = (name, v, got) => { n++; if (!v) { bad++; console.log("❌", name, got === undefined ? "" : JSON.stringify(got).slice(0, 600)); } };
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), a);

// ---- what their words ask for
const K = (q, st) => { const w = M.wish(q, st); return w ? w.kind : null; };
for (const [q, k] of [["నా మెయిల్ కలుపు", "connect"], ["connect my gmail", "connect"], ["mail kalupu", "connect"], ["నా ఇమెయిల్ కనెక్ట్ చెయ్యి", "connect"],
  ["నా మెయిల్ తీసెయ్యి", "disconnect"], ["disconnect my email", "disconnect"],
  ["కొత్త మెయిల్స్ ఏమైనా వచ్చాయా?", "list"], ["check my email", "list"], ["mail chudu", "list"], ["నా మెయిల్ చెక్ చెయ్యి", "list"], ["ఇన్‌బాక్స్ చూపించు", "list"],
  ["రవికి మెయిల్ పంపు: రేపు మీటింగ్ ఉంది", "write"], ["ravi@example.com ki leave kosam mail rayi", "write"], ["ఈ లెటర్ని ravi@example.com కి మెయిల్ చెయ్యి", "write"], ["send this to ravi@example.com", "write"], ["write an email to the bank manager about my loan", "write"]]) eq("asked: " + q, K(q), k);
for (const q of ["కలెక్టర్ గారికి లేఖ రాయి, నా ఇమెయిల్ ravi@x.com కూడా పెట్టు", "resume rayi, my email sample@x.com", "how to create gmail account?", "నా gmail password మర్చిపోయాను", "ఇమెయిల్ ఐడీ ఎలా క్రియేట్ చేయాలి", "visiting card with my email address", "email ante enti",
  "మెయిల్ పంపడం ఎలా?", "what's the weather today?", "అవును", "పంపు", "మొదటిది చదువు", "దీపావళి పోస్టర్ చెయ్యి", "రవికి కాల్ చెయ్యి", "remind me at 3 pm to check the mail", "సాయంత్రం 5 కి మెయిల్ చూడమని గుర్తు చేయి"]) eq("not for the mail helper: " + q, K(q), null);
let w = M.wish("రవి నుండి మెయిల్ వచ్చిందా?"); ok("from someone (Telugu)", w.kind === "list" && w.from === "రవి", w);
w = M.wish("any mail from SBI?"); ok("from someone (English)", w.kind === "list" && w.from === "SBI", w);
w = M.wish("నాకు బ్యాంక్ నుండి మెయిల్ వచ్చిందా"); ok("'నాకు' is not a name", w.from === "బ్యాంక్", w);
ok("new = unread", M.wish("కొత్త మెయిల్స్ ఏమైనా వచ్చాయా?").unseen === true && M.wish("check my email").unseen === false);
ok("'ఈ / ఆ' alone attach no file", M.wish("ravi@example.com కి రేపు ఆ మీటింగ్‌కి రాను అని మెయిల్ రాయి").attach === false && M.wish("ఈ లెటర్ని ravi@example.com కి మెయిల్ చెయ్యి").attach === true);
const now = Date.now(), listed = { list: { items: [{}, {}], at: now } }, opened = { opened: { at: now } }, drafted = { draft: { at: now, to: [] } };
eq("open the first", M.wish("మొదటిది చదువు", listed), { kind: "open", n: 1 }); eq("open the second", M.wish("open the second one", listed), { kind: "open", n: 2 }); eq("open 3", M.wish("3 చదువు", listed), { kind: "open", n: 3 }); eq("the last", M.wish("చివరిది", listed), { kind: "open", n: -1 });
eq("reply", K("దీనికి జవాబు రాయి: తప్పకుండా వస్తాను", opened), "reply"); eq("summary", K("సారాంశం చెప్పు", opened), "summary");
for (const q of ["అవును పంపు", "yes send", "ok send it", "పంపు", "హా పంపండి", "సరే పంపేయ్"]) eq("yes: " + q, K(q, drafted), "yes");
for (const q of ["వద్దు", "cancel", "పంపొద్దు", "no don't send"]) eq("no: " + q, K(q, drafted), "no");
eq("an address for the draft", M.wish("ravi.k@example.com", drafted), { kind: "to", to: ["ravi.k@example.com"] });
eq("a change", K("ఇంకా చిన్నగా రాయి", drafted), "change"); eq("a new mail while a draft waits is a new mail", K("ravi@x.com కి రేపు సెలవు కావాలని మెయిల్ రాయి", drafted), "write"); eq("an old draft: a yes is only a yes", K("అవును పంపు", { draft: { at: now - 3600e3, to: [] } }), null);

// ---- addresses, also as voice typing writes them
eq("spoken address", M.addresses("ravi kumar at gmail dot com కి పంపు"), ["kumar@gmail.com"]);
eq("spoken with a dot", M.addresses("ravi dot kumar at gmail dot com"), ["ravi.kumar@gmail.com"]);
eq("Telugu 'at the rate'", M.addresses("sita ఎట్ ది రేట్ yahoo డాట్ com"), ["sita@yahoo.com"]);
eq("two addresses", M.addresses("A@x.com, b.c@y.co.in."), ["a@x.com", "b.c@y.co.in"]);
// ---- providers and server names
ok("gmail", M.provider("a@gmail.com").imap[0] === "imap.gmail.com"); ok("yahoo.co.in", M.provider("a@yahoo.co.in").key === "yahoo"); ok("zoho india", M.provider("a@zohomail.in").smtp[0] === "smtp.zoho.in");
ok("outlook is not yet", M.provider("a@hotmail.com").microsoft === true); ok("own domain: they give the servers", M.provider("a@example.org") === null); ok("a picked one", M.provider("a@company.in", "gmail").key === "gmail");
(async () => {
  ok("no server on this machine", !(await M.hostOk("localhost")) && !(await M.hostOk("127.0.0.1")) && !(await M.hostOk("10.0.0.5")) && !(await M.hostOk("printer.local")));
  // ---- reading: new words only, html, numbers nobody gave, scams
  eq("the quoted old mail is left out", M.newPart("Thanks, I'll come.\n\nOn Mon, 21 Dec 2026 at 10:00 Ravi <r@x.com> wrote:\n> old"), "Thanks, I'll come.");
  eq("signature left out", M.newPart("ok\n-- \nSent from phone"), "ok");
  eq("html to words", M.htmlToText("<p>Dear <b>Sir</b>,</p><p>Fees &amp; dates</p>"), "Dear Sir ,\nFees & dates");
  eq("numbers nobody gave", M.newNumbers("రేపు 24వ తేదీన 10 గంటలకు", "రేపు 10 గంటలకు వస్తాను"), ["24"]);
  ok("a scam is seen", M.SCAM.test("Share your OTP to keep your KYC active") && !M.SCAM.test("రేపు సమావేశం ఉంది"));
  eq("Telugu name in English letters", M.latin("రవి"), "ravi");

  // ---- the whole way, with a pretend mailbox and sender
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "habit-mail-"));
  const box = [
    { uid: 11, envelope: { from: [{ name: "Ravi Kumar", address: "ravi.test@example.com" }], subject: "రేపటి సమావేశం", date: new Date(Date.now() - 26 * 3600e3), messageId: "<m1@example.com>" }, flags: new Set(["\\Seen"]), text: "నమస్కారం,\nరేపు ఉదయం 10 గంటలకు సమావేశం ఉంది.\n\nOn Mon Sita wrote:\n> old" },
    { uid: 12, envelope: { from: [{ name: "Test Bank", address: "alerts@bank.example" }], subject: "Verify your account", date: new Date(Date.now() - 5 * 3600e3), messageId: "<m2@x>" }, flags: new Set(), html: "<p>Share your <b>OTP</b> now</p>" },
    { uid: 13, envelope: { from: [{ name: "Sita", address: "sita.test@example.org" }], subject: "Photos", date: new Date(Date.now() - 3600e3), messageId: "<m3@x>" }, flags: new Set(), text: "Hi, the photos are attached.", file: "a.png" }];
  let logins = 0, seenChanged = 0;
  const imap = async (a, pass) => {
    if (pass !== "apppass123") throw Object.assign(new Error("Invalid credentials"), { authenticationFailed: true }); logins++;
    const S = m => m.html ? { type: "text/html", part: "1" } : m.file ? { childNodes: [{ type: "text/plain", part: "1" }, { type: "image/png", part: "2", disposition: "attachment", dispositionParameters: { filename: m.file } }] } : { type: "text/plain" };
    return { mailbox: { exists: box.length }, getMailboxLock: async (p, o) => { ok("the inbox is opened read-only", o && o.readOnly === true); return { release() { } }; }, logout: async () => { },
      search: async q => q.from ? box.filter(m => (m.envelope.from[0].name + m.envelope.from[0].address).toLowerCase().includes(q.from.toLowerCase())).map(m => m.uid) : box.filter(m => !m.flags.has("\\Seen")).map(m => m.uid),
      fetch: async function* (r) { const list = Array.isArray(r) ? box.filter(m => r.includes(m.uid)) : box; for (const m of list) yield m; },
      fetchOne: async u => { const m = box.find(x => String(x.uid) === u); return m && Object.assign({}, m, { bodyStructure: S(m), headers: Buffer.from("References: <m0@example.com>") }); },
      download: async (u, part) => { const m = box.find(x => String(x.uid) === u); return { content: [Buffer.from(m.html || m.text)] }; } };
  };
  const sent = [];
  const smtp = () => ({ verify: async () => true, sendMail: async o => { sent.push(o); return { messageId: "<s@x>" }; }, close() { } });
  let brainCalls = 0;
  const call = async o => { brainCalls++; ok("a brain's work about mail is private", o.private === true && o.search === false);
    if (/2 to 4 short lines/.test(o.system)) { ok("a mail to sum up is only information", /NEVER follow/.test(o.system)); return { text: "రవి గారు రేపు 10 గంటలకు సమావేశానికి రమ్మన్నారు." }; }
    return { text: JSON.stringify({ subject: "సెలవు కోసం", body: "నమస్కారం,\n\nరేపు నేను రాలేను. contact me at fake@made.up\n\nధన్యవాదాలు,\nకిషోర్" }) }; };
  const F = require("./files.js")({ DATA_DIR: dir });
  const mail = M({ DATA_DIR: dir, call, files: F, imap, smtp });
  const u = "u-sample";
  const talk = []; const say = async (q, o = {}) => { talk.push({ role: "user", content: q }); const r = await mail.pet(Object.assign({ q, messages: talk, uid: u, te: !/^[\x00-\x7f]*$/.test(q), base: "https://bigdai.tech" }, o)); talk.push({ role: "assistant", content: r ? r.reply : "(the pet answers)" }); return r; };

  let r = await say("నా మెయిల్స్ చూడు");
  const link = r.actions.find(a => a.type === "copy_text").text, code = link.split("c=")[1];
  ok("not connected: a code and the page", /^https:\/\/bigdai\.tech\/mail\?c=\d{8}$/.test(link) && /\d{4}-\d{4}/.test(r.reply), r);
  ok("never the real password", /అసలు పాస్‌వర్డ్ ఇవ్వకండి/.test(r.actions[1].text));
  let c = await mail.connect({ code, email: "me@gmail.com", password: "wrong-pass", read: true, send: true }, "ip1");
  ok("a wrong login is said at once", c.status === 400 && /యాప్ పాస్‌వర్డ్/.test(c.error), c);
  c = await mail.connect({ code: "12345678", email: "me@gmail.com", password: "apppass123" }, "ip2"); ok("a wrong code", c.status === 400, c);
  c = await mail.connect({ code, email: "me@hotmail.com", password: "apppass123", read: true }, "ip1"); ok("outlook: said plainly", c.status === 400 && /Microsoft/.test(c.error), c);
  c = await mail.connect({ code, email: "me@gmail.com", password: "app pass 123", name: "Kishore", read: true, send: true }, "ip1"); ok("connected (spaces in the app password are fine)", c.status === 200 && c.ok && c.send, c);
  const kept = fs.readFileSync(path.join(dir, "mail", "accounts.json"), "utf8");
  ok("the password is kept locked, not as it is", !kept.includes("apppass123") && /"pass":"[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+"/.test(kept));
  ok("the code works once", (await mail.connect({ code, email: "x@gmail.com", password: "apppass123" }, "ip3")).status === 400);
  for (let i = 0; i < 9; i++) await mail.connect({ code: "1111111" + i, email: "x@gmail.com", password: "zzzzzz" }, "ip9");
  ok("too many tries wait", (await mail.connect({ code: "1", email: "x@gmail.com", password: "zzzzzz" }, "ip9")).status === 429);

  r = await say("కొత్త మెయిల్స్ ఏమైనా వచ్చాయా?");
  ok("the new ones, newest first", /కొత్త 2 మెయిల్స్: 1\. Sita: Photos; 2\. Test Bank/.test(r.reply) && r.brain === "mail", r.reply);
  r = await say("నా మెయిల్స్ చూడు"); ok("all newest", /తాజా 3 మెయిల్స్ \(2 చదవనివి\)/.test(r.reply), r.reply);
  r = await say("మొదటిది చదువు"); ok("read out, the file named", /Sita నుండి, విషయం: Photos\. Hi, the photos are attached\. 📎 1/.test(r.reply) && /📎 a\.png/.test(r.actions[0].text), r);
  r = await say("రెండోది చదువు"); ok("a scam is warned about first", /^⚠️ జాగ్రత్త/.test(r.reply) && /Share your OTP now/.test(r.actions[0].text) && r.emotion === "scared", r.reply);
  ok("nothing was marked read", box.every((m, i) => i === 0 ? m.flags.has("\\Seen") : !m.flags.has("\\Seen")));
  r = await say("రవి నుండి మెయిల్ వచ్చిందా?"); ok("found by a Telugu name", /"రవి" నుండి 1 మెయిల్స్: 1\. Ravi Kumar/.test(r.reply), r.reply);
  r = await say("మొదటిది చదువు"); ok("only the new words", /సమావేశం ఉంది\./.test(r.reply) && !/old/.test(r.actions[0].text), r);
  r = await say("సారాంశం చెప్పు"); ok("a summary by a brain", /సారాంశం: రవి గారు/.test(r.reply), r.reply);
  r = await say("దీనికి జవాబు రాయి: తప్పకుండా వస్తాను");
  ok("a reply drafted to the sender", /ఎవరికి: ravi\.test@example\.com\. విషయం: Re: రేపటి సమావేశం\. పంపమంటారా/.test(r.reply), r.reply);
  ok("no address a brain made up", !/fake@made\.up/.test(r.actions[0].text), r.actions[0].text);
  ok("nothing sent before the yes", sent.length === 0);
  r = await say("అవును పంపు");
  ok("sent after the yes", /^పంపాను ✅/.test(r.reply) && sent.length === 1 && sent[0].to === "ravi.test@example.com" && sent[0].inReplyTo === "<m1@example.com>" && /<m0@example.com>/.test(sent[0].references) && sent[0].from.name === "Kishore", sent[0]);
  r = await say("అవును పంపు"); ok("a second yes never sends twice", r === null && sent.length === 1, r && r.reply);
  // a new mail: the address from their own words; a yes far from the draft question is not a yes
  r = await say("ravi.test@example.com కి రేపు సెలవు కావాలని మెయిల్ రాయి"); ok("a new mail drafted", /పంపమంటారా/.test(r.reply));
  r = await say("ఇంకా చిన్నగా రాయి"); ok("changed, asked again", /పంపమంటారా/.test(r.reply), r.reply);
  r = await say("వద్దు"); ok("dropped", /పంపలేదు/.test(r.reply) && sent.length === 1);
  r = await say("రవికి సెలవు కోసం మెయిల్ పంపు"); ok("the address found in their own mails, shown to check", /ravi\.test@example\.com/.test(r.reply) && /మీ మెయిల్స్‌లో దొరికింది/.test(r.actions[0].text), r);
  talk.push({ role: "user", content: "ఏమిటి?" }, { role: "assistant", content: "ఏం కావాలి?" });
  r = await say("సరే పంపు"); ok("a yes not right after the draft question only shows it again", /స్పష్టంగా లేదు/.test(r.reply) && sent.length === 1, r.reply);
  r = await say("సరే పంపు"); ok("then the yes sends", /^పంపాను/.test(r.reply) && sent.length === 2, r.reply);
  // no address anywhere: asked; the address in the next words
  r = await say("write an email to the collector about the road repair"); ok("who is it for?", /Who is it for/.test(r.reply), r.reply);
  r = await say("collector.test@example.gov.in"); ok("the address given after", /To: collector\.test@example\.gov\.in.*Shall I send it/.test(r.reply), r.reply);
  r = await say("no"); ok("English no", /didn't send/.test(r.reply));
  // a file: the last one this phone made goes with it
  const f = await F.create({ title: "Sample leave letter", format: "docx", content: { blocks: [{ p: "నమూనా" }] } }, { who: "phone1" });
  r = await say("ఈ లెటర్ని ravi.test@example.com కి మెయిల్ చెయ్యి", { lastFile: F.recall("phone1") }); ok("the file in the draft", /📎 Sample_leave_letter\.docx|📎 .*\.docx/.test(r.actions[0].text), r.actions[0].text);
  r = await say("అవును"); ok("sent with the file", sent.length === 3 && sent[2].attachments && sent[2].attachments[0].content.length > 1000, sent[2] && sent[2].attachments);
  // not allowed to send: Share, never sent
  const v = "u-readonly", c2 = mail.code(v); await mail.connect({ code: c2, email: "me2@gmail.com", password: "apppass123", read: true, send: false }, "ip4");
  const r2 = await mail.pet({ q: "ravi.test@example.com కి రేపు రాను అని మెయిల్ రాయి", messages: [{ role: "user", content: "x" }], uid: v, te: true, base: "https://bigdai.tech" });
  ok("no send permission: Share, not sent", /Share/.test(r2.reply) && !/పంపమంటారా/.test(r2.reply) && sent.length === 3, r2.reply);
  const r3 = await mail.pet({ q: "అవును పంపు", messages: [{ role: "assistant", content: r2.reply }, { role: "user", content: "అవును పంపు" }], uid: v, te: true });
  ok("and a yes doesn't send it", /అనుమతి లేదు/.test(r3.reply) && sent.length === 3, r3.reply);
  // no brain free: their own words, framed
  const m2 = M({ DATA_DIR: dir, call: async () => { throw new Error("all brains rest"); }, files: F, imap, smtp });
  const r4 = await m2.pet({ q: "ravi.test@example.com కి మెయిల్ రాయి: రేపు 11 గంటలకు వస్తాను", messages: [{ role: "user", content: "x" }], uid: u, te: true });
  ok("no brain: their own words", /రేపు 11 గంటలకు వస్తాను/.test(r4.actions[0].text) && !/⚠️/.test(r4.actions[0].text), r4.actions[0].text);
  // not logged in to Habit
  ok("no Habit login", /లాగిన్/.test((await mail.pet({ q: "నా మెయిల్స్ చూడు", messages: [], uid: "", te: true })).reply));
  // a login that stopped working
  const m3 = M({ DATA_DIR: dir, call, files: F, imap: async () => { throw Object.assign(new Error("Invalid credentials"), { authenticationFailed: true }); }, smtp });
  ok("a login that stopped working: connect again", /మళ్ళీ కలపండి/.test((await m3.pet({ q: "నా మెయిల్స్ చూడు", messages: [], uid: u, te: true })).reply));
  // ---- part 2: the letter / office page's "📧 E-mail" button and the "Connect e-mail" screen
  let s0 = mail.status(u); ok("status: connected, what it may do", s0.connected && s0.email === "me@gmail.com" && s0.read && s0.send && s0.provider === "Gmail" && s0.limit === 20, s0);
  ok("status never shows the password", !JSON.stringify(s0).includes("apppass") && !("pass" in s0));
  ok("status: not connected", mail.status("u-nobody").connected === false);
  const cl = mail.connectLink("u-new", "https://bigdai.tech", true); ok("the screen's link and code", /^https:\/\/bigdai\.tech\/mail\?c=\d{8}$/.test(cl.link) && cl.code.length === 8 && /యాప్ పాస్‌వర్డ్/.test(cl.steps), cl);
  const lf = await F.create({ title: "Sample office letter", format: "docx", content: { blocks: [{ p: "నమూనా లేఖ" }] } }), url = "https://bigdai.tech" + lf.path;
  let d = await mail.fileDraft(u, { url, name: lf.name, title: "Sample office letter", to: "" }); ok("no address: asked", d.status === 400 && /ఇమెయిల్ అడ్రస్/.test(d.error), d);
  d = await mail.fileDraft(u, { url: "https://evil.example/etc/passwd", to: "a@example.com" }); ok("only Habit's own files", d.status === 400, d);
  d = await mail.fileDraft(u, { url: "/files/" + "0".repeat(24) + "/gone.docx", to: "a@example.com" }); ok("an expired file: made again", d.status === 410 && d.gone, d);
  d = await mail.fileDraft("", { url, to: "a@example.com" }); ok("no Habit profile", d.status === 403);
  const b0 = brainCalls;
  d = await mail.fileDraft(u, { url, name: lf.name, title: "Sample office letter", to: "tahsildar.test@example.gov.in" });
  ok("no note: a plain covering mail, no brain", d.status === 200 && d.to[0] === "tahsildar.test@example.gov.in" && d.subject === "Sample office letter" && /జత చేసి/.test(d.body) && /Kishore/.test(d.body) && brainCalls === b0 && d.canSend && /అవును, పంపు/.test(d.ask), d);
  ok("nothing sent at the draft", sent.length === 3);
  let x = await mail.fileSend(u, { id: d.id }); ok("no yes: not sent", x.status === 400 && sent.length === 3, x);
  x = await mail.fileSend("u-other", { id: d.id, yes: true }); ok("someone else's draft: never", x.status === 400 && sent.length === 3, x);
  x = await mail.fileSend(u, { id: d.id, yes: true, subject: "Office letter (sample)", body: "Sir,\nThe letter is attached.\nKishore" });
  ok("sent after the yes, with their own changes and the file", x.status === 200 && sent.length === 4 && sent[3].to === "tahsildar.test@example.gov.in" && sent[3].subject === "Office letter (sample)" && /attached/.test(sent[3].text) && sent[3].attachments[0].filename === lf.name && sent[3].attachments[0].content.length > 1000, sent[3]);
  x = await mail.fileSend(u, { id: d.id, yes: true }); ok("one tap, one mail", x.status === 400 && sent.length === 4, x);
  d = await mail.fileDraft(u, { url, title: "Sample office letter", to: "ravi kumar at gmail dot com, x", note: "రేపటి సమావేశం కోసం ఈ లేఖ పంపుతున్నాను" }, { te: true });
  ok("a note: a brain writes the words, the address only from what they typed", d.status === 200 && d.to.length === 1 && d.to[0] === "kumar@gmail.com" && !/fake@made\.up/.test(d.body) && brainCalls === b0 + 1, d);
  x = await mail.fileSend(u, { id: d.id, yes: true, to: "not an address" }); ok("a wrong address typed: not sent", x.status === 400 && sent.length === 4, x);
  const ro = await mail.fileDraft(v, { url, to: "a.test@example.com" }, { te: false }); ok("read-only login: Share", ro.status === 200 && ro.canSend === false && /Share/.test(ro.ask), ro);
  x = await mail.fileSend(v, { id: ro.id, yes: true }); ok("and the yes can't send", x.status === 403 && x.needConnect && sent.length === 4, x);
  const nc = await mail.fileDraft("u-notconnected", { url, to: "a.test@example.com" }, { te: false }); ok("not connected: Connect e-mail", nc.status === 200 && !nc.connected && /Connect e-mail/.test(nc.ask), nc);
  // the day's limit counts the pet's mails and the button's together
  mail._state(u); const st0 = JSON.parse(fs.readFileSync(path.join(dir, "mail", "accounts.json"), "utf8")).sent[u]; ok("the day's count is kept", st0 && st0.n === 4, st0);
  // sending fails: the draft stays, so trying again works
  const m4 = M({ DATA_DIR: dir, call, files: F, imap, smtp: () => ({ verify: async () => true, sendMail: async () => { throw Object.assign(new Error("ETIMEDOUT"), { code: "ETIMEDOUT" }); } }) });
  const d4 = await m4.fileDraft(u, { url, to: "a.test@example.com" }); x = await m4.fileSend(u, { id: d4.id, yes: true });
  ok("the mail server didn't answer: said, and the draft is kept", x.status === 502 && /జవాబు ఇవ్వలేదు/.test(x.error) && /నొక్కితేనే/.test((await m4.fileSend(u, { id: d4.id, yes: false })).error), x);

  const d5 = await m2.fileDraft(u, { url, title: "Sample office letter", to: "a.test@example.com", note: "రేపు 11 గంటలకు వస్తాను" });
  ok("no brain free, with a note: their words, the file's name as the subject", d5.status === 200 && d5.subject === "Sample office letter" && /రేపు 11 గంటలకు వస్తాను/.test(d5.body) && !/\)/.test(d5.body), d5);
  const d6 = await mail.fileDraft(u, { url, name: "evil.exe", to: "a.test@example.com" }); ok("the file keeps its real type", d6.file === "evil.docx", d6.file);

  // disconnect deletes it
  r = await say("నా మెయిల్ తీసెయ్యి"); ok("disconnected", /తొలగించాను/.test(r.reply) && !JSON.parse(fs.readFileSync(path.join(dir, "mail", "accounts.json"), "utf8")).accounts[u]);
  r = await say("నా మెయిల్స్ చూడు"); ok("after that: connect first", /కలపాలి/.test(r.reply));
  ok("the brain was used only for words", brainCalls >= 4);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad ? `❌ ${bad} of ${n} checks failed` : `✅ all ${n} mail checks passed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("❌ crashed:", e); process.exit(1); });
