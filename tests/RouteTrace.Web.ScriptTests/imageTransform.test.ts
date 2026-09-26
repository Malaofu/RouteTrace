import { test } from "node:test";
import assert from "node:assert/strict";
import { calibrateImage, projectImage, unprojectImage, refineImage, validTransform } from "../../src/RouteTrace.Web/Scripts/Map/imageTransform.ts";

function near(actual: number[], expected: number[]): void {
    actual.forEach((value, index) => assert.ok(Math.abs(value - expected[index]!) < 1e-7, `${actual} ≠ ${expected}`));
}

test("two control points establish translation and scale with image y down", () => {
    const result = calibrateImage([10, 20], [110, 120], [1000, 2000], [1200, 1800]);
    near(projectImage([10, 20], result), [1000, 2000]);
    near(projectImage([110, 120], result), [1200, 1800]);
    near(projectImage([60, 70], result), [1100, 1900]);
});
test("calibration recovers a rotated image and inverse pixels", () => {
    const result = calibrateImage([0, 0], [100, 0], [1000, 2000], [1000, 2300]);
    near(projectImage([100, 50], result), [1150, 2300]);
    near(unprojectImage([1150, 2300], result), [100, 50]);
});
test("fine scale and rotation preserve the image centre", () => {
    const original = { a: 3, b: 4, tx: 1_000_000, ty: 7_000_000 };
    const refined = refineImage(original, [400, 500], 2, Math.PI / 3);
    near(projectImage([400, 500], refined), projectImage([400, 500], original));
    near([Math.hypot(refined.a, refined.b)], [10]);
});
test("degenerate and non-finite pairs are rejected", () => {
    assert.throws(() => calibrateImage([0, 0], [0, 0], [0, 0], [100, 100]), /distinct/);
    assert.throws(() => calibrateImage([0, 0], [10, 10], [0, 0], [0, 0]), /distinct/);
    assert.throws(() => calibrateImage([NaN, 0], [10, 10], [0, 0], [100, 100]), /finite/);
    assert.equal(validTransform({ a: 0, b: 0, tx: 0, ty: 0 }), false);
    assert.equal(validTransform({ a: 1, b: 0, tx: Infinity, ty: 0 }), false);
});
test("uniform transform cannot silently warp a third perspective-displaced point", () => {
    const result = calibrateImage([0, 0], [100, 0], [0, 0], [100, 0]);
    near(projectImage([100, 100], result), [100, -100]);
    assert.notDeepEqual(projectImage([100, 100], result), [80, -90]);
});
