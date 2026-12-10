import { COMMON_TEXT } from "@/constants/common";
import { PageBackLink } from "@/components/patterns/PageSections";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <h1 className="text-2xl font-bold text-primary-800">{COMMON_TEXT.pageNotFound}</h1>
      <p className="text-muted">{COMMON_TEXT.pageNotFoundDetails}</p>
      <PageBackLink href="/" label={COMMON_TEXT.backToHome} showLabel />
    </div>
  );
}
