import Link from "next/link";

// Static landing. Signed-in visitors are redirected to /lobby by src/proxy.ts.
export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-10 bg-bg px-6 text-fg">
      <h1 className="font-serif-en text-5xl font-medium tracking-[0.3em] sm:text-7xl">
        HORIZON
      </h1>
      <Link
        href="/login"
        className="rounded-full border border-accent px-8 py-3 text-sm text-accent transition-colors hover:bg-accent hover:text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        입장하기
      </Link>
    </main>
  );
}
