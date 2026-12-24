import { differenceInCalendarDays, format } from "date-fns";
import { t } from "@/i18n";

// Due dates are stored as date-only strings ("2026-07-28"). Parse them as
// LOCAL dates (new Date("2026-07-28") would parse as UTC midnight and can
// shift the day depending on timezone).
export function parseDueDate(dueDate) {
  if (dueDate instanceof Date) return dueDate;
  const [y, m, d] = String(dueDate).split("T")[0].split("-").map(Number);
  return new Date(y, m - 1, d);
}

// A date as a date-only string, in the person's own timezone (toISOString would give the UTC day).
export const toDateOnly = (date) => format(date, "yyyy-MM-dd");

// Whole calendar days between today and the due date (negative = overdue).
export function daysUntilDue(dueDate) {
  return differenceInCalendarDays(parseDueDate(dueDate), new Date());
}

export function getDueStatusColor(dueDate) {
  const daysLeft = daysUntilDue(dueDate);
  if (daysLeft < 0) return "text-red-600 bg-red-50 border-red-200";
  if (daysLeft <= 3) return "text-amber-600 bg-amber-50 border-amber-200";
  return "text-green-600 bg-green-50 border-green-200";
}

export function getDueStatusText(dueDate) {
  const daysLeft = daysUntilDue(dueDate);
  if (daysLeft < -1) return t("Overdue by {count} days", { count: Math.abs(daysLeft) });
  if (daysLeft === -1) return t("Overdue by 1 day");
  if (daysLeft === 0) return t("Due today");
  if (daysLeft === 1) return t("Due tomorrow");
  return t("{count} days left", { count: daysLeft });
}