"""วาด ER (กล่องตาราง + Crow's Foot) เป็น .drawio   usage: python3 er.py <schema.prisma> <out_dir>
เส้นทุกเส้นเดินบนตาราง 10px ด้วย A* จึงไม่ทับกล่องและไม่ทับกันตามแนวยาว"""
import heapq, re, sys
from xml.sax.saxutils import escape
from model import NF1, NF2, NF3, Table
from thai import th

G, W, ROW, HEAD, KEYW = 10, 330, 20, 40, 40
FONT = "fontFamily=Noto Sans, Noto Sans Thai;html=1;"
HEADC = {"": "#334155", "new": "#B45309", "split": "#0F766E", "stub": "#94A3B8"}
TINT = {"P": "#FFE4C7", "T": "#D6E8FF", "D": "#F1F5F9"}


class Page:
    def __init__(self, name, title, sub, tables, cols, real=False, gapx=170, stubs=(), kinds={}, legend=(), gapy=50, tops={}):
        self.name, self.title, self.sub, self.t, self.stubs, self.kinds, self.legend = name, title, sub, tables, set(stubs), kinds, legend
        self.box, self.out, self.real = {}, [], real
        x, bottom = 120, 0
        for ci, col in enumerate(cols):
            y = 170 + tops.get(ci, 0)
            for n in col:
                h = HEAD + ROW * len(self.rows(n))
                self.box[n] = (x, y, W, h)
                y += h + gapy
                y += -y % G
            bottom = max(bottom, y)
            x += W + gapx
        self.w, self.h = x - gapx + 120, bottom + 60 + 26 * len(legend)
        self.legy = bottom + 30
        self.route()
        self.render()

    def rows(self, n):
        t = self.t[n]
        return [c for c in t.cols if c["pk"] or "U" in c["tags"]] if n in self.stubs else t.cols

    # ---------------- เส้น
    def route(self):
        gw, gh = int(self.w // G) + 1, int(self.legy // G)
        block = set()
        for x, y, w, h in self.box.values():
            for i in range(int(x // G) - 2, int((x + w) // G) + 3):
                for j in range(int(y // G) - 1, int((y + h) // G) + 2):
                    block.add((i, j))
        for i in range(gw):
            for j in range(14):
                block.add((i, j))
        self.hused, self.vused, self.ports, self.edges, jobs = set(), set(), set(), [], []
        for n in self.box:
            if n in self.stubs:
                continue
            for r, c in enumerate(self.rows(n)):
                if c["fk"] and c["fk"] in self.box and "D" not in c["tags"]:
                    jobs.append((n, r, c, c["fk"], False))
            for col, par in self.t[n].loose:
                r = [c["name"] for c in self.rows(n)].index(col)
                jobs.append((n, r, self.rows(n)[r], par, True))
        mid = lambda n: (self.box[n][0], self.box[n][1] + self.box[n][3] / 2)
        jobs.sort(key=lambda j: abs(mid(j[0])[0] - mid(j[3])[0]) * 1.5 + abs(mid(j[0])[1] - mid(j[3])[1]))
        for n, r, c, par, loose in jobs:
            x, y, w, h = self.box[n]
            cy = y + HEAD + ROW * r + ROW // 2
            starts = [(int(x // G) - 3, int(cy // G), "L"), (int((x + w) // G) + 3, int(cy // G), "R")]
            px, py, pw, ph = self.box[par]
            goals = {}
            for yy in range(py + 10, py + ph - 5, G):
                if loose and yy > py + 60: continue  # เส้นประให้จบใกล้แถว requisitionId
                for side, gx in (("L", int(px // G) - 3), ("R", int((px + pw) // G) + 3)):
                    if (par, side, yy) not in self.ports and (par, side, yy - 10) not in self.ports and (par, side, yy + 10) not in self.ports:
                        goals[(gx, int(yy // G))] = (side, yy)
            path, side, (gs, gy) = self.astar(starts, goals, block, gw, gh, (n, cy))
            for s, yy in ((side, cy),):
                self.ports.add((n, s, yy))
            self.ports.add((par, gs, gy))
            pts = [(i * G, j * G) for i, j in path]
            for a, b in zip(path, path[1:]):
                (self.hused if a[1] == b[1] else self.vused).update((a, b))
            self.edges.append((n, c, par, loose, side, gs, gy, r, pts))

    def astar(self, starts, goals, block, gw, gh, who):
        gx = [g[0] for g in goals]; gy = [g[1] for g in goals]
        ax, bx, ay, by = min(gx), max(gx), min(gy), max(gy)
        hfun = lambda i, j: max(ax - i, 0, i - bx) + max(ay - j, 0, j - by)
        q, seen, back, k = [], {}, {}, 0
        for i, j, side in starts:
            if (who[0], side, who[1]) in self.ports or (i, j) in self.hused:
                continue
            s = (i, j, 0, side)
            seen[s] = 0
            heapq.heappush(q, (hfun(i, j), k, 0, s)); k += 1
        while q:
            _, _, g, s = heapq.heappop(q)
            if g > seen[s]:
                continue
            i, j, d, side = s
            if (i, j) in goals and d == 0:
                path, cur = [], s
                while cur:
                    path.append(cur[:2]); cur = back.get(cur)
                return path[::-1], side, goals[i, j]
            for nd, di, dj in ((0, 1, 0), (0, -1, 0), (1, 0, 1), (1, 0, -1)):
                a = (i + di, j + dj)
                if a in block or not (2 <= a[0] < gw - 2 and 2 <= a[1] < gh):
                    continue
                used, cross = (self.hused, self.vused) if nd == 0 else (self.vused, self.hused)
                if a in used or (i, j) in used:
                    continue
                turn = nd != d
                if turn and ((i, j) in cross):
                    continue
                near = sum((a[0] + (nd == 1) * e, a[1] + (nd == 0) * e) in used for e in (-1, 1))
                c = g + 1 + 6 * turn + 5 * (a in cross) + 1.5 * near
                t = (*a, nd, side)
                if c < seen.get(t, 1e9):
                    seen[t] = c; back[t] = s
                    heapq.heappush(q, (c + hfun(*a), k, c, t)); k += 1
        raise SystemExit(f"หาเส้นทางไม่ได้ {self.name} {who}")

    # ---------------- เขียน XML
    def cell(self, cid, val, style, x, y, w, h, parent="1"):
        self.out.append(f'<mxCell id="{cid}" value="{escape(val, {chr(34): "&quot;"})}" style="{style}" vertex="1" parent="{parent}"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')

    def render(self):
        self.cell("title", f"<b>{self.title}</b><br><font style='font-size:13px'>{self.sub}</font>", f"text;align=left;verticalAlign=top;fontSize=24;{FONT}", 120, 30, self.w - 240, 90)
        for n, (x, y, w, h) in self.box.items():
            t = self.t[n]
            kind = "stub" if n in self.stubs else self.kinds.get(n, "")
            sub = "อ้างอิงจากหน้าอื่น แสดงเฉพาะคีย์" if n in self.stubs else t.src
            self.cell(n, f"<b>{n}</b> · {t.th}<br><font style='font-size:10px'>{sub}</font>",
                      f"swimlane;startSize={HEAD};fontStyle=0;fontSize=12;fontColor=#FFFFFF;fillColor={HEADC[kind]};strokeColor={HEADC[kind]};swimlaneFillColor=#FFFFFF;collapsible=0;swimlaneLine=1;whiteSpace=wrap;{FONT}", x, y, w, h)
            for r, c in enumerate(self.rows(n)):
                key = "PK,FK" if c["pk"] and c["fk"] else "PK" if c["pk"] else "FK" if c["fk"] and "D" not in c["tags"] else ""
                if "U" in c["tags"]:
                    key = (key + ",U").strip(",")
                nm = f"<u><b>{c['name']}</b></u>" if c["pk"] else f"<i>/{c['name']}</i>" if "D" in c["tags"] and not self.real else c["name"]
                fill = next((TINT[k] for k in "PTD" if k in c["tags"]), "none")
                if n in self.stubs: fill = "none"
                dash = "dashed=1;" if "D" in c["tags"] and not self.real else ""
                line = f"strokeColor=#CBD5E1;fillColor={fill};{dash}{FONT}"
                self.cell(f"{n}.{c['name']}.k", key, f"text;align=center;verticalAlign=middle;fontSize=9;fontColor=#475569;fontStyle=1;{line}", 0, HEAD + r * ROW, KEYW, ROW, n)
                self.cell(f"{n}.{c['name']}", f"{nm}{'?' if c['null'] else ''} <font color='#64748B' style='font-size:10px'>{th(n, c['name'])}</font>",
                          f"text;align=left;verticalAlign=middle;spacingLeft=5;fontSize=11;overflow=hidden;{line}", KEYW, HEAD + r * ROW, w - KEYW, ROW, n)
        for i, (n, c, par, loose, side, gs, gy, r, pts) in enumerate(self.edges):
            uniq = "U" in c["tags"] or self.t[n].pk == [c["name"]]
            least1 = (n, c["name"]) in {("RequisitionItem", "requisitionId"), ("PurchaseRequestItem", "purchaseRequestId")} and not (self.real and n == "PurchaseRequestItem")
            start = "ERmany" if loose else "ERzeroToOne" if uniq else "ERoneToMany" if least1 else "ERzeroToMany"
            end = "ERmany" if loose else "ERzeroToOne" if c["null"] else "ERmandOne"
            keep = [pts[0]] + [b for a, b, d in zip(pts, pts[1:], pts[2:]) if (a[0] == b[0]) != (b[0] == d[0])] + [pts[-1]]
            x, y, w, h = self.box[par]
            cx, cy0, cw, ch = self.box[n]
            sy = HEAD + ROW * r + ROW / 2
            pp = "".join(f'<mxPoint x="{a}" y="{b}"/>' for a, b in keep)
            st = (f"edgeStyle=none;rounded=0;html=1;strokeColor={'#B45309' if loose else '#475569'};strokeWidth=1.2;{'dashed=1;' if loose else ''}startArrow={start};startFill=0;startSize=10;endArrow={end};endFill=0;endSize=10;"
                  f"jumpStyle=arc;jumpSize=6;exitX={0 if side == 'L' else 1};exitY={sy / ch:.6f};exitDx=0;exitDy=0;exitPerimeter=0;entryX={0 if gs == 'L' else 1};entryY={(gy - y) / h:.6f};entryDx=0;entryDy=0;entryPerimeter=0;")
            self.out.append(f'<mxCell id="e{i}" value="" style="{st}" edge="1" parent="1" source="{n}" target="{par}"><mxGeometry relative="1" as="geometry"><Array as="points">{pp}</Array></mxGeometry></mxCell>')
        y = self.legy
        for i, (color, text) in enumerate(self.legend):
            if color:
                self.cell(f"lg{i}", "", f"rounded=0;fillColor={color};strokeColor=#94A3B8;", 120, y + 4, 26, 16)
            self.cell(f"lt{i}", text, f"text;align=left;verticalAlign=middle;fontSize=13;{FONT}", 156 if color else 120, y, self.w - 300, 24)
            y += 26

    def xml(self, i):
        return (f'<diagram id="p{i}" name="{escape(self.name)}"><mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" '
                f'pageWidth="{self.w}" pageHeight="{self.h}" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>{"".join(self.out)}</root></mxGraphModel></diagram>')


def save(path, pages):
    open(path, "w").write('<mxfile host="drawio" agent="claude-code">' + "".join(p.xml(i) for i, p in enumerate(pages)) + "</mxfile>")
    print(path.split("/")[-1], [(p.name, len(p.box), "ตาราง", len(p.edges), "เส้น", f"{p.w}x{p.h}") for p in pages])


def current(path):
    txt = re.sub(r"//.*", "", open(path).read())
    ms = {m[1]: m[2] for m in re.finditer(r"model (\w+) \{(.*?)\n\}", txt, re.S)}
    flag = {("Requisition", "status"): "D", ("Requisition", "receivedAt"): "D", ("PurchaseRequest", "status"): "D", ("RewardRedemption", "status"): "D", ("PointTransaction", "pickupDay"): "D",
            ("PointTransaction", "userId"): "T", ("Notification", "refType"): "T", ("PurchaseRequestItem", "materialName"): "T", ("PurchaseRequestItem", "unit"): "T"}
    flag |= {("PurchaseRequest", c): "P" for c in "materialId materialName spec unit quantity".split()}
    flag |= {("RequisitionDocumentSignatures", c): "P" for c in "approverName approverSignatureImage officerName officerSignatureImage".split()}
    flag |= {("RequisitionRequesterSignature", "image"): "P"}
    out = {}
    for m, body in ms.items():
        fk = dict(re.findall(r"\s(\w+)\??\s.*?@relation\(.*?fields: \[(\w+)\]", "")) or {}
        for l in body.splitlines():
            r = re.search(r"^\s*\w+\s+(\w+)\??\s+@relation\(.*fields: \[(\w+)\]", l)
            if r: fk[r[2]] = r[1]
        pk = (re.search(r"@@id\(\[(.*?)\]\)", body) or [0, ""])[1].replace(",", "")
        spec, uq = [], [u.replace(" ", "") for u in re.findall(r"@@unique\(\[(.*?)\]\)", body)]
        for l in body.splitlines():
            w = l.split()
            if len(w) < 2 or w[0].startswith("@@") or w[1].strip("?[]") in ms: continue
            if "@id" in w: pk = w[0]
            spec.append(w[0] + ("?" if "?" in w[1] else "") + ("!U" if "@unique" in w else "") + (f"!{flag[m, w[0]]}" if (m, w[0]) in flag else "") + (f">{fk[w[0]]}" if w[0] in fk else ""))
        t = Table(m, TH[m], "ไม่ซ้ำร่วมกัน: " + " / ".join(f"({u})" for u in uq) if uq else "ตารางจริงใน schema.prisma", pk, " ".join(spec))
        out[m] = t
    return out


TH = {n: t.th for n, t in NF3.items()} | {"RequisitionRequesterSignature": "ลายเซ็นผู้เบิก", "RequisitionDocumentSignatures": "ลายเซ็นผู้อนุมัติ/จนท."}
KEYS = [("", "PK = คีย์หลัก (ขีดเส้นใต้) · FK = คีย์นอก · U = ห้ามซ้ำ (คีย์สำรอง) · ? = เป็นค่าว่างได้ · /ตัวเอียง = ค่าที่คำนวณได้"),
        ("", "ปลายเส้น: ขีดเดียวหรือสองขีด = 1 · สามขา = หลายแถว · วงกลม = ไม่มีก็ได้ · ขีดกับสามขา = อย่างน้อย 1 (อ่านจากฝั่งตรงข้าม) · ฝั่งตารางแม่ เส้นแตะที่กล่องตาราง ไม่ได้ชี้แถวใดแถวหนึ่ง")]
L1 = [(TINT["P"], "ขึ้นกับบางส่วนของคีย์หลัก (Partial) ต้องย้ายออกตอนทำ 2NF"), (TINT["T"], "ขึ้นกับคอลัมน์ที่ไม่ใช่คีย์ (Transitive) ต้องย้ายออกตอนทำ 3NF"), (TINT["D"], "คำนวณได้ (Derived) แสดงไว้แต่ไม่เก็บ"),
      ("", "เส้นประสีน้ำตาล = อ้างถึงกันด้วยรหัสใบเบิก แต่ยังเป็นคีย์นอกไม่ได้ เพราะรหัสใบเบิกซ้ำหลายแถวใน RequisitionForm")] + KEYS
L2 = [(HEADC["split"], "ตารางใหม่ที่แยกออกมาในขั้น 2NF"), (TINT["T"], "ขึ้นกับคอลัมน์ที่ไม่ใช่คีย์ (Transitive) ต้องย้ายออกตอนทำ 3NF"), (TINT["D"], "คำนวณได้ (Derived) แสดงไว้แต่ไม่เก็บ")] + KEYS
L3 = [(HEADC["new"], "ตารางใหม่ที่เกิดจากกฎ 3NF"), (HEADC["split"], "ตารางที่แยก 1:1 ออกมา (ไม่ใช่เพราะกฎ NF ดูคำอธิบาย)"), (TINT["D"], "คำนวณได้ (Derived) แสดงไว้แต่ไม่เก็บ")] + KEYS
LC = [(TINT["P"], "กลุ่มข้อมูลซ้ำที่ยังไม่แยกแถว (1NF)"), (TINT["T"], "ขึ้นกับคอลัมน์ที่ไม่ใช่คีย์ (3NF)"), (TINT["D"], "ค่าที่คำนวณได้ แต่ระบบเก็บไว้")] + [("", KEYS[0][1].replace(" · /ตัวเอียง = ค่าที่คำนวณได้", "")), KEYS[1]]

SUBJ = [
    ("ใบเบิก", [["RequisitionItem", "RequisitionSignature", "DeliveryPhoto", "CourierReview"], ["Requisition"], ["Room", "User"]], ["User"]),
    ("จัดซื้อเพิ่ม", [["PurchaseRequestItem", "Material"], ["PurchaseRequest"], ["Room", "User", "Requisition"]], ["Material", "Room", "User", "Requisition"]),
    ("วัสดุและรีวิววัสดุ", [["Category", "MaterialImage"], ["Material"], ["OpeningStock", "StockReceipt", "SupplyReview"], ["User"]], ["User"]),
    ("แต้มและของขวัญ", [["Requisition", "SupplyReview"], ["PointTransaction"], ["RewardRedemption"], ["User", "Reward"]], ["Requisition", "SupplyReview", "User"]),
    ("ผู้ใช้ งบ แจ้งเตือน", [["Notification", "Budget"], ["User"], ["RequisitionApprover"]], []),
]

if __name__ == "__main__":
    schema, out = sys.argv[1:3]
    save(f"{out}/er-1nf.drawio", [Page("1NF", "ER Diagram ระดับ 1NF: ระบบเบิกวัสดุ (13 ตาราง)", "1 ตารางแบนต่อ 1 เอกสาร (ใบเบิกมี 2 ตาราง เพราะมีกลุ่มข้อมูลซ้ำ 2 กลุ่มที่ไม่เกี่ยวกัน) ทุกช่องมีค่าเดียว ไม่มีกลุ่มข้อมูลซ้ำ แต่ข้อมูลยังซ้ำกันหลายแถว", NF1,
        [["RequisitionSignForm", "BudgetForm", "NotificationList", "ApproverSetting"], ["RequisitionForm"], ["UserRegister", "MaterialRegister"], ["PurchaseRequestForm", "StockReceiptForm"], ["SupplyReviewForm", "PointStatement"], ["RedemptionForm", "RewardRegister"]], legend=L1)])
    k2 = dict.fromkeys(["Requisition", "PurchaseRequest"], "split")
    save(f"{out}/er-2nf.drawio", [Page("2NF", "ER Diagram ระดับ 2NF: ระบบเบิกวัสดุ (15 ตาราง)", "ทุกคอลัมน์ขึ้นกับคีย์หลักทั้งตัว ไม่มีคอลัมน์ที่ขึ้นกับบางส่วนของคีย์แล้ว", NF2,
        [["RequisitionSignature", "Budget", "Notification", "RequisitionApprover"], ["Requisition"], ["RequisitionItem", "User", "Material"], ["PurchaseRequest", "PurchaseRequestItem"], ["SupplyReview", "StockReceipt", "PointTransaction"], ["RewardRedemption", "Reward"]], kinds=k2, legend=L2)])
    k3 = dict.fromkeys(["Room", "Category"], "new") | dict.fromkeys(["DeliveryPhoto", "CourierReview", "MaterialImage", "OpeningStock"], "split")
    full = lambda extra: [["Notification", "Budget", "RequisitionApprover"] + extra, ["RequisitionSignature", "DeliveryPhoto", "CourierReview", "PurchaseRequestItem"], ["Requisition", "PurchaseRequest"], ["Room", "User", "RequisitionItem", "Material"],
                          ["PointTransaction", "SupplyReview", "StockReceipt", "OpeningStock"], ["RewardRedemption", "Reward", "Category", "MaterialImage"]]
    pg = [Page("ภาพรวม", "ER Diagram ระดับ 3NF: ระบบเบิกวัสดุ (21 ตาราง)", "คอลัมน์ที่ไม่ใช่คีย์ ไม่ขึ้นกับคอลัมน์ที่ไม่ใช่คีย์ด้วยกัน", NF3, full([]), kinds=k3, legend=L3, gapx=190)]
    pg += [Page(f"{i} {n}", f"3NF หน้า {i}: {n}", "ส่วนหนึ่งของ ER Diagram ระดับ 3NF", NF3, c, kinds=k3, stubs=s, legend=L3) for i, (n, c, s) in enumerate(SUBJ, 1)]
    save(f"{out}/er-3nf.drawio", pg)
    cur = current(schema)
    fc = full([])
    fc[1] = ["RequisitionRequesterSignature", "RequisitionDocumentSignatures", "DeliveryPhoto", "CourierReview", "PurchaseRequestItem"]
    pc = [Page("ภาพรวม", "ER Diagram ของระบบที่ใช้จริง (22 ตาราง)", "ตรงกับ server/prisma/schema.prisma ณ 29 ธ.ค. 2569 สีพื้นบอกจุดที่ยังไม่ตรงกับ 3NF", cur, fc, real=True, legend=LC, gapx=190)]
    for i, (n, c, s) in enumerate(SUBJ, 1):
        c = [[y for x in col for y in (["RequisitionRequesterSignature", "RequisitionDocumentSignatures"] if x == "RequisitionSignature" else [x])] for col in c]
        pc.append(Page(f"{i} {n}", f"ระบบจริง หน้า {i}: {n}", "ส่วนหนึ่งของ ER Diagram ของระบบที่ใช้จริง", cur, c, real=True, stubs=s, legend=LC))
    save(f"{out}/er-current.drawio", pc)
    n = sum(1 for t in cur.values() for c in t.cols if c["fk"])
    assert len(pc[0].edges) == n and len(cur) == 22, (len(pc[0].edges), n)
