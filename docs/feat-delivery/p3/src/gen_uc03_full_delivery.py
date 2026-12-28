"""Swimlane UC-03 ฉบับเต็มของทีม + ส่วนการจัดส่ง.

อ่าน diagrams/UC-03.drawio (ของทีม ไม่แก้ไฟล์นั้น) แล้วเพิ่ม
- ขั้นเลือกวิธีรับวัสดุ ในช่วง "ขั้นตรวจทาน ระบุประเภทการเบิก และวิธีรับวัสดุ"
- จุดตรวจ "ข้อมูลวิธีรับวัสดุ ครบถ้วนหรือไม่" ในขั้นส่งใบเบิกวัสดุ
- ข้อความต่อท้ายกล่องบันทึกใบเบิกวัสดุ
- ช่วง "ขั้นยืนยันการรับวัสดุ (มารับเอง)" ต่อจากขั้นติดตามสถานะและยกเลิก
- note อธิบายสีและรายการคำใหม่
usage: python3 gen_uc03_full_delivery.py <UC-03.drawio> <out.drawio>
"""
import sys
import xml.etree.ElementTree as ET

SRC, OUT = sys.argv[1], sys.argv[2]
FILL, STROKE = "#FFF2CC", "#B8860B"   # added shapes / lines
NEW = "#C00000"                        # new terms (bold)


def term(t):
    return f'<b><font color="{NEW}">{t}</font></b>'


def added(t):
    return f'<font color="{STROKE}">{t}</font>'


# ---- shift everything below the insert points
def shift(y):
    if y < 1740:      # up to the merge after choosing the requisition type
        return 0
    if y < 1900:      # confirm + type check
        return 740
    if y < 2140:      # stock check + save
        return 880
    return 900        # rest (save box grows by 20)


tree = ET.parse(SRC)
root = tree.getroot()
model = root.find("diagram/mxGraphModel")
model.set("pageWidth", "1650")
model.set("pageHeight", "4900")
cells = model.find("root")
by_id = {c.get("id"): c for c in cells.iter("mxCell")}

FIXED = {"title", "h_phase", "h_lane0", "h_lane1"}
for c in cells.iter("mxCell"):
    g = c.find("mxGeometry")
    if g is None or c.get("id") in FIXED:
        continue
    if c.get("vertex") and g.get("y") is not None:
        y = float(g.get("y"))
        cid = c.get("id")
        if cid in ("lane0", "lane1"):
            g.set("height", str(float(g.get("height")) + 900 + 880))
        elif cid == "ph2":
            g.set("height", str(float(g.get("height")) + 740))
        elif cid == "ph3":
            g.set("y", str(y + 740))
            g.set("height", str(float(g.get("height")) + 160))
        else:
            g.set("y", str(y + shift(y)))
    for p in g.iter("mxPoint"):
        if p.get("as") == "offset" or p.get("y") is None:
            continue
        y = float(p.get("y"))
        p.set("y", str(y + shift(y)))

# ---- changed wording (agreed with the user)
by_id["ph2"].set("value", "ขั้นตรวจทาน ระบุประเภทการเบิก " + added("และ") + term("วิธีรับวัสดุ"))
save = by_id["p_save"]
save.set("value", save.get("value") + "<br>" + added("พร้อม") + term("วิธีรับวัสดุ")
         + added("และ") + term("ข้อมูลการจัดส่ง"))
sg = save.find("mxGeometry")
sg.set("height", "90")

# ---- styles copied from the team file, recoloured
def style_of(cid):
    return by_id[cid].get("style").replace("fillColor=#FFFFFF", f"fillColor={FILL}") \
        .replace("strokeColor=#000000", f"strokeColor={STROKE}")


ST = {
    "proc": style_of("p_check"),
    "dec": style_of("d_type"),
    "io": style_of("p_hdrmsg"),
    "merge": style_of("m_t"),
    "conn": style_of("cB_in"),
}
EDGE = by_id["e29"].get("style").replace("strokeColor=#000000", f"strokeColor={STROKE}")


def node(cid, kind, value, x, y, w, h):
    c = ET.SubElement(cells, "mxCell", id=cid, parent="1", style=ST[kind], value=value, vertex="1")
    ET.SubElement(c, "mxGeometry", x=str(x), y=str(y), width=str(w), height=str(h), **{"as": "geometry"})


def edge(cid, src, dst, label="", exit=None, entry=None, pts=()):
    st = EDGE
    if exit:
        st += f"exitX={exit[0]};exitY={exit[1]};exitDx=0;exitDy=0;"
    if entry:
        st += f"entryX={entry[0]};entryY={entry[1]};entryDx=0;entryDy=0;"
    c = ET.SubElement(cells, "mxCell", id=cid, edge="1", parent="1", source=src, target=dst,
                      style=st, value=label)
    g = ET.SubElement(c, "mxGeometry", relative="1", **{"as": "geometry"})
    if pts:
        arr = ET.SubElement(g, "Array", **{"as": "points"})
        for px, py in pts:
            ET.SubElement(arr, "mxPoint", x=str(px), y=str(py))


# ---- choose the fulfilment method (requester lane, phase 2)
node("m_f", "merge", "", 298, 1763, 24, 24)
node("cD_in", "conn", "4", 123, 1758, 34, 34)
node("d_method", "dec", "เลือก<br>" + term("วิธีรับวัสดุ"), 210, 1807, 200, 96)
node("p_loc", "proc", "ระบุ" + term("สถานที่จัดส่ง") + "<br>(ค่าเริ่มต้นจากห้องที่เลือก<br>แก้ไขได้)",
     200, 1935, 220, 70)
node("p_date", "proc", "ระบุ" + term("วันที่ต้องการรับของ") + "<br>และ" + term("ช่วงเวลา")
     + " (เช้า / บ่าย / ไม่ระบุ)", 200, 2035, 220, 64)
node("p_hand", "proc", "เลือก" + term("วิธีส่งมอบ") + "<br>(" + term("ส่งถึงมือ") + " / "
     + term("วางไว้ ณ จุดที่ระบุ") + ")", 200, 2129, 220, 64)
node("dd_note", "dec", "ต้องการระบุ<br>" + term("หมายเหตุถึงผู้จัดส่ง") + "<br>หรือไม่", 210, 2223, 200, 96)
node("p_note", "proc", "ระบุ" + term("หมายเหตุถึงผู้จัดส่ง"), 200, 2350, 220, 50)
node("m_f2", "merge", "", 298, 2428, 24, 24)

by_id["e29"].set("target", "m_f")
edge("n1", "cD_in", "m_f")
edge("n2", "m_f", "d_method")
edge("n3", "d_method", "p_loc", term("ให้จัดส่ง"), (0.5, 1), (0.5, 0))
edge("n4", "d_method", "m_f2", term("มารับเอง") + "<br>(ค่าเริ่มต้น)", (1, 0.5), (1, 0.5),
     pts=[(480, 1855), (480, 2440)])
edge("n5", "p_loc", "p_date")
edge("n6", "p_date", "p_hand")
edge("n7", "p_hand", "dd_note")
edge("n7b", "dd_note", "p_note", "ต้องการ", (0.5, 1), (0.5, 0))
edge("n7c", "dd_note", "m_f2", "ไม่ต้องการ", (0, 0.5), (0, 0.5), pts=[(150, 2271), (150, 2440)])
edge("n8", "p_note", "m_f2")
edge("n9", "m_f2", "p_confirm")

# ---- system checks the fulfilment data (phase 3)
node("d_ful", "dec", "ข้อมูล" + term("วิธีรับวัสดุ") + "<br>ครบถ้วนหรือไม่", 720, 2653, 210, 104)
node("p_fulmsg", "io", "แสดงข้อความแจ้งเตือนให้ระบุข้อมูล" + term("วิธีรับวัสดุ") + "ให้ครบถ้วน",
     985, 2665, 150, 76)
node("cD_1", "conn", "4", 1043, 2760, 34, 34)
by_id["e34d"].set("target", "d_ful")
edge("n10", "d_ful", "p_fulmsg", "ไม่", (1, 0.5), (0, 0.5))
edge("n11", "p_fulmsg", "cD_1")
edge("n12", "d_ful", "d_stock", "ใช่", (0.5, 1), (0.5, 0))

# ---- the requester confirms a pickup (new phase after tracking and cancelling)
by_id["ph4"].find("mxGeometry").set("height", "630")
ph5 = ET.SubElement(cells, "mxCell", id="ph5", parent="1", vertex="1", style=by_id["ph4"].get("style"),
                    value=term("ขั้นยืนยันการรับวัสดุ (มารับเอง)"))
ET.SubElement(ph5, "mxGeometry", y="3850", width="70", height="1000", **{"as": "geometry"})
sep = ET.SubElement(cells, "mxCell", id="sep5", parent="1", edge="1", style=by_id["sep4"].get("style"))
sg5 = ET.SubElement(sep, "mxGeometry", relative="1", **{"as": "geometry"})
for x, end_ in (("70", "sourcePoint"), ("1170", "targetPoint")):
    ET.SubElement(sg5, "mxPoint", x=x, y="3850", **{"as": end_})


def move(cid, x, y):
    g = by_id[cid].find("mxGeometry")
    g.set("x", str(x))
    g.set("y", str(y))


move("m_end", 298, 4698)
move("end", 250, 4768)
node("cF_1", "conn", "6", 293, 3793, 34, 34)       # cancelled, or does not want to cancel
node("cE_1", "conn", "5", 1038, 3440, 34, 34)      # cannot be cancelled any more
by_id["e50"].set("target", "cE_1")
by_id["e48"].set("target", "cF_1")
by_id["e49"].set("target", "cF_1")
for cid, y in (("e49", "3810"), ("e50", None)):
    arr = by_id[cid].find("mxGeometry/Array")
    if y is None:
        by_id[cid].find("mxGeometry").remove(arr)
    else:
        arr.findall("mxPoint")[-1].set("y", y)
by_id["e50"].set("style", by_id["e8"].get("style"))

node("cE_in", "conn", "5", 1038, 3878, 34, 34)
node("m_r", "merge", "", 813, 3883, 24, 24)
node("d_rcv", "dec", term("มารับเอง") + " จัดเตรียมเสร็จสิ้น<br>และผู้เบิกยังไม่ยืนยัน<br>การรับ ใช่หรือไม่", 705, 3938, 240, 124)
node("io_last", "io", "แสดงสถานะล่าสุด<br>และข้อมูลการจัดส่ง<br>(ถ้าให้จัดส่ง)", 975, 3964, 160, 72)
node("cF_2", "conn", "6", 1038, 4070, 34, 34)
node("p_rcv", "proc", "รับวัสดุ แล้วกด<br>\"" + term("ยืนยันการรับวัสดุ") + "\"<br>และกดยืนยัน", 200, 4090, 220, 76)
node("p_rec", "proc", "บันทึกการยืนยันของผู้เบิก", 705, 4190, 240, 50)
node("d_off", "dec", "เจ้าหน้าที่พัสดุ<br>ยืนยันแล้วหรือไม่", 720, 4280, 210, 104)
node("p_noti", "proc", "แจ้งเตือนเจ้าหน้าที่<br>พัสดุให้ยืนยันการรับ", 975, 4304, 160, 56)
node("p_done", "proc", "เปลี่ยนสถานะเป็น<br>\"" + term("รับวัสดุแล้ว") + "\"", 705, 4424, 240, 56)
node("p_pts", "proc", "ให้" + term("แต้มมารับเอง") + " 10 แต้ม<br>(ไม่เกินวันละ 1 ครั้ง เดือนละ 4 ครั้ง)<br>"
     "แจ้งผลแต้ม และเตือนให้" + term("รีวิววัสดุ"), 695, 4512, 260, 80)
node("m_r2", "merge", "", 813, 4624, 24, 24)
node("io_rec", "io", "แสดงสถานะล่าสุด", 725, 4685, 200, 50)
node("cF_in", "conn", "6", 123, 4693, 34, 34)
R, L, T, B = (1, 0.5), (0, 0.5), (0.5, 0), (0.5, 1)
edge("r1", "cE_in", "m_r", "", L, R)
edge("r2", "m_r", "d_rcv", "", B, T)
edge("r3", "d_rcv", "io_last", "ไม่", R, L)
edge("r4", "io_last", "cF_2", "", B, T)
edge("r5", "d_rcv", "p_rcv", "ใช่", B, R, pts=[(825, 4128)])
edge("r6", "p_rcv", "p_rec", "", B, L, pts=[(310, 4215)])
edge("r7", "p_rec", "d_off", "", B, T)
edge("r8", "d_off", "p_noti", "ไม่", R, L)
edge("r9", "p_noti", "m_r2", "", B, R, pts=[(1055, 4636)])
edge("r10", "d_off", "p_done", "ใช่", B, T)
edge("r11", "p_done", "p_pts", "", B, T)
edge("r12", "p_pts", "m_r2", "", B, T)
edge("r13", "m_r2", "io_rec", "", B, T)
edge("r14", "io_rec", "m_end", "", L, R)
edge("r15", "cF_in", "m_end", "", R, L)

# ---- legend + new terms (right of the swimlane)
LEGEND = (
    '<div style="text-align:left">'
    "<b>ความหมายของสี</b><br>"
    f'<span style="background-color:{FILL};border:1px solid {STROKE}">&nbsp;กล่องพื้นเหลือง ขอบทอง&nbsp;</span>'
    " และเส้นสีทอง = ขั้นตอนที่เพิ่มเข้ามา (การจัดส่ง การยืนยันการรับ และแต้ม)<br>"
    + added("ข้อความสีทองในกล่องเดิม") + " = ข้อความที่ต่อท้ายของเดิม (คำเดิมไม่แก้)<br>"
    + term("ตัวหนาสีแดง") + " = คำใหม่ที่ทีมยังไม่เคยใช้<br><br>"
    "<b>คำใหม่</b><br>"
    "• " + term("วิธีรับวัสดุ") + ": วิธีที่ผู้เบิกจะได้รับวัสดุ เลือกตอนตรวจทาน แก้ไม่ได้หลังส่งใบเบิกวัสดุ<br>"
    "• " + term("มารับเอง") + ": ผู้เบิกมารับวัสดุเอง (ค่าเริ่มต้น) แล้วยืนยันการรับหลังได้ของ<br>"
    "• " + term("ให้จัดส่ง") + ": ให้ผู้จัดส่งวัสดุนำวัสดุไปส่ง ณ สถานที่จัดส่ง<br>"
    "• " + term("สถานที่จัดส่ง") + ": ที่ที่นำวัสดุไปส่ง ค่าเริ่มต้นจากห้องที่เลือกในประเภทการเบิก แก้ไขได้<br>"
    "• " + term("วันที่ต้องการรับของ") + ": วันที่ผู้เบิกต้องการให้ส่ง (ต้องไม่เป็นวันในอดีต)<br>"
    "• " + term("ช่วงเวลา") + ": เช้า / บ่าย / ไม่ระบุ (ค่าเริ่มต้น ไม่ระบุ)<br>"
    "• " + term("วิธีส่งมอบ") + ": ผู้จัดส่งต้องส่งตามแบบที่ผู้เบิกเลือก<br>"
    "&nbsp;&nbsp;– " + term("ส่งถึงมือ") + ": ส่งให้ผู้เบิกหรือคนที่ระบุในหมายเหตุ ไม่ต้องถ่ายรูป<br>"
    "&nbsp;&nbsp;– " + term("วางไว้ ณ จุดที่ระบุ") + ": วางไว้ ณ สถานที่จัดส่ง ผู้จัดส่งต้องถ่ายรูป 1 รูป<br>"
    "• " + term("หมายเหตุถึงผู้จัดส่ง") + ": ข้อความจากผู้เบิกถึงผู้จัดส่ง<br>"
    "• " + term("ข้อมูลการจัดส่ง") + ": สถานที่จัดส่ง วันที่ต้องการรับของ ช่วงเวลา วิธีส่งมอบ และหมายเหตุ<br>"
    "• " + term("ยืนยันการรับวัสดุ") + ": ใบที่มารับเอง ผู้เบิกและเจ้าหน้าที่พัสดุยืนยันฝ่ายละครั้ง ใครก่อนก็ได้ ครบแล้วสถานะเป็น "
    + term("รับวัสดุแล้ว") + "<br>"
    "• " + term("แต้มมารับเอง") + ": แต้มสะสมที่ได้เมื่อยืนยันครบ ใช้แลกของขวัญ (UC-12)<br>"
    "• " + term("รีวิววัสดุ") + ": ให้ดาวและความเห็นกับวัสดุที่ได้รับ (UC-11)<br><br>"
    "<b>สถานะที่เพิ่ม (เฉพาะใบเบิกวัสดุที่ให้จัดส่ง)</b><br>"
    "ต่อจาก \"จัดเตรียมเสร็จสิ้น\" ซึ่งแสดงเป็น " + term("จัดเตรียมเสร็จสิ้น (รอจัดส่ง)")
    + " → " + term("ผู้จัดส่งรับงานแล้ว") + " → " + term("กำลังจัดส่ง") + " → " + term("จัดส่งแล้ว") + "<br>"
    "ผู้เบิกเห็นสถานะเหล่านี้ในขั้นติดตามสถานะใบเบิกวัสดุ จึงไม่มีขั้นตอนเพิ่ม "
    "ส่วนการยกเลิกใช้กติกาเดิม คือยกเลิกได้เฉพาะสถานะ \"ยังไม่ได้จัดเตรียม\""
    "</div>"
)
note = ET.SubElement(cells, "mxCell", id="legend", parent="1", vertex="1", value=LEGEND,
                     style="rounded=0;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#000000;"
                           "fontFamily=Noto Sans, Noto Sans Thai;fontSize=13;fontColor=#000000;"
                           "align=left;verticalAlign=top;spacing=12;")
ET.SubElement(note, "mxGeometry", x="1210", y="50", width="420", height="560", **{"as": "geometry"})

root.find("diagram").set("name", "UC-03 จัดการใบเบิกวัสดุของตนเอง (เพิ่มการจัดส่งและยืนยันการรับ)")
tree.write(OUT, encoding="utf-8", xml_declaration=False)
print("ok")
