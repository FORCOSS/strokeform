import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 910 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("dialog", (d) => d.accept());
  await page.goto(pathToFileURL(process.cwd() + "/dist/playground.html").href);
  await page.waitForTimeout(100);
  await page.screenshot({ path: "dist/desktop.png", fullPage: true });
  const get = (id) => page.locator("#" + id).textContent();
  const click = (id) => page.locator("#" + id).click();
  assert.equal(await get("winner"), "Loop");
  await click("help");
  assert.ok(await page.locator("#guide").isVisible());
  await page.keyboard.press("Escape");
  for (const name of [
    "loop",
    "unwind",
    "rise",
    "fall",
    "arch",
    "cup",
    "trough",
    "bridge",
  ]) {
    await page
      .locator('[value="' + name + '"]')
      .first()
      .click();
    assert.equal((await get("winner")).toLowerCase(), name);
  }
  await page.focus("#replay");
  await page.keyboard.press("Enter");
  await page.focus("#dots");
  await page.keyboard.press("Space");
  assert.ok(await page.isChecked("#dots"));
  await click("replay");
  await page.waitForTimeout(1100);
  await click("clear");
  assert.equal(await get("winner"), "Ready");
  const draw = async (points) => {
    const b = await page.locator("canvas").boundingBox();
    const [a, ...rest] = points;
    const move = ([x, y]) =>
      page.mouse.move(b.x + 60 + x, b.y + 48 + y, { steps: 10 });
    await move(a);
    await page.mouse.down();
    for (const p of rest) await move(p);
    await page.mouse.up();
  };
  await draw([
    [0, 200],
    [100, 200],
    [100, 0],
    [200, 0],
  ]);
  assert.equal(await get("winner"), "Rise");
  await draw([
    [0, 0],
    [200, 200],
  ]);
  assert.equal(await get("winner"), "Unknown");
  await draw([
    [0, 80],
    [140, 80],
    [140, 0],
    [200, 0],
  ]);
  assert.equal(await get("winner"), "Unknown");
  await click("teach");
  assert.equal(await page.locator("#newClass").isVisible(), false);
  await page.selectOption("#class", "rise");
  await page.locator("button[value=add]").click();
  await page.waitForFunction(
    () => document.querySelector("#winner").textContent === "Rise",
  );
  assert.match(await get("summary"), /73 examples/);
  assert.equal(await page.locator("#undoTeach").isDisabled(), false);

  // Undo teaching an example restores previous state
  await click("undoTeach");
  await page.waitForFunction(
    () => document.querySelector("#winner").textContent === "Unknown",
  );
  assert.match(await get("summary"), /72 examples/);
  assert.equal(await page.locator("#undoTeach").isDisabled(), true);
  assert.equal(await page.locator("#reset").isDisabled(), true);

  // Draw a distinct stroke and create a new gesture class
  const spiral = [
    [0, 0],
    [180, 0],
    [180, 180],
    [40, 180],
    [40, 60],
    [120, 60],
  ];
  await draw(spiral);
  assert.equal(await get("winner"), "Unknown");
  await click("teach");
  await page.selectOption("#class", "__new__");
  assert.equal(await page.locator("#newClass").isVisible(), true);
  await page.fill("#newClass", "Bad_Name");
  assert.equal(await page.locator("button[value=add]").isDisabled(), true);
  assert.equal(await page.locator("#newClass").getAttribute("aria-invalid"), "true");
  await page.fill("#newClass", "rise");
  assert.equal(await page.locator("button[value=add]").isDisabled(), true);
  await page.fill("#newClass", "spiral");
  assert.equal(await page.locator("button[value=add]").isDisabled(), false);
  assert.equal(await page.locator("#newClass").getAttribute("aria-invalid"), "false");
  await page.locator("button[value=add]").click();
  await page.waitForFunction(
    () => document.querySelector("#winner").textContent === "Spiral",
  );
  assert.match(await get("summary"), /9 classes · 73 examples/);
  assert.equal(
    await page.locator('#library button[value="spiral"]').getAttribute("aria-pressed"),
    "true",
  );

  // Undo creating a class removes its card and reverts class count
  await click("undoTeach");
  await page.waitForFunction(
    () => document.querySelector("#winner").textContent === "Unknown",
  );
  assert.equal(await page.locator('#library button[value="spiral"]').count(), 0);
  assert.match(await get("summary"), /8 classes · 72 examples/);

  // Re-teach the personal step to test export, reset, import and beforeunload on reload
  await draw([
    [0, 80],
    [140, 80],
    [140, 0],
    [200, 0],
  ]);
  assert.equal(await get("winner"), "Unknown");
  await click("teach");
  await page.selectOption("#class", "rise");
  await page.locator("button[value=add]").click();
  await page.waitForFunction(
    () => document.querySelector("#winner").textContent === "Rise",
  );
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    click("export"),
  ]);
  await click("reset");
  assert.match(await get("summary"), /72 examples/);
  await page.setInputFiles("#file", await download.path());
  await page.waitForFunction(() =>
    document.querySelector("#summary").textContent.includes("73 examples"),
  );
  await page.setInputFiles("#file", {
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await page.waitForFunction(() =>
    document.querySelector("#message").textContent.includes("Cannot"),
  );
  let sawBeforeUnload = false;
  page.once("dialog", (d) => {
    if (d.type() === "beforeunload") sawBeforeUnload = true;
  });
  await page.reload();
  assert.equal(sawBeforeUnload, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  await page.screenshot({ path: "dist/mobile.png", fullPage: true });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await draw(spiral);
  await click("teach");
  await page.selectOption("#class", "__new__");
  await page.fill("#newClass", "spiral");
  await page.locator("button[value=add]").click();
  await page.waitForFunction(
    () => document.querySelector("#winner").textContent === "Spiral",
  );
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await click("undoTeach");
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await draw([
    [0, 200],
    [100, 200],
    [100, 0],
    [200, 0],
  ]);
  assert.equal(await get("winner"), "Rise");
  const touch = await browser.newPage({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  touch.on("pageerror", (e) => errors.push(e.message));
  await touch.goto(page.url());
  const box = await touch.locator("canvas").boundingBox();
  const session = await touch.context().newCDPSession(touch);
  for (const [i, [x, y]] of [
    [50, 200],
    [130, 200],
    [130, 40],
    [210, 40],
  ].entries()) {
    await session.send("Input.dispatchTouchEvent", {
      type: i === 0 ? "touchStart" : "touchMove",
      touchPoints: [{ x: box.x + x, y: box.y + y }],
    });
  }
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await touch.waitForFunction(
    () => document.querySelector("#winner").textContent === "Rise",
  );
  assert.deepEqual(errors, []);
  console.log("Playground OK");
} finally {
  await browser.close();
}
