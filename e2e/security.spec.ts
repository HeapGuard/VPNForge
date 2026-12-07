import { expect, test } from "@playwright/test";

test("production documents use fresh nonces and restrict browser capabilities", async ({ page, request }) => {
  const first = await page.goto("/");
  expect(first?.ok()).toBe(true);
  const headers = first!.headers();
  const csp = headers["content-security-policy"];
  const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec(csp)?.[1];
  expect(nonce).toBeTruthy();
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("form-action 'self'");
  expect(csp).not.toContain("'unsafe-eval'");
  expect(csp).not.toContain("'unsafe-inline'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["cache-control"]).toContain("no-store");
  const scriptNonces = await page.locator("script[nonce]").evaluateAll(
    (scripts) => scripts.map((script) => (script as HTMLScriptElement).nonce),
  );
  expect(scriptNonces.length).toBeGreaterThan(0);
  expect(scriptNonces.every((value) => value === nonce)).toBe(true);
  const second = await request.get("/");
  expect(second.headers()["content-security-policy"]).not.toContain(`'nonce-${nonce}'`);
});

test("supports keyboard navigation through manual import for an unknown model", async ({ page }) => {
  await page.goto("/?q=Missing+model");
  await expect(page.getByText("На этой странице результатов нет.", { exact: false })).toBeVisible();
  const manufacturer = page.getByLabel("Производитель", { exact: true });
  const model = page.getByLabel("Модель", { exact: true });
  await manufacturer.focus();
  await page.keyboard.type("Vendor");
  await page.keyboard.press("Tab");
  await expect(model).toBeFocused();
  await page.keyboard.type("Unknown");
  const source = page.getByRole("combobox", { name: "Источник VPN-профиля" });
  await source.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  const textBox = page.getByLabel("Текст VPN-профиля");
  await expect(textBox).toBeFocused();
  await page.keyboard.insertText("vless://b3f09d4b-38d5-470c-a2e4-f76af352d3e2@vpn.example.invalid:443?security=tls");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const submit = page.getByRole("button", { name: "Разобрать профиль" });
  await expect(submit).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText("Недостаточно данных");
  await expect(page.getByRole("button", { name: "Скачать профиль" })).toHaveCount(0);
});
