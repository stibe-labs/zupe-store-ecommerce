import { Product } from "@/types/product";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";

let cachedProducts: Product[] | null = null;
let cachedProductsAt = 0;
let pendingProductsPromise: Promise<Product[]> | null = null;
const PRODUCTS_CACHE_TTL_MS = 3000;

export function getCachedClientProductsSync(): Product[] | null {
  return cachedProducts && cachedProducts.length > 0 ? cachedProducts : null;
}

export function invalidateClientProductsCache(): void {
  cachedProducts = null;
  cachedProductsAt = 0;
  pendingProductsPromise = null;
}

let cachedShowcase: any = null;
let pendingShowcasePromise: Promise<any> | null = null;

/**
 * Deduplicated client-side catalog fetcher.
 * Guarantees that even if 5 components on the homepage mount simultaneously,
 * only a single network request is fired, while staying fresh across navigations.
 */
export async function getClientProducts(forceRefresh = false): Promise<Product[]> {
  const isFresh = cachedProducts && cachedProducts.length > 0 && Date.now() - cachedProductsAt < PRODUCTS_CACHE_TTL_MS;
  if (!forceRefresh && isFresh) {
    return cachedProducts!;
  }

  if (pendingProductsPromise) {
    return pendingProductsPromise;
  }

  pendingProductsPromise = fetch(`/api/products?_t=${Date.now()}`, { cache: "no-store" })
    .then((res) => res.json())
    .then((data) => {
      const items = Array.isArray(data) ? data : data?.products;
      if (Array.isArray(items) && items.length > 0) {
        cachedProducts = items;
        cachedProductsAt = Date.now();
      }
      pendingProductsPromise = null;
      return cachedProducts || DEFAULT_PRODUCTS;
    })
    .catch((err) => {
      console.warn("Client products fetch error, fallback to defaults:", err);
      pendingProductsPromise = null;
      return cachedProducts || DEFAULT_PRODUCTS;
    });

  return pendingProductsPromise;
}

/**
 * Deduplicated client-side showcase collections fetcher.
 */
export async function getClientShowcase(): Promise<any> {
  if (cachedShowcase) {
    return cachedShowcase;
  }

  if (pendingShowcasePromise) {
    return pendingShowcasePromise;
  }

  pendingShowcasePromise = fetch("/api/content/showcase")
    .then((res) => res.json())
    .then((data) => {
      if (data?.collections) {
        cachedShowcase = data.collections;
      }
      pendingShowcasePromise = null;
      return cachedShowcase;
    })
    .catch(() => {
      pendingShowcasePromise = null;
      return null;
    });

  return pendingShowcasePromise;
}
