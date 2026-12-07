export const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
] as const;
export const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
] as const;

export const THAI_WEEKDAYS_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."] as const;

export const DATE_TEXT = {
  selectMonth: "เลือกเดือน",
  selectDay: "เลือกวันที่",
  selectMonthAndYear: "เลือกเดือนและปี",
  dayCalendar: "ปฏิทินเลือกวันที่",
  previousYear: "ปีก่อนหน้า",
  backToDays: "กลับไปเลือกวัน",
  buddhistEraYear: (year: number) => `พ.ศ. ${year}`,
  nextYear: "ปีถัดไป",
  clearMonth: "ล้างเดือนที่เลือก",
  date: (day: number, month: string, year: number) => `${day} ${month} ${year}`,
  dateTime: (day: number, month: string, year: number, hours: string, minutes: string) => `${day} ${month} ${year} ${hours}:${minutes} น.`,
  monthYear: (month: string, year: number) => `${month} ${year}`,
  justNow: "เมื่อสักครู่",
  minutesAgo: (minutes: number) => `${minutes} นาทีที่แล้ว`,
  hoursAgo: (hours: number) => `${hours} ชั่วโมงที่แล้ว`,
  daysAgo: (days: number) => `${days} วันที่แล้ว`,
} as const;
