"""Examples for the intent model: what the person's words ask the phone to DO (or "none" for talk and questions).
Telugu, English and Telugu in English letters (as voice typing and WhatsApp people write it)."""
import random
R = random.Random(11)

PEOPLE_TE = ["అమ్మ", "నాన్న", "అన్నయ్య", "అక్క", "తమ్ముడు", "చెల్లి", "రవి", "లోకేష్", "సురేష్", "రమేష్ గారు", "తహసీల్దార్ గారు", "వీఆర్వో", "డాక్టర్ గారు", "మావయ్య", "అత్తయ్య", "బావ", "పద్మ", "లక్ష్మి", "కిరణ్", "శ్రీను"]
PEOPLE_EN = ["mom", "dad", "Ravi", "Lokesh", "Suresh", "my brother", "my sister", "the doctor", "Padma", "Kiran", "Srinu", "Lakshmi", "uncle", "the office", "my wife", "Ramesh sir", "MRO sir", "Venkat"]
PEOPLE_TL = ["amma", "nanna", "annayya", "akka", "ravi", "lokesh", "suresh", "chelli", "mavayya", "padma", "kiran", "srinu"]
TIMES_TE = ["ఉదయం 5 గంటలకు", "పొద్దున్నే 6 కి", "ఉదయం 6:30 కి", "రాత్రి 9 గంటలకు", "సాయంత్రం 7 కి", "రేపు ఉదయం 5:45 కి", "మధ్యాహ్నం 2 గంటలకు", "10 నిమిషాల తర్వాత", "అరగంట తర్వాత", "గంట తర్వాత"]
TIMES_EN = ["5 am", "6:30 am", "7 in the morning", "9 pm", "10 pm tonight", "5:45 tomorrow", "2 pm", "30 minutes from now", "an hour from now", "6 am every weekday"]
TIMES_TL = ["5 ki", "6 gantalaki", "poddunne 6 ki", "ratri 9 ki", "10 nimishala tarvata", "repu 5 ki"]
DUR_TE = ["5 నిమిషాలు", "10 నిమిషాలు", "2 నిమిషాలు", "అరగంట", "ఒక గంట", "15 నిమిషాల", "30 సెకన్లు"]
DUR_EN = ["5 minutes", "10 minutes", "two minutes", "half an hour", "1 hour", "90 seconds", "15 mins"]
TASKS_TE = ["కరెంట్ బిల్లు కట్టాలి", "మందులు వేసుకోవాలి", "బ్యాంక్‌కి వెళ్ళాలి", "పాలు తేవాలి", "ఫైల్ సంతకం", "గ్యాస్ బుక్ చేయాలి", "కోర్టు కేసు ఫైల్ చూడాలి", "పిల్లల ఫీజు కట్టాలి"]
TASKS_EN = ["pay the electricity bill", "take my tablets", "go to the bank", "buy milk", "sign the file", "book the gas", "check the court case file", "pay the school fees", "call the plumber"]
APPS = [("YouTube", "యూట్యూబ్"), ("WhatsApp", "వాట్సాప్"), ("Camera", "కెమెరా"), ("PhonePe", "ఫోన్ పే"), ("Google Pay", "గూగుల్ పే"), ("Gallery", "గ్యాలరీ"), ("Chrome", "క్రోమ్"), ("Maps", "మ్యాప్స్"), ("Instagram", "ఇన్‌స్టాగ్రామ్"), ("Facebook", "ఫేస్‌బుక్"), ("BookMyShow", "బుక్ మై షో"), ("Calculator", "కాలిక్యులేటర్"), ("Settings", "సెట్టింగ్స్"), ("Netflix", "నెట్‌ఫ్లిక్స్")]
PAGES = [("office", "ఆఫీస్"), ("files", "ఫైల్స్"), ("tasks", "పనుల"), ("vault", "వాల్ట్"), ("family", "కుటుంబ"), ("translate", "అనువాద"), ("govt schemes", "ప్రభుత్వ పథకాల"), ("safety", "సేఫ్టీ"), ("home", "హోమ్"), ("contacts", "కాంటాక్ట్స్"), ("settings", "సెట్టింగ్స్"), ("timeline", "కాలక్రమం")]
SONGS_TE = ["వెంకటేశ్వర స్వామి పాటలు", "ఘంటసాల పాటలు", "సాయిబాబా భజనలు", "కొత్త సినిమా పాటలు", "హనుమాన్ చాలీసా", "మెలోడీ పాటలు", "పుష్ప ట్రైలర్", "కామెడీ వీడియోలు"]
SONGS_EN = ["Venkateswara songs", "Ghantasala songs", "Hanuman Chalisa", "lofi music", "the new movie trailer", "comedy videos", "devotional songs", "Ilayaraja hits"]
NOTES_TE = ["బండి నంబర్ AP 31 BK 2244", "రేపు మీటింగ్ 11 కి", "రవి ఫోన్ నంబర్ మారింది", "సర్వే నంబర్ 112/3 ఫైల్ పెండింగ్"]
NOTES_EN = ["the meeting is at 11 tomorrow", "car service due next month", "Ravi's new number", "survey number 112/3 is pending"]

def ex(label, xs): return [(x, label) for x in xs]

def examples():
    out = []
    # 📞 call
    for p in PEOPLE_TE:
        for v in ["కి కాల్ చెయ్యి", "కి ఫోన్ చెయ్యి", "కు కాల్ చేయండి", " కి ఫోన్ కలుపు", "కి ఒకసారి కాల్ చెయ్యి", "ని కాల్ చెయ్", " కి ఫోన్ కనెక్ట్ చెయ్యి"]: out.append((p + v, "call"))
        out.append(("ఇప్పుడే " + p + "కి కాల్ చెయ్యి", "call"))
    for p in PEOPLE_EN:
        for v in ["call {}", "call {} now", "please call {}", "phone {}", "make a call to {}", "dial {}", "ring {}", "can you call {} for me"]: out.append((v.format(p), "call"))
    for p in PEOPLE_TL:
        for v in ["{} ki call cheyyi", "{} ki phone chey", "{} ki call kalupu", "{} ki oka sari call cheyyi"]: out.append((v.format(p), "call"))
    out += ex("call", ["108 కి కాల్ చెయ్యి", "call 9876543210", "100 కి ఫోన్ చెయ్యి", "call the customer care", "call the electrician", "call the grocery delivery", "dial 112"])
    # 💬 whatsapp
    for p in PEOPLE_TE[:12]:
        out += ex("whatsapp", [p + "కి వాట్సాప్ లో మెసేజ్ పంపు", p + "కి వాట్సాప్ చెయ్యి ఆలస్యం అవుతుందని", p + "కి మెసేజ్ పెట్టు రేపు వస్తానని"])
    for p in PEOPLE_EN[:12]:
        out += ex("whatsapp", ["send a WhatsApp to " + p, "WhatsApp " + p + " that I'll be late", "message " + p + " on WhatsApp", "text " + p + " I reached home"])
    for p in PEOPLE_TL[:8]: out.append((p + " ki whatsapp lo message pampu", "whatsapp"))
    # ⏰ alarm
    for t in TIMES_TE: out += ex("alarm", [t + " అలారం పెట్టు", t + " అలారం పెట్టండి", t + " లేపు", "అలారం " + t + " పెట్టు"])
    for t in TIMES_EN: out += ex("alarm", ["set an alarm for " + t, "wake me up at " + t, "alarm " + t, "set alarm " + t + " please"])
    for t in TIMES_TL: out += ex("alarm", [t + " alarm pettu", t + " alarm set cheyyi"])
    # ⏱ timer
    for d in DUR_TE: out += ex("timer", [d + " టైమర్ పెట్టు", d + " టైమర్", "టైమర్ " + d + " పెట్టండి"])
    for d in DUR_EN: out += ex("timer", ["set a timer for " + d, "timer " + d, "start a " + d + " timer", "count down " + d])
    out += ex("timer", ["5 nimishalu timer pettu", "10 minutes timer pettu", "కుక్కర్ కోసం 10 నిమిషాల టైమర్"])
    # 🔔 reminder
    for t, k in zip(TIMES_TE * 2, TASKS_TE * 3):
        out += ex("reminder", [t + " " + k + " అని గుర్తు చెయ్యి", k + " అని " + t + " గుర్తు చేయి", t + " " + k + " రిమైండర్ పెట్టు"])
    for t, k in zip(TIMES_EN * 2, TASKS_EN * 3):
        out += ex("reminder", ["remind me at " + t + " to " + k, "remind me to " + k + " at " + t, "set a reminder for " + t + " to " + k, "don't let me forget to " + k + " at " + t])
    out += ex("reminder", ["repu 10 ki bank ki vellalani gurthu cheyyi", "ratri 9 ki tablets gurthu cheyyi", "remind me in 10 minutes"])
    # 📝 to-do
    for k in TASKS_TE: out += ex("todo_add", [k + " అని లిస్ట్‌లో పెట్టు", k + " పనుల్లో రాసుకో", "నా టుడూ లిస్టులో " + k + " చేర్చు"])
    for k in TASKS_EN: out += ex("todo_add", ["add " + k + " to my to-do list", "put " + k + " on my list", "add to my tasks: " + k, "new task " + k])
    # 🗒 note
    for n in NOTES_TE: out += ex("note_save", [n + " అని నోట్ చేసుకో", n + " రాసి పెట్టు", "ఇది నోట్ చెయ్యి " + n])
    for n in NOTES_EN: out += ex("note_save", ["note down " + n, "save a note " + n, "make a note that " + n, "write this down " + n])
    # 📱 open an app
    for en, te in APPS: out += ex("open_app", ["open " + en, "open the " + en + " app", te + " ఓపెన్ చెయ్యి", te + " తెరువు", te + " యాప్ ఓపెన్ చేయండి", en.lower() + " open cheyyi", "launch " + en])
    # 📄 open a Habit page
    for en, te in PAGES: out += ex("open_page", ["open my " + en + " page", "go to the " + en + " page", "show the habit " + en + " page", te + " పేజీ తెరువు", te + " పేజీ ఓపెన్ చెయ్యి", "హ్యాబిట్ లో " + te + " పేజీ చూపించు"])
    # 🎵 play
    for s in SONGS_TE: out += ex("play", [s + " పెట్టు", s + " ప్లే చెయ్యి", s + " వినిపించు", "యూట్యూబ్‌లో " + s + " పెట్టు"])
    for s in SONGS_EN: out += ex("play", ["play " + s, "put on " + s, "play some " + s + " on YouTube", "i want to listen to " + s])
    # 🎮 game
    out += ex("game", ["let's play a game", "ఆట ఆడదాం", "క్విజ్ ఆడదాం", "play a quiz with me", "ఏదైనా గేమ్ ఆడదాం", "game aadudam", "riddle game ఆడదాం", "let's play antakshari", "బోర్ కొడుతోంది ఏదైనా ఆట ఆడదాం"])
    # ✉️ letter
    out += ex("letter", ["తహసీల్దార్‌కి ఒక లెటర్ రాయి", "write a leave letter to my manager", "కలెక్టర్ గారికి దరఖాస్తు రాయి", "write an application for a caste certificate", "ఆఫీస్ కి సెలవు లెటర్ తయారు చెయ్యి", "draft a complaint letter to the electricity office", "అర్జీ రాసి ఇవ్వు పట్టా పాస్ పుస్తకం కోసం", "write a request letter for mutation", "బ్యాంక్ మేనేజర్ కి లెటర్ రాయండి"])
    # 💭 none: talk, questions, and sentences that only MENTION calls, alarms, apps
    out += ex("none", [
        "కాల్ ఎలా చేయాలి", "how do I set an alarm", "అలారం ఎలా పెట్టాలి చెప్పు", "how do I call 108", "నిన్న అమ్మ కాల్ చేసింది", "my brother called me yesterday",
        "ఈరోజు వాతావరణం ఎలా ఉంది", "what is the weather today", "ఇవాళ పంచాంగం ఏంటి", "tell me a joke", "ఒక జోక్ చెప్పు", "నువ్వు ఎలా ఉన్నావు", "how are you",
        "ఇనాం భూమి అంటే ఏమిటి", "what is section 22A", "పట్టాదారు పాస్ పుస్తకం ఎలా తీసుకోవాలి", "how to apply for a caste certificate", "బంగారం ధర ఎంత",
        "చైనా వాళ్ళు కీటకాలు ఎందుకు తింటారు", "why is the sky blue", "who won the match yesterday", "నాకు బోర్ కొడుతోంది", "I am tired today", "నేను ఆఫీస్ నుంచి వచ్చాను",
        "the alarm didn't ring this morning", "అలారం మోగలేదు ఈరోజు", "YouTube is slow today", "వాట్సాప్ పనిచేయట్లేదు ఎందుకు", "what is WhatsApp", "timer అంటే ఏమిటి",
        "రవి ఫోన్ నంబర్ ఏంటి", "do you remember my sister's name", "నాకు ఒక కథ చెప్పు", "tell me a story about a lion", "good morning", "శుభోదయం", "thank you", "ధన్యవాదాలు",
        "ఆ పాట ఎవరు పాడారు", "who sang this song", "రియాల్టీ సినిమా ఎన్ని షోస్ ఉన్నాయి", "which movies are running in Jagadamba", "recipe for chicken biryani", "బిర్యానీ ఎలా చేయాలి",
        "my phone battery drains fast", "ఫోన్ ఛార్జింగ్ త్వరగా అయిపోతుంది", "explain photosynthesis", "ఆధార్ అప్డేట్ ఎలా చేయాలి", "what is the capital of Australia",
        "నేను రేపు బ్యాంక్‌కి వెళ్తాను", "I paid the electricity bill", "కరెంట్ బిల్లు ఎంత వచ్చింది అని అడిగాడు", "amma ela undi", "em chestunnav", "ela unnav", "inka cheppu",
        "ఇంకా వివరంగా చెప్పు", "tell me more", "సరే", "ok", "అవును", "no thanks", "వద్దు", "ఏమిటి నువ్వు అన్నది", "what did you say", "repeat that", "మళ్ళీ చెప్పు"])
    # more varied "none" (questions in every form), so a mention is not a command
    for w in ["కాల్", "అలారం", "టైమర్", "రిమైండర్", "యూట్యూబ్", "వాట్సాప్", "నోట్", "పాట"]:
        out += ex("none", [w + " గురించి చెప్పు", w + " ఎందుకు పనిచేయట్లేదు", w + " అంటే ఏమిటి"])
    for w in ["call", "alarm", "timer", "reminder", "YouTube", "WhatsApp", "note", "song"]:
        out += ex("none", ["why is my " + w + " not working", "what is a " + w, "tell me about " + w])
    # 🧠 (31 Dec, the owner: "you read the WHOLE sentence and then answer; Habit sees one word — 'how many calls came today'
    # and it offers to call") the whole sentence decides: a QUESTION about calls/alarms/messages (how many, who, when,
    # did…?, is there…?), a thing that already HAPPENED, a doubt ("should I call?"), or a mention in another subject is
    # NOT a command. And in Telugu the LAST verb decides: "కాల్ చేసి చెప్తాను అని రవికి మెసేజ్ పెట్టు" is a message.
    Q_TE = ["ఈరోజు {w} ఎన్ని వచ్చాయి", "ఈరోజు ఎవరెవరు {w} చేశారు", "{p} {w} చేశారా", "{p} {w} చేసిందా", "నిన్న {p} నుంచి {w} వచ్చిందా", "మిస్డ్ {w} ఏమైనా ఉన్నాయా",
            "{w} ఎప్పుడు వచ్చింది", "చివరి {w} ఎవరిది", "{p} కి {w} చేయాలా వద్దా", "{p} కి {w} చేస్తే బాగుంటుందా", "{p} {w} చేస్తే నాకు చెప్పు", "{w} లిస్ట్ లో ఎవరున్నారు", "ఈ వారం ఎన్ని {w} చేశాను", "{p} ఎందుకు {w} చేయలేదు"]
    for w in ["కాల్", "కాల్స్", "ఫోన్"]:
        for q in Q_TE:
            for p in R.sample(PEOPLE_TE, 3): out.append((q.format(w=w, p=p), "none"))
    Q_EN = ["how many calls did I get today", "who called me today", "did {p} call", "did {p} call me yesterday", "any missed calls", "who was the last caller", "when did {p} call",
            "should I call {p}", "do you think I should call {p}", "tell me if {p} calls", "how many calls did I make this week", "why didn't {p} call", "is there a missed call from {p}", "what time did {p} call"]
    for q in Q_EN:
        for p in R.sample(PEOPLE_EN, 3): out.append((q.format(p=p), "none"))
    out += ex("none", ["call history chupinchu ani adigithe em chestav", "calls enni vachayi", "evaru call chesaru", "amma call chesinda", "missed calls unnaya", "call center job ela untundi",
        "call center job ఎలా ఉంటుంది", "కాల్ సెంటర్ లో ఉద్యోగం", "conference call అంటే ఏమిటి", "వీడియో కాల్ క్వాలిటీ బాలేదు", "call rates ఎంత", "కాల్ రికార్డింగ్ ఎలా"])
    for w, lab in [("అలారం", "alarm"), ("టైమర్", "timer"), ("రిమైండర్", "reminder")]:
        out += ex("none", [w + " ఎన్ని గంటలకు పెట్టాను", "రేపు " + w + " ఉందా", w + " ఎంత మిగిలింది", "ఏ " + w + " లు ఉన్నాయి", w + " పెట్టాలా వద్దా", "నిన్న " + w + " మోగిందా", w + " ఎందుకు మోగలేదు"])
    out += ex("none", ["what alarms do I have", "is my alarm set for tomorrow", "how much time is left on the timer", "what reminders do I have today", "did the alarm ring", "should I set an alarm"])
    out += ex("none", ["వాట్సాప్ లో ఎన్ని మెసేజ్‌లు వచ్చాయి", "లోకేష్ మెసేజ్ ఏమి పంపాడు", "రవి ఏమని మెసేజ్ చేశాడు", "ఎవరి మెసేజ్ లు చదవలేదు", "how many WhatsApp messages came", "what did Ravi message", "did anyone message me",
        "నా పనుల లిస్ట్ లో ఏమున్నాయి", "what is on my to-do list", "ఈరోజు చేయాల్సిన పనులు ఏమిటి", "నోట్స్ లో ఏమి రాశాను", "what did I note yesterday", "యూట్యూబ్ లో ఈ వీడియో ఎవరు చేశారు", "who made this YouTube video", "ఆ పాట ఏ సినిమాలోది"])
    # the last verb decides
    for p in PEOPLE_TE[:10]:
        out += ex("whatsapp", ["తర్వాత కాల్ చేస్తాను అని " + p + "కి మెసేజ్ పెట్టు", "ఇప్పుడు కాల్ చేయలేను అని " + p + "కి వాట్సాప్ చెయ్యి"])
        out += ex("reminder", ["సాయంత్రం 6 కి " + p + "కి కాల్ చేయాలని గుర్తు చెయ్యి", "రేపు ఉదయం " + p + "కి ఫోన్ చేయాలని గుర్తు చేయి"])
        out += ex("call", [p + " మెసేజ్ పెట్టాడు, ఒకసారి కాల్ చెయ్యి", p + " అలారం గురించి అడిగారు, వాళ్ళకి కాల్ కలుపు"])
    for p in PEOPLE_EN[:10]:
        out += ex("whatsapp", ["message " + p + " that I will call later", "text " + p + " that I can't call now"])
        out += ex("reminder", ["remind me to call " + p + " at 6 pm", "remind me tomorrow morning to call " + p])
    R.shuffle(out)
    return out
