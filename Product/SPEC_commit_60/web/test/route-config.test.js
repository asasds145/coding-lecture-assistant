import test from "node:test";
import assert from "node:assert/strict";

import { studentRouteConfig } from "../src/route-config.js";

test("session server path and query URL forms both resolve", () => {
  assert.deepEqual(studentRouteConfig("http://localhost:3000/session/class-7?code=4321"), {
    sessionId: "class-7",
    code: "4321",
  });
  assert.deepEqual(studentRouteConfig("http://localhost:3000/?sessionId=query-class&accessCode=a"), {
    sessionId: "query-class",
    code: "a",
  });
});
