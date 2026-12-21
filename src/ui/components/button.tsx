import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-foreground focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:not-aria-busy:text-(--button-disabled) motion-reduce:transition-none aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground enabled:hover:bg-(--button-hover) enabled:active:bg-(--button-pressed) disabled:not-aria-busy:bg-(--button-secondary)",
        destructive:
          "bg-(--button-confirm) text-primary-foreground enabled:hover:bg-(--button-confirm-hover) enabled:active:bg-(--button-confirm-pressed) disabled:not-aria-busy:bg-(--button-secondary)",
        danger: "text-(--button-danger) enabled:hover:bg-(--button-lift) enabled:active:bg-(--button-down)",
        warning:
          "border border-(--button-warning) text-(--button-warning) enabled:hover:bg-(--button-lift) enabled:active:bg-(--button-down) disabled:border-transparent",
        outline:
          "border border-(--button-edge) text-foreground enabled:hover:bg-(--button-tint) enabled:active:bg-(--button-deep) disabled:border-transparent disabled:bg-(--button-secondary)",
        secondary:
          "bg-(--button-secondary) text-foreground enabled:hover:bg-(--button-lift) enabled:active:bg-(--button-down)",
        toggle:
          "border border-transparent bg-(--button-secondary) text-foreground enabled:hover:bg-(--button-lift) enabled:active:bg-(--button-down) aria-pressed:border-(--button-edge) aria-pressed:bg-(--button-tint) aria-pressed:underline aria-pressed:underline-offset-4",
        ghost: "text-(--button-quiet) enabled:hover:bg-(--button-lift) enabled:active:bg-(--button-down)",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-3.5",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7.5 px-3",
        lg: "h-10.5 px-4",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
