# DESIGN.md — CSIT Supplies Management System (Demo front-end)

> **Inspired by** the visual identity of the CSIT department website (https://csit.nu.ac.th/), **not a copy of it.**
> The app header uses the CSIT logo provided in `public/CSIT-logo.png` next to "ระบบจัดการวัสดุ".
> The sign-in page uses the text wordmark; the browser tab uses `src/app/icon.png`. No emoji are used anywhere in the UI.

## 1. Where the theme comes from

The department site is a WordPress site using the *News Hunt / Newsup* theme. Values below were read from the
site's own stylesheets (`news-hunt/css/colors/default.css`, `newsup/style.css`) and markup on 2026-12-06:

| Observation on csit.nu.ac.th | Value | How we use it |
|---|---|---|
| Header strip, nav dropdown, buttons, category chips | deep indigo/violet `#26164f` | Primary brand colour (`primary-800`) |
| Accent / highlights, hover states (most frequent colour after white) | warm orange `#fd9543` | Accent (`accent-500`): active-nav underline, CTA buttons, focus outline |
| Search-button hover | navy `#002954` | Secondary colour (`navy-800`), defined but not used yet |
| Footer / darker surfaces | very dark navy `#01012f` | Reference for the darkest shade (`primary-900` `#1a0f38`) |
| Fonts: Montserrat (headings), Work Sans (body) — Latin only | — | Not usable for Thai, so we pick a Thai-friendly face with the same formal-but-friendly tone (see Typography) |
| Layout: thin top bar, then logo + multi-level horizontal nav, news cards with category label + bold heading, "skip to content" link | — | Header band + horizontal menu on desktop, card-based content, skip link |
| Tone: formal, institutional, bilingual (Thai/English) | — | Formal Thai microcopy, polite and short; English only for the wordmark and tech terms |

Naresuan University's indigo + orange pairing was confirmed from the site, not assumed.

## 2. Design principles

1. **Clarity over decoration.** This is a working tool for teachers, a store officer, couriers and the department head. Numbers (balance, available,
   quantities) and statuses must be readable at a glance.
2. **Show both numbers, always.** Every material shows its balance (*คงเหลือ*) and its available quantity (*เบิกได้*, or *ยอดที่เบิกได้* in messages) — the team decision of 6/12/69.
3. **Thai first, no leaking enums.** Every enum is mapped to a Thai label in one file (`src/constants/status-labels.ts`). Dates are Buddhist-era (`6 ธ.ค. 2569`).
4. **Mobile is a first-class target** (360 px and up). Tables become stacked cards; the cart becomes a bottom sheet; main controls are at least 44 px high (see §9 for the compact exceptions).
5. **Never trap the user.** Destructive actions, and actions that cut stock or finish a request, go through an in-app confirm modal (never `alert`/`confirm`); errors are shown next to the thing that is wrong, in Thai, using the server's message.
6. **Accessible by default.** WCAG 2.1 AA contrast, visible focus, labelled controls, keyboard-operable dialogs, `aria-live` for toasts.
7. **One source of tokens.** Colours, radii and shadows live in `src/styles/tokens.css` (`@theme`), shell sizes in `src/app/globals.css`, so Tailwind classes and this document cannot drift.

## 3. Colour tokens

Defined in `src/styles/tokens.css` under `@theme` and imported by `src/app/globals.css` (Tailwind v4 generates `bg-primary-800`, `text-muted`, …).

There are two themes. The app currently runs the **purple** one, the CSIT palette in §3.1 and §3.2. The **orange** theme uses `#ff8b4a` for the header, `#ff793e` for primary actions, and `#fbf9f7` for the workspace; its header and filled actions use dark text. Its overrides live in the `data-theme="orange"` rule in `src/styles/tokens.css`. `ACTIVE_THEME` in `src/app/layout.tsx` selects the theme and its browser theme color; there is no switch in the UI. Semantic and status colours (§3.2, §3.3) are shared by both.

Components on the header, on the drawer, or using the primary action colour take these role tokens, never a palette colour directly:

| Token | Used for | Purple (active) | Orange |
|---|---|---|---|
| `brand-bar` | Header, drawer, sign-in band | `primary-800` `#26164f` | `#ff8b4a` |
| `brand-bar-foreground` | Text and icons on it; at 10–15 % as hover and active background | `#ffffff` (16.0:1) | `#291912` (7.3:1) |
| `brand-bar-muted` | Inactive menu links, role, department name | `primary-200` `#d9d0ee` (10.8:1) | `#572c19` (5.1:1) |
| `brand-bar-badge` | Notification count, drawer counts, CSIT text mark (text `primary-900`) | `accent-500` `#fd9543` (8.2:1) | `#fff5ee` (15.7:1) |
| `brand-bar-danger` | "ออกจากระบบ" in the drawer | `danger-50` `#fdecec` (14.0:1) | `#63190a` (5.4:1) |
| `nav-indicator` | Underline of the active header link | `accent-500` | `brand-bar-foreground` |
| `primary-action` / `-foreground` | Primary button, active tab on "ประวัติ" | `primary-800` / white (16.0:1) | `#ff793e` / `#291912` (6.5:1) |

### 3.1 Original CSIT brand palette

| Token | Hex | Usage | Contrast notes |
|---|---|---|---|
| `primary-900` | `#1a0f38` | Text on orange, modal and drawer backdrop (60 %) | on `#fd9543`: **8.17:1** |
| `primary-800` | `#26164f` | **Header band, drawer and primary buttons (through the role tokens above), headings, active tab text** (the site's indigo). Primary button hover is this colour at 90 % | white on it: **16.0:1**; at 90 % on white: 12.1:1 |
| `primary-700` | `#3a2776` | Links in tables, category name and icons, active bar of the demand chart | white on it: 12.1:1; on `primary-50`: 11.1:1 |
| `primary-600` / `-500` | `#4a3590` / `#5b44a8` | `-500`: bars of the demand chart, selected choice-card border, field focus edge, moving line in the timeline. `-600`: bars on the department head's pages, and state budget (งบประมาณแผ่นดิน) in the fund comparison | white on `-600`: 9.5:1, on `-500`: 7.4:1; `-600` bar on its `-50` track: 8.7:1 |
| `primary-300` / `-200` | `#b9a9de` / `#d9d0ee` | `-300`: hover and dashed borders, image placeholder icon. `-200`: `brand-bar-muted` | `-200` on `-800`: 10.8:1; `-300` is decorative only |
| `primary-100` / `-50` | `#ece8f7` / `#f6f4fb` | Hover/selected backgrounds, table header, detail-card header, segmented tabs, empty-state background | `muted` on `-50`: 6.4:1 |
| `navy-800` / `-700` | `#002954` / `#0a3a6b` | Secondary (reserved, no current use) | white on `-800`: 14.5:1 |
| `accent-500` | `#fd9543` | **CTA buttons (accent), active-nav underline, notification and count badges, active status-tab underline, focus outline** (the site's orange). On the head's pages: revenue (เงินรายได้) in the fund comparison, budget bar from 80 % used, hovered month bar | **Never as text on white (2.2:1).** Text on it must be `primary-900`/`-800` (7.3–8.2:1). As a bar on `primary-50` it is only 2.0:1, so the figure is always written beside it |
| `accent-600` | `#f07a1a` | Accent hover, unread dot in the notification list | `primary-900` on it: 6.4:1 |
| `accent-700` | `#b4540a` | Orange *text* on white ("ดูตะกร้า" / "ซ่อน" on the phone cart bar) | on white: **4.98:1** |
| `accent-100` / `-300` | `#ffe9d6` / `#fdb97f` | `-100`: unread-notification tint, purchase-request stat icon. `-300`: reserved | decorative |

### 3.2 Original neutrals and shared semantic colours

| Token | Hex | Usage | Contrast |
|---|---|---|---|
| `ink` | `#1f1b2e` | Body text | on `canvas`: 15.4:1 |
| `muted` | `#5b5670` | Secondary text, captions, table headers | on white **6.98:1**, on `canvas` 6.4:1 |
| `line` | `#ddd9e8` | Borders, dividers | decorative |
| `surface` | `#ffffff` | Cards, inputs, modals | — |
| `canvas` | `#f6f5fa` | Page background | — |
| `danger-600` / `-700` / `-50` | `#b91c1c` / `#991b1b` / `#fdecec` | Errors, destructive buttons, out-of-stock (stock row tint `-50`), over budget | white on `-600`: 6.5:1; `-700` on `-50`: 7.3:1 |
| `success-700` / `-50` | `#166534` / `#e7f6ec` | "เบิกได้" number, budget remaining, completed timeline steps, success alerts | on white 7.1:1, on `-50` 6.4:1 |
| `warning-700` / `-50` | `#8a5300` / `#fff6dd` | Low stock: row tint and pill in the stock table, numbers and stat icon in the report and overview. Also the missing-value icon on the review page and the "no budget set" note | `-700` on `-50`: 5.9:1, on white 6.3:1 |

### 3.3 Status badges (C-02) — fixed by 01-domain.md

Badges are pills with a 1 px border and **always carry Thai text** (colour is never the only signal). They are used in lists and in the officer's purchase request detail. The requester's detail pages show the status as an icon and `primary-800` text instead (see `RequestDetailLayout` in §7).

| Status | Label | Background | Text | Border | Text contrast |
|---|---|---|---|---|---|
| Requisition `PENDING` / purchase `PENDING` | ยังไม่ได้จัดเตรียม / รอดำเนินการ | yellow `#fef3c7` | `#6b4200` | `#f2cf6b` | 7.8:1 |
| Requisition `ACKNOWLEDGED`, `ASSIGNED`, `OUT_FOR_DELIVERY` / purchase `IN_PROGRESS` | กำลังจัดเตรียม, ผู้จัดส่งรับงานแล้ว, กำลังจัดส่ง / กำลังดำเนินการ | blue `#dbeafe` | `#17337c` | `#93b8f5` | 9.6:1 |
| Requisition `PREPARED`, `DELIVERED`, `RECEIVED` / purchase `DONE` | จัดเตรียมเสร็จสิ้น (delivery: + "(รอจัดส่ง)"), จัดส่งแล้ว, รับวัสดุแล้ว / เสร็จสิ้น | green `#dcfce7` | `#14532d` | `#86d6a0` | 8.3:1 |
| Requisition / purchase `CANCELLED` | ยกเลิก | grey `#e5e7eb` | `#374151` | `#c3c7cf` | 8.3:1 |
| Redemption `PENDING` / `HANDED_OVER` / `CANCELLED` | รอรับของ / มอบแล้ว / ยกเลิก | the yellow, green and grey rows above | | | |

Tokens: `st-pending-*`, `st-ack-*`, `st-done-*`, `st-cancel-*` (`bg` / `fg` / `bd`).

## 4. Typography

* **Font: Sarabun** (Google Fonts, via `next/font/google`, subsets `thai` + `latin`, weights 400/500/600/700/800), exposed as `--font-sarabun` → `--font-sans` with fallbacks `Noto Sans Thai`, system UI.
  Sarabun was designed for Thai government/academic documents: formal and clear, with a tone close to the site's Montserrat/Work Sans pairing, and it renders Thai tone marks without clipping at small sizes.
* Base size 16 px, line-height 1.6 (Thai needs generous leading for stacked tone marks). Inputs are ≥ 16 px (prevents iOS zoom).
* Scale: visible page title (sign-in, profile, 404) `text-2xl` bold `primary-800` (profile: `text-xl` on phones) · card title `text-lg` bold · detail-page heading `text-base` bold with the reference number in `text-sm` · body `text-base`, tables and detail lists on detail pages `text-sm` · caption/table header `text-xs`–`0.8125rem` `muted`.
* Numbers in tables are right-aligned with tabular numerals.

## 5. Spacing, radius, shadow

* Spacing: Tailwind 4-px scale. Page gutter `--app-page-gutter` = `clamp(1rem, 3vw, 3rem)` for the header, footer and requester pages; the officer and head workspace uses `p-2.5` / `sm:p-3`. Card padding defaults to `p-4` / `sm:p-5`; dense cards use `p-2`–`p-3`. Gap between cards: `gap-3` / `sm:gap-4` on requester detail pages, `gap-2.5` on the review page, `gap-2` on officer pages, `gap-4` on the head's overview, breakdown and yearly pages.
* Content fills the available width. Only small forms are capped and centred: sign-in and 404 `max-w-md` (448 px), profile `max-w-xl` (576 px).
* Radius: `sm 6px` for menu items and drawer links, `md 10px` for buttons, inputs and tables, `card 8px` for cards, `lg 14px` for dialogs, popovers and empty states. Badges, quantity steppers, toasts and the material search box use `full`.
* Shadow: `shadow-card` (very soft, 2-layer) for cards; `shadow-pop` for dropdowns, popovers, dialogs, the drawer and the mobile cart sheet.
* Motion:
  * Colour transitions on hover, and a spinner while loading.
  * Navigation drawer: slides in from the right in 300 ms (`cubic-bezier(0.22, 1, 0.36, 1)`) and out in 220 ms (`ease-in`), with the backdrop fading over the same time.
  * Status timeline: the current step pulses, and a `primary-500` highlight travels along the line to the next step (1.8 s loop).
  * Other dialogs, popovers and dropdowns open without animation.
  * Under `prefers-reduced-motion` the drawer and timeline animations do not run, and every other animation or transition is cut to 0.01 ms.

## 6. Layout

* **Shell** (`AppShell`): the app fills the viewport height (`100dvh`) and content scrolls inside it, below the header. "เบิกวัสดุ" scrolls as one page including the footer; so do "ประวัติ" and the review page below 768 px. On wider screens, lists and detail pages scroll inside their own panels. The head's overview, breakdown and yearly pages scroll as one page.
* **Header** (`AppHeader`): fixed, 68 px high, `brand-bar` background, no bottom border. Left: CSIT logo, plus the system and department names from 768 px. Right: notification bell, then the account menu or the hamburger. Signing out always requires confirmation ("ออกจากระบบ" / "อยู่ต่อ").
* **Footer**: one centred `muted` line under requester and courier pages. Officer and head pages have no footer.

| Role | Menu on wide screens | Below that breakpoint |
|---|---|---|
| Requester, courier | ≥ 1280 px (`xl`): links with icons centred in the header, 2 px `nav-indicator` underline (orange) on the active link | Hamburger opens the right-hand drawer |
| Officer, department head | ≥ 768 px (`md`): fixed left sidebar beneath the header, `primary-50` background on the active link | Hamburger opens the right-hand drawer |

* **Sidebar** (officer and head, `hasSidebar(role)` in `src/lib/nav.ts`): 216 px wide (240 px from 1280 px), titled "เมนูสำหรับเจ้าหน้าที่พัสดุ" or "เมนูหัวหน้าภาควิชา". The button "ย่อแถบด้านข้าง" / "ขยายแถบด้านข้าง" collapses it to a 64 px icon rail, where labels become tooltips and the officer's counts sit on the icons. It opens expanded after a reload.
* **Drawer**: `brand-bar` background, full height, at most 320 px wide and always leaving 32 px of the page visible. Top to bottom: "เมนูหลัก" with a close button, the user's name and role, the menu links (pending counts for the officer), then "ออกจากระบบ". The active link has a 15 % `brand-bar-foreground` background. It closes on navigation, Esc, a tap on the backdrop, or when the window grows past the breakpoint.
* **Account menu**: shown where the drawer is not. The trigger shows the name, role and a user icon. The dropdown shows the name and role, the role's menu links (requester and courier only), and "ออกจากระบบ" in red.
* Scrollbars are visually hidden, except for thin ones on the report chart and low-stock list. Every area can still scroll.
* **Role menus** (FR-03):
  * Requester: เบิกวัสดุ · ประวัติ · แต้มสะสม · โปรไฟล์ (narrower gap between the four tabs below 1536 px)
  * Officer: รายงานวัสดุรายเดือน · ใบเบิกวัสดุ · คำขอจัดซื้อเพิ่ม (both with a count) · คลังวัสดุ · ของขวัญ (count of pending handovers) · จัดการลายเซ็น
  * Courier: งานจัดส่ง · ประวัติงานจัดส่ง
  * Department head: ภาพรวม · แยกตามผู้เบิก/สถานที่ · รายงานวัสดุรายเดือน · รายงานรายปี (no counts)
* **Route guard**: signed-out → `/login`; wrong role → that role's home page.
* **Skip link** "ข้ามไปยังเนื้อหา" is the first focusable element.

## 7. Components (`src/components`, `src/components/ui`)

Shared UI primitives live in `src/components/ui/shadcn` and use the CSIT tokens. Feature pages import the primitives directly or use the compositions in `src/components/patterns` for labeled fields, list pagination, localized feedback, and confirmation dialogs. Toasts use the shadcn Sonner component.
Date and month fields open themed pickers and do not accept typed dates. Select fields open themed lists. List and work pages keep their `h1` for screen readers only and show their actions without a visible page title; detail pages, the review page and the profile page show theirs.

| Component | Spec |
|---|---|
| **Button** | Min height 44 px (`sm`: 36 px, `lg`: 48 px, `icon`: 44 × 44 px), radius `md`, semibold. Variants: `default` (`primary-action`: indigo/white), `accent` (orange/`primary-900`, for the main CTA of a page), `outline` (white, indigo border), `secondary` (`primary-50`), `destructive` (red), `ghost`, `link`. Disabled = 50 % opacity + `cursor-not-allowed`; `loading` shows a spinner and sets `aria-busy`. |
| **Inputs** (`TextField`, `SelectField`, `TextAreaField`) | Visible label above the control (never placeholder-only), `*` for required (aria-hidden), min height 44 px, border `line` → `danger-600` when invalid, hint text, inline error `role="alert"` linked by `aria-describedby`; `data-testid="error-<id>"`. |
| **Card / CardSection / DetailList** | White surface, `line` border, `shadow-card`, radius `card`. `CardSection` = optional `h2` title + actions that wrap. `DetailList` = `dl` with a `muted` label above each value. |
| **PageHeader / PageBackLink** | `PageHeader` = screen-reader-only `h1` + optional action buttons. `PageBackLink` = 32 px arrow button; its label is the tooltip and accessible name. |
| **RequestDetailLayout** (S-04, S-06, UC-10) | The heading sits **inside the info card**, on a `primary-50` strip: back arrow, title, and the request number where there is one. Below it, a detail list starting with สถานะ as an icon + text. ≥ 1024 px: info card on the left (27 %, 256–384 px); on the right "ติดตามสถานะ" with the timeline and the action buttons, then the items table; the info card and the table scroll inside their own panels. Below 1024 px the cards stack: info, tracking, items. While loading or on error, the same heading stays in a card above the message. |
| **Material card** (S-02) | Card view: 4:3 image on top. List view: image on the left (80 px, 112 px from `sm`). A box icon replaces a missing or broken image. Then category and code, name (semibold), `model · คงเหลือ N หน่วย`, and under a divider **เบิกได้** as a large green number. Orange round "+" button that becomes a − / quantity / + pill once the item is in the cart; "−" at 1 removes it. Out of stock (`available = 0`): grey card and image, red "หมด" pill, red number, and a "แจ้งจัดซื้อเพิ่ม" button instead of "+". Inline error "ยอดที่เบิกได้ N หน่วย". |
| **Cart** | ≥ 1024 px: sticky right column headed "ตะกร้าใบเบิกวัสดุ" with a count. Below: fixed bottom sheet with a 56 px bar ("ตะกร้า (n รายการ)", "ดูตะกร้า" / "ซ่อน") that expands to a scrollable list (max 70 % of the viewport). Lines: name, code, quantity with unit, bin button; quantities are changed on the material card or the review page. Footer: "รวมรายการวัสดุ" and the primary button "ตรวจทานใบเบิกวัสดุ" (solid grey while empty). Dividers, icon tiles, count and footer are neutral grey, not brand-tinted. Empty: cart icon, "ยังไม่มีวัสดุในตะกร้า" and a hint. |
| **Quantity stepper** | − / number / + in a white pill with 32 px buttons; border turns `danger-600` with the message below when invalid. Shared by the material card, review table and purchase request form. |
| **MaterialThumbnail** | 40 px square (48 px from `sm`), radius `md`, `primary-50` with a box icon when there is no image. Used in the review, detail and stock tables. |
| **StatusBadge** (C-02) | See §3.3. `data-testid="status-badge"` + `data-status`. |
| **Pill** | Small neutral/info/warn/danger/success chip ("มีในระบบ", "หมด"), same shape as a badge. |
| **Stat card** (S-09, S-11) | Tinted icon square, `muted` label and a large number (`text-2xl` semibold). Not a link. |
| **Bars** (S-11, S-12) | Plain rounded horizontal bars, 8–16 px high (the monthly budget bars are vertical), `primary-600` on a `primary-50` track, with the value written beside or below. The budget bar turns orange from 80 % and red when over budget. The two funds always use the same pair: `primary-600` for งบประมาณแผ่นดิน, `accent-500` for เงินรายได้; money with no fund source is `line` grey. |
| **CSV button** (S-09, S-12, S-13) | "ดาวน์โหลด CSV" with a download icon, disabled until the data has loaded; the tooltip says it opens in Excel or Google Sheets. `outline` in the filter card on S-12 and S-13, small `ghost` above the table on S-09. |
| **Notification bell** (C-01) | White bell icon button (44 px). Unread count in a `brand-bar-badge` circle (orange, max "99+"). Opens a dropdown: 384 px wide on ≥ sm, almost full width under the header on phones, max height 70 vh. Item = type label (bold if unread), request number · keyword, relative time; unread items have an orange dot and tint. Outside click / Esc closes. Polls every 30 s and on route change; a new request also shows a clickable toast. |
| **Tables** (`.rtable`) | Rounded `line` border. ≥ 768 px: normal table with a `primary-50` header that stays visible while the table scrolls, `line` row dividers, numeric columns right-aligned. < 768 px: each row becomes a bordered card; each cell shows its `data-label` caption on the left and the value on the right. Rows that open a page have a `primary-50` hover and a real link in one cell. Row tints: red for zero balance and yellow for low stock (stock), grey for out of stock (review). |
| **Tabs** | `role="tablist"`. Three looks: *status tabs* (S-07, S-08) in a card, each with an icon, label, count and a 3 px orange underline when active, with ยกเลิก and ทั้งหมด set apart by dividers; *segmented* in a `primary-50` box (S-04/S-06: active is `primary-action`, indigo with white text; S-09: active is white); *underlined strip* (S-10, UC-10) with a 3 px orange underline. |
| **Modal / ConfirmModal** | Bottom sheet on phones (max 92 % of the viewport), centred dialog on ≥ sm: `sm` 448 px, `md` 512 px (default), `lg` 672 px, `xl` 896 px (material form: 1152 px). Title bar and footer stay in place while the body scrolls. `role="dialog" aria-modal`, labelled by its title, focus moves in, Tab is trapped, Esc/backdrop closes (disabled while a request is running), focus returns to the trigger. Confirm modal (`sm`): outline "กลับ" + primary (or red) confirm button. |
| **Toast** | Small white pill with `muted` text and a close button, bottom centre, at most two at a time. All kinds look the same; errors use `role="alert"`, the rest `role="status"`. Auto-dismiss after 5 s (6.5 s for new-request toasts). Below 1024 px it floats above the cart bar. |
| **Empty / error / loading states** | Dashed-border `primary-50` panel with a Thai title and optional hint/action; error panel (red) with "ลองใหม่"; spinner with text "กำลังโหลด...". 404 shows "ไม่พบข้อมูล". |
| **Timeline** (S-04, S-06, S-07, S-08, UC-10) | Horizontal dots joined by a line: green = done, indigo and pulsing = current, hollow = waiting, grey = cancelled. Each reached step shows the Thai date-time and, where recorded, the person; requesters see "รอดำเนินการ" on requisition steps still to come. Officer action buttons sit under the step they lead to. With more than 4 steps (deliveries have 6) it scrolls horizontally inside its card. |

## 8. Page-by-page notes

| Screen | Route | Layout notes |
|---|---|---|
| **S-01 Login** | `/login` | Indigo band with wordmark and a 4 px orange line; centred white card (max 448 px): email, password, server error, full-width primary button. Under it a dashed "บัญชีผู้ใช้งานสำหรับทดสอบ" box with 6 chips (2 requesters, officer, 2 couriers, department head) that fill the form (demo convenience). |
| **S-02 Create requisition** | `/requisitions/new` | ≥ 1280 px: category and sort filters on the left, catalogue, cart on the right. 1024–1279 px: catalogue and cart, filters behind the "กรอง" button. Smaller: catalogue with the cart as a bottom sheet. A sticky bar holds search, "แจ้งจัดซื้อเพิ่ม" and the card/list switch. Two cards per row, three when there is room; 24 per page. Several categories can be ticked, which adds a heading per category; sort by "ชื่อ ก–ฮ" or "ความถี่"; out-of-stock materials come last. Type and location are chosen on the review page. |
| **S-03 Review & submit** | `/requisitions/new/review` | ≥ 768 px: items table on the left, a 256–336 px column on the right that scrolls by itself. Phones: stacked, table first. The back arrow "กลับไปเลือกวัสดุ" and the heading "รายการวัสดุ" are inside the table card; quantities can be changed and rows removed there. Column order, submit rules and the signature step: see §8.1. |
| **S-04 My requisitions** | `/requisitions/status`, `/requisitions/{id}` | List ("ประวัติ"): search, status and month filters in a side card (a popover below 768 px), and a card with the tabs "ใบเบิกวัสดุของฉัน" / "คำขอจัดซื้อเพิ่มของฉัน" above the table (number link, date, location, item count, badge); empty state with CTA. Detail: `RequestDetailLayout`; info card includes totals, แหล่งเงิน once acknowledged, and, for deliveries, the delivery details; items table shows requested vs issued ("รอรับทราบ" until acknowledged); evidence photos sit under the timeline. Red "ยกเลิกใบเบิกวัสดุ" in the tracking card only when PENDING, with confirm modal. A prepared pickup shows an orange "ยืนยันการรับวัสดุ" there instead (confirm modal), and its timeline ends with "รับวัสดุแล้ว"; once one side has confirmed, that step says who is still missing. After รับวัสดุแล้ว or จัดส่งแล้ว the items table gains a "รีวิววัสดุ" column: an orange button, or the given stars with "แก้ไข". The dialog has five star radios (44 px each, required), an optional comment (500 characters) and a line saying the officer sees the name. |
| **S-05 Purchase request form** | dialog on `/requisitions/new` | Choose "วัสดุที่มีในระบบ" (search) or "วัสดุที่ไม่มีในระบบ" (name, details, unit) to add materials, up to 50 in one request; each becomes a row with a stepper. An in-system quantity must exceed what can already be requisitioned. Then type and location, needed date (from today), reason. "ตรวจสอบและส่งคำขอจัดซื้อเพิ่ม" switches the same dialog to a summary with กลับ / ยืนยัน. Opened from an out-of-stock card, it is limited to that material. |
| **S-06 My purchase requests** | `/requisitions/status?tab=purchases`, `/purchase-requests/{id}` | Table: number link, material (+ "(มีในระบบ)" / "(ไม่มีในระบบ)"), quantity, date requested, date needed, status badge (DONE shows completion date). Detail: `RequestDetailLayout`, with "ยกเลิกคำขอจัดซื้อเพิ่ม" only when PENDING. |
| **S-07 Officer requisitions** | `/officer/requisitions`, `/officer/requisitions/{id}` | List: status tabs (ยังไม่ได้จัดเตรียม default) + 4 filters (month, requester, location, number) + table with requester column. Detail: one card with the heading, info (four columns from 1280 px) and timeline, then the items table. The orange action sits in the timeline step it leads to ("รับทราบใบเบิก" / "จัดเตรียมเสร็จสิ้น" / none). Items table: current balance, requested and issued (issued = requested, not editable). For a prepared pickup the step "รับวัสดุแล้ว" holds "ผู้เบิกมารับแล้ว". The จัดเตรียมเสร็จสิ้น tab has a toggle "รอยืนยันการรับ" (filled when on); rows confirmed by one side name the missing side under the badge. Pencil button edits the location in a popover; "ส่งออก PDF" in the heading from PREPARED on opens a preview dialog with "บันทึก PDF". Both actions use a confirm modal. The รับทราบ one first asks for "แหล่งเงิน" with two stacked choice cards, "งบประมาณแผ่นดิน" and "เงินรายได้", each with a one-line explanation; none is preselected, and confirming without one shows "กรุณาเลือกแหล่งเงิน". The items are listed below. The chosen source then appears in the info. For a delivery the จัดเตรียมเสร็จสิ้น one says the job goes to the couriers' queue. Deliveries add a "การจัดส่ง" card. |
| **S-08 Officer purchase requests** | `/officer/purchase-requests`, `/…/{id}` | Status tabs + 4 filters (month, requester, location, material). Detail: same arrangement as S-07, with the status badge in the heading. Timeline actions: "เริ่มดำเนินการ" (PENDING, runs at once), then "ดำเนินการเสร็จสิ้น" (confirm modal; disabled, with the shortages listed above, until stock covers the request). In-system rows have a "บันทึกรับเข้า" link that opens S-10, and the average review under the name (see S-10). |
| **S-09 Monthly report** | `/officer/reports/monthly`, `/head/reports/monthly` | Top row: three stat cards (วัสดุใกล้หมด, ใบเบิกวัสดุที่จ่ายแล้ว, คำขอจัดซื้อเพิ่มที่เสร็จสิ้น) and a month button whose popover holds ◀ เดือน · ปี (พ.ศ.) ▶. Then the "ความต้องการวัสดุ" bar chart beside the low-stock list (month-end balance of 5 or less for every material; the reorder point is not used here). Below, tabs "สรุปยอด" (ยอดตั้งต้น / รับเข้า / ยอดจ่ายจริง / ยอดคงเหลือ) and "รายงานวัสดุตามใบเบิก", or the empty state "ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก". Chart and table can each be expanded to fill the page. The CSV button downloads the table on show. The head sees the same page, but requisition numbers are plain text and rows do not open. |
| **S-10 Stock** | `/officer/stock` | Tabs คลังวัสดุ / ประวัติการรับเข้าวัสดุ, with "เพิ่มวัสดุเข้าคลัง" beside them on the first tab and an orange "บันทึกรับเข้า" beside the filters. Balance table (thumbnail and name, unit price in baht or "-", balance, available, reserved) with search + category. A zero balance tints the row red with the pill "หมดแล้ว" under the name; a balance at or below the reorder point tints it yellow with "ใกล้หมด (จุดสั่งซื้อ N หน่วย)". This is a warning only and does not block requisitions. Reviewed materials show "★ 4.5 (2 รีวิว)" under the name (officer only; nothing without reviews); it opens a dialog with name, date, stars and comment. Each row has a menu: เพิ่มยอดรับเข้า, แก้ไขวัสดุ, ลบวัสดุ. History can be filtered by material. "เพิ่มวัสดุเข้าคลัง" opens a wide dialog with one bordered row per material: image, code, name, category, unit, model, "ยอดตั้งต้น", "จุดสั่งซื้อขั้นต่ำ" (whole number, starts at 5, hint "ยอดคงเหลือไม่เกินค่านี้ ถือว่าใกล้หมด") and optional "ราคาต่อหน่วย" (up to 2 decimals, thousands separators added while typing). All fields share one line from 1024 px, and wrap to 4 columns, then 2 on phones. A new empty row appears as soon as the last one is used; empty rows are ignored, and used rows have a bin button. Errors show under each field. If only some rows save, those leave the form and the rest stay with their errors under a notice. "แก้ไขวัสดุ" is the same dialog with a single row. Receive modal: material, quantity ≥ 1, date ≤ today. |
| **Points** | `/points` | Summary card (balance, how to earn with this month's progress), then a card with the tabs ของขวัญ / การแลกของฉัน / ประวัติแต้ม. Reward cards (1, 2, 4 columns): name, stock left or the pill "หมด", cost, orange "แลก" (disabled with "ขาดอีก N แต้ม" when the balance is short) and a confirm modal showing the points left afterwards. A received pickup says under its timeline (S-04) whether it earned points, or why not. |
| **Officer rewards** | `/officer/rewards` | Tabs รอมอบ (count) / ประวัติการแลก / จัดการของขวัญ. Waiting rows: orange "มอบแล้ว" and outline "ยกเลิกการแลก", both confirmed. Manage: "เพิ่มของขวัญ" on its own row above the table; each row has แก้ไข and ปิดให้แลก / เปิดให้แลก. |
| **Requester profile** | `/profile` | Visible title "โปรไฟล์" and one card (max 576 px): "ชื่อและนามสกุล" (required), "ตำแหน่ง", read-only "อีเมลสำหรับเข้าสู่ระบบ" on a `canvas` background. "บันทึกการเปลี่ยนแปลง" is enabled only after a change; success shows the toast "บันทึกโปรไฟล์แล้ว". |
| **Signatures** (officer) | `/officer/requisition-signatures` | Two cards side by side when there is room: approver name + signature, and the officer's own signature. Each has a dashed upload area with preview (PNG/JPEG ≤ 2 MB); "บันทึกลายเซ็น" is enabled once a new image is chosen. Used on the requisition PDF together with the requester's signature (§8.1). |
| **UC-10 Courier jobs** | `/courier/deliveries`, `/…/{id}`, `/…/history` | Same shell, cards and buttons as the requester pages. List: a card with the courier's own status and a switch (พร้อมรับงาน: `success-700`; ไม่พร้อมรับงาน: `muted`), then tabs คิวงาน / งานของฉัน, job cards grouped by เลยกำหนด / ถึงกำหนดวันนี้ / ล่วงหน้า. Detail: `RequestDetailLayout`, with the requisition number and delivery details in the info card and evidence photos under the timeline. รับงาน (grey with the reason beside it while the courier is not ready), then เริ่มจัดส่ง (disabled before the wanted date) and คืนงาน, each with a confirm modal, sit in the tracking card, or in a bar at the bottom of the screen on phones; then the "บันทึกการส่งมอบ" form (photo field only for วางไว้ ณ จุดที่ระบุ). |
| **S-11 Overview** (head) | `/head/dashboard` | The head's home page; refreshes every 60 s and shows "ข้อมูล ณ …" at the top. Four stat cards (two per row, four from 1024 px): ใบเบิกรอรับทราบ, กำลังจัดเตรียม, คำขอจัดซื้อที่ยังไม่เสร็จ, วัสดุใกล้หมด (with "หมดแล้ว N รายการ" in red). **Budget card** for the current fiscal year: one box per fund with งบประมาณ, เบิกไปแล้ว, คงเหลือ (green; "เกินงบ" in red) and a budget bar, or a yellow "ยังไม่ได้ตั้งงบของแหล่งเงินนี้"; a `primary-50` line says which fund is used more; beside them, from 1024 px, 12 monthly bars (ต.ค.–ก.ย.) with a dark tooltip on hover. "ตั้งงบประมาณ" / "แก้งบประมาณ" opens a small dialog with one amount per fund, blank if unknown. **Leaders card** "เบิกมากที่สุด": top ผู้เบิก, หมวดหมู่วัสดุ and ห้องหรือสถานที่ by value, each with a share bar, and a link to S-12. Then four cards, two per row from 1024 px: low stock (by reorder point), requisitions waiting (oldest first), "การจ่ายวัสดุ 6 เดือนล่าสุด" as horizontal bars, and the month's most issued materials as a numbered list. Lists are read-only and do not link to officer pages. |
| **S-12 Breakdown** (head) | `/head/breakdown` | Filter card: ปีงบประมาณ (พ.ศ.) (this year and three back), ช่วงเวลา ("ทั้งปีงบประมาณ" or one month) and the CSV button. "เทียบแหล่งเงิน": one stacked bar, a legend with baht and percent, and the difference line. Then three tables, by requester, category and location: ใบเบิก count, quantity, value, value per fund, and สัดส่วน as a small bar with percent. A requester's name is a button that opens an `xl` dialog with totals on `primary-50`, the materials table, and a bordered card per requisition with a fund chip, items and total. |
| **S-13 Yearly report** (head) | `/head/reports/yearly` | Top card: fiscal year, งบประมาณ / เบิกไปแล้ว / คงเหลือ (or "เกินงบ" in red), the CSV button, and a line per fund. Then "สรุปรายเดือน" (12 months and a bold รวม row) and "สรุปรายวัสดุ" (ยกมา 1 ต.ค., รับเข้า, จ่าย, คงเหลือ 30 ก.ย., ราคาต่อหน่วย, มูลค่า (บาท)). |

### 8.1 Review page: right column and requester signature

Cards in the right column, in this order:

1. **ประเภทการเบิก** — two choice cards (`primary-500` border, `primary-50` background and a tick when selected). The first contains the location field; choosing a location selects that type.
2. **วิธีรับวัสดุ** — the same choice cards for มารับเอง (default) and ให้จัดส่ง. Delivery opens สถานที่จัดส่ง (defaults to the usage location), วันที่ต้องการรับของ, ช่วงเวลา, วิธีส่งมอบ and หมายเหตุถึงผู้จัดส่ง.
3. **ลายเซ็นผู้เบิก** — two rows, "เซ็นลายเซ็น" and "แนบรูปลายเซ็น":
   * *Draw*: a full-screen dialog with a white 16:9 pad and the guide line "เซ็นตรงนี้". "ล้างลายเซ็น" and "ใช้ลายเซ็น" are disabled until something is drawn.
   * *Attach*: PNG or JPEG up to 2 MB. An invalid or unreadable file shows an inline error.
   * Once given, the rows are replaced by a preview with "ล้างลายเซ็น". The signature belongs to this requisition only: it is not stored on the profile, and leaving the page discards it.
4. **สรุปใบเบิกวัสดุ** — requester, type, location, item count, total quantity, delivery details and signature ("มีลายเซ็นแล้ว"). Missing values show a warning icon whose label says what to do. The full-width orange "ยืนยันส่งใบเบิกวัสดุ" button is at the bottom of this card.

Submit is **disabled** until there is a signature, a type is chosen, and every quantity is valid and in stock. A missing location or missing delivery details do not disable it: pressing it shows the field errors and moves focus to that card. There is no confirm modal.

Stock is refreshed every 10 s. A row that is short shows "จำนวนไม่เพียงพอ · เบิกได้ N หน่วย" in red; an out-of-stock row turns grey with its text struck through and "รายการวัสดุหมด". Other server errors are listed above the page content.

## 9. Accessibility rules

* Contrast ≥ 4.5:1 for text (see tables above); orange is never used as text on white.
* Focus: a 3 px `accent-500` outline with 2 px offset on links, buttons and other focusable elements (`:focus-visible`). Inputs, selects and date fields show a 1 px `primary-500` line on their edge instead (`danger-600` when invalid).
* Number fields for stock quantities hide the browser's up/down arrows.
* Every input has a programmatic label; errors use `role="alert"` and `aria-describedby`; invalid fields set `aria-invalid`.
* Icon-only buttons (bell, hamburger, sidebar toggle, close, remove, − / +) have `aria-label`s; the bell announces the unread count.
* Dialogs: `role="dialog"`, `aria-modal`, `aria-labelledby`, focus trap, Esc to close, focus restore.
* Tabs use `role="tablist"/"tab"` + `aria-selected`; tables keep real `<table>` semantics (header row is visually hidden on phones, not removed). The current menu link has `aria-current="page"`, the current timeline step `aria-current="step"`.
* Don't rely on colour alone: statuses have text, conflicts have text ("เบิกได้ N หน่วย"), "หมด" is a word.
* Touch targets ≥ 44 px for main controls. Compact exceptions: small buttons 36 px, back arrow, quantity stepper and row icons 32 px, toast close 28 px.
* `lang="th"`, skip link, `prefers-reduced-motion` respected, text resizes without breaking layout (rem units).
* No `window.alert/confirm/prompt`.

## 10. Content / microcopy rules

* Polite, short Thai; button labels are verbs ("ยืนยันส่งใบเบิกวัสดุ", "บันทึกรับเข้า").
* Show the server's `error.message` as-is (it is already Thai); fall back to "เกิดข้อผิดพลาด กรุณาลองใหม่".
* Dates: `6 ธ.ค. 2569`; date-time: `6 ธ.ค. 2569 09:30 น.`; relative: `5 นาทีที่แล้ว`. Months in the report pickers use full names with the year in พ.ศ.; charts use short names. Fiscal years run 1 ต.ค. – 30 ก.ย. and are written `ปีงบประมาณ 2570`.
* Money has thousands separators and 2 decimals (`1,250.00 บาท`); table columns put บาท in the header instead.
* Units always follow numbers (`28 ด้าม`).
