// Meta WhatsApp Cloud API Billing, Health & Template Status Monitor
import { executeD1Query } from "@/lib/d1";

export type WhatsAppIssueType =
  | "payment"
  | "template_paused"
  | "token_expired"
  | "account_blocked";

export interface WhatsAppHealthStatus {
  hasIssue: boolean;
  issueType: WhatsAppIssueType | null;
  title: string | null;
  description: string | null;
  errorCode?: number;
  detectedAt?: string;
  canSendMessage?: string;
  qualityRating?: string;
  pausedTemplates?: string[];
}

const HEALTH_CACHE_TTL_MS = 90 * 1000; // 90s cache for live Meta Graph health polls
const D1_PROVIDER_KEY = "whatsapp_billing_status";

let cachedLiveHealth: { ts: number; data: WhatsAppHealthStatus } | null = null;
let lastKnownRuntimeIssue: WhatsAppHealthStatus | null = null;

async function resolveWhatsAppCreds(): Promise<{ token: string; phoneId: string }> {
  let token = (process.env.WHATSAPP_TOKEN || "").trim();
  let phoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();

  if (!token || !phoneId) {
    for (const provider of ["whatsapp_crm", "whatsapp"]) {
      try {
        const rows = await executeD1Query<{ config_data: string }>(
          "SELECT config_data FROM integrations_config WHERE provider = ? LIMIT 1",
          [provider]
        );
        if (rows && rows[0]?.config_data) {
          const parsed = JSON.parse(rows[0].config_data);
          if (!token && parsed.token && !String(parsed.token).includes("...")) {
            token = String(parsed.token).trim();
          }
          if (!phoneId && parsed.phoneNumberId) {
            phoneId = String(parsed.phoneNumberId).trim();
          }
        }
      } catch {
        // Non-fatal D1 lookup
      }
    }
  }

  return { token, phoneId };
}

function classifyMetaError(
  errorObj: any,
  context?: string
): WhatsAppHealthStatus | null {
  if (!errorObj) return null;
  const code = Number(errorObj.code || 0);
  const msg = String(
    errorObj.message || errorObj.error_data?.details || ""
  ).trim();
  const subcode = Number(errorObj.error_subcode || 0);

  // 131042: Business eligibility payment issue (out of prepaid balance / payment method issue)
  if (
    code === 131042 ||
    /payment|billing|prepaid.*balance|insufficient.*fund|insufficient.*balance|add.*fund|eligibility.*payment/i.test(
      msg
    )
  ) {
    return {
      hasIssue: true,
      issueType: "payment",
      errorCode: code || 131042,
      title: "Meta WhatsApp Payment / Balance Issue",
      description: `Template send blocked${context ? ` (${context})` : ""}: ${
        msg || "Meta WhatsApp business payment method or prepaid funds exhausted."
      } Add funds in Meta Business Billing immediately.`,
      detectedAt: new Date().toISOString(),
    };
  }

  // 131031: Business Account locked / restricted
  if (
    code === 131031 ||
    /account.*locked|account.*blocked|account.*restricted/i.test(msg)
  ) {
    return {
      hasIssue: true,
      issueType: "account_blocked",
      errorCode: code || 131031,
      title: "Meta WhatsApp Account Restricted",
      description: `WhatsApp account is restricted or locked${
        context ? ` (${context})` : ""
      }: ${msg || "Check Meta Business Manager Account Quality."}`,
      detectedAt: new Date().toISOString(),
    };
  }

  // 132015 / 132016: Template paused or disabled
  if (
    code === 132015 ||
    code === 132016 ||
    /template.*paused|template.*disabled/i.test(msg)
  ) {
    return {
      hasIssue: true,
      issueType: "template_paused",
      errorCode: code || 132015,
      title: "WhatsApp Template Paused / Disabled",
      description: `Meta paused or disabled template${
        context ? ` '${context}'` : ""
      }: ${msg || "Check Meta WhatsApp Manager template quality & billing."}`,
      pausedTemplates: context ? [context] : undefined,
      detectedAt: new Date().toISOString(),
    };
  }

  // 190: Expired or invalid OAuth token
  if (
    code === 190 ||
    subcode === 463 ||
    /error validating access token|session has expired|token.*expired/i.test(msg)
  ) {
    return {
      hasIssue: true,
      issueType: "token_expired",
      errorCode: 190,
      title: "Meta WhatsApp Access Token Expired",
      description: `WhatsApp messages are failing because the Meta API token expired (${msg}). Update token in CRM Settings.`,
      detectedAt: new Date().toISOString(),
    };
  }

  return null;
}

async function saveRuntimeBillingStatus(status: WhatsAppHealthStatus): Promise<void> {
  lastKnownRuntimeIssue = status.hasIssue ? status : null;
  cachedLiveHealth = null; // Invalidate cache so Alerts picks up immediately

  try {
    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, updated_at)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(provider) DO UPDATE SET
         config_data = excluded.config_data,
         is_active = excluded.is_active,
         updated_at = CURRENT_TIMESTAMP`,
      [D1_PROVIDER_KEY, JSON.stringify(status), status.hasIssue ? 1 : 0]
    );
  } catch {
    // Non-fatal D1 persistence
  }
}

async function readRuntimeBillingStatus(): Promise<WhatsAppHealthStatus | null> {
  try {
    const rows = await executeD1Query<{ config_data: string }>(
      "SELECT config_data FROM integrations_config WHERE provider = ? LIMIT 1",
      [D1_PROVIDER_KEY]
    );
    if (rows && rows[0]?.config_data) {
      const parsed = JSON.parse(rows[0].config_data) as WhatsAppHealthStatus;
      if (parsed && parsed.hasIssue) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return lastKnownRuntimeIssue;
}

/**
 * Reports the result of any outbound Meta WhatsApp Cloud API call so billing,
 * payment (131042), paused templates (132015), and expired tokens (190) trigger immediate ERP alerts.
 */
export async function reportWhatsAppApiResult(params: {
  resOk: boolean;
  data: any;
  context?: string;
}): Promise<void> {
  try {
    const { resOk, data, context } = params;

    if (resOk && Array.isArray(data?.messages) && data.messages.length > 0) {
      // Successful delivery clears prior billing/payment/token alert automatically
      const existing = lastKnownRuntimeIssue || (await readRuntimeBillingStatus());
      if (existing?.hasIssue) {
        await saveRuntimeBillingStatus({
          hasIssue: false,
          issueType: null,
          title: null,
          description: null,
        });
      }
      return;
    }

    if (data?.error) {
      const classified = classifyMetaError(data.error, context);
      if (classified) {
        await saveRuntimeBillingStatus(classified);
      }
    }
  } catch {
    // Never let billing telemetry break message send path
  }
}

/**
 * Checks live Meta WhatsApp Phone health_status + template statuses + latest runtime errors.
 */
export async function checkWhatsAppHealthLive(
  forceRefresh = false
): Promise<WhatsAppHealthStatus> {
  if (
    !forceRefresh &&
    cachedLiveHealth &&
    Date.now() - cachedLiveHealth.ts < HEALTH_CACHE_TTL_MS
  ) {
    return cachedLiveHealth.data;
  }

  // 1. Check any runtime send error already captured in D1 (instantaneous detection)
  const runtimeIssue = await readRuntimeBillingStatus();
  if (runtimeIssue?.hasIssue) {
    // Expire stale runtime-only alerts older than 24h if live check passes below
    const ageMs = runtimeIssue.detectedAt
      ? Date.now() - new Date(runtimeIssue.detectedAt).getTime()
      : 0;
    if (ageMs < 24 * 60 * 60 * 1000 && !forceRefresh) {
      cachedLiveHealth = { ts: Date.now(), data: runtimeIssue };
      return runtimeIssue;
    }
  }

  const { token, phoneId } = await resolveWhatsAppCreds();
  if (!token || !phoneId) {
    const ok: WhatsAppHealthStatus = {
      hasIssue: false,
      issueType: null,
      title: null,
      description: null,
    };
    cachedLiveHealth = { ts: Date.now(), data: ok };
    return ok;
  }

  try {
    // 2. Query live Meta Phone Number health_status & quality_rating
    const phoneRes = await fetch(
      `https://graph.facebook.com/v21.0/${phoneId}?fields=id,display_phone_number,quality_rating,status,health_status,messaging_limit_tier&access_token=${encodeURIComponent(
        token
      )}`,
      { signal: AbortSignal.timeout(4500) }
    );
    const phoneData = (await phoneRes.json()) as any;

    if (phoneData?.error) {
      const classified = classifyMetaError(phoneData.error, "WhatsApp Health Check");
      if (classified) {
        cachedLiveHealth = { ts: Date.now(), data: classified };
        return classified;
      }
    }

    const canSend = phoneData?.health_status?.can_send_message;
    const qualityRating = phoneData?.quality_rating;

    if (canSend === "BLOCKED" || canSend === "LIMITED") {
      const entities = Array.isArray(phoneData?.health_status?.entities)
        ? phoneData.health_status.entities
        : [];
      const allErrors = entities.flatMap((e: any) =>
        Array.isArray(e?.errors) ? e.errors : []
      );
      const paymentErr = allErrors.find(
        (er: any) =>
          Number(er?.error_code) === 131042 ||
          /payment|billing|fund|eligible|balance/i.test(
            String(er?.error_description || er?.possible_solution || "")
          )
      );

      if (paymentErr) {
        const res: WhatsAppHealthStatus = {
          hasIssue: true,
          issueType: "payment",
          errorCode: Number(paymentErr.error_code) || 131042,
          title: "Meta WhatsApp Payment / Balance Issue",
          description:
            paymentErr.error_description ||
            paymentErr.possible_solution ||
            "Meta WhatsApp sending is BLOCKED/LIMITED due to a billing payment issue. Update billing in Meta Business Suite.",
          canSendMessage: canSend,
          qualityRating,
          detectedAt: new Date().toISOString(),
        };
        cachedLiveHealth = { ts: Date.now(), data: res };
        return res;
      }

      if (canSend === "BLOCKED") {
        const firstErr = allErrors[0];
        const res: WhatsAppHealthStatus = {
          hasIssue: true,
          issueType: "account_blocked",
          errorCode: Number(firstErr?.error_code) || undefined,
          title: "WhatsApp Templates & Messaging Blocked",
          description:
            firstErr?.error_description ||
            firstErr?.possible_solution ||
            "Meta WhatsApp health_status reports BLOCKED (check payment method & WABA status).",
          canSendMessage: canSend,
          qualityRating,
          detectedAt: new Date().toISOString(),
        };
        cachedLiveHealth = { ts: Date.now(), data: res };
        return res;
      }
    }

    // 3. Optionally check WABA templates for any PAUSED / DISABLED / REJECTED status
    try {
      const wabaLookup = await fetch(
        `https://graph.facebook.com/v21.0/${phoneId}?fields=whatsapp_business_account{id}&access_token=${encodeURIComponent(
          token
        )}`,
        { signal: AbortSignal.timeout(3500) }
      );
      const wabaJson = (await wabaLookup.json()) as any;
      const wabaId = wabaJson?.whatsapp_business_account?.id;
      if (wabaId) {
        const tplRes = await fetch(
          `https://graph.facebook.com/v21.0/${wabaId}/message_templates?fields=name,status,rejected_reason&limit=25&access_token=${encodeURIComponent(
            token
          )}`,
          { signal: AbortSignal.timeout(3500) }
        );
        const tplJson = (await tplRes.json()) as any;
        const tpls = Array.isArray(tplJson?.data) ? tplJson.data : [];
        const activeWatchPrefixes = ["vittallifestyle_", "zupe_"];
        const brokenTpls = tpls.filter(
          (t: any) =>
            activeWatchPrefixes.some((p) => String(t.name || "").startsWith(p)) &&
            (t.status === "PAUSED" || t.status === "DISABLED" || t.status === "REJECTED")
        );
        if (brokenTpls.length > 0) {
          const names = brokenTpls.map((t: any) => `${t.name} (${t.status})`);
          const res: WhatsAppHealthStatus = {
            hasIssue: true,
            issueType: "template_paused",
            title: `WhatsApp Template ${brokenTpls[0].status}: ${brokenTpls[0].name}`,
            description: `Paused/disabled Meta templates detected: ${names.join(
              ", "
            )}. Customers cannot receive order confirmations until resolved.`,
            canSendMessage: canSend,
            qualityRating,
            pausedTemplates: names,
            detectedAt: new Date().toISOString(),
          };
          cachedLiveHealth = { ts: Date.now(), data: res };
          return res;
        }
      }
    } catch {
      // Optional WABA template inspection
    }

    // If live health is OK but runtime send error occurred very recently (< 1h), still surface runtime issue
    if (runtimeIssue?.hasIssue) {
      cachedLiveHealth = { ts: Date.now(), data: runtimeIssue };
      return runtimeIssue;
    }

    const healthy: WhatsAppHealthStatus = {
      hasIssue: false,
      issueType: null,
      title: null,
      description: null,
      canSendMessage: canSend || "AVAILABLE",
      qualityRating,
    };
    cachedLiveHealth = { ts: Date.now(), data: healthy };
    return healthy;
  } catch {
    const fallback =
      runtimeIssue?.hasIssue
        ? runtimeIssue
        : {
            hasIssue: false,
            issueType: null,
            title: null,
            description: null,
          };
    cachedLiveHealth = { ts: Date.now(), data: fallback };
    return fallback;
  }
}
