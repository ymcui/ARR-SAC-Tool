import { createElement } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AccountMenu } from "@/components/account-menu";

const baseProps = {
  viewer: { id: "~Test_SAC1", fullname: "Test SAC" },
  venueId: "aclweb.org/ACL/ARR/2026/March",
  venues: [
    { venueId: "aclweb.org/ACL/ARR/2026/March", name: "ARR 2026 March", stage: "ARR Stage" as const, role: "SAC" as const },
    { venueId: "EMNLP/2026/Conference", name: "EMNLP 2026", stage: "Commitment Stage" as const, role: "AC" as const }
  ],
  recentVenueIds: [],
  isBusy: false,
  isLoadingDashboard: false,
  isLoggingOut: false,
  onLoadOrRefresh: vi.fn(),
  onLogout: vi.fn()
};

describe("AccountMenu", () => {
  it("reveals venue controls and requires confirmation before logout", async () => {
    const onLoadOrRefresh = vi.fn();
    const onLogout = vi.fn();
    render(createElement(AccountMenu, { ...baseProps, onLoadOrRefresh, onLogout }));
    const user = userEvent.setup();

    const trigger = screen.getByRole("button", { name: "Test SAC" });
    expect(trigger).toHaveAccessibleDescription("Signed in");
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText("Venue ID")).not.toBeInTheDocument();

    await user.click(trigger);
    expect(screen.getByRole("button", { name: "Load / Refresh" })).toHaveFocus();
    expect(screen.queryByText(/^Last sync:/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Venue ID")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Enter venue ID manually" }));
    const input = screen.getByLabelText("Venue ID");
    expect(input).toHaveFocus();
    const helpButton = screen.getByRole("button", { name: "How to find the venue ID" });
    const tooltip = screen.getByRole("tooltip");
    expect(helpButton).toHaveAttribute("aria-describedby", tooltip.id);
    expect(tooltip).toHaveTextContent("https://openreview.net/group?id=");
    expect(tooltip).toHaveTextContent("aclweb.org/ACL/ARR/2026/March");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load / Refresh" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Logout" })).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, " aclweb.org/ACL/2026/Conference ");
    await user.click(screen.getByRole("button", { name: "Load venue" }));

    expect(onLoadOrRefresh).toHaveBeenCalledWith("aclweb.org/ACL/2026/Conference");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Enter venue ID manually" }));
    await user.click(screen.getByLabelText("Venue ID"));
    await user.click(screen.getByRole("button", { name: "Logout" }));
    expect(onLogout).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Confirm logout" }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it("cancels logout in place and forgets confirmation when the menu closes", async () => {
    const onLogout = vi.fn();
    render(<AccountMenu {...baseProps} onLogout={onLogout} />);
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "Test SAC" });
    const logout = () => screen.getByRole("button", { name: "Logout" });

    await user.click(trigger);
    await user.click(logout());
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(logout()).toHaveFocus();
    await user.click(logout());
    await user.keyboard("{Escape}");
    expect(logout()).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(trigger);
    await user.click(logout());
    await user.click(document.body);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(trigger);
    expect(logout()).toBeVisible();
    expect(screen.queryByRole("button", { name: "Confirm logout" })).not.toBeInTheDocument();
    expect(onLogout).not.toHaveBeenCalled();
  });

  it("defaults to Cancel before a venue is selected and accepts explicit keyboard confirmation", async () => {
    const onLogout = vi.fn();
    render(<AccountMenu {...baseProps} venueId="" onLogout={onLogout} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Test SAC" }));
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onLogout).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Logout" })).toHaveFocus();
    await user.keyboard("{Enter}{Tab}");
    expect(screen.getByRole("button", { name: "Confirm logout" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it.each([
    { active: baseProps.venues[0], target: baseProps.venues[1] },
    { active: baseProps.venues[1], target: baseProps.venues[0] }
  ])("puts the current stage first and switches from $active.name by card", async ({ active, target }) => {
    const onLoadOrRefresh = vi.fn();
    render(<AccountMenu {...baseProps} venueId={active.venueId} onLoadOrRefresh={onLoadOrRefresh} />);
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "Test SAC" });
    await user.click(trigger);
    const groups = screen.getAllByRole("region");
    expect(groups[0]).toHaveAccessibleName(active.stage);
    expect(groups[1]).toHaveAccessibleName(target.stage);
    const current = screen.getByRole("button", { name: new RegExp(active.name) });
    expect(current).toHaveAttribute("aria-current", "true");
    expect(current).toBeDisabled();
    await user.click(screen.getByRole("button", { name: new RegExp(target.name) }));
    expect(onLoadOrRefresh).toHaveBeenCalledWith(target.venueId);
    expect(trigger).toHaveFocus();
  });

  it("closes on outside interaction and restores trigger focus on Escape", async () => {
    render(createElement(AccountMenu, baseProps));
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "Test SAC" });

    await user.click(trigger);
    expect(screen.getByRole("dialog", { name: /account and venue settings/i })).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog", { name: /account and venue settings/i })).not.toBeInTheDocument();

    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /account and venue settings/i })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("shows recent venues only after input interaction and filters them by the draft", async () => {
    render(
      createElement(AccountMenu, {
        ...baseProps,
        recentVenueIds: [
          "aclweb.org/ACL/ARR/2026/March",
          "aclweb.org/ACL/ARR/2026/May",
          "aclweb.org/ACL/2026/Conference"
        ]
      })
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Test SAC" }));
    await user.click(screen.getByRole("button", { name: "Enter venue ID manually" }));
    const input = screen.getByLabelText("Venue ID");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await user.click(input);
    expect(screen.getByRole("option", { name: "aclweb.org/ACL/ARR/2026/March" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "aclweb.org/ACL/ARR/2026/May" })).not.toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "conference");
    expect(screen.getByRole("option", { name: "aclweb.org/ACL/2026/Conference" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "aclweb.org/ACL/ARR/2026/March" })).not.toBeInTheDocument();
  });

  it("keeps logout available while a venue load is running", async () => {
    const onLogout = vi.fn();
    render(
      createElement(AccountMenu, {
        ...baseProps,
        isBusy: true,
        isLoadingDashboard: true,
        onLogout
      })
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Test SAC" }));

    expect(screen.getByRole("button", { name: "Enter venue ID manually" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /EMNLP 2026/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Loading..." })).toBeDisabled();
    const logoutButton = screen.getByRole("button", { name: "Logout" });
    expect(logoutButton).toBeEnabled();
    expect(logoutButton).toHaveFocus();

    await user.click(logoutButton);
    expect(onLogout).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm logout" }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it("marks long viewer names for bounded, full-text display", () => {
    const longName = "A Very Long OpenReview Display Name That Must Not Expand The Entire Header";
    render(
      createElement(AccountMenu, {
        ...baseProps,
        viewer: { ...baseProps.viewer, fullname: longName }
      })
    );

    const name = screen.getByTitle(longName);
    expect(name).toHaveClass("account-menu-name");
    expect(screen.getByRole("button", { name: longName })).toContainElement(name);
  });
});
