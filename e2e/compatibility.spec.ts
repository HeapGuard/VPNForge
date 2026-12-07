import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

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
