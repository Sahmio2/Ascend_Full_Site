# ASCEND

The website for **ASCEND by Sahmi El**: the home page, sign-up and sign-in, membership payment, the private five-stage assessment, and Sahmi's pages for reviewing it and writing plans. Built with Next.js, React, TypeScript, Prisma and MySQL.

## Pages

| Path | What it is |
|---|---|
| `/` | Home page |
| `/register` | Sign-up |
| `/privacy` | Privacy notice. Set the contact email at the top of the file |
| `/login`, `/verify-email`, `/auth/recover` | Sign-in by emailed code, and account recovery |
| `/account`, `/account/membership` | Account status, payment and cancellation |
| `/client/billing/callback` | Where Paystack returns after a payment |
| `/waitlist` | Shown when coaching places are full |
| `/assessment` | Five-stage assessment, open once the membership is paid and no hold applies |
| `/coach/login`, `/coach/verify` | Coach sign-in by password and emailed code. No public page links to it |
| `/coach`, `/coach/clients/[id]` | Work waiting for Sahmi, all clients, submitted assessments, decisions on holds, and each client's training and meal plan |

Plans are saved as drafts while Sahmi writes them, and publishing one approves the client's assessment. The client then sees it at `/client`, which is made for phones: a computer shows a message instead. Sahmi's notes are never shown to clients. Clients log workouts, meals and bodyweight there and can message Sahmi, who reads and answers on the client's Activity tab. An exercise with a pain report stays on hold until Sahmi reviews it. The exercises and foods Sahmi can pick from are in `src/features/ascend/coach/planLibrary.ts`.

The assessment questions and safety rules are in `src/features/ascend/public-apply/assessment/assessmentData.ts`.

## Run it

Needs Node.js 22.12 or later and a MySQL or MariaDB database.

```bash
npm install
npx prisma generate
npm run db:setup              # shows the database changes
npm run db:setup -- --apply   # makes them
npm run dev                   # http://localhost:3000
```

Create the coach account, or change its password, with `npm run coach:set -- coach@example.com`. It must be a different email address from any client account.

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

The achievements are listed in `src/features/ascend/portal/achievements.json`. Workout totals are counted from finished workouts. The others show as earned only when an award is saved in the database, and there is no page for that yet.
