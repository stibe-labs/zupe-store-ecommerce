import { NextRequest, NextResponse } from "next/server";
import { verifyOTPAsync } from "@/lib/otpService";
import { findUserByEmailAsync, updateUserPasswordAsync } from "@/lib/userStore";
import { hashPassword, validatePasswordStrength } from "@/lib/passwordUtils";

export async function POST(req: NextRequest) {
  try {
    const { email, otp, newPassword } = await req.json();
    const normEmail = String(email || "").toLowerCase().trim();
    const code = String(otp || "").trim();

    if (!normEmail || !code || !newPassword) {
      return NextResponse.json(
        { success: false, error: "Email, reset code, and new password are required." },
        { status: 400 }
      );
    }

    const pwCheck = validatePasswordStrength(String(newPassword));
    if (!pwCheck.valid) {
      return NextResponse.json({ success: false, error: pwCheck.error }, { status: 400 });
    }

    const otpCheck = await verifyOTPAsync(`reset:${normEmail}`, code);
    if (!otpCheck.valid) {
      return NextResponse.json({ success: false, error: otpCheck.message }, { status: 400 });
    }

    const user = await findUserByEmailAsync(normEmail);
    if (!user) {
      return NextResponse.json({ success: false, error: "Invalid or expired reset request." }, { status: 400 });
    }

    const updated = await updateUserPasswordAsync(normEmail, hashPassword(String(newPassword)));
    if (!updated) {
      return NextResponse.json({ success: false, error: "Could not update password." }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: "Password updated successfully. You can now sign in with your new password.",
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "Password reset failed" }, { status: 500 });
  }
}
