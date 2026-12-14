import { NextRequest, NextResponse } from "next/server";
import { generateOTPAsync } from "@/lib/otpService";
import { findUserByEmailAsync } from "@/lib/userStore";
import { sendEmail } from "@/lib/mailer";
import { checkRateLimit } from "@/lib/passwordUtils";

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();
    const normEmail = String(email || "").toLowerCase().trim();
    if (!normEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail)) {
      return NextResponse.json({ success: false, error: "Valid email is required" }, { status: 400 });
    }

    const clientIp = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
    const rl = await checkRateLimit(`forgot:${normEmail}:${clientIp}`, 5, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many reset requests. Please try again later." },
        { status: 429 }
      );
    }

    const user = await findUserByEmailAsync(normEmail);
    if (user) {
      const otp = await generateOTPAsync(`reset:${normEmail}`);
      await sendEmail({
        to: normEmail,
        subject: "Vittal Digital Password Reset Code",
        html: `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;">
          <h2>Reset Your Password</h2>
          <p>Use this one-time verification code to reset your Vittal Digital password (expires in 15 minutes):</p>
          <p style="font-size:28px;font-weight:bold;letter-spacing:6px;color:#061B2B;">${otp}</p>
        </div>`,
      }).catch(() => {});
    }

    // Uniform response prevents user enumeration
    return NextResponse.json({
      success: true,
      message: "If an account exists for that email, a one-time reset code has been sent (valid for 15 minutes).",
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "Failed to send reset code" }, { status: 500 });
  }
}
