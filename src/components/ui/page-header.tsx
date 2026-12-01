import Link from "next/link";

export type Crumb = {
  label: string;
  href?: string;
};

export function PageHeader({ title, breadcrumbs = [] }: { title: string; breadcrumbs?: Crumb[] }) {
  return (
    <header className="flex min-w-0 flex-col gap-2">
      {breadcrumbs.length > 0 ? (
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base text-muted">
            {breadcrumbs.map((crumb, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-2">
                  {index > 0 ? <span aria-hidden="true">/</span> : null}
                  {crumb.href && !last ? (
                    <Link className="break-words underline" href={crumb.href}>
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="break-words" aria-current={last ? "page" : undefined}>
                      {crumb.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}
      <h1 className="min-w-0 break-words text-2xl font-semibold leading-tight text-balance text-ink lg:text-3xl">{title}</h1>
    </header>
  );
}
