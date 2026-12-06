import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <h1 className="text-2xl font-bold text-primary-800">ไม่พบหน้าที่ต้องการ</h1>
      <p className="text-muted">ลิงก์อาจไม่ถูกต้อง หรือหน้านี้ถูกย้ายไปแล้ว</p>
      <Link href="/" className="inline-flex min-h-11 items-center rounded-md bg-primary-800 px-4 font-semibold text-white hover:bg-primary-700">
        กลับหน้าแรก
      </Link>
    </div>
  );
}
