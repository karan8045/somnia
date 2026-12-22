import { test, expect } from "@playwright/test";
test("guest to private journal and shared universe", async ({ page }) => {
  const issues: string[] = [];
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 220));
  });
  await page.goto("/");
  await expect(page.getByText("Enter the Dream")).toBeVisible();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: "test-results/entrance.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/phone.png" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByText("Enter the Dream").click();
  await page.locator("[name=name]").fill("test" + Date.now());
  await page.locator("[name=password]").fill("test-only-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await page
    .locator("textarea")
    .fill("A floating library with books in the waves and a red door.");
  await page.getByText("Save dream").click();
  await expect(page.getByText("Dream analysis")).toBeVisible();
  await page.screenshot({ path: "test-results/journal.png" });
  await page.getByText("Replay this dream").click();
  await page.getByText("Variation 2").click();
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByText("Close replay").click();
  await page.goto("/universe");
  await expect(page.getByText("Enter world", { exact: false })).toBeVisible({
    timeout: 30000,
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "test-results/universe.png" });
  await page.getByText("Enter world", { exact: false }).click();
  await expect(page.locator(".guide")).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "test-results/world.png" });
  await page.keyboard.down("w");
  await page.waitForTimeout(950);
  await page.keyboard.up("w");
  await expect(page.locator(".guide small")).not.toHaveText("0.0 / 1.6 / 9.0");
  await page.goto("/settings");
  page.on("dialog", (d) => d.accept());
  await page.getByText("Delete account").click();
  await page.waitForURL("http://127.0.0.1:3000/");
  expect(issues).toEqual([]);
});

test("two anonymous contributors can meet and withdraw", async ({
  browser,
}) => {
  const people = await Promise.all([browser.newPage(), browser.newPage()]);
  const problems: string[] = [];
  for (const [i, page] of people.entries()) {
    page.on("pageerror", (e) => problems.push(e.message));
    await page.goto("/record");
    await page.locator("[name=name]").fill("echo" + i + Date.now());
    await page.locator("[name=password]").fill("test-only-password");
    await page.getByRole("button", { name: "Create account" }).click();
    await page
      .locator("textarea")
      .fill(
        i
          ? "A floating train station above an ocean and a clock."
          : "A floating railway station, ocean, clock and train.",
      );
    await page.getByLabel("Visibility").selectOption("anonymous");
    await page.getByText("Save dream").click();
    await expect(page.getByText("Dream analysis")).toBeVisible();
  }
  const [a, b] = people;
  for (const page of people) {
    await page.goto("/matches");
    await page.getByText("Enter shared world").click({ timeout: 15000 });
    await expect(page.locator(".guide")).toBeVisible({ timeout: 20000 });
  }
  await expect(a.locator(".hud .spread .row button").last()).toHaveText("2", {
    timeout: 15000,
  });
  await a.locator(".hud .spread .row button").last().click();
  await b.locator(".hud .spread .row button").last().click();
  await a
    .getByPlaceholder("Write anonymously…")
    .fill("I remember this station.");
  await a.getByText("Send", { exact: true }).click();
  await expect(b.getByText(/I remember this station/)).toBeVisible();
  await b.locator(".hud .spread .row button").last().click();
  await b.screenshot({ path: "test-results/station.png" });
  await a.goto("/journal");
  await a.locator(".entry").click();
  await a.getByText("Edit dream & sharing").click();
  await a.getByLabel("Visibility").selectOption("private");
  await a.getByText("Save changes").click();
  await expect(a.getByText("Dream analysis")).toBeVisible();
  await b.goto("/matches");
  await expect(b.getByText(/No eligible pair/)).toBeVisible();
  for (const page of people) {
    await page.goto("/settings");
    page.on("dialog", (d) => d.accept());
    await page.getByText("Delete account").click();
    await page.waitForURL("http://127.0.0.1:3000/");
    await page.close();
  }
  expect(problems).toEqual([]);
});
