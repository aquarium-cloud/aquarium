"use client";

import { type HTMLMotionProps, motion, useReducedMotion } from "motion/react";
import {
  Children,
  cloneElement,
  forwardRef,
  type HTMLAttributes,
  isValidElement,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  useId,
  useState,
} from "react";
import { SPRING_LAYOUT } from "@/lib/ease";
import { cn } from "@/lib/utils";

export interface SharedLayoutBgProps
  extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  children: ReactNode;
  /** Semantic container used for the children. */
  as?: "div" | "ul";
  /** Tailwind class applied to the moving pill. Defaults to a subtle foreground tint. */
  pillClassName?: string;
  /** Horizontal inset of the pill relative to each row (px). Default 20. */
  inset?: number;
  /** Optional positioning override for the pill wrapper inside each item. */
  pillContainerClassName?: string;
}

export const SharedLayoutBg = forwardRef<HTMLElement, SharedLayoutBgProps>(
  function SharedLayoutBg(
    {
      children,
      as = "div",
      className,
      pillClassName,
      pillContainerClassName,
      inset = 20,
      ...props
    },
    forwardedRef,
  ) {
    // Click focus can outlive a hover. Keyboard focus is drawn by :focus-visible.
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const uid = useId();
    const reduce = useReducedMotion();

    const renderedChildren = Children.toArray(children)
      .filter(isValidElement)
      .map((child, index) => {
        const el = child as ReactElement<{
          className?: string;
          onPointerEnter?: (event: PointerEvent<HTMLElement>) => void;
          onPointerLeave?: (event: PointerEvent<HTMLElement>) => void;
          children?: ReactNode;
        }>;
        const childKey = el.key ? String(el.key) : `item-${index}`;
        return cloneElement(
          el,
          {
            key: childKey,
            className: cn("relative", el.props.className),
            onPointerEnter: (event: PointerEvent<HTMLElement>) => {
              el.props.onPointerEnter?.(event);
              if (event.pointerType !== "touch") setHoveredId(childKey);
            },
            onPointerLeave: (event: PointerEvent<HTMLElement>) => {
              el.props.onPointerLeave?.(event);
              if (event.pointerType !== "touch") setHoveredId(null);
            },
          },
          <>
            {hoveredId === childKey ? (
              <div
                aria-hidden="true"
                data-slot="hover-pill"
                className={cn(
                  "pointer-events-none absolute inset-y-0",
                  pillContainerClassName,
                )}
                style={{ left: -inset, right: -inset }}
              >
                <motion.div
                  layoutId={`shared-bg-${uid}`}
                  layoutDependency={hoveredId}
                  transition={reduce ? { duration: 0 } : SPRING_LAYOUT}
                  className={cn(
                    "pointer-events-none h-full w-full rounded-2xl bg-muted/80",
                    pillClassName,
                  )}
                />
              </div>
            ) : null}
            <div className="relative z-10">{el.props.children}</div>
          </>,
        );
      });

    // Measure the hover transition only when the hovered item changes.
    // A route change can reset the page scroll while the pointer stands still.
    return as === "ul" ? (
      <motion.ul
        {...(props as HTMLMotionProps<"ul">)}
        ref={forwardedRef as Ref<HTMLUListElement>}
        layoutRoot
        className={cn("flex w-full flex-col", className)}
      >
        {renderedChildren}
      </motion.ul>
    ) : (
      <motion.div
        {...(props as HTMLMotionProps<"div">)}
        ref={forwardedRef as Ref<HTMLDivElement>}
        layoutRoot
        className={cn("flex w-full flex-col", className)}
      >
        {renderedChildren}
      </motion.div>
    );
  },
);
