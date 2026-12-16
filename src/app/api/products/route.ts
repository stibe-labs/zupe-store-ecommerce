import { NextRequest, NextResponse } from "next/server";
import { executeD1Query } from "@/lib/d1";
import { Product } from "@/types/product";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import { getProductReviewStatsMap, getProductReviewStats } from "@/lib/reviewStore";
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from "@/lib/adminAuth";
import { getMemoryStockOverride, setMemoryStockOverride } from "@/lib/inventoryService";
import { getCategories, StoreCategory } from "@/lib/storeContent";

function resolveProductCategoryName(rawCategory: any, storeCategories: StoreCategory[]): string {
  const val = String(rawCategory || "").trim();
  if (!val) return "Accessories";
  const lower = val.toLowerCase();
  const matched = storeCategories.find(
    (c) =>
      c.id.toLowerCase() === lower ||
      c.name.toLowerCase() === lower ||
      (c.slug && c.slug.toLowerCase() === lower)
  );
  if (matched) return matched.name;
  if (lower === "monitors") return "Computers & Laptops";
  if (lower === "speakers") return "Audio & Headphones";
  return val;
}

async function checkAdminAuth(req: NextRequest): Promise<boolean> {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return false;
  const session = await verifyAdminSessionToken(token);
  return session.valid;
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

let serverProductsCache: Product[] = [...DEFAULT_PRODUCTS];

function parseJsonSafe<T>(val: any, fallback: T): T {
  if (val === null || val === undefined || val === "") return fallback;
  if (typeof val === "object") return val as T;
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function formatDbProduct(
  p: any,
  reviewStatsMap?: Map<string, { count: number; rating: number }>,
  storeCategories?: StoreCategory[]
): Product {
  const defaultFound = DEFAULT_PRODUCTS.find((dp) => dp.id === p.id || dp.slug === p.slug);

  const parsedImages = parseJsonSafe(p.images, defaultFound?.images || []);
  const parsedImageZooms = parseJsonSafe<Record<string, number> | undefined>(p.image_zooms, undefined);
  const parsedColors = parseJsonSafe(p.colors, defaultFound?.colors || []);
  const parsedOverviewBlocks = parseJsonSafe(p.overview_blocks, defaultFound?.overview_blocks || undefined);
  const parsedFeatures = parseJsonSafe(p.features, defaultFound?.features || undefined);
  const parsedKeyHighlights = parseJsonSafe(p.key_highlights, defaultFound?.key_highlights || undefined);
  const parsedSpotlightData = parseJsonSafe(p.spotlight_data, defaultFound?.spotlight_data || undefined);
  const parsedFaqs = parseJsonSafe(p.faqs, defaultFound?.faqs || undefined);
  const parsedSpecs = parseJsonSafe(p.specifications, defaultFound?.specifications || undefined);
  const parsedBox = parseJsonSafe(p.whats_in_box, defaultFound?.whats_in_box || undefined);
  const parsedTiers = parseJsonSafe(p.bundle_tiers, defaultFound?.bundle_tiers || undefined);
  const parsedHowToUse = parseJsonSafe(p.how_to_use, defaultFound?.how_to_use || undefined);
  const parsedVideoIds = parseJsonSafe(p.video_ids, defaultFound?.video_ids || undefined);

  const priceNum = Number(p.price);
  const mrpNum = Number(p.mrp ?? p.price);
  const costNum = Number(p.cost_price ?? defaultFound?.cost_price ?? 0);

  // Determine real synced review stats from product_reviews (source of truth)
  const pid = String(p.id || "").toLowerCase().trim();
  const pslug = String(p.slug || "").toLowerCase().trim();
  const normSlug = pslug.replace(/[\s_]+/g, "-");
  const normId = pid.replace(/[\s_]+/g, "-");
  const stats =
    reviewStatsMap?.get(pslug) ||
    reviewStatsMap?.get(pid) ||
    reviewStatsMap?.get(normSlug) ||
    reviewStatsMap?.get(normId);

  const realRating = stats && stats.count > 0 ? stats.rating : 0;
  const realReviewCount = stats && stats.count > 0 ? stats.count : 0;

  const stockOverride = getMemoryStockOverride(p.id || "") || getMemoryStockOverride(p.slug || "");
  const d1Stock = p.stock_count !== undefined && p.stock_count !== null ? Number(p.stock_count) : null;
  const baseStock = d1Stock !== null ? d1Stock : Number(defaultFound?.stock_count ?? 50);
  const finalStock = stockOverride !== null && d1Stock !== null
    ? Math.min(d1Stock, stockOverride.stock_count)
    : (stockOverride ? stockOverride.stock_count : baseStock);

  const d1InStock = p.in_stock !== undefined && p.in_stock !== null ? Number(p.in_stock) : null;
  let finalInStock = 1;
  if (finalStock <= 0) {
    finalInStock = 0;
  } else if (stockOverride !== null && stockOverride.in_stock === 0) {
    finalInStock = 0;
  } else if (d1InStock !== null && d1InStock === 0) {
    finalInStock = 0;
  } else if (d1InStock !== null) {
    finalInStock = d1InStock;
  } else if (stockOverride !== null) {
    finalInStock = stockOverride.in_stock;
  } else if (defaultFound?.in_stock !== undefined) {
    finalInStock = Number(defaultFound.in_stock);
  }

  const isIronProduct = p.id === "mini-portable-steam-iron" || p.slug?.includes("iron");
  const posterImg = p.poster_image?.trim() || defaultFound?.poster_image?.trim() || "";

  const cleanParsedImages = Array.isArray(parsedImages)
    ? parsedImages.filter((img: string) => {
        if (!isIronProduct && typeof img === "string" && (img.includes("steam-iron") || img.includes("/products/iron/"))) {
          return false;
        }
        return Boolean(img);
      })
    : [];

  const finalImages =
    posterImg
      ? [posterImg, ...cleanParsedImages.filter((img: string) => img !== posterImg)]
      : cleanParsedImages.length > 0
      ? cleanParsedImages
      : (defaultFound?.images || []);

  const cleanParsedColors = Array.isArray(parsedColors)
    ? parsedColors.map((c: any) => {
        if (!isIronProduct && c && typeof c === "object") {
          const cImages = Array.isArray(c.images)
            ? c.images.filter((img: string) => typeof img === "string" && !img.includes("steam-iron") && !img.includes("/products/iron/"))
            : [];
          return {
            ...c,
            images: cImages.length > 0 ? cImages : (posterImg ? [posterImg] : []),
          };
        }
        return c;
      })
    : [];

  const hasColorsVal =
    p.has_colors !== undefined && p.has_colors !== null
      ? Boolean(Number(p.has_colors))
      : defaultFound?.has_colors !== undefined
      ? Boolean(defaultFound.has_colors)
      : Array.isArray(cleanParsedColors) && cleanParsedColors.length > 0;

  const finalColors = cleanParsedColors.length > 0 ? cleanParsedColors : (defaultFound?.colors || []);

    return {
      ...(defaultFound || {}),
      ...p,
      id: p.id,
      slug: p.slug,
      name: p.name,
      brand: p.brand ?? parsedSpecs?.Brand ?? defaultFound?.brand ?? "",
      subtitle: p.subtitle ?? defaultFound?.subtitle ?? "",
      category: storeCategories ? resolveProductCategoryName(p.category, storeCategories) : p.category,
      subcategory: p.subcategory ?? defaultFound?.subcategory ?? "",
      tagline: p.tagline ?? defaultFound?.tagline ?? "",
      description: p.description ?? defaultFound?.description ?? "",
      price: priceNum,
      mrp: mrpNum,
      offer_price: Number(p.offer_price ?? priceNum),
      cost_price: costNum,
      stock_count: finalStock,
      volume: p.volume ?? defaultFound?.volume ?? "",
      poster_image: posterImg,
      images: finalImages,
      image_zooms: parsedImageZooms && typeof parsedImageZooms === "object" ? parsedImageZooms : undefined,
      has_colors: hasColorsVal,
      color: hasColorsVal ? (p.color ?? defaultFound?.color ?? "") : "",
      colors: finalColors,
      material: p.material ?? defaultFound?.material ?? "",
      badge: p.badge ?? defaultFound?.badge ?? "",
      in_stock: finalInStock,
    rating: realRating,
    review_count: realReviewCount,
    sold_count: p.sold_count ?? defaultFound?.sold_count ?? "1,250+ verified orders",
    overview_blocks: Array.isArray(parsedOverviewBlocks) ? parsedOverviewBlocks : undefined,
    features: parsedFeatures,
    key_highlights: Array.isArray(parsedKeyHighlights) ? parsedKeyHighlights : undefined,
    spotlight_data: parsedSpotlightData && typeof parsedSpotlightData === "object" ? parsedSpotlightData : undefined,
    faqs: Array.isArray(parsedFaqs) ? parsedFaqs : undefined,
    specifications: parsedSpecs,
    whats_in_box: parsedBox,
    bundle_tiers: parsedTiers,
    how_to_use: parsedHowToUse,
    video_ids: Array.isArray(parsedVideoIds) ? parsedVideoIds : undefined,
    created_at: p.created_at || defaultFound?.created_at || new Date().toISOString(),
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const slug = searchParams.get("slug");

    // Fetch live review stats map and store categories for clean category name resolution
    const [reviewStatsMap, storeCategories] = await Promise.all([
      getProductReviewStatsMap(),
      getCategories().catch(() => []),
    ]);

    // Single product query by ID or Slug
    if (id || slug) {
      const rawInput = (id || slug || "").trim();
      const lowerInput = rawInput.toLowerCase();
      const hyphenInput = lowerInput.replace(/[\s_]+/g, "-");
      const spaceInput = lowerInput.replace(/[-_ ]+/g, " ");

      const query = `
        SELECT * FROM products 
        WHERE id = ? OR slug = ? 
           OR id = ? OR slug = ? 
           OR id = ? OR slug = ?
           OR REPLACE(slug, '-', ' ') = ? 
           OR REPLACE(id, '-', ' ') = ?
           OR REPLACE(slug, ' ', '-') = ?
           OR REPLACE(id, ' ', '-') = ?
        LIMIT 1;
      `;

      const d1Results = await executeD1Query<Product>(query, [
        rawInput,
        rawInput,
        hyphenInput,
        hyphenInput,
        spaceInput,
        spaceInput,
        spaceInput,
        spaceInput,
        hyphenInput,
        hyphenInput,
      ]);

      if (d1Results && d1Results.length > 0) {
        const formatted = formatDbProduct(d1Results[0], reviewStatsMap, storeCategories);
        return NextResponse.json(
          { success: true, product: formatted, source: "d1" },
          { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } }
        );
      }

      // In-memory fallback with flexible matching
      const targetKeys = [lowerInput, hyphenInput, spaceInput].filter(Boolean);
      const matchesTarget = (p: any) => {
        if (!p) return false;
        const pid = String(p.id || "").toLowerCase().trim();
        const pslug = String(p.slug || "").toLowerCase().trim();
        const pclean = pslug.replace(/[-_ ]+/g, " ") || pid.replace(/[-_ ]+/g, " ");
        const pname = String(p.name || "").toLowerCase().trim();

        return targetKeys.some(
          (t) =>
            pid === t ||
            pslug === t ||
            pclean === t ||
            pname === t ||
            (t.length > 3 && (pclean.includes(t) || t.includes(pclean) || pname.includes(t)))
        );
      };

      const found =
        serverProductsCache.find(matchesTarget) ||
        DEFAULT_PRODUCTS.find(matchesTarget);

      if (found) {
        const formatted = formatDbProduct(found, reviewStatsMap, storeCategories);
        return NextResponse.json(
          { success: true, product: formatted, source: "cache" },
          { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } }
        );
      }

      return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 });
    }

    // Full catalog query
    const d1Results = await executeD1Query<Product>("SELECT * FROM products ORDER BY created_at DESC;");
    if (d1Results && Array.isArray(d1Results) && d1Results.length > 0) {
      const formatted = d1Results.map((p: any) => formatDbProduct(p, reviewStatsMap, storeCategories));

      // Sync memory cache
      serverProductsCache = formatted;

      return NextResponse.json(
        { success: true, source: "cloudflare-d1", products: formatted },
        {
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
            Pragma: "no-cache",
            Expires: "0",
          },
        }
      );
    }
  } catch (err) {
    console.warn("D1 products query error, serving catalog fallback:", err);
  }

  const [reviewStatsMap, storeCategories] = await Promise.all([
    getProductReviewStatsMap(),
    getCategories().catch(() => []),
  ]);
  const rawList = serverProductsCache.length > 0 ? serverProductsCache : DEFAULT_PRODUCTS;
  const synchronizedList = rawList.map((p) => formatDbProduct(p, reviewStatsMap, storeCategories));

  return NextResponse.json(
    {
      success: true,
      source: "zupe-catalog",
      products: synchronizedList,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  try {
    const isAdmin = await checkAdminAuth(req);
    if (!isAdmin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Admin privileges required to create or modify products." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const {
      id,
      slug,
      name,
      brand,
      subtitle,
      category,
      subcategory,
      tagline,
      description,
      price,
      mrp,
      offer_price,
      cost_price,
      stock_count,
      volume,
      poster_image,
      images,
      image_zooms,
      color,
      has_colors,
      colors,
      overview_blocks,
      material,
      badge,
      in_stock,
      rating,
      review_count,
      sold_count,
      features,
      key_highlights,
      spotlight_data,
      faqs,
      specifications,
      whats_in_box,
      bundle_tiers,
      how_to_use,
      video_ids,
    } = body;

    // Find existing product in D1 first, then cache or defaults
    let existingProd: any = null;
    if (id || slug) {
      const searchKey = id || slug;
      try {
        const d1Rows = await executeD1Query<Product>(
          "SELECT * FROM products WHERE id = ? OR slug = ? LIMIT 1;",
          [searchKey, searchKey]
        );
        if (d1Rows && d1Rows.length > 0) {
          existingProd = formatDbProduct(d1Rows[0]);
        }
      } catch (e) {
        // fallback
      }
      if (!existingProd) {
        existingProd =
          serverProductsCache.find((p) => p.id === searchKey || p.slug === searchKey) ||
          DEFAULT_PRODUCTS.find((p) => p.id === searchKey || p.slug === searchKey) ||
          null;
      }
    }

    const priceNum =
      price !== undefined
        ? Number(price)
        : offer_price !== undefined
        ? Number(offer_price)
        : existingProd
        ? existingProd.price
        : 599;

    const mrpNum = mrp !== undefined ? Number(mrp) : existingProd?.mrp || priceNum;

    const costNum =
      cost_price !== undefined
        ? Number(cost_price)
        : existingProd?.cost_price !== undefined
        ? Number(existingProd.cost_price)
        : Math.round(priceNum * 0.42);

    const stockNum =
      stock_count !== undefined ? Number(stock_count) : existingProd?.stock_count ?? 50;

    const inStockNum =
      in_stock !== undefined
        ? Number(in_stock)
        : stockNum > 0
        ? 1
        : 0;

    const prodId = id || existingProd?.id || `prod-${Date.now()}`;
    const prodSlug =
      slug ||
      existingProd?.slug ||
      (name ? name.toLowerCase().replace(/[^a-z0-9]+/g, "-") : `prod-${Date.now()}`);

    const isIron = prodId === "mini-portable-steam-iron" || prodSlug?.includes("iron");
    const rawPoster =
      poster_image ||
      existingProd?.poster_image ||
      "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800&auto=format&fit=crop";

    const rawImagesList = images !== undefined
      ? (Array.isArray(images) ? images : [images])
      : existingProd?.images || [];

    const cleanRawImages = rawImagesList.filter((img: string) => {
      if (!isIron && typeof img === "string" && (img.includes("steam-iron") || img.includes("/products/iron/"))) {
        return false;
      }
      return Boolean(img);
    });

    const finalRawImages =
      rawPoster
        ? [rawPoster, ...cleanRawImages.filter((img: string) => img !== rawPoster)]
        : cleanRawImages.length > 0
        ? cleanRawImages
        : [];

    const rawColorsList = colors !== undefined
      ? (Array.isArray(colors) ? colors : [colors])
      : existingProd?.colors || [];

    const cleanRawColors = rawColorsList.map((c: any) => {
      if (!isIron && c && typeof c === "object") {
        const cImgs = Array.isArray(c.images)
          ? c.images.filter((img: string) => typeof img === "string" && !img.includes("steam-iron") && !img.includes("/products/iron/"))
          : [];
        return {
          ...c,
          images: cImgs.length > 0 ? cImgs : (rawPoster ? [rawPoster] : []),
        };
      }
      return c;
    });

    const hasColorsVal =
      has_colors !== undefined
        ? Boolean(has_colors)
        : existingProd?.has_colors !== undefined
        ? Boolean(existingProd.has_colors)
        : Array.isArray(colors) && colors.length > 0 && !(colors.length === 1 && colors[0].name?.toLowerCase() === "standard");

    const storeCats = await getCategories().catch(() => []);
    const resolvedCategory = resolveProductCategoryName(
      category !== undefined ? category : existingProd?.category || "Accessories",
      storeCats
    );

    const newProd: Product = {
      ...(existingProd || {}),
      id: prodId,
      slug: prodSlug,
      name: name !== undefined ? name : existingProd?.name || "Product",
      brand: brand !== undefined ? brand : existingProd?.brand || existingProd?.specifications?.Brand || "",
      subtitle: subtitle !== undefined ? subtitle : existingProd?.subtitle || "",
      category: resolvedCategory,
      subcategory: subcategory !== undefined ? subcategory : existingProd?.subcategory || "",
      tagline: tagline !== undefined ? tagline : existingProd?.tagline || "",
      description: description !== undefined ? description : existingProd?.description || "",
      price: priceNum,
      mrp: mrpNum,
      offer_price: priceNum,
      cost_price: costNum,
      stock_count: stockNum,
      volume: volume !== undefined ? volume : existingProd?.volume || "",
      poster_image: rawPoster,
      images: finalRawImages,
      image_zooms: image_zooms !== undefined ? image_zooms : existingProd?.image_zooms || undefined,
      has_colors: hasColorsVal,
      color: hasColorsVal ? (color !== undefined ? color : existingProd?.color || "") : (color || existingProd?.color || ""),
      colors: cleanRawColors.length > 0 ? cleanRawColors : (existingProd?.colors || []),
      overview_blocks: overview_blocks !== undefined ? overview_blocks : existingProd?.overview_blocks || undefined,
      material: material !== undefined ? material : existingProd?.material || "",
      badge: badge !== undefined ? badge : existingProd?.badge || "",
      in_stock: inStockNum,
      rating: 0,
      review_count: 0,
      sold_count: sold_count !== undefined ? sold_count : existingProd?.sold_count || "1,250+ verified orders",
      features: features !== undefined ? features : existingProd?.features || undefined,
      key_highlights: key_highlights !== undefined ? key_highlights : existingProd?.key_highlights || undefined,
      spotlight_data: spotlight_data !== undefined ? spotlight_data : existingProd?.spotlight_data || undefined,
      faqs: faqs !== undefined ? faqs : existingProd?.faqs || undefined,
      specifications: specifications !== undefined ? specifications : existingProd?.specifications || undefined,
      whats_in_box: whats_in_box !== undefined ? whats_in_box : existingProd?.whats_in_box || undefined,
      bundle_tiers: bundle_tiers !== undefined ? bundle_tiers : existingProd?.bundle_tiers || undefined,
      how_to_use: how_to_use !== undefined ? how_to_use : existingProd?.how_to_use || undefined,
      video_ids: video_ids !== undefined ? video_ids : existingProd?.video_ids || undefined,
      created_at: existingProd?.created_at || new Date().toISOString(),
    };

    // Calculate real dynamic review stats from reviewStore
    try {
      const realStats = await getProductReviewStats(newProd.slug || newProd.id);
      if (realStats && realStats.count > 0) {
        newProd.rating = realStats.rating;
        newProd.review_count = realStats.count;
      }
    } catch {}

    // Update or Insert in Cloudflare D1
    try {
      const existingRows = await executeD1Query(
        "SELECT id FROM products WHERE id = ? OR slug = ? LIMIT 1;",
        [newProd.id, newProd.slug]
      );

      const imagesJson = JSON.stringify(newProd.images || []);
      const imageZoomsJson = newProd.image_zooms ? JSON.stringify(newProd.image_zooms) : null;
      const colorsJson = JSON.stringify(newProd.colors || []);
      const overviewBlocksJson = newProd.overview_blocks ? JSON.stringify(newProd.overview_blocks) : null;
      const featuresJson = newProd.features ? JSON.stringify(newProd.features) : null;
      const keyHighlightsJson = newProd.key_highlights ? JSON.stringify(newProd.key_highlights) : null;
      const spotlightDataJson = newProd.spotlight_data ? JSON.stringify(newProd.spotlight_data) : null;
      const faqsJson = newProd.faqs ? JSON.stringify(newProd.faqs) : null;
      const specsJson = newProd.specifications ? JSON.stringify(newProd.specifications) : null;
      const boxJson = newProd.whats_in_box ? JSON.stringify(newProd.whats_in_box) : null;
      const tiersJson = newProd.bundle_tiers ? JSON.stringify(newProd.bundle_tiers) : null;
      const howToUseJson = newProd.how_to_use ? JSON.stringify(newProd.how_to_use) : null;
      const videoIdsJson = newProd.video_ids ? JSON.stringify(newProd.video_ids) : null;

      // Auto-migrate any newly introduced product-page columns cleanly
      try {
        const colsInfo = await executeD1Query<{ name: string }>("PRAGMA table_info(products);");
        const existingColNames = new Set((colsInfo || []).map((c) => c.name));
        for (const col of ["brand", "subcategory", "image_zooms", "key_highlights", "spotlight_data", "faqs", "video_ids", "how_to_use"]) {
          if (!existingColNames.has(col)) {
            try {
              await executeD1Query(`ALTER TABLE products ADD COLUMN ${col} TEXT;`);
            } catch (migErr) {
              console.warn(`Could not add ${col} column:`, migErr);
            }
          }
        }
      } catch (pragmaErr) {
        console.warn("Could not inspect products table columns:", pragmaErr);
      }

      const runSaveQueries = async () => {
        if (existingRows && existingRows.length > 0) {
          await executeD1Query(
            `UPDATE products 
             SET slug = ?, name = ?, brand = ?, subtitle = ?, category = ?, subcategory = ?, tagline = ?, description = ?,
                 price = ?, mrp = ?, offer_price = ?, cost_price = ?, stock_count = ?, volume = ?,
                 poster_image = ?, images = ?, image_zooms = ?, color = ?, colors = ?, has_colors = ?, overview_blocks = ?, material = ?, badge = ?,
                 in_stock = ?, rating = ?, review_count = ?, sold_count = ?, features = ?,
                 key_highlights = ?, spotlight_data = ?, faqs = ?,
                 specifications = ?, whats_in_box = ?, bundle_tiers = ?, how_to_use = ?, video_ids = ?
             WHERE id = ?;`,
            [
              newProd.slug,
              newProd.name,
              newProd.brand ?? null,
              newProd.subtitle ?? null,
              newProd.category,
              newProd.subcategory ?? null,
              newProd.tagline ?? null,
              newProd.description ?? null,
              newProd.price,
              newProd.mrp,
              newProd.offer_price,
              newProd.cost_price,
              newProd.stock_count,
              newProd.volume ?? null,
              newProd.poster_image,
              imagesJson,
              imageZoomsJson,
              newProd.color ?? null,
              colorsJson,
              newProd.has_colors ? 1 : 0,
              overviewBlocksJson,
              newProd.material ?? null,
              newProd.badge ?? null,
              newProd.in_stock,
              newProd.rating,
              newProd.review_count,
              newProd.sold_count,
              featuresJson,
              keyHighlightsJson,
              spotlightDataJson,
              faqsJson,
              specsJson,
              boxJson,
              tiersJson,
              howToUseJson,
              videoIdsJson,
              existingRows[0].id,
            ]
          );
        } else {
          await executeD1Query(
            `INSERT INTO products (
               id, slug, name, brand, subtitle, category, subcategory, tagline, description,
               price, mrp, offer_price, cost_price, stock_count, volume,
               poster_image, images, image_zooms, color, colors, has_colors, overview_blocks, material, badge,
               in_stock, rating, review_count, sold_count, features,
               key_highlights, spotlight_data, faqs,
               specifications, whats_in_box, bundle_tiers, how_to_use, video_ids
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
            [
              newProd.id,
              newProd.slug,
              newProd.name,
              newProd.brand ?? null,
              newProd.subtitle ?? null,
              newProd.category,
              newProd.subcategory ?? null,
              newProd.tagline ?? null,
              newProd.description ?? null,
              newProd.price,
              newProd.mrp,
              newProd.offer_price,
              newProd.cost_price,
              newProd.stock_count,
              newProd.volume ?? null,
              newProd.poster_image,
              imagesJson,
              imageZoomsJson,
              newProd.color ?? null,
              colorsJson,
              newProd.has_colors ? 1 : 0,
              overviewBlocksJson,
              newProd.material ?? null,
              newProd.badge ?? null,
              newProd.in_stock,
              newProd.rating,
              newProd.review_count,
              newProd.sold_count,
              featuresJson,
              keyHighlightsJson,
              spotlightDataJson,
              faqsJson,
              specsJson,
              boxJson,
              tiersJson,
              howToUseJson,
              videoIdsJson,
            ]
          );
        }
      };

      await runSaveQueries();
    } catch (d1Err: any) {
      console.error("Could not save to D1:", d1Err);
      return NextResponse.json(
        { success: false, error: d1Err?.message || "Failed to save product to database" },
        { status: 500 }
      );
    }

    // Synchronize memory stock overrides immediately
    setMemoryStockOverride(newProd.id, newProd.stock_count, newProd.in_stock);
    if (newProd.slug) {
      setMemoryStockOverride(newProd.slug, newProd.stock_count, newProd.in_stock);
    }

    // Immediately update in-memory cache for ultra-fast synced responses
    const existingIndex = serverProductsCache.findIndex((p) => p.id === newProd.id || p.slug === newProd.slug);
    if (existingIndex >= 0) {
      serverProductsCache[existingIndex] = newProd;
    } else {
      serverProductsCache = [newProd, ...serverProductsCache];
    }

    return NextResponse.json(
      { success: true, product: newProd },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
          Pragma: "no-cache",
          Expires: "0",
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  return POST(req);
}

export async function DELETE(req: NextRequest) {
  try {
    const isAdmin = await checkAdminAuth(req);
    if (!isAdmin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Admin privileges required to delete products." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "Missing product ID" }, { status: 400 });
    }

    try {
      await executeD1Query("DELETE FROM products WHERE id = ? OR slug = ?;", [id, id]);
    } catch (d1Err: any) {
      console.error("Could not delete from D1:", d1Err);
      return NextResponse.json(
        { success: false, error: d1Err?.message || "Failed to delete product from database" },
        { status: 500 }
      );
    }

    serverProductsCache = serverProductsCache.filter((p) => p.id !== id && p.slug !== id);
    return NextResponse.json(
      { success: true, message: `Product ${id} deleted` },
      { headers: { "Cache-Control": "no-cache, no-store, must-revalidate" } }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
