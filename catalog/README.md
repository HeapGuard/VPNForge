# Стартовый каталог

Первая партия от 7 декабря 2026 года включает пять моделей трёх производителей. Для каждой записи версия относится к указанной модели и семейству прошивки. Источники описывают встроенных VPN-клиентов и загрузку файла. Подключение на оборудовании, применение маршрутов из профиля и поддержка всех опций остаются без отметки о подтверждении.

| Модель | Ревизия и регион | Выбранная версия | Документированный клиент | Источники |
| --- | --- | --- | --- | --- |
| Archer AX55 | V1 · US | 1.5.11 Build 20251119 | WireGuard | [Руководство](https://www.tp-link.com/us/support/faq/3772/) · [Страница прошивки](https://www.tp-link.com/us/support/download/archer-ax55/v1/) |
| Archer AX55 Pro | V1 · US | 1.5.1 Build 20260626 | WireGuard | [Руководство](https://www.tp-link.com/us/support/faq/3772/) · [Страница прошивки](https://www.tp-link.com/us/support/download/archer-ax55-pro/v1/) |
| GL-MT3000, Beryl AX | Не указаны | 4.9.0 | WireGuard и OpenVPN | [Руководство](https://docs.gl-inet.com/router/en/4/interface_guide/vpn_client_profile/) · [Страница прошивки](https://dl.gl-inet.com/router/mt3000/) |
| GL-MT6000, Flint 2 | Не указаны | 4.9.0 | WireGuard и OpenVPN | [Руководство](https://docs.gl-inet.com/router/en/4/interface_guide/vpn_client_profile/) · [Страница прошивки](https://dl.gl-inet.com/router/mt6000/stable) |
| hAP ax² | Не указаны | RouterOS 7.25.2 | WireGuard | [Руководство](https://manual.mikrotik.com/docs/virtual-private-networks/wireguard/) · [Модель](https://mikrotik.com/product/hap_ax2) · [Релизы](https://mikrotik.com/download/changelogs) |

Для TP-Link сохранены только американские варианты, указанные в таблице. Код продукта MikroTik сохранён как псевдоним для поиска. Для GL.iNet использована обычная прошивка из стабильного канала.

## Загрузка

После миграций настройте учётную запись импортера по [инструкции](../README.md). Для каждого JSON-файла из `catalog/starter/` выполните предпросмотр, прочитайте отчёт и при отсутствии конфликтов примените пакет по его хешу. Например, для любого выбранного файла:

```powershell
pnpm catalog:import <путь-к-файлу.json>
pnpm catalog:import <путь-к-файлу.json> --apply <review-из-предпросмотра>
```

Импорт пересчитывает предпросмотр при применении. Повторный запуск показывает существующие записи. Пакеты хранят ссылки на инструкции и сведения о поддержке. Прошивки и VPN-профили в них отсутствуют.
