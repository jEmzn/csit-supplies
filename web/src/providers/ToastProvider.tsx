"use client";

import { COMMON_TEXT } from "@/constants/common";
import { FEEDBACK_TEXT } from "@/constants/feedback";
import { createContext, useContext, useId, useMemo, type ReactNode } from "react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { Toaster } from "@/components/ui/shadcn/sonner";

type ToastKind = "success" | "error" | "info";
type ToastApi = Record<ToastKind, (message: string) => void>;

const ToastContext = createContext<ToastApi | null>(null);

const variants = {
  success: "success",
  error: "destructive",
  info: "default",
} as const;

export function ToastProvider({ children, duration = 5000 }: { children: ReactNode; duration?: number }) {
  const toasterId = useId();
  const api = useMemo<ToastApi>(() => {
    const show = (kind: ToastKind, message: string) => {
      toast.custom((id) => (
        <Alert
          variant={variants[kind]}
          role={kind === "error" ? "alert" : "status"}
          data-testid="toast"
          data-kind={kind}
          className="flex w-full items-start gap-3 shadow-pop"
        >
          <span className="flex-1">{message}</span>
          <Button
            variant="ghost"
            size="sm"
            className="-m-1 min-h-0 px-1 py-1 text-inherit underline-offset-2 hover:bg-transparent hover:underline"
            aria-label={FEEDBACK_TEXT.dismissToast}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => toast.dismiss(id)}
          >
            {COMMON_TEXT.close}
          </Button>
        </Alert>
      ), { toasterId, duration: duration > 0 ? duration : Infinity, unstyled: true });
    };
    return {
      success: (message) => show("success", message),
      error: (message) => show("error", message),
      info: (message) => show("info", message),
    };
  }, [duration, toasterId]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <Toaster id={toasterId} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error(FEEDBACK_TEXT.missingToastProvider);
  return ctx;
}
