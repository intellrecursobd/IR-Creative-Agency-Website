import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const enquiries = sqliteTable("agency_enquiries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  requestKey: text("request_key").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  brand: text("brand").notNull().default(""),
  services: text("services").notNull(),
  budget: text("budget").notNull().default(""),
  deadline: text("deadline").notNull().default(""),
  brief: text("brief").notNull(),
  status: text("status").notNull().default("new"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  notificationSentAt: text("notification_sent_at"),
});

export const registrations = sqliteTable(
  "registrations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    originalName: text("original_name").notNull(),
    clanName: text("clan_name").notNull(),
    clanKey: text("clan_key").notNull(),
    phone: text("phone").notNull(),
    phoneKey: text("phone_key").notNull(),
    email: text("email").notNull(),
    emailKey: text("email_key").notNull(),
    socialProfile: text("social_profile").notNull(),
    accessCode: text("access_code").notNull(),
    partnerName: text("partner_name"),
    tentAddon: integer("tent_addon", { mode: "boolean" }).notNull().default(false),
    photoRequested: integer("photo_requested", { mode: "boolean" }).notNull().default(false),
    status: text("status").notNull().default("pending"),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("registrations_clan_key_unique").on(table.clanKey),
    uniqueIndex("registrations_email_key_unique").on(table.emailKey),
    uniqueIndex("registrations_phone_key_unique").on(table.phoneKey),
  ],
);

export const siteContent = sqliteTable("site_content", {
  id: text("id").primaryKey(),
  payload: text("payload").notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const adminLoginAttempts = sqliteTable("admin_login_attempts", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull().default(0),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const surveyLeads = sqliteTable("survey_leads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  requestKey: text("request_key"),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  business: text("business").notNull(),
  businessType: text("business_type").notNull().default(""),
  platform: text("platform").notNull(),
  domainStatus: text("domain_status").notNull().default(""),
  domainName: text("domain_name").notNull().default(""),
  license: text("license").notNull().default(""),
  social: text("social").notNull().default(""),
  siteType: text("site_type").notNull(),
  budget: text("budget").notNull(),
  timeline: text("timeline").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  sheetsSyncedAt: text("sheets_synced_at"),
  sheetsSyncError: text("sheets_sync_error"),
  notificationSentAt: text("notification_sent_at"),
  notificationError: text("notification_error"),
}, (table) => [uniqueIndex("survey_leads_request_key_unique").on(table.requestKey)]);

export const surveyRateLimits = sqliteTable(
  "survey_rate_limits",
  {
    key: text("key").primaryKey(),
    attempts: integer("attempts").notNull().default(1),
    createdAt: integer("created_at").notNull().default(sql`(unixepoch())`),
  },
  (table) => [index("survey_rate_limits_created_at_idx").on(table.createdAt)],
);
