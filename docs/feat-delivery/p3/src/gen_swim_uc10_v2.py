"""Swimlane UC-10 จัดการงานจัดส่งวัสดุ ฉบับแก้ไข: ขอบเขตเฉพาะ UC-10 (ผู้จัดส่งวัสดุ + ระบบ)."""
import sys
from swim import Swim

TITLE = ("Swimlane UC-10 จัดการงานจัดส่งวัสดุ (ฉบับแก้ไข)<br>"
         "<font style='font-size:12px;font-weight:normal'>เงื่อนไขก่อนเริ่ม: มีใบเบิกแบบ “ให้จัดส่ง” "
         "ที่เจ้าหน้าที่พัสดุจัดเตรียมเสร็จสิ้นแล้ว อยู่ในคิวงานจัดส่ง (จาก UC-06)</font>")
s = Swim(TITLE, [("ผู้จัดส่งวัสดุ", 620), ("ระบบ", 480)],
         [("ขั้นรับงาน", 114, 910), ("ขั้นจัดส่ง", 910, 1950)], title_h=70)
D = 330      # deliverer main column
DL = 140     # deliverer left column
DR = 560     # deliverer right column
S = 930      # system column

# phase 1: look at the queue, claim or skip, release or wait for the date
s.node("start", "term", "เริ่มต้น", D, 150)
s.node("d_open", "proc", "เปิดคิวงานจัดส่ง<br>(จากเมนูหรือการแจ้งเตือน)", D, 235, 230, 60)
s.node("m_q", "merge", "", S, 235)
s.node("cA_in", "conn", "A", S + 130, 235)
s.node("s_queue", "io", "แสดงคิวงานจัดส่ง เรียงตามวันที่<br>ต้องการรับของ (ถึงกำหนดวันนี้ / ล่วงหน้า)", S, 320, 330, 64)
s.node("dd_any", "dec", "มีงานที่สะดวก<br>รับหรือไม่", D, 425)
s.node("end1", "term", "สิ้นสุด", DL, 425, 110, 44)
s.node("d_claim", "proc", "เลือกใบเบิก<br>แล้วกด \"รับงาน\"", D, 545)
s.node("s_assigned", "proc", "เปลี่ยนสถานะเป็น<br>\"ผู้จัดส่งรับงานแล้ว\"<br>และบันทึกชื่อผู้จัดส่ง", S, 545, 240, 70)
s.node("m_c", "merge", "", D, 640)
s.node("dd_can", "dec", "ไปส่งได้<br>ตามกำหนดหรือไม่", D, 725)
s.node("d_release", "proc", "กด \"คืนงาน\"", DR, 725, 140, 50)
s.node("s_requeue", "proc", "เปลี่ยนสถานะกลับเป็น<br>\"จัดเตรียมเสร็จสิ้น (รอจัดส่ง)\"<br>และนำกลับเข้าคิว", S, 725, 260, 76)
s.node("cA_out", "conn", "A", S, 820)
s.node("dd_date", "dec", "ถึงวันที่ต้องการ<br>รับของแล้วหรือไม่", D, 855)
s.edge("e1", "start", "d_open")
s.edge("e2", "d_open", "m_q", "", 1, 0.5, 0, 0.5)
s.edge("e3", "cA_in", "m_q")
s.edge("e4", "m_q", "s_queue")
s.edge("e5", "s_queue", "dd_any", "", 0.5, 1, 1, 0.5, pts=[(S, 425)])
s.edge("e6", "dd_any", "end1", "ไม่มี", 0, 0.5, 1, 0.5)
s.edge("e7", "dd_any", "d_claim", "มี", 0.5, 1, 0.5, 0)
s.edge("e8", "d_claim", "s_assigned", "", 1, 0.5, 0, 0.5)
s.edge("e9", "s_assigned", "m_c", "", 0.5, 1, 1, 0.5, pts=[(S, 640)])
s.edge("e10", "m_c", "dd_can")
s.edge("e11", "dd_can", "d_release", "ไม่ได้", 1, 0.5, 0, 0.5)
s.edge("e12", "d_release", "s_requeue", "", 1, 0.5, 0, 0.5)
s.edge("e13", "s_requeue", "cA_out")
s.edge("e14", "dd_can", "dd_date", "ได้", 0.5, 1, 0.5, 0)
s.edge("e15", "dd_date", "m_c", "ยัง<br>(รอจนถึงวัน)", 0, 0.5, 0, 0.5, pts=[(DL, 855), (DL, 640)])

# phase 2: deliver and confirm
s.node("d_start", "proc", "รับวัสดุจากคลัง<br>แล้วกด \"เริ่มจัดส่ง\"", D, 995)
s.node("s_inDel", "proc", "เปลี่ยนสถานะเป็น \"กำลังจัดส่ง\"<br>และแจ้งเตือนผู้เบิก", S, 995, 270, 60)
s.node("m_g", "merge", "", D, 1080)
s.node("d_go", "proc", "นำวัสดุไปยัง<br>สถานที่จัดส่ง", D, 1155)
s.node("dd_meet", "dec", "พบผู้เบิก<br>หรือผู้รับที่ระบุ<br>หรือไม่", D, 1275, 200, 104)
s.node("d_contact", "proc", "ติดต่อผู้เบิก<br>นอกระบบ<br>แล้วนัดส่งใหม่", DR, 1275, 140, 70)
s.node("d_hand", "proc", "ส่งมอบวัสดุ<br>แล้วเลือก<br>\"ส่งถึงมือ\"", DL, 1410, 140, 70)
s.node("dd_allow", "dec", "ผู้เบิกอนุญาตให้<br>วางไว้ ณ จุดที่ระบุ<br>หรือไม่", D, 1410, 200, 104)
s.node("d_drop", "proc", "วางวัสดุ ถ่ายรูป 1–3 รูป<br>ระบุจุดที่วาง แล้วเลือก<br>\"วางไว้ ณ จุดที่ระบุ\"", D, 1545, 230, 76)
s.node("m_d", "merge", "", D, 1635)
s.node("d_confirm", "proc", "กด \"ยืนยันการจัดส่ง\"", D, 1705, 210, 50)
s.node("s_done", "proc", "บันทึกผลการส่งมอบและหลักฐาน<br>เปลี่ยนสถานะเป็น \"จัดส่งแล้ว\"", S, 1705, 290, 64)
s.node("s_notify", "proc", "แจ้งเตือนผู้เบิกว่าจัดส่งแล้ว", S, 1795, 260, 50)
s.node("end2", "term", "สิ้นสุด", D, 1885)
s.edge("e16", "dd_date", "d_start", "ถึงแล้ว", 0.5, 1, 0.5, 0)
s.edge("e17", "d_start", "s_inDel", "", 1, 0.5, 0, 0.5)
s.edge("e18", "s_inDel", "m_g", "", 0.5, 1, 1, 0.5, pts=[(S, 1080)])
s.edge("e19", "m_g", "d_go")
s.edge("e20", "d_go", "dd_meet")
s.edge("e21", "dd_meet", "d_hand", "พบ", 0, 0.5, 0.5, 0, pts=[(DL, 1275)])
s.edge("e22", "dd_meet", "dd_allow", "ไม่พบ", 0.5, 1, 0.5, 0)
s.edge("e23", "dd_allow", "d_contact", "ไม่อนุญาต", 1, 0.5, 0.5, 1, pts=[(DR, 1410)])
s.edge("e24", "d_contact", "m_g", "", 0.5, 0, 1, 0.5, pts=[(DR, 1080)])
s.edge("e25", "dd_allow", "d_drop", "อนุญาต", 0.5, 1, 0.5, 0)
s.edge("e26", "d_hand", "m_d", "", 0.5, 1, 0, 0.5, pts=[(DL, 1635)])
s.edge("e27", "d_drop", "m_d")
s.edge("e28", "m_d", "d_confirm")
s.edge("e29", "d_confirm", "s_done", "", 1, 0.5, 0, 0.5)
s.edge("e30", "s_done", "s_notify")
s.edge("e31", "s_notify", "end2", "", 0.5, 1, 1, 0.5, pts=[(S, 1885)])

s.write(sys.argv[1], "uc10-swimlane-v2")
print("ok")
