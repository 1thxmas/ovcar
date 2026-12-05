import fs from "node:fs";
import { z } from "zod";
import { formatMoney, type Currency } from "@/domain/money";
import { resolvePriceTokens } from "@/landers/tokens";
import type { Coupon } from "@/orders/coupon";
import { repoPath } from "@/repo-path";
import { STATUS_PROPERTY } from "@/vendors/klaviyo/payloads";

const EmailCopy = z.object({
  subject: z.string().min(1),
  preheader: z.string().min(1),
  greeting: z.string().min(1),
  body: z.array(z.string().min(1)).min(1),
  coupon: z.string().min(1),
  cta: z.string().min(1),
});
export type EmailCopy = z.infer<typeof EmailCopy>;

export const emailCopyPath = (locale: string) => `fixtures/task2/email.${locale}.json`;
export const readEmailCopy = (locale: string): EmailCopy => EmailCopy.parse(JSON.parse(fs.readFileSync(repoPath(emailCopyPath(locale)), "utf8")));

/** The conditional block as the Klaviyo template states it: the property decides, not a list export. */
export const COUPON_CONDITION = `{% if person|lookup:'${STATUS_PROPERTY}' == 'prospect' %}`;

export interface RenderedEmail {
  to: string;
  /** customer_status as the profile carries it when the email renders; null if the profile has none. */
  status: string | null;
  subject: string;
  preheader: string;
  greeting: string;
  paragraphs: string[];
  /** The coupon block, or null when the condition hides it. */
  coupon: { code: string; text: string } | null;
  cta: string;
}

export interface EmailCtx {
  locale: string;
  currency: Currency;
  priceOf: (product: string, pack: number) => number | undefined;
  coupon: Coupon;
  /** Fenced: the block shows only to prospects. By hand: the coupon is in every email. */
  mode: "fenced" | "hand";
  copy?: EmailCopy;
}

export function couponValueLabel(c: Coupon, currency: Currency, locale: string): string {
  if (c.type === "percent") return new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 }).format((c.valueBp ?? 0) / 10_000);
  return formatMoney(c.valueMinor ?? 0, currency, locale);
}

/** Render the campaign email for one profile. Copy holds no price literal; price and coupon tokens resolve here. */
export function renderEmail(profile: { email: string; firstName: string; properties: Record<string, unknown> }, ctx: EmailCtx): RenderedEmail {
  const copy = ctx.copy ?? readEmailCopy(ctx.locale);
  const fill = (s: string) =>
    resolvePriceTokens(s, ctx.priceOf, ctx.currency, ctx.locale)
      .replaceAll("{{first_name}}", profile.firstName)
      .replaceAll("{{coupon:code}}", ctx.coupon.code)
      .replaceAll("{{coupon:value}}", couponValueLabel(ctx.coupon, ctx.currency, ctx.locale));
  const status = typeof profile.properties[STATUS_PROPERTY] === "string" ? (profile.properties[STATUS_PROPERTY] as string) : null;
  const show = ctx.mode === "hand" || status === "prospect";
  return {
    to: profile.email,
    status,
    subject: fill(copy.subject),
    preheader: fill(copy.preheader),
    greeting: fill(copy.greeting),
    paragraphs: copy.body.map(fill),
    coupon: show ? { code: ctx.coupon.code, text: fill(copy.coupon) } : null,
    cta: fill(copy.cta),
  };
}
