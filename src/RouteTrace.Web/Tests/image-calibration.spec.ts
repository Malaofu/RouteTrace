import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { readFileSync } from "node:fs";
import { fitCalibration } from "../Scripts/Map/imageCalibration";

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
        return { x: point.x / point.w + bounds.x, y: point.y / point.w + bounds.y };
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
    test.setTimeout(90000);
    await page.getByRole("button", { name: "Calibrate image", exact: true }).click();
    await page.getByRole("button", { name: "Apply calibration" }).click();
    await expect(page.locator("[data-calibration-status]")).toContainText("Choose 2 complete");
    const bounds = (await page.locator(".map-viewport").boundingBox())!;
    const targets = [{ x: bounds.x + 180, y: bounds.y + 210 }, { x: bounds.x + 270, y: bounds.y + 300 }];
    const pixels = [{ x: 500, y: 150 }, { x: 550, y: 350 }];
    for (let index = 0; index < 2; index++) {
        await page.getByRole("button", { name: `Pick image point ${index + 1}`, exact: true }).click();
        const pixel = await sourcePixel(page, pixels[index]!.x, pixels[index]!.y);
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
        }).toBeLessThan(4);
    }
    await expect(page.locator("[data-save-status]")).toHaveText("Image saved locally.");
    const calibrated = await storedImage(page);
    expect(calibrated.version).toBe(2);
    expect(calibrated.blob.size).toBeGreaterThan(400_000);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    // Ordinary GPX/name saves must preserve the browser-owned image attachment.
    await page.getByLabel("Name", { exact: true }).fill("Calibrated route");
    await page.getByLabel("Name", { exact: true }).press("Tab");
    await expect(page.getByText("Renamed to Calibrated route.")).toBeVisible();
    await expect.poll(() => storedImage(page)).toEqual(calibrated);
    await page.reload();
    await expect(page.getByAltText("Imported route reference")).toBeVisible({ timeout: 30000 });
    await expect(page.locator(".local-image-overlay")).toHaveAttribute("data-image-transform", JSON.stringify(calibrated.transform));
    await page.locator(".local-image-overlay > details > summary").click();
    // Use the restored calibration with a newly accepted path.
    await page.locator("[data-mask-open]").click();
    await page.locator("[data-accept]").click();
    await page.locator("[data-confirm]").click();
    const line = page.locator("[data-geographic-line]");
    const panel = page.locator("[data-trace-panel]");
    await expect(panel).toContainText("No road matching applied");
    await expect(line).toHaveAttribute("points", /.+/);
    const before = await line.getAttribute("points");
    await panel.locator("input").uncheck();
    await expect(line).not.toHaveAttribute("points", /.+/);
    await panel.locator("input").check();
    await expect(line).toHaveAttribute("points", before!);
    await page.getByRole("button", { name: "Move image right", exact: true }).click();
    await expect(line).not.toHaveAttribute("points", before!);
    await expect(line).toHaveAttribute("points", /.+/);
    await page.getByRole("button", { name: "Remove image" }).click();
    await expect(line).not.toHaveAttribute("points", /.+/);
    await expect.poll(() => storedImage(page)).toBeNull();
    await page.reload();
    await expect(page.getByLabel("Import or replace image")).toBeEnabled({ timeout: 30000 });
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


async function sourcePixel(page: Page, x: number, y: number) {
    return page.getByAltText("Image landmarks").evaluate((image: HTMLImageElement, p) => {
        const bounds = image.getBoundingClientRect();
        const scale = Math.min(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
        return { x: bounds.x + (bounds.width - image.naturalWidth * scale) / 2 + p.x * scale,
            y: bounds.y + (bounds.height - image.naturalHeight * scale) / 2 + p.y * scale };
    }, { x, y });
}

async function pickPair(page: Page, index: number, image: { x: number; y: number }, map: { x: number; y: number }) {
    await page.getByRole("button", { name: `Pick image point ${index + 1}`, exact: true }).click();

    const pixel = await sourcePixel(page, image.x, image.y);

    await page.mouse.click(pixel.x, pixel.y);
    await expect(page.locator(`[data-point-status="${index}"]`)).not.toContainText("image not chosen");
    await page.getByRole("button", { name: `Pick map point ${index + 1}`, exact: true }).click();
    await page.mouse.click(map.x, map.y);
    await expect(page.locator(`[data-point-status="${index}"]`)).not.toContainText("map not chosen");
}

test("perspective preview, cancellation, repair, exclusion, apply, undo and reopen", async ({ page }) => {
    test.setTimeout(60_000);
    const original = await storedImage(page);
    await page.getByRole("button", { name: "Calibrate image", exact: true }).click();
    await page.getByLabel("Alignment model").selectOption("projective");
    const bounds = (await page.locator(".map-viewport").boundingBox())!;
    const pixels = [{ x: 100, y: 100 }, { x: 700, y: 100 }, { x: 700, y: 800 }, { x: 100, y: 800 }];
    const targets = [{ x: 100, y: 150 }, { x: 330, y: 170 }, { x: 300, y: 420 }, { x: 130, y: 390 }].map(p => ({ x: bounds.x + p.x, y: bounds.y + p.y }));
    for (let i = 0; i < 4; i++) {
        if (i >= 2) await page.getByRole("button", { name: "Add pair", exact: true }).click();
        await pickPair(page, i, pixels[i]!, targets[i]!);
    }
    await expect(page.locator("[data-source-markers] > span")).toHaveCount(4);
    await expect(page.locator('.local-image-overlay__markers [data-kind="map"]')).toHaveCount(4);
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.locator("[data-calibration-status]")).toContainText("Preview ready");
    await expect(page.locator("[data-fit-error]")).toContainText("not guaranteed map accuracy");
    expect(await storedImage(page)).toEqual(original);
    for (let i = 0; i < 4; i++) {
        const pixel = await imagePixel(page, pixels[i]!.x, pixels[i]!.y);
        expect(Math.hypot(pixel.x - targets[i]!.x, pixel.y - targets[i]!.y)).toBeLessThan(4);
    }
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.locator(".local-image-overlay")).toHaveAttribute("data-image-transform", JSON.stringify(original.transform));
    await page.getByRole("button", { name: "Calibrate image", exact: true }).click();
    await page.getByLabel("Alignment model").selectOption("projective");
    for (let i = 0; i < 4; i++) {
        if (i >= 2) await page.getByRole("button", { name: "Add pair", exact: true }).click();
        await pickPair(page, i, pixels[i]!, targets[i]!);
    }
    await page.getByRole("button", { name: "Apply calibration", exact: true }).click();
    await expect(page.locator("[data-calibration-status]")).toContainText("calibration applied");
    await expect(page.locator("[data-save-status]")).toHaveText("Image saved locally.");
    const calibrated = await storedImage(page);
    expect(calibrated.calibration.pairs).toHaveLength(4);
    expect(calibrated.calibration.model).toBe("projective");
    // Duplicate the first image location: a rank-deficient homography must leave the applied placement intact.
    await pickPair(page, 3, pixels[0]!, targets[0]!);
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.locator("[data-calibration-status]")).toContainText("degenerate");
    await expect(page.locator(".local-image-overlay")).toHaveAttribute("data-image-transform", JSON.stringify(calibrated.transform));
    await pickPair(page, 3, pixels[3]!, targets[3]!);
    await page.getByRole("button", { name: "Add pair", exact: true }).click();
    await pickPair(page, 4, { x: 400, y: 450 }, targets[0]!);
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.locator('[data-residual="4"]')).toContainText("inspect this pair");
    await page.getByRole("checkbox", { name: "Pair 5", exact: true }).uncheck();
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.locator('[data-residual="4"]')).toContainText("Excluded check error");
    await page.getByRole("button", { name: "Apply calibration", exact: true }).click();
    await expect.poll(async () => (await storedImage(page)).calibration.pairs.length).toBe(5);
    await page.getByRole("button", { name: "Undo calibration", exact: true }).click();
    await expect.poll(() => storedImage(page)).toEqual(calibrated);
    await page.getByRole("button", { name: "Remove pair 4", exact: true }).click();
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.locator("[data-calibration-status]")).toContainText("4 complete");
    await page.reload();
    await expect(page.getByAltText("Imported route reference")).toBeVisible();
    await page.locator(".local-image-overlay > details > summary").click();
    await page.getByRole("button", { name: "Calibrate image", exact: true }).click();
    await expect(page.getByLabel("Alignment model")).toHaveValue("projective");
    await expect(page.locator("[data-point-status]")).toHaveCount(4);
    await expect(page.locator(".local-image-overlay")).toHaveAttribute("data-image-transform", JSON.stringify(calibrated.transform));
    await page.screenshot({ path: "../../artifacts/pbi-111-desktop.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("complementary", { name: "Document explorer", exact: true })).toBeHidden();
    await expect(page.getByRole("complementary", { name: "GPX inspector", exact: true })).toBeHidden();
    await expect(page.getByRole("button", { name: "Apply calibration", exact: true })).toBeInViewport();
    await expect(page.getByRole("button", { name: "Cancel", exact: true })).toBeInViewport();
    await page.screenshot({ path: "../../artifacts/pbi-111-narrow.png" });
});

test("legacy two-point workspace retains placement and gains editable pairs only on apply", async ({ page }) => {
    const original = await storedImage(page);
    await page.evaluate(async () => {
        const storage = await import("/generated/workspaceStorage.js");
        const id = document.querySelector<HTMLElement>(".local-image-overlay")!.dataset.workspaceId!;
        const saved = await storage.loadWorkspaceImage(id);
        saved.version = 1; delete saved.calibration;
        await storage.saveWorkspaceImage(id, saved);
    });
    await page.reload();
    await expect(page.locator(".local-image-overlay")).toHaveAttribute("data-image-transform", JSON.stringify(original.transform));
    await page.locator(".local-image-overlay > details > summary").click();
    await page.getByRole("button", { name: "Calibrate image", exact: true }).click();
    await expect(page.getByLabel("Alignment model")).toHaveValue("similarity");
    await expect(page.locator("[data-point-status]")).toHaveCount(2);
});

test("supplied perspective fixture renders its saved transform consistently through pan and zoom", async ({ page }) => {
    const annotations = JSON.parse(readFileSync(path.resolve("../../tests/RouteTrace.TestData/PBI-111-landmarks.json"), "utf8"));
    await page.getByLabel("Import or replace image").setInputFiles(path.resolve("../../tests/RouteTrace.TestData", annotations.image));
    await expect(page.locator("[data-image-status]")).toContainText("900 × 800");
    await expect(page.locator("[data-save-status]")).toHaveText("Image saved locally.");
    const calibration = { model: "projective" as const, pairs: annotations.controlPoints.map((p: any) => ({ image: p.image,
        map: [6378137 * p.longitude * Math.PI / 180, 6378137 * Math.log(Math.tan(Math.PI / 4 + p.latitude * Math.PI / 360))], enabled: true })) };
    const { transform } = fitCalibration(calibration, annotations.width, annotations.height);
    await page.evaluate(async ({ calibration, transform }) => {
        const storage = await import("/generated/workspaceStorage.js");
        const id = document.querySelector<HTMLElement>(".local-image-overlay")!.dataset.workspaceId!;
        const saved = await storage.loadWorkspaceImage(id);
        await storage.saveWorkspaceImage(id, { ...saved, calibration, transform });
    }, { calibration, transform });
    await page.reload();
    await expect(page.getByAltText("Imported route reference")).toBeVisible();
    await page.locator(".local-image-overlay > details > summary").click();
    await page.getByRole("button", { name: "Calibrate image", exact: true }).click();
    const checkRendering = async () => {
        // Read both views in the same frame, including during map resize/zoom animation.
        await expect.poll(() => page.evaluate(pairs => {
            const image = document.querySelector<HTMLImageElement>(".local-image-overlay__image")!;
            const bounds = image.parentElement!.getBoundingClientRect();
            const matrix = new DOMMatrix(getComputedStyle(image).transform);
            const markers = document.querySelectorAll('.local-image-overlay__markers [data-kind="map"]');
            return Math.max(...pairs.map((pair: any, i: number) => {
                const pixel = new DOMPoint(...pair.image).matrixTransform(matrix);
                const marker = markers[i]!.getBoundingClientRect();
                return Math.hypot(pixel.x / pixel.w + bounds.x - marker.x - marker.width / 2,
                    pixel.y / pixel.w + bounds.y - marker.y - marker.height / 2);
            }));
        }, calibration.pairs)).toBeLessThan(.1);
    };
    await checkRendering();
    const before = await imagePixel(page, 450, 400);
    await page.mouse.move(300, 350); await page.mouse.down(); await page.mouse.move(380, 390, { steps: 10 }); await page.mouse.up();
    await expect.poll(async () => Math.abs((await imagePixel(page, 450, 400)).x - before.x)).toBeGreaterThan(40);
    await page.mouse.wheel(0, -200);
    await expect.poll(async () => {
        const a = await imagePixel(page, 0, 0), b = await imagePixel(page, 900, 800);
        return Math.hypot(a.x - b.x, a.y - b.y);
    }).toBeGreaterThan(600);
    await checkRendering();
    await expect.poll(async () => (await storedImage(page)).transform).toEqual(transform);
    await page.getByRole("button", { name: "Show image on map", exact: true }).click();
    await page.screenshot({ path: "../../artifacts/pbi-111-fixture.png" });
});
