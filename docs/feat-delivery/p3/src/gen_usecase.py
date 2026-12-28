"""Use case diagram ฉบับเพิ่มผู้จัดส่งวัสดุ การยืนยันการรับ รีวิววัสดุ และแต้มสะสม (ฐานจากรูปของทีม UC-02 ถึง UC-09)."""
import sys
from xml.sax.saxutils import escape

FONT = "Noto Sans, Noto Sans Thai"
BASE = f"fontFamily={FONT};fontColor=#000000;whiteSpace=wrap;html=1;"
NEW_FILL = "fillColor=#FFF2CC;strokeColor=#B8860B;strokeWidth=2;"
OLD_FILL = "fillColor=#FFFFFF;strokeColor=#000000;"

cells = []


def v(cid, style, value, x, y, w, h):
    val = escape(value, {'"': "&quot;"})
    cells.append(f'<mxCell id="{cid}" value="{val}" style="{style}" vertex="1" parent="1">'
                 f'<mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')


def line(cid, s, t, entry_x):
    st = f"endArrow=none;html=1;strokeColor=#000000;rounded=0;exitX={1 - entry_x};exitY=0.35;exitDx=0;exitDy=0;entryX={entry_x};entryY=0.5;entryDx=0;entryDy=0;"
    cells.append(f'<mxCell id="{cid}" style="{st}" edge="1" parent="1" source="{s}" target="{t}">'
                 f'<mxGeometry relative="1" as="geometry"/></mxCell>')


def uc(cid, title, sub, cx, cy, new=False, w=430, h=96):
    style = "ellipse;" + (NEW_FILL if new else OLD_FILL) + BASE + "fontSize=14;"
    label = f"<b>{title}</b><br><font style=\"font-size:11px\">{sub}</font>"
    v(cid, style, label, cx - w / 2, cy - h / 2, w, h)


def actor(cid, name, cx, cy, new=False):
    style = ("shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;fontStyle=1;fontSize=15;"
             + (NEW_FILL if new else OLD_FILL) + BASE.replace("whiteSpace=wrap;", "whiteSpace=nowrap;"))
    v(cid, style, name, cx - 20, cy - 40, 40, 80)


W, H = 1520, 1330
# system boundary and title
v("boundary", "rounded=0;fillColor=none;strokeColor=#000000;" + BASE, "", 170, 30, 1170, 1220)
v("title", "text;align=center;verticalAlign=middle;fontStyle=1;fontSize=18;" + BASE,
  "ระบบการจัดการวัสดุภายในภาควิชาวิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ", 190, 45, 1130, 40)

actor("a_req", "ผู้เบิก", 85, 460)
actor("a_del", "ผู้จัดส่งวัสดุ", 85, 1035, new=True)
actor("a_off", "เจ้าหน้าที่<br>พัสดุ", 1430, 620)

XL, XR = 480, 1035
uc("uc02", "UC-02 สมัครบัญชีผู้ใช้งาน", "", XL, 160, h=70)
uc("uc03", "UC-03 การจัดการใบเบิกวัสดุของผู้เบิก",
   "ค้นหาวัสดุ ดูยอดคงเหลือและยอดที่เบิกได้ สร้าง ส่ง<br><b>(เลือกมารับเองหรือให้จัดส่ง)</b> ติดตามสถานะ<br>"
   "<b>และหลักฐานการจัดส่ง</b> ยกเลิก <b>และยืนยันการรับวัสดุ</b>", XL, 305, new=True, w=460, h=130)
uc("uc04", "UC-04 จัดการคำขอจัดซื้อวัสดุเพิ่ม", "ส่งคำขอ ติดตามสถานะ และยกเลิก", XL, 460)
uc("uc11", "UC-11 รีวิววัสดุและผู้จัดส่ง", "ให้ดาวและความเห็นกับวัสดุที่ได้รับและการจัดส่ง<br>และแก้ไขรีวิวของตนเอง", XL, 610, new=True, w=460)
uc("uc12", "UC-12 ใช้แต้มสะสมแลกของขวัญ", "ดูแต้มและประวัติแต้ม แลกของขวัญ และยกเลิกการแลก", XL, 765, new=True, w=460)
uc("uc10", "UC-10 จัดการงานจัดส่งวัสดุ",
   "ตั้งสถานะพร้อมรับงาน ดูคิวและการแจ้งเตือนงานจัดส่ง<br>รับงานและคืนงาน เริ่มจัดส่ง ยืนยันการจัดส่งพร้อมหลักฐาน<br>"
   "ดูประวัติงานจัดส่ง และรีวิวที่ได้รับ", XL, 1035, new=True, w=460, h=130)

uc("uc05", "UC-05 ดูการแจ้งเตือน", "ใบเบิกวัสดุใหม่และคำขอจัดซื้อใหม่เพิ่ม<br><b>การยืนยันการรับ และการแลกของขวัญ</b>", XR, 160, new=True)
uc("uc06", "UC-06 ดำเนินการใบเบิกวัสดุ",
   "ค้นหา รับทราบใบเบิก และบันทึกการจัดเตรียมเสร็จสิ้น<br>บันทึกยอดจ่ายจริง <b>ยืนยันว่าผู้เบิกมารับแล้ว</b><br><b>ดูรีวิวของผู้เบิก</b> หรือพิมพ์ PDF", XR, 305, new=True, w=460, h=130)
uc("uc07", "UC-07 ดำเนินการคำขอจัดซื้อเพิ่ม", "เปิดดูคำขอและอัปเดตสถานะคำขอจัดซื้อเพิ่ม<br><b>และดูรีวิววัสดุ</b>", XR, 455, new=True)
uc("uc08", "UC-08 จัดการวัสดุในคลังวัสดุ",
   "จัดการข้อมูลวัสดุและหมวดหมู่วัสดุ บันทึกยอดตั้งต้น<br>บันทึกการรับเข้าวัสดุ ตรวจสอบยอดคงเหลือ<br><b>และดูรีวิววัสดุ</b>", XR, 600, new=True, w=460, h=130)
uc("uc09", "UC-09 ดูรายงานวัสดุรายเดือน", "สรุปยอด กราฟความต้องการ และวัสดุใกล้หมด", XR, 755)
uc("uc13", "UC-13 จัดการของขวัญและการแลก",
   "มอบของขวัญ ยกเลิกการแลก เพิ่มและแก้ไขของขวัญ<br>และเปิดหรือปิดให้แลก", XR, 905, new=True, w=460, h=106)

for i, u in enumerate(["uc02", "uc03", "uc04", "uc11", "uc12"]):
    line(f"l_r{i}", "a_req", u, 0)
line("l_d0", "a_del", "uc10", 0)
for i, u in enumerate(["uc05", "uc06", "uc07", "uc08", "uc09", "uc13"]):
    line(f"l_o{i}", "a_off", u, 1)

# legend
v("legend_box", "rounded=0;" + NEW_FILL + BASE, "", 190, 1185, 30, 20)
v("legend", "text;align=left;verticalAlign=middle;fontSize=12;" + BASE,
  "ส่วนที่เพิ่มหรือแก้ไขจากฉบับเดิมของทีม: การจัดส่งวัสดุ การยืนยันการรับวัสดุ รีวิว และแต้มสะสม (ตัวหนา = ข้อความที่เพิ่ม)",
  230, 1180, 1000, 30)

xml = (f'<mxfile host="drawio" agent="claude-code"><diagram id="usecase-delivery" name="Use Case Diagram">'
       f'<mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" '
       f'fold="1" page="1" pageScale="1" pageWidth="{W}" pageHeight="{H}" math="0" shadow="0"><root>'
       f'<mxCell id="0"/><mxCell id="1" parent="0"/>' + "".join(cells) + '</root></mxGraphModel></diagram></mxfile>')
open(sys.argv[1], "w").write(xml)
print("ok")
