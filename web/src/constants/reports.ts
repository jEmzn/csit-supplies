export const REPORTS_TEXT = {
  summary: "สรุปยอด",
  requisitions: "รายการเบิก",
  month: "เดือน",
  buddhistYear: "ปี (พ.ศ.)",
  reportView: "มุมมองรายงาน",
  noMonthlyRequisitions: "ไม่พบรายการเบิกในเดือนที่เลือก",
  monthlySummary: (period: string) => `สรุปยอดวัสดุ ${period}`,
  openingBalance: "ยอดตั้งต้น",
  issued: "จ่าย",
  monthlyRequisitions: (period: string) => `รายการเบิกของเดือน ${period}`,
  issuedOn: "วันที่จ่าย",
  issuedItems: "รายการวัสดุ (จำนวนที่จ่าย)",
} as const;
