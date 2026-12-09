import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";
import { verifyPassword } from "@/lib/password";
import { checkLimit, recordFailure, TooManyAttempts } from "@/lib/rateLimit";
import { decryptSecret, encryptSecret } from "@/lib/secretBox";
import {
  clearTwoStep,
  groupSecret,
  matchTotp,
  newRecoveryCodes,
  newTotpSecret,
  otpauthUri,
} from "@/lib/twoStep";

// Your own two-step sign-in. One endpoint, by action:
//   start   {password}  -> a new secret to add to the authenticator app (QR, link, key)
//   confirm {code}      -> turns two-step on once the app's code matches; returns recovery codes
//   codes   {password}  -> new recovery codes (the old ones stop working)
//   disable {password}  -> turns two-step off
// The password is asked for so someone at an unlocked phone can't change any of this.

export async function POST(request: NextRequest) {
  const auth = await apiUser();
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  const meta = requestMeta(request.headers);
  const body = await request.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const limitKeys = [`account:user:${user.id}`];

  async function passwordOk(): Promise<NextResponse | null> {
    try {
      await checkLimit(limitKeys);
    } catch (err) {
      if (err instanceof TooManyAttempts) return NextResponse.json({ error: err.message }, { status: 429 });
      throw err;
    }
    const password = typeof body.password === "string" ? body.password : "";
    if (await verifyPassword(password, user.passwordHash)) return null;
    await recordFailure(limitKeys);
    await record({ user }, "auth.signin_failed", { detail: "wrong password in two-step settings", meta });
    return NextResponse.json({ error: "Your password isn't right." }, { status: 400 });
  }

  switch (action) {
    case "start": {
      if (user.totpSecret) {
        return NextResponse.json({ error: "Two-step sign-in is already on." }, { status: 400 });
      }
      const denied = await passwordOk();
      if (denied) return denied;
      const secret = newTotpSecret();
      await prisma.user.update({ where: { id: user.id }, data: { totpPendingSecret: encryptSecret(secret) } });
      const uri = otpauthUri(secret, user.email);
      const qr = await QRCode.toDataURL(uri, { margin: 1, width: 240, errorCorrectionLevel: "M" });
      return NextResponse.json({ uri, qr, key: groupSecret(secret) });
    }

    case "confirm": {
      if (!user.totpPendingSecret) {
        return NextResponse.json({ error: "Start setting up two-step sign-in first." }, { status: 400 });
      }
      const step = matchTotp(decryptSecret(user.totpPendingSecret), String(body.code ?? ""), null);
      if (step === null) {
        return NextResponse.json(
          { error: "That code doesn't match. Check you added the newest FlipTally entry, and try the next code." },
          { status: 400 }
        );
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { totpSecret: user.totpPendingSecret, totpPendingSecret: null, totpEnabledAt: new Date(), totpLastStep: step },
      });
      const codes = await newRecoveryCodes(user.id);
      await record({ user }, "account.two_step_enabled", { meta });
      return NextResponse.json({ ok: true, recoveryCodes: codes });
    }

    case "codes": {
      if (!user.totpSecret) {
        return NextResponse.json({ error: "Two-step sign-in is off." }, { status: 400 });
      }
      const denied = await passwordOk();
      if (denied) return denied;
      const codes = await newRecoveryCodes(user.id);
      await record({ user }, "account.recovery_codes_new", { meta });
      return NextResponse.json({ ok: true, recoveryCodes: codes });
    }

    case "disable": {
      if (!user.totpSecret) {
        return NextResponse.json({ error: "Two-step sign-in is already off." }, { status: 400 });
      }
      const denied = await passwordOk();
      if (denied) return denied;
      await clearTwoStep(user.id);
      await record({ user }, "account.two_step_disabled", { meta });
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
}
