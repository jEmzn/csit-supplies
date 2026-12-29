"""โครงสร้างตารางทุกขั้น (1NF, 2NF, 3NF) เป็นข้อมูลชุดเดียว ใช้ทั้งวาด ER และตรวจ normal form

คอลัมน์เขียนเป็น  ชื่อ[?][!แท็ก][>ตารางแม่]
  ?   เป็น null ได้        !P ขึ้นกับบางส่วนของคีย์ (partial)    !T ขึ้นกับคอลัมน์ที่ไม่ใช่คีย์ (transitive)
  !U  ไม่ซ้ำ (คีย์สำรอง)    !D คำนวณได้ (derived) ไม่เก็บ         >X คีย์นอกไปตาราง X
fds = การขึ้นต่อกันอื่นนอกจาก "คีย์หลัก -> ทุกคอลัมน์" และ "คีย์สำรอง -> ทุกคอลัมน์"
"""
import re


class Table:
    def __init__(self, name, th, src, pk, cols, fds=(), loose=()):
        self.name, self.th, self.src, self.pk = name, th, src, pk.split()
        self.cols = []
        for t in cols.split():
            m = re.fullmatch(r"(\w+)(\?)?((?:!\w)*)(?:>(\w+))?", t)
            assert m, t
            tags = m[3].replace("!", "")
            self.cols.append(dict(name=m[1], null=bool(m[2]), tags=tags, fk=m[4], pk=m[1] in self.pk))
        names = [c["name"] for c in self.cols]
        assert len(set(names)) == len(names), name
        assert set(self.pk) <= set(names), name
        self.fds = [(tuple(a.split()), tuple(b.split())) for a, b in fds]
        self.loose = [tuple(x.split()) for x in loose]  # (คอลัมน์, ตาราง) ที่อ้างถึงกันแต่เป็น FK จริงไม่ได้

    @property
    def stored(self):
        return [c["name"] for c in self.cols if "D" not in c["tags"]]

    @property
    def keys(self):
        return [tuple(self.pk)] + [(c["name"],) for c in self.cols if "U" in c["tags"] and not c["null"]]


def stage(*tables):
    return {t.name: t for t in tables}


HEAD_1 = """number!P type!P purpose?!P requesterId!P>UserRegister requesterName!P requestedAt!P roomId?!P roomName?!P otherLocation?!P
 fundSource?!P acknowledgedAt?!P acknowledgedById?!P>UserRegister acknowledgedByName?!P preparedAt?!P preparedById?!P>UserRegister preparedByName?!P cancelledAt?!P
 fulfillmentMethod!P deliveryRoomId?!P deliveryRoomName?!P deliveryOtherLocation?!P deliveryDate?!P deliverySlot?!P handoverMethod?!P deliveryNote?!P
 courierId?!P>UserRegister courierName?!P assignedAt?!P outForDeliveryAt?!P deliveredAt?!P deliveryResultNote?!P photoContent?!P photoMimeType?!P photoCreatedAt?!P
 officerConfirmedAt?!P officerConfirmedById?!P>UserRegister officerConfirmedByName?!P requesterConfirmedAt?!P pointsEligible!P pickupPointsResult?!P
 courierRating?!P courierComment?!P courierReviewCreatedAt?!P courierReviewUpdatedAt?!P"""


def names(spec):
    return " ".join(re.match(r"\w+", t)[0] for t in spec.split())


REQ_T = [("requesterId", "requesterName"), ("roomId", "roomName"), ("acknowledgedById", "acknowledgedByName"),
         ("preparedById", "preparedByName"), ("deliveryRoomId", "deliveryRoomName"), ("courierId", "courierName"),
         ("officerConfirmedById", "officerConfirmedByName")]
PR_HEAD_1 = """requesterId!P>UserRegister requesterName!P reason!P neededDate!P requisitionType?!P roomId?!P roomName?!P otherLocation?!P createdAt!P
 startedAt?!P startedById?!P>UserRegister startedByName?!P completedAt?!P completedById?!P>UserRegister completedByName?!P cancelledAt?!P requisitionId?!P requisitionNumber?!P"""
PR_T = [("requesterId", "requesterName"), ("roomId", "roomName"), ("startedById", "startedByName"),
        ("completedById", "completedByName"), ("requisitionId", "requisitionNumber")]
MAT_T = [("categoryId", "categoryName"), ("openingRecordedById", "openingRecordedByName")]
RED_T = [("userId", "userName"), ("handedOverById", "handedOverByName"), ("cancelledById", "cancelledByName")]
PT_T = [("userId", "userName"), ("requisitionId", "requisitionNumber userId"), ("supplyReviewId", "reviewMaterialName userId"),
        ("redemptionId", "rewardName userId")]

NF1 = stage(
    Table("RequisitionForm", "ใบเบิกวัสดุ", "เอกสาร D1 · 1 แถวต่อวัสดุ 1 รายการ", "requisitionId materialId",
          "requisitionId materialId>MaterialRegister requestedQty issuedQty? materialCode!P materialName!P model?!P unit!P " + HEAD_1 + " status!D receivedAt?!D",
          [("requisitionId", names(HEAD_1)), ("materialId", "materialCode materialName model unit"), ("number", "requisitionId")] + REQ_T),
    Table("RequisitionSignForm", "ลายเซ็นในใบเบิก", "เอกสาร D1 · 1 แถวต่อผู้เซ็น 1 คน", "requisitionId signerRole",
          "requisitionId signerRole signerName signatureImage", loose=["requisitionId RequisitionForm"]),
    Table("PurchaseRequestForm", "คำขอจัดซื้อเพิ่ม", "เอกสาร D2 · 1 แถวต่อวัสดุ 1 รายการ", "purchaseRequestId lineNo",
          "purchaseRequestId lineNo materialId?>MaterialRegister materialName!T unit?!T spec? quantity " + PR_HEAD_1 + " status!D",
          [("purchaseRequestId", names(PR_HEAD_1)), ("materialId", "materialName unit")] + PR_T, loose=["requisitionId RequisitionForm"]),
    Table("MaterialRegister", "ทะเบียนวัสดุ", "เอกสาร D3", "materialId",
          """materialId code!U name categoryId categoryName!T model? unit unitPriceSatang? reorderPoint imageUrl? archivedAt? imageContent? imageUpdatedAt?
          openingQuantity? openingRecordedAt? openingRecordedById?>UserRegister openingRecordedByName?!T balance!D available!D""", MAT_T),
    Table("StockReceiptForm", "บันทึกการรับเข้าวัสดุ", "เอกสาร D4", "receiptId",
          """receiptId materialId>MaterialRegister materialCode!T materialName!T unit!T quantity receivedAt note? recordedById>UserRegister recordedByName!T createdAt""",
          [("materialId", "materialCode materialName unit"), ("recordedById", "recordedByName")]),
    Table("SupplyReviewForm", "รีวิววัสดุ", "เอกสาร D5", "reviewerId materialId",
          "reviewerId>UserRegister materialId>MaterialRegister supplyReviewId!U reviewerName!P materialCode!P materialName!P rating comment? createdAt updatedAt",
          [("reviewerId", "reviewerName"), ("materialId", "materialCode materialName")]),
    Table("PointStatement", "รายการเดินแต้ม", "เอกสาร D6", "pointTransactionId",
          """pointTransactionId type amount createdAt userId!T>UserRegister userName!T requisitionId? requisitionNumber?!T supplyReviewId?>SupplyReviewForm reviewMaterialName?!T
          redemptionId?>RedemptionForm rewardName?!T pickupDay?!D pointBalance!D""", PT_T, loose=["requisitionId RequisitionForm"]),
    Table("RedemptionForm", "รายการแลกของขวัญ", "เอกสาร D7", "redemptionId",
          """redemptionId userId>UserRegister userName!T rewardId>RewardRegister rewardName pointsSpent createdAt handedOverAt? handedOverById?>UserRegister handedOverByName?!T
          cancelledAt? cancelledById?>UserRegister cancelledByName?!T status!D""", RED_T),
    Table("RewardRegister", "ทะเบียนของขวัญ", "เอกสาร D8", "rewardId",
          "rewardId name description? pointCost stock isActive createdAt updatedAt"),
    Table("BudgetForm", "งบประมาณ", "เอกสาร D9 · 1 แถวต่อแหล่งเงิน", "fiscalYear fundSource",
          "fiscalYear fundSource amount updatedAt updatedById>UserRegister updatedByName!T", [("updatedById", "updatedByName")]),
    Table("NotificationList", "การแจ้งเตือน", "เอกสาร D10", "notificationId",
          "notificationId userId>UserRegister type refType!T refId message isRead createdAt", [("type", "refType")]),
    Table("UserRegister", "บัญชีผู้ใช้", "เอกสาร D11", "userId",
          "userId name email!U passwordHash role position? requisitionSignature? courierAvailable createdAt"),
    Table("ApproverSetting", "ผู้อนุมัติในเอกสาร", "เอกสาร D12", "approverId", "approverId name signatureImage"),
)


def up(spec):
    """หัวเอกสารที่ย้ายออกมาในขั้น 2NF: ไม่เป็น partial แล้ว ส่วนชื่อที่ขึ้นกับรหัสยังเป็น transitive"""
    spec = spec.replace("!P", "").replace(">UserRegister", ">User")
    spec = re.sub(r"\b(\w+(?:ByName|RoomName|requesterName|roomName|courierName|requisitionNumber))(\??)(?=\s|$)", r"\1\2!T", " " + spec)
    return re.sub(r"\b(requesterName|roomName|courierName|requisitionNumber)(\??)(?=\s|$)", r"\1\2!T", spec)


NF2 = stage(
    Table("Requisition", "ใบเบิกวัสดุ", "แยกจาก RequisitionForm", "requisitionId",
          "requisitionId " + up(HEAD_1).replace("number ", "number!U ", 1) + " status!D receivedAt?!D", REQ_T),
    Table("RequisitionItem", "รายการในใบเบิก", "ส่วนที่เหลือของ RequisitionForm", "requisitionId materialId",
          "requisitionId>Requisition materialId>Material requestedQty issuedQty?"),
    Table("RequisitionSignature", "ลายเซ็นในใบเบิก", "RequisitionSignForm (ผ่าน 2NF อยู่แล้ว)", "requisitionId signerRole",
          "requisitionId>Requisition signerRole signerName signatureImage"),
    Table("PurchaseRequest", "คำขอจัดซื้อเพิ่ม", "แยกจาก PurchaseRequestForm", "purchaseRequestId",
          "purchaseRequestId " + up(PR_HEAD_1).replace("requisitionId?", "requisitionId?!U>Requisition") + " status!D", PR_T),
    Table("PurchaseRequestItem", "รายการในคำขอจัดซื้อ", "ส่วนที่เหลือของ PurchaseRequestForm", "purchaseRequestId lineNo",
          "purchaseRequestId>PurchaseRequest lineNo materialId?>Material materialName!T unit?!T spec? quantity", [("materialId", "materialName unit")]),
    Table("Material", "วัสดุ", "MaterialRegister + ส่วนที่แยกจากใบเบิกและรีวิว", "materialId",
          """materialId code!U name categoryId categoryName!T model? unit unitPriceSatang? reorderPoint imageUrl? archivedAt? imageContent? imageUpdatedAt?
          openingQuantity? openingRecordedAt? openingRecordedById?>User openingRecordedByName?!T balance!D available!D""", MAT_T),
    Table("StockReceipt", "การรับเข้าวัสดุ", "StockReceiptForm (คีย์เดี่ยว ไม่มี partial)", "receiptId",
          "receiptId materialId>Material materialCode!T materialName!T unit!T quantity receivedAt note? recordedById>User recordedByName!T createdAt",
          [("materialId", "materialCode materialName unit"), ("recordedById", "recordedByName")]),
    Table("SupplyReview", "รีวิววัสดุ", "ส่วนที่เหลือของ SupplyReviewForm", "reviewerId materialId",
          "reviewerId>User materialId>Material supplyReviewId!U rating comment? createdAt updatedAt"),
    Table("PointTransaction", "รายการเดินแต้ม", "PointStatement (คีย์เดี่ยว ไม่มี partial)", "pointTransactionId",
          """pointTransactionId type amount createdAt userId!T>User userName!T requisitionId?!U>Requisition requisitionNumber?!T supplyReviewId?!U>SupplyReview reviewMaterialName?!T
          redemptionId?>RewardRedemption rewardName?!T pickupDay?!D pointBalance!D""", PT_T),
    Table("RewardRedemption", "การแลกของขวัญ", "RedemptionForm (คีย์เดี่ยว ไม่มี partial)", "redemptionId",
          """redemptionId userId>User userName!T rewardId>Reward rewardName pointsSpent createdAt handedOverAt? handedOverById?>User handedOverByName?!T
          cancelledAt? cancelledById?>User cancelledByName?!T status!D""", RED_T),
    Table("Reward", "ของขวัญ", "RewardRegister", "rewardId", "rewardId name description? pointCost stock isActive createdAt updatedAt"),
    Table("Budget", "งบประมาณ", "BudgetForm (ผ่าน 2NF อยู่แล้ว)", "fiscalYear fundSource",
          "fiscalYear fundSource amount updatedAt updatedById>User updatedByName!T", [("updatedById", "updatedByName")]),
    Table("Notification", "การแจ้งเตือน", "NotificationList (คีย์เดี่ยว ไม่มี partial)", "notificationId",
          "notificationId userId>User type refType!T refId message isRead createdAt", [("type", "refType")]),
    Table("User", "ผู้ใช้", "UserRegister + ชื่อผู้รีวิว", "userId",
          "userId name email!U passwordHash role position? requisitionSignature? courierAvailable createdAt"),
    Table("RequisitionApprover", "ผู้อนุมัติในเอกสาร", "ApproverSetting", "approverId", "approverId name signatureImage"),
)

NF3 = stage(
    Table("Requisition", "ใบเบิกวัสดุ", "ตัดชื่อห้องและชื่อคนออก", "requisitionId",
          """requisitionId number!U type purpose? requesterId>User requestedAt roomId?>Room otherLocation? fundSource? acknowledgedAt? acknowledgedById?>User
          preparedAt? preparedById?>User cancelledAt? fulfillmentMethod deliveryRoomId?>Room deliveryOtherLocation? deliveryDate? deliverySlot? handoverMethod? deliveryNote?
          courierId?>User assignedAt? outForDeliveryAt? deliveredAt? deliveryResultNote? officerConfirmedAt? officerConfirmedById?>User requesterConfirmedAt?
          pointsEligible pickupPointsResult? status!D receivedAt?!D"""),
    Table("RequisitionItem", "รายการในใบเบิก", "เหมือน 2NF", "requisitionId materialId",
          "requisitionId>Requisition materialId>Material requestedQty issuedQty?"),
    Table("RequisitionSignature", "ลายเซ็นในใบเบิก", "เหมือน 2NF", "requisitionId signerRole",
          "requisitionId>Requisition signerRole signerName signatureImage"),
    Table("DeliveryPhoto", "รูปหลักฐานการจัดส่ง", "แยก 1:1 จาก Requisition", "requisitionId",
          "requisitionId>Requisition content mimeType createdAt"),
    Table("CourierReview", "รีวิวผู้จัดส่ง", "แยก 1:1 จาก Requisition", "requisitionId",
          "requisitionId>Requisition rating comment? createdAt updatedAt"),
    Table("Room", "ห้อง", "ใหม่: roomId → roomName", "roomId", "roomId name!U"),
    Table("PurchaseRequest", "คำขอจัดซื้อเพิ่ม", "ตัดชื่อห้อง ชื่อคน เลขที่ใบเบิก", "purchaseRequestId",
          """purchaseRequestId requesterId>User reason neededDate requisitionType? roomId?>Room otherLocation? createdAt startedAt? startedById?>User
          completedAt? completedById?>User cancelledAt? requisitionId?!U>Requisition status!D"""),
    Table("PurchaseRequestItem", "รายการในคำขอจัดซื้อ", "ชื่อและหน่วยเก็บเฉพาะวัสดุนอกระบบ", "purchaseRequestId lineNo",
          "purchaseRequestId>PurchaseRequest lineNo materialId?>Material customName? customUnit? spec? quantity"),
    Table("Material", "วัสดุ", "ตัดชื่อหมวดหมู่ แยกรูปและยอดตั้งต้น", "materialId",
          "materialId code!U name categoryId>Category model? unit unitPriceSatang? reorderPoint imageUrl? archivedAt? balance!D available!D"),
    Table("Category", "หมวดหมู่วัสดุ", "ใหม่: categoryId → categoryName", "categoryId", "categoryId name!U"),
    Table("MaterialImage", "รูปวัสดุ", "แยก 1:1 จาก Material", "materialId", "materialId>Material content updatedAt"),
    Table("OpeningStock", "ยอดตั้งต้น", "แยก 1:1 จาก Material", "materialId", "materialId>Material quantity recordedAt recordedById>User"),
    Table("StockReceipt", "การรับเข้าวัสดุ", "ตัดข้อมูลวัสดุและชื่อคน", "receiptId",
          "receiptId materialId>Material quantity receivedAt note? recordedById>User createdAt"),
    Table("SupplyReview", "รีวิววัสดุ", "เหมือน 2NF", "reviewerId materialId",
          "reviewerId>User materialId>Material supplyReviewId!U rating comment? createdAt updatedAt"),
    Table("PointTransaction", "รายการเดินแต้ม", "ตัดเจ้าของแต้มและชื่อ · ไม่ซ้ำร่วมกัน (redemptionId, type)", "pointTransactionId",
          """pointTransactionId type amount createdAt requisitionId?!U>Requisition supplyReviewId?!U>SupplyReview redemptionId?>RewardRedemption
          userId!D pickupDay?!D pointBalance!D"""),
    Table("RewardRedemption", "การแลกของขวัญ", "ตัดชื่อคน", "redemptionId",
          "redemptionId userId>User rewardId>Reward rewardName pointsSpent createdAt handedOverAt? handedOverById?>User cancelledAt? cancelledById?>User status!D"),
    Table("Reward", "ของขวัญ", "เหมือน 2NF", "rewardId", "rewardId name description? pointCost stock isActive createdAt updatedAt"),
    Table("Budget", "งบประมาณ", "ตัดชื่อผู้แก้ไข", "fiscalYear fundSource", "fiscalYear fundSource amount updatedAt updatedById>User"),
    Table("Notification", "การแจ้งเตือน", "ตัด refType ที่หาได้จาก type", "notificationId",
          "notificationId userId>User type refId message isRead createdAt refType!D"),
    Table("User", "ผู้ใช้", "เหมือน 2NF", "userId", "userId name email!U passwordHash role position? requisitionSignature? courierAvailable createdAt"),
    Table("RequisitionApprover", "ผู้อนุมัติในเอกสาร", "เหมือน 2NF", "approverId", "approverId name signatureImage"),
)
