import { COMMON_TEXT } from "@/constants/common";
import { PageBackLink } from "@/components/patterns/PageSections";
import { Card } from "@/components/ui/shadcn/card";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="items-center gap-3 px-4 py-6 text-center">
        <PageBackLink href="/" label={COMMON_TEXT.backToHome} showLabel />
        <h1 className="text-2xl font-bold text-primary-800">{COMMON_TEXT.pageNotFound}</h1>
        <p className="text-muted">{COMMON_TEXT.pageNotFoundDetails}</p>
      </Card>
    </div>
  );
}
