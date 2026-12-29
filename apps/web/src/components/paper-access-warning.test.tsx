import { render, screen } from "@testing-library/react";

import { PaperAccessWarning } from "@/components/paper-access-warning";

it("identifies missing ARR submissions without suggesting commitment links", () => {
  render(
    <PaperAccessWarning
      expanded
      issues={[{ paperNumber: 77, reason: "unavailable_arr_submission", commitmentUrl: "", forumUrl: "" }]}
      onDismiss={vi.fn()}
      onToggle={vi.fn()}
    />
  );

  expect(screen.getByRole("alert", { name: "1 assigned paper could not be loaded" })).toBeVisible();
  expect(screen.getByText("Paper 77")).toBeVisible();
  expect(screen.getByText("OpenReview did not return this submission")).toBeVisible();
  expect(screen.getByText(/check your assignments and read permissions/)).toBeVisible();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
