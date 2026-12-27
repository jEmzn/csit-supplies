import { Gift, History, PackagePlus, Truck, UserRound, type LucideIcon } from "lucide-react";

export const requesterMenuIcons: Partial<Record<string, LucideIcon>> = {
  "nav-new-requisition": PackagePlus,
  "nav-item-status": History,
  "nav-points": Gift,
  "nav-profile": UserRound,
  "nav-courier-deliveries": Truck,
  "nav-courier-history": History,
};
