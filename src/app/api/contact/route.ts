import { NextRequest, NextResponse } from "next/server";
import { executeD1Query } from "@/lib/d1";
import { sendEmail } from "@/lib/mailer";
import { checkRateLimit } from "@/lib/passwordUtils";

export async function POST(req: NextRequest) {
  try {
    const clientIp = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "unknown")
      .split(",")[0]
      .trim();
    const rl = await checkRateLimit(`contact:${clientIp}`, 5, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many inquiries submitted. Please wait a few minutes before sending another message." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const name = String(body?.name || "").trim();
    const email = String(body?.email || "").trim();
    const phone = String(body?.phone || "").trim();
    const orderId = String(body?.orderId || "").trim();
    const subject = String(body?.subject || "General Query").trim();
    const message = String(body?.message || "").trim();

    if (!name || name.length < 2 || name.length > 100) {
      return NextResponse.json({ success: false, error: "Please enter your full name (2–100 characters)." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: "Please enter a valid email address." }, { status: 400 });
    }
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 10 || cleanPhone.length > 13) {
      return NextResponse.json({ success: false, error: "Please enter a valid 10-digit Indian phone number." }, { status: 400 });
    }
    if (!message || message.length < 5) {
      return NextResponse.json({ success: false, error: "Please enter your inquiry message (at least 5 characters)." }, { status: 400 });
    }
    if (message.length > 2000) {
      return NextResponse.json({ success: false, error: "Message is too long (maximum 2000 characters)." }, { status: 400 });
    }

    const id = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const safeMsg = message.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const safeName = name.replace(/</g, "&lt;").replace(/>/g, "&gt;");

    try {
      await executeD1Query(`
        CREATE TABLE IF NOT EXISTS contact_inquiries (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          phone TEXT NOT NULL,
          order_id TEXT,
          subject TEXT,
          message TEXT NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await executeD1Query(
        `INSERT INTO contact_inquiries (id, name, email, phone, order_id, subject, message) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, safeName, email, cleanPhone, orderId || null, subject, safeMsg]
      );
    } catch (dbErr) {
      console.warn("Contact inquiry D1 warning:", dbErr);
    }

    // Forward notification email to store support desk
    await sendEmail({
      to: process.env.SMTP_USER || "support@vittaldigital.com",
      subject: `[Contact Inquiry] ${subject} - ${safeName}`,
      html: `<p><strong>Name:</strong> ${safeName}</p>
             <p><strong>Email:</strong> ${email}</p>
             <p><strong>Phone:</strong> ${cleanPhone}</p>
             <p><strong>Order ID:</strong> ${orderId || "N/A"}</p>
             <p><strong>Message:</strong><br/>${safeMsg}</p>`,
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      inquiryId: id,
      message: "Your inquiry has been received by our support team. We will reply within 2–4 business hours.",
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "Failed to submit inquiry" }, { status: 500 });
  }
}
