"use client";

import { FEEDBACK_TEXT } from "@/constants/feedback";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Material } from "@/api/types";
import {
  addToCart,
  refreshAvailability,
  removeLine,
  setLineQty,
  type AddResult,
  type CartLine,
  type RequisitionDraftHeader,
  type UpdateResult,
} from "@/lib/cart";
import { EMPTY_FULFILLMENT, resolveDeliveryRoom, type FulfillmentDraft } from "@/lib/fulfillment";

export const DRAFT_STORAGE_KEY = "csit_requisition_draft";

export interface DraftState {
  header: RequisitionDraftHeader;
  lines: CartLine[];
  /** How the materials are received (PICKUP by default). */
  fulfillment: FulfillmentDraft;
}

export const EMPTY_DRAFT: DraftState = {
  header: { type: null, room: null, otherLocation: "" },
  lines: [],
  fulfillment: EMPTY_FULFILLMENT,
};

interface DraftApi extends DraftState {
  setHeader: (patch: Partial<RequisitionDraftHeader>) => void;
  setFulfillment: (next: FulfillmentDraft) => void;
  addMaterial: (material: Material, qty: number | string) => AddResult;
  setQty: (materialId: number, qty: number | string, availableOverride?: number) => UpdateResult;
  remove: (materialId: number) => void;
  refresh: (latest: { materialId: number; available: number }[]) => void;
  clear: () => void;
}

const DraftContext = createContext<DraftApi | null>(null);

function load(): DraftState {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DraftState;
      if (parsed?.header && Array.isArray(parsed.lines)) {
        const { type, room, otherLocation } = parsed.header;
        const header = { type, room, otherLocation };
        const saved = parsed.fulfillment;
        const savedRoom = typeof saved?.room === "number" ? saved.room : null;
        const fulfillment: FulfillmentDraft = {
          method: saved?.method === "DELIVERY" ? "DELIVERY" : "PICKUP",
          schedule: saved?.schedule ?? (saved?.date ? "ADVANCE" : "NORMAL"),
          // Older drafts copied the usage room into the delivery fields.
          room: saved?.schedule || savedRoom !== resolveDeliveryRoom(null, header) ? savedRoom : null,
          date: saved?.date ?? "",
          startTime: saved?.startTime ?? "",
          endTime: saved?.endTime ?? "",
          handoverMethod: saved?.handoverMethod ?? EMPTY_FULFILLMENT.handoverMethod,
          note: saved?.note ?? "",
        };
        return { header, lines: parsed.lines, fulfillment };
      }
    }
  } catch {
    /* ignore */
  }
  return EMPTY_DRAFT;
}

/** Requisition draft (type/location + cart). Lives for the signed-in session; survives S-02 <-> S-03 navigation. */
export function DraftProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DraftState>(load);

  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);

  const setHeader = useCallback(
    (patch: Partial<RequisitionDraftHeader>) => setState((s) => ({ ...s, header: { ...s.header, ...patch } })),
    [],
  );

  const setFulfillment = useCallback(
    (fulfillment: FulfillmentDraft) => setState((s) => ({ ...s, fulfillment })),
    [],
  );

  const addMaterial = useCallback(
    (material: Material, qty: number | string): AddResult => {
      const result = addToCart(state.lines, material, qty);
      if (result.ok) setState((s) => ({ ...s, lines: result.cart }));
      return result;
    },
    [state.lines],
  );

  const setQty = useCallback(
    (materialId: number, qty: number | string, availableOverride?: number): UpdateResult => {
      const result = setLineQty(state.lines, materialId, qty, availableOverride);
      if (result.ok) setState((s) => ({ ...s, lines: result.cart }));
      return result;
    },
    [state.lines],
  );

  const remove = useCallback(
    (materialId: number) => setState((s) => ({ ...s, lines: removeLine(s.lines, materialId) })),
    [],
  );
  const refresh = useCallback(
    (latest: { materialId: number; available: number }[]) =>
      setState((s) => ({ ...s, lines: refreshAvailability(s.lines, latest) })),
    [],
  );
  const clear = useCallback(() => setState(EMPTY_DRAFT), []);

  const value = useMemo<DraftApi>(
    () => ({ ...state, setHeader, setFulfillment, addMaterial, setQty, remove, refresh, clear }),
    [state, setHeader, setFulfillment, addMaterial, setQty, remove, refresh, clear],
  );
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useDraft(): DraftApi {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error(FEEDBACK_TEXT.missingDraftProvider);
  return ctx;
}
