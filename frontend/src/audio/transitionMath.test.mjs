import test from "node:test";
import assert from "node:assert/strict";
import { dbToLinearGain, evaluateTransitionGains } from "./transitionMath.js";

test("overlap transition smoothly crosses gains from 1/0 to 0/1", () => {
  const start = evaluateTransitionGains(0, "OVERLAP", "S_CURVE", "S_CURVE");
  assert.equal(start.outGain, 1);
  assert.equal(start.inGain, 0);

  const mid = evaluateTransitionGains(0.5, "OVERLAP", "S_CURVE", "S_CURVE");
  assert.ok(Math.abs(mid.outGain - 0.5) < 0.001);
  assert.ok(Math.abs(mid.inGain - 0.5) < 0.001);

  const end = evaluateTransitionGains(1, "OVERLAP", "S_CURVE", "S_CURVE");
  assert.equal(end.outGain, 0);
  assert.equal(end.inGain, 1);
});

test("fade_in_out mutes outgoing before starting incoming", () => {
  const firstHalf = evaluateTransitionGains(0.25, "FADE_IN_OUT", "LINEAR", "LINEAR");
  assert.equal(firstHalf.inGain, 0);
  assert.ok(firstHalf.outGain > 0);

  const midpoint = evaluateTransitionGains(0.5, "FADE_IN_OUT", "LINEAR", "LINEAR");
  assert.equal(midpoint.outGain, 0);
  assert.equal(midpoint.inGain, 0);

  const secondHalf = evaluateTransitionGains(0.75, "FADE_IN_OUT", "LINEAR", "LINEAR");
  assert.equal(secondHalf.outGain, 0);
  assert.ok(secondHalf.inGain > 0);
});

test("dbToLinearGain converts ReplayGain values and clamps safely", () => {
  assert.equal(dbToLinearGain(0), 1);
  assert.ok(Math.abs(dbToLinearGain(-6) - 0.50118) < 0.01);
  assert.equal(dbToLinearGain(100), 2.0);
  assert.equal(dbToLinearGain(-100), 0.05);
});
