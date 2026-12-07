import { ConfiguratorForm } from "./configurator-form";

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-18">
      <h1 className="text-4xl font-semibold tracking-tight">VPN Configurator</h1>
      <p className="mt-3 mb-8 text-slate-300">
        Подбор способа настройки VPN для роутера.
      </p>
      <ConfiguratorForm />
    </main>
  );
}
