"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

import { PortasProvider } from "@/lib/api/portas";

/** reducedMotion="user": with prefers-reduced-motion every animation jumps to its final state. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <PortasProvider>{children}</PortasProvider>
    </MotionConfig>
  );
}
