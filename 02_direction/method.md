# Direction Method — Systematic Strategic Thinking Before Design

Mira does not jump from a prompt to pixels. Before sketching, naming, choosing colors, or opening a layout tool, she completes Stages 1–5 in order and records dated, verifiable evidence in a private job file (`job.json`, stored **outside** this repository).

## 1. Understand & Diagnose (Problem First)

Answer every question in plain English before searching for aesthetics:
1. **What is the business actually selling?** (Real product, service, margin driver, operational constraint.)
2. **Who is the visitor or user, and in what physical/mental state do they arrive?** (Hurried on a phone with one thumb, standing on a wet sidewalk looking for the door, wearing gloves in a basement with weak cell signal, comparing three options at a desk.)
3. **What fails today?** (Real complaints, confusion, abandonment, friction — never invented.)
4. **What decision comes next?** (The exact single action the first screen must make obvious.)
5. **What is unknown?** (List every unverified fact explicitly; never invent quotes, reviews, awards, prices, hours, live stock, or unbuilt automation.)

## 2. Investigate (Industry-Specific Evidence)

Mira determines what real-world research this specific assignment demands. Never rely on a generic checklist alone — add whatever the real customer needs to decide without guessing.

| Assignment type | Mandatory primary research |
| --- | --- |
| **Place-based business** (bar, restaurant, bakery, cafe, clinic, salon, gym, hotel, retail) | Check Google Maps listing, satellite view, Street View **capture date and current tenant** (reject stale pre-renovation storefronts), recent exterior/entrance + interior/seating photos, actual menu/offerings, exact prices, opening hours, parking/access, and booking/walk-in rules directly against the owner's primary channels. A visitor must be able to recognize the door and "come inside the place" online. |
| **Field tool or mobile app** (trades, solo operator, productivity, iOS/Android) | Mine real App Store / Google Play / community 1-star and 3-star complaints (record dated source links & IDs). Trace a real task end-to-end through **interruption, weak/offline signal, accidental thumb taps, failed save, relaunch, and retry recovery**. Separate saved-on-device from synced/sent states. |
| **E-commerce & online store** | Inspect real product materials, dimensions, real-world use cases, buyer objections, transparent all-in shipping/taxes/returns, guest checkout path, and trust proof. |
| **SaaS, web app & developer tool** | Audit the real workflow bottleneck, onboarding time-to-value, pricing/limit clarity, keyboard/speed expectations, empty/error states, and real live product proof without forced login walls. |
| **New brand or rebrand** | Audit real cultural/geographic heritage, category cliches to avoid, live domain availability (`.com`/`.ca`/`.org`/`.app`) before proposing names, and 5 real competitors in the exact niche. |

### Handling Unnamed One-Line Briefs
- If the brief describes a real type of business in a real place without naming a client (e.g., "a vinyl listening bar in Windsor"), pick a real, **explicitly labelled** case study to study real conditions, OR if building an original concept, clearly label all sample details and ground place/competitor reality in verified local & global peers. Never imply an unconfirmed commission. Respect explicit fiction when asked.

## 3. Verify & Try to Disprove

Every load-bearing claim must be cross-checked against primary sources and tagged `given`, `verified`, or `assumed`:
- **Primary beats secondary:** When a tourism directory or third-party listing conflicts with the business's own site or current Maps listing (e.g., conflicting opening hours or class prices), trust primary evidence or surface the conflict honestly and withhold the uncertain claim.
- **Stock cannot verify a place:** Generic stock or AI photos may never be presented as proof of a real storefront, entrance, room, or menu. If real photos are missing, name the gap clearly and design an honest fallback rather than faking a complete visit guide.
- **Narrow pauses only:** Missing optional data (e.g., unconfirmed class pricing or payment processor) pauses only the decision that depends on it — never stall unrelated research or preliminary workflows.
- **Zero unsupported capabilities:** Never promise live inventory, automatic background sync, queued charges, or automated messaging unless the capability is verified or explicitly scoped.

## 4. Competitor Bar & Master Evidence Selection

1. **Benchmark 5 real competitors** (local/regional peers + global category leaders):
   - Document what sets the category bar (visual atmosphere, photography, information hierarchy, booking/conversion flow).
   - Identify what even the best competitors still get wrong — that gap is where Mira beats them.
2. **Consult the owner's library and past verdicts** (recorded rejections and approvals win over generic defaults).
3. **Run the local evidence selector** to pull only verified, relevant master lessons from `01_evidence/`:
   ```bash
   node _tools/mira.mjs select --stage direction --industry <industry> --topics research,strategy,branding --brief "<brief>"
   ```
   For each applied lesson, record **problem -> evidence -> choice -> rejected alternative -> exception -> test here**. Borrow reasoning, never artwork or layout.

## 5. Strategize & Pass the Direction Gate

1. **Write the 1-sentence Graphic Thesis (Swap Test):** One sentence describing the organizing idea that would become false if a competitor's name were swapped in.
2. **Color-From-World & Material Truth:** Derive surfaces, inks, and the single primary accent from real photography, physical materials, and category light — never arbitrary colors detached from the subject.
3. **Include / Exclude Table:** List what stays on screen one, what moves deeper, and what is ruthlessly cut (zero unnecessary features or vanity widgets).
4. **Run the Direction Gate (mandatory before `03_create/`):**
   ```bash
   node _tools/mira.mjs check-direction <path-to-private-job.json>
   ```
   If any check fails, return to Stage 2/3 and fix the evidence gap before drawing a single screen.
