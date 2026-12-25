# ASCEND

The website for **ASCEND by Sahmi El**: the home page, sign-up and sign-in, membership payment, and the private five-stage assessment. Built with Next.js, React, TypeScript, Prisma and MySQL.

## Pages

| Path | What it is |
|---|---|
| `/` | Home page |
| `/register` | Sign-up |
| `/login`, `/verify-email`, `/auth/recover` | Sign-in by emailed code, and account recovery |
| `/account`, `/account/membership` | Account status, payment and cancellation |
| `/client/billing/callback` | Where Paystack returns after a payment |
| `/waitlist` | Shown when coaching places are full |
| `/assessment` | Five-stage assessment, open once the membership is paid and no hold applies |

The assessment questions, screens and safety rules are in `src/features/ascend/public-apply/assessment/assessmentData.ts`.

## Run it

Needs Node.js 22.12 or later and a MySQL or MariaDB database.

```bash
npm install
npx prisma generate
npm run db:setup              # shows the database changes
npm run db:setup -- --apply   # makes them
npm run dev                   # http://localhost:3000
```

Settings go in `.env`:

| Name | Purpose |
|---|---|
| `DATABASE_URL` | `mysql://USER:PASSWORD@HOST:PORT/DATABASE` |
| `APP_ORIGIN` | The site's address, such as `http://localhost:3000` |
| `DATABASE_TLS` | `true` if the database host supports it |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sign-in emails. Without them, local development prints the code in the terminal |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_PLAN_CODE` | Payments |

## Check it

```bash
npm run typecheck
npm test          # needs the database
npm run build
```

The database still has tables for the client portal and Coach Studio, which were removed from the code. No page reads or writes them.
