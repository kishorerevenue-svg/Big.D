"""Examples for the office-paper model: the text of a paper (from a scan or a file) → what kind of paper it is."""
import random
R = random.Random(3)
NAMES = ["K. Ramana", "G. Lakshmi", "P. Srinivasa Rao", "B. Appala Naidu", "M. Venkata Lakshmi", "Ch. Suresh", "S. Padma", "D. Ravi Kumar"]
VILLAGES = ["Pendurthi", "Sujathanagar", "Chinamushidivada", "Vepagunta", "Saripalli", "Gurrampalem", "Pinagadi", "Rampuram"]
def N(): return R.choice(NAMES)
def V(): return R.choice(VILLAGES)
def S(): return "%d/%d" % (R.randint(1, 450), R.randint(1, 9))
def D(): return "%02d-%02d-20%d" % (R.randint(1, 28), R.randint(1, 12), R.randint(18, 26))
KINDS = {
 "petition": [
   "To The Tahsildar, Pendurthi Mandal. Respected Sir, I {n} resident of {v} village humbly submit that",
   "Sub: Request for mutation of land in Sy.No {s} - Reg. I request you to kindly",
   "I therefore pray that your honour may be pleased to grant the same. Yours faithfully",
   "అయ్యా, నేను {n}, {v} గ్రామ నివాసిని. నా భూమి సర్వే నంబర్ {s} కు సంబంధించి విన్నవించుకునేది ఏమనగా",
   "కావున దయచేసి నా అర్జీని పరిశీలించి న్యాయం చేయగలరని ప్రార్థన. ఇట్లు తమ విధేయుడు",
   "Application for issue of caste certificate. I request you to issue the certificate to my son",
   "విషయం: పట్టాదారు పాస్ పుస్తకం మంజూరు గురించి అర్జీ",
   "Grievance petition submitted in Spandana / PGRS on {d} regarding encroachment",
 ],
 "court_order": [
   "IN THE HIGH COURT OF ANDHRA PRADESH AT AMARAVATI. WRIT PETITION No. {k} of 2025. ORDER",
   "Heard the learned counsel for the petitioner and the learned Government Pleader for Revenue.",
   "In the result, the writ petition is allowed / disposed of. No order as to costs. Interim orders if any shall stand vacated.",
   "The respondents are directed to consider the representation of the petitioner dated {d} and pass orders within four weeks.",
   "IN THE COURT OF THE JUNIOR CIVIL JUDGE, PENDURTHI. O.S. No. {k} of 2024. JUDGMENT",
   "హైకోర్టు ఉత్తర్వులు: పిటిషనర్ విజ్ఞప్తిని నాలుగు వారాల్లో పరిశీలించి తగు ఉత్తర్వులు జారీ చేయాలని ఆదేశించడమైనది",
   "Status quo shall be maintained by both parties till the next date of hearing.",
   "Common order in W.P. Nos. {k} and batch",
 ],
 "notice": [
   "NOTICE. Whereas it has come to the notice of the undersigned that you have encroached Government land in Sy.No {s}",
   "You are hereby directed to show cause within seven days from the receipt of this notice as to why action should not be taken",
   "షోకాజ్ నోటీసు: ఈ నోటీసు అందిన ఏడు రోజుల్లోగా సంజాయిషీ ఇవ్వవలసిందిగా ఆదేశించడమైనది",
   "LEGAL NOTICE under instructions from my client {n}, I hereby call upon you to",
   "Notice under Section 7 of the AP Land Encroachment Act 1905",
   "You are required to appear before the undersigned on {d} at 11.00 AM along with all relevant documents",
   "Form-A Notice of enquiry. Objections if any may be filed within 15 days of publication",
   "విచారణకు {d} తేదీన ఉదయం 11 గంటలకు అన్ని పత్రాలతో హాజరు కావలెను",
 ],
 "govt_order": [
   "GOVERNMENT OF ANDHRA PRADESH. ABSTRACT. Revenue (Lands-I) Department. G.O.Ms.No. {k} Dated: {d}",
   "Read the following: 1. G.O.Ms.No. {k}, Revenue, dated {d}. ORDER:",
   "(BY ORDER AND IN THE NAME OF THE GOVERNOR OF ANDHRA PRADESH)",
   "CIRCULAR. All the District Collectors in the State are requested to follow the instructions",
   "PROCEEDINGS OF THE DISTRICT COLLECTOR, VISAKHAPATNAM. Present: Sri / Smt. Rc.No. {k}/2025/C",
   "ఆంధ్రప్రదేశ్ ప్రభుత్వం - రెవెన్యూ శాఖ - జీ.ఓ.ఎంఎస్.నం. {k} తేదీ {d} - ఉత్తర్వులు",
   "Memo No. {k}/Rev/2025. Sub: Revenue - instructions - issued",
   "The Commissioner of Land Revenue shall take necessary action accordingly.",
 ],
 "certificate": [
   "GOVERNMENT OF ANDHRA PRADESH. INTEGRATED CERTIFICATE (Caste & Nativity & Date of Birth)",
   "This is to certify that Sri/Smt {n} S/o W/o D/o resident of {v} belongs to BC-D community",
   "INCOME CERTIFICATE. The annual income of the family from all sources is Rs. 72,000 (Rupees Seventy two thousand only)",
   "Residence certificate: certified that {n} is a permanent resident of {v} village",
   "Death certificate issued under Section 12/17 of the Registration of Births and Deaths Act, 1969",
   "కుల ధృవీకరణ పత్రం: {n} గారు {v} గ్రామ నివాసి, బీసీ-బి కులానికి చెందినవారని ధృవీకరించడమైనది",
   "Family member certificate. The following are the legal heirs of late {n}",
   "Certificate No. CRT0{k}. Valid until revoked. Digitally signed by Tahsildar",
 ],
 "land_record": [
   "ADANGAL / PAHANI. District: Visakhapatnam Mandal: Pendurthi Village: {v}. Survey No {s} Extent Ac 1.25 Khata No {k}",
   "ROR 1B. Record of Rights. Pattadar name {n}. Father name. Survey No {s}. Land nature: Patta. Water source: Rain fed",
   "పట్టాదారు పాస్ పుస్తకం / టైటిల్ డీడ్. ఖాతా నంబర్ {k} సర్వే నంబర్ {s} విస్తీర్ణం ఎ. 0.50 సెం.",
   "అడంగల్: గ్రామం {v}, సర్వే నెం {s}, అనుభవదారు {n}, పంట వివరాలు: వరి",
   "FMB sketch of Survey No {s}, {v} village, scale 1:5000",
   "Encumbrance Certificate for the period 01-01-2000 to {d}: no encumbrances found for Sy.No {s}",
   "Webland details: Classification Dry, Tax Rs 12.50, Enjoyer {n}",
   "Village map and 10(1) account extract for Survey No {s}",
 ],
 "letter": [
   "From: The Tahsildar, Pendurthi. To: The Revenue Divisional Officer, Visakhapatnam. Lr.No. {k}/2025/B Dated {d}",
   "Sir, Sub: Revenue - {v} village - Sy.No {s} - report called for - Reg. Ref: Your letter dated {d}",
   "I am to inform you that the matter has been examined and the following facts are submitted for favour of kind information",
   "Endorsement: The petitioner is informed that the request cannot be considered for the reasons stated",
   "కార్యాలయ లేఖ: తహసీల్దార్ వారి కార్యాలయం, పెందుర్తి. లే.నం. {k}/2025 తేదీ {d}",
   "This is for your information and necessary action. Yours faithfully, Tahsildar",
   "Copy to the Village Revenue Officer, {v} for necessary action",
   "Kindly furnish the para-wise remarks at the earliest",
 ],
 "report": [
   "ENQUIRY REPORT. I have visited the spot on {d} in the presence of the VRO and the villagers and found that",
   "Panchanama conducted at {v} village on {d} in the presence of the following witnesses",
   "Inspection report: the land in Sy.No {s} is under cultivation of {n} for the last 20 years",
   "విచారణ నివేదిక: స్థల పరిశీలన చేయగా సర్వే నంబర్ {s} లో ఆక్రమణ ఉన్నట్టు గమనించడమైనది",
   "Para-wise remarks on the writ petition: Para 1 - No remarks. Para 2 - Denied",
   "Statement of the petitioner recorded on {d}",
   "It is therefore recommended that the request may be considered",
   "Field verification report of the VRO and the Surveyor",
 ],
 "id_card": [
   "GOVERNMENT OF INDIA. Aadhaar. {n}. DOB: 12/08/1985. MALE. 4521 XXXX XXXX. Mera Aadhaar Meri Pehchaan",
   "INCOME TAX DEPARTMENT. GOVT. OF INDIA. Permanent Account Number Card. ABCDE1234F",
   "ELECTION COMMISSION OF INDIA. Elector Photo Identity Card. Name {n}. Father's name",
   "Rice card / Ration card No. WAP{k}. Head of the family {n}. Members 4",
   "భారత ప్రభుత్వం ఆధార్. {n}. పుట్టిన తేదీ",
   "Driving Licence. Union of India. Valid till 2035. Class of vehicle MCWG LMV",
   "Employee identity card. Revenue Department. Name {n}. Designation Deputy Tahsildar",
 ],
 "bill_receipt": [
   "RECEIPT. Received with thanks from {n} a sum of Rs. 500/- towards land revenue for the fasli 1434",
   "APEPDCL Electricity Bill. Service No {k}. Units consumed 142. Amount payable Rs 845. Due date {d}",
   "Challan. State Bank of India. Head of account 0029 Land Revenue. Amount Rs 1,250",
   "Tax invoice. GSTIN. Item. Qty. Rate. Amount. Total Rs 3,420",
   "మీసేవ రసీదు: సేవ - కుల ధృవీకరణ పత్రం, రుసుము రూ. 45, దరఖాస్తు సంఖ్య {k}",
   "Property tax receipt, GVMC. Assessment No {k}. Paid Rs 3,560 on {d}",
   "Cash memo. Thank you for shopping with us",
 ],
 "complaint": [
   "FIRST INFORMATION REPORT (Under Section 173 BNSS). P.S. Pendurthi. FIR No. {k}/2025",
   "Complaint: I {n} lodge this complaint against the following persons who trespassed into my land in Sy.No {s}",
   "To The Station House Officer. Sub: Complaint regarding threat and abuse by neighbours",
   "ఫిర్యాదు: నా పొలంలోకి అక్రమంగా ప్రవేశించి పంట నాశనం చేసిన వారిపై చర్యలు తీసుకోవలసిందిగా కోరుచున్నాను",
   "Consumer complaint before the District Consumer Commission",
   "Cyber crime complaint: money Rs 25,000 was debited fraudulently from my account on {d}",
 ],
}
FILL = ["", "Visakhapatnam District.", "Office of the Tahsildar.", "Dated {d}.", "Sy.No {s}.", "{v} village.", "Copy submitted.", "Signature.", "Page 1 of 2."]
def fill(t): return t.format(n=N(), v=V(), s=S(), d=D(), k=R.randint(10, 9999))
def examples():
    out = []
    for kind, phrases in KINDS.items():
        for _ in range(90):
            k = R.randint(1, 3); parts = R.sample(phrases, min(k, len(phrases)))
            parts += [R.choice(FILL)] * R.randint(0, 2); R.shuffle(parts)
            out.append((" ".join(fill(p) for p in parts).strip(), kind))
    R.shuffle(out); return out
