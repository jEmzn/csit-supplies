"use client";

import { ImageUp } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { REQUISITIONS_TEXT as TEXT } from "@/constants/requisitions";
import { Button } from "@/components/ui/shadcn/button";
import { Alert } from "@/components/ui/shadcn/alert";
import { SignaturePadDialog } from "./SignaturePadDialog";

const SIGNATURE_LIMIT = 2 * 1024 * 1024;

export function RequesterSignatureField({ disabled, onChange }: {
  disabled: boolean;
  onChange: (signature: File | null) => void;
}) {
  const hintId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  function clear() {
    setPreview(null);
    setError(null);
    onChange(null);
  }

  function showPreview(file: File, isDrawn = false) {
    setError(null);
    setPreview({ file, url: URL.createObjectURL(file) });
    onChange(isDrawn ? file : null);
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = "";
    const isImage = ["image/png", "image/jpeg"].includes(file.type) ||
      (!file.type && /\.(png|jpe?g)$/i.test(file.name));
    if (!isImage || file.size === 0 || file.size > SIGNATURE_LIMIT) {
      setError(TEXT.signatureUploadHint);
      return;
    }
    showPreview(file);
  }

  return (
    <div className="grid min-w-0 gap-1.5">
      {preview ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-line px-2 py-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={preview.url}
            src={preview.url}
            alt={TEXT.requesterSignature}
            className="h-11 min-w-0 max-w-[55%] object-contain"
            data-testid="requester-signature-preview"
            onLoad={() => onChange(preview.file)}
            onError={() => {
              setPreview(null);
              setError(TEXT.signaturePreviewError);
              onChange(null);
            }}
          />
          <Button type="button" variant="ghost" size="sm" onClick={clear} disabled={disabled}>
            {TEXT.clearRequesterSignature}
          </Button>
        </div>
      ) : (
        <>
          <ul className="@container/signature grid grid-cols-2 gap-2">
            <li><SignaturePadDialog disabled={disabled} onSave={(file) => showPreview(file, true)} /></li>
            <li>
              <input
                ref={input}
                type="file"
                accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                hidden
                aria-label={TEXT.signatureUpload}
                onChange={chooseFile}
                disabled={disabled}
              />
              <Button
                type="button"
                variant="outline"
                className="w-full min-w-0 rounded-card border-line px-2 hover:border-primary-300"
                aria-label={TEXT.attachRequesterSignature}
                title={TEXT.attachRequesterSignature}
                aria-describedby={hintId}
                onClick={() => input.current?.click()}
                disabled={disabled}
              >
                <ImageUp aria-hidden />
                <span className="hidden @min-[19rem]/signature:inline">{TEXT.attachRequesterSignature}</span>
              </Button>
            </li>
          </ul>
          <p id={hintId} className="text-xs text-muted">{TEXT.signatureUploadHint}</p>
        </>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
    </div>
  );
}
