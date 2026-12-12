CREATE TYPE "public"."ReportCategory" AS ENUM('GAJI_TUNJANGAN', 'OPERASIONAL', 'MARKETING', 'INFRASTRUKTUR', 'PAJAK', 'INVESTASI', 'LAIN_LAIN');--> statement-breakpoint
CREATE TYPE "public"."ReportStatus" AS ENUM('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."ReportType" AS ENUM('INCOME', 'EXPENSE');--> statement-breakpoint
CREATE TYPE "public"."Role" AS ENUM('ADMIN', 'USER');--> statement-breakpoint
CREATE TABLE "FinancialReport" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"type" "ReportType" NOT NULL,
	"amount" double precision NOT NULL,
	"date" timestamp (3) NOT NULL,
	"status" "ReportStatus" DEFAULT 'DRAFT' NOT NULL,
	"category" "ReportCategory",
	"userId" text NOT NULL,
	"notes" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp_oauth_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"code" text,
	"access_token" text,
	"refresh_token" text,
	"code_challenge" text,
	"code_challenge_method" text,
	"client_id" text DEFAULT 'mcp-default-client',
	"redirect_uri" text,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "mcp_oauth_tokens_code_unique" UNIQUE("code"),
	CONSTRAINT "mcp_oauth_tokens_access_token_unique" UNIQUE("access_token"),
	CONSTRAINT "mcp_oauth_tokens_refresh_token_unique" UNIQUE("refresh_token")
);
--> statement-breakpoint
CREATE TABLE "User" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"role" "Role" DEFAULT 'USER' NOT NULL,
	"password" text DEFAULT 'Password123%' NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "User_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "FinancialReport" ADD CONSTRAINT "FinancialReport_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_oauth_tokens" ADD CONSTRAINT "mcp_oauth_tokens_user_id_User_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE no action;