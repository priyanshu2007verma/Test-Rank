import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 bg-slate-50 text-center font-sans">
      <div className="max-w-lg w-full rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 mb-6">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          Assessment Platform Active
        </div>

        <div className="mx-auto w-12 h-12 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-lg mb-4 shadow-sm">
          TR
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          TESTRANK V2
        </h1>
        <p className="mt-2 text-sm text-slate-600 max-w-sm mx-auto">
          High-integrity assessment delivery platform with server-authoritative evaluation and
          candidate safety.
        </p>

        <div className="mt-8 space-y-3">
          <Link href="/login" className="block w-full">
            <Button variant="primary" size="md" className="w-full">
              Candidate Sign In
            </Button>
          </Link>
          <Link href="/register" className="block w-full">
            <Button variant="outline" size="md" className="w-full">
              Create Candidate Account
            </Button>
          </Link>
        </div>

        <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Are you an administrator?</span>
          <Link href="/admin/login" className="text-slate-900 font-semibold hover:underline">
            Admin Control Plane &rarr;
          </Link>
        </div>
      </div>
    </main>
  );
}
