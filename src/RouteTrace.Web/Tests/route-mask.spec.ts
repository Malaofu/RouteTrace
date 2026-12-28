import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const root = "../../tests/RouteTrace.TestData/";
const files = ["FX-IMG-001-small-route.png", "FX-IMG-002-amager.png", "FX-IMG-003-distorted-route.png"];
const url = (file: string) => "data:image/png;base64," + readFileSync(root + file).toString("base64");

for (const hue of ["red", "green", "blue", "cyan", "magenta", "yellow"]) {
    test("automatic masks meet both pixel targets for " + hue, async ({ page }) => {
        await page.route("http://mask.test/**", route => route.request().url().endsWith(".js")
            ? route.fulfill({ path: "wwwroot/generated/maskWorker.js", contentType: "text/javascript" })
            : route.fulfill({ body: "<html></html>", contentType: "text/html" }));
        await page.goto("http://mask.test/");
        for (const [index, file] of files.entries()) {
            const metrics = await page.evaluate(async ([source, reference, variant]) => {
                async function read(src: string) {
                    const image = new Image();
                    image.src = src;
                    await image.decode();
                    const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
                    ctx.drawImage(image, 0, 0);
                    return ctx.getImageData(0, 0, image.width, image.height);
                }
                const image = await read(source!), truth = await read(reference!);
                // Change the red ink and its antialiased edges independently of the
                // reference labels. Preserve channel range, shading and transparency.
                const pixels = image.data;
                let changedRoutePixels = 0;
                if (variant !== "red") {
                    for (let i = 0; i < pixels.length; i += 4) {
                        const r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!;
                        if (r - Math.max(g, b) < 30 || Math.abs(g - b) > 55) continue;
                        const sum = r + Math.min(g, b);
                        switch (variant) {
                            case "green": pixels.set([g, r, b], i); break;
                            case "blue": pixels.set([b, g, r], i); break;
                            case "cyan": pixels.set([sum-r, sum-g, sum-b], i); break;
                            case "magenta": pixels.set([sum-g, sum-r, sum-b], i); break;
                            case "yellow": pixels.set([sum-b, sum-g, sum-r], i); break;
                            default: throw Error("Unknown colour");
                        }
                        if (truth.data[i]) changedRoutePixels++;
                    }
                }
                const worker = new Worker("/maskWorker.js");
                const result = await new Promise<{ mask: Uint8Array; colour: number }>((resolve, reject) => {
                    worker.onmessage = e => resolve(e.data);
                    worker.onerror = reject;
                    worker.postMessage({ image, tolerance: 50, minimum: 40 });
                });
                worker.terminate();
                let hits = 0, expected = 0, selected = 0;
                result.mask.forEach((value, i) => {
                    const target = Number(truth.data[4*i]! > 0);
                    expected += target;
                    hits += target * value;
                    selected += value;
                });
                return { changedRoutePixels, expected, coverage: hits / expected, falseShare: 1 - hits / selected, colour: result.colour?.toString(16) };
            }, [url(file), url("FX-MASK-00" + (index + 1) + ".png"), hue]);
            console.log(file, hue, JSON.stringify(metrics));
            if (hue !== "red") expect(metrics.changedRoutePixels).toBe(metrics.expected);
            expect.soft(metrics.coverage).toBeGreaterThanOrEqual(.95);
            expect.soft(metrics.falseShare).toBeLessThan(.05);
        }
    });
}

test.describe("touch mask editing", () => {
    test.use({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true });
    test("sample, adjust, accept, cancel and replace", async ({ page }) => {
        test.setTimeout(90000);
        await page.route("https://tile.openstreetmap.org/**", route => route.abort());
        await page.goto("/");
        await page.locator(".local-image-overlay summary").tap();
        const upload = page.getByLabel("Import or replace image");
        await expect(upload).toBeEnabled({ timeout: 15000 });
        await upload.setInputFiles(root + files[0]);
        const open = page.locator("[data-mask-open]");
        await open.tap();
        const modal = page.getByRole("dialog", { name: "Route colour" });
        const status = modal.getByRole("status");
        await expect(status).toContainText("selected pixels");
        await modal.getByLabel("Mask only").check();
        await modal.locator("canvas").tap({ position: { x: 10, y: 10 } });
        await expect(modal.getByLabel("Mask only")).not.toBeChecked();
        await modal.getByRole("button", { name: "Auto detect" }).tap();
        await modal.locator("select").selectOption("100");
        await modal.getByLabel("Tolerance").fill("48");
        await modal.getByRole("button", { name: "Accept mask" }).tap();
        const path = page.getByRole("dialog", { name: "Centreline" });
        await expect(path.getByRole("status")).toContainText("Open line");
        await path.getByRole("button", { name: "Reverse" }).tap();
        await path.getByRole("button", { name: "Accept path" }).tap();
        await expect(page.locator("[data-path-open]")).toContainText("Review path");
        await expect(page.locator("[data-trace-panel]")).toContainText("Apply image calibration");
        await expect(page.locator("[data-geographic-line]")).not.toHaveAttribute("points", /.+/);
        await open.tap();
        await expect(modal.getByLabel("Tolerance")).toHaveValue("48");
        await modal.getByLabel("Tolerance").fill("5");
        await modal.getByText("Cancel", { exact: true }).tap();
        await open.tap();
        await expect(modal.getByLabel("Tolerance")).toHaveValue("48");
        await expect(modal.locator("select")).toHaveValue("100");
        await modal.getByText("Cancel", { exact: true }).tap();
        await upload.setInputFiles(root + files[1]);
        await expect(open).toHaveText("Detect route colour");
        await expect(page.locator("[data-path-open]")).toBeHidden();
        await open.tap();
        await modal.getByRole("button", { name: "Accept mask" }).tap();
        await expect(path.getByRole("status")).toContainText("Branch or crossing");
        await expect(path.getByRole("button", { name: "Accept path" })).toBeDisabled();
        await path.getByRole("button", { name: "Review mask" }).tap();
        await expect(modal).toBeVisible();
    });
});
