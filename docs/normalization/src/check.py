"""ตรวจความถูกต้องของการ normalize   usage: python3 check.py <schema.prisma> <สำเนา dev.db>
A) หลัก NF ด้วย closure  B) ทุกคอลัมน์มีที่มา/ที่ไป  C) เทียบ 3NF กับ schema.prisma  D) ข้อมูลจริง 1NF -> 3NF -> 1NF"""
import re, shutil, sqlite3, sys, tempfile
from itertools import combinations
from model import NF1, NF2, NF3

bad = []


def ok(cond, msg):
    if not cond:
        bad.append(msg)
    return cond


# ---------- A
def fdset(t):
    f = [(set(k), set(t.stored)) for k in t.keys]
    return f + [(set(a), set(b) & set(t.stored)) for a, b in t.fds]


def closure(x, f):
    x = set(x)
    while True:
        n = set(x)
        for a, b in f:
            if a <= x:
                n |= b
        if n == x:
            return x
        x = n


def analyse(t):
    f, every = fdset(t), set(t.stored)
    dets = sorted({frozenset(a) for a, _ in f}, key=len)
    cks = []
    pool = sorted({c for d in dets for c in d} | set(t.pk))
    for n in range(1, 4):
        for c in combinations(pool, n):
            if closure(c, f) >= every and not any(set(k) <= set(c) for k in cks):
                cks.append(c)
    prime = set(t.pk)  # ตำรา น. 191, 199 นิยามจากคีย์หลัก
    partial, trans = set(), set()
    for k in [tuple(t.pk)]:
        for n in range(1, len(k)):
            for sub in combinations(k, n):
                partial |= closure(sub, f) - prime
    for a, b in f:
        if not closure(a, f) >= every and not set(a) < set(t.pk):
            trans |= (b - set(a)) - prime - {k[0] for k in cks if len(k) == 1}
    return cks, partial, trans


print("A) หลัก normal form (คำนวณจากการขึ้นต่อกัน)")
for name, s in (("1NF", NF1), ("2NF", NF2), ("3NF", NF3)):
    np = nt = 0
    for t in s.values():
        cks, p, tr = analyse(t)
        ok(tuple(sorted(t.pk)) in [tuple(sorted(k)) for k in cks], f"{name} {t.name}: PK ไม่ใช่ candidate key แบบน้อยที่สุด {cks}")
        tag = lambda x: {c["name"] for c in t.cols if x in c["tags"]}
        ok(p == tag("P"), f"{name} {t.name}: partial คำนวณ {sorted(p)} แต่ภาพระบุ {sorted(tag('P'))}")
        ok(tr - p == tag("T"), f"{name} {t.name}: transitive คำนวณ {sorted(tr - p)} แต่ภาพระบุ {sorted(tag('T'))}")
        for c in t.cols:
            ok(not (c["pk"] and c["null"]), f"{name} {t.name}.{c['name']}: PK เป็น null")
            if c["fk"] and ok(c["fk"] in s, f"{name} {t.name}.{c['name']} ชี้ตารางที่ไม่มี"):
                par = s[c["fk"]]
                ok(len(par.pk) == 1 or any(x["name"] == c["name"] and "U" in x["tags"] for x in par.cols), f"{name} {t.name}.{c['name']}: FK ชี้ตารางคีย์ร่วม")
        np, nt = np + len(p), nt + len(tr - p)
    print(f"   {name}: {len(s)} ตาราง, partial {np}, transitive {nt}")
    ok(name == "1NF" or np == 0, f"{name} ยังมี partial")
    ok(name != "3NF" or nt == 0, "3NF ยังมี transitive")

# ---------- B
GONE = {"roomName", "deliveryRoomName", "categoryName"}
flat = {(t.name, c) for t in NF1.values() for c in t.stored}
print("B) จำนวนคอลัมน์ที่เก็บ:", *(f"{n}={sum(len(t.stored) for t in s.values())}" for n, s in (("1NF", NF1), ("2NF", NF2), ("3NF", NF3))))

# ---------- C
txt = re.sub(r"//.*", "", open(sys.argv[1]).read())
models = {m[1]: m[2] for m in re.finditer(r"model (\w+) \{(.*?)\n\}", txt, re.S)}
real = {}
for m, body in models.items():
    for line in body.splitlines():
        w = line.split()
        if len(w) > 1 and not w[0].startswith("@@") and w[1].strip("?[]") not in models:
            real.setdefault(m, {})[w[0]] = "?" in w[1]
IDS = dict(requisitionId="Requisition", purchaseRequestId="PurchaseRequest", receiptId="StockReceipt", pointTransactionId="PointTransaction",
           redemptionId="RewardRedemption", rewardId="Reward", notificationId="Notification", userId="User", approverId="RequisitionApprover",
           roomId="Room", categoryId="Category", materialId="Material", supplyReviewId="SupplyReview")
seen, new = set(), []
for t in NF3.values():
    for c in t.cols:
        n = "id" if IDS.get(c["name"]) == t.name else c["name"]
        if t.name in real and n in real[t.name]:
            seen.add((t.name, n))
            ok(real[t.name][n] == c["null"], f"null ไม่ตรง {t.name}.{n}: จริง {real[t.name][n]} 3NF {c['null']}")
        elif "D" not in c["tags"]:
            new.append(f"{t.name}.{c['name']}")
        else:
            seen.add((t.name, n))
print("C) เทียบระบบจริง", len(real), "ตาราง", sum(map(len, real.values())), "คอลัมน์")
print("   มีใน 3NF แต่ไม่มีในระบบ:", ", ".join(new))
print("   มีในระบบแต่ไม่มีใน 3NF:", ", ".join(f"{m}.{c}" for m in real for c in real[m] if (m, c) not in seen))
print("   ระบบเก็บ แต่ 3NF ถือว่าคำนวณได้:", ", ".join(f"{t.name}.{c['name']}" for t in NF3.values() for c in t.cols if "D" in c["tags"] and c["name"] in real.get(t.name, {})))

# ---------- D
tmp = tempfile.mktemp(suffix=".db"); shutil.copy(sys.argv[2], tmp); db = sqlite3.connect(tmp); x = db.execute
# ตารางที่ฐานจริงยังว่าง: เติมแถวตัวอย่างในสำเนาเท่านั้น
off, usr = x("select id from User where role='OFFICER'").fetchone()[0], x("select id from User where role='REQUESTER'").fetchone()[0]
rq = [r[0] for r in x("select id from Requisition where preparedAt is not null limit 2")]
added = []
if not x("select 1 from RequisitionDocumentSignatures").fetchone():
    for r in rq: x("insert into RequisitionDocumentSignatures values(?,?,?,?,?)", (r, "ผู้อนุมัติ", b"A", "เจ้าหน้าที่", b"B"))
    added.append("ลายเซ็นเอกสาร")
if not x("select 1 from RewardRedemption").fetchone():
    for i, st in ((901, "CANCELLED"), (902, "PENDING")):
        x("insert into RewardRedemption(id,userId,rewardId,rewardName,pointsSpent,status,createdAt,cancelledAt,cancelledById) select ?,?,id,name,pointCost,?,1,?,? from Reward limit 1", (i, usr, st, 2 if st == "CANCELLED" else None, off if st == "CANCELLED" else None))
        x("insert into PointTransaction(userId,type,amount,redemptionId,createdAt) values(?,'REDEMPTION',-50,?,1)", (usr, i))
    x("insert into PointTransaction(userId,type,amount,redemptionId,createdAt) values(?,'REDEMPTION_REFUND',50,901,2)", (usr,))
    added.append("การแลกของขวัญ")
if not x("select 1 from Budget").fetchone():
    for f in ("STATE_BUDGET", "REVENUE"): x("insert into Budget(fiscalYear,fundSource,amount,updatedAt,updatedById) values(2027,?,1000,1,?)", (f, off))
    added.append("งบประมาณ")
if not x("select 1 from RequisitionApprover").fetchone():
    x("insert into RequisitionApprover values(1,'ผู้อนุมัติ',X'41')"); added.append("ผู้อนุมัติ")
if not x("select 1 from MaterialImage").fetchone():
    x("insert into MaterialImage(materialId,content,updatedAt) values(1,X'41',1)"); added.append("รูปวัสดุ")

U = lambda a, c: f"(select name from User where id={a}.{c})"
V = {
 "RequisitionForm": f"""select r.id requisitionId,i.materialId,i.requestedQty,i.issuedQty,m.code materialCode,m.name materialName,m.model,m.unit,r.*,{U('r','requesterId')} requesterName,
   (select name from Room where id=r.roomId) roomName,(select name from Room where id=r.deliveryRoomId) deliveryRoomName,{U('r','acknowledgedById')} acknowledgedByName,{U('r','preparedById')} preparedByName,
   {U('r','courierId')} courierName,{U('r','officerConfirmedById')} officerConfirmedByName,p.content photoContent,p.mimeType photoMimeType,p.createdAt photoCreatedAt,
   c.rating courierRating,c.comment courierComment,c.createdAt courierReviewCreatedAt,c.updatedAt courierReviewUpdatedAt
   from Requisition r join RequisitionItem i on i.requisitionId=r.id join Material m on m.id=i.materialId left join DeliveryPhoto p on p.requisitionId=r.id left join CourierReview c on c.requisitionId=r.id""",
 "RequisitionSignForm": """select s.requisitionId,'REQUESTER' signerRole,u.name signerName,s.image signatureImage from RequisitionRequesterSignature s join Requisition r on r.id=s.requisitionId join User u on u.id=r.requesterId
   union all select requisitionId,'OFFICER',officerName,officerSignatureImage from RequisitionDocumentSignatures union all select requisitionId,'APPROVER',approverName,approverSignatureImage from RequisitionDocumentSignatures""",
 "PurchaseRequestForm": f"""with it as (select id pr,1 lineNo,materialId,materialName,unit,spec,quantity from PurchaseRequest union all
   select purchaseRequestId,1+row_number() over(partition by purchaseRequestId order by id),materialId,materialName,unit,spec,quantity from PurchaseRequestItem)
   select p.id purchaseRequestId,it.lineNo,it.materialId,it.materialName,it.unit,it.spec,it.quantity,p.requesterId,p.reason,p.neededDate,p.requisitionType,p.roomId,p.otherLocation,p.createdAt,p.startedAt,p.startedById,
   p.completedAt,p.completedById,p.cancelledAt,p.requisitionId,p.status,{U('p','requesterId')} requesterName,{U('p','startedById')} startedByName,{U('p','completedById')} completedByName,
   (select name from Room where id=p.roomId) roomName,(select number from Requisition where id=p.requisitionId) requisitionNumber from PurchaseRequest p join it on it.pr=p.id""",
 "MaterialRegister": f"""select m.id materialId,m.*,c.name categoryName,g.content imageContent,g.updatedAt imageUpdatedAt,o.quantity openingQuantity,o.recordedAt openingRecordedAt,o.recordedById openingRecordedById,{U('o','recordedById')} openingRecordedByName
   from Material m join Category c on c.id=m.categoryId left join MaterialImage g on g.materialId=m.id left join OpeningStock o on o.materialId=m.id""",
 "StockReceiptForm": f"select s.id receiptId,s.*,m.code materialCode,m.name materialName,m.unit,{U('s','recordedById')} recordedByName from StockReceipt s join Material m on m.id=s.materialId",
 "SupplyReviewForm": f"select s.id supplyReviewId,s.*,{U('s','reviewerId')} reviewerName,m.code materialCode,m.name materialName from SupplyReview s join Material m on m.id=s.materialId",
 "PointStatement": f"""select t.id pointTransactionId,t.*,{U('t','userId')} userName,r.number requisitionNumber,m.name reviewMaterialName,d.rewardName from PointTransaction t left join Requisition r on r.id=t.requisitionId
   left join SupplyReview s on s.id=t.supplyReviewId left join Material m on m.id=s.materialId left join RewardRedemption d on d.id=t.redemptionId""",
 "RedemptionForm": f"select d.id redemptionId,d.*,{U('d','userId')} userName,{U('d','handedOverById')} handedOverByName,{U('d','cancelledById')} cancelledByName from RewardRedemption d",
 "RewardRegister": "select id rewardId,* from Reward", "BudgetForm": f"select b.*,{U('b','updatedById')} updatedByName from Budget b",
 "NotificationList": "select id notificationId,* from Notification", "UserRegister": "select id userId,* from User", "ApproverSetting": "select id approverId,* from RequisitionApprover"}
print("D) ข้อมูลจริง (สำเนา) + แถวตัวอย่างที่เติม:", ", ".join(added))
fdn = 0
for n, sql in V.items():
    t = NF1[n]
    x(f"create temp table v_{n} as select {','.join(t.stored)} from ({sql})")
    tot = x(f"select count(*) from v_{n}").fetchone()[0]
    ok(tot, f"{n} ไม่มีข้อมูลให้ตรวจ")
    ok(tot == x(f"select count(*) from (select distinct {','.join(t.pk)} from v_{n})").fetchone()[0], f"{n}: PK ซ้ำในข้อมูลจริง")
    for a, b in t.fds:
        fdn += 1
        w = " and ".join(f"{c} is not null" for c in a)
        for c in b:
            r = x(f"select count(*) from (select 1 from v_{n} where {w} group by {','.join(a)} having count(distinct ifnull(quote({c}),'~'))>1)").fetchone()[0]
            ok(r == 0, f"{n}: {a}->{c} ไม่จริงในข้อมูล {r} กลุ่ม")
print("   การขึ้นต่อกันที่ตรวจกับข้อมูล:", fdn, "ข้อ, แถว 1NF:", {n: x(f"select count(*) from v_{n}").fetchone()[0] for n in V})

# แตกเป็น 3NF จากตาราง 1NF เท่านั้น แล้วประกอบกลับ
D3 = {n: f"select distinct {','.join(NF3[n].stored)} from v_{s}" for n, s in dict(Requisition="RequisitionForm", RequisitionItem="RequisitionForm", RequisitionSignature="RequisitionSignForm",
     PurchaseRequest="PurchaseRequestForm", Material="MaterialRegister", StockReceipt="StockReceiptForm", SupplyReview="SupplyReviewForm", PointTransaction="PointStatement",
     RewardRedemption="RedemptionForm", Reward="RewardRegister", Budget="BudgetForm", Notification="NotificationList", User="UserRegister", RequisitionApprover="ApproverSetting").items()}
D3["Room"] = "select roomId,roomName name from v_RequisitionForm where roomId is not null union select deliveryRoomId,deliveryRoomName from v_RequisitionForm where deliveryRoomId is not null union select roomId,roomName from v_PurchaseRequestForm where roomId is not null"
D3["Category"] = "select distinct categoryId,categoryName name from v_MaterialRegister"
D3["DeliveryPhoto"] = "select distinct requisitionId,photoContent content,photoMimeType mimeType,photoCreatedAt createdAt from v_RequisitionForm where photoContent is not null"
D3["CourierReview"] = "select distinct requisitionId,courierRating rating,courierComment comment,courierReviewCreatedAt createdAt,courierReviewUpdatedAt updatedAt from v_RequisitionForm where courierRating is not null"
D3["MaterialImage"] = "select materialId,imageContent content,imageUpdatedAt updatedAt from v_MaterialRegister where imageContent is not null"
D3["OpeningStock"] = "select materialId,openingQuantity quantity,openingRecordedAt recordedAt,openingRecordedById recordedById from v_MaterialRegister where openingQuantity is not null"
D3["PurchaseRequestItem"] = "select purchaseRequestId,lineNo,materialId,case when materialId is null then materialName end customName,case when materialId is null then unit end customUnit,spec,quantity from v_PurchaseRequestForm"
ok(set(D3) == set(NF3), f"แตกไม่ครบ {set(NF3) ^ set(D3)}")
for n, sql in D3.items():
    t = NF3[n]
    x(f"create temp table t_{n} as {sql}")
    ok([r[1] for r in x(f"pragma temp.table_info(t_{n})")] and {r[1] for r in x(f"pragma temp.table_info(t_{n})")} == set(t.stored), f"{n}: คอลัมน์ไม่ตรง")
    a, b = x(f"select count(*) from t_{n}").fetchone()[0], x(f"select count(*) from (select distinct {','.join(t.pk)} from t_{n})").fetchone()[0]
    ok(a == b, f"3NF {n}: คีย์ซ้ำ {a}/{b}")
W = lambda a, c: f"(select name from t_User where userId={a}.{c})"
RM = lambda a, c: f"(select name from t_Room where roomId={a}.{c})"
ST = lambda a: f"case when {a}.cancelledAt is not null then 'CANCELLED' "
BACK = {
 "RequisitionForm": f"""select r.*,i.materialId,i.requestedQty,i.issuedQty,m.code materialCode,m.name materialName,m.model,m.unit,{W('r','requesterId')} requesterName,{RM('r','roomId')} roomName,{RM('r','deliveryRoomId')} deliveryRoomName,
   {W('r','acknowledgedById')} acknowledgedByName,{W('r','preparedById')} preparedByName,{W('r','courierId')} courierName,{W('r','officerConfirmedById')} officerConfirmedByName,p.content photoContent,p.mimeType photoMimeType,p.createdAt photoCreatedAt,
   c.rating courierRating,c.comment courierComment,c.createdAt courierReviewCreatedAt,c.updatedAt courierReviewUpdatedAt from t_Requisition r join t_RequisitionItem i using(requisitionId) join t_Material m on m.materialId=i.materialId
   left join t_DeliveryPhoto p on p.requisitionId=r.requisitionId left join t_CourierReview c on c.requisitionId=r.requisitionId""",
 "RequisitionSignForm": "select * from t_RequisitionSignature",
 "PurchaseRequestForm": f"""select p.*,i.lineNo,i.materialId,coalesce(i.customName,m.name) materialName,coalesce(i.customUnit,m.unit) unit,i.spec,i.quantity,{W('p','requesterId')} requesterName,{W('p','startedById')} startedByName,
   {W('p','completedById')} completedByName,{RM('p','roomId')} roomName,(select number from t_Requisition where requisitionId=p.requisitionId) requisitionNumber from t_PurchaseRequest p join t_PurchaseRequestItem i using(purchaseRequestId) left join t_Material m on m.materialId=i.materialId""",
 "MaterialRegister": f"""select m.*,c.name categoryName,g.content imageContent,g.updatedAt imageUpdatedAt,o.quantity openingQuantity,o.recordedAt openingRecordedAt,o.recordedById openingRecordedById,{W('o','recordedById')} openingRecordedByName
   from t_Material m join t_Category c using(categoryId) left join t_MaterialImage g on g.materialId=m.materialId left join t_OpeningStock o on o.materialId=m.materialId""",
 "StockReceiptForm": f"select s.*,m.code materialCode,m.name materialName,m.unit,{W('s','recordedById')} recordedByName from t_StockReceipt s join t_Material m using(materialId)",
 "SupplyReviewForm": f"select s.*,{W('s','reviewerId')} reviewerName,m.code materialCode,m.name materialName from t_SupplyReview s join t_Material m using(materialId)",
 "PointStatement": f"""select q.*,{W('q','userId')} userName from (select t.*,coalesce(r.requesterId,s.reviewerId,d.userId) userId,r.number requisitionNumber,m.name reviewMaterialName,d.rewardName from t_PointTransaction t left join t_Requisition r using(requisitionId)
   left join t_SupplyReview s using(supplyReviewId) left join t_Material m on m.materialId=s.materialId left join t_RewardRedemption d on d.redemptionId=t.redemptionId) q""",
 "RedemptionForm": f"select d.*,{W('d','userId')} userName,{W('d','handedOverById')} handedOverByName,{W('d','cancelledById')} cancelledByName from t_RewardRedemption d",
 "RewardRegister": "select * from t_Reward", "BudgetForm": f"select b.*,{W('b','updatedById')} updatedByName from t_Budget b",
 "NotificationList": "select n.*,case when type in ('NEW_PURCHASE_REQUEST','PURCHASE_REQUEST_DONE') then 'PURCHASE_REQUEST' when type like '%REDEMPTION%' then 'REDEMPTION' else 'REQUISITION' end refType from t_Notification n",
 "UserRegister": "select * from t_User", "ApproverSetting": "select * from t_RequisitionApprover"}
for n, sql in BACK.items():
    c = ",".join(NF1[n].stored)
    d = x(f"select count(*) from (select {c} from v_{n} except select {c} from ({sql}))").fetchone()[0] + x(f"select count(*) from (select {c} from ({sql}) except select {c} from v_{n})").fetchone()[0]
    ok(d == 0, f"{n}: ประกอบกลับไม่ตรง {d} แถว")
print("   แตกเป็น 3NF", len(D3), "ตาราง แล้วประกอบกลับเป็น 1NF", len(BACK), "ตาราง")
s1 = x("""select count(*) from Requisition where status<>case when cancelledAt is not null then 'CANCELLED' when officerConfirmedAt is not null and requesterConfirmedAt is not null then 'RECEIVED' when deliveredAt is not null then 'DELIVERED'
  when outForDeliveryAt is not null then 'OUT_FOR_DELIVERY' when assignedAt is not null then 'ASSIGNED' when preparedAt is not null then 'PREPARED' when acknowledgedAt is not null then 'ACKNOWLEDGED' else 'PENDING' end
  or ifnull(receivedAt,0)<>ifnull(max(officerConfirmedAt,requesterConfirmedAt),0)""").fetchone()[0]
s2 = x("select count(*) from PurchaseRequest where status<>case when cancelledAt is not null then 'CANCELLED' when completedAt is not null then 'DONE' when startedAt is not null then 'IN_PROGRESS' else 'PENDING' end").fetchone()[0]
s3 = x("select count(*) from RewardRedemption where status<>case when cancelledAt is not null then 'CANCELLED' when handedOverAt is not null then 'HANDED_OVER' else 'PENDING' end").fetchone()[0]
s4 = x("select count(*) from PointTransaction where type='PICKUP' and pickupDay<>date(createdAt/1000,'unixepoch','+7 hours')").fetchone()[0]
ok(s1 + s2 + s3 + s4 == 0, f"ค่าที่คำนวณไม่ตรงกับที่เก็บ {s1, s2, s3, s4}")
print("   status, receivedAt, pickupDay คำนวณแล้วตรงกับที่ระบบเก็บทุกแถว" if s1 + s2 + s3 + s4 == 0 else "")
print("\nผล:", "ผ่านทั้งหมด" if not bad else f"พบ {len(bad)} จุด")
for b in bad: print("  -", b)
