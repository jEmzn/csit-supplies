"use client";

import { FEEDBACK_TEXT } from "@/constants/feedback";
import { createContext, useContext, useId, useMemo, type ReactNode } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/shadcn/button";
import { Toaster } from "@/components/ui/shadcn/sonner";

type ToastKind = "success" | "error" | "info";
type ToastApi = Record<ToastKind, (message: string) => void> & {
  incoming: (message: string, onOpen: () => void) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const pillStyle = "flex items-center gap-1.5 rounded-full border border-line bg-surface py-0.5 ps-3 pe-0.5 font-sans text-xs leading-5 text-muted shadow-card";

function DismissToast({ id }: { id: string | number }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-7 rounded-full text-muted [&_svg]:size-3"
      aria-label={FEEDBACK_TEXT.dismissToast}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={() => toast.dismiss(id)}
    >
      <X aria-hidden />
    </Button>
  );
}

const bottomOffset = { bottom: "calc(1rem + env(safe-area-inset-bottom))" };

export function ToastProvider({ children, duration = 5000 }: { children: ReactNode; duration?: number }) {
  const toasterId = useId();
  const api = useMemo<ToastApi>(() => {
    const show = (kind: ToastKind, message: string) => {
      toast.custom((id) => (
        <div
          role={kind === "error" ? "alert" : "status"}
          data-testid="toast"
          data-kind={kind}
          className={pillStyle}
        >
          <span className="min-w-0">{message}</span>
          <DismissToast id={id} />
        </div>
      ), { toasterId, duration: duration > 0 ? duration : Infinity, unstyled: true });
    };
    return {
      success: (message) => show("success", message),
      error: (message) => show("error", message),
      info: (message) => show("info", message),
      incoming: (message, onOpen) => {
        toast.custom((id) => (
          <div className={pillStyle} data-testid="incoming-toast">
            <button
              type="button"
              className="min-h-7 min-w-0 cursor-pointer rounded-full text-start hover:underline"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => {
                toast.dismiss(id);
                onOpen();
              }}
            >
              <span className="block text-xs leading-5">{message}</span>
            </button>
            <DismissToast id={id} />
          </div>
        ), { toasterId, duration: duration > 0 ? duration + 1500 : Infinity, unstyled: true });
      },
    };
  }, [duration, toasterId]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <Toaster
        id={toasterId}
        className="app-toaster"
        position="bottom-center"
        offset={bottomOffset}
        mobileOffset={bottomOffset}
        gap={6}
        expand
        visibleToasts={2}
        hotkey={["altKey", "shiftKey", "KeyN"]}
        toastOptions={{ classNames: { toast: "app-toast" } }}
      />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error(FEEDBACK_TEXT.missingToastProvider);
  return ctx;
}
