import { expect, test, type Page } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 402, height: 874 } });

test("phone sheets switch, scroll and dismiss without losing the selected track", async ({ page }) => {
    test.setTimeout(90000);
    await page.route("https://tile.openstreetmap.org/**", route => route.abort());
    await page.goto("/");
    const panel = page.locator(".phone-sheet--open");
    const open = async (name: string) => {
        await page.getByRole("button", { name: "View", exact: true }).tap();
        await page.getByRole("menuitemcheckbox", { name: new RegExp(name) }).tap();
        await expect(panel).toHaveCount(1);
    };
    await open("Workspace");
    await page.locator('input[accept*=".gpx"]').setInputFiles(
        "../../tests/RouteTrace.TestData/FX-ELE-001-elevation-coverage.gpx");
    await expect(panel).toHaveCount(0);
    await open("Explorer");
    await panel.locator(".document-explorer__label").filter({ hasText: "Partial elevation" }).tap();
    await open("Inspector");
    await expect(panel.locator(".gpx-inspector")).toBeVisible();
    await page.setViewportSize({ width: 874, height: 402 });
    const inspector = panel.locator(".gpx-inspector");
    await expect(inspector).toBeVisible();
    const scrolled = inspector.evaluate(node => new Promise<void>(resolve =>
        node.addEventListener("scrollend", () => resolve(), { once: true })));
    const bounds = (await inspector.boundingBox())!;
    await swipe(page, bounds.x + 80, bounds.y + bounds.height - 15, -90);
    await scrolled;
    await expect.poll(() => inspector.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
    await panel.getByRole("button", { name: "Close" }).tap();
    await expect(panel).toHaveCount(0);
    await page.setViewportSize({ width: 402, height: 874 });
    await open("Explorer");
    const handle = await panel.locator(".phone-sheet__handle").boundingBox();
    await swipe(page, handle!.x + 20, handle!.y + 2, 90);
    await expect(panel).toHaveCount(0);
    // Let the browser paint the newly exposed map before the next touch.
    await page.evaluate(() => new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await page.getByRole("button", { name: "Elevation", exact: true }).tap();
    await expect(page.locator(".profile output")).toHaveText("2 of 3 heights recorded");
});

async function swipe(page: Page, x: number, y: number, delta: number) {
    const session = await page.context().newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let step = 1; step <= 5; step++) {
        await session.send("Input.dispatchTouchEvent", {
            type: "touchMove", touchPoints: [{ x, y: y + delta * step / 5 }],
        });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await session.detach();
}

test("pull up Explorer and use row actions without a right click", async ({ page }) => {
    test.setTimeout(90000);
    await page.route("https://tile.openstreetmap.org/**", route => route.abort());
    await page.goto("/");
    await page.locator('input[accept*=".gpx"]').setInputFiles(
        "../../tests/RouteTrace.TestData/FX-ELE-001-elevation-coverage.gpx");
    await expect(page.locator(".profile")).toBeVisible();
    const pull = page.getByRole("button", { name: "Open Explorer" });
    const bounds = (await pull.boundingBox())!;
    await swipe(page, bounds.x + bounds.width / 2, bounds.y + 20, -80);
    const explorer = page.getByLabel("Document explorer");
    await expect(explorer).toBeVisible();
    const track = explorer.getByRole("button", { name: "Actions for Complete elevation", exact: true });
    await track.tap();
    const menu = page.getByRole("menu", { name: /Actions for/ });
    await menu.getByRole("menuitemcheckbox", { name: /Hide/ }).tap();
    await expect(explorer.getByLabel("Complete elevation is hidden")).toBeVisible();
    await track.tap();
    await menu.getByRole("menuitemcheckbox", { name: /Show/ }).tap();
    await page.setViewportSize({ width: 874, height: 402 });
    await track.tap();
    await menu.getByRole("menuitem", { name: /Center/ }).tap();
    await expect(explorer).toBeHidden();
    await pull.tap();
    await explorer.getByRole("button", { name: /Actions for Segment/ }).first().tap();
    await expect(menu.getByRole("menuitem", { name: /Edit/ })).toBeVisible();
    await menu.getByRole("button", { name: "Close" }).tap();
    await explorer.getByRole("button", { name: /New document/ }).tap();
    await expect(explorer.locator(".document-explorer__document")).toHaveCount(2);
});
