import { z } from 'zod';

/**
 * Proactive Communication — config schema (Vault YAML).
 *
 */
export const ProactiveConfigSchema = z.object({
  enabled: z.boolean().default(false),
  timezone: z.literal('Europe/Istanbul'),
  channels: z.object({
    briefing: z.object({
      enabled: z.boolean(),
      cron: z.string().min(1),
      chat_id: z.union([z.number().int(), z.string()]),
      include_active_tasks: z.boolean(),
      include_backlog_top_n: z.number().int().min(0).max(10),
      include_ecosystem_snapshot: z.boolean(),
      include_night_events_section: z.boolean(),
    }),
    digest: z.object({
      enabled: z.boolean(),
      cron: z.string().min(1),
      chat_id: z.union([z.number().int(), z.string()]),
      include_completed_tasks: z.boolean(),
      include_archived_items: z.boolean(),
      include_key_events: z.boolean(),
    }),
  }),
  dispatch: z.object({
    max_attempts: z.number().int().min(1).max(10),
    base_backoff_ms: z.number().int().min(100).max(60_000),
    self_heal_threshold: z.number().int().min(1).max(10),
    fallback_to_plain_text_on_md_error: z.boolean(),
  }),
  observability: z.object({
    pino_level: z.enum(['debug', 'info', 'warn', 'error']),
    prometheus_counter: z.string().min(1),
  }),
  /**
   * Muneral project id → the name the owner reads. The names live only in the
   * deployed config file. A missing or malformed list must not stop the
   * messages: every project is then «Другие направления».
   */
  project_names: z.record(z.string(), z.string()).optional().catch(undefined),
});

export type ProactiveConfig = z.infer<typeof ProactiveConfigSchema>;

export type ProactiveKind = 'briefing' | 'digest';

export type DispatchOutcome = 'sent' | 'skipped' | 'failed';

export interface DispatchResult {
  status: DispatchOutcome;
  reason?: string;
  messageId?: number;
}

export interface DispatchInput {
  kind: ProactiveKind;
  text: string;
  chatId: number | string;
  runDate: string;
  /** `null` sends plain text. Absent means MarkdownV2. */
  parseMode?: 'MarkdownV2' | null;
}

export interface ComposedMessage {
  text: string;
  sections: string[];
  /** `null` sends plain text. Absent means MarkdownV2. */
  parseMode?: 'MarkdownV2' | null;
}
