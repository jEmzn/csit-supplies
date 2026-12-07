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

export const DRAFT_STORAGE_KEY = "csit_requisition_draft";

export interface DraftState {
  header: RequisitionDraftHeader;
  lines: CartLine[];
}

export const EMPTY_DRAFT: DraftState = {
  header: { type: "ROOM_ACTIVITY", room: null, otherLocation: "", officialTask: "" },
  lines: [],
};

interface DraftApi extends DraftState {
  setHeader: (patch: Partial<RequisitionDraftHeader>) => void;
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
        const { type, room, otherLocation, officialTask } = parsed.header;
        return { header: { type, room, otherLocation, officialTask }, lines: parsed.lines };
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
    () => ({ ...state, setHeader, addMaterial, setQty, remove, refresh, clear }),
    [state, setHeader, addMaterial, setQty, remove, refresh, clear],
  );
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useDraft(): DraftApi {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error(FEEDBACK_TEXT.missingDraftProvider);
  return ctx;
}
