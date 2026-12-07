import { expect, test } from "@playwright/test";

test("VPN import stays in the browser and can be cleared", async ({ page }) => {
  const profileId = "b3f09d4b-38d5-470c-a2e4-f76af352d3e2";
  const requests: string[] = [];
  page.on("request", (request) => requests.push(`${request.url()} ${request.postData() ?? ""}`));

  await page.goto("/");
  await page.getByLabel("Производитель", { exact: true }).fill("Vendor");
  await page.getByLabel("Модель", { exact: true }).fill("Model");
  await page.getByLabel("Источник VPN-профиля").selectOption("text");
  await page.getByLabel("Текст VPN-профиля").fill(
    `vless://${profileId}@vpn.example.invalid:443?security=tls`,
  );
  await page.getByRole("button", { name: "Разобрать профиль" }).click();
  await expect(page.getByRole("status")).toContainText("Распознан профиль VLESS.");
  await expect(page.getByRole("status")).not.toContainText(profileId);
  expect(requests.join("\n")).not.toContain(profileId);
  expect(requests.join("\n")).not.toContain("vpn.example.invalid");
  expect(page.url()).not.toContain(profileId);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(profileId);
  await page.getByRole("button", { name: "Очистить профиль" }).click();
  await expect(page.getByLabel("Текст VPN-профиля")).toHaveValue("");
  await expect(page.getByRole("status")).toBeEmpty();
});

test("imports a local file and surfaces external dependencies without file paths", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Производитель", { exact: true }).fill("Vendor");
  await page.getByLabel("Модель", { exact: true }).fill("Model");
  await page.getByLabel("Источник VPN-профиля").selectOption("file");
  await page.getByLabel("Файл VPN-профиля").setInputFiles({
    name: "profile.ovpn",
    mimeType: "text/plain",
    buffer: Buffer.from("client\nremote vpn.example.invalid 1194\nremote-cert-tls server\nkey /private/sensitive-key"),
  });
  await page.getByRole("button", { name: "Разобрать профиль" }).click();
  await expect(page.getByRole("status")).toContainText("Экспорт заблокирован");
  await expect(page.getByRole("status")).toContainText("Профиль ссылается на внешний файл");
  await expect(page.getByRole("status")).not.toContainText("sensitive-key");
});
