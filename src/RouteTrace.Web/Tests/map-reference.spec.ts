import { expect, test } from "@playwright/test";
import { build } from "esbuild";

// Exercise the capture boundary with real browser canvases, without requesting tiles.
test("map reference excludes vector overlays and freezes the rotated viewport", async ({ page }) => {
    const bundle = await build({
        entryPoints: ["Scripts/Map/mapReference.ts"], bundle: true,
        format: "iife", globalName: "referenceModule", write: false,
    });
    await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
    const result = await page.evaluate(() => {
        const { captureMapReference } = (window as any).referenceModule;
        document.body.innerHTML = '<div class="route-base-map"><canvas></canvas></div><canvas></canvas>';
        const [base, vector] = document.querySelectorAll("canvas");
        for (const canvas of [base!, vector!]) {
            canvas.width = 1600;
            canvas.height = 800;
            canvas.style.transform = "scale(.5)";
        }
        const overlay = vector!.getContext("2d")!;
        overlay.fillStyle = "red";
        overlay.fillRect(0, 0, 1600, 800);
        let offset = 0;
        const map = {
            getView: () => ({ getAnimating: () => false, getInteracting: () => false }),
            getSize: () => [800, 400],
            getViewport: () => document.body,
            getPixelRatio: () => 2,
            getCoordinateFromPixel: ([x, y]: number[]) => [offset + y!, x!],
        };
        function error() {
            try { captureMapReference(map); return ""; }
            catch (e) { return (e as Error).message; }
        }
        const missing = error();
        const context = base!.getContext("2d")!;
        context.fillStyle = "blue";
        context.fillRect(0, 0, 1600, 800);
        const snapshot = captureMapReference(map);
        offset = 100;
        CanvasRenderingContext2D.prototype.getImageData = () => { throw new DOMException("Tainted", "SecurityError"); };
        return { missing, blocked: error(), centre: snapshot.toWorld([640, 320]),
            pixel: Array.from(snapshot.pixels.data.slice(0, 4)), width: snapshot.pixels.width };
    });
    expect(result.missing).toContain("tiles are missing");
    expect(result.blocked).toContain("pixel access is blocked");
    expect(result.centre).toEqual([200, 400]);
    expect(result.pixel).toEqual([0, 0, 255, 255]);
    expect(result.width).toBe(1280);
});
