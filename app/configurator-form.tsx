"use client";

import { useState, type FormEvent } from "react";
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
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <form
      onSubmit={handleSubmit}
      onInput={() => setSubmitted(false)}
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
        <select id="source" className={fieldClass} required defaultValue="">
          <option value="" disabled>Выберите источник</option>
          <option value="text">Текст или VPN-ссылка</option>
          <option value="file">Локальный файл</option>
        </select>
      </label>
      <p className="text-sm text-slate-300">
        Загрузка профилей и проверка совместимости появятся на следующих этапах.
      </p>
      <button
        type="submit"
        className="rounded-lg bg-teal-300 px-4 py-2.5 font-semibold text-slate-950 hover:bg-teal-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300"
      >
        Показать результат
      </button>
      <div role="status">
        {submitted && (
          <p className="rounded-lg border border-slate-600 px-4 py-3 text-sm text-slate-200">
            Демонстрационный результат. Для проверки понадобятся запись в каталоге и разобранный VPN-профиль.
          </p>
        )}
      </div>
    </form>
  );
}
