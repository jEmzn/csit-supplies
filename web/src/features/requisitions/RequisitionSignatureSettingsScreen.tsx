"use client";

import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageUp } from "lucide-react";
import { api } from "@/api/endpoints";
import { errorMessage } from "@/api/client";
import { REQUISITIONS_TEXT as TEXT } from "@/constants/requisitions";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { TextField } from "@/components/patterns/FormFields";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { useToast } from "@/providers/ToastProvider";

const SIGNATURE_QUERY = ["requisition-signatures"];
const SIGNATURE_LIMIT = 2 * 1024 * 1024;

function SignatureForm({ role, name, image }: { role: "approver" | "officer"; name: string | null; image: string | null }) {
  const title = role === "approver" ? TEXT.approverSignature : TEXT.officerSignature;
  const fileId = useId();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ file: File; url: string } | null>(null);
  const preview = draft?.url ?? image;
  const save = useMutation({
    mutationFn: (body: FormData) => api.saveRequisitionSignature(role, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: SIGNATURE_QUERY });
      setDraft(null);
      toast.success(TEXT.signatureSaved);
    },
    onError: (problem) => setError(errorMessage(problem)),
  });

  useEffect(() => {
    if (draft) return () => URL.revokeObjectURL(draft.url);
  }, [draft]);

  function selectSignature(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    const isImage = file.type === "image/png" || file.type === "image/jpeg" ||
      (!file.type && /\.(png|jpe?g)$/i.test(file.name));
    if (!isImage || file.size === 0 || file.size > SIGNATURE_LIMIT) {
      setDraft(null);
      setError(TEXT.signatureUploadHint);
      return;
    }
    setError(null);
    setDraft({ file, url: URL.createObjectURL(file) });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || save.isPending) return;
    const data = new FormData(event.currentTarget);
    data.set("signature", draft.file);
    setError(null);
    save.mutate(data);
  }

  return (
    <CardSection title={title} className="flex min-w-0 flex-col gap-0">
      <form aria-label={title} className="flex flex-1 flex-col gap-4" onSubmit={submit}>
        <div className="min-h-20 shrink-0">
          {role === "approver" ? (
            <TextField key={name} name="name" label={TEXT.approverName} defaultValue={name ?? ""} maxLength={120} disabled={save.isPending} required />
          ) : <p className="pt-1 font-semibold">{name}</p>}
        </div>
        <input
          id={fileId}
          className="peer sr-only"
          type="file"
          accept="image/png,image/jpeg"
          aria-label={TEXT.signatureUpload}
          aria-describedby={`${fileId}-hint`}
          onChange={selectSignature}
          disabled={save.isPending}
        />
        <label htmlFor={fileId} className="flex min-h-52 flex-1 cursor-pointer flex-col gap-3 rounded-md border border-dashed border-line bg-surface p-4 text-center transition-colors hover:border-primary-500 hover:bg-primary-50/50 peer-focus-visible:outline-1 peer-focus-visible:-outline-offset-1 peer-focus-visible:outline-primary-500 peer-disabled:cursor-wait">
          <span className="relative grid min-h-24 flex-1 place-items-center">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt={title} className="absolute inset-0 m-auto max-h-full max-w-full object-contain" onError={draft ? () => {
                setDraft(null);
                setError(TEXT.signaturePreviewError);
              } : undefined} />
            ) : <span className="text-sm text-muted">{TEXT.signatureMissing}</span>}
          </span>
          <span className="flex items-center justify-center gap-2 text-sm font-semibold text-primary">
            <ImageUp className="size-4" aria-hidden />
            {TEXT.signatureUpload}
          </span>
          <span id={`${fileId}-hint`} className="-mt-2 text-xs text-muted">{TEXT.signatureUploadHint}</span>
        </label>
        {error && <Alert variant="destructive">{error}</Alert>}
        <Button type="submit" loading={save.isPending} disabled={!draft} className="self-start">{TEXT.saveSignature}</Button>
      </form>
    </CardSection>
  );
}

export function RequisitionSignatureSettingsScreen() {
  const settings = useQuery({ queryKey: SIGNATURE_QUERY, queryFn: api.requisitionSignatures });

  return (
    <>
      <PageHeader title={TEXT.signatureSettings} />
      {settings.isPending ? <LoadingState /> : settings.isError ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <div className="grid w-full flex-1 auto-rows-fr gap-4 @min-[44rem]/officer:grid-cols-2">
          <SignatureForm role="approver" name={settings.data.approverName} image={settings.data.approverSignature} />
          <SignatureForm role="officer" name={settings.data.officerName} image={settings.data.officerSignature} />
        </div>
      )}
    </>
  );
}
