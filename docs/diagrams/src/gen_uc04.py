import sys
from swim import Swim

s = Swim("UC-04 จัดการคำขอจัดซื้อวัสดุเพิ่ม",
         [("ผู้เบิก", 460), ("ระบบ", 520), ("เจ้าหน้าที่พัสดุ", 380)],
         [("ขั้นเตรียมการ", 94, 340), ("ขั้นกรอกคำขอ", 340, 940),
          ("ขั้นตรวจสอบและส่งคำขอ", 940, 1560), ("ขั้นดำเนินการและติดตามสถานะ", 1560, 2400)])
XR, XRL = 290, 140
XS, XSR = 745, 955
XO = 1240

# phase 1
s.node("start", "term", "เริ่มต้น", XR, 125)
s.node("p_open", "proc", "กดปุ่ม \"แจ้งจัดซื้อเพิ่ม\"<br>จากหน้าเลือกวัสดุ<br>หรือจากการ์ดวัสดุที่หมด", XR, 210, 230, 70)
s.node("io_form", "io", "แสดงฟอร์มแจ้งจัดซื้อเพิ่ม<br>(ถ้ามาจากการ์ดวัสดุ<br>เลือกวัสดุนั้นไว้ให้)", XS, 290, 260, 70)
s.edge("e1", "start", "p_open")
s.edge("e2", "p_open", "io_form", "", 1, 0.5, 0.5, 0)

# phase 2
s.node("m1", "merge", "", XR, 395)
s.node("cA_in", "conn", "A", XRL, 395)
s.node("d_exist", "dec", "วัสดุที่ต้องการ<br>มีในระบบหรือไม่", XR, 485)
s.node("p_pick", "proc", "ค้นหาและเลือก<br>วัสดุจากรายการ", XRL + 25, 600, 170, 60)
s.node("p_new", "proc", "กรอกชื่อวัสดุ<br>รายละเอียด และหน่วยนับ", XR + 130, 600, 190, 64)
s.node("m2", "merge", "", XR, 690)
s.node("p_qty", "proc", "ระบุจำนวนที่ต้องการ", XR, 770, 200, 56)
s.node("d_more", "dec", "เพิ่มวัสดุอื่น<br>อีกหรือไม่", XR, 875)
s.node("cA_1", "conn", "A", XRL - 30, 875)
s.edge("e3", "io_form", "m1", "", 0, 0.5, 0.5, 0, pts=[(XR, 290)])
s.edge("e4", "cA_in", "m1")
s.edge("e5", "m1", "d_exist")
s.edge("e6", "d_exist", "p_pick", "มีในระบบ", 0, 0.5, 0.5, 0)
s.edge("e7", "d_exist", "p_new", "ไม่มีในระบบ", 1, 0.5, 0.5, 0)
s.edge("e8", "p_pick", "m2", "", 0.5, 1, 0, 0.5)
s.edge("e9", "p_new", "m2", "", 0.5, 1, 1, 0.5)
s.edge("e10", "m2", "p_qty")
s.edge("e11", "p_qty", "d_more")
s.edge("e12", "d_more", "cA_1", "ใช่", 0, 0.5, 1, 0.5)

# phase 3
s.node("p_reason", "proc", "ระบุวันที่ต้องการใช้<br>และเหตุผลที่ขอ", XR, 995)
s.node("p_check", "proc", "กดตรวจสอบคำขอ", XR, 1095, 200, 56)
s.node("d_valid", "dec", "ข้อมูลครบ<br>และถูกต้องหรือไม่", XS, 1095, 210, 100)
s.node("p_err", "proc", "แสดงข้อผิดพลาด<br>ในช่องที่ไม่ถูกต้อง", XSR, 1095, 140, 64)
s.node("cA_2", "conn", "A", XSR, 1175)
s.node("io_confirm", "io", "แสดงหน้ายืนยันคำขอ<br>(รายการวัสดุ วันที่ต้องการ<br>และเหตุผล)", XS, 1215, 260, 70)
s.node("d_send", "dec", "ยืนยันส่ง<br>คำขอหรือไม่", XR, 1310)
s.node("cA_3", "conn", "A", XRL - 40, 1310)
s.node("p_save", "proc", "บันทึกคำขอจัดซื้อเพิ่ม<br>สถานะ \"รอดำเนินการ\"<br>และแสดงข้อความส่งสำเร็จ", XS, 1415, 260, 70)
s.node("p_notifyO", "proc", "แจ้งเตือนคำขอจัดซื้อใหม่<br>ถึงเจ้าหน้าที่พัสดุ", XS, 1510, 260, 56)
s.edge("e13", "d_more", "p_reason", "ไม่", 0.5, 1, 0.5, 0)
s.edge("e14", "p_reason", "p_check")
s.edge("e15", "p_check", "d_valid", "", 1, 0.5, 0, 0.5)
s.edge("e16", "d_valid", "p_err", "ไม่", 1, 0.5, 0, 0.5)
s.edge("e17", "p_err", "cA_2")
s.edge("e18", "d_valid", "io_confirm", "ใช่", 0.5, 1, 0.5, 0)
s.edge("e19", "io_confirm", "d_send", "", 0, 0.5, 0.5, 0, pts=[(XR, 1215)])
s.edge("e20", "d_send", "cA_3", "แก้ไข", 0, 0.5, 1, 0.5)
s.edge("e21", "d_send", "p_save", "ยืนยัน", 0.5, 1, 0, 0.5, pts=[(XR, 1415)])
s.edge("e22", "p_save", "p_notifyO")

# phase 4
s.node("o_view", "proc", "เปิดดูรายละเอียด<br>คำขอจัดซื้อเพิ่ม", XO, 1625, 210, 60)
s.node("o_start", "proc", "กด \"เริ่มดำเนินการ\"", XO, 1730, 210, 56)
s.node("p_inprog", "proc", "เปลี่ยนสถานะเป็น<br>\"กำลังดำเนินการ\"", XS, 1730, 240, 60)
s.node("o_procure", "proc", "จัดหาวัสดุ<br>(บันทึกรับเข้าได้จาก<br>ปุ่มลัดในหน้ารายละเอียด)", XO, 1840, 210, 70)
s.node("o_done", "proc", "กด \"ดำเนินการเสร็จสิ้น\"<br>และยืนยัน", XO, 1950, 210, 60)
s.node("p_status", "proc", "เปลี่ยนสถานะเป็น<br>\"ดำเนินการเสร็จสิ้น\"", XS, 1950, 240, 60)
s.node("p_notifyR", "proc", "แจ้งเตือนผู้เบิก<br>ว่าคำขอดำเนินการเสร็จสิ้น", XS, 2050, 240, 60)
s.node("p_track", "proc", "ติดตามสถานะคำขอ<br>(รายการคำขอของฉัน)", XR, 2150, 210, 60)
s.node("io_status", "io", "แสดงรายละเอียดคำขอ<br>และ timeline สถานะ 3 ขั้น", XS, 2245, 250, 60)
s.node("end", "term", "สิ้นสุด", XR, 2335)
s.edge("e23", "p_notifyO", "o_view", "", 1, 0.5, 0.5, 0, pts=[(XO, 1510)])
s.edge("e24", "o_view", "o_start")
s.edge("e25", "o_start", "p_inprog", "", 0, 0.5, 1, 0.5)
s.edge("e26", "p_inprog", "o_procure", "", 0.5, 1, 0, 0.5, pts=[(XS, 1840)])
s.edge("e27", "o_procure", "o_done")
s.edge("e28", "o_done", "p_status", "", 0, 0.5, 1, 0.5)
s.edge("e29", "p_status", "p_notifyR")
s.edge("e30", "p_notifyR", "p_track", "", 0, 0.5, 0.5, 0, pts=[(XR, 2050)])
s.edge("e31", "p_track", "io_status", "", 0.5, 1, 0, 0.5, pts=[(XR, 2245)])
s.edge("e32", "io_status", "end", "", 0.5, 1, 1, 0.5, pts=[(XS, 2335)])

s.write(sys.argv[1], "uc04-swimlane")
print("ok")
