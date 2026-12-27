"use client";

import { PenLine, X } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/shadcn/button";
import { Dialog, DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogTitle, DialogTrigger } from "@/components/ui/shadcn/dialog";
import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT as TEXT } from "@/constants/requisitions";

const PAD_WIDTH = 960;
const PAD_HEIGHT = 540;

type Point = { x: number; y: number };

function canvasPoint(event: PointerEvent<HTMLCanvasElement>): Point {
  const canvas = event.currentTarget;
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height,
  };
}

export function SignaturePadDialog({ disabled, onSave }: { disabled: boolean; onSave: (file: File) => void }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="w-full min-w-0 rounded-card border-line px-2 hover:border-primary-300" aria-label={TEXT.drawRequesterSignature} title={TEXT.drawRequesterSignature} disabled={disabled}>
          <PenLine aria-hidden />
          <span className="hidden @min-[19rem]/signature:inline">{TEXT.drawRequesterSignature}</span>
        </Button>
      </DialogTrigger>
      <DialogPortal>
        <DialogOverlay />
        <DialogContent placement="fullscreen" aria-describedby={undefined}>
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-2 sm:px-5">
            <DialogTitle>{TEXT.drawRequesterSignature}</DialogTitle>
            <DialogClose asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={COMMON_TEXT.closeWindow}>
                <X aria-hidden />
              </Button>
            </DialogClose>
          </div>
          <SignaturePad onSave={(file) => {
            onSave(file);
            setOpen(false);
          }} />
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}

function SignaturePad({ onSave }: { onSave: (file: File) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ pointerId: number; point: Point } | null>(null);
  const [hasInk, setHasInk] = useState(false);

  function startStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (stroke.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    stroke.current = { pointerId: event.pointerId, point: canvasPoint(event) };
  }

  function drawStroke(event: PointerEvent<HTMLCanvasElement>) {
    const current = stroke.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const point = canvasPoint(event);
    if (Math.hypot(point.x - current.point.x, point.y - current.point.y) < 2) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    context.strokeStyle = "#211544";
    context.lineWidth = 4;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(current.point.x, current.point.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    current.point = point;
    setHasInk(true);
  }

  function finishStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (stroke.current?.pointerId === event.pointerId) stroke.current = null;
  }

  function clear() {
    stroke.current = null;
    canvas.current?.getContext("2d")?.clearRect(0, 0, PAD_WIDTH, PAD_HEIGHT);
    setHasInk(false);
  }

  function save() {
    if (!hasInk || !canvas.current) return;
    const dataUrl = canvas.current.toDataURL("image/png");
    const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (char) => char.charCodeAt(0));
    onSave(new File([bytes], "requester-signature.png", { type: "image/png" }));
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 overflow-auto bg-canvas px-3 py-3 sm:px-5">
        <div className="relative m-auto aspect-video w-full max-w-[min(60rem,max(16rem,calc((100dvh-9rem)*16/9)))] shrink-0 rounded-card bg-surface ring-1 ring-line">
          <span aria-hidden className="pointer-events-none absolute inset-x-4 bottom-4 border-t border-line pt-1 text-center text-xs text-muted">
            {TEXT.signatureBaseline}
          </span>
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
        </div>
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-line px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-5">
        <Button type="button" variant="outline" onClick={clear} disabled={!hasInk}>{TEXT.clearRequesterSignature}</Button>
        <Button type="button" variant="accent" onClick={save} disabled={!hasInk}>{TEXT.applyRequesterSignature}</Button>
      </div>
    </>
  );
}
