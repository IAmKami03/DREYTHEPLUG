import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WhatsAppButton } from "./whatsapp-button";

describe("WhatsAppButton", () => {
  it("links to WhatsApp in a new tab with an accessible label", () => {
    render(<WhatsAppButton message="Hello" />);
    const link = screen.getByRole("link", { name: "Chat with us on WhatsApp" });
    expect(link.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/\d+\?text=Hello$/);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });
});
