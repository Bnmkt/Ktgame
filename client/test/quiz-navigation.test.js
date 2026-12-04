import assert from "node:assert/strict";
import test from "node:test";
import { appPath, readRoute } from "../src/navigation/routes.js";
import { pageMetadata } from "../src/seo/metadata.js";

test("Quiz and universe routes support direct access and deployment prefixes without indexation", () => {
  for (const base of ["/", "/ktga/"]) for (const [view, segment] of [["universes", "univers"], ["quiz", "quiz"], ["quiz-admin", "quiz/administration"]]) {
    const pathname = appPath(view, "", base);
    assert.equal(pathname, `${base}${segment}`);
    assert.deepEqual(readRoute({ pathname, search: "" }, base), { view });
    const metadata = pageMetadata({ pathname, basePath: base === "/" ? "" : "/ktga" });
    assert.equal(metadata.status, 200); assert.equal(metadata.view, view); assert.equal(metadata.indexable, false);
    assert.equal(pageMetadata({ pathname: `${pathname}/`, basePath: base === "/" ? "" : "/ktga" }).status, 200);
  }
  assert.deepEqual(readRoute({ pathname: "/quiz/administration/unknown", search: "" }), { view: "not-found" });
  assert.equal(pageMetadata({ pathname: "/quiz/administration/unknown" }).status, 404);
  assert.deepEqual(readRoute({ pathname: "/", search: "?room=abc123" }), { view: "room", id: "ABC123" });
});
