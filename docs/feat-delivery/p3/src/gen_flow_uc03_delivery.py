"""Flowchart ส่วนต่อเติม UC-03: เลือกวิธีรับวัสดุและระบุข้อมูลการจัดส่ง."""
import sys
from flow import Flow

f = Flow("Flowchart ส่วนต่อเติม UC-03 การเลือกวิธีรับวัสดุ", 1000, 1500)
X = 430
XR = 720
XL = 150

f.node("start", "term", "เริ่มต้น", X, 100)
f.node("p_prev", "proc", "เลือกวัสดุ ระบุจำนวน<br>และประเภทการเบิก<br>(ขั้นเดิมของ UC-03)", X, 190, 220, 70)
f.node("m0", "merge", "", X, 270)
f.node("d_method", "dec", "เลือก<br>วิธีรับวัสดุ", X, 360)
f.node("p_loc", "proc", "ระบุสถานที่จัดส่ง<br>(ค่าเริ่มต้นจากสถานที่ใช้งาน<br>เลือกห้องหรือพิมพ์เอง)", XR, 360, 240, 76)
f.node("p_date", "proc", "ระบุวันที่ต้องการรับของ<br>และช่วงเวลา<br>(เช้า / บ่าย / ไม่ระบุ)", XR, 475, 240, 76)
f.node("d_hand", "dec", "เลือก<br>วิธีส่งมอบ", XR, 600)
f.node("p_handOnly", "proc", "ส่งถึงมือ", XR - 150, 720, 130, 46)
f.node("p_dropOk", "proc", "วางไว้ ณ<br>จุดที่ระบุได้", XR + 150, 720, 130, 56)
f.node("m_h", "merge", "", XR, 800)
f.node("p_note", "proc", "ระบุหมายเหตุถึงผู้จัดส่ง<br>(ไม่บังคับ)", XR, 875, 230, 56)
f.node("m1", "merge", "", X, 960)
f.node("p_review", "proc", "กด \"ไปตรวจทาน\"", X, 1035)
f.node("d_valid", "dec", "ข้อมูลครบ<br>และถูกต้องหรือไม่", X, 1145, 210, 100)
f.node("p_err", "proc", "แสดงข้อผิดพลาด<br>ที่ช่องที่ไม่ครบ<br>หรือไม่ถูกต้อง", XL, 1145, 160, 70)
f.node("io_review", "io", "แสดงหน้าตรวจทาน<br>พร้อมวิธีรับวัสดุและข้อมูลการจัดส่ง", X, 1270, 300, 64)
f.node("end", "term", "ต่อขั้นยืนยันส่ง<br>ใบเบิกของ UC-03", X, 1375, 170, 56)

f.edge("e1", "start", "p_prev")
f.edge("e2", "p_prev", "m0")
f.edge("e3", "m0", "d_method")
f.edge("e4", "d_method", "p_loc", "ให้จัดส่ง", 1, 0.5, 0, 0.5)
f.edge("e5", "d_method", "m1", "มารับเอง<br>(ค่าเริ่มต้น)", 0.5, 1, 0.5, 0)
f.edge("e6", "p_loc", "p_date")
f.edge("e7", "p_date", "d_hand")
f.edge("e8", "d_hand", "p_handOnly", "", 0, 0.5, 0.5, 0, pts=[(XR - 150, 600)])
f.edge("e9", "d_hand", "p_dropOk", "", 1, 0.5, 0.5, 0, pts=[(XR + 150, 600)])
f.edge("e10", "p_handOnly", "m_h", "", 0.5, 1, 0, 0.5, pts=[(XR - 150, 800)])
f.edge("e11", "p_dropOk", "m_h", "", 0.5, 1, 1, 0.5, pts=[(XR + 150, 800)])
f.edge("e12", "m_h", "p_note")
f.edge("e13", "p_note", "m1", "", 0.5, 1, 1, 0.5, pts=[(XR, 960)])
f.edge("e14", "m1", "p_review")
f.edge("e15", "p_review", "d_valid")
f.edge("e16", "d_valid", "p_err", "ไม่", 0, 0.5, 1, 0.5)
f.edge("e17", "p_err", "m0", "", 0.5, 0, 0, 0.5, pts=[(XL, 270)])
f.edge("e18", "d_valid", "io_review", "ใช่", 0.5, 1, 0.5, 0)
f.edge("e19", "io_review", "end")

f.write(sys.argv[1], "uc03-delivery-flowchart")
print("ok")
