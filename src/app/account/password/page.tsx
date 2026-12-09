import { requireUser } from "@/lib/auth";
import PasswordForm from "./PasswordForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Change password · FlipTally" };

export default async function ChangePasswordPage() {
  const { user } = await requireUser({ allowPasswordChange: true });
  return <PasswordForm forced={user.mustChangePassword} />;
}
