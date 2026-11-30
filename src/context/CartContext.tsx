"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";

export interface CartItem {
  id: string;
  name: string;
  subtitle?: string;
  category: string;
  price: number;
  original_price?: number;
  mrp?: number;
  quantity: number;
  poster_image: string;
  volume?: string;
  color?: string;
  bundle_tier?: number;
  bundle_savings?: number;
  bundle_total?: number;
  offer_label?: string;
  bundle_tiers?: any;
}

interface CartContextType {
  cart: CartItem[];
  isOpen: boolean;
  isInitialized: boolean;
  isLoading: boolean;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  addToCart: (
    product: {
      id: string;
      name: string;
      subtitle?: string;
      category?: string;
      price?: number;
      offer_price?: number;
      original_price?: number;
      mrp?: number;
      poster_image?: string;
      image?: string;
      volume?: string;
      color?: string;
      bundle_tier?: number;
      bundle_savings?: number;
      bundle_total?: number;
      offer_label?: string;
      bundle_tiers?: any;
    },
    quantity?: number,
    options?: {
      overrideQuantity?: boolean;
      replaceCart?: boolean;
    }
  ) => boolean;
  addItem: (product: any, quantity?: number, options?: any) => boolean;
  updateQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  totalItems: number;
  subtotal: number;
  savings: number;
  freeShippingThreshold: number;
  standardShippingFee: number;
  codFee: number;
  freeShippingRemaining: number;
  outOfStockItemIds: string[];
  hasOutOfStockItems: boolean;
  checkCartStock: () => Promise<string[]>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const GUEST_CART_KEY = "zp_guest_cart";
  const [cart, setCart] = useState<CartItem[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("zp_guest_cart");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {}
    }
    return [];
  });
  const [isOpen, setIsOpen] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const hasLoadedRemoteRef = React.useRef(false);
  const cartClearVersionRef = React.useRef(0);
  const initAbortRef = React.useRef<AbortController | null>(null);
  const [outOfStockItemIds, setOutOfStockItemIds] = useState<string[]>([]);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState<number>(0);
  const [standardShippingFee, setStandardShippingFee] = useState<number>(49);
  const [codFee, setCodFee] = useState<number>(49);

  // Dynamically load Free Shipping Min Order, Standard Shipping Fee, and COD Fee from Admin Settings
  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && data?.storeProfile) {
          if (typeof data.storeProfile.freeShippingThreshold === "number") {
            setFreeShippingThreshold(data.storeProfile.freeShippingThreshold);
          }
          if (typeof data.storeProfile.standardShippingFee === "number") {
            setStandardShippingFee(data.storeProfile.standardShippingFee);
          }
          if (typeof data.storeProfile.codFee === "number") {
            setCodFee(data.storeProfile.codFee > 2 ? data.storeProfile.codFee : 49);
          }
        }
      })
      .catch((e) => console.warn("Failed to load store shipping policy:", e));
  }, []);

  const checkCartStock = async (): Promise<string[]> => {
    if (cart.length === 0) {
      setOutOfStockItemIds([]);
      return [];
    }
    try {
      const ids = cart.map((c) => c.id).join(",");
      const res = await fetch(`/api/inventory/check?ids=${encodeURIComponent(ids)}&_t=${Date.now()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (data.success && data.stock) {
        const oos: string[] = [];
        for (const it of cart) {
          const itemStock = data.stock[it.id] || data.stock[it.id?.toLowerCase()];
          if (itemStock && !itemStock.is_available) {
            oos.push(it.id);
          }
        }
        setOutOfStockItemIds(oos);
        return oos;
      }
    } catch (e) {}
    return [];
  };

  useEffect(() => {
    if (cart.length === 0) {
      setOutOfStockItemIds([]);
      return;
    }

    if (isOpen) {
      checkCartStock();
      const interval = setInterval(checkCartStock, 6000);
      return () => clearInterval(interval);
    } else {
      const onFocus = () => {
        if (document.visibilityState === "visible") {
          checkCartStock();
        }
      };
      window.addEventListener("focus", onFocus);
      return () => window.removeEventListener("focus", onFocus);
    }
  }, [cart, isOpen]);

  useEffect(() => {
    let isMounted = true;
    if (authLoading) return;

    const startClearVersion = cartClearVersionRef.current;
    const controller = new AbortController();
    initAbortRef.current = controller;

    async function initCart() {
      // If we just landed on a payment return callback or have a fresh confirmed order,
      // do not resurrect stale D1 cart rows while verification is clearing the cart.
      const isPaymentReturnOrConfirmed = (() => {
        if (typeof window === "undefined") return false;
        try {
          const sp = new URLSearchParams(window.location.search);
          if (sp.get("cf_order_id") || sp.get("pydart_order_id") || sp.get("order_id")) {
            return true;
          }
          const rawConf = sessionStorage.getItem("zupe_confirmed_order");
          if (rawConf) {
            const parsedConf = JSON.parse(rawConf);
            if (parsedConf?.confirmedAt && Date.now() - Number(parsedConf.confirmedAt) < 120_000) {
              return true;
            }
          }
        } catch {}
        return false;
      })();

      if (!user) {
        if (isMounted) {
          if (!isPaymentReturnOrConfirmed && cartClearVersionRef.current === startClearVersion) {
            try {
              const savedGuestCart = localStorage.getItem(GUEST_CART_KEY);
              if (savedGuestCart) {
                const parsed = JSON.parse(savedGuestCart);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  setCart(parsed);
                }
              }
            } catch (e) {}
          }
          hasLoadedRemoteRef.current = true;
          setIsInitialized(true);
        }
        return;
      }

      if (isPaymentReturnOrConfirmed) {
        if (isMounted) {
          hasLoadedRemoteRef.current = true;
          setIsInitialized(true);
        }
        return;
      }

      try {
        const res = await fetch(`/api/cart?userId=${encodeURIComponent(user.id)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await res.json();
        if (!isMounted || cartClearVersionRef.current !== startClearVersion) {
          return;
        }
        let remoteItems: CartItem[] = [];
        if (data.success && Array.isArray(data.items)) {
          remoteItems = data.items;
        }

        let merged = [...remoteItems];

        // Process guest cart items and merge them into remote items if remote has fewer
        try {
          const savedGuestCart = localStorage.getItem(GUEST_CART_KEY);
          if (savedGuestCart) {
            const guestItems = JSON.parse(savedGuestCart);
            if (Array.isArray(guestItems)) {
              for (const gItem of guestItems) {
                const idx = merged.findIndex((m) => m.id === gItem.id);
                if (idx > -1) {
                  merged[idx].quantity = Math.max(merged[idx].quantity, gItem.quantity);
                } else {
                  merged.push(gItem);
                }
              }
            }
          }
        } catch (e) {}

        // Process pending cart action if any (saved before redirecting to sign in)
        try {
          const pendingActionStr = localStorage.getItem("zp_pending_cart_action");
          if (pendingActionStr) {
            const pending = JSON.parse(pendingActionStr);
            localStorage.removeItem("zp_pending_cart_action");
            if (pending.product) {
              const p = pending.product;
              const pPrice = p.offer_price || p.price || 990;
              const pMrp = p.mrp || Math.round(pPrice * 1.25);
              const pImage = p.poster_image || p.image || "";
              const pQty = pending.quantity || 1;

              const idx = merged.findIndex((m) => m.id === p.id);
              if (idx > -1) {
                merged[idx].quantity += pQty;
              } else {
                merged.push({
                  id: p.id,
                  name: p.name,
                  subtitle: p.subtitle,
                  category: p.category || "Product",
                  price: pPrice,
                  mrp: pMrp,
                  quantity: pQty,
                  poster_image: pImage,
                  volume: p.volume,
                  color: p.color,
                });
              }

              if (pending.autoOpenCart) {
                setTimeout(() => setIsOpen(true), 350);
              }
            }
          }
        } catch (e) {
          console.warn("Could not process pending cart action:", e);
        }

        // Cache latest merged items locally for seamless refresh
        try {
          localStorage.setItem(GUEST_CART_KEY, JSON.stringify(merged));
        } catch (e) {}

        if (isMounted && cartClearVersionRef.current === startClearVersion) {
          hasLoadedRemoteRef.current = true;
          setCart(merged);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.warn("Could not sync user cart:", err);
        }
      } finally {
        if (isMounted) {
          hasLoadedRemoteRef.current = true;
          setIsInitialized(true);
        }
      }
    }

    initCart();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [user, authLoading]);

  useEffect(() => {
    if (!isInitialized) return;
    if (user && !hasLoadedRemoteRef.current) return;

    // Immediately cache in localStorage
    try {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
    } catch (e) {}

    if (!user) return;

    const timer = setTimeout(async () => {
      try {
        await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: user.id, items: cart }),
        });
      } catch (e) {
        console.warn("Failed to persist cart:", e);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [cart, isInitialized, user]);

  // Sync abandoned cart session for identified users (logged in or previously entered phone)
  useEffect(() => {
    if (!isInitialized) return;

    let phone = user?.phone || "";
    let name = user?.name || "";

    if (!phone && typeof window !== "undefined") {
      phone = localStorage.getItem("zupe_checkout_phone") || "";
      name = localStorage.getItem("zupe_checkout_name") || "";
    }

    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) return;

    if (cart.length === 0) {
      fetch("/api/checkout/abandoned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_phone: cleanPhone,
          action: "clear_empty",
        }),
      }).catch(() => {});
      return;
    }

    const timer = setTimeout(() => {
      const subtotalVal = cart.reduce((sum, it) => sum + it.price * it.quantity, 0);
      fetch("/api/checkout/abandoned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: name.trim() || undefined,
          customer_phone: cleanPhone,
          total_amount: subtotalVal,
          source: "cart",
          is_backout: false,
          items: cart.map((c) => ({
            id: c.id,
            name: c.name,
            price: c.price,
            quantity: c.quantity,
            poster_image: c.poster_image,
          })),
        }),
      }).catch(() => {});
    }, 1200);

    return () => clearTimeout(timer);
  }, [cart, isInitialized, user]);

  const openCart = () => setIsOpen(true);
  const closeCart = () => setIsOpen(false);
  const toggleCart = () => setIsOpen((prev) => !prev);

  const addToCart = (
    product: {
      id: string;
      name: string;
      subtitle?: string;
      category?: string;
      price?: number;
      offer_price?: number;
      original_price?: number;
      mrp?: number;
      poster_image?: string;
      image?: string;
      volume?: string;
      color?: string;
      bundle_tier?: number;
      bundle_savings?: number;
      bundle_total?: number;
      offer_label?: string;
      bundle_tiers?: any;
    },
    quantity: number = 1,
    options?: {
      overrideQuantity?: boolean;
      replaceCart?: boolean;
    }
  ): boolean => {
    if ((product as any).in_stock === 0 || ((product as any).stock_count !== undefined && (product as any).stock_count <= 0)) {
      return false;
    }

    const isBundleTier = Boolean(product.bundle_tier && product.bundle_tier > 1);
    const finalPrice = isBundleTier && product.price !== undefined
      ? product.price
      : (product.offer_price ?? product.price ?? 990);
    const finalOriginalPrice = product.original_price || (isBundleTier ? (product.offer_price || product.price || 990) : finalPrice);
    const finalMrp = product.mrp || Math.round((finalOriginalPrice || finalPrice) * 1.25);
    const finalImage = product.poster_image || product.image || "";
    const finalBundleTotal = product.bundle_total || (isBundleTier ? (finalPrice * quantity) : undefined);

    if (typeof window !== "undefined") {
      try {
        sessionStorage.removeItem("zupe_confirmed_order");
      } catch {}
    }

    setCart((prevCart) => {
      const newItem: CartItem = {
        id: product.id,
        name: product.name,
        subtitle: product.subtitle,
        category: product.category || "Product",
        price: finalPrice,
        original_price: finalOriginalPrice || finalPrice,
        mrp: finalMrp,
        quantity: quantity,
        poster_image: finalImage,
        volume: product.volume,
        color: product.color,
        bundle_tier: product.bundle_tier,
        bundle_savings: product.bundle_savings,
        bundle_total: finalBundleTotal,
        offer_label: product.offer_label,
        bundle_tiers: product.bundle_tiers,
      };

      if (options?.replaceCart) {
        return [newItem];
      }

      const existingIdx = prevCart.findIndex((item) => item.id === product.id);
      if (existingIdx > -1) {
        const updated = [...prevCart];
        const newQty = options?.overrideQuantity || product.bundle_tier
          ? quantity
          : updated[existingIdx].quantity + quantity;

        updated[existingIdx] = {
          ...updated[existingIdx],
          price: finalPrice,
          original_price: finalOriginalPrice || updated[existingIdx].original_price || finalPrice,
          mrp: finalMrp,
          quantity: newQty,
          poster_image: finalImage || updated[existingIdx].poster_image,
          color: product.color || updated[existingIdx].color,
          bundle_tier: product.bundle_tier !== undefined ? product.bundle_tier : updated[existingIdx].bundle_tier,
          bundle_savings: product.bundle_savings !== undefined ? product.bundle_savings : updated[existingIdx].bundle_savings,
          bundle_total: finalBundleTotal !== undefined ? finalBundleTotal : updated[existingIdx].bundle_total,
          offer_label: product.offer_label !== undefined ? product.offer_label : updated[existingIdx].offer_label,
          bundle_tiers: product.bundle_tiers !== undefined ? product.bundle_tiers : updated[existingIdx].bundle_tiers,
        };
        return updated;
      } else {
        return [
          ...prevCart,
          newItem,
        ];
      }
    });

    return true;
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.id === productId) {
          // If item has bundle_tiers configuration, dynamically match tier for new quantity
          if (item.bundle_tiers && Array.isArray(item.bundle_tiers.tiers)) {
            const activeTiers = item.bundle_tiers.tiers.filter((t: any) => t.enabled !== false);
            const matchedTier = activeTiers.find((t: any) => t.qty === quantity) ||
              [...activeTiers].reverse().find((t: any) => quantity >= t.qty && t.qty > 1);

            if (matchedTier && matchedTier.qty > 1) {
              const basePrice = item.original_price || item.price;
              const regTotal = basePrice * quantity;
              let tot = regTotal;
              let sav = 0;
              const discPct = matchedTier.discountPercent || 0;

              if (matchedTier.customPrice && matchedTier.customPrice > 0) {
                tot = matchedTier.customPrice;
                sav = Math.max(0, regTotal - tot);
              } else if (discPct > 0) {
                sav = Math.round(regTotal * (discPct / 100));
                tot = Math.max(0, regTotal - sav);
              }

              const uPrice = Math.round(tot / quantity);
              const tagTxt = matchedTier.tagText || (discPct > 0 ? `Extra ${discPct}% OFF` : "");
              const lbl = `Buy ${matchedTier.qty} - ${tagTxt || matchedTier.badge || "Save More"}`;

              return {
                ...item,
                quantity,
                price: uPrice,
                bundle_tier: matchedTier.qty,
                bundle_savings: sav,
                bundle_total: tot,
                offer_label: lbl,
              };
            }
          }

          // Fallback if quantity changes manually and no longer matches bundle tier
          // Keep offer price (item.price) intact — do NOT replace with original_price (MRP)
          return {
            ...item,
            quantity,
            bundle_tier: undefined,
            bundle_savings: undefined,
            bundle_total: undefined,
            offer_label: undefined,
          };
        }
        return item;
      })
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => {
      const nextCart = prev.filter((item) => item.id !== productId);
      try {
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(nextCart));
      } catch (e) {}
      return nextCart;
    });
  };

  const clearCart = () => {
    cartClearVersionRef.current += 1;
    if (initAbortRef.current) {
      try {
        initAbortRef.current.abort();
      } catch {}
    }
    setCart([]);
    try {
      localStorage.removeItem(GUEST_CART_KEY);
    } catch (e) {}
    if (user) {
      fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, items: [] }),
      }).catch(() => {});
    }
  };

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => {
    if (item.bundle_tier && item.bundle_tier > 1 && item.bundle_total) {
      return sum + item.bundle_total;
    }
    return sum + item.price * item.quantity;
  }, 0);
  const mrpTotal = cart.reduce(
    (sum, item) => sum + (item.mrp || Math.round((item.original_price || item.price) * 1.25)) * item.quantity,
    0
  );
  const savings = Math.max(0, mrpTotal - subtotal);
  const freeShippingRemaining = Math.max(0, freeShippingThreshold - subtotal);

  return (
    <CartContext.Provider
      value={{
        cart,
        isOpen,
        isInitialized,
        isLoading: !isInitialized,
        openCart,
        closeCart,
        toggleCart,
        addToCart,
        addItem: addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        totalItems,
        subtotal,
        savings,
        freeShippingThreshold,
        standardShippingFee,
        codFee,
        freeShippingRemaining,
        outOfStockItemIds,
        hasOutOfStockItems: outOfStockItemIds.length > 0,
        checkCartStock,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
