import Link from "next/link";
import {
  getNavigationChildren,
  getNavigationItemById,
} from "@/config/clapNavigation";

export default function LogisticaPage() {
  const section = getNavigationItemById("al-lg");
  const processes = getNavigationChildren("al-lg");

  return (
    <main className="space-y-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">
          AL · LG
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[#07076b]">
          {section?.label ?? "Logística"}
        </h1>
        <p className="mt-3 text-gray-600">{section?.description}</p>
      </header>

      <section className="grid gap-5 md:grid-cols-2">
        {processes.map((process) => (
          <Link
            key={process.id}
            href={process.href}
            className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-[#07076b]/30 hover:shadow-md"
          >
            <div className="flex items-center gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#07076b] text-xs font-bold text-white">
                {process.code}
              </div>
              <div>
                <h2 className="font-semibold text-gray-900">
                  {process.label}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {process.description}
                </p>
              </div>
            </div>
            <p className="mt-5 text-right text-sm font-semibold text-[#07076b]">
              Ir al proceso →
            </p>
          </Link>
        ))}
      </section>
    </main>
  );
}
