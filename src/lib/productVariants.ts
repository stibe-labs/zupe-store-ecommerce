import { Product, ProductVariantOption } from "@/types/product";

export interface ResolvedVariantsConfig {
  enabled: boolean;
  label: string;
  guideLabel: string;
  options: ProductVariantOption[];
  defaultIndex: number;
  showGuide: boolean;
}

export function isApparelProduct(product: Partial<Product>): boolean {
  const cat = (product.category || "").toLowerCase();
  const n = (product.name || "").toLowerCase();
  return (
    cat.includes("outfit") ||
    cat.includes("apparel") ||
    cat.includes("sportswear") ||
    cat.includes("clothing") ||
    cat.includes("wear") ||
    n.includes("t-shirt") ||
    n.includes("tshirt") ||
    n.includes("tee") ||
    n.includes("jogger") ||
    n.includes("short") ||
    n.includes("pant") ||
    n.includes("track") ||
    n.includes("hoodie") ||
    n.includes("set")
  );
}

/**
 * Returns category-based default variant options when a product has no custom variants saved.
 */
export function getDefaultProductVariants(product: Partial<Product>): ResolvedVariantsConfig {
  const cat = (product.category || "").toLowerCase();
  const n = (product.name || "").toLowerCase();

  if (isApparelProduct(product)) {
    return {
      enabled: true,
      label: "Select Size",
      guideLabel: "Size Guide",
      options: ["S", "M", "L", "XL", "XXL"].map((label) => ({ label })),
      defaultIndex: 1,
      showGuide: product.size_guide_enabled !== false,
    };
  }

  if (cat.includes("supplement") || n.includes("protein") || n.includes("gainer")) {
    if (n.includes("creatine")) {
      return {
        enabled: true,
        label: "Select Weight",
        guideLabel: "Size Guide",
        options: ["100g", "250g", "500g"].map((label) => ({ label })),
        defaultIndex: 1,
        showGuide: Boolean(product.size_guide_enabled && product.size_guide_image),
      };
    }
    return {
      enabled: true,
      label: "Select Weight",
      guideLabel: "Size Guide",
      options: ["1 kg", "2 kg", "5 kg"].map((label) => ({ label })),
      defaultIndex: 0,
      showGuide: Boolean(product.size_guide_enabled && product.size_guide_image),
    };
  }

  if (n.includes("creatine")) {
    return {
      enabled: true,
      label: "Select Weight",
      guideLabel: "Size Guide",
      options: ["100g", "250g", "500g"].map((label) => ({ label })),
      defaultIndex: 1,
      showGuide: Boolean(product.size_guide_enabled && product.size_guide_image),
    };
  }

  if (cat.includes("date") || cat.includes("nut") || n.includes("date") || n.includes("almond")) {
    return {
      enabled: true,
      label: "Select Weight",
      guideLabel: "Size Guide",
      options: ["250g", "500g", "1 kg"].map((label) => ({ label })),
      defaultIndex: 1,
      showGuide: Boolean(product.size_guide_enabled && product.size_guide_image),
    };
  }

  if (cat.includes("choc") || cat.includes("candy") || n.includes("candy")) {
    return {
      enabled: true,
      label: "Select Pack",
      guideLabel: "Size Guide",
      options: ["16 Pcs (250g)", "32 Pcs (500g)"].map((label) => ({ label })),
      defaultIndex: 0,
      showGuide: Boolean(product.size_guide_enabled && product.size_guide_image),
    };
  }

  return {
    enabled: true,
    label: "Select Option",
    guideLabel: "Size Guide",
    options: ["Standard", "Pro"].map((label) => ({ label })),
    defaultIndex: 0,
    showGuide: Boolean(product.size_guide_enabled && product.size_guide_image),
  };
}

/**
 * Resolves the variant selector configuration, preferring explicitly saved product variants.
 */
export function resolveProductVariants(product: Partial<Product>): ResolvedVariantsConfig {
  if (Array.isArray(product.variants)) {
    const cleanOptions = product.variants.filter((v) => v && String(v.label || "").trim().length > 0);
    if (cleanOptions.length === 0) {
      return {
        enabled: false,
        label: product.variant_label?.trim() || "Select Option",
        guideLabel: "Size Guide",
        options: [],
        defaultIndex: 0,
        showGuide: false,
      };
    }
    return {
      enabled: true,
      label: product.variant_label?.trim() || "Select Option",
      guideLabel: "Size Guide",
      options: cleanOptions,
      defaultIndex: 0,
      showGuide: Boolean(
        product.size_guide_enabled !== false &&
          (Boolean(product.size_guide_image) || isApparelProduct(product))
      ),
    };
  }

  return getDefaultProductVariants(product);
}
