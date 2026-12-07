import Link from "next/link";
import { catalogConfigured, findRouters, getRouter } from "../lib/catalog/repository";
import { ConfiguratorForm } from "./configurator-form";

type SearchParams = Record<string, string | string[] | undefined>;

function resultsUrl(q: string, page: number, router?: string) {
  const params = new URLSearchParams({ q, page: String(page) });
  if (router) params.set("router", router);
  return `/?${params}`;
}

export async function CatalogSearch({ params }: { params: SearchParams }) {
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const requestedPage = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 1 ? requestedPage : 1;
  const id = typeof params.router === "string" && /^[1-9][0-9]{0,18}$/.test(params.router)
    && (params.router.length < 19 || params.router <= "9223372036854775807") ? params.router : undefined;
  const configured = catalogConfigured();

  let catalogError = false;
  const [results, router] = configured
    ? await Promise.all([
        query ? findRouters(query, page) : null,
        id ? getRouter(id) : null,
      ]).catch((error: unknown) => {
        console.error("Catalog query failed", error instanceof Error ? error.name : "UnknownError");
        catalogError = true;
        return [null, null] as const;
      })
    : [null, null] as const;

  const canSearch = configured && !catalogError;
  const linkClass = "text-teal-300 underline underline-offset-4";

  return (
    <>
      <section aria-labelledby="catalog-title" className="mb-6 space-y-3">
        <h2 id="catalog-title" className="text-xl font-semibold">Поиск в каталоге</h2>
        <form action="/" className="flex flex-wrap gap-2">
          <label htmlFor="catalog-query" className="sr-only">Производитель, модель или псевдоним</label>
          <input id="catalog-query" name="q" defaultValue={query} maxLength={120}
            placeholder="Производитель или модель"
            className="min-w-0 flex-1 rounded-lg border border-slate-600 px-3 py-2"
            disabled={!canSearch} required />
          <button type="submit" disabled={!canSearch} className="rounded-lg border border-slate-600 px-4 py-2 disabled:opacity-50">
            Найти
          </button>
        </form>
        {!canSearch && <p className="text-sm text-slate-300">Каталог недоступен. Введите данные роутера вручную.</p>}
        {results && (
          <>
            {results.entries.length === 0 && <p>На этой странице результатов нет. Можно уточнить запрос или ввести данные вручную.</p>}
            <ul className="space-y-2">
              {results.entries.map((entry) => (
                <li key={entry.id}>
                  <Link className={linkClass} href={resultsUrl(query, page, entry.id)}
                    aria-current={router?.id === entry.id ? "true" : undefined}>
                    {entry.manufacturer} {entry.model}
                  </Link>
                </li>
              ))}
            </ul>
            {(page > 1 || results.hasNext) && (
              <nav aria-label="Страницы каталога" className="flex gap-4">
                {page > 1 && <Link className={linkClass} href={resultsUrl(query, page - 1)}>Назад</Link>}
                <span>Страница {page}</span>
                {results.hasNext && <Link className={linkClass} href={resultsUrl(query, page + 1)}>Дальше</Link>}
              </nav>
            )}
          </>
        )}
        {id && canSearch && !router && <p>Запись не найдена. Введите данные роутера вручную.</p>}
        {router && <Link className={linkClass} href={resultsUrl(query, page)}>Ввести роутер вручную</Link>}
      </section>
      <ConfiguratorForm key={router?.id ?? "manual"} router={router} />
    </>
  );
}
