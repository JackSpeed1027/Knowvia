import assert from "node:assert/strict";
import { test } from "node:test";
import { cursorFilterHash, detailReturnHref, resourceDetailHash, tagFilterHash, workspaceSection } from "../src/services/workspaceNavigation.ts";

test("resource, question and topic deep links retain their primary navigation section", () => {
  assert.equal(workspaceSection("resource/r1"), "resources");
  assert.equal(workspaceSection("source/r1/v1/2"), "resources");
  assert.equal(workspaceSection("question/r1/q1"), "resources");
  assert.equal(workspaceSection("topic/f1"), "folders");
  assert.equal(workspaceSection("topic-source/f1/r1/v1/2"), "folders");
  assert.equal(workspaceSection("notes/n1"), "notes");
  assert.equal(workspaceSection("unknown"), "home");
});

test("tag filters replace stale query state and remain readable after navigation", () => {
  assert.equal(tagFilterHash("resources?tag=old", "new tag"), "resources?tag=new%20tag");
  assert.equal(tagFilterHash("inbox?tag=old", ""), "inbox");
  const hash = tagFilterHash("folders/f1?tag=old", "t1");
  assert.equal(new URLSearchParams(hash.split("?")[1]).get("tag"), "t1");
});

test("cursor links preserve tag context and can return to the first page", () => {
  assert.equal(cursorFilterHash("resources?tag=t1", "c2"), "resources?tag=t1&cursor=c2");
  assert.equal(cursorFilterHash("resources?tag=t1&cursor=c2"), "resources?tag=t1");
  assert.equal(cursorFilterHash("inbox?cursor=c2"), "inbox");
});

test("resource detail links preserve the exact list hash for return navigation", () => {
  const hash = resourceDetailHash("r1", "#/inbox?tag=t1");
  const params = new URLSearchParams(hash.split("?")[1]);
  assert.equal(params.get("from"), "#/inbox?tag=t1");
});

test("detail return normalizes hash forms and rejects non-hash targets", () => {
  assert.equal(detailReturnHref("#resources?cursor=c2&tag=t1"), "#/resources?cursor=c2&tag=t1");
  assert.equal(detailReturnHref("#/inbox?tag=t1"), "#/inbox?tag=t1");
  assert.equal(detailReturnHref("https://example.com"), "#/resources");
  assert.equal(detailReturnHref(null), "#/resources");
});
