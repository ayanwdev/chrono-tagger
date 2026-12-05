"use client";

import { useTheme } from "next-themes";
import { useKeybind } from "./use-keybind";

export function ThemeHotkey() {
  const { resolvedTheme, setTheme } = useTheme();

  useKeybind("global.theme-toggle", () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  });

  return null;
}
