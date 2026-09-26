import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

const fixture = path.resolve("../../tests/RouteTrace.TestData/FX-IMG-001-small-route.png");
const gpx = path.resolve("../../tests/RouteTrace.TestData/FX-GPX-004-gpx-studio-supplemented.gpx");

async function storedImage(page: Page) {
    return page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open("route-trace", 1);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        try {
            return await new Promise<any>((resolve, reject) => {
                const request = db.transaction("workspaces").objectStore("workspaces").get(document.querySelector<HTMLElement>(".local-image-overlay")!.dataset.workspaceId!);
                request.onsuccess = () => {
                    const image = request.result?.image;
                    resolve(image ? { ...image, blob: { size: image.blob.size, type: image.blob.type } } : null);
                };
                request.onerror = () => reject(request.error);
            });
        } finally { db.close(); }
    });
}

async function imagePixel(page: Page, x: number, y: number) {
    return page.locator(".local-image-overlay__image").evaluate((image, p) => {
        const point = new DOMPoint(p.x, p.y).matrixTransform(new DOMMatrix(getComputedStyle(image).transform));
        const bounds = image.parentElement!.getBoundingClientRect();
        return { x: point.x + bounds.x, y: point.y + bounds.y };
    }, { x, y });
}

test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.locator('input[type="file"][accept*=".gpx"]').setInputFiles(gpx);
    await expect(page.getByText(/Imported FX-GPX-004/)).toBeVisible();
    await page.keyboard.press("Control+i");
    await page.locator(".local-image-overlay > details > summary").click();
    await expect(page.getByLabel("Import or replace image")).toBeEnabled();
    await page.getByLabel("Import or replace image").setInputFiles(fixture);
    await expect(page.locator("[data-save-status]")).toHaveText("Image saved locally.");
});

test("two image/map pairs align the image and survive workspace save, reload, and removal", async ({ page }) => {
    await page.getByText("Calibrate with two points", { exact: true }).click();
    await page.getByRole("button", { name: "Apply calibration" }).click();
    await expect(page.locator("[data-calibration-status]")).toContainText("Choose two image points");
    const bounds = (await page.locator(".map-viewport").boundingBox())!;
    const targets = [{ x: bounds.x + 550, y: bounds.y + 210 }, { x: bounds.x + 640, y: bounds.y + 300 }];
    const pixels = [{ x: 500, y: 150 }, { x: 550, y: 350 }];
    for (let index = 0; index < 2; index++) {
        const pixel = await imagePixel(page, pixels[index]!.x, pixels[index]!.y);
        await page.getByRole("button", { name: `Pick image point ${index + 1}`, exact: true }).click();
        await page.mouse.click(pixel.x, pixel.y);
        await expect(page.locator(`[data-point-status="${index}"]`)).not.toContainText("image not chosen");
        await page.getByRole("button", { name: `Pick map point ${index + 1}`, exact: true }).click();
        await expect(page.getByAltText("Imported route reference")).toHaveCSS("opacity", "0");
        await page.mouse.click(targets[index]!.x, targets[index]!.y);
    }
    await page.getByRole("button", { name: "Apply calibration" }).click();
    await expect(page.locator("[data-calibration-status]")).toContainText("calibration applied");
    for (let index = 0; index < 2; index++) {
        await expect.poll(async () => {
            const result = await imagePixel(page, pixels[index]!.x, pixels[index]!.y);
            return Math.hypot(result.x - targets[index]!.x, result.y - targets[index]!.y);
        }).toBeLessThan(2);
    }
    await expect(page.locator("[data-save-status]")).toHaveText("Image saved locally.");
    const calibrated = await storedImage(page);
    expect(calibrated.version).toBe(1);
    expect(calibrated.blob.size).toBeGreaterThan(400_000);
    // Ordinary GPX/name saves must preserve the browser-owned image attachment.
    await page.getByLabel("Name", { exact: true }).fill("Calibrated route");
    await page.getByLabel("Name", { exact: true }).press("Tab");
    await expect(page.getByText("Renamed to Calibrated route.")).toBeVisible();
    await expect.poll(() => storedImage(page)).toEqual(calibrated);
    await page.reload();
    await expect(page.getByAltText("Imported route reference")).toBeVisible();
    await expect(page.locator(".local-image-overlay")).toHaveAttribute("data-image-transform", JSON.stringify(calibrated.transform));
    await page.locator(".local-image-overlay > details > summary").click();
    await page.getByRole("button", { name: "Remove image" }).click();
    await expect.poll(() => storedImage(page)).toBeNull();
    await page.reload();
    await expect(page.getByAltText("Imported route reference")).toBeHidden();
});

test("fine adjustments preserve geographic placement through pan, zoom and reload", async ({ page }) => {
    const original = await storedImage(page);
    await page.getByRole("button", { name: "Move image right", exact: true }).click();
    await page.getByRole("button", { name: "Larger", exact: true }).click();
    await page.getByLabel("Image rotation (degrees)").fill("15");
    await page.getByLabel("Image rotation (degrees)").press("Tab");
    await page.getByLabel("Image opacity").fill("35");
    await expect.poll(async () => (await storedImage(page))?.opacity).toBe(.35);
    const adjusted = await storedImage(page);
    expect(adjusted.transform).not.toEqual(original.transform);
    expect(Math.atan2(adjusted.transform.b, adjusted.transform.a) * 180 / Math.PI).toBeCloseTo(15);
    const before = await imagePixel(page, 400, 400);
    await page.mouse.move(600, 300);
    await page.mouse.down();
    await page.mouse.move(650, 340, { steps: 10 });
    await page.mouse.up();
    await expect.poll(async () => Math.abs((await imagePixel(page, 400, 400)).x - before.x)).toBeGreaterThan(20);
    await page.mouse.wheel(0, -200);
    await expect.poll(() => storedImage(page)).toEqual(adjusted);
    await page.reload();
    await expect(page.getByAltText("Imported route reference")).toHaveCSS("opacity", "0.35");
    await expect(page.locator(".local-image-overlay")).toHaveAttribute("data-image-transform", JSON.stringify(adjusted.transform));
});

test("storage failure is visible and retry preserves the unsaved image", async ({ page }) => {
    await page.evaluate(() => {
        const original = IDBObjectStore.prototype.put;
        (window as any).restoreImageStorage = () => IDBObjectStore.prototype.put = original;
        IDBObjectStore.prototype.put = function () { throw new DOMException("Full", "QuotaExceededError"); };
    });
    await page.getByRole("button", { name: "Move image right", exact: true }).click();
    await expect(page.locator("[data-save-status]")).toContainText("not saved");
    await expect(page.getByAltText("Imported route reference")).toBeVisible();
    await page.evaluate(() => (window as any).restoreImageStorage());
    await page.getByRole("button", { name: "Retry image save" }).click();
    await expect(page.locator("[data-save-status]")).toHaveText("Image saved locally.");
});

test("switching and deleting workspaces isolates the image and releases its URL", async ({ page }) => {
    await page.getByLabel("Name", { exact: true }).fill("With image");
    await page.getByLabel("Name", { exact: true }).press("Tab");
    await expect(page.getByText("Renamed to With image.")).toBeVisible();
    const originalUrl = (await page.getByAltText("Imported route reference").getAttribute("src"))!;
    await page.evaluate(async () => {
        const storage = await import("/generated/workspaceStorage.js");
        const id = "11111111-2222-3333-4444-555555555555";
        await storage.saveWorkspace({ id, name: "Without image", payload: JSON.stringify({ schemaVersion: 4, id, name: "Without image", activeDocumentId: null, selectedDocumentId: null, documents: [] }) });
    });
    // Refresh the saved list through the normal rename action.
    await page.getByLabel("Name", { exact: true }).fill("With image saved");
    await page.getByLabel("Name", { exact: true }).press("Tab");
    const blank = page.getByRole("listitem").filter({ hasText: "Without image" });
    await blank.getByRole("button", { name: "Open", exact: true }).click();
    await expect(page.getByAltText("Imported route reference")).toBeHidden();
    expect(await page.evaluate(async url => { try { await fetch(url); return false; } catch { return true; } }, originalUrl)).toBe(true);
    const saved = page.getByRole("listitem").filter({ hasText: "With image saved" });
    await saved.getByRole("button", { name: "Open", exact: true }).click();
    await expect(page.getByAltText("Imported route reference")).toBeVisible();
    page.once("dialog", dialog => dialog.accept());
    await saved.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByAltText("Imported route reference")).toBeHidden();
    await expect(saved).toHaveCount(0);
});

test("leaving the map disposes the loaded image even when the map is torn down first", async ({ page }) => {
    const url = (await page.getByAltText("Imported route reference").getAttribute("src"))!;
    await page.evaluate(() => {
        const link = document.createElement("a");
        link.href = "/not-found";
        document.body.append(link);
        link.click();
        link.remove();
    });
    await expect(page.getByRole("heading", { name: "Not Found", exact: true })).toBeVisible();
    expect(await page.evaluate(async url => { try { await fetch(url); return false; } catch { return true; } }, url)).toBe(true);
    await page.getByRole("link", { name: "Route Trace home" }).click();
    await expect(page.getByAltText("Imported route reference")).toBeVisible();
});
