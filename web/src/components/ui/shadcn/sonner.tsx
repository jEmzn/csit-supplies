"use client";

import { COMMON_TEXT } from "@/constants/common";
import { Toaster as Sonner, type ToasterProps } from "sonner";

export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position="bottom-right"
      containerAriaLabel={COMMON_TEXT.toastRegion}
      mobileOffset={{ bottom: 64, left: 12, right: 12 }}
      {...props}
    />
  );
}
