"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ExternalLink, FileDown } from "lucide-react";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT as TEXT } from "@/constants/requisitions";
import { REQUISITION_SIGNATURES_PATH } from "@/lib/nav";
import { Modal } from "@/components/patterns/AppDialog";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";

const PdfPages = dynamic(() => import("./RequisitionPdfPages"), {
  ssr: false,
  loading: () => <LoadingState />,
});

function PdfViewer({ pdf }: { pdf: Blob }) {
  const openLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(pdf);
    if (openLink.current) openLink.current.href = url;
    return () => URL.revokeObjectURL(url);
  }, [pdf]);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <section
        aria-label={TEXT.previewPdf}
        tabIndex={0}
        className="h-[56dvh] min-h-52 w-full overflow-y-auto overscroll-contain rounded-md border border-line bg-canvas p-2 sm:h-[60dvh] sm:p-4"
      >
        <PdfPages pdf={pdf} />
      </section>
      <Button asChild variant="ghost" size="sm" className="self-end text-muted">
        <a ref={openLink} target="_blank" rel="noopener noreferrer">
          <ExternalLink aria-hidden />
          {TEXT.openPdfPreview}
        </a>
      </Button>
    </div>
  );
}

export function OfficerRequisitionPdfAction({ id, number }: { id: number; number: string }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Button ref={trigger} variant="outline" size="sm" className="ml-auto" aria-haspopup="dialog" onClick={() => setOpen(true)} data-testid="export-requisition-pdf">
        <FileDown aria-hidden />
        {TEXT.exportPdf}
      </Button>
      {open && <OfficerRequisitionPdfDialog id={id} number={number} onClose={() => setOpen(false)} opener={trigger} />}
    </>
  );
}

function OfficerRequisitionPdfDialog({ id, number, onClose, opener }: {
  id: number;
  number: string;
  onClose: () => void;
  opener: RefObject<HTMLButtonElement | null>;
}) {
  const preview = useQuery({
    queryKey: ["requisitions", "pdf-preview", id],
    queryFn: async ({ signal }) => {
      const result = await api.previewRequisitionPdf(id, signal);
      if (!result.revision) throw new Error("Missing PDF preview revision");
      return { ...result, revision: result.revision };
    },
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  const download = useMutation({
    mutationFn: (revision: string) => api.exportRequisitionPdf(id, revision),
    onSuccess: ({ pdf, filename }) => {
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename ?? `requisition-${id}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    },
  });
  const outdated = download.error instanceof ApiError && download.error.status === 412;
  const revision = preview.data?.revision;

  return (
    <Modal
      open
      title={<span className="text-sm font-medium text-muted">{COMMON_TEXT.requisitionNumber} {number}</span>}
      onClose={onClose}
      returnFocusRef={opener}
      size="xl"
      busy={download.isPending}
      testId="requisition-pdf-dialog"
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={download.isPending}>{COMMON_TEXT.close}</Button>
          <Button
            loading={download.isPending}
            disabled={!revision || outdated || preview.isFetching || preview.isError}
            onClick={() => { if (revision) download.mutate(revision); }}
          >
            <FileDown aria-hidden />
            {TEXT.savePdf}
          </Button>
        </>
      )}
    >
      <div className="space-y-3">
        {download.isError && (
          <Alert variant="destructive">
            <p>{errorMessage(download.error)}</p>
            {outdated && (
              <Button variant="outline" size="sm" onClick={() => {
                download.reset();
                void preview.refetch();
              }}>{TEXT.reloadPdfPreview}</Button>
            )}
          </Alert>
        )}
        {preview.isFetching ? <LoadingState /> : preview.isError ? (
          preview.error instanceof ApiError && preview.error.status === 409 ? (
            <Alert variant="destructive">
              <p>{errorMessage(preview.error)}</p>
              <Link href={REQUISITION_SIGNATURES_PATH} className="font-semibold underline">{TEXT.signatureSettings}</Link>
            </Alert>
          ) : <ErrorState error={preview.error} onRetry={() => void preview.refetch()} />
        ) : preview.data && <PdfViewer pdf={preview.data.pdf} />}
      </div>
    </Modal>
  );
}
