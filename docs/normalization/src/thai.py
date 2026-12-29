"""คำอธิบายภาษาไทยของคอลัมน์"""
W = dict(x.split("=") for x in """requisitionId=รหัสใบเบิก|materialId=รหัสวัสดุ|requestedQty=จำนวนที่ขอเบิก|issuedQty=จำนวนที่จ่ายจริง|materialCode=รหัสที่ใช้เรียกวัสดุ|materialName=ชื่อวัสดุ|model=รุ่น/ขนาด|unit=หน่วยนับ
number=เลขที่ใบเบิก|type=ประเภท|purpose=วัตถุประสงค์|requesterId=ผู้เบิก|requesterName=ชื่อผู้เบิก|requestedAt=วันที่ขอเบิก|roomId=ห้องที่ใช้|roomName=ชื่อห้อง|otherLocation=สถานที่อื่น|fundSource=แหล่งเงิน
acknowledgedAt=เวลารับทราบ|acknowledgedById=ผู้รับทราบ|acknowledgedByName=ชื่อผู้รับทราบ|preparedAt=เวลาจัดเตรียมเสร็จ|preparedById=ผู้จัดเตรียม|preparedByName=ชื่อผู้จัดเตรียม|cancelledAt=เวลายกเลิก
fulfillmentMethod=วิธีรับวัสดุ|deliveryRoomId=ห้องที่ให้ส่ง|deliveryRoomName=ชื่อห้องที่ให้ส่ง|deliveryOtherLocation=ที่ส่งอื่น|deliveryDate=วันที่ต้องการรับ|deliverySlot=ช่วงเวลา|handoverMethod=วิธีส่งมอบ|deliveryNote=หมายเหตุถึงผู้ส่ง
courierId=ผู้จัดส่ง|courierName=ชื่อผู้จัดส่ง|assignedAt=เวลารับงาน|outForDeliveryAt=เวลาเริ่มส่ง|deliveredAt=เวลาส่งถึง|deliveryResultNote=หมายเหตุผู้ส่ง|photoContent=รูปหลักฐาน|photoMimeType=ชนิดไฟล์รูป|photoCreatedAt=เวลาแนบรูป
officerConfirmedAt=เวลา จนท. ยืนยัน|officerConfirmedById=จนท. ที่ยืนยัน|officerConfirmedByName=ชื่อ จนท. ที่ยืนยัน|requesterConfirmedAt=เวลาผู้เบิกยืนยัน|pointsEligible=มีสิทธิ์ได้แต้ม|pickupPointsResult=ผลการให้แต้ม
courierRating=ดาวผู้จัดส่ง|courierComment=ความเห็นผู้จัดส่ง|courierReviewCreatedAt=เวลารีวิว|courierReviewUpdatedAt=เวลาแก้รีวิว|status=สถานะ|receivedAt=เวลารับครบ 2 ฝ่าย|signerRole=บทบาทผู้เซ็น|signerName=ชื่อผู้เซ็น|signatureImage=รูปลายเซ็น
purchaseRequestId=รหัสคำขอจัดซื้อ|lineNo=ลำดับรายการ|spec=คุณลักษณะ|quantity=จำนวน|reason=เหตุผล|neededDate=วันที่ต้องการใช้|requisitionType=ประเภทการเบิก|createdAt=เวลาบันทึก|startedAt=เวลาเริ่มดำเนินการ|startedById=ผู้เริ่มดำเนินการ
startedByName=ชื่อผู้เริ่มดำเนินการ|completedAt=เวลาเสร็จ|completedById=ผู้ทำเสร็จ|completedByName=ชื่อผู้ทำเสร็จ|requisitionNumber=เลขที่ใบเบิก|code=รหัสที่ใช้เรียกวัสดุ|name=ชื่อ|categoryId=หมวดหมู่|categoryName=ชื่อหมวดหมู่
unitPriceSatang=ราคาต่อหน่วย|reorderPoint=จุดสั่งซื้อขั้นต่ำ|imageUrl=ที่อยู่รูป|archivedAt=เวลาเลิกใช้|imageContent=รูปวัสดุ|imageUpdatedAt=เวลาแก้รูป|openingQuantity=ยอดตั้งต้น|openingRecordedAt=เวลาบันทึกยอดตั้งต้น
openingRecordedById=ผู้บันทึกยอดตั้งต้น|openingRecordedByName=ชื่อผู้บันทึก|balance=ยอดคงเหลือ|available=ยอดที่เบิกได้|receiptId=รหัสการรับเข้า|receivedDate=วันที่รับเข้า|note=หมายเหตุ|recordedById=ผู้บันทึก|recordedByName=ชื่อผู้บันทึก
reviewerId=ผู้รีวิว|supplyReviewId=รหัสรีวิว|reviewerName=ชื่อผู้รีวิว|rating=ดาว 1–5|comment=ความเห็น|updatedAt=เวลาแก้ไข|pointTransactionId=รหัสรายการแต้ม|amount=จำนวนแต้ม (+/−)|userId=ผู้ใช้|userName=ชื่อผู้ใช้
reviewMaterialName=ชื่อวัสดุที่รีวิว|redemptionId=รหัสการแลก|rewardName=ชื่อของขวัญตอนแลก|pickupDay=วันที่มารับ|pointBalance=แต้มคงเหลือ|rewardId=ของขวัญ|pointsSpent=แต้มที่ใช้ตอนแลก|handedOverAt=เวลามอบ|handedOverById=ผู้มอบ
handedOverByName=ชื่อผู้มอบ|cancelledById=ผู้ยกเลิก|cancelledByName=ชื่อผู้ยกเลิก|description=รายละเอียด|pointCost=แต้มที่ใช้แลก|stock=จำนวนที่แลกได้|isActive=เปิดให้แลก|fiscalYear=ปีงบประมาณ|updatedById=ผู้แก้ไข|updatedByName=ชื่อผู้แก้ไข
notificationId=รหัสการแจ้งเตือน|refType=ชนิดเอกสารที่อ้างถึง|refId=รหัสเอกสารที่อ้างถึง|message=ข้อความ|isRead=อ่านแล้ว|email=อีเมล|passwordHash=รหัสผ่านที่เข้ารหัส|role=บทบาท|position=ตำแหน่ง|requisitionSignature=ลายเซ็นปัจจุบัน
courierAvailable=พร้อมรับงานส่ง|approverId=รหัสผู้อนุมัติ|content=ไฟล์รูป|mimeType=ชนิดไฟล์|recordedAt=เวลาบันทึก|customName=ชื่อวัสดุนอกระบบ|customUnit=หน่วยวัสดุนอกระบบ|id=รหัส|officialTask=งานราชการ (เลิกใช้)
approverName=ชื่อผู้อนุมัติ|approverSignatureImage=ลายเซ็นผู้อนุมัติ|officerName=ชื่อเจ้าหน้าที่|officerSignatureImage=ลายเซ็นเจ้าหน้าที่|image=รูปลายเซ็น""".replace("\n", "|").split("|"))


def th(table, col):
    if col == "receivedAt" and "Receipt" in table:
        return "วันที่รับเข้า"
    if col == "userId" and table.startswith(("Point", "Reward", "Redem")):
        return "เจ้าของแต้ม" if table.startswith("Point") else "ผู้แลก"
    if col == "amount" and table.startswith("Budget"):
        return "จำนวนเงิน"
    return W[col]
