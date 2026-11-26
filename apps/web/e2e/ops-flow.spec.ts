import { expect, test } from "@playwright/test";

test.describe("ParcelShield BD Ops E2E", () => {
  test("login page renders demo credentials helper and navigation", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("ParcelShield BD")).toBeVisible();
    await page.getByRole("button", { name: /Fill Demo Shop Credentials/i }).click();
    await expect(page.getByPlaceholder("owner@dhakastyle.demo")).toHaveValue(
      "owner@dhakastyle.demo",
    );
  });
});
