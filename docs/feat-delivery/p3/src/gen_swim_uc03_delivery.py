"""Swimlane ส่วนต่อเติม UC-03: เลือกวิธีรับวัสดุและระบุข้อมูลการจัดส่ง."""
import sys
from swim import Swim

s = Swim("Swimlane ส่วนต่อเติม UC-03 การเลือกวิธีรับวัสดุ",
         [("ผู้เบิก", 600), ("ระบบ", 480)],
         [("ขั้นเลือกวัสดุ<br>(ขั้นเดิม)", 94, 320), ("ขั้นเลือก<br>วิธีรับวัสดุ", 320, 1060),
          ("ขั้นตรวจทาน", 1060, 1400)])
XR = 200     # requester main column
XB = 490     # requester delivery-details column
S = 860      # system main column
SE = 1060    # system error column

# phase 1: the existing UC-03 steps, collapsed
s.node("start", "term", "เริ่มต้น", XR, 130)
s.node("p_prev", "proc", "เลือกวัสดุ ระบุจำนวน<br>และประเภทการเบิก<br>(ขั้นเดิมของ UC-03)", XR, 225, 220, 70)
s.edge("e1", "start", "p_prev")

# phase 2: choose fulfillment method and fill in delivery details
s.node("cA_in", "conn", "A", 110, 360)
s.node("m0", "merge", "", XR, 360)
s.node("d_method", "dec", "เลือก<br>วิธีรับวัสดุ", XR, 445)
s.node("p_loc", "proc", "ระบุสถานที่จัดส่ง<br>(ค่าเริ่มต้นจากสถานที่ใช้งาน<br>เลือกห้องหรือพิมพ์เอง)", XB, 445, 220, 76)
s.node("p_date", "proc", "ระบุวันที่ต้องการรับของ<br>และช่วงเวลา<br>(เช้า / บ่าย / ไม่ระบุ)", XB, 560, 220, 76)
s.node("d_hand", "dec", "เลือก<br>วิธีส่งมอบ", XB, 680)
s.node("p_handOnly", "proc", "ส่งถึงมือ", XB - 100, 800, 110, 46)
s.node("p_dropOk", "proc", "วางไว้ ณ<br>จุดที่ระบุได้", XB + 100, 800, 110, 56)
s.node("m_h", "merge", "", XB, 875)
s.node("p_note", "proc", "ระบุหมายเหตุถึงผู้จัดส่ง<br>(ไม่บังคับ)", XB, 950, 220, 56)
s.node("m1", "merge", "", XR, 1025)
s.edge("e2", "p_prev", "m0")
s.edge("e3", "cA_in", "m0")
s.edge("e4", "m0", "d_method")
s.edge("e5", "d_method", "p_loc", "ให้จัดส่ง", 1, 0.5, 0, 0.5)
s.edge("e6", "d_method", "m1", "มารับเอง<br>(ค่าเริ่มต้น)", 0.5, 1, 0.5, 0)
s.edge("e7", "p_loc", "p_date")
s.edge("e8", "p_date", "d_hand")
s.edge("e9", "d_hand", "p_handOnly", "", 0, 0.5, 0.5, 0, pts=[(XB - 100, 680)])
s.edge("e10", "d_hand", "p_dropOk", "", 1, 0.5, 0.5, 0, pts=[(XB + 100, 680)])
s.edge("e11", "p_handOnly", "m_h", "", 0.5, 1, 0, 0.5, pts=[(XB - 100, 875)])
s.edge("e12", "p_dropOk", "m_h", "", 0.5, 1, 1, 0.5, pts=[(XB + 100, 875)])
s.edge("e13", "m_h", "p_note")
s.edge("e14", "p_note", "m1", "", 0.5, 1, 1, 0.5, pts=[(XB, 1025)])

# phase 3: system validates and shows the review page
s.node("p_review", "proc", "กด \"ไปตรวจทาน\"", XR, 1125, 200, 50)
s.node("d_valid", "dec", "ข้อมูลครบ<br>และถูกต้องหรือไม่", S, 1125, 210, 100)
s.node("p_err", "proc", "แสดงข้อผิดพลาด<br>ที่ช่องที่ไม่ครบ<br>หรือไม่ถูกต้อง", SE, 1125, 140, 70)
s.node("cA_out", "conn", "A", SE, 1215)
s.node("io_review", "io", "แสดงหน้าตรวจทาน<br>พร้อมวิธีรับวัสดุและข้อมูลการจัดส่ง", S, 1255, 300, 64)
s.node("end", "term", "ต่อขั้นยืนยันส่ง<br>ใบเบิกของ UC-03", XR, 1345, 170, 56)
s.edge("e15", "m1", "p_review")
s.edge("e16", "p_review", "d_valid", "", 1, 0.5, 0, 0.5)
s.edge("e17", "d_valid", "p_err", "ไม่", 1, 0.5, 0, 0.5)
s.edge("e18", "p_err", "cA_out")
s.edge("e19", "d_valid", "io_review", "ใช่", 0.5, 1, 0.5, 0)
s.edge("e20", "io_review", "end", "", 0.5, 1, 1, 0.5, pts=[(S, 1345)])

s.write(sys.argv[1], "uc03-delivery-swimlane")
print("ok")
