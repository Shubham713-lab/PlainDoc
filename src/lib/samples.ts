import type { CompareResult, IngestedDocument, SimplificationMode, SimplifiedOutput } from "./types";

export interface SampleDocumentBundle {
  id: string;
  badge: string;
  subtitle: string;
  document: IngestedDocument;
  precomputed: Record<SimplificationMode, SimplifiedOutput>;
}

const LEASE_TEXT = `RESIDENTIAL LEASE AGREEMENT — OAKRIDGE APARTMENTS (UNIT 4B)

1. TERM & AUTOMATIC RENEWAL. This Lease commences on January 1, 2027 and terminates on December 31, 2027 ("Initial Term"). Unless either party delivers written notice of non-renewal at least sixty (60) days prior to expiration, this Agreement shall automatically convert to a month-to-month tenancy at a rental rate equal to 115% of the Base Rent then in effect.

2. RENT, LATE CHARGES & UTILITIES. Tenant shall pay Base Rent of $2,150.00 per month on or before the 1st day of each calendar month. Rent received after 5:00 PM on the 5th day incurs a late fee of $125.00 plus $15.00 per additional day unpaid. Landlord supplies water and refuse collection; Tenant is solely responsible for electricity, natural gas, and internet services.

3. SECURITY DEPOSIT & DEDUCTIONS. Upon execution, Tenant deposits $3,225.00 (1.5 months' Base Rent). Landlord may deduct unpaid rent, damages exceeding ordinary wear and tear, and professional carpet cleaning fees if Tenant vacates with pets. Remaining funds shall be returned within thirty (30) days after surrender of keys and receipt of a forwarding address.

4. MAINTENANCE, ALTERATIONS & RIGHT OF ENTRY. Tenant shall promptly report plumbing or electrical defects in writing. Tenant shall not paint walls, install shelving anchored into studs, or sublet the Premises without prior written consent. Landlord may enter the Premises upon twenty-four (24) hours' notice for inspection or repairs, or immediately in the event of an emergency.

5. EARLY TERMINATION & LIQUIDATED DAMAGES. If Tenant terminates prior to December 31, 2027, Tenant agrees to pay an early termination fee equal to two (2) months' Base Rent ($4,300.00) in addition to forfeiting any prorated concessions granted at move-in.`;

const LAB_TEXT = `PATIENT LABORATORY PANEL — METABOLIC & LIPID SCREEN
Date Collected: December 18, 2026 | Fasting Status: 12 hours

LIPID PANEL:
- Total Cholesterol: 224 mg/dL   [Reference Range: < 200 mg/dL]  FLAG: HIGH
- LDL Cholesterol (Calculated): 146 mg/dL   [Reference Range: < 100 mg/dL]  FLAG: HIGH
- HDL Cholesterol: 48 mg/dL   [Reference Range: >= 40 mg/dL]  FLAG: NORMAL
- Triglycerides: 152 mg/dL   [Reference Range: < 150 mg/dL]  FLAG: BORDERLINE HIGH

GLYCEMIC & METABOLIC MARKERS:
- Fasting Glucose: 104 mg/dL   [Reference Range: 70 - 99 mg/dL]  FLAG: HIGH
- Hemoglobin A1c: 5.8%   [Reference Range: < 5.7%]  FLAG: PREDIABETES RANGE
- eGFR (Kidney Function): 94 mL/min/1.73m²   [Reference Range: >= 60]  FLAG: NORMAL
- Vitamin D, 25-Hydroxy: 21 ng/mL   [Reference Range: 30 - 100 ng/mL]  FLAG: LOW

PHYSICIAN NOTE: Follow up within 4–6 weeks to discuss dietary modifications, physical activity targets, and whether Vitamin D3 supplementation is appropriate. Repeat lipid and A1c testing recommended in 3–6 months.`;

const RESEARCH_TEXT = `ABSTRACT: SPARSE-ROUTE ATTENTION FOR LONG-CONTEXT DOCUMENT COMPREHENSION (2026)

Transformer architectures exhibit quadratic O(n²) memory and compute complexity with respect to sequence length n, severely constraining practical inference over full-length legal, scientific, and financial corpora. Existing linear approximations mitigate throughput bottlenecks but suffer measurable degradation on multi-hop retrieval tasks requiring exact cross-section grounding.

We introduce Sparse-Route Attention (SRA), a two-stage routing mechanism that partitions documents into semantic spans using lightweight learned boundary detectors, computes dense attention exclusively inside each span, and dynamically routes top-k bridge tokens (k = 16) across spans via locality-sensitive hashing.

Evaluated on DocBench-128K and MultiHop-Legal, SRA reduces peak GPU memory by 61.4% and speeds up time-to-first-token by 3.8× relative to FlashAttention-3 baselines, while retaining 98.7% of full-attention F1 accuracy. Ablations indicate performance drops sharply below k = 8 bridge tokens, whereas increasing k above 32 yields diminishing returns (< 0.3% F1 gain). Limitations include sensitivity to poorly OCR'd documents where span boundaries fragment prematurely.`;

const LEASE_PLAIN: SimplifiedOutput = {
  detectedCategory: "legal",
  categoryLabel: "Residential Rental Lease",
  readingDifficultyOriginal: "Complex",
  estimatedReadMinutesSaved: 9,
  tldr: "This is a 1-year apartment lease for $2,150/month starting Jan 1, 2027. Watch out for the 60-day notice rule (or rent jumps 15%), steep late fees, and a $4,300 penalty if you leave early.",
  takeaways: [
    "Rent is $2,150/month due on the 1st; late after 5 PM on the 5th ($125 + $15/day).",
    "You must give 60 days' written notice before ending the lease, or it auto-renews month-to-month at $2,472.50/month (+15%).",
    "Security deposit is $3,225 (1.5 months' rent), refunded within 30 days of moving out.",
    "Leaving early costs 2 months' rent ($4,300) plus any move-in discounts you got.",
    "Water and trash are included; you pay electricity, gas, and internet.",
  ],
  sections: [
    {
      title: "Lease Length & Auto-Renewal",
      reference: "Section 1",
      simplified: "Your lease runs from January 1 to December 31, 2027. If you don't send written notice at least 60 days before December 31 (by roughly November 1, 2027), it automatically turns into a month-to-month lease at 15% higher rent ($2,472.50/month).",
      keyPoints: ["12-month fixed term", "60-day written notice required", "Auto-renews at 115% of base rent"],
    },
    {
      title: "Rent, Late Fees & Utilities",
      reference: "Section 2",
      simplified: "Pay $2,150 on or before the 1st of every month. You have a grace period until 5:00 PM on the 5th—after that, you owe $125 plus $15 for every extra day it's late. You pay your own power, gas, and internet.",
      keyPoints: ["$2,150 due on the 1st", "Grace period ends 5 PM on the 5th", "Water & trash covered by landlord"],
    },
    {
      title: "Security Deposit",
      reference: "Section 3",
      simplified: "You put down $3,225 upfront. The landlord can keep part of it for unpaid rent, real damage (not normal wear), or carpet cleaning if you had pets. Whatever is left comes back within 30 days after you hand in your keys and share your new address.",
      keyPoints: ["$3,225 deposit (1.5× rent)", "Give a forwarding address at move-out"],
    },
    {
      title: "Rules, Repairs & Landlord Entry",
      reference: "Section 4",
      simplified: "Report leaks or electrical issues in writing. Ask first before painting, drilling heavy shelves into wall studs, or subletting. The landlord must give 24 hours' notice before entering—except during emergencies.",
      keyPoints: ["24-hour notice for non-emergency entry", "No subletting or painting without written OK"],
    },
    {
      title: "Breaking the Lease Early",
      reference: "Section 5",
      simplified: "Moving out before December 31, 2027 triggers a flat $4,300 fee (2 months' rent), and you may have to repay any move-in specials or free-rent promotions you received.",
      keyPoints: ["$4,300 early exit fee", "Move-in concessions may be clawed back"],
    },
  ],
  actionItems: [
    { task: "Pay security deposit ($3,225) at signing", dueDateOrTiming: "Before move-in", owner: "Tenant", priority: "high", reference: "Section 3" },
    { task: "Set up electricity, gas, and internet accounts", dueDateOrTiming: "By Jan 1, 2027", owner: "Tenant", priority: "high", reference: "Section 2" },
    { task: "Set a calendar reminder to send renewal/move-out notice", dueDateOrTiming: "Before Nov 1, 2027 (60 days prior)", owner: "Tenant", priority: "high", reference: "Section 1" },
    { task: "Provide forwarding address when returning keys", dueDateOrTiming: "At move-out", owner: "Tenant", priority: "medium", reference: "Section 3" },
  ],
  risks: [
    { title: "Automatic 15% Rent Hike", explanation: "Missing the 60-day notice window automatically converts you to month-to-month at $2,472.50/mo (+$322.50 extra each month).", severity: "high", reference: "Section 1" },
    { title: "High Early-Exit Penalty", explanation: "Breaking the lease early costs $4,300 plus repayment of any move-in discounts.", severity: "high", reference: "Section 5" },
    { title: "Daily Compounding Late Fee", explanation: "A single missed week adds $125 + $15/day on top of rent.", severity: "medium", reference: "Section 2" },
  ],
  glossary: [
    { term: "Liquidated damages", definition: "A pre-agreed fixed penalty you pay if you break a contract early.", analogy: "Like a flat cancellation fee on a flight instead of arguing over the airline's exact loss." },
    { term: "Ordinary wear and tear", definition: "Normal aging from living in a home (minor scuffs, faded paint) that the landlord cannot charge you for." },
    { term: "Prorated concessions", definition: "Discounts or free-rent days granted at move-in, calculated proportionally if you leave early." },
  ],
  keyMetrics: [
    { label: "Monthly Rent", value: "$2,150", context: "Due 1st of month" },
    { label: "Security Deposit", value: "$3,225", context: "1.5 months' rent" },
    { label: "Late Fee", value: "$125 + $15/day", context: "After 5th, 5 PM" },
    { label: "Early Exit Fee", value: "$4,300", context: "2 months' rent" },
  ],
  questionsToAsk: [
    "Does the landlord accept digital notice (email) for the 60-day non-renewal window, or only certified mail?",
    "Are there any move-in concessions mentioned in an addendum that could be clawed back if I leave early?",
    "How is 'ordinary wear and tear' documented during move-in inspection?",
  ],
  disclaimer: "This summary is for understanding only and is not legal advice. Consider having a qualified attorney review important contracts.",
};

const LAB_PLAIN: SimplifiedOutput = {
  detectedCategory: "medical",
  categoryLabel: "Metabolic & Lipid Blood Report",
  readingDifficultyOriginal: "Moderate",
  estimatedReadMinutesSaved: 6,
  tldr: "Your kidney function and 'good' HDL cholesterol look healthy, while LDL ('bad') cholesterol, blood sugar (A1c 5.8%), and triglycerides are slightly elevated, and Vitamin D is low—all common, manageable flags to review with your doctor.",
  takeaways: [
    "LDL ('bad') cholesterol is 146 mg/dL (target < 100) and total cholesterol is 224 mg/dL (target < 200).",
    "Fasting glucose (104) and A1c (5.8%) sit just inside the early prediabetes range.",
    "Vitamin D is low at 21 ng/mL (target 30–100 ng/mL).",
    "Good news: kidney function (eGFR 94) and HDL ('good') cholesterol (48) are both normal.",
    "Your doctor recommends a follow-up in 4–6 weeks and retesting in 3–6 months.",
  ],
  sections: [
    {
      title: "Cholesterol & Blood Fats (Lipid Panel)",
      reference: "Lipid Panel",
      simplified: "Your 'bad' cholesterol (LDL) is above the ideal mark, nudging total cholesterol up too. Triglycerides (blood fats linked to diet and sugar) are just 2 points above normal. Your 'good' cholesterol (HDL) is in a healthy range.",
      keyPoints: ["LDL: 146 (High)", "Total Cholesterol: 224 (High)", "Triglycerides: 152 (Borderline)", "HDL: 48 (Normal)"],
    },
    {
      title: "Blood Sugar & Kidney Health",
      reference: "Glycemic & Metabolic Markers",
      simplified: "Your 3-month average blood sugar (A1c) is 5.8%, just above the 5.7% prediabetes threshold, and fasting glucose is slightly above 99. Your kidneys are filtering well with an eGFR of 94.",
      keyPoints: ["A1c: 5.8% (Prediabetes range)", "Fasting Glucose: 104 (Mildly high)", "eGFR: 94 (Healthy kidney function)"],
    },
    {
      title: "Vitamin D & Next Steps",
      reference: "Physician Note",
      simplified: "Your Vitamin D level (21) is below normal, which is very common and easily treated. Your doctor wants to check in within 4–6 weeks to build a simple food, exercise, and supplement plan.",
      keyPoints: ["Vitamin D: 21 ng/mL (Low)", "Follow up in 4–6 weeks", "Repeat labs in 3–6 months"],
    },
  ],
  actionItems: [
    { task: "Schedule follow-up appointment with your doctor", dueDateOrTiming: "Within 4–6 weeks", owner: "Patient", priority: "high", reference: "Physician Note" },
    { task: "Ask before starting a Vitamin D3 dose", dueDateOrTiming: "At follow-up", owner: "Patient", priority: "medium", reference: "Physician Note" },
    { task: "Book repeat lipid panel and Hemoglobin A1c test", dueDateOrTiming: "In 3–6 months", owner: "Patient", priority: "medium", reference: "Physician Note" },
  ],
  risks: [
    { title: "Elevated LDL Cholesterol (146 mg/dL)", explanation: "Higher LDL over time can increase heart disease risk, so discussing lifestyle or treatment options early matters.", severity: "medium", reference: "Lipid Panel" },
    { title: "Early Prediabetes Range (A1c 5.8%)", explanation: "Just 0.1% above the normal cutoff—often reversible with diet, walking, and sleep improvements.", severity: "medium", reference: "Glycemic Markers" },
  ],
  glossary: [
    { term: "LDL Cholesterol", definition: "Often called 'bad' cholesterol because excess amounts can build up inside blood vessels." },
    { term: "Hemoglobin A1c", definition: "Shows your average blood sugar level over the past 2–3 months, rather than just one moment in time." },
    { term: "eGFR", definition: "An estimate of how smoothly your kidneys filter waste from your blood. Above 60 is generally healthy." },
  ],
  keyMetrics: [
    { label: "LDL Cholesterol", value: "146 mg/dL", context: "Normal < 100" },
    { label: "A1c", value: "5.8%", context: "Normal < 5.7%" },
    { label: "Vitamin D", value: "21 ng/mL", context: "Normal 30–100" },
    { label: "eGFR (Kidneys)", value: "94", context: "Normal >= 60" },
  ],
  questionsToAsk: [
    "Can we try diet and exercise changes for 3–6 months before considering medication for LDL?",
    "What exact daily dose of Vitamin D3 do you recommend for my level of 21 ng/mL?",
    "Which specific dietary changes would help lower both my triglycerides and A1c fastest?",
  ],
  disclaimer: "This summary is for educational understanding only and is not medical advice. Always interpret lab results with your healthcare provider.",
};

const RESEARCH_PLAIN: SimplifiedOutput = {
  detectedCategory: "research",
  categoryLabel: "AI / Computer Science Paper",
  readingDifficultyOriginal: "Very Technical",
  estimatedReadMinutesSaved: 12,
  tldr: "Researchers built a faster AI reading method (Sparse-Route Attention) that lets models read huge 128K-token documents using 61% less memory and 3.8× faster start times while keeping 98.7% of the accuracy.",
  takeaways: [
    "Standard AI slows down drastically on long documents because comparing every word to every other word grows quadratically.",
    "Sparse-Route Attention (SRA) splits documents into smart chunks and only shares 16 key 'bridge' clues between chunks.",
    "Cuts peak GPU memory by 61.4% and speeds up time-to-first-token by 3.8× compared to FlashAttention-3.",
    "Main catch: messy OCR scans confuse the chunk splitter and hurt quality.",
  ],
  sections: [
    {
      title: "The Problem",
      reference: "Paragraph 1",
      simplified: "Reading long legal or research documents is expensive for standard AI models because the work explodes as length grows. Earlier shortcuts made them faster, but worse at connecting clues spread across different pages.",
      keyPoints: ["Standard attention scales quadratically (O(n²))", "Fast approximations lose cross-section accuracy"],
    },
    {
      title: "The New Idea (SRA)",
      reference: "Paragraph 2",
      simplified: "Instead of comparing every word in the whole book to every other word, SRA groups text into meaningful sections, reads each section thoroughly, and passes just 16 summary 'bridge tokens' between sections.",
      keyPoints: ["Two-stage routing", "Dense attention within spans", "k = 16 bridge tokens across spans"],
    },
    {
      title: "Results & Trade-offs",
      reference: "Paragraph 3",
      simplified: "On long-document tests, SRA cut memory use by more than half and responded nearly 4× faster—losing only about 1.3% accuracy. It struggles most when sloppy scanned text breaks paragraphs in the wrong places.",
      keyPoints: ["61.4% lower peak GPU memory", "3.8× faster time-to-first-token", "98.7% of baseline F1 accuracy", "Sensitive to noisy OCR"],
    },
  ],
  actionItems: [
    { task: "Clean up OCR output before feeding scanned PDFs into SRA-style pipelines", owner: "ML Engineer", priority: "medium", reference: "Paragraph 3" },
    { task: "Keep bridge token budget between k = 8 and k = 32 (sweet spot k = 16)", owner: "Researcher", priority: "low", reference: "Paragraph 3" },
  ],
  risks: [
    { title: "OCR Error Sensitivity", explanation: "Poorly scanned documents cause bad span boundaries, reducing accuracy.", severity: "medium", reference: "Paragraph 3" },
  ],
  glossary: [
    { term: "Quadratic complexity O(n²)", definition: "If a document gets 10× longer, the computer has to do 100× more work.", analogy: "Like every guest at a party having to shake hands with every other guest." },
    { term: "Time-to-first-token", definition: "How long you wait before the AI starts typing its first word." },
    { term: "Bridge tokens", definition: "A handful of key idea markers that let separate chunks of text share context with each other." },
    { term: "F1 accuracy", definition: "A combined score (0–100%) balancing how complete and how accurate the model's answers are." },
  ],
  keyMetrics: [
    { label: "Memory Saved", value: "61.4%", context: "Peak GPU VRAM" },
    { label: "Speedup", value: "3.8×", context: "Time-to-first-token" },
    { label: "Accuracy Kept", value: "98.7%", context: "Relative F1 score" },
    { label: "Bridge Tokens", value: "k = 16", context: "Optimal budget" },
  ],
  questionsToAsk: [
    "How does SRA perform on multilingual or heavily tabular documents like financial spreadsheets?",
    "Does the paper release open-source training weights or Triton kernels?",
  ],
};

function makeEli5Variant(base: SimplifiedOutput, tldr: string, note: string): SimplifiedOutput {
  return {
    ...base,
    tldr,
    takeaways: [note, ...base.takeaways.slice(0, 4)],
  };
}

export const SAMPLE_DOCUMENTS: SampleDocumentBundle[] = [
  {
    id: "sample-lease",
    badge: "Legal",
    subtitle: "5-section apartment lease with fees & renewal traps",
    document: {
      id: "sample-lease",
      title: "Oakridge Apartments Lease (Unit 4B)",
      sourceType: "sample",
      mimeType: "text/plain",
      pageCount: 2,
      wordCount: LEASE_TEXT.split(/\s+/).length,
      extractedText: LEASE_TEXT,
      sampleId: "sample-lease",
      createdAt: "2026-12-23T00:00:00.000Z",
    },
    precomputed: {
      plain: LEASE_PLAIN,
      eli5: makeEli5Variant(
        LEASE_PLAIN,
        "You're renting an apartment for 1 year at $2,150/month. Tell them 2 months before the year ends if you want to leave—or they charge you extra!",
        "Think of the 60-day notice like raising your hand early before a school year ends."
      ),
      executive: {
        ...LEASE_PLAIN,
        tldr: "12-month lease ($25,800/yr base rent). Key financial exposures: $4,300 early exit fee, +15% auto-renewal uplift without 60-day notice, $125+$15/day late penalties.",
      },
      study: {
        ...LEASE_PLAIN,
        tldr: "Core contract mechanics covered: fixed-term vs. month-to-month holdover, liquidated damages, security deposit rules, and quiet-enjoyment notice periods.",
      },
    },
  },
  {
    id: "sample-lab",
    badge: "Medical",
    subtitle: "Blood test panel with cholesterol, A1c & Vitamin D",
    document: {
      id: "sample-lab",
      title: "Metabolic & Lipid Lab Panel",
      sourceType: "sample",
      mimeType: "text/plain",
      pageCount: 1,
      wordCount: LAB_TEXT.split(/\s+/).length,
      extractedText: LAB_TEXT,
      sampleId: "sample-lab",
      createdAt: "2026-12-23T00:00:00.000Z",
    },
    precomputed: {
      plain: LAB_PLAIN,
      eli5: makeEli5Variant(
        LAB_PLAIN,
        "Your kidneys are super happy! A few things—like cholesterol, blood sugar, and Vitamin D (the sunshine vitamin)—just need a small nudge with food, walks, and a doctor check-in.",
        "LDL is the 'sticky' cholesterol we want less of; HDL is the 'helper' cholesterol that cleans it up."
      ),
      executive: {
        ...LAB_PLAIN,
        tldr: "4 out-of-range markers (LDL 146, A1c 5.8%, Vitamin D 21, Triglycerides 152); kidneys normal (eGFR 94). Action: physician review in 4–6 weeks, retest in 3–6 months.",
      },
      study: {
        ...LAB_PLAIN,
        tldr: "Diagnostic breakdown of lipid ratios, HbA1c glycemic averaging, eGFR renal filtration, and 25-OH Vitamin D thresholds.",
      },
    },
  },
  {
    id: "sample-research",
    badge: "Research",
    subtitle: "Long-context AI attention paper abstract",
    document: {
      id: "sample-research",
      title: "Sparse-Route Attention (2026 Paper)",
      sourceType: "sample",
      mimeType: "text/plain",
      pageCount: 1,
      wordCount: RESEARCH_TEXT.split(/\s+/).length,
      extractedText: RESEARCH_TEXT,
      sampleId: "sample-research",
      createdAt: "2026-12-23T00:00:00.000Z",
    },
    precomputed: {
      plain: RESEARCH_PLAIN,
      eli5: makeEli5Variant(
        RESEARCH_PLAIN,
        "Instead of memorizing every single word in a huge book all at once, this new trick breaks the book into chapters and shares 16 sticky-note clues between chapters—making the AI way faster!",
        "Imagine reading a 500-page book with sticky notes instead of trying to keep all 500 pages open on one desk."
      ),
      executive: {
        ...RESEARCH_PLAIN,
        tldr: "SRA cuts GPU memory 61.4% and speeds TTFT 3.8× on 128K-token docs at 98.7% baseline F1. Watch-out: fragile on noisy OCR inputs.",
      },
      study: {
        ...RESEARCH_PLAIN,
        tldr: "Key concept: replacing O(n²) global self-attention with intra-span dense attention + LSH-routed top-k bridge tokens.",
      },
    },
  },
];

export function getSampleById(id: string): SampleDocumentBundle | undefined {
  return SAMPLE_DOCUMENTS.find((s) => s.id === id);
}

export const SAMPLE_COMPARISON: {
  id: string;
  titleA: string;
  titleB: string;
  result: CompareResult;
} = {
  id: "sample-lease-compare",
  titleA: "Oakridge Lease (2026 v1)",
  titleB: "Oakridge Lease (2027 Renewal)",
  result: {
    summary:
      "The 2027 renewal raises base rent by $100/month and introduces stricter exit and renewal terms (double the notice window, a higher month-to-month markup, and a steeper early-termination fee). The one positive change removes the separate $45/month surface parking fee.",
    verdict: "caution",
    verdictLabel: "Read closely — 4 tougher terms, 1 fee removed",
    changedMetrics: [
      { label: "Monthly rent", before: "$2,050", after: "$2,150", impact: "worse" },
      { label: "Non-renewal notice", before: "30 days", after: "60 days", impact: "worse" },
      { label: "Auto-renewal rate", before: "105% of rent", after: "115% of rent", impact: "worse" },
      { label: "Early exit fee", before: "1 mo ($2,050)", after: "2 mo ($4,300)", impact: "worse" },
      { label: "Surface parking fee", before: "$45/mo", after: "Included ($0)", impact: "better" },
    ],
    changes: [
      {
        title: "Monthly base rent increased by $100",
        category: "modified",
        impact: "worse",
        before: "$2,050.00/month ($24,600/year)",
        after: "$2,150.00/month ($25,800/year)",
        explanation:
          "Your annual rent rises by $1,200/year (4.9%). Factoring in the removed parking fee ($540/year), the net annual increase is $660/year.",
        reference: "Section 2",
      },
      {
        title: "Early termination penalty more than doubled",
        category: "modified",
        impact: "worse",
        before: "1 month's Base Rent ($2,050)",
        after: "2 months' Base Rent ($4,300) + prorated concessions",
        explanation:
          "Leaving before Dec 31, 2027 now costs $2,250 more upfront, plus any move-in discounts may be clawed back.",
        reference: "Section 5",
      },
      {
        title: "Non-renewal notice doubled to 60 days",
        category: "modified",
        impact: "worse",
        before: "Written notice at least 30 days prior to expiration",
        after: "Written notice at least 60 days prior to expiration",
        explanation:
          "You have to decide a full month earlier (around Nov 1 instead of Dec 1) if you plan to move out.",
        reference: "Section 1",
      },
      {
        title: "Month-to-month auto-renewal surcharge tripled",
        category: "modified",
        impact: "worse",
        before: "105% of Base Rent ($2,152.50/mo)",
        after: "115% of Base Rent ($2,472.50/mo)",
        explanation:
          "Missing the 60-day notice window now adds $322.50/month extra instead of $102.50/month.",
        reference: "Section 1",
      },
      {
        title: "Pet carpet-cleaning deduction added",
        category: "added",
        impact: "worse",
        after: "Landlord may deduct professional carpet cleaning fees if Tenant vacates with pets.",
        explanation:
          "Even without visible damage, having a pet allows an automatic cleaning deduction from your $3,225 deposit.",
        reference: "Section 3",
      },
      {
        title: "Separate surface parking fee removed",
        category: "removed",
        impact: "better",
        before: "$45.00/month for one uncovered surface space",
        explanation:
          "One uncovered surface parking space is now bundled into base rent, saving $540 over the 12-month term.",
        reference: "Section 2",
      },
    ],
    unchangedHighlights: [
      "Water and trash collection are still included; tenant pays electricity, gas, and internet.",
      "24-hour advance notice requirement for non-emergency landlord entry is unchanged.",
      "30-day security deposit return timeline after handing back keys is unchanged.",
      "Grace period remains through 5:00 PM on the 5th of each month.",
    ],
    recommendation:
      "Before signing, ask to keep the 30-day notice window and cap the early-exit fee at 1 month's rent—both are common renewal negotiation points.",
    disclaimer:
      "This comparison is for understanding only and is not legal advice. Consider reviewing binding agreements with a qualified attorney.",
  },
};
