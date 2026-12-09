"use client";

import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { FEEDBACK_TEXT } from "@/constants/feedback";
import { LoadingState } from "@/components/patterns/AsyncState";
import { Alert } from "@/components/ui/shadcn/alert";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const options = { isEvalSupported: false, useWasm: false };

export default function RequisitionPdfPages({ pdf }: { pdf: Blob }) {
  const pageArea = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [pageCount, setPageCount] = useState(0);

  useEffect(() => {
    const element = pageArea.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={pageArea} className="mx-auto w-full max-w-3xl">
      <Document
        file={pdf}
        options={options}
        onLoadSuccess={({ numPages }) => setPageCount(numPages)}
        loading={<LoadingState />}
        error={<Alert variant="destructive">{FEEDBACK_TEXT.genericError}</Alert>}
        className="grid gap-3"
      >
        {width > 0 && Array.from({ length: pageCount }, (_, index) => (
          <Page
            key={index}
            pageNumber={index + 1}
            width={width}
            devicePixelRatio={Math.min(window.devicePixelRatio, 2)}
            renderAnnotationLayer={false}
            renderTextLayer={false}
            className="shadow-card"
          />
        ))}
      </Document>
    </div>
  );
}
