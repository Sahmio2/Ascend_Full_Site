import AccessShell from "@/features/ascend/access/AccessShell";

export const metadata = {
  title: "ASCEND · Privacy notice",
  description: "What ASCEND collects, why, who sees it and how to have it corrected or deleted.",
};

/** Must be filled in before launch: clients confirm they have read this page. */
const CONTACT_EMAIL = "";

export default function PrivacyPage() {
  return (
    <AccessShell title="Privacy notice" description="" hideSideArt>
      <main className="access-account-layout access-document">
        <h1>Privacy notice</h1>
        <p>
          ASCEND by Sahmi El is an online coaching service. This page explains what we collect about you,
          why we need it and the choices you have.
        </p>

        <h2>What we collect</h2>
        <ul>
          <li><strong>Contact details:</strong> your first name, email address and WhatsApp number.</li>
          <li><strong>Coaching details:</strong> your age group, goals, height, weight, training, food, budget, sleep and daily routine.</li>
          <li><strong>What you record while coaching:</strong> workouts, meals, bodyweight, notes, pain reports and messages to Sahmi.</li>
          <li><strong>Health details you choose to share:</strong> such as pain, injuries, medical restrictions, medication, allergies or pregnancy. You can ask to discuss these privately instead of writing them down.</li>
          <li><strong>Payment records:</strong> the amount, date, reference and status of each payment, and your membership status. Paystack handles your card, and we never see the full card number.</li>
        </ul>

        <h2>Why we need it</h2>
        <ul>
          <li>To check that coaching is suitable and safe for you.</li>
          <li>To write your training and nutrition plan and review your progress.</li>
          <li>To sign you in, take payment and contact you about your coaching.</li>
        </ul>
        <p>We do not sell your information or use it for advertising.</p>

        <h2>Who can see it</h2>
        <p>
          Sahmi reads your answers to coach you. We also use companies that run parts of the service, and they
          handle only what they need for it: Paystack for payments, Resend for sign-in emails, and our website
          and database hosts. Some of them may store information outside Nigeria.
        </p>

        <h2>How long we keep it</h2>
        <p>
          We keep your information while you have an account. If you ask us to delete it, we will, except for
          payment records we must keep by law.
        </p>

        <h2>Your choices</h2>
        <p>You can ask us to:</p>
        <ul>
          <li>show you the information we hold about you</li>
          <li>correct anything that is wrong</li>
          <li>delete your information, or stop using your health details</li>
        </ul>
        <p>
          We may not be able to coach you safely without some health details. If you are unhappy with how we
          handle your information, you can complain to the Nigeria Data Protection Commission.
        </p>

        <h2>If you are 16 or 17</h2>
        <p>A parent or legal guardian must agree before paid coaching begins. We do not coach anyone under 16.</p>

        <h2>Cookies</h2>
        <p>
          We use only the cookies needed to keep you signed in. Your browser also remembers whether you chose
          light or dark mode. While you register, your answers are kept in your browser tab so that a refresh does not
          lose them, and are cleared once you verify your email or close the tab. We do not use advertising or tracking cookies.
        </p>

        <h2>Contact us</h2>
        <p>
          {CONTACT_EMAIL
            ? <>Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</>
            : "[Contact email to be added before launch]"}
        </p>
      </main>
    </AccessShell>
  );
}
