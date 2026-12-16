import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F4F7FA] flex flex-col font-sans">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#27AAE1] mb-2">
            Error 404
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2">
            Page or Product Not Found
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            The page or product you are looking for does not exist or may have moved.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/"
              className="px-5 py-2.5 rounded-xl bg-[#061B2B] hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
            >
              Back to Home
            </Link>
            <Link
              href="/products"
              className="px-5 py-2.5 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white text-sm font-semibold transition-colors"
            >
              Browse Catalog
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
