import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createId } from "@paralleldrive/cuid2";
import { and, desc, eq, gte, lt } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  financialReports,
  type ReportCategory,
  type ReportStatus,
  type ReportType,
} from "@/db";
import type { McpAuthenticatedUser } from "@/lib/mcp-auth";

export const PROTECTED_TOOLS = [
  "list_reports",
  "get_financial_summary",
  "create_report",
] as const;

export function isProtectedTool(toolName: string): boolean {
  return (PROTECTED_TOOLS as readonly string[]).includes(toolName);
}

function buildPeriodRange(year?: number, month?: number): {
  start?: Date;
  end?: Date;
} {
  if (!year && !month) {
    return {};
  }
  const targetYear = year ?? new Date().getFullYear();
  if (month) {
    return {
      start: new Date(targetYear, month - 1, 1),
      end: new Date(targetYear, month, 1),
    };
  }
  return {
    start: new Date(targetYear, 0, 1),
    end: new Date(targetYear + 1, 0, 1),
  };
}

function requireUser(user: McpAuthenticatedUser | null): McpAuthenticatedUser {
  if (!user) {
    throw new Error("Autentikasi diperlukan untuk mengakses tool ini.");
  }
  return user;
}

export function createFinanceMcpServer(
  user: McpAuthenticatedUser | null,
): McpServer {
  const server = new McpServer({
    name: "finance-reporting-mcp",
    version: "1.0.0",
  });

  server.registerTool(
    "get_app_info",
    {
      title: "Informasi Platform Finance Reporting",
      description:
        "Menampilkan ringkasan platform Finance Reporting, peran pengguna, dan daftar tool MCP yang tersedia. Gunakan tool ini saat pengguna bertanya 'aplikasi ini bisa apa' atau membutuhkan panduan fitur.",
      annotations: {
        readOnlyHint: true,
      },
    },
    async () => {
      const info = {
        platform: "Finance Reporting",
        description:
          "Platform pelaporan keuangan perusahaan untuk mencatat pemasukan (INCOME), pengeluaran (EXPENSE), memantau ringkasan laba/rugi, dan mengelola laporan keuangan per periode.",
        roles: ["ADMIN", "USER"],
        authenticatedAs: user
          ? { id: user.id, email: user.email, name: user.name, role: user.role }
          : null,
        tools: [
          {
            name: "get_app_info",
            access: "public",
            description: "Info platform dan daftar tool yang tersedia.",
          },
          {
            name: "list_reports",
            access: "protected",
            description:
              "Daftar laporan keuangan dengan filter opsional tahun, bulan, tipe, status, dan limit.",
          },
          {
            name: "get_financial_summary",
            access: "protected",
            description:
              "Ringkasan total pendapatan, pengeluaran, laba/rugi bersih, dan breakdown kategori untuk satu periode.",
          },
          {
            name: "create_report",
            access: "protected",
            description: "Membuat laporan keuangan baru.",
          },
        ],
      };

      return {
        content: [{ type: "text", text: JSON.stringify(info, null, 2) }],
      };
    },
  );

  server.registerTool(
    "list_reports",
    {
      title: "Daftar Laporan Keuangan",
      description:
        "Mengambil daftar laporan keuangan dari database dengan filter opsional periode (tahun/bulan), tipe (INCOME/EXPENSE), status, dan limit. Gunakan saat pengguna ingin melihat atau mencari transaksi/laporan keuangan.",
      inputSchema: {
        year: z.number().int().min(2000).max(2100).optional(),
        month: z.number().int().min(1).max(12).optional(),
        type: z.enum(["INCOME", "EXPENSE"]).optional(),
        status: z
          .enum(["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"])
          .optional(),
        limit: z.number().int().min(1).max(100).default(20),
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    async ({ year, month, type, status, limit }) => {
      const authUser = requireUser(user);
      const conditions = [];

      if (authUser.role !== "ADMIN") {
        conditions.push(eq(financialReports.userId, authUser.id));
      }

      const { start, end } = buildPeriodRange(year, month);
      if (start && end) {
        conditions.push(gte(financialReports.date, start));
        conditions.push(lt(financialReports.date, end));
      }

      if (type) {
        conditions.push(eq(financialReports.type, type as ReportType));
      }
      if (status) {
        conditions.push(eq(financialReports.status, status as ReportStatus));
      }

      const reports = await db.query.financialReports.findMany({
        where: conditions.length ? and(...conditions) : undefined,
        orderBy: desc(financialReports.date),
        limit: limit ?? 20,
        with: {
          user: { columns: { id: true, name: true, email: true } },
        },
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                count: reports.length,
                scope: authUser.role === "ADMIN" ? "ALL_USERS" : "OWN_REPORTS",
                reports,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_financial_summary",
    {
      title: "Ringkasan Keuangan Periode",
      description:
        "Menghitung ringkasan total pendapatan (INCOME), pengeluaran (EXPENSE), dan laba/rugi bersih (netProfit) untuk satu periode (tahun/bulan) atau keseluruhan. Gunakan saat pengguna meminta rekap atau ringkasan keuangan.",
      inputSchema: {
        year: z.number().int().min(2000).max(2100).optional(),
        month: z.number().int().min(1).max(12).optional(),
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    async ({ year, month }) => {
      const authUser = requireUser(user);
      const conditions = [];

      if (authUser.role !== "ADMIN") {
        conditions.push(eq(financialReports.userId, authUser.id));
      }

      const { start, end } = buildPeriodRange(year, month);
      if (start && end) {
        conditions.push(gte(financialReports.date, start));
        conditions.push(lt(financialReports.date, end));
      }

      const rows = await db
        .select({
          type: financialReports.type,
          amount: financialReports.amount,
          category: financialReports.category,
          status: financialReports.status,
        })
        .from(financialReports)
        .where(conditions.length ? and(...conditions) : undefined);

      let totalIncome = 0;
      let totalExpense = 0;
      const byCategory: Record<string, { income: number; expense: number }> = {};
      const byStatus: Record<string, number> = {};

      for (const row of rows) {
        if (row.type === "INCOME") {
          totalIncome += row.amount;
        } else {
          totalExpense += row.amount;
        }

        const cat = row.category ?? "LAIN_LAIN";
        if (!byCategory[cat]) {
          byCategory[cat] = { income: 0, expense: 0 };
        }
        if (row.type === "INCOME") {
          byCategory[cat].income += row.amount;
        } else {
          byCategory[cat].expense += row.amount;
        }

        byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
      }

      const summary = {
        period: {
          year: year ?? "ALL",
          month: month ?? "ALL",
        },
        scope: authUser.role === "ADMIN" ? "ALL_USERS" : "OWN_REPORTS",
        reportCount: rows.length,
        totalIncome,
        totalExpense,
        netProfit: totalIncome - totalExpense,
        byCategory,
        byStatus,
      };

      return {
        content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
      };
    },
  );

  server.registerTool(
    "create_report",
    {
      title: "Buat Laporan Keuangan Baru",
      description:
        "Membuat dan menyimpan laporan keuangan baru (pemasukan atau pengeluaran) ke database untuk pengguna yang sedang login. Gunakan saat pengguna meminta mencatat transaksi atau membuat laporan baru.",
      inputSchema: {
        title: z.string().min(1),
        description: z.string().optional(),
        type: z.enum(["INCOME", "EXPENSE"]),
        amount: z.number().positive(),
        date: z.string().min(1),
        status: z
          .enum(["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"])
          .default("DRAFT"),
        category: z
          .enum([
            "GAJI_TUNJANGAN",
            "OPERASIONAL",
            "MARKETING",
            "INFRASTRUKTUR",
            "PAJAK",
            "INVESTASI",
            "LAIN_LAIN",
          ])
          .optional(),
        notes: z.string().optional(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
      },
    },
    async ({
      title,
      description,
      type,
      amount,
      date,
      status,
      category,
      notes,
    }) => {
      const authUser = requireUser(user);
      const parsedDate = new Date(date);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new Error("Format tanggal tidak valid. Gunakan format ISO, misal 2026-12-12.");
      }

      const [created] = await db
        .insert(financialReports)
        .values({
          id: createId(),
          title,
          description: description ?? null,
          type: type as ReportType,
          amount,
          date: parsedDate,
          status: (status ?? "DRAFT") as ReportStatus,
          category: (category ?? null) as ReportCategory | null,
          userId: authUser.id,
          notes: notes ?? null,
        })
        .returning();

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                message: "Laporan keuangan berhasil dibuat.",
                report: created,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  return server;
}
