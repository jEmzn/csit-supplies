import type { ComponentProps } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/shadcn-utils";
import { Spinner } from "./spinner";

const buttonVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary-action text-primary-action-foreground hover:bg-primary-action/90",
        destructive: "bg-destructive text-white hover:bg-destructive/90",
        outline: "border border-primary bg-card text-primary hover:bg-secondary",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        accent: "bg-accent text-accent-foreground hover:bg-accent-600",
        ghost: "text-foreground hover:bg-secondary hover:text-secondary-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-11 px-4 py-2 text-base",
        sm: "min-h-9 px-3 py-1.5 text-sm",
        lg: "min-h-12 px-6 text-base",
        icon: "size-11 text-sm",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants> &
  ({ asChild: true; loading?: never } | { asChild?: false; loading?: boolean });

export function Button({ className, variant, size, asChild, loading, disabled, type = "button", children, ...props }: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) {
    return <Slot data-slot="button" className={classes} {...props}>{children}</Slot>;
  }
  return (
    <button data-slot="button" className={classes} type={type} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <Spinner aria-hidden />}
      {children}
    </button>
  );
}

export { buttonVariants };
