"use client";

import { COMMON_TEXT } from "@/constants/common";
import { useRef, type ReactNode, type RefObject } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/shadcn-utils";
import { Button } from "@/components/ui/shadcn/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/shadcn/dialog";

interface ModalProps {
  open: boolean;
  role?: "alertdialog";
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  children?: ReactNode;
  footer?: ReactNode;
  busy?: boolean;
  dismissible?: boolean;
  closeOnOutsideClick?: boolean;
  returnFocusRef?: RefObject<HTMLElement | null>;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  bodyClassName?: string;
  testId?: string;
}

const modalWidth = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
};

export function Modal({ open, role, title, description, onClose, children, footer, busy, dismissible = true, closeOnOutsideClick = true, returnFocusRef, size = "md", className, bodyClassName, testId = "modal" }: ModalProps) {
  const opener = useRef<HTMLElement | null>(null);
  const canClose = dismissible && !busy;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && canClose) onClose(); }}>
      <DialogPortal>
        <DialogOverlay data-testid={`${testId}-backdrop`} />
        <DialogContent
          aria-modal="true"
          {...(role && { role })}
          {...(!description && { "aria-describedby": undefined })}
          data-testid={testId}
          className={cn(modalWidth[size], className)}
          onOpenAutoFocus={() => {
            const active = document.activeElement;
            opener.current = active instanceof HTMLElement ? active : null;
          }}
          onCloseAutoFocus={(event) => {
            const target = returnFocusRef?.current ?? opener.current;
            if (target?.isConnected) {
              event.preventDefault();
              target.focus();
            }
          }}
          onEscapeKeyDown={(event) => { if (!canClose) event.preventDefault(); }}
          onPointerDownOutside={(event) => { if (!canClose || !closeOnOutsideClick) event.preventDefault(); }}
        >
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
            <DialogTitle>{title}</DialogTitle>
            {dismissible && (
              <DialogClose asChild>
                <Button variant="ghost" size="icon" disabled={busy} aria-label={COMMON_TEXT.closeWindow} className="-my-2 -mr-2">
                  <X aria-hidden />
                </Button>
              </DialogClose>
            )}
          </div>
          <div className={cn("min-h-0 flex-1 overflow-y-auto px-5 py-4", bodyClassName)}>
            {description && <DialogDescription>{description}</DialogDescription>}
            {children}
          </div>
          {footer && <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line px-5 py-3 sm:flex-row sm:justify-end">{footer}</div>}
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: ReactNode;
  message?: ReactNode;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open, title, message, children, confirmLabel = COMMON_TEXT.confirm, cancelLabel = COMMON_TEXT.back, tone = "primary", loading, onConfirm, onCancel,
}: ConfirmModalProps) {
  return (
    <Modal
      open={open}
      title={title}
      description={message}
      onClose={onCancel}
      busy={loading}
      size="sm"
      testId="confirm-modal"
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={loading} data-testid="confirm-modal-cancel">
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "destructive" : "default"}
            onClick={onConfirm}
            loading={loading}
            data-testid="confirm-modal-confirm"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
