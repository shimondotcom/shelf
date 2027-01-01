import Foundation

/// Due dates are days without a time, like "2026-07-28" (src/lib/loanDates.js). They're read in the phone's own
/// time zone, so none shifts by a day.
enum Day {
    private static let calendar: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = .current; return c }()

    static func date(_ day: String?) -> Date? {
        let parts = (day ?? "").prefix(10).split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }

    static func text(_ date: Date) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", locale: Locale(identifier: "en_US_POSIX"), c.year!, c.month!, c.day!)
    }

    static func adding(_ days: Int, to date: Date = .now) -> Date { calendar.date(byAdding: .day, value: days, to: date) ?? date }
    static func nextMonth() -> Date { calendar.date(byAdding: .month, value: 1, to: .now) ?? .now }

    /// Whole days from today; below zero when it's late.
    static func left(_ day: String?, now: Date = .now) -> Int? {
        guard let due = date(day) else { return nil }
        return calendar.dateComponents([.day], from: calendar.startOfDay(for: now), to: calendar.startOfDay(for: due)).day
    }

    static func isLate(_ day: String?) -> Bool { (left(day) ?? 0) < 0 }

    static func status(_ day: String?) -> String {
        guard let left = left(day) else { return t("No due date") }
        switch left {
        case ..<(-1): return t("Overdue by {count} days", ["count": (-left).formatted()])
        case -1: return t("Overdue by 1 day")
        case 0: return t("Due today")
        case 1: return t("Due tomorrow")
        default: return t("{count} days left", ["count": left.formatted()])
        }
    }

    static func shown(_ date: Date) -> String {
        date.formatted(Date.FormatStyle(date: .abbreviated, time: .omitted, locale: Locale(identifier: Strings.language)))
    }

    static func shown(_ day: String?) -> String { date(day).map { shown($0) } ?? "" }
}
