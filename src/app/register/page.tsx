import RegisterForm from "@/features/ascend/access/RegisterForm";
import { isSignedIn } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "ASCEND · Register for Coaching",
  description: "Create your ASCEND account and begin your private coaching assessment.",
};

export default async function RegisterPage() {
  return <RegisterForm signedIn={await isSignedIn()} />;
}
