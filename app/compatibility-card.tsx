import { useState } from "react";
import type { CapabilityClaim, Firmware } from "../lib/catalog/types";
import { safeSourceUrl, type Compatibility, type RoutingMode } from "../lib/vpn/compatibility.mts";
import type { VpnProfile } from "../lib/vpn/types.mts";

const statuses = {
  confirmed: "Подтверждено",
  unsupported: "Не поддерживается",
  unknown: "Недостаточно данных",
};

const reasons = {
  device: "Для вывода нужны сведения о точной модели, аппаратной ревизии и регионе.",
  firmware: "Уточните семейство и версию установленной прошивки.",
  profile: "Проверьте замечания к параметрам VPN-профиля.",
  method: "Для этой прошивки пока нет подтверждённого способа настройки.",
};

const methods = {
  "native-file": "Импорт во встроенный клиент",
  "native-manual": "Ручная настройка встроенного клиента",
  "package-file": "Импорт в дополнительный пакет",
  "package-manual": "Ручная настройка дополнительного пакета",
};

const claimStatuses = { supported: "Поддерживается", unsupported: "Не поддерживается", unknown: "Нет данных" };

const evidence = {
  manufacturer: "Документация производителя",
  community: "Отчёт сообщества",
  hardware_test: "Проверка на оборудовании",
};

const featureLabels: Record<string, string> = {
  setup: "Способ настройки",
  client: "VPN-клиент",
  "routing-profile": "Маршрутизация из профиля",
  "routing-full-tunnel": "Весь трафик через VPN",
  "routing-split-tunnel": "Раздельная маршрутизация",
  "multi-peer": "Несколько пиров",
  "multi-remote": "Несколько серверов",
};

const protocolNames = { vless: "VLESS", wireguard: "WireGuard", openvpn: "OpenVPN" };
const fileNames = { vless: "profile.txt", wireguard: "profile.conf", openvpn: "profile.ovpn" };

function distinctSources(claims: CapabilityClaim[]) {
  const sources = new Map<string, CapabilityClaim>();
  for (const claim of claims) {
    const key = JSON.stringify([claim.sourceUrl, claim.evidence, claim.checkedOn, claim.status]);
    sources.set(key, claim);
  }
  return [...sources.values()];
}

function Sources({ claims }: { claims: CapabilityClaim[] }) {
  const sources = distinctSources(claims);
  if (!sources.length) return null;
  return (
    <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-300">
      {sources.map((claim, index) => {
        const url = safeSourceUrl(claim.sourceUrl);
        return (
          <li key={index}>
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer"
                className="text-teal-300 underline underline-offset-4">
                {claim.sourceTitle}
              </a>
            ) : claim.sourceTitle}
            {" · "}{evidence[claim.evidence]}{" · "}{claim.checkedOn}{" · "}{claimStatuses[claim.status]}
          </li>
        );
      })}
    </ul>
  );
}

export function CatalogClientDocumentation({ firmware }: { firmware: Firmware }) {
  const clients = Object.entries(protocolNames).flatMap(([protocol, name]) => {
    const claims = firmware.claims.filter((claim) => claim.protocol === protocol && claim.feature === "client");
    return claims.length > 0 ? [{ name, claims }] : [];
  });
  if (!clients.length) return null;

  return (
    <details className="rounded-lg border border-slate-600 px-4 py-3 text-sm sm:col-span-2">
      <summary className="cursor-pointer">Сведения о VPN-клиентах</summary>
      <ul className="mt-2 space-y-3">
        {clients.map(({ name, claims }) => (
          <li key={name}>
            <p className="font-medium">{name}</p>
            <Sources claims={claims} />
          </li>
        ))}
      </ul>
    </details>
  );
}

function downloadProfile(profile: VpnProfile, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileNames[profile.protocol];
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function manualParameters(profile: VpnProfile, text: string) {
  if (profile.protocol !== "vless") return text;
  const { host, port } = profile.endpoint;
  const rows = [
    ["Сервер", host], ["Порт", String(port)], ["ID", profile.id],
    ["Транспорт", profile.transport], ["Защита", profile.security],
    ...profile.options.filter(([name]) => name !== "type" && name !== "security"),
  ];
  return rows.map(([name, value]) => `${name} = ${value}`).join("\n");
}

export function CompatibilityCard({ report, profile, routing, text }: {
  report: Compatibility;
  profile: VpnProfile;
  routing: RoutingMode;
  text: string;
}) {
  const [revealed, setRevealed] = useState(false);
  const method = report.setup?.method;
  const fileImport = method?.endsWith("-file");
  const isOriginalRouting = routing === "profile";
  const findings = report.status === "confirmed" ? report.findings : report.findings.filter(
    ({ status }) => status !== "confirmed",
  );

  return (
    <section aria-label="Совместимость" className="mt-4 space-y-2 border-t border-slate-600 pt-4">
      <h2 className="font-semibold">{statuses[report.status]}</h2>
      {report.reason && <p>{reasons[report.reason]}</p>}
      {findings.length > 0 && (
        <details>
          <summary className="cursor-pointer">Проверенные возможности и источники</summary>
          <ul className="mt-2 list-disc space-y-2 pl-5">
            {findings.map(({ feature, status, sources }) => (
              <li key={feature}>
                {Object.hasOwn(featureLabels, feature) ? featureLabels[feature] : feature} · {statuses[status]}
                <Sources claims={sources} />
              </li>
            ))}
          </ul>
        </details>
      )}
      {method ? (
        <>
          <p>{methods[method]}.</p>
          <p>Откройте настройки VPN-клиента и следуйте документации для выбранной прошивки.</p>
          {!isOriginalRouting && <p>Примените выбранный режим маршрутизации в настройках роутера.</p>}
          {fileImport && isOriginalRouting && (
            <button type="button" className="rounded-lg border border-slate-500 px-3 py-2"
              onClick={() => downloadProfile(profile, text)}>
              Скачать профиль
            </button>
          )}
          {(!fileImport || !isOriginalRouting) && (
            <>
              <button type="button" className="rounded-lg border border-slate-500 px-3 py-2"
                onClick={() => setRevealed(!revealed)}>
                {revealed ? "Скрыть параметры" : "Показать параметры"}
              </button>
              {revealed && (
                <textarea aria-label="Параметры профиля" value={manualParameters(profile, text)}
                  className="block w-full rounded-lg border border-slate-500 p-2" rows={8} readOnly />
              )}
            </>
          )}
        </>
      ) : (
        <>
          <p>Если встроенный VPN-клиент не подходит, проверьте возможность подключения через внешний шлюз.</p>
          {!!report.otherProtocols?.length && (
            <p>
              У этой прошивки подтверждён клиент {report.otherProtocols.map((protocol) => protocolNames[protocol]).join(", ")}.
              Можно запросить у провайдера профиль для одного из этих протоколов и затем проверить его параметры.
            </p>
          )}
          {report.alternative && (
            <div className="space-y-1">
              <p>Для этой ревизии в каталоге есть совместимый вариант {report.alternative.firmware.family} {report.alternative.firmware.version}.</p>
              <p>Способ настройки — {methods[report.alternative.setup.method].toLowerCase()}. Перед сменой прошивки проверьте инструкцию и возможность восстановления.</p>
              <Sources claims={report.alternative.setup.findings.flatMap(({ sources }) => sources)} />
            </div>
          )}
        </>
      )}
    </section>
  );
}
