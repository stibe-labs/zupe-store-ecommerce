import { NextRequest, NextResponse } from "next/server";
import { findUserByEmailAsync } from "@/lib/userStore";
import {
  verifyAdminCredentials,
  createAdminSessionToken,
  ADMIN_COOKIE_NAME,
} from "@/lib/adminAuth";
import {
  createUserSessionToken,
  USER_COOKIE_NAME,
} from "@/lib/userAuth";
import { verifyPassword, checkRateLimit, resetRateLimit } from "@/lib/passwordUtils";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email and password are required" },
        { status: 400 }
      );
    }

    const normEmail = (email || "").toLowerCase().trim();
    const clientIp = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
    const rlKey = `login:${normEmail}:${clientIp}`;
    const rl = await checkRateLimit(rlKey, 8, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many failed login attempts. Please try again in ${Math.ceil((rl.retryAfterSec || 900) / 60)} minutes.`,
        },
        { status: 429 }
      );
    }

    const configuredAdminEmail = (process.env.ADMIN_EMAIL || "admin@vittaldigital.com").toLowerCase().trim();

    // 1. Check if email matches SuperAdmin email
    const isAdminEmail =
      normEmail === configuredAdminEmail ||
      normEmail === "admin@vittaldigital.com" ||
      normEmail === "admin@zupestore.com";

    if (isAdminEmail) {
      const adminCheck = await verifyAdminCredentials(email, password);
      if (adminCheck.valid && adminCheck.email) {
        const token = await createAdminSessionToken(adminCheck.email);
        const res = NextResponse.json({
          success: true,
          redirect: "/admin",
          user: {
            id: "superadmin",
            name: adminCheck.name || "Turkiye Jam SuperAdmin",
            email: adminCheck.email,
            role: "admin",
          },
          token,
        });

        res.cookies.set({
          name: ADMIN_COOKIE_NAME,
          value: token,
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 7 * 24 * 60 * 60, // 7 days
          path: "/",
        });

        const userToken = await createUserSessionToken({
          id: "superadmin",
          name: adminCheck.name || "Turkiye Jam SuperAdmin",
          email: adminCheck.email,
          role: "admin",
        });

        res.cookies.set({
          name: USER_COOKIE_NAME,
          value: userToken,
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 7 * 24 * 60 * 60,
          path: "/",
        });

        return res;
      } else {
        return NextResponse.json(
          { success: false, error: "Invalid email or password" },
          { status: 401 }
        );
      }
    }

    // 2. Otherwise, check standard customer account
    const user = await findUserByEmailAsync(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { success: false, error: "Invalid email or password" },
        { status: 401 }
      );
    }

    await resetRateLimit(rlKey);

    const session = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role || "customer",
    };

    const userToken = await createUserSessionToken({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role || "customer",
    });

    const res = NextResponse.json({
      success: true,
      user: session,
      token: userToken,
    });

    res.cookies.set({
      name: USER_COOKIE_NAME,
      value: userToken,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60, // 30 days
      path: "/",
    });

    return res;
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Login failed" },
      { status: 500 }
    );
  }
}
