import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-bg px-6 text-center text-fg">
      <p className="font-serif-ko text-lg">페이지를 찾을 수 없어요.</p>
      <Link
        href="/"
        className="min-h-11 rounded-full border border-accent px-8 py-2.5 text-sm text-accent transition-colors hover:bg-accent hover:text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        처음으로
      </Link>
    </main>
  );
}
