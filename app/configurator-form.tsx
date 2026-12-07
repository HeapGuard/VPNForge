"use client";

import { useState, type FormEvent } from "react";

const fieldClass =
  "mt-2 block w-full rounded-lg border border-slate-600 bg-[#10191c] px-3 py-2.5 text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300";

const deviceFields = [
  { id: "manufacturer", label: "Производитель", required: true },
  { id: "model", label: "Модель", required: true },
  { id: "revision", label: "Аппаратная ревизия", required: false },
  { id: "firmware", label: "Версия прошивки", required: false },
] as const;

export function ConfiguratorForm() {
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
