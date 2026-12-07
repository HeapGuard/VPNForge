import { expect, test } from "@playwright/test";
import { vpnFixtures } from "./catalog-fixture.mjs";

const records = [
  ["AX55", "TP-Link Archer AX55", "V1 · US", "TP-Link stock 1.5.11 Build 20251119", "TP-Link — WireGuard VPN Client"],
  ["AX55 Pro", "TP-Link Archer AX55 Pro", "V1 · US", "TP-Link stock 1.5.1 Build 20260626", "TP-Link — WireGuard VPN Client"],
  ["Beryl AX", "GL.iNet GL-MT3000", "Ревизия неизвестна · Регион неизвестен", "GL.iNet stock 4.9.0", "GL.iNet — VPN Client Profile"],
  ["Flint 2", "GL.iNet GL-MT6000", "Ревизия неизвестна · Регион неизвестен", "GL.iNet stock 4.9.0", "GL.iNet — VPN Client Profile"],
  ["hAP ax2", "MikroTik hAP ax²", "Ревизия неизвестна · Регион неизвестен", "RouterOS 7.25.2", "MikroTik — WireGuard RouterOS"],
] as const;

for (const [alias, model, variant, firmware, source] of records) {
  test(`finds ${model} and shows its documentation with an incomplete verdict`, async ({ page }) => {
    await page.goto(`/?${new URLSearchParams({ q: alias })}`);
    await page.getByRole("link", { name: model, exact: true }).click();
    await page.getByRole("combobox", { name: "Ревизия и регион" }).selectOption({ label: variant });
    await page.getByRole("combobox", { name: "Прошивка", exact: true }).selectOption({ label: firmware });
    await page.getByText("Сведения о VPN-клиентах").click();
    const evidence = page.getByRole("link", { name: source }).first();
    await expect(evidence).toHaveAttribute("href", /^https:\/\//);
    await expect(evidence).toHaveAttribute("rel", "noopener noreferrer");
    await expect(page.getByText("Документация производителя", { exact: false }).first()).toBeVisible();

    await page.getByRole("combobox", { name: "Источник VPN-профиля" }).selectOption("text");
    await page.getByLabel("Текст VPN-профиля").fill(vpnFixtures[0].text);
    await page.getByRole("button", { name: "Разобрать профиль" }).click();
    await expect(page.getByRole("region", { name: "Совместимость" }).getByRole("heading")).toHaveText("Недостаточно данных");
    await expect(page.getByRole("button", { name: "Скачать профиль" })).toHaveCount(0);
  });
}
