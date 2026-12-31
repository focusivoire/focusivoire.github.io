// Saving the CV on iPhone: who gets the share sheet, and what happens when it is closed or missing.
import { test } from "node:test";
import assert from "node:assert";
import { surIphone, partager } from "../scripts/enregistrer.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const fichier = { name: "CV-Awa-KONE.pdf" };
const refus = (name) => ({ canShare: () => true, share: () => Promise.reject(Object.assign(new Error(name), { name })) });

test("iPhone and iPad, not a Mac nor an Android phone", () => {
  assert.ok(surIphone({ userAgent: IPHONE, maxTouchPoints: 5 }));
  assert.ok(surIphone({ userAgent: MAC, maxTouchPoints: 5 })); // iPad
  assert.ok(!surIphone({ userAgent: MAC, maxTouchPoints: 0 }));
  assert.ok(!surIphone({ userAgent: ANDROID, maxTouchPoints: 5 }));
});

test("the file goes alone in the share sheet", async () => {
  let recu;
  assert.strictEqual(await partager({ canShare: () => true, share: async (d) => { recu = d; } }, fichier), "partage");
  assert.deepStrictEqual(recu, { files: [fichier] });
});

test("closed, refused or missing: each has its own answer, none throws", async () => {
  assert.strictEqual(await partager(refus("AbortError"), fichier), "annule");
  assert.strictEqual(await partager(refus("NotAllowedError"), fichier), "impossible");
  assert.strictEqual(await partager({}, fichier), "impossible");
  assert.strictEqual(await partager({ share: () => {}, canShare: () => false }, fichier), "impossible");
});
