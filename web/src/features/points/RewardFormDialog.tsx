"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Reward } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { POINTS_TEXT, REWARD_DESCRIPTION_MAX, REWARD_NAME_MAX, REWARD_NUMBER_MAX } from "@/constants/points";
import { useToast } from "@/providers/ToastProvider";
import { Modal } from "@/components/patterns/AppDialog";
import { TextAreaField, TextField } from "@/components/patterns/FormFields";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { rewardState, usePointsMutation } from "./points-queries";

const FORM_ID = "reward-form";
const inRange = (text: string, min: number) => /^\d+$/.test(text) && Number(text) >= min && Number(text) <= REWARD_NUMBER_MAX;

const toForm = (r?: Reward) => ({
  name: r?.name ?? "",
  description: r?.description ?? "",
  pointCost: r ? String(r.pointCost) : "",
  stock: r ? String(r.stock) : "",
});
type Form = ReturnType<typeof toForm>;

/**
 * Add or edit a reward. When someone redeems or another officer edits while the form is open, saving
 * is refused once: fields the officer did not touch take the current values, so saving again cannot
 * bring an old number back.
 */
export function RewardFormDialog({ reward, onClose }: { reward?: Reward; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState(() => toForm(reward));
  // the reward this form was filled from; a refused save moves it to the current one
  const [previous, setPrevious] = useState(reward);
  const [errors, setErrors] = useState<Partial<Form>>({});
  const set = (field: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const save = usePointsMutation(async () => {
    const body = { name: form.name.trim(), description: form.description.trim() || null, pointCost: Number(form.pointCost), stock: Number(form.stock) };
    if (!previous) return api.createReward(body);
    try {
      return await api.updateReward(previous.id, { ...body, isActive: previous.isActive, previous: rewardState(previous) });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const current = (await api.rewards()).find((r) => r.id === previous.id);
        if (current) {
          const [seen, now] = [toForm(previous), toForm(current)];
          const keep = (field: keyof Form, typed: string) => (typed === seen[field] ? now[field] : typed);
          setForm((f) => ({
            name: keep("name", f.name),
            description: keep("description", f.description),
            pointCost: keep("pointCost", f.pointCost),
            stock: keep("stock", f.stock),
          }));
          setPrevious(current);
        }
      }
      throw err;
    }
  }, {
    toastError: false,
    onSuccess: () => { toast.success(POINTS_TEXT.saved); onClose(); },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!form.name.trim()) next.name = POINTS_TEXT.nameRequired;
    if (!inRange(form.pointCost, 1)) next.pointCost = POINTS_TEXT.costInvalid;
    if (!inRange(form.stock, 0)) next.stock = POINTS_TEXT.stockInvalid;
    setErrors(next);
    if (Object.keys(next).length === 0) save.mutate(undefined);
  }

  return (
    <Modal
      open
      title={reward ? POINTS_TEXT.editReward : POINTS_TEXT.addReward}
      onClose={onClose}
      busy={save.isPending}
      testId="reward-modal"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>{COMMON_TEXT.back}</Button>
          <Button type="submit" form={FORM_ID} loading={save.isPending} data-testid="reward-save">{POINTS_TEXT.save}</Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit} noValidate className="grid gap-4">
        {save.isError && <Alert variant="destructive" data-testid="reward-error">{errorMessage(save.error)}</Alert>}
        <TextField id="reward-name" label={POINTS_TEXT.name} required maxLength={REWARD_NAME_MAX} value={form.name} onChange={set("name")} error={errors.name} />
        <TextAreaField id="reward-description" label={POINTS_TEXT.description} hint={POINTS_TEXT.optional} maxLength={REWARD_DESCRIPTION_MAX} value={form.description} onChange={set("description")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="reward-cost" label={POINTS_TEXT.cost} required type="number" inputMode="numeric" min={1} className="no-number-spinner" value={form.pointCost} onChange={set("pointCost")} error={errors.pointCost} />
          <TextField id="reward-stock" label={POINTS_TEXT.stock} hint={POINTS_TEXT.stockHint} required type="number" inputMode="numeric" min={0} className="no-number-spinner" value={form.stock} onChange={set("stock")} error={errors.stock} />
        </div>
      </form>
    </Modal>
  );
}
