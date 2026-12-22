import type { Page } from "@playwright/test";

import { expect, test } from "./helpers";

// The playground's first page: a node editor whose graph is compiled to
// shaders. Real gestures on real wires, since that is what the page is for.

const node = (page: Page, title: string) =>
  page.locator(".solid-flow__node", { has: page.locator("h2", { hasText: title }) });
const wires = (page: Page) => page.locator(".solid-flow__edge");
const number = (page: Page, name: string) =>
  page.locator(".numbers div", { has: page.locator(`dt:text-is("${name}")`) }).locator("dd");
const middle = async (target: ReturnType<Page["locator"]>) => {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const drag = async (page: Page, from: { x: number; y: number }, to: { x: number; y: number }) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 5 });
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
};
/** How far apart the lightest and the darkest pixel of a node's preview are: 0 for a blank one. */
const contrast = (page: Page, title: string) =>
  node(page, title)
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
      let [low, high] = [255, 0];
      for (let i = 0; i < data.length; i += 4) {
        low = Math.min(low, data[i]!);
        high = Math.max(high, data[i]!);
      }
      return high - low;
    });

const open = async (page: Page, picture = "Print") => {
  await page.goto("/");
  await page.getByRole("button", { name: picture, exact: true }).click();
  await expect(node(page, "Screen")).toHaveCount(1);
  await expect(node(page, "Halftone")).toBeVisible();
  // The viewport glides to the new graph.
  await page.waitForTimeout(900);
};

test("a node shows what is wired to it, and nothing once its wire is pulled out", async ({
  page,
}) => {
  await open(page);
  await expect.poll(() => contrast(page, "Screen"), { timeout: 15_000 }).toBeGreaterThan(80);

  const end = await middle(node(page, "Screen").locator(".solid-flow__handle"));
  await drag(page, end, { x: end.x - 20, y: end.y + 230 });

  await expect(wires(page)).toHaveCount(4);
  await expect.poll(() => contrast(page, "Screen"), { timeout: 15_000 }).toBe(0);
  await expect(number(page, "node re-renders")).toHaveText("0");
});

test("a wire goes from an output to an input, and takes the place of the one there", async ({
  page,
}) => {
  await open(page);
  const out = await middle(node(page, "Clouds").locator(".solid-flow__handle.source"));
  const input = await middle(node(page, "Halftone").locator(".solid-flow__handle.target"));
  await drag(page, out, input);

  await expect(wires(page)).toHaveCount(5);
  await expect(
    page.locator('.solid-flow__edge[data-id*="clouds>"][data-id$="halftone/in"]'),
  ).toHaveCount(1);
});

test("a wire that would close a circle is refused", async ({ page }) => {
  await open(page);
  const out = await middle(node(page, "Halftone").locator(".solid-flow__handle.source"));
  const input = await middle(node(page, "Warp").locator(".solid-flow__handle.target").first());
  await drag(page, out, input);

  await expect(wires(page)).toHaveCount(5);
  await expect(
    page.locator('.solid-flow__edge[data-id*="halftone>"][data-id$="warp/in"]'),
  ).toHaveCount(0);
});

test("a wire let go over nothing offers nodes to put at its end", async ({ page }) => {
  await open(page);
  const out = await middle(node(page, "Rings").locator(".solid-flow__handle.source"));
  await drag(page, out, { x: 760, y: 700 });
  await page.getByRole("menuitem", { name: "Mosaic" }).click();

  await expect(node(page, "Mosaic")).toHaveCount(1);
  await expect(wires(page)).toHaveCount(6);
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("a deleted node stays away when the graph changes next", async ({ page }) => {
  await open(page);
  await node(page, "Clouds").locator("h2").click();
  await page.keyboard.press("Delete");
  await expect(node(page, "Clouds")).toHaveCount(0);

  await page.locator(".shelf").getByRole("button", { name: "Mosaic" }).click();
  await expect(node(page, "Mosaic")).toHaveCount(1);
  await expect(node(page, "Clouds")).toHaveCount(0);
  await expect(number(page, "nodes")).toHaveText("6");
  await expect(number(page, "wires")).toHaveText("4");
});

test("a node dropped on a wire goes into it", async ({ page }) => {
  await open(page);
  const from = await middle(node(page, "Palette").locator(".solid-flow__handle.source"));
  const to = await middle(node(page, "Halftone").locator(".solid-flow__handle.target"));
  await page.getByRole("button", { name: "Swirl", exact: true }).dragTo(page.locator(".home"), {
    targetPosition: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
  });

  await expect(node(page, "Swirl")).toHaveCount(1);
  await expect(wires(page)).toHaveCount(6);
  await expect(page.locator('.solid-flow__edge[data-id*="palette>new"]')).toHaveCount(1);
  await expect(
    page.locator('.solid-flow__edge[data-id^="new"][data-id$="halftone/in"]'),
  ).toHaveCount(1);
});

test("a graph fits in a link, settings included", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page);
  await node(page, "Rings").getByRole("slider", { name: "Count" }).fill("12.5");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  await page.goto("about:blank");
  await page.goto(link);
  await expect(page.locator(".solid-flow__node")).toHaveCount(6);
  await expect(wires(page)).toHaveCount(5);
  await expect(node(page, "Rings").getByRole("slider", { name: "Count" })).toHaveValue("12.5");
});

test("a link with nonsense in it opens the page all the same", async ({ page }) => {
  const nonsense = [
    [["clouds", 0, 0, "x", 1e9], ["nothing", 0, 0], ["screen", 300, 0], 7],
    [[0, 2, "in"], [2, 0, "in"], [0, 9, "in"], [0, 2, "out"], null],
  ];
  await page.goto(`/#picture=${encodeURIComponent(btoa(JSON.stringify(nonsense)))}`);

  await expect(page.locator(".solid-flow__node")).toHaveCount(2);
  await expect(wires(page)).toHaveCount(1);
  // Out of bounds is brought back in, and what is no number gets the default.
  await expect(node(page, "Clouds").getByRole("slider", { name: "Speed" })).toHaveValue("2");
  await expect(node(page, "Clouds").getByRole("slider", { name: "Scale" })).toHaveValue("2.4");
});
