"use client";

import { useState, type ComponentProps } from "react";
import { COMMON_TEXT } from "@/constants/common";

export function UploadImagePreview({ fileName, alt, ...props }: ComponentProps<"img"> & { fileName?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="block w-full min-w-0 truncate px-1 text-center text-xs text-muted"
        title={fileName ? `${COMMON_TEXT.imagePreviewUnavailable} · ${fileName}` : COMMON_TEXT.imagePreviewUnavailable}>
        {fileName ?? COMMON_TEXT.imagePreviewUnavailable}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- local previews use blob URLs
  return <img {...props} alt={alt ?? ""} onError={() => setFailed(true)} />;
}
