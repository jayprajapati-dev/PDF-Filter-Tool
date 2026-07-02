# Universal PDF-to-Filter Tool — Product Spec

## 1. Core Idea (One Line)

User koi bhi table-wala PDF upload karta hai → system automatically columns detect karta hai → user se poochta hai "kaunse columns filter banaane hain, kaunse sirf dikhane hain" → system ek premium, multi-filter searchable table UI generate kar deta hai.

---

## 2. Complete User Flow (Step-by-Step)

### STAGE A — Landing Page (Before Upload)

**Kya dikhna chahiye:**
- Clean hero section: "Apna PDF Table ko Searchable Website Bana do — 30 Second Mein"
- Bada, obvious drag-and-drop upload box (center stage, poora attention isi pe)
- Neeche 3 chhote icons se "How it works": Upload → Choose Filters → Share/Use
- 1-2 example screenshots ya GIF (ek before-PDF, ek after-filterable-table) — trust build karega
- Supported file info: "PDF with tables, text-based (not scanned)"

**Design feel:** Jaise Notion ya Linear ka landing page — bahut white space, ek hi strong call-to-action, koi clutter nahi.

**Missing cheez jo log bhool jaate hain:** Upload se pehle hi user ko bata do PDF kaisa chahiye (text-based, not scanned image) — warna failure ke baad frustration hoga.

---

### STAGE B — Upload Ho Raha Hai (Processing State)

**Kya dikhna chahiye:**
1. File drop/select hote hi turant progress indicator (spinner nahi, step-based progress bar):
   - "PDF padh rahe hain..." (10%)
   - "Tables dhoondh rahe hain..." (40%)
   - "Columns detect kar rahe hain..." (75%)
   - "Taiyar!" (100%)
2. Agar PDF bada hai (50+ pages) to estimated time dikhao
3. Background thoda blur/dim ho jaaye, upload box center mein loading state dikhaye

**Error states (bahut zaroori, log yahi miss karte hain):**
- PDF scanned/image-based nikla → "Ye PDF scanned image lag raha hai, text detect nahi hua. OCR support jald aa raha hai." + option "phir bhi try karein"
- PDF mein koi table structure nahi mila → "Table format detect nahi hua. Kya aap manually columns select karna chahenge?" (fallback option)
- PDF corrupt/password protected → clear error message + retry option
- Bahut bada file (jaise 200+ pages) → "Bada file hai, thoda time lagega" warning pehle hi

---

### STAGE C — Column Detection & Filter Selection (Sabse Important Screen)

Ye tumhara **core differentiator** hai — isi pe sabse zyada polish chahiye.

**Kya dikhna chahiye:**
1. Detected table ka **preview** (top 5-10 rows) dikhao — user ko confidence aaye ki sahi data nikla
2. Har column ke neeche 3 choice ke saath ek chhota card/row:
   - **Filter banao** (dropdown/checkbox filter is column pe)
   - **Sirf dikhao** (column table mein rahe but filter na bane)
   - **Hide karo** (column bilkul chhupa do)
3. System khud bhi **smart guess** kare — jaise agar column mein sirf 5-10 unique repeating values hain (jaise "Branch", "Category", "Round") to automatically "Filter banao" pre-select kare. Agar column mein har row unique value hai (jaise "Name", "Roll No") to "Sirf dikhao" pre-select kare.
4. Ek live preview panel side mein — jaise jaise user filter choices badalta hai, waise hi preview update ho ki filter UI kaisa dikhega

**Missing cheez:** Column ka naam agar PDF mein ajeeb ho (jaise "Col_3" ya blank) to user ko rename karne do — "Is column ka naam kya rakhna hai?"

**Design feel:** Jaise Airtable/Notion ka "configure your view" panel — drag handles, toggle switches, clean icons (funnel icon for filter, eye icon for show, eye-slash for hide).

---

### STAGE D — Final Filterable Website (After Configuration)

**Layout:**
- **Left sidebar (ya top bar mobile pe):** saare selected filters — dropdowns/checkboxes/search boxes, jo columns choose kiye the
- **Main area:** table/card view mein data, real-time filter hote hi update
- **Top:** ek global search bar bhi (sabhi columns mein search kare, filters ke alawa)
- **Result count:** "234 results mile" jaisa live counter — bahut important, user ko pata chale filter kaam kar raha hai

**Multiple filters ek saath (jo tumne mention kiya tha):**
- Sab filters AND logic se combine hone chahiye (Branch=CE AND Category=General AND Round=1)
- Ek "Clear all filters" button top pe
- Selected filters ke chips/tags dikhao top pe (jaise "Branch: CE ✕", "Round: 1 ✕") — user ek click mein hata sake

**Missing cheezein jo log bhool jaate hain:**
- **Empty state:** agar filters se 0 results aaye to "Koi result nahi mila, filters change karein" — blank white screen nahi dikhana
- **Mobile responsive:** filters sidebar mobile pe bottom-sheet ya collapsible drawer banau — desktop sidebar mobile pe bekaar lagegi
- **Sort option:** column pe click karke sort (ascending/descending) — bahut expect karte hain users
- **Export/Share:** filtered result ko CSV download ya link share karne ka option (agar kisi ne specific filter laga ke apne dost ko bhejni ho result)
- **Loading skeleton:** jab filter apply ho raha ho to table ka loading skeleton dikhao, sudden blank na ho

---

## 3. Premium/Human UI Theme — Design Principles

Tumne pucha "pro premium human theme kaisa hona chahiye" — yahan concrete rules:

1. **Whitespace zyada rakho** — cramped table mat banao, rows ke beech breathing room do
2. **Font:** ek clean sans-serif (Inter, Manrope, ya system font) — Hindi/Gujarati content ho to Noto Sans support rakho
3. **Color palette:** 1 primary color (jaise deep blue ya teal) + neutrals (grays) + 1 accent (jaise orange highlight for active filters). Rainbow colors mat use karo.
4. **Micro-interactions:** filter select karte hi smooth transition (results fade in, na ki sudden jump), hover states har clickable cheez pe
5. **Dark mode** — agar time ho to add karo, aajkal expected feature hai
6. **Icons over text jahan possible ho** — funnel for filter, X for clear, download for export — universal recognition
7. **Consistent spacing system** — 8px grid follow karo (padding/margin sab multiples of 8)
8. **Real feedback states:** button click pe loading spinner, success pe checkmark tick, error pe red inline message — kabhi silent fail mat hone do

---

## 4. Missing Features Checklist (Jo Log Bhool Jaate Hain)

- [ ] Multiple PDF uploads compare karna (do alag round ka data side-by-side)
- [ ] Saved filters / bookmarkable URL (filter state URL mein save ho, taaki link share ho sake)
- [ ] "Recently used" ya history — agar user baar baar same PDF process karta hai
- [ ] Accessibility — keyboard navigation, screen reader labels
- [ ] Data privacy note — "aapka PDF hamare server pe store nahi hota" (agar client-side hai to trust badhega)
- [ ] Print-friendly view filtered results ka

---

## 5. Technical Scope Recap (Pichli Discussion Se)

- **Frontend-only client-side** possible hai clean text PDFs ke liye (pdf.js + JS table parsing logic)
- Scanned/messy PDFs ke liye backend + OCR chahiye hoga (future phase)
- Zero AI runtime cost — sirf parsing logic, AI ki zaroorat sirf messy PDF detection improve karne ke liye future mein
- Filter state client-side JS mein (jaise Excel filter logic)

---

## 6. Suggested Build Order

1. Upload + basic table extraction (already tumne kiya hai ek baar)
2. Column detection + filter/show/hide selection screen (Stage C) — **ye sabse unique part hai, isi pe focus karo pehle**
3. Filter UI + multi-filter combine logic (Stage D)
4. Polish — empty states, mobile responsive, loading states
5. Export/share feature
6. (Future) OCR support for scanned PDFs
