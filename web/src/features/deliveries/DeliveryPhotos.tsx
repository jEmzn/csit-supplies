"use client";

import { useQuery } from "@tanstack/react-query";
import { ImageOff } from "lucide-react";
import { useEffect, useRef } from "react";
import { api } from "@/api/endpoints";
import type { DeliveryPhotoRef } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";

/** Point an <img> (and an optional link) at a blob; the URL is created and revoked with the effect. */
export function useBlobImage(blob: Blob | undefined) {
  const img = useRef<HTMLImageElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    if (img.current) img.current.src = url;
    if (link.current) link.current.href = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return { img, link };
}

function EvidencePhoto({ photo, index }: { photo: DeliveryPhotoRef; index: number }) {
  // evidence is protected by the token, so it is fetched as a blob instead of a plain <img src>
  const q = useQuery({ queryKey: ["delivery-photo", photo.url], queryFn: () => api.deliveryPhoto(photo.url), staleTime: Infinity });
  const { img, link } = useBlobImage(q.data);
  const alt = DELIVERIES_TEXT.photoAlt(index);
  if (q.isError) {
    return (
      <span className="flex aspect-square items-center justify-center rounded-md border border-line bg-canvas text-muted" title={DELIVERIES_TEXT.photoLoadFailed}>
        <ImageOff aria-label={DELIVERIES_TEXT.photoLoadFailed} className="size-6" />
      </span>
    );
  }
  if (!q.data) return <span className="block aspect-square animate-pulse rounded-md bg-primary-50" aria-label={alt} />;
  return (
    <a ref={link} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-line">
      {/* eslint-disable-next-line @next/next/no-img-element -- blob: URL, not optimisable */}
      <img ref={img} alt={alt} className="aspect-square w-full object-cover" data-testid="delivery-photo" />
    </a>
  );
}

/** Delivery evidence photos (requester / officer / courier). */
export function DeliveryPhotos({ photos }: { photos: DeliveryPhotoRef[] }) {
  if (photos.length === 0) return null;
  return (
    <section aria-label={DELIVERIES_TEXT.photos} className="grid gap-2">
      <h3 className="text-sm text-muted">{DELIVERIES_TEXT.photos}</h3>
      <ul className="grid max-w-md grid-cols-3 gap-2" data-testid="delivery-photos">
        {photos.map((photo, index) => <li key={photo.id}><EvidencePhoto photo={photo} index={index + 1} /></li>)}
      </ul>
    </section>
  );
}
