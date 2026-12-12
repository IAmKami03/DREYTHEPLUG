import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PasswordChecklist } from "../auth/password-checklist";
import { PasswordField } from "./password-field";

function SignUpPassword() {
  const [value, setValue] = useState("");
  return (
    <PasswordField
      label="Password"
      name="password"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      description={<PasswordChecklist password={value} />}
    />
  );
}

describe("PasswordField", () => {
  it("hides the password until the toggle is pressed", async () => {
    render(<PasswordField label="Password" name="password" />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");

    await userEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await userEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
  });

  it("ticks off the password rules as they are met", async () => {
    render(<SignUpPassword />);
    const rules = () =>
      Array.from(
        screen.getByRole("list", { name: "Password requirements" }).querySelectorAll("li"),
        (li) => li.textContent,
      );

    expect(rules()).toEqual([
      "At least 8 characters (not yet)",
      "A letter (not yet)",
      "A number (not yet)",
    ]);
    await userEvent.type(screen.getByLabelText("Password"), "gadget1");
    expect(rules()).toEqual([
      "At least 8 characters (not yet)",
      "A letter (done)",
      "A number (done)",
    ]);
    await userEvent.type(screen.getByLabelText("Password"), "2");
    expect(rules()).toEqual(["At least 8 characters (done)", "A letter (done)", "A number (done)"]);
  });

  it("links the checklist to the input for screen readers", () => {
    render(<SignUpPassword />);
    const describedBy = screen.getByLabelText("Password").getAttribute("aria-describedby") ?? "";
    const list = screen.getByRole("list", { name: "Password requirements" });
    expect(describedBy.split(" ")).toContain(list.parentElement?.id);
  });
});
