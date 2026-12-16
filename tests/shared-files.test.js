"use strict";

// Files shared with the Pickleball Rules Quiz (see shared-files.json; the
// sync script lives in the quiz repo). The same check runs in both games,
// so a shared file changed on one side only turns the tests red.

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const manifest = JSON.parse(
  fs.readFileSync(path.join(ROOT, "shared-files.json"), "utf8")
);

function sha256(name) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(path.join(ROOT, name)))
    .digest("hex");
}

describe("files shared with the other game", () => {
  test("lists at least one file", () => {
    expect(Object.keys(manifest.files || {}).length).toBeGreaterThan(0);
  });

  for (const [name, hash] of Object.entries(manifest.files || {})) {
    test(`${name} matches the shared copy`, () => {
      expect(
        sha256(name),
        `${name} is shared with the Pickleball Rules Quiz. Change it in the quiz repo (carossst/pickleballgame), then run: npm run shared:sync -- --to <this folder>`
      ).toBe(hash);
    });
  }
});
