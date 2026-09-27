import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "../../src/RouteTrace.Web/node_modules/esbuild/lib/main.js";
import { projectImage, unprojectImage, refineImage, translateImage, validateExtent, type ImageTransform, type Point } from "../../src/RouteTrace.Web/Scripts/Map/imageTransform.ts";
import type { CalibrationModel } from "../../src/RouteTrace.Web/Scripts/Map/imageCalibration.ts";

// Bundle the production module so Node can run its browser-style .js imports directly.
const bundle = await build({ entryPoints: [new URL("../../src/RouteTrace.Web/Scripts/Map/imageCalibration.ts", import.meta.url).pathname.replace(/^\/(?=[A-Z]:)/i, "")], bundle: true, write: false, format: "esm", platform: "node" });
const { fitCalibration, validCalibration } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0]!.text).toString("base64")}`) as typeof import("../../src/RouteTrace.Web/Scripts/Map/imageCalibration.ts");
const points: Point[] = [[20, 30], [780, 40], [750, 900], [40, 950], [350, 420], [600, 700]];
function near(actual: Point, expected: Point, tolerance = 1e-6) { assert.ok(Math.hypot(actual[0] - expected[0], actual[1] - expected[1]) < tolerance, `${actual} != ${expected}`); }
function pairs(t: ImageTransform) { return points.map(image => ({ image, map: projectImage(image, t), enabled: true })); }
const transforms: Record<CalibrationModel, ImageTransform> = {
    similarity: { a: 2.3, b: .7, tx: 1_400_000, ty: 7_400_000 },
    affine: { a: 2, b: .4, c: .3, d: -3, tx: 1_400_000, ty: 7_400_000 },
    projective: { a: 142, b: 740.4, c: -69.7, d: -373, tx: 1_400_000, ty: 7_400_000, g: .0001, h: -.00005 },
};
for (const model of ["similarity", "affine", "projective"] as const) {
    test(`${model}: fits all pairs, round-trips and predicts independent landmarks`, () => {
        const expected = transforms[model];
        const result = fitCalibration({ model, pairs: pairs(expected) }, 816, 995);
        near(projectImage([201, 603], result.transform), projectImage([201, 603], expected));
        near(unprojectImage(projectImage([201, 603], result.transform), result.transform), [201, 603]);
        assert.ok(result.rms < 1e-6);
        const noisy = pairs(expected); noisy[5]!.map[0] += 40;
        const fitted = fitCalibration({ model, pairs: noisy }, 816, 995);
        assert.ok(fitted.rms > .1);
        assert.notDeepEqual(fitted.transform, result.transform);
        assert.ok(fitted.residuals.every(value => value !== null));
    });
}
test("excluded outlier stays in input and is reported without contributing", () => {
    const input = pairs(transforms.projective); input[5]!.map[0] += 300; input[5]!.enabled = false;
    const original = structuredClone(input);
    const result = fitCalibration({ model: "projective", pairs: input }, 816, 995);
    assert.ok(result.rms < 1e-6); assert.ok(result.residuals[5]! > 50); assert.deepEqual(input, original);
});
test("incomplete, coincident, collinear and nearly collinear pairs are rejected", () => {
    assert.throws(() => fitCalibration({ model: "affine", pairs: [{ enabled: true }] }, 800, 1000), /complete/);
    for (const model of ["affine", "projective"] as const) {
        for (const offset of [0, 1e-8]) {
            const input = [0, 1, 2, 3, 4].map(i => ({ image: [100 * i, 100 * i + (i % 2) * offset] as Point, map: [1000 + 200 * i, 2000 - 300 * i] as Point, enabled: true }));
            assert.throws(() => fitCalibration({ model, pairs: input }, 800, 1000), /degenerate|unstable/);
        }
    }
    assert.throws(() => fitCalibration({ model: "similarity", pairs: [0, 1].map(() => ({ image: [20, 20], map: [30, 30], enabled: true })) }, 800, 1000), /distinct/);
    assert.equal(validCalibration({ model: "projective", pairs: [{ image: [NaN, 0], enabled: true }] }), false);
});
test("invalid mappings anywhere across extent are rejected, including a pole between corners", () => {
    assert.throws(() => validateExtent({ a: 1, b: 0, c: 0, d: -1, tx: 0, ty: 0, g: -.002, h: 0 }, 800, 1000), /infinity/);
    assert.throws(() => validateExtent({ a: 1, b: 0, c: 0, d: 1e-10, tx: 0, ty: 0 }, 800, 1000), /singular/);
});
test("poor distribution and conflicts are flagged without dropping pairs", () => {
    const narrow = pairs(transforms.similarity).map(p => ({ ...p, image: [p.image[0] / 10, p.image[1] / 10] as Point }));
    assert.match(fitCalibration({ model: "similarity", pairs: narrow }, 816, 995).warnings.join(" "), /distributed/);
    const conflict = pairs(transforms.similarity); conflict[4]!.map[0] += 200;
    const result = fitCalibration({ model: "similarity", pairs: conflict }, 816, 995);
    assert.match(result.warnings.join(" "), /Conflicting/); assert.equal(result.residuals.length, conflict.length);
});
test("projective refinement and translation preserve perspective and fixed centre", () => {
    const original = transforms.projective;
    const refined = refineImage(original, [400, 500], 1.2, .3);
    near(projectImage([400, 500], refined), projectImage([400, 500], original));
    const moved = translateImage(original, 100, -200);
    for (const point of points) { const expected = projectImage(point, original); near(projectImage(point, moved), [expected[0] + 100, expected[1] - 200]); }
});
test("supplied distorted fixture aligns at independent landmarks within documented tolerances", t => {
    const fixture = JSON.parse(readFileSync(new URL("../RouteTrace.TestData/PBI-111-landmarks.json", import.meta.url), "utf8"));
    const world = (p: { latitude: number; longitude: number }): Point => [6378137 * p.longitude * Math.PI / 180, 6378137 * Math.log(Math.tan(Math.PI / 4 + p.latitude * Math.PI / 360))];
    const input = fixture.controlPoints.map((p: any) => ({ image: p.image, map: world(p), enabled: true }));
    const result = fitCalibration({ model: "projective", pairs: input }, fixture.width, fixture.height);
    let maxPixels = 0, maxMetres = 0;
    for (const point of fixture.checkPoints) {
        const predicted = projectImage(point.image, result.transform), expected = world(point);
        const pixel = unprojectImage(expected, result.transform);
        const pixelError = Math.hypot(pixel[0] - point.image[0], pixel[1] - point.image[1]);
        const metres = Math.hypot(predicted[0] - expected[0], predicted[1] - expected[1]) * Math.cos(point.latitude * Math.PI / 180);
        maxPixels = Math.max(maxPixels, pixelError); maxMetres = Math.max(maxMetres, metres);
        assert.ok(pixelError <= fixture.tolerance.maximumImagePixels, `${point.name}: ${pixelError} px`);
        assert.ok(metres <= fixture.tolerance.maximumGroundMetres, `${point.name}: ${metres} m`);
    }
    t.diagnostic(`Independent landmark maximum error: ${maxPixels.toFixed(2)} image pixels / ${maxMetres.toFixed(2)} ground metres.`);
    const extra = fixture.checkPoints[0];
    const expanded = fitCalibration({ model: "projective", pairs: [...input, { image: extra.image, map: world(extra), enabled: true }] }, fixture.width, fixture.height);
    assert.notDeepEqual(expanded.transform, result.transform);
});
