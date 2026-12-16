"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/CartContext";

export default function BagPage() {
  const router = useRouter();
  const { openCart } = useCart();

  useEffect(() => {
    openCart();
    router.replace("/#shop");
  }, [router, openCart]);

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center">
      <div className="text-center">
        <div className="w-8 h-8 border-3 border-[#27AAE1]/25 border-t-[#27AAE1] rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-semibold text-[#171C24]">Opening shopping bag...</p>
      </div>
    </div>
  );
}
