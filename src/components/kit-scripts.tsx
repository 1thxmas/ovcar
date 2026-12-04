"use client";
import { useEffect } from "react";

/** Loads the design kit's scripts after hydration, so the kit never edits DOM that React is hydrating. */
export function KitScripts() {
  useEffect(() => {
    for (const src of ["/assets/system.js", "/assets/motion/motion.js", "/assets/layout/layout.js"])
      import(/* webpackIgnore: true */ /* turbopackIgnore: true */ src).catch(() => {});
  }, []);
  return null;
}
