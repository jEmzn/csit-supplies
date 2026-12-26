"use client";

import { Package } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";

export function MaterialThumbnail({ src, className, imageTestId = "material-thumbnail-image" }: {
  src?: string | null;
  className?: string;
  imageTestId?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();

  return (
    <span className={cn("grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-primary-50 text-primary-500 sm:size-12", className)} data-testid="material-thumbnail">
      {src && src !== failedSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" className="size-full object-cover" onError={() => setFailedSrc(src)} data-testid={imageTestId} />
      ) : <Package aria-hidden className="size-5" />}
    </span>
  );
}
