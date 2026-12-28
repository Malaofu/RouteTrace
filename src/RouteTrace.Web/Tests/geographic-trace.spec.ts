import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fromLonLat } from "ol/proj.js";
import { getDistance } from "ol/sphere.js";
import type { Proposal } from "../Scripts/Map/automaticAlignment";
import { calibrateImage, projectImage, type Point } from "../Scripts/Map/imageTransform";
import { fitCalibration } from "../Scripts/Map/imageCalibration";
import { order, type Trace } from "../Scripts/Map/centreline";
import { geographicTrace } from "../Scripts/Map/geographicTrace";

const root = "../../tests/RouteTrace.TestData/";
const json = (file: string) => JSON.parse(readFileSync(root + file, "utf8"));
const png = (file: string) => "data:image/png;base64," + readFileSync(root + file).toString("base64");
const small = json("FX-ALIGN-001.json").small;
const distorted = json("PBI-111-landmarks.json");

// Local tangent plane in metres for this kilometre-scale fixture. Measure
// against segments, not just vertices, since the GPX has only 39 points.
function deviations(source: Point[], target: Point[]) {
    const local = ([lon,lat]: Point): Point => [(lon-12.57)*111195*Math.cos(55.634*Math.PI/180), (lat-55.634)*111195];
    const line = target.map(local);
    const distances = source.map(local).map(([x,y]) => {
        let nearest = Infinity;
        for (let i=1; i<line.length; i++) {
            const [a,b] = line[i-1]!, [c,d] = line[i]!;
            const u = c-a, v = d-b;
            const t = Math.max(0, Math.min(1, ((x-a)*u+(y-b)*v)/(u*u+v*v || 1)));
            nearest = Math.min(nearest, Math.hypot(x-a-t*u,y-b-t*v));
        }
        return nearest;
    }).sort((a,b) => a-b);
    return { median: distances[Math.floor(distances.length/2)], max: distances.at(-1) };
}

for (const file of [small.file, distorted.image]) {
    test("image to geographic trace against FX-PAIR-001 " + file, async ({ page }) => {
        test.setTimeout(90000);
        await page.route("http://trace.test/**", route => {
            const name = new URL(route.request().url()).pathname.slice(1);
            return name ? route.fulfill({ path: "wwwroot/generated/" + name, contentType: "text/javascript" })
                : route.fulfill({ body: "<html></html>", contentType: "text/html" });
        });
        await page.goto("http://trace.test/");
        const { proposal, trace, width, height } = await page.evaluate(async ([source, base]) => {
            async function read(src: string) {
                const image = new Image();
                image.src = src;
                await image.decode();
                const ctx = new OffscreenCanvas(image.width,image.height).getContext("2d")!;
                ctx.drawImage(image,0,0);
                return ctx.getImageData(0,0,image.width,image.height);
            }
            function run<T>(name: string, input: unknown): Promise<T> {
                const job = new Worker("/" + name + "Worker.js");
                return new Promise<T>((resolve,reject) => {
                    job.onerror = e => reject(Error(e.message));
                    job.onmessage = ({ data }) => {
                        if (data.progress) return;
                        job.terminate();
                        if (data.error) reject(Error(data.error)); else resolve(data);
                    };
                    job.postMessage(input);
                });
            }
            const image = await read(source!), reference = await read(base!);
            const d = reference.data;
            for (let i=4; i<d.length; i+=4) {
                if (d[i]! - Math.max(d[i+1]!, d[i+2]!) >= 38) d.copyWithin(i,i-4,i);
            }
            const { width,height } = image;
            const { proposal } = await run<{proposal: Proposal}>("align", { image,reference });
            const { mask } = await run<{mask: Uint8Array}>("mask", { image,tolerance:50,minimum:40 });
            const trace = await run<Trace>("trace", { mask,width,height,gap:2 });
            return { proposal,trace,width,height };
        }, [png(file),png(small.file)]);

        const [a,b] = small.control;
        const frame = calibrateImage(a.slice(0,2),b.slice(0,2),
            fromLonLat(a.slice(2)) as Point,fromLonLat(b.slice(2)) as Point);
        const pairs = proposal.matches.map(m => ({ enabled:true,image:m.image,map:projectImage(m.reference,frame) }));
        const { transform } = fitCalibration({ model:proposal.model,pairs },width,height);
        expect(trace.issue).toBeUndefined();
        const line = geographicTrace(order(trace,0,false,1),transform);
        const output = line.samples.map(p => [p.longitude,p.latitude] as Point);
        expect(output.length).toBeGreaterThan(1);
        expect(output.every(p => p.every(Number.isFinite))).toBe(true);
        // Original northern path tip read from FX-MASK-001. Its track endpoint
        // is the same held-out landmark as the first distorted-image check.
        const checks = file === distorted.image ? distorted.checkPoints :
            [{ ...distorted.checkPoints[0], image: [535,158] }];
        const errors = checks.map((point: { image: Point; longitude: number; latitude: number }) => {
            const check = geographicTrace([point.image],transform).samples[0]!;
            return getDistance([check.longitude,check.latitude],[point.longitude,point.latitude]);
        });
        expect(Math.max(...errors)).toBeLessThanOrEqual(distorted.tolerance.maximumGroundMetres);
        const gpx = readFileSync(root + distorted.reference,"utf8");
        const track = Array.from(gpx.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g), m => [Number(m[2]),Number(m[1])] as Point);
        expect(track).toHaveLength(39);
        const forward = deviations(output,track), backward = deviations(track,output);
        console.log(file, JSON.stringify({ metres:line.metres, samples:output.length, errors, forward, backward }));
    });
}

test("geographic resampling preserves direction, bends and loop closure", () => {
    const transform = { a: 1, b: 0, tx: 0, ty: 0 };
    const pixels: Point[] = [[0,0],[100,0],[100,100],[0,0]];
    const { samples, metres } = geographicTrace(pixels,transform);
    expect(samples[0]).toEqual(samples.at(-1));
    expect(samples[1]!.longitude).toBeGreaterThan(0);
    expect(samples.some(p => p.latitude < 0 && p.longitude > 0)).toBe(true);
    expect(metres).toBeGreaterThan(340);
    expect(metres).toBeLessThan(342);
    for (let i=1; i<samples.length; i++) {
        const a = samples[i-1]!, b = samples[i]!;
        expect(getDistance([a.longitude,a.latitude],[b.longitude,b.latitude])).toBeLessThanOrEqual(10.01);
    }
    expect(() => geographicTrace(pixels,{ ...transform,ty:3e7 })).toThrow("outside the map");
});
