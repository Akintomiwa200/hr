# Smart HR

Complete full-stack HR software dashboard built with **Next.js 16**, Prisma, and PostgreSQL. Designed for HR administrators, managers, supervisors, and employees.

## Project Structure

```
smart-hr/
├── app/                  # Next.js App Router (routes, layouts, API)
│   ├── (dashboard)/      # Protected dashboard pages
│   ├── (marketing)/      # Public marketing and landing pages
│   ├── api/              # API route handlers
│   ├── login/            # Authentication pages (login, signup, reset)
│   ├── layout.tsx        # Root layout
│   └── globals.css       # Tailwind CSS 4 styles
├── components/           # Reusable UI & feature components
├── hooks/                # Custom React hooks
├── lib/                  # Auth, Prisma client, and utility functions
├── prisma/               # Schema, migrations, and seed scripts
├── public/               # Static assets & icons
├── scripts/              # Database synchronization and maintenance scripts
├── DESIGN.md             # Design system specifications
└── next.config.ts        # Next.js configuration
```

## Features

- **Role-Based Access Control (RBAC)** — Granular permissions for Super Admin, Company Admin, HR, Account Officer, Manager, Supervisor, and Employee roles
- **Employee Management** — Directory, detailed profiles, departments, teams, branches, and organizational hierarchy
- **Attendance & Biometrics** — Live check-in/check-out tracking and ZKTeco biometric device integration
- **Leave Management** — Leave requests, approval/rejection workflows, leave policies, and allocation balances
- **Payroll & Deductions** — Salary management, allowances, bonuses, deductions, automated payslip generation (PDF), and employee loans
- **Recruitment & ATS** — Job postings, candidate pipeline stages, interview scheduling, and customizable email templates
- **Performance Reviews** — Appraisal cycles, KPI tracking, ratings, and structured feedback
- **Onboarding & Offboarding** — Checklist templates, assigned tasks, and document workflows
- **Document & Letter Management** — Company policies, employee file storage, contracts, and custom letter generation
- **Announcements & Messaging** — Organization broadcasts and bulk email/SMS messaging
- **Reports & Analytics** — Headcount, tenure, turnover, demographic, time-off, and audit trail reports

## Tech Stack

- **Next.js 16** (App Router, no `src/` directory)
- **React 19**
- **Tailwind CSS 4**
- **Prisma ORM 6** + PostgreSQL (`@prisma/adapter-pg`)
- **TypeScript 5**
- **pnpm** package manager
- **JWT Authentication** with `httpOnly` cookies

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL database
- [pnpm](https://pnpm.io/installation)

```bash
corepack enable
corepack prepare pnpm@latest --activate
```

### Installation

1. Clone repository and install dependencies:
   ```bash
   pnpm install
   ```

2. Configure environment variables in `.env`:
   ```env
   DATABASE_URL="postgresql://user:password@localhost:5432/smarthr?schema=public"
   DIRECT_URL="postgresql://user:password@localhost:5432/smarthr?schema=public"
   INDIRECT_INTERNAL_URL="postgresql://user:password@backup-host:5432/smarthr?schema=public"
   INDIRECT_EXTERNAL_URL="postgresql://user:password@backup-host:5432/smarthr?schema=public"
   JWT_SECRET="your-secure-jwt-secret"
   ```

3. Setup the database and seed the platform super admin:
   ```bash
   pnpm db:setup
   ```

4. Start the development server:
   ```bash
   pnpm dev
   ```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Platform Bootstrap

| Role | Email | Password |
|------|-------|----------|
| Super Admin | `superadmin@smarthr.com` | `password` |

Companies, departments, and staff are created directly within the application — no demo tenant data is seeded.

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start development server with automatic database schema sync |
| `pnpm dev:clean` | Clear Next.js cache and start development server |
| `pnpm dev:fresh` | Clear cache, re-sync database schema, and start development server |
| `pnpm build` | Create optimized production build |
| `pnpm start` | Start production server |
| `pnpm lint` | Run ESLint check |
| `pnpm db:setup` | Sync schema and seed initial Super Admin |
| `pnpm db:sync` | Sync Prisma schema migrations with database |
| `pnpm db:replicate -- --replace-target` | Copy the current PostgreSQL database into an indirect database URL (replaces matching objects on the target) |
| `pnpm db:push` | Push Prisma schema directly to database |
| `pnpm db:generate` | Generate Prisma client |

`DIRECT_URL` is Prisma's unpooled connection to the same primary database, not a second database. To make a one-time copy, set `INDIRECT_INTERNAL_URL` or `INDIRECT_EXTERNAL_URL` to the destination database and run `pnpm db:replicate -- --replace-target`. If both are configured, choose one explicitly, such as `pnpm db:replicate -- --target=INDIRECT_EXTERNAL_URL --replace-target`. The command requires the PostgreSQL `pg_dump` and `pg_restore` utilities. Review the target URL carefully: matching objects on the target will be replaced. For a later cutover, change `DATABASE_URL` (and `DIRECT_URL`, if used) to the destination database and run `pnpm db:sync` before starting the app. This is a snapshot copy, not continuous replication or automatic failover; use your database provider's managed replication/failover for live protection.

## License

MIT
