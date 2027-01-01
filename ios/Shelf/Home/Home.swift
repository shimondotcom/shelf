import Foundation
import Observation

/// Everything about the signed-in person's own books and loans, for My shelf, Lending and the number on its tab.
/// What was loaded last stays on the screen while it's refreshed.
@MainActor @Observable
final class Home {
    private(set) var books: [OwnBook]?
    private(set) var requests: [AskedFor]?
    private(set) var onTheWay: [OnTheWay] = []
    private(set) var borrowed: [Borrowed]?
    private(set) var past: [PastLoan]?
    private(set) var reading: [Reading]?
    private(set) var streak = 0
    private(set) var deposits: Deposits?
    private(set) var friends: [Friend]?
    private(set) var guests: [String: GuestLoan] = [:]
    private(set) var failed = false

    @ObservationIgnored let session: Session
    @ObservationIgnored private var partner: String?
    @ObservationIgnored private var visit = 0 // only the latest look counts, so nothing old, or someone else's, arrives late

    init(session: Session) { self.session = session }

    func clear() {
        visit += 1
        (books, requests, borrowed, past, reading, deposits, friends) = (nil, nil, nil, nil, nil, nil, nil)
        (onTheWay, streak, guests, partner, failed) = ([], 0, [:], nil, false)
    }

    var me: String { session.profile?.email ?? "" }
    private var shelf: [String] { [me, partner].compactMap { $0 }.filter { !$0.isEmpty } }

    func isMine(_ email: String?) -> Bool { !me.isEmpty && same(email, me) }
    func book(_ id: String?) -> OwnBook? { books?.first { $0.id == id } }
    var lent: [OwnBook] { (books ?? []).filter(\.isLent).sorted { ($0.due_date ?? "9") < ($1.due_date ?? "9") } }

    // MARK: The number on Lending (src/lib/navBadges.js): what still needs them, not how many loans there are

    var lateLent: Int { lent.filter { Day.isLate($0.due_date) }.count }
    var lateBorrowed: Int { (borrowed ?? []).filter { Day.isLate($0.due_date) }.count }
    var needsYou: Int { (requests?.count ?? 0) + lateLent + lateBorrowed }

    /// The website's rule (src/lib/openRequests.js): no answer yet, or a yes whose book hasn't changed hands.
    /// Lending it another way can leave its request approved, so the loans decide.
    nonisolated static func open(_ requests: [AskedFor], loans: [Loan], me: String) -> [AskedFor] {
        requests.filter { r in
            r.status == "pending" || (r.status == "approved" && same(r.owner_email, me)
                && !loans.contains { $0.book_id == r.book_id && same($0.borrower_email, r.requester_email) && ($0.created_date ?? "") >= (r.created_date ?? "") })
        }
    }

    // MARK: Loading

    func load() async {
        guard session.isSignedIn else { return }
        if session.profile == nil { await session.loadProfile() }
        guard !me.isEmpty else { failed = books == nil; return }
        visit += 1
        let now = visit
        partner = (try? await ShelfServer.partner(session: session)) ?? partner
        guard now == visit else { return }
        async let a: Void = loadBooks(now)
        async let b: Void = loadRequests(now)
        async let c: Void = loadBorrowed(now)
        async let d: Void = loadReading(now)
        async let e: Void = loadFriends(now)
        _ = await (a, b, c, d, e)
    }

    private func loadBooks(_ now: Int) async {
        struct Library: Decodable { var id: String }
        do {
            let libraries: [Library] = try await ShelfServer.rows("libraries", "id", where: ["owner_email": ShelfServer.anyOf(shelf)], session: session)
            var found: [OwnBook] = []
            if !libraries.isEmpty {
                found = try await ShelfServer.rows("books", OwnBook.columns, where: ["library_id": ShelfServer.anyOf(libraries.map(\.id))], most: 5000, session: session)
            }
            guard now == visit else { return }
            // The database leaves the other one's hidden books out already, except for admins.
            books = found.filter { !$0.isHidden || isMine($0.owner_email) }
            failed = false
            await loadGuests(now)
        } catch { if now == visit { failed = books == nil } }
    }

    private func loadGuests(_ now: Int) async {
        let out = lent
        guard !out.isEmpty else { guests = [:]; return }
        guard let found = try? await ShelfServer.rows("guest_loans", "book_id,guest_email,status,extra", where: ["book_id": ShelfServer.anyOf(out.map(\.id))], session: session, as: GuestLoan.self), now == visit else { return }
        // An earlier loan of the same book doesn't count.
        let current = found.filter { g in !g.isOver && out.contains { $0.id == g.book_id && same($0.borrower_email, g.guest_email) } }
        guests = Dictionary(current.map { ($0.book_id ?? "", $0) }) { newest, _ in newest }
    }

    private func loadRequests(_ now: Int) async {
        async let money = try? await ShelfServer.call("getMyDeposits", session: session, as: Deposits.self)
        do {
            let rows: [AskedFor] = try await ShelfServer.rows("lending_requests", AskedFor.columns, where: ["owner_email": ShelfServer.anyOf(shelf), "status": "in.(pending,approved)"], most: 100, session: session)
            let given = rows.filter { !$0.isPending }.compactMap(\.book_id)
            let loans: [Loan] = given.isEmpty ? [] : try await ShelfServer.rows("lending_history", "book_id,borrower_email,created_date", where: ["book_id": ShelfServer.anyOf(given)], most: 200, session: session)
            let known = await money
            guard now == visit else { return }
            if let known { deposits = known }
            requests = Self.open(rows, loans: loans, me: me)
        } catch { if now == visit, requests == nil { requests = [] } }
    }

    private func loadBorrowed(_ now: Int) async {
        struct Books: Decodable { var books: [Borrowed] }
        struct Requests: Decodable { var requests: [OnTheWay] }
        struct Loans: Decodable { var loans: [PastLoan] }
        async let having = try? await ShelfServer.call("getBorrowedBooks", session: session, as: Books.self)
        async let waiting = try? await ShelfServer.call("getMyRequests", session: session, as: Requests.self)
        async let before = try? await ShelfServer.call("getLendingHistory", session: session, as: Loans.self)
        let (a, b, c) = await (having, waiting, before)
        guard now == visit else { return }
        if let a { borrowed = a.books } else if borrowed == nil { borrowed = [] }
        if let b { onTheWay = b.requests.filter(\.isWorthShowing) }
        if let c { past = c.loans } else if past == nil { past = [] }
    }

    private func loadReading(_ now: Int) async {
        struct Answer: Decodable { var reading: [Reading]; var streak: Int? }
        guard let found = try? await ShelfServer.call("getMyReading", session: session, as: Answer.self), now == visit else { return }
        reading = found.reading
        streak = found.streak ?? 0
    }

    private func loadFriends(_ now: Int) async {
        struct Row: Decodable { var requester_email: String?; var requester_name: String?; var recipient_email: String?; var recipient_name: String? }
        let mine = "\"\(me)\""
        guard let rows = try? await ShelfServer.rows("connections", "requester_email,requester_name,recipient_email,recipient_name",
            where: ["status": "eq.accepted", "or": "(requester_email.eq.\(mine),recipient_email.eq.\(mine))"], session: session, as: Row.self), now == visit else { return }
        friends = rows.map { row in
            let (name, email) = isMine(row.requester_email) ? (row.recipient_name, row.recipient_email) : (row.requester_name, row.requester_email)
            return Friend(name: Person.name(name, email), email: email ?? "")
        }
        .filter { !$0.email.isEmpty }
        .sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
    }

    // MARK: Changing things: through the website's functions, then a fresh look

    func act(_ name: String, _ body: [String: Any]) async throws {
        try await ShelfServer.run(name, body, session: session)
        await load()
    }

    func ask<T: Decodable>(_ name: String, _ body: [String: Any], as type: T.Type = T.self) async throws -> T {
        let answer: T = try await ShelfServer.call(name, body, session: session)
        await load()
        return answer
    }
}
