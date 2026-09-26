import { expect, test } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const small = path.resolve("../../tests/RouteTrace.TestData/FX-IMG-001-small-route.png");
const distorted = path.resolve("../../tests/RouteTrace.TestData/FX-IMG-003-distorted-route.png");

test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.locator(".local-image-overlay > details > summary").click();
    await expect(page.getByLabel("Import or replace image")).toBeEnabled();
});

test("imports local fixtures, adjusts opacity, passes map gestures through and releases replaced/removed URLs", async ({ page }) => {
    const uploads: string[] = [];
    page.on("request", request => {
        if (["POST", "PUT", "PATCH"].includes(request.method())) uploads.push(request.url());
    });
    const input = page.getByLabel("Import or replace image");
    const image = page.getByAltText("Imported route reference");
    await input.setInputFiles(small);
    await expect(image).toBeVisible();
    await expect(page.locator(".local-image-overlay [data-image-status]")).toContainText("816 × 995");
    const firstUrl = (await image.getAttribute("src"))!;
    expect(firstUrl).toMatch(/^blob:/);
    await page.getByLabel("Image opacity").fill("25");
    await expect(image).toHaveCSS("opacity", "0.25");

    const map = page.getByRole("application", { name: "Interactive route map" });
    await expect(map.locator("canvas")).toBeVisible();
    const bounds = (await map.boundingBox())!;
    const x = bounds.x + bounds.width * .55;
    const y = bounds.y + bounds.height * .5;
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest(".ol-viewport") !== null, { x, y })).toBe(true);
    const before = await map.locator("canvas").screenshot();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 100, y + 60, { steps: 10 });
    await page.mouse.up();
    await expect.poll(async () => (await map.locator("canvas").screenshot()).equals(before)).toBe(false);

    await input.setInputFiles(distorted);
    await expect(page.locator(".local-image-overlay [data-image-status]")).toContainText("FX-IMG-003");
    const secondUrl = (await image.getAttribute("src"))!;
    expect(secondUrl).not.toBe(firstUrl);
    expect(await page.evaluate(async url => { try { await fetch(url); return false; } catch { return true; } }, firstUrl)).toBe(true);
    await page.getByRole("button", { name: "Remove image" }).click();
    await expect(image).toBeHidden();
    await expect(image).not.toHaveAttribute("src");
    expect(await page.evaluate(async url => { try { await fetch(url); return false; } catch { return true; } }, secondUrl)).toBe(true);
    await input.setInputFiles(small);
    await expect(image).toBeVisible();
    expect(uploads).toEqual([]);
});

test("rejects unsupported, empty, oversize, spoofed, corrupt and excessive-dimension files without replacing the overlay", async ({ page }) => {
    const input = page.getByLabel("Import or replace image");
    const image = page.getByAltText("Imported route reference");
    const status = page.locator(".local-image-overlay [data-image-status]");
    await input.setInputFiles(small);
    await expect(image).toBeVisible();
    const original = await image.getAttribute("src");
    for (const item of [
        { name: "route.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>"), message: "Choose a PNG" },
        { name: "empty.png", mimeType: "image/png", buffer: Buffer.alloc(0), message: "non-empty" },
        { name: "large.png", mimeType: "image/png", buffer: Buffer.alloc(20 * 1024 * 1024 + 1), message: "20 MiB" },
        { name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<svg/>"), message: "file contents" },
        { name: "broken.png", mimeType: "image/png", buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), message: "damaged" },
    ]) {
        await input.setInputFiles(item);
        await expect(status).toContainText(item.message);
        await expect(image).toHaveAttribute("src", original!);
    }
    // Browser-generated boundary probes supplement, rather than replace, the supplied visual fixtures.
    for (const [width, height] of [[8193, 1], [5000, 5000]]) {
        const bytes = await page.evaluate(async ({ width, height }) => {
            const canvas = document.createElement("canvas");
            canvas.width = width!;
            canvas.height = height!;
            const blob = await new Promise<Blob>(resolve => canvas.toBlob(blob => resolve(blob!)));
            return Array.from(new Uint8Array(await blob.arrayBuffer()));
        }, { width, height });
        await input.setInputFiles({ name: "dimensions.png", mimeType: "image/png", buffer: Buffer.from(bytes) });
        await expect(status).toContainText("Image dimensions exceed");
        await expect(image).toHaveAttribute("src", original!);
    }
});

test("accepts browser-encoded JPEG and WebP versions of the supplied fixture", async ({ page }) => {
    await page.getByLabel("Import or replace image").setInputFiles(small);
    await expect(page.getByAltText("Imported route reference")).toBeVisible();
    for (const type of ["image/jpeg", "image/webp"]) {
        const bytes = await page.evaluate(async type => {
            const image = document.querySelector<HTMLImageElement>(".local-image-overlay__image")!;
            await image.decode();
            const canvas = document.createElement("canvas");
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            canvas.getContext("2d")!.drawImage(image, 0, 0);
            const blob = await new Promise<Blob>(resolve => canvas.toBlob(blob => resolve(blob!), type));
            return Array.from(new Uint8Array(await blob.arrayBuffer()));
        }, type);
        await page.getByLabel("Import or replace image").setInputFiles({ name: `fixture.${type.split("/")[1]}`, mimeType: type, buffer: Buffer.from(bytes) });
        await expect(page.locator(".local-image-overlay [data-image-status]")).toContainText(`fixture.${type.split("/")[1]}`);
    }
});

test("disposing during loading cancels the import and releases every object URL", async ({ page }) => {
    await page.evaluate(async () => {
        const host = document.querySelector<HTMLElement>(".local-image-overlay")!;
        const module = await import("/generated/mapAdapter.js");
        module.disposeImage(host);
        const created: string[] = [];
        const revoked: string[] = [];
        const create = URL.createObjectURL.bind(URL);
        const revoke = URL.revokeObjectURL.bind(URL);
        URL.createObjectURL = blob => { const url = create(blob); created.push(url); return url; };
        URL.revokeObjectURL = url => { revoked.push(url); revoke(url); };
        module.initializeImage(host, document.querySelector(".map-viewport")!.id, host.dataset.workspaceId!, { invokeMethodAsync: async () => {} });
        const image = new Image();
        // Delay the decode completion to exercise teardown with an active candidate.
        Object.defineProperty(window, "Image", { configurable: true, value: function () { return image; } });
        Object.defineProperty(image, "src", { configurable: true, set() {} });
        (window as any).overlayProbe = { created, revoked, module, host };
    });
    await page.getByLabel("Import or replace image").setInputFiles(small);
    await expect.poll(() => page.evaluate(() => (window as any).overlayProbe.created.length)).toBe(1);
    await page.evaluate(() => { const probe = (window as any).overlayProbe; probe.module.disposeImage(probe.host); });
    await expect.poll(() => page.evaluate(() => {
        const probe = (window as any).overlayProbe;
        return probe.created.every((url: string) => probe.revoked.includes(url));
    })).toBe(true);
    await expect(page.getByAltText("Imported route reference")).toBeHidden();
});

test("local Amager fixture imports when available", async ({ page }) => {
    const local = path.resolve("../../tmp/local-fixtures/FX-IMG-002-amager.png");
    test.skip(!fs.existsSync(local), "Personal fixture remains in ignored local storage.");
    await page.getByLabel("Import or replace image").setInputFiles(local);
    await expect(page.locator(".local-image-overlay [data-image-status]")).toContainText("FX-IMG-002-amager.png");
    await expect(page.getByAltText("Imported route reference")).toBeVisible();
});
