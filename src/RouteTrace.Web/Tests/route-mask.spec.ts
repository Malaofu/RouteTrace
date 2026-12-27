import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const root = "../../tests/RouteTrace.TestData/";
const files = ["FX-IMG-001-small-route.png", "FX-IMG-002-amager.png", "FX-IMG-003-distorted-route.png"];
const url = (file: string) => "data:image/png;base64," + readFileSync(root + file).toString("base64");

test("automatic masks meet both pixel targets on each reference", async ({ page }) => {
    await page.route("http://mask.test/**", route => route.request().url().endsWith(".js")
        ? route.fulfill({ path: "wwwroot/generated/maskWorker.js", contentType: "text/javascript" })
        : route.fulfill({ body: "<html></html>", contentType: "text/html" }));
    await page.goto("http://mask.test/");
    for (const [index, file] of files.entries()) {
        const metrics = await page.evaluate(async ([source, reference]) => {
            async function read(src: string) {
                const image = new Image();
                image.src = src;
                await image.decode();
                const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
                ctx.drawImage(image, 0, 0);
                return ctx.getImageData(0, 0, image.width, image.height);
            }
            const image = await read(source!), truth = await read(reference!);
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
            return { coverage: hits / expected, falseShare: 1 - hits / selected, colour: result.colour?.toString(16) };
        }, [url(file), url("FX-MASK-00" + (index + 1) + ".png")]);
        console.log(file, metrics);
        expect.soft(metrics.coverage).toBeGreaterThanOrEqual(.95);
        expect.soft(metrics.falseShare).toBeLessThan(.05);
    }
});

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
    });
});
