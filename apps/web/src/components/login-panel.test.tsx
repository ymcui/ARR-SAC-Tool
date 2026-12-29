import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { LoginPanel } from "@/components/login-panel";

function LoginHarness({
  isBusy = false,
  onLogin = vi.fn(async () => undefined)
}: {
  isBusy?: boolean;
  onLogin?: (username: string, password: string) => Promise<void>;
}) {
  return createElement(LoginPanel, { error: null, isBusy, onLogin });
}

describe("LoginPanel", () => {
  it("renders as an inline section without modal behavior", () => {
    const { container } = render(createElement(LoginHarness, {}));

    expect(screen.getByRole("region", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    expect(container.querySelector(".modal-backdrop")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your SAC Workspace" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Sign in" })).not.toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "Sign in" });
    const note = screen.getByText("Credentials are sent to OpenReview via HTTPS.");
    expect(submit.closest("form")).toContainElement(note);
    expect(submit).toAppearBefore(note);
  });

  it("only asks for credentials and supports keyboard sign-in", async () => {
    const onLogin = vi.fn(async () => undefined);
    render(<LoginHarness onLogin={onLogin} />);
    const user = userEvent.setup();

    expect(screen.queryByLabelText("Venue ID")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/openreview email/i), " chair@example.com ");
    await user.type(screen.getByLabelText("Password"), "secret{Enter}");

    expect(onLogin).toHaveBeenCalledWith("chair@example.com", "secret");
  });

  it("clears the password after submission while preserving the other fields", async () => {
    const onLogin = vi.fn(async () => undefined);
    render(createElement(LoginHarness, { onLogin }));
    const user = userEvent.setup();
    const usernameInput = screen.getByLabelText(/openreview email/i);
    const passwordInput = screen.getByLabelText("Password");

    await user.type(usernameInput, "chair@example.com");
    await user.type(passwordInput, "secret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(passwordInput).toHaveValue("");
    expect(usernameInput).toHaveValue("chair@example.com");
  });

  it("disables the complete form and reports progress while busy", () => {
    render(createElement(LoginHarness, { isBusy: true }));

    expect(screen.getByRole("region", { name: "Sign in" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByLabelText(/openreview email/i)).toBeDisabled();
    expect(screen.getByLabelText("Password")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Signing in..." })).toBeDisabled();
  });
});
