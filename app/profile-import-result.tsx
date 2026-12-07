import type { ProfileIssueCode, ProfileParseResult } from "../lib/vpn/types.mts";

const issues = {
  "unknown-option": "Неизвестный параметр",
  "duplicate-option": "Повторяющийся параметр",
  "unsupported-transport": "Транспорт пока не поддерживается",
  "unsupported-security": "Режим защиты пока не поддерживается",
  "unsafe-option": "Параметр требует проверки безопасности",
  "external-file": "Профиль ссылается на внешний файл",
  "unsupported-block": "Вложенный блок пока не поддерживается",
  "unsupported-authentication": "Формат идентификатора пока не поддерживается",
} satisfies Record<ProfileIssueCode, string>;

const errors = {
  empty: "Добавьте VPN-профиль.",
  "too-large": "Профиль должен занимать не более 256 КиБ.",
  "unsupported-format": "Формат не распознан. Поддерживаются одиночная ссылка VLESS, WireGuard и OpenVPN.",
  "invalid-profile": "Проверьте синтаксис и обязательные параметры профиля.",
  "unreadable-file": "Не удалось прочитать файл как текст UTF-8.",
};

export type ImportResult = ProfileParseResult | { ok: false; code: "unreadable-file"; line?: never };

export function ProfileImportResult({ result }: { result: ImportResult }) {
  if (!result.ok) {
    return <p>{errors[result.code]} {result.line && `Строка ${result.line}.`}</p>;
  }

  const { profile } = result;
  const summary = profile.protocol === "vless"
    ? "Распознан профиль VLESS."
    : profile.protocol === "wireguard"
      ? `Распознан профиль WireGuard. Количество пиров — ${profile.peers.length}.`
      : `Распознан профиль OpenVPN. Количество явно заданных серверов — ${profile.remotes.length}.`;

  return (
    <>
      <p>{summary}</p>
      <p className="mt-1">
        {result.canExport
          ? "Совместимость с роутером ещё предстоит проверить."
          : "Экспорт заблокирован до проверки параметров."}
      </p>
      {!result.canExport && (
        <ul className="mt-2 list-disc pl-5">
          {result.issues.slice(0, 8).map(({ code, line }, index) => (
            <li key={index}>{issues[code]}{line === undefined ? "." : `, строка ${line}.`}</li>
          ))}
          {result.issues.length > 8 && <li>Осталось замечаний — {result.issues.length - 8}.</li>}
        </ul>
      )}
    </>
  );
}
