"use client";

import { ImageUp } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type PointerEvent } from "react";
import { REQUISITIONS_TEXT as TEXT } from "@/constants/requisitions";
import { Button, buttonVariants } from "@/components/ui/shadcn/button";
import { Alert } from "@/components/ui/shadcn/alert";
import { cn } from "@/lib/cn";

const SIGNATURE_LIMIT = 2 * 1024 * 1024;
const PAD_WIDTH = 640;
const PAD_HEIGHT = 240;

type Point = { x: number; y: number };
type Stroke = { pointer: number; point: Point; drawn: boolean };

function canvasPoint(event: PointerEvent<HTMLCanvasElement>): Point {
  const canvas = event.currentTarget;
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height,
  };
}

export function RequesterSignatureField({ hasSignature, disabled, onChange }: {
  hasSignature: boolean;
  disabled: boolean;
  onChange: (signature: File | null) => void;
}) {
  const inputId = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<Stroke | null>(null);
  const [attachment, setAttachment] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (attachment) return () => URL.revokeObjectURL(attachment.url);
  }, [attachment]);

  function clearCanvas() {
    stroke.current = null;
    canvas.current?.getContext("2d")?.clearRect(0, 0, PAD_WIDTH, PAD_HEIGHT);
  }

  function clear() {
    if (!attachment) clearCanvas();
    setAttachment(null);
    setError(null);
    onChange(null);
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
    if (hasSignature && !attachment) clearCanvas();
    onChange(null);
    setError(null);
    setAttachment({ file, url: URL.createObjectURL(file) });
  }

  function startStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled || stroke.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    stroke.current = { pointer: event.pointerId, point: canvasPoint(event), drawn: false };
  }

  function drawStroke(event: PointerEvent<HTMLCanvasElement>) {
    const current = stroke.current;
    if (!current || current.pointer !== event.pointerId) return;
    const point = canvasPoint(event);
    if (Math.hypot(point.x - current.point.x, point.y - current.point.y) < 2) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    if (!current.drawn) {
      setError(null);
      onChange(null);
      current.drawn = true;
    }
    context.strokeStyle = "#211544";
    context.lineWidth = 4;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(current.point.x, current.point.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    current.point = point;
  }

  function finishStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (stroke.current?.pointer !== event.pointerId) return;
    const { drawn } = stroke.current;
    stroke.current = null;
    if (!drawn) return;
    const dataUrl = event.currentTarget.toDataURL("image/png");
    const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (char) => char.charCodeAt(0));
    onChange(new File([bytes], "requester-signature.png", { type: "image/png" }));
  }

  return (
    <div className="grid min-w-0 gap-2">
      <p className="text-sm text-muted">{TEXT.drawRequesterSignature}</p>
      <div className="relative aspect-[8/3] overflow-hidden rounded-md border border-dashed border-line bg-surface">
        {attachment ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={attachment.url}
            src={attachment.url}
            alt={TEXT.requesterSignature}
            className="absolute inset-0 size-full object-contain p-2"
            data-testid="requester-signature-preview"
            onLoad={() => onChange(attachment.file)}
            onError={() => {
              setAttachment(null);
              setError(TEXT.signaturePreviewError);
              onChange(null);
            }}
          />
        ) : (
          <>
            {!hasSignature && (
              <span aria-hidden className="pointer-events-none absolute inset-x-3 bottom-3 border-t border-line pt-1 text-center text-xs text-muted">
                {TEXT.signatureBaseline}
              </span>
            )}
            <canvas
              ref={canvas}
              width={PAD_WIDTH}
              height={PAD_HEIGHT}
              role="img"
              aria-label={TEXT.signaturePad}
              className="absolute inset-0 size-full touch-none cursor-crosshair"
              onPointerDown={startStroke}
              onPointerMove={drawStroke}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              onLostPointerCapture={finishStroke}
            />
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <input
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,.png,.jpg,.jpeg"
          className="peer sr-only"
          aria-label={TEXT.signatureUpload}
          aria-describedby={`${inputId}-hint`}
          onChange={chooseFile}
          disabled={disabled}
        />
        <label htmlFor={inputId} className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-disabled:pointer-events-none peer-disabled:opacity-50",
        )}>
          <ImageUp aria-hidden />
          {TEXT.signatureUpload}
        </label>
        <Button variant="ghost" size="sm" onClick={clear} disabled={disabled || (!hasSignature && !attachment)}>
          {TEXT.clearRequesterSignature}
        </Button>
      </div>
      <p id={`${inputId}-hint`} className="text-xs text-muted">{TEXT.signatureUploadHint}</p>
      {error && <Alert variant="destructive">{error}</Alert>}
    </div>
  );
}
