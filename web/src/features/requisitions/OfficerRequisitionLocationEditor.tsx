"use client";

import { useState, type FormEvent } from "react";
import { Pencil, Save } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { errorMessage } from "@/api/client";
import type { Requisition, UpdateRequisitionLocationRequest } from "@/api/types";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/shadcn/popover";
import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { buildRequisitionLocation, OTHER_LOCATION, validateRequisitionHeader, type HeaderErrors, type RequisitionDraftHeader } from "@/lib/cart";
import { useToast } from "@/providers/ToastProvider";
import { RequisitionTypeFields } from "./RequisitionTypeFields";

export function OfficerRequisitionLocationEditor({ requisition }: { requisition: Requisition }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<RequisitionDraftHeader | null>(null);
  const [errors, setErrors] = useState<HeaderErrors>({});
  const title = requisition.type === "OFFICIAL" ? REQUISITIONS_TEXT.editOfficialTask : REQUISITIONS_TEXT.editLocation;
  const update = useMutation({
    mutationFn: (body: UpdateRequisitionLocationRequest) => api.updateRequisitionLocation(requisition.id, body),
    onSuccess: (updated) => {
      queryClient.setQueryData(["requisitions", "detail", requisition.id], updated);
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      setDraft(null);
      toast.success(REQUISITIONS_TEXT.locationSaved);
    },
  });

  function open() {
    update.reset();
    setErrors({});
    setDraft({
      type: requisition.type,
      room: requisition.room?.id ?? (requisition.otherLocation ? OTHER_LOCATION : null),
      otherLocation: requisition.otherLocation ?? "",
      officialTask: requisition.officialTask ?? "",
    });
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || update.isPending) return;
    const fieldErrors = validateRequisitionHeader(draft);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;
    const { roomId, otherLocation, officialTask } = buildRequisitionLocation(draft);
    update.mutate({ roomId, otherLocation, officialTask });
  }

  return (
    <Popover open={draft !== null} onOpenChange={(isOpen) => {
      if (update.isPending) return;
      if (isOpen) open();
      else setDraft(null);
    }}>
      <div className="flex items-start gap-2">
        <span className="min-w-0 pt-1">{requisition.location || COMMON_TEXT.unavailable}</span>
        <PopoverTrigger asChild aria-haspopup={false}>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label={title}
            title={title}
            aria-disabled={update.isPending || undefined}
          >
            <Pencil aria-hidden />
          </Button>
        </PopoverTrigger>
      </div>
      {draft && (
        <PopoverContent
          align="end"
          role="region"
          aria-label={title}
          className="w-72"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            // The place list is portalled separately and still belongs to this editor.
            if (event.target instanceof Element && event.target.closest('[data-slot="select-content"]')) {
              event.preventDefault();
            }
          }}
        >
          <form aria-label={title} onSubmit={save} noValidate>
            <fieldset disabled={update.isPending} className="grid min-w-0 gap-3">
              {update.error && <Alert variant="destructive" role="alert">{errorMessage(update.error)}</Alert>}
              <RequisitionTypeFields
                header={draft}
                errors={errors}
                onChange={(patch) => setDraft({ ...draft, ...patch })}
                idPrefix="edit-location-"
                showType={false}
                focusLocation
              />
              <div className="flex flex-wrap justify-end gap-1.5">
                <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>{COMMON_TEXT.cancel}</Button>
                <Button type="submit" size="sm" loading={update.isPending}>
                  <Save aria-hidden />
                  {REQUISITIONS_TEXT.saveLocation}
                </Button>
              </div>
            </fieldset>
          </form>
        </PopoverContent>
      )}
    </Popover>
  );
}
