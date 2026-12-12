import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_STORAGE_KEY, resolveTheme, themeInitScript } from "~/lib/theme";
import { ThemeMenu, ThemeOptions } from "./theme-switch";

let systemDark = false;

beforeEach(() => {
  systemDark = false;
  localStorage.clear();
  document.documentElement.classList.remove("dark");
  const matchMedia = vi.fn((query: string) => ({
    matches: query.includes("dark") && systemDark,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal("matchMedia", matchMedia);
  Object.defineProperty(window, "matchMedia", {
    value: matchMedia,
    configurable: true,
    writable: true,
  });
});
afterEach(() => vi.unstubAllGlobals());

const isDark = () => document.documentElement.classList.contains("dark");

describe("resolveTheme", () => {
  it("follows the device for System and ignores it otherwise", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("themeInitScript", () => {
  it("uses the device setting when nothing is saved", () => {
    systemDark = true;
    new Function(themeInitScript)();
    expect(isDark()).toBe(true);
  });

  it("lets a saved Light choice win over a dark device", () => {
    systemDark = true;
    localStorage.setItem(THEME_STORAGE_KEY, "light");
    new Function(themeInitScript)();
    expect(isDark()).toBe(false);
  });
});

describe("ThemeOptions", () => {
  it("defaults to System, and switching saves and applies the choice", async () => {
    render(<ThemeOptions />);
    expect(screen.getByRole("radio", { name: "System" })).toBeChecked();

    await userEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(isDark()).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    await userEvent.click(screen.getByRole("radio", { name: "System" }));
    expect(isDark()).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });
});

describe("ThemeMenu", () => {
  it("opens from the header button and closes on Escape", async () => {
    render(<ThemeMenu />);
    const button = screen.getByRole("button", { name: "Theme: System" });
    expect(screen.queryByRole("radio", { name: "Dark" })).not.toBeInTheDocument();

    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(screen.getByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
  });
});
