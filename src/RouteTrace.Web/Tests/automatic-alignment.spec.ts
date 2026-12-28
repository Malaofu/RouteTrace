import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fitCalibration } from "../Scripts/Map/imageCalibration";
import { calibrateImage, projectImage, type Point } from "../Scripts/Map/imageTransform";
import type { Proposal } from "../Scripts/Map/automaticAlignment";

const data = "../../tests/RouteTrace.TestData/";
const json = (file: string) => JSON.parse(readFileSync(data + file, "utf8"));
const fixtures = json("FX-ALIGN-001.json");
const perspective = json(fixtures.perspective);
const png = (file: string) => "data:image/png;base64," + readFileSync(data + file).toString("base64");
const world = (lon: number, lat: number): Point =>
    [6378137 * lon * Math.PI / 180, 6378137 * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];

test("FX-ALIGN-001 accepts distributed landmarks and declines ambiguous matches", async ({ page }) => {
    test.setTimeout(120000);
    // Serve the production worker under an isolated local origin with no live map traffic.
    await page.route("http://alignment.test/**", route => route.request().url().endsWith(".js")
        ? route.fulfill({ path: "wwwroot/generated/alignWorker.js", contentType: "text/javascript" })
        : route.fulfill({ body: "<html></html>", contentType: "text/html" }));
    await page.goto("http://alignment.test/");
    for (const example of fixtures.cases) {
        const base = fixtures[example.source ?? "small"];
        const file = example.expected === "projective" ? perspective.image :
            example.name === "unrelated" ? fixtures.amager.file : base.file;
        const result = await page.evaluate(async ({ file, reference, example }) => {
            async function pixels(url: string) {
                const image = new Image();
                image.src = url;
                await image.decode();
                const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
                ctx.drawImage(image, 0, 0);
                return ctx;
            }
            const input = await pixels(file), ref = await pixels(reference);
            const { width: w, height: h } = ref.canvas;
            const background = ref.getImageData(0, 0, w, h);
            // Approximate a route-free map by filling the red line from adjacent pixels.
            const d = background.data;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i]! - Math.max(d[i + 1]!, d[i + 2]!) < 38) continue;
                d.copyWithin(i, Math.max(0, i - 4), Math.max(0, i - 4) + 4);
            }
            ref.putImageData(background, 0, 0);
            const view = new OffscreenCanvas(w, h).getContext("2d")!;
            view.fillStyle = "white";
            view.fillRect(0, 0, w, h);
            if (example.name === "repeated") {
                for (const ctx of [view, input]) {
                    ctx.fillStyle = "white";
                    ctx.fillRect(0, 0, w, h);
                    ctx.fillStyle = "black";
                    for (let x = 0; x < w; x += 32) for (let y = 0; y < h; y += 32) ctx.fillRect(x, y, 16, 16);
                }
            } else if (example.name !== "blank") {
                view.translate(w / 2, h / 2);
                view.rotate(example.radians ?? 0);
                view.scale(example.scale ?? 1, example.scale ?? 1);
                view.drawImage(ref.canvas, example.name === "sliver" ? w * .35 : -w / 2, -h / 2);
            }
            const worker = new Worker("/alignWorker.js");
            return new Promise<{ proposal?: Proposal; error?: string }>((resolve, reject) => {
                worker.onerror = e => reject(Error(e.message));
                worker.onmessage = ({ data }) => {
                    if (data.progress) return;
                    worker.terminate();
                    resolve(data);
                };
                worker.postMessage({ image: input.getImageData(0, 0, input.canvas.width, input.canvas.height),
                    reference: view.getImageData(0, 0, w, h) });
            });
        }, { file: png(file), reference: png(base.file), example });
        if (example.expected === "reject") {
            console.log(example.name, result.error ?? result.proposal?.matches.length);
            expect.soft(result.error ?? "", example.name).toContain("No reliable match");
            continue;
        }
        expect(result.proposal?.model, example.name).toBe(example.expected);
        const { model, matches } = result.proposal!;
        const [w, h] = base.size;
        const fit = fitCalibration({ model, pairs: matches.map(m => ({
            enabled: true, image: m.image, map: [m.reference[0], -m.reference[1]],
        })) }, model === "projective" ? perspective.width : w, model === "projective" ? perspective.height : h);
        if (model === "projective") {
            const [a, b] = base.control;
            const t = calibrateImage([a[0], a[1]], [b[0], b[1]], world(a[2], a[3]), world(b[2], b[3]));
            const errors = perspective.checkPoints.map((c: any) => {
                const [x, y] = projectImage(c.image, fit.transform);
                const [u, v] = projectImage([x, -y], t);
                const q = world(c.longitude, c.latitude);
                return Math.hypot(u - q[0], v - q[1]) * Math.cos(c.latitude * Math.PI / 180);
            });
            console.log(example.name, matches.length, errors);
            expect(Math.max(...errors)).toBeLessThanOrEqual(perspective.tolerance.maximumGroundMetres);
        } else {
            const errors = base.checks.map(([x, y]: Point) => {
                const [u, v] = projectImage([x, y], fit.transform);
                const c = Math.cos(example.radians) * example.scale, s = Math.sin(example.radians) * example.scale;
                return Math.hypot(u - w / 2 - c * (x - w / 2) + s * (y - h / 2),
                    -v - h / 2 - s * (x - w / 2) - c * (y - h / 2));
            });
            console.log(example.name, matches.length, Math.max(...errors));
            expect(Math.max(...errors)).toBeLessThan(4);
        }
    }
});

test("alignment preview is cancellable, editable, undoable and persists only after apply", async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 816, height: 1059 });
    await page.route("https://tile.openstreetmap.org/**", route => route.abort());
    await page.goto("/");
    const host = page.locator(".local-image-overlay");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await host.locator("summary").click();
    await page.getByLabel("Import or replace image").setInputFiles(data + perspective.image);
    await expect(host.locator("[data-save-status]")).toHaveText("Image saved locally.");
    const original = (await host.getAttribute("data-image-transform"))!;
    const start = async () => {
        await button("Auto-align image").click();
        // Substitute a fixed base raster for remote tiles, leaving the capture,
        // worker, calibration UI and workspace storage on the production path.
        await page.locator(".route-base-map canvas").evaluate(async (canvas: HTMLCanvasElement, url) => {
            const image = new Image();
            image.src = url;
            await image.decode();
            canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
        }, png(fixtures.small.file));
        await button("Match this area").click();
    };
    await start();
    await host.locator("[data-stop]").click();
    await expect(host).toHaveAttribute("data-image-transform", original);
    await start();
    const status = host.locator("[data-calibration-status]:visible");
    await expect(status).toContainText("matches", { timeout: 20000 });
    await expect(host.locator("[data-calibration-model]")).toHaveValue("projective");
    await expect(host.locator("[data-include]")).toHaveCount(20);
    await host.locator("[data-cancel-calibration]").click();
    await expect(host).toHaveAttribute("data-image-transform", original);
    await start();
    await expect(status).toContainText("matches", { timeout: 20000 });
    const proposal = (await host.getAttribute("data-image-transform"))!;
    expect(proposal).not.toEqual(original);
    await button("Apply calibration").click();
    await button("Undo calibration").click();
    await expect(host).toHaveAttribute("data-image-transform", original);
    await host.locator("[data-cancel-calibration]").click();
    await start();
    await expect(status).toContainText("matches", { timeout: 20000 });
    await button("Apply calibration").click();
    await expect(host.locator("[data-save-status]")).toHaveText("Image saved locally.");
    await page.reload();
    await expect(host).toHaveAttribute("data-image-transform", proposal, { timeout: 20000 });
});
