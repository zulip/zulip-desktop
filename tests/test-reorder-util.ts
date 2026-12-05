import test from "tape";

import {remapActiveIndex, reorderList} from "../app/common/reorder-util.ts";

test("reorderList moves items forward, backward, and keeps input immutable", (t) => {
  const original = ["a", "b", "c", "d"];

  t.deepEqual(reorderList(original, 0, 2), ["b", "c", "a", "d"]);
  t.deepEqual(reorderList(original, 3, 1), ["a", "d", "b", "c"]);
  t.deepEqual(reorderList(original, 1, 1), ["a", "b", "c", "d"]);
  t.deepEqual(original, ["a", "b", "c", "d"]);
  t.end();
});

test("reorderList rejects invalid indices instead of defaulting", (t) => {
  const items = ["a", "b"];

  t.throws(() => {
    reorderList(items, -1, 0);
  }, RangeError);
  t.throws(() => {
    reorderList(items, 0, 2);
  }, RangeError);
  t.throws(() => {
    reorderList(items, Number("bad"), 0);
  }, RangeError);
  t.throws(() => {
    reorderList(items, 0.5, 1);
  }, RangeError);
  t.throws(() => {
    reorderList([], 0, 0);
  }, RangeError);
  t.end();
});

test("remapActiveIndex tracks active tab across reorders", (t) => {
  t.equal(remapActiveIndex(0, 0, 2), 2);
  t.equal(remapActiveIndex(1, 0, 2), 0);
  t.equal(remapActiveIndex(2, 0, 2), 1);
  t.equal(remapActiveIndex(1, 2, 0), 2);
  t.equal(remapActiveIndex(3, 0, 2), 3);
  t.equal(remapActiveIndex(-1, 0, 2), -1);
  t.end();
});
