/*
What this file does: Reusable Zod helpers and low-friction input primitives.
What calls it: Every feature-specific schema module under src/lib/validation/.
What it calls: Zod only.
Junior gotcha: Re-implementing trim and regex checks by hand leads to inconsistent validation across endpoints.
*/

import { z } from "zod";

export const trimmedString = (minLength = 1) =>
  z
    .string()
    .trim()
    .min(minLength, "Required");

export const emailSchema = z.string().trim().email("Must be a valid email address");

export const countryCodeSchema = z
  .string()
  .trim()
  .length(2, "Country code must be ISO-3166 alpha-2")
  .transform((value) => value.toUpperCase());

export const currencyCodeSchema = z
  .string()
  .trim()
  .length(3, "Currency code must be ISO-4217")
  .transform((value) => value.toUpperCase());

export const isoDateSchema = z.coerce.date();

export const positiveMoneySchema = z.coerce.number().positive("Must be greater than zero");

export const idSchema = z.string().trim().min(8, "Invalid identifier");
