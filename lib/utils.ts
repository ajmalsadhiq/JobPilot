import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const MATCH_THRESHOLD = 70;

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function parseLLMJson(content: string): unknown {
  let cleaned = content.trim();

  // Strip markdown code block wrappers if present (e.g. ```json ... ```)
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }

  cleaned = cleaned.trim();

  try {
    return JSON.parse(cleaned);
  } catch (error) {
    console.error("[parseLLMJson] JSON.parse failed. Raw content was:", content);

    // Attempt basic recovery for common LLM syntax defects:
    // 1. Single quotes on keys, e.g. 'key': or unquoted keys key:
    let fixed = cleaned;
    fixed = fixed.replace(/['"]?([a-zA-Z0-9_]+)['"]?\s*:/g, '"$1":');

    // 2. Trailing commas before closing brackets/braces
    fixed = fixed.replace(/,\s*([\]}])/g, "$1");

    try {
      return JSON.parse(fixed);
    } catch {
      throw error; // Throw the original parse error if recovery fails
    }
  }
}

