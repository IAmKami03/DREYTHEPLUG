import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it } from "vitest";
import { ConfirmProvider, useConfirm } from "./confirm-dialog";

// jsdom may not implement modal dialogs; give it the minimum the provider uses.
beforeAll(() => {
  const proto = HTMLDialogElement.prototype;
  proto.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

function DeleteButton() {
  const ask = useConfirm();
  const [result, setResult] = useState("not asked");
  return (
    <>
      <button
        type="button"
        onClick={async () =>
          setResult(
            (await ask({
              title: "Delete WELCOME10?",
              message: "Customers won't be able to use this code any more.",
              confirmLabel: "Delete code",
              tone: "danger",
            }))
              ? "confirmed"
              : "cancelled",
          )
        }
      >
        Delete
      </button>
      <p>Result: {result}</p>
    </>
  );
}

function setup() {
  render(
    <ConfirmProvider>
      <DeleteButton />
    </ConfirmProvider>,
  );
}

describe("ConfirmProvider", () => {
  it("resolves true when the action is confirmed", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    const dialog = await screen.findByRole("dialog", { name: "Delete WELCOME10?" });
    expect(dialog).toHaveAccessibleDescription(
      "Customers won't be able to use this code any more.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Delete code" }));

    expect(await screen.findByText("Result: confirmed")).toBeInTheDocument();
    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
  });

  it("resolves false on Cancel", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("Result: cancelled")).toBeInTheDocument();
  });

  it("resolves false when Escape cancels the dialog", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(await screen.findByText("Result: cancelled")).toBeInTheDocument();
  });

  it("puts focus on Cancel for destructive actions", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await screen.findByRole("dialog");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });
});
