import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { vpnFixtures } from "./catalog-fixture.mjs";

test("downloads the original profile only for a confirmed firmware and routing mode", async ({ page }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL && !process.env.PLAYWRIGHT_FIXTURE_CATALOG),
    "This test needs the isolated catalog fixture.");
  const text = "vless://b3f09d4b-38d5-470c-a2e4-f76af352d3e2@vpn.example.invalid:443?security=tls";
  const requests: string[] = [];
  page.on("request", (request) => requests.push(`${request.url()} ${request.postData() ?? ""}`));

  await page.goto("/");
  await page.getByLabel("Производитель, модель или псевдоним").fill("Test Model");
  await page.getByRole("button", { name: "Найти" }).click();
  await page.getByRole("link", { name: "Test Vendor Test Model" }).click();
  await page.getByLabel("Ревизия и регион").selectOption({ label: "A1 · EU" });
  await page.getByRole("combobox", { name: "Прошивка", exact: true }).selectOption({ label: "Test Firmware 1.0" });
  await page.getByLabel("Источник VPN-профиля").selectOption("text");
  await page.getByLabel("Текст VPN-профиля").fill(text);
  await page.getByRole("button", { name: "Разобрать профиль" }).click();
  const result = page.getByRole("region", { name: "Совместимость" });
  await expect(result.getByRole("heading")).toHaveText("Подтверждено");

  await result.getByText("Проверенные возможности и источники").click();
  await expect(result.getByRole("link", { name: "Test source" }).first()).toHaveAttribute("href", "https://example.invalid/fixture");
  const downloading = page.waitForEvent("download");
  await result.getByRole("button", { name: "Скачать профиль" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("profile.txt");
  expect(await readFile(await download.path(), "utf8")).toBe(text);

  await page.getByLabel("Режим маршрутизации").selectOption("split-tunnel");
  await expect(result.getByRole("heading")).toHaveText("Недостаточно данных");
  await expect(result.getByRole("button", { name: "Скачать профиль" })).toHaveCount(0);
  expect(requests.join("\n")).not.toContain("vpn.example.invalid");
});

for (const fixture of vpnFixtures) {
  test(`imports and downloads a confirmed ${fixture.protocol} profile from the batch catalog`, async ({ page }) => {
    await page.goto("/?q=Shared+Alias");
    await expect(page.getByRole("link", { name: /Fixture Network .* Fixture Gateway/ })).toHaveCount(2);
    await page.getByRole("link", { name: `${fixture.vendor} ${fixture.model}` }).click();
    await page.getByRole("combobox", { name: "Ревизия и регион" }).selectOption({ label: `${fixture.revision} · ${fixture.region}` });
    await page.getByRole("combobox", { name: "Прошивка", exact: true }).selectOption({ label: `${fixture.family} ${fixture.version}` });
    await page.getByRole("combobox", { name: "Источник VPN-профиля" }).selectOption("file");
    await page.getByLabel("Файл VPN-профиля").setInputFiles({
      name: fixture.fileName, mimeType: "text/plain", buffer: Buffer.from(fixture.text),
    });
    await page.getByRole("button", { name: "Разобрать профиль" }).click();
    const card = page.getByRole("region", { name: "Совместимость" });
    await expect(card.getByRole("heading")).toHaveText("Подтверждено");
    const downloading = page.waitForEvent("download");
    await card.getByRole("button", { name: "Скачать профиль" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe(fixture.fileName);
    expect(await readFile(await download.path(), "utf8")).toBe(fixture.text);
  });
}
