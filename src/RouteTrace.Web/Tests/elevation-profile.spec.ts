import { expect, test } from "@playwright/test";

test("elevation follows the selection and preserves missing samples", async ({ page }) => {
    test.setTimeout(90000);
    await page.route("https://tile.openstreetmap.org/**", route => route.abort());
    await page.goto("/");
    await page.locator('input[accept*=".gpx"]').setInputFiles(
        "../../tests/RouteTrace.TestData/FX-ELE-001-elevation-coverage.gpx");
    const toggle = page.getByRole("button", { name: "Elevation", exact: true });
    const track = (text: string) => page.locator(".document-explorer__label").filter({ hasText: text });
    await track("Complete elevation").click();
    await toggle.click();
    const plot = page.getByRole("slider", { name: "Elevation by distance" });
    await expect(plot).toHaveAttribute("aria-valuemax", "4");
    await plot.focus();
    await plot.press("End");
    await expect(page.locator(".profile output")).toHaveText("333.6 m · 20 m elevation");
    await expect(page.locator(".elevation-marker")).toBeVisible();
    await track("Partial elevation").click();
    await expect(page.locator(".profile output")).toHaveText("2 of 3 heights recorded");
    await plot.focus();
    await plot.press("ArrowRight");
    await expect(page.locator(".profile output")).toHaveText("111.2 m · No elevation");
    await track("Absent elevation").click();
    await expect(plot).toHaveCount(0);
    await expect(page.locator(".profile")).toContainText("No elevation data");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test.describe("phone profile", () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 820 } });

    test("tapping halfway keeps the corresponding sample selected", async ({ page }) => {
        test.setTimeout(90000);
        await page.route("https://tile.openstreetmap.org/**", route => route.abort());
        await page.goto("/");
        await page.locator('input[accept*=".gpx"]').setInputFiles(
            "../../tests/RouteTrace.TestData/FX-ELE-001-elevation-coverage.gpx");
        await page.getByRole("button", { name: "View", exact: true }).tap();
        await page.getByRole("menuitemcheckbox", { name: /Explorer/ }).tap();
        await page.locator(".document-explorer__label").filter({ hasText: "Partial elevation" }).click();
        await page.getByRole("button", { name: "View", exact: true }).click();
        await page.getByRole("menuitemcheckbox", { name: /Explorer/ }).click();
        await page.getByRole("button", { name: "Elevation", exact: true }).click();
        await page.getByRole("slider", { name: "Elevation by distance" }).tap();
        await expect(page.locator(".profile output")).toHaveText("111.2 m · No elevation");
        await expect(page.locator(".workspace-panel")).toHaveCSS("opacity", "0");
    });
});
