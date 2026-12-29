import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { EmptyState } from "@/components/empty-state";

describe("EmptyState", () => {
  it("previews the description on hover and lets a click keep it open", async () => {
    const user = userEvent.setup();
    render(<EmptyState title="No papers." description="Your papers will appear here." />);

    const help = screen.getByRole("button", { name: "More information" });
    expect(screen.getByRole("heading", { name: "No papers." })).toBeVisible();
    expect(screen.getByText("Your papers will appear here.")).not.toBeVisible();
    expect(help).toHaveAccessibleDescription("Your papers will appear here.");

    await user.hover(help);
    expect(screen.getByRole("tooltip")).toBeVisible();
    await user.unhover(help);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await user.click(help);
    await user.unhover(help);
    expect(screen.getByRole("tooltip")).toBeVisible();
    await user.click(help);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("keeps each chart's help separate and dismisses it on Escape or blur", async () => {
    const user = userEvent.setup();
    render(
      <>
        <EmptyState inset title="No reviews." description="Review coverage." />
        <EmptyState inset title="No scores." description="Score distribution." />
      </>
    );

    const [first, second] = screen.getAllByRole("button", { name: "More information" });
    await user.tab();
    expect(first).toHaveFocus();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Review coverage.");
    await user.keyboard("{Escape}");
    expect(first).toHaveFocus();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    await user.tab();
    expect(second).toHaveFocus();
    expect(second).toHaveAccessibleDescription("Score distribution.");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Score distribution.");
    await user.tab();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
