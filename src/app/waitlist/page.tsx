import WaitlistConsentForm from "@/features/ascend/access/WaitlistConsentForm";
import { isSignedIn } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "ASCEND · Coaching Waitlist",
  description: "Join the private ASCEND coaching availability waitlist.",
};

export default async function WaitlistPage() {
  return <WaitlistConsentForm signedIn={await isSignedIn()} />;
}
