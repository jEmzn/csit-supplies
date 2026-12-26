"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/api/client";
import { api } from "@/api/endpoints";
import type { Material } from "@/api/types";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { Alert } from "@/components/ui/shadcn/alert";
import { COMMON_TEXT } from "@/constants/common";
import { STOCK_TEXT } from "@/constants/stock";

export function RemoveMaterialDialog({ material, onClose }: { material: Material; onClose: () => void }) {
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () => api.removeMaterial(material.id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["materials"] });
      onClose();
    },
  });

  return (
    <ConfirmModal open title={STOCK_TEXT.removeMaterial} message={STOCK_TEXT.removeMaterialPrompt(material.name)}
      confirmLabel={STOCK_TEXT.removeMaterial} cancelLabel={COMMON_TEXT.cancel} tone="danger" loading={remove.isPending}
      onConfirm={() => remove.mutate()} onCancel={onClose}>
      {remove.isError && <Alert variant="destructive">{errorMessage(remove.error)}</Alert>}
    </ConfirmModal>
  );
}
