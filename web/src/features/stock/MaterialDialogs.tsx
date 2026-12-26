"use client";

import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, errorMessage } from "@/api/client";
import { api } from "@/api/endpoints";
import type { Category, CreateMaterialRequest, Material } from "@/api/types";
import { ConfirmModal, Modal } from "@/components/patterns/AppDialog";
import { SelectField, TextField } from "@/components/patterns/FormFields";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { COMMON_TEXT } from "@/constants/common";
import { STOCK_TEXT } from "@/constants/stock";

export function MaterialFormDialog({ material, categories, onClose }: {
  material?: Material;
  categories: Category[];
  onClose: () => void;
}) {
  const client = useQueryClient();
  const formId = useId();
  const [categoryId, setCategoryId] = useState(material ? String(material.categoryId) : "");
  const [categoryError, setCategoryError] = useState(false);
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [imageError, setImageError] = useState<string>();
  const preview = image?.url ?? material?.imageUrl;
  const originalOpening = material?.openingQuantity ?? 0;
  const save = useMutation({
    mutationFn: ({ body, file }: { body: CreateMaterialRequest; file?: File }) => material ? api.updateMaterial(material.id, body, file) : api.createMaterial(body, file),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["materials"] });
      void client.invalidateQueries({ queryKey: ["reports", "monthly"] });
      void client.invalidateQueries({ queryKey: ["stock-receipts"] });
      onClose();
    },
  });
  const errors = save.error instanceof ApiError
    ? Object.fromEntries(save.error.details.map(({ field, message }) => [field, message]))
    : {};

  useEffect(() => {
    if (image) return () => URL.revokeObjectURL(image.url);
  }, [image]);

  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    const valid = file && file.size > 0 && file.size <= 5 * 1024 * 1024;
    setImage(valid ? { file, url: URL.createObjectURL(file) } : null);
    setImageError(file && !valid ? STOCK_TEXT.materialImageHint : undefined);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    setCategoryError(!categoryId);
    if (!categoryId) return;
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const openingQuantity = Number(value("openingQuantity"));
    save.mutate({
      body: {
        code: value("code"),
        name: value("name"),
        categoryId: Number(categoryId),
        unit: value("unit"),
        model: value("model") || null,
        reorderPoint: Number(value("reorderPoint")),
        unitPrice: Number(value("unitPrice")),
        ...((!material || openingQuantity !== originalOpening) && { openingQuantity }),
      },
      file: image?.file,
    });
  }

  return (
    <Modal open title={material ? STOCK_TEXT.editMaterial : STOCK_TEXT.addMaterial} busy={save.isPending} onClose={onClose} footer={
      <>
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>{COMMON_TEXT.cancel}</Button>
        <Button type="submit" form={formId} loading={save.isPending}>{STOCK_TEXT.saveMaterial}</Button>
      </>
    }>
      <form id={formId} onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <TextField label={COMMON_TEXT.code} name="code" defaultValue={material?.code} maxLength={40} required error={errors.code} />
        <TextField label={COMMON_TEXT.materialName} name="name" defaultValue={material?.name} maxLength={180} required error={errors.name} />
        <SelectField label={COMMON_TEXT.category} value={categoryId} required error={categoryError ? COMMON_TEXT.selectFromList : errors.categoryId} onValueChange={(value) => {
          setCategoryId(value);
          setCategoryError(false);
        }}>
          <option value="">{COMMON_TEXT.selectFromList}</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </SelectField>
        <TextField label={COMMON_TEXT.unit} name="unit" defaultValue={material?.unit} maxLength={50} required error={errors.unit} />
        <TextField label={STOCK_TEXT.materialModel} name="model" defaultValue={material?.model ?? ""} maxLength={180} error={errors.model} />
        <TextField label={STOCK_TEXT.openingQuantity} name="openingQuantity" type="number" min={0} max={2_147_483_647} step={1} defaultValue={originalOpening} required hint={material ? STOCK_TEXT.openingQuantityHint : undefined} error={errors.openingQuantity} />
        <TextField label={STOCK_TEXT.reorderPoint} name="reorderPoint" type="number" min={0} max={1_000_000} step={1} defaultValue={material?.reorderPoint ?? 5} required hint={STOCK_TEXT.reorderPointHint} error={errors.reorderPoint} />
        <TextField label={STOCK_TEXT.unitPrice} name="unitPrice" type="number" min={0} max={10_000_000} step={0.01} defaultValue={material?.unitPrice ?? 0} required hint={STOCK_TEXT.unitPriceHint} error={errors.unitPrice} />
        <div className="grid gap-2 sm:col-span-2">
          <TextField label={STOCK_TEXT.materialImage} type="file" accept="image/png,image/jpeg,image/webp" onChange={selectImage} hint={STOCK_TEXT.materialImageHint} error={imageError ?? errors.image} />
          {preview && (
            <div className="flex h-24 justify-center rounded-md border border-line bg-canvas p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt={STOCK_TEXT.materialImagePreview} className="max-w-full object-contain" />
            </div>
          )}
        </div>
        {save.isError && Object.keys(errors).length === 0 && <Alert variant="destructive" className="sm:col-span-2">{errorMessage(save.error)}</Alert>}
      </form>
    </Modal>
  );
}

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
