// 🏞️ (2 Jan, the owner: "assigned land can't be sold — good; heirs can get mutation — good; but the NEW law: if eligible,
// they apply under the G.O., get freehold, and THEN can transact — put that too, in full shape, and think of every route")
// Habit's checked guide to Andhra Pradesh land: for each kind of land, what the person MAY do, what they may NOT do, the
// route (where to apply, who decides, the appeal and its time) and today's position. Given to every brain (Gemini, the
// open brains, our own) with a land question, the same way as the local facts, so no brain answers from memory alone.
// Each entry: when (words that bring it in), points (short, certain lines; G.O. numbers only from the official papers the
// owner gave or the official gazette). Add an entry when a new G.O. or judgment comes; the list is open.
const GUIDE = [
  { id: "assigned", when: /assign|అసైన్|d[\s.-]*form|డి[\s.-]*ఫారం|డీ ఫారం|dkt|డీకేటీ|పట్టా.*ప్రభుత్వం ఇచ్చ|ప్రభుత్వ.*ఇచ్చిన.*భూమి|government (?:gave|granted)|land (?:given|granted) by (?:the )?government|poT act|prohibition of transfer/i,
    points: [
      "Assigned land (D-Form / DKT patta given by Government to the landless poor) is governed by the A.P. Assigned Lands (Prohibition of Transfers) Act, 1977 (Act 9 of 1977).",
      "Under that Act a sale, gift, mortgage or agreement of sale of assigned land (other than the routes below) is void; the Tahsildar can resume the land and restore it to the assignee or heirs, or take it back for Government.",
      "Assigned land passes to the assignee's legal heirs by inheritance. The heirs apply for succession mutation (pattadar name change) under the A.P. Rights in Land and Pattadar Pass Books Act, 1971 through the village Sachivalayam / Mee-Seva, with the death certificate, family member (legal heir) certificate and a no-objection from the other heirs.",
      "Daughters have an equal share with sons in the father's property (Hindu Succession Act as amended in 2005); one heir cannot sell or agree to sell the others' shares, and an agreement of sale signed by one heir does not bind the other heirs.",
      "FREEHOLD (the new route): the 1977 Act was amended by Act 35 of 2023 (27.10.2023) so that agricultural land assigned 20 or more years ago can become freehold; G.O.Ms.No.596, Revenue (Lands-I), dated 19.12.2023 gave the procedure. Once the land is declared freehold and Webland shows it as 'Patta (Freehold)', the owner may sell, gift or mortgage it like patta land.",
      "Freehold route: the assignee or the heirs in possession apply through the village/ward Sachivalayam (SGSW) → the Tahsildar enquires (possession, proof of assignment, year of assignment, land classification) and recommends → the Revenue Divisional Officer / Sub-Collector approves or rejects → Webland is changed. In Municipal Corporation areas (e.g. GVMC) the decision is the Government's, not the RDO's. Appeal against the freehold order: to the Joint Collector within 60 days.",
      "Today's position: registrations of freehold lands were kept in abeyance from 10.08.2024 for verification; the later orders (G.O.Ms.No.588 and the CCLA memo of 26.10.2026) opened registration for eligible lands — freehold granted as per law, eligible lands whose proceedings are not yet issued, patta lands wrongly shown as assigned, and assignments of 2006 or earlier — and kept in abeyance: grants against the Act, lands where the assignee or heirs are NOT in possession, assignments without additional proof, and irregular registrations already done.",
      "Never freehold: water bodies (tank, kunta, vagu, canal) and similar community land, unless the classification was already changed by due process; an assignment found bogus or not traceable is enquired first.",
      "Ex-servicemen: land assigned to them may be sold after 10 years from the assignment (G.O.Ms.No.1117, Revenue, dated 11.11.1993; G.O.Ms.No.279, Revenue (Assignment-I), dated 04.07.2016) — they apply for deletion from the 22-A list.",
      "So the full answer to 'can I sell assigned land?': not as such; BUT (1) heirs get it by succession mutation, (2) if assigned 20+ years ago and the heirs are in possession, apply for freehold first, (3) after the freehold order and the Webland change, all the owners (every heir, or after a registered partition) can sell; an earlier agreement by one heir is not valid; (4) an ex-serviceman's land after 10 years. Check the year of assignment and possession before anything is paid."
    ] },
  { id: "22a", when: /22[\s-]*\(?a\)?|prohibit(?:ed|ory) (?:list|properties)|నిషేధిత జాబితా|నిషేధ జాబితా|రిజిస్ట్రేషన్ (?:కావట్లేదు|చేయట్లేదు|ఆగిపో)/i,
    points: [
      "Section 22-A of the Registration Act, 1908: the Sub-Registrar will not register documents of properties in the prohibited list (Government, assigned, endowment, waqf, ceiling-surplus lands and those attached by orders).",
      "To get land removed: apply through Mee-Seva / the Sachivalayam for deletion from the 22-A list with the title papers (patta, sale deeds, ROR-1B, Adangal, link documents); the Tahsildar enquires and reports, the District Collector / Joint Collector decides and informs the Registration department.",
      "Under G.O.Ms.No.723 (04.12.2026), for agricultural land the prohibition covers only the sub-division, extent and khata shown in the list, not the whole survey number; the rest, when it is patta with the right name and extent, can be registered (not for endowment and waqf lands).",
      "A deletion application not decided is a ground for the High Court to direct a decision within a time, usually after hearing the applicant."
    ] },
  { id: "mutation", when: /mutation|మ్యుటేషన్|మ్యూటేషన్|పేరు మార్పు|పట్టా మార్పు|pattadar|పట్టాదార్|passbook|పాస్ ?బుక్|ror|1-?b|webland|వెబ్‌?ల్యాండ్|succession|వారసు|heir/i,
    points: [
      "Mutation (name change in the revenue records) is under the A.P. Rights in Land and Pattadar Pass Books Act, 1971: apply through Mee-Seva / the Sachivalayam with the sale deed or the death certificate and family member certificate; the Tahsildar gives notice to the affected persons, hears objections and passes an order.",
      "Appeal against the Tahsildar's mutation order: to the Revenue Divisional Officer under Section 5(5) within 60 days; revision: to the Joint Collector under Section 9.",
      "A pending civil suit does not by itself stop mutation (A.P. High Court Division Bench, W.A. 536/2025, August 2026) unless a court has restrained it; the entry is subject to the civil court's decree. Title disputes are decided only by the civil court.",
      "Before any record change the Tahsildar must serve notice on every affected person and upload the served copy (CCLA circular, 02.01.2026)."
    ] },
  { id: "govtland", when: /poramboke|పోరంబోకు|ప్రభుత్వ భూమి|government land|encroach|ఆక్రమణ|tank bed|చెరువు|కుంట|వాగు|దారి|burial|శ్మశాన/i,
    points: [
      "Government land (poramboke: road, tank, vagu, burial ground, grazing land) cannot be bought, sold or regularised by private persons; an occupier can be evicted under the A.P. Land Encroachment Act, 1905 after notice (Section 6/7) and hearing.",
      "Water bodies and community lands must be protected for the village (Supreme Court: Hinch Lal Tiwari, 2001; Jagpal Singh, 2011) — they are not assigned or regularised.",
      "House-site regularisation of unobjectionable Government land is possible only under the Government's current scheme orders and not for objectionable lands (water bodies, roads, burial grounds)."
    ] }
];

/** The guide lines for this question ("" when it is not about land). */
function block(q) {
  const s = String(q || "");
  if (!/భూమి|భూమ|land|పట్టా|patta|ఎకరా|acre|సర్వే|survey|sy\.?\s*no|రిజిస్ట్ర|registr|అమ్మ|sell|sale|కొన|buy/i.test(s) && !GUIDE.some(g => g.when.test(s))) return "";
  const hit = GUIDE.filter(g => g.when.test(s));
  if (!hit.length) return "";
  // a question about selling / buying land that names no kind of land still gets the assigned-land and 22-A routes
  return "Habit's land guide (Andhra Pradesh, checked; give the person EVERY route that applies — what is not allowed, what IS possible, where to apply, who decides, the appeal and its time, today's position — in simple words):\n" +
    hit.map(g => g.points.map(p => "- " + p).join("\n")).join("\n");
}
module.exports = { block, GUIDE };
