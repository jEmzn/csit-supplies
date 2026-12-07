import { COMMON_TEXT } from "@/constants/common";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <h1 className="text-2xl font-bold text-primary-800">{COMMON_TEXT.pageNotFound}</h1>
      <p className="text-muted">{COMMON_TEXT.pageNotFoundDetails}</p>
      <Link href="/" className="inline-flex min-h-11 items-center rounded-md bg-primary-800 px-4 font-semibold text-white hover:bg-primary-700">
        {COMMON_TEXT.backToHome}
      </Link>
    </div>
  );
}
