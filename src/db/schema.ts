import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const sourceKind = pgEnum("source_kind", ["rss", "scrape"]);
export const keywordKind = pgEnum("keyword_kind", ["favorite", "negative"]);

export type SourceConfig = {
  /** Free-form per-source settings: subreddit, channelId, hnrss points, etc. */
  [key: string]: string | number | boolean | undefined;
};

export type ItemMeta = {
  points?: number;
  comments?: number;
  commentsUrl?: string;
  thumbnail?: string;
  views?: number;
  author?: string;
  categories?: string[];
};

export const sources = pgTable("sources", {
  id: serial("id").primaryKey(),
  kind: sourceKind("kind").notNull().default("rss"),
  name: text("name").notNull(),
  url: text("url").notNull(),
  config: jsonb("config").$type<SourceConfig>().notNull().default({}),
  enabled: boolean("enabled").notNull().default(true),
  lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const items = pgTable(
  "items",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    canonicalUrl: text("canonical_url").notNull().unique(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp("read_at", { withTimezone: true }),
    savedAt: timestamp("saved_at", { withTimezone: true }),
    meta: jsonb("meta").$type<ItemMeta>().notNull().default({}),
  },
  (t) => [
    index("items_published_idx").on(t.publishedAt),
    index("items_source_idx").on(t.sourceId),
    index("items_read_idx").on(t.readAt),
  ],
);

export const keywords = pgTable("keywords", {
  id: serial("id").primaryKey(),
  term: text("term").notNull(),
  kind: keywordKind("kind").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Source = typeof sources.$inferSelect;
export type NewSource = typeof sources.$inferInsert;
export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;
export type Keyword = typeof keywords.$inferSelect;
export type NewKeyword = typeof keywords.$inferInsert;
