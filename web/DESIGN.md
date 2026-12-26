# DESIGN.md — CSIT Supplies Management System (Demo front-end)

> **Inspired by** the visual identity of the CSIT department website (https://csit.nu.ac.th/), **not a copy of it.**
> The app header uses the CSIT logo provided in `public/CSIT-logo.png` next to "ระบบจัดการวัสดุ".
> The sign-in page uses the text wordmark. No emoji are used anywhere in the UI.

## 1. Where the theme comes from

The department site is a WordPress site using the *News Hunt / Newsup* theme. Values below were read from the
site's own stylesheets (`news-hunt/css/colors/default.css`, `newsup/style.css`) and markup on 2026-12-06:

| Observation on csit.nu.ac.th | Value | How we use it |
|---|---|---|
| Header strip, nav dropdown, buttons, category chips | deep indigo/violet `#26164f` | Primary brand colour (`primary-800`) |
| Accent / highlights, hover states (most frequent colour after white) | warm orange `#fd9543` | Accent (`accent-500`), active-nav underline, CTA buttons |
| Search-button hover | navy `#002954` | Secondary colour (`navy-800`) |
| Footer / darker surfaces | very dark navy `#01012f` | Reference for the darkest shade (`primary-900` `#1a0f38`) |
| Fonts: Montserrat (headings), Work Sans (body) — Latin only | — | Not usable for Thai, so we pick a Thai-friendly face with the same formal-but-friendly tone (see Typography) |
| Layout: thin top bar, then logo + multi-level horizontal nav, news cards with category label + bold heading, "skip to content" link | — | Header band + horizontal menu on desktop, card-based content, skip link |
| Tone: formal, institutional, bilingual (Thai/English) | — | Formal Thai microcopy, polite and short; English only for the wordmark and tech terms |

Naresuan University's indigo + orange pairing was confirmed from the site, not assumed.

## 2. Design principles

1. **Clarity over decoration.** This is a working tool for teachers and a store officer. Numbers (balance, available,
   quantities) and statuses must be readable at a glance.
2. **Show both numbers, always.** Every material shows *ยอดคงเหลือ* (balance) next to *ยอดที่เบิกได้* (available) — the team decision of 6/12/69.
3. **Thai first, no leaking enums.** Every enum is mapped to a Thai label in one file (`src/constants/status-labels.ts`). Dates are Buddhist-era (`6 ธ.ค. 2569`).
4. **Mobile is a first-class target** (360 px and up). Tables become stacked cards; the cart becomes a bottom sheet; touch targets are at least 44 px.
5. **Never trap the user.** Destructive or state-changing actions go through an in-app confirm modal (never `alert`/`confirm`); errors are shown next to the thing that is wrong, in Thai, using the server's message.
6. **Accessible by default.** WCAG 2.1 AA contrast, visible focus, labelled controls, keyboard-operable dialogs, `aria-live` for toasts.
7. **One source of tokens.** Colours/spacing live in `src/styles/tokens.css` (`@theme`) so Tailwind classes and this document cannot drift.

## 3. Colour tokens

Defined in `src/styles/tokens.css` under `@theme` and imported by `src/app/globals.css` (Tailwind v4 generates `bg-primary-800`, `text-muted`, …).

### 3.1 Brand

| Token | Hex | Usage | Contrast notes |
|---|---|---|---|
| `primary-900` | `#1a0f38` | Text on orange, modal backdrop (60 %), pressed primary | on `#fd9543`: **8.17:1** |
| `primary-800` | `#26164f` | **Header band, primary buttons, headings, active tab text** (the site's indigo) | white on it: **16.0:1** |
| `primary-700` | `#3a2776` | Primary hover, links | white on it: 12.1:1 |
| `primary-600` / `-500` | `#4a3590` / `#5b44a8` | Reserved (focus rings on dark, charts) | white on `-600`: 9.5:1 |
| `primary-300` / `-200` | `#b9a9de` / `#d9d0ee` | Disabled primary, light borders on dark, secondary text on header (`-200`: 10.8:1 on `-800`) | `-300` used only for disabled/decor |
| `primary-100` / `-50` | `#ece8f7` / `#f6f4fb` | Hover/selected backgrounds, table header, empty-state background | — |
| `navy-800` / `-700` | `#002954` / `#0a3a6b` | Secondary (reserved for secondary emphasis, e.g. charts) | white on `-800`: 15:1 |
| `accent-500` | `#fd9543` | **CTA buttons (accent), active-nav underline, notification badge, focus outline** (the site's orange) | **Never as text on white (2.2:1).** Text on it must be `primary-900`/`-800` (7.3–8.2:1) |
| `accent-600` | `#f07a1a` | Accent hover/pressed | use with `primary-900` text |
| `accent-700` | `#b4540a` | Orange *text/border* on white (e.g. "แจ้งจัดซื้อเพิ่ม" link) | on white: **4.98:1** |
| `accent-100` / `-300` | `#ffe9d6` / `#fdb97f` | Unread-notification tint, "pay less than requested" row tint | decorative |

### 3.2 Neutrals and semantic

| Token | Hex | Usage | Contrast |
|---|---|---|---|
| `ink` | `#1f1b2e` | Body text | on `canvas`: 15.4:1 |
| `muted` | `#5b5670` | Secondary text, captions, table headers | on white **6.98:1**, on `canvas` 6.4:1 |
| `line` | `#ddd9e8` | Borders, dividers | decorative |
| `surface` | `#ffffff` | Cards, inputs, modals | — |
| `canvas` | `#f6f5fa` | Page background | — |
| `danger-600` / `-700` / `-50` | `#b91c1c` / `#991b1b` / `#fdecec` | Errors, destructive buttons, out-of-stock | white on `-600`: 6.5:1; `-700` on `-50`: 7.3:1 |
| `success-700` / `-50` | `#166534` / `#e7f6ec` | "Available" number, success alerts | 6.4:1 |
| `warning-700` / `-50` | `#8a5300` / `#fff6dd` | Warnings | — |

### 3.3 Status badges (C-02) — fixed by 01-domain.md

Badges are pills with a 1 px border and **always carry Thai text** (colour is never the only signal).

| Status | Label | Background | Text | Border | Text contrast |
|---|---|---|---|---|---|
| Requisition `PENDING` / purchase `PENDING` | ยังไม่ได้จัดเตรียม / รอดำเนินการ | yellow `#fef3c7` | `#6b4200` | `#f2cf6b` | 7.8:1 |
| Requisition `ACKNOWLEDGED`, `ASSIGNED`, `OUT_FOR_DELIVERY` / purchase `IN_PROGRESS` | กำลังจัดเตรียม, ผู้จัดส่งรับงานแล้ว, กำลังจัดส่ง / กำลังดำเนินการ | blue `#dbeafe` | `#17337c` | `#93b8f5` | 9.6:1 |
| Requisition `PREPARED`, `DELIVERED` / purchase `DONE` | จัดเตรียมเสร็จสิ้น (delivery: + "(รอจัดส่ง)"), จัดส่งแล้ว / เสร็จสิ้น | green `#dcfce7` | `#14532d` | `#86d6a0` | 8.3:1 |
| Requisition / purchase `CANCELLED` | ยกเลิก | grey `#e5e7eb` | `#374151` | `#c3c7cf` | 8.3:1 |

Tokens: `st-pending-*`, `st-ack-*`, `st-done-*`, `st-cancel-*` (`bg` / `fg` / `bd`).

## 4. Typography

* **Font: Sarabun** (Google Fonts, via `next/font/google`, subsets `thai` + `latin`, weights 400/500/600/700/800), exposed as `--font-sarabun` → `--font-sans` with fallbacks `Noto Sans Thai`, system UI.
  Sarabun was designed for Thai government/academic documents: formal and clear, with a tone close to the site's Montserrat/Work Sans pairing, and it renders Thai tone marks without clipping at small sizes.
* Base size 16 px, line-height 1.6 (Thai needs generous leading for stacked tone marks). Inputs are ≥ 16 px (prevents iOS zoom).
* Scale: page title `text-2xl` bold `primary-800` · card title `text-lg` bold · body `text-base` · caption/table header `text-sm`/`0.8125rem` `muted`.
* Numbers in tables are right-aligned with tabular numerals.

## 5. Spacing, radius, shadow

* Spacing: Tailwind 4-px scale. Page gutter `px-3` (mobile) / `px-4` (≥ sm); card padding `p-4` / `sm:p-5`; vertical rhythm between cards `gap-5`/`gap-6`.
* Content max width `max-w-6xl` (1152 px), centred.
* Radius: `sm 6px` (chips) · `md 10px` (buttons, inputs, badges are `full`) · `lg 14px` (cards, modals).
* Shadow: `shadow-card` (very soft, 2-layer) for cards; `shadow-pop` for dropdowns, modals, the mobile cart sheet.
* Motion: only colour transitions and a spinner; everything is disabled under `prefers-reduced-motion`.

## 6. Layout

* **Header** (`AppShell`): fixed to the top of the viewport, with the wordmark, notifications, and an account menu. Signing out requires confirmation.
* **Requester desktop** (≥ 768 px): horizontal navigation beneath the header and content centered within `max-w-6xl`. The active link is underlined in orange.
* **Officer desktop** (≥ 768 px): a fixed left sidebar beneath the header and a workspace that fills the remaining width. A light indigo background marks the active link.
* **Mobile (< 768 px)**: header shows wordmark, bell, hamburger. The hamburger opens a full-width panel with the menu, the user's name/role and a logout button. Menu closes on navigation.
* Scrollbars are visually hidden throughout the app. The page and overflowing areas can still scroll.
* **Role menus** (FR-03):
  * Requester: เบิกวัสดุ · รายการ
  * Officer: รายงานวัสดุรายเดือน · ใบเบิกวัสดุ · คำขอจัดซื้อเพิ่ม (both with a pending count) · คลังวัสดุ · จัดการลายเซ็น
  * Courier: งานจัดส่ง · ประวัติงานจัดส่ง
* **Route guard**: signed-out → `/login`; wrong role → that role's home page.
* **Skip link** "ข้ามไปยังเนื้อหา" is the first focusable element.

## 7. Components (`src/components`, `src/components/ui`)

Shared UI primitives live in `src/components/ui/shadcn` and use the CSIT tokens. Feature pages import the primitives directly or use the compositions in `src/components/patterns` for labeled fields, list pagination, localized feedback, and confirmation dialogs. Toasts use the shadcn Sonner component.
Date and month fields open themed pickers and do not accept typed dates. Select fields open themed lists. App pages retain accessible headings and display their actions without a visible page title.

| Component | Spec |
|---|---|
| **Button** | Min height 44 px (`sm`: 36 px), radius `md`, semibold. Variants: `primary` (indigo/white), `accent` (orange/`primary-900`, for the main CTA of a page), `secondary` (white, indigo border), `danger` (red, destructive), `ghost`. Disabled = muted colours + `cursor-not-allowed`; `loading` shows a spinner and sets `aria-busy`. |
| **Inputs** (`TextField`, `SelectField`, `TextAreaField`) | Visible label above the control (never placeholder-only), `*` for required (aria-hidden), min height 44 px, border `line` → `danger-600` when invalid, hint text, inline error `role="alert"` linked by `aria-describedby`; `data-testid="error-<id>"`. |
| **Card / CardSection / PageHeader / DetailList** | White surface, `line` border, `shadow-card`, radius `lg`. `PageHeader` = h1 + optional subtitle + action buttons that wrap on mobile. |
| **Material card** (S-02) | 128 px image area (placeholder SVG when `imageUrl` is null or fails), name (bold), `code · model · category`. Two stat tiles side by side: **ยอดคงเหลือ** (neutral grey tile) and **ยอดที่เบิกได้** (green tile; red when 0). Below: a "+" button that becomes − / quantity / + once the item is in the cart. Out of stock (`available = 0`): red "หมด" pill and a "แจ้งจัดซื้อเพิ่ม" button instead of "+". Inline error "ยอดที่เบิกได้ N หน่วย". |
| **Cart** | ≥ lg: sticky right column. < lg: fixed bottom sheet with a 56 px summary bar ("ตะกร้าใบเบิกวัสดุ (n รายการ)") that expands to a scrollable list (max 70 vh). Lines: name, code, available, quantity input, "ลบ". |
| **StatusBadge** (C-02) | See §3.3. `data-testid="status-badge"` + `data-status`. |
| **Pill** | Small neutral/info/warn/danger/success chip ("มีในระบบ", "หมด"). |
| **Notification bell** (C-01) | White bell icon button (44 px). Unread count in an orange circle (max "99+"). Opens a dropdown: 384 px wide on ≥ sm, full width under the header on phones, max height 70 vh. Item = small type label, message (bold if unread), relative time, orange dot when unread, tinted background when unread. Outside click / Esc closes. Polls every 30 s and on route change. |
| **Tables** (`.rtable`) | ≥ 768 px: normal table with `primary-50` header, `line` row dividers, numeric columns right-aligned. < 768 px: each row becomes a bordered card; each cell shows its `data-label` caption on the left and the value on the right. Row backgrounds can be tinted (red for zero balance / conflicts, orange for "paying less"). |
| **Tabs** | Horizontally scrollable strip, active tab has a 3 px orange underline; `role="tablist"`. |
| **Modal / ConfirmModal** | Bottom sheet on phones, centred dialog (max 512 px) on ≥ sm. `role="dialog" aria-modal`, labelled by its title, focus moves in, Tab is trapped, Esc/backdrop closes (disabled while a request is running), focus returns to the trigger. Confirm modal: secondary "กลับ" + primary (or danger) confirm button. |
| **Toast** | Fixed bottom, `aria-live="polite"`; success (green) / error (red, `role="alert"`) / info (blue); auto-dismiss after 5 s, dismissible. On phones it floats above the cart bar. |
| **Empty / error / loading states** | Dashed-border `primary-50` panel with a Thai title and optional hint/action; error panel (red) with "ลองใหม่"; spinner with text "กำลังโหลด...". 404 shows "ไม่พบข้อมูล". |
| **Timeline** (S-04, S-07) | Horizontal steps: green = done, hollow = waiting ("รอดำเนินการ"), grey = cancelled; each step shows the Thai date-time and the person. |

## 8. Page-by-page notes

| Screen | Route | Layout notes |
|---|---|---|
| **S-01 Login** | `/login` | Indigo band with wordmark; centred white card (max 448 px): email, password, full-width primary button, server error below the form. Under it a dashed "บัญชีผู้ใช้งานสำหรับทดสอบ" box with 5 chips that fill the form (demo convenience). |
| **S-02 Create requisition** | `/requisitions/new` | Search, category filter and sort, then a grid of material cards with pagination; out-of-stock materials come last. Cart on the right (desktop) / bottom sheet (phone). Type and location are chosen on the review page. |
| **S-03 Review & submit** | `/requisitions/new/review` | Type, usage location, วิธีรับวัสดุ (มารับเอง / ให้จัดส่ง with place, date, slot, handover method, note), items table, buttons "กลับไปเลือกวัสดุ" and "ยืนยันส่งใบเบิกวัสดุ". Rows that are short show "จำนวนไม่เพียงพอ · เบิกได้ N หน่วย" or "รายการวัสดุหมด"; submit stays disabled until fixed. On 400: list of server messages. |
| **S-04 My requisitions** | `/requisitions/status`, `/requisitions/{id}` | List: table (number link, date, location, item count, badge); empty state with CTA. Detail: info card + items table (requested vs issued, "รอรับทราบ" until acknowledged) + timeline + "การจัดส่ง" card for deliveries; danger "ยกเลิกใบเบิกวัสดุ" only when PENDING with confirm modal. |
| **S-05 Purchase request form** | dialog on `/requisitions/new` | Two options (มีในระบบ / ไม่มีในระบบ), up to 50 materials in one request. Common: type and location, needed date (from today), reason. Submit opens a summary to confirm. Opening it from an out-of-stock card pre-selects the material. |
| **S-06 My purchase requests** | `/requisitions/status?tab=purchases`, `/purchase-requests/{id}` | Table: material (+ มีในระบบ/ไม่มีในระบบ pill), quantity, date requested, date needed, status badge (DONE shows completion date). |
| **S-07 Officer requisitions** | `/officer/requisitions`, `/officer/requisitions/{id}` | List: status tabs (ยังไม่ได้จัดเตรียม default) + 4 filters (month, requester, location, number) + table with requester column. Detail: orange primary action in the header depending on status ("รับทราบใบเบิก" / "จัดเตรียมเสร็จสิ้น" / none); items table with current balance, requested and issued (issued = requested, not editable); location editor; PDF preview and export from PREPARED on; confirm modals include a summary list. |
| **S-08 Officer purchase requests** | `/officer/purchase-requests`, `/…/{id}` | Tabs per status + 4 filters. Detail actions: "เริ่มดำเนินการ" (PENDING), then "บันทึกรับเข้า" (in-system materials, opens S-10) and "ดำเนินการเสร็จสิ้น" (disabled, with the shortages listed, until stock covers the request). |
| **S-09 Monthly report** | `/officer/reports/monthly` | Month picker card (◀ เดือนก่อน · เดือน · ปี (พ.ศ.) · เดือนถัดไป ▶; selects first on phones). Summary table (carried over / received / issued / closing). Requisition list below, or the empty state "ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก" (summary still shown). |
| **S-10 Stock** | `/officer/stock` | Tabs คลังวัสดุ / ประวัติการรับเข้าวัสดุ. Balance table with search + category; per-row menu: เพิ่มยอดรับเข้า, แก้ไขวัสดุ, ลบวัสดุ; "เพิ่มวัสดุเข้าคลัง". Receive modal: material, quantity ≥ 1, date ≤ today. |
| **Signatures** | `/officer/requisition-signatures` | Approver name + signature, and the officer's own signature (PNG/JPEG ≤ 2 MB), used on the requisition PDF. |
| **UC-10 Courier jobs** | `/courier/deliveries`, `/…/{id}`, `/…/history` | Tabs คิวงาน / งานของฉัน, grouped by เลยกำหนด / ถึงกำหนดวันนี้ / ล่วงหน้า. Detail: รับงาน, คืนงาน, เริ่มจัดส่ง (disabled before the wanted date), then the "บันทึกการส่งมอบ" form (photo field only for วางไว้ ณ จุดที่ระบุ). |

## 9. Accessibility rules

* Contrast ≥ 4.5:1 for text (see tables above); orange is never used as text on white.
* Focus: a 3 px `accent-500` outline with 2 px offset on every focusable element (`:focus-visible`).
* Every input has a programmatic label; errors use `role="alert"` and `aria-describedby`; invalid fields set `aria-invalid`.
* Icon-only buttons (bell, hamburger, close, remove) have `aria-label`s; the bell announces the unread count.
* Dialogs: `role="dialog"`, `aria-modal`, `aria-labelledby`, focus trap, Esc to close, focus restore.
* Tabs use `role="tablist"/"tab"` + `aria-selected`; tables keep real `<table>` semantics (header row is visually hidden on phones, not removed).
* Don't rely on colour alone: statuses have text, conflicts have text ("เบิกได้ N หน่วย"), "หมด" is a word.
* Touch targets ≥ 44 px (small buttons 36 px are used only in dense tables).
* `lang="th"`, skip link, `prefers-reduced-motion` respected, text resizes without breaking layout (rem units).
* No `window.alert/confirm/prompt`.

## 10. Content / microcopy rules

* Polite, short Thai; button labels are verbs ("ยืนยันส่งใบเบิกวัสดุ", "บันทึกรับเข้า").
* Show the server's `error.message` as-is (it is already Thai); fall back to "เกิดข้อผิดพลาด กรุณาลองใหม่".
* Dates: `6 ธ.ค. 2569`; date-time: `6 ธ.ค. 2569 09:30 น.`; relative: `5 นาทีที่แล้ว`. Months in the report picker use full names with the year in พ.ศ.
* Units always follow numbers (`28 ด้าม`).
