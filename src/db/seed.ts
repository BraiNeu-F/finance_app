import "dotenv/config";
import bcrypt from "bcryptjs";
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";
import { db, financialReports, users } from "./index";

async function main() {
  console.log("🌱 Seeding finance-app...");

  const email = "admin@kodingkeliling.com";
  const hashedPassword = await bcrypt.hash("Password123%", 10);

  const existing = await db.query.users.findFirst({
    where: eq(users.email, email),
  });

  let adminId: string;

  if (existing) {
    adminId = existing.id;
    await db
      .update(users)
      .set({
        password: hashedPassword,
        name: "Admin Koding Keliling",
        role: "ADMIN",
      })
      .where(eq(users.id, existing.id));
    console.log(`  ✓ Admin diperbarui: ${email}`);
  } else {
    adminId = createId();
    await db.insert(users).values({
      id: adminId,
      email,
      name: "Admin Koding Keliling",
      password: hashedPassword,
      role: "ADMIN",
    });
    console.log(`  ✓ Admin dibuat: ${email}`);
  }

  const existingReports = await db.query.financialReports.findMany({
    where: eq(financialReports.userId, adminId),
    limit: 1,
  });

  if (existingReports.length === 0) {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();

    await db.insert(financialReports).values([
      {
        id: createId(),
        title: "Pendapatan Proyek Web & Konsultasi Q1",
        description: "Pembayaran termin proyek pengembangan platform SaaS",
        type: "INCOME",
        amount: 45000000,
        date: new Date(year, month, 5),
        status: "APPROVED",
        category: "INVESTASI",
        userId: adminId,
        notes: "Transfer bank BCA - Lunas",
      },
      {
        id: createId(),
        title: "Gaji & Tunjangan Tim Engineering",
        description: "Penggajian bulanan tim developer dan UI/UX",
        type: "EXPENSE",
        amount: 22500000,
        date: new Date(year, month, 10),
        status: "APPROVED",
        category: "GAJI_TUNJANGAN",
        userId: adminId,
        notes: "Payroll bulanan",
      },
      {
        id: createId(),
        title: "Sewa Server & Infrastruktur Cloud",
        description: "Biaya hosting DomaiNesia, database PostgreSQL, dan domain",
        type: "EXPENSE",
        amount: 3200000,
        date: new Date(year, month, 12),
        status: "APPROVED",
        category: "INFRASTRUKTUR",
        userId: adminId,
        notes: "Tagihan bulanan infrastruktur",
      },
      {
        id: createId(),
        title: "Kampanye Iklan Digital",
        description: "Promosi media sosial dan search engine marketing",
        type: "EXPENSE",
        amount: 4500000,
        date: new Date(year, month, 15),
        status: "SUBMITTED",
        category: "MARKETING",
        userId: adminId,
        notes: "Menunggu verifikasi invoice",
      },
      {
        id: createId(),
        title: "Lisensi Software & Lisensi SaaS Tahunan",
        description: "Pendapatan lisensi enterprise klien korporat",
        type: "INCOME",
        amount: 28000000,
        date: new Date(year, month, 18),
        status: "APPROVED",
        category: "OPERASIONAL",
        userId: adminId,
        notes: "Invoice #INV-2026-018",
      },
    ]);
    console.log("  ✓ 5 contoh FinancialReport ditambahkan untuk admin");
  } else {
    console.log("  ✓ Contoh FinancialReport untuk admin sudah ada, dilewati");
  }

  console.log(
    "  ✓ Kategori: GAJI_TUNJANGAN, OPERASIONAL, MARKETING, INFRASTRUKTUR, PAJAK, INVESTASI, LAIN_LAIN",
  );
  console.log("✅ Seeding selesai!");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});