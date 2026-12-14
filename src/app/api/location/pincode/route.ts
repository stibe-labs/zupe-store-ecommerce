import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface PincodeLookupResult {
  success: boolean;
  pincode: string;
  city: string;
  district: string;
  state: string;
  location: string;
  zone: "metro" | "standard" | "remote";
  deliveryDaysMin: number;
  deliveryDaysMax: number;
  deliveryEtaText: string;
  postOffices?: string[];
  error?: string;
}

function computeDeliveryEstimate(
  pincode: string,
  state?: string,
  city?: string
): { zone: "metro" | "standard" | "remote"; deliveryDaysMin: number; deliveryDaysMax: number; deliveryEtaText: string } {
  const pin = (pincode || "").trim();
  const st = (state || "").toLowerCase();
  const ct = (city || "").toLowerCase();

  const remoteStates = [
    "arunachal",
    "assam",
    "manipur",
    "meghalaya",
    "mizoram",
    "nagaland",
    "sikkim",
    "tripura",
    "jammu",
    "kashmir",
    "ladakh",
    "himachal",
    "uttarakhand",
    "andaman",
    "lakshadweep",
  ];
  const isRemotePin =
    pin.startsWith("79") ||
    pin.startsWith("18") ||
    pin.startsWith("19") ||
    pin.startsWith("744") ||
    pin.startsWith("682");

  if (remoteStates.some((rs) => st.includes(rs)) || isRemotePin) {
    return {
      zone: "remote",
      deliveryDaysMin: 7,
      deliveryDaysMax: 8,
      deliveryEtaText: "7-8 business days",
    };
  }

  const metroPrefixes = ["110", "400", "401", "560", "600", "500", "700", "411", "380", "122", "201"];
  const metroCities = ["delhi", "mumbai", "bengaluru", "bangalore", "chennai", "hyderabad", "kolkata", "pune", "ahmedabad", "gurugram", "noida"];
  if (metroPrefixes.some((p) => pin.startsWith(p)) || metroCities.some((mc) => ct.includes(mc))) {
    return {
      zone: "metro",
      deliveryDaysMin: 5,
      deliveryDaysMax: 6,
      deliveryEtaText: "5-6 business days",
    };
  }

  return {
    zone: "standard",
    deliveryDaysMin: 5,
    deliveryDaysMax: 7,
    deliveryEtaText: "5-7 business days",
  };
}

async function lookupIndiaPost(cleanPin: string): Promise<PincodeLookupResult | null> {
  if (!/^\d{6}$/.test(cleanPin)) return null;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`, {
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!res.ok) return null;

    const data = await res.json();
    if (
      Array.isArray(data) &&
      data[0]?.Status === "Success" &&
      Array.isArray(data[0]?.PostOffice) &&
      data[0].PostOffice.length > 0
    ) {
      const offices = data[0].PostOffice;
      const primary = offices[0];
      const city = (primary.District || primary.Block || primary.Division || "").trim();
      const state = (primary.State || "").trim();
      const postOffices = Array.from(
        new Set(offices.map((o: any) => o.Name).filter(Boolean))
      ) as string[];

      const location =
        city && state
          ? `${city}, ${state} - ${cleanPin}`
          : city || state
          ? `${city || state} - ${cleanPin}`
          : `Pincode ${cleanPin}`;

      const eta = computeDeliveryEstimate(cleanPin, state, city);

      return {
        success: true,
        pincode: cleanPin,
        city,
        district: city,
        state,
        location,
        ...eta,
        postOffices,
      };
    }
  } catch (err) {
    console.warn("India Post pincode lookup error:", err);
  }

  return null;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawPin = (searchParams.get("pincode") || "").replace(/\D/g, "").slice(0, 6);
    const auto = searchParams.get("auto") === "1";

    if (rawPin) {
      if (rawPin.length !== 6) {
        return NextResponse.json(
          { success: false, error: "Please enter a valid 6-digit Indian pincode" },
          { status: 400 }
        );
      }

      const resolved = await lookupIndiaPost(rawPin);
      if (!resolved) {
        return NextResponse.json(
          { success: false, error: "Could not find location for this pincode" },
          { status: 404 }
        );
      }

      return NextResponse.json(resolved, {
        headers: { "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400" },
      });
    }

    if (auto) {
      let cfCountry = req.headers.get("cf-ipcountry") || "";
      let cfCity = req.headers.get("cf-ipcity") || "";
      let cfRegion = req.headers.get("cf-region") || "";
      let cfPostal = (req.headers.get("cf-postal-code") || "").replace(/\D/g, "").slice(0, 6);

      try {
        const { getCloudflareContext } = await import("@opennextjs/cloudflare");
        const ctx = await getCloudflareContext({ async: true });
        const cf: any = (ctx as any)?.cf;
        if (cf) {
          cfCountry = cf.country || cfCountry;
          cfCity = cf.city || cfCity;
          cfRegion = cf.region || cfRegion;
          if (!cfPostal && cf.postalCode) {
            cfPostal = String(cf.postalCode).replace(/\D/g, "").slice(0, 6);
          }
        }
      } catch {
        // Local dev without Cloudflare context
      }

      if (cfCountry === "IN" && cfPostal.length === 6) {
        const resolved = await lookupIndiaPost(cfPostal);
        if (resolved) {
          return NextResponse.json(resolved);
        }
      }

      if (cfCountry === "IN" && (cfCity || cfRegion)) {
        const eta = computeDeliveryEstimate(cfPostal, cfRegion, cfCity);
        const location =
          cfCity && cfRegion
            ? `${cfCity}, ${cfRegion}${cfPostal ? ` - ${cfPostal}` : ""}`
            : cfCity || cfRegion;
        return NextResponse.json({
          success: true,
          pincode: cfPostal,
          city: cfCity,
          district: cfCity,
          state: cfRegion,
          location,
          ...eta,
        });
      }

      return NextResponse.json({ success: false });
    }

    return NextResponse.json(
      { success: false, error: "pincode query parameter is required" },
      { status: 400 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to resolve pincode" },
      { status: 500 }
    );
  }
}
