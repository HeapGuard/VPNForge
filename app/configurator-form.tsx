"use client";

import { useRef, useState, type FormEvent } from "react";
import { maxProfileBytes, parseProfile } from "../lib/vpn/parse-profile.mts";
import { ProfileImportResult, type ImportResult } from "./profile-import-result";
import { checkCompatibility, routingModes, type RoutingMode } from "../lib/vpn/compatibility.mts";
import { CatalogClientDocumentation, CompatibilityCard } from "./compatibility-card";
import type { RouterDetails } from "../lib/catalog/types";

const fieldClass =
  "mt-2 block w-full rounded-lg border border-slate-600 bg-[#10191c] px-3 py-2.5 text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300";

const deviceFields = [
  { id: "manufacturer", label: "Производитель", required: true },
  { id: "model", label: "Модель", required: true },
  { id: "region", label: "Регион", required: false },
  { id: "revision", label: "Аппаратная ревизия", required: false },
  { id: "firmware", label: "Версия прошивки", required: false },
] as const;

export function ConfiguratorForm({ router }: { router: RouterDetails | null }) {
  const [variantId, setVariantId] = useState("");
  const [firmwareId, setFirmwareId] = useState("");
  const variant = router?.variants.find((entry) => entry.id === variantId);
  const selectedFirmware = variant?.firmwares.find(({ id }) => id === firmwareId);
  const [source, setSource] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [reading, setReading] = useState(false);
  const textInput = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const attempt = useRef(0);
  const [routing, setRouting] = useState<RoutingMode>("profile");
  const [profileText, setProfileText] = useState("");
  const compatibility = result?.ok
    ? checkCompatibility(variant, firmwareId, result.profile, routing, result.canExport)
    : null;

  function clearResult() {
    attempt.current += 1;
    setReading(false);
    setResult(null);
    setProfileText("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const currentAttempt = ++attempt.current;
    setResult(null);
    setProfileText("");
    const file = source === "file" ? fileInput.current?.files?.[0] : undefined;
    if (!file) {
      const text = source === "text" ? textInput.current?.value ?? "" : "";
      const parsed = parseProfile(text);
      if (parsed.ok && parsed.canExport) setProfileText(text);
      setResult(parsed);
      return;
    }
    if (file.size > maxProfileBytes) {
      setResult({ ok: false, code: "too-large" });
      return;
    }

    setReading(true);
    let parsed: ImportResult;
    let contents = "";
    try {
      const buffer = await file.arrayBuffer();
      contents = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      parsed = parseProfile(contents);
    } catch {
      parsed = { ok: false, code: "unreadable-file" };
    }
    if (currentAttempt === attempt.current) {
      setReading(false);
      if (parsed.ok && parsed.canExport) setProfileText(contents);
      setResult(parsed);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      onInput={(event) => {
        if (!(event.target instanceof HTMLSelectElement && event.target.id === "routing")) clearResult();
      }}
      className="space-y-6 rounded-2xl border border-slate-700 bg-[#172326] p-5 sm:p-7"
    >
      <fieldset>
        <legend className="mb-4 text-xl font-semibold">Роутер</legend>
        {router ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="sm:col-span-2">{router.manufacturer} {router.model}</p>
            <label htmlFor="variant" className="text-sm font-medium">
              Ревизия и регион
              <select id="variant" className={fieldClass} value={variantId}
                onChange={(event) => {
                  setVariantId(event.target.value);
                  setFirmwareId("");
                }}>
                <option value="">Не знаю / нет в списке</option>
                {router.variants.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.revision ?? "Ревизия неизвестна"} · {entry.region ?? "Регион неизвестен"}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="catalog-firmware" className="text-sm font-medium">
              Прошивка
              <select id="catalog-firmware" className={fieldClass} value={firmwareId}
                disabled={!variant?.firmwares.length}
                onChange={(event) => setFirmwareId(event.target.value)}>
                <option value="">Не знаю / нет в списке</option>
                {variant?.firmwares.map((firmware) => (
                  <option key={firmware.id} value={firmware.id}>
                    {firmware.family} {firmware.version}
                  </option>
                ))}
              </select>
            </label>
            {selectedFirmware && <CatalogClientDocumentation firmware={selectedFirmware} />}
            {!firmwareId && (
              <p className="text-sm text-slate-300 sm:col-span-2">
                Уточните ревизию, регион и версию прошивки на наклейке или в панели роутера.
              </p>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {deviceFields.map(({ id, label, required }) => (
              <label key={id} htmlFor={id} className="text-sm font-medium">
                {label}
                <input
                  id={id}
                  className={fieldClass}
                  required={required}
                  pattern={required ? ".*\\S.*" : undefined}
                  maxLength={120}
                  autoComplete="off"
                />
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <label htmlFor="source" className="block text-sm font-medium">
        Источник VPN-профиля
        <select id="source" className={fieldClass} required value={source}
          onChange={(event) => {
            clearResult();
            setSource(event.target.value);
          }}>
          <option value="" disabled>Выберите источник</option>
          <option value="text">Текст или VPN-ссылка</option>
          <option value="file">Локальный файл</option>
        </select>
      </label>
      {source === "text" && (
        <label htmlFor="profile-text" className="block text-sm font-medium">
          Текст VPN-профиля
          <textarea id="profile-text" ref={textInput} className={fieldClass} rows={5}
            maxLength={maxProfileBytes} required spellCheck={false} autoComplete="off"
            autoCapitalize="none" />
        </label>
      )}
      {source === "file" && (
        <label htmlFor="profile-file" className="block text-sm font-medium">
          Файл VPN-профиля
          <input id="profile-file" ref={fileInput} className={fieldClass} type="file"
            accept=".conf,.ovpn,.txt" required />
        </label>
      )}
      <label htmlFor="routing" className="block text-sm font-medium">
        Режим маршрутизации
        <select id="routing" className={fieldClass} value={routing}
          onChange={(event) => {
            const next = routingModes.find((mode) => mode === event.target.value);
            if (next) setRouting(next);
          }}>
          <option value="profile">Из профиля</option>
          <option value="full-tunnel">Весь трафик через VPN</option>
          <option value="split-tunnel">Раздельная маршрутизация</option>
        </select>
      </label>
      <p className="text-sm text-slate-300">Профиль обрабатывается в этой вкладке.</p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={reading}
          className="rounded-lg bg-teal-300 px-4 py-2.5 font-semibold text-slate-950 hover:bg-teal-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300 disabled:opacity-50">
          Разобрать профиль
        </button>
        {source && (
          <button type="button" className="rounded-lg border border-slate-600 px-4 py-2.5"
            onClick={() => {
              clearResult();
              if (textInput.current) textInput.current.value = "";
              if (fileInput.current) fileInput.current.value = "";
            }}>
            Очистить профиль
          </button>
        )}
      </div>
      <div role="status" aria-live="polite">
        {reading && <p>Читаем файл…</p>}
        {result && (
          <div className="rounded-lg border border-slate-600 px-4 py-3 text-sm text-slate-200">
            <ProfileImportResult result={result} />
            {result.ok && compatibility && (
              <CompatibilityCard key={routing} report={compatibility} profile={result.profile}
                routing={routing} text={profileText} />
            )}
          </div>
        )}
      </div>
    </form>
  );
}
