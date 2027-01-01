import SwiftUI

struct LentRow: View {
    let book: OwnBook
    @State private var open = false

    var body: some View {
        OpeningRow(open: $open) {
            BookLine(title: book.title, author: book.author, cover: book.cover_image, open: open) {
                Text(book.borrower.isEmpty ? t("Unknown") : t("With {name}", ["name": book.borrower]))
                DueDate(day: book.due_date)
            }
        } content: { LoanActions(book: book) }
    }
}

/// What a lender can do about a book that is out.
struct LoanActions: View {
    let book: OwnBook
    @Environment(Home.self) private var home
    @State private var returning = false
    @State private var extending = false
    @State private var invite: Invite?
    @State private var said: String?
    @State private var work = Work()

    private var deposit: Deposit? { home.deposits?.deposits.first { $0.role == "lender" && $0.book_id == book.id && $0.isOpen } }
    /// Lent by phone number or email, and not on their account yet.
    private var waitsForThem: Bool { home.guests[book.id].map { !$0.isClaimed } ?? false }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let deposit, let amount = deposit.amount_text { Link(t("Deposit: {amount}", ["amount": amount]), destination: deposit.page).font(.footnote) }
            Flow {
                Button(t("Mark Returned")) { returning = true }.buttonStyle(.borderedProminent)
                if waitsForThem { Button(t("Send on WhatsApp")) { getInvite() }.buttonStyle(.bordered) }
                if !(book.borrower_email ?? "").isEmpty, !Person.shown(book.borrower_email).isEmpty || !waitsForThem {
                    Button(t("Send Reminder")) { remind() }.buttonStyle(.bordered)
                }
                Button(t("Extend Lending Period")) { extending = true }.buttonStyle(.bordered)
            }
            .disabled(work.busy)
            if let said { Text(said).font(.footnote).foregroundStyle(.secondary) }
        }
        .confirmationDialog(t("Mark as returned?"), isPresented: $returning, titleVisibility: .visible) {
            Button(t("Mark Returned")) { work.run { try await home.act("returnBook", ["book_id": book.id]) } }
            Button(t("Cancel"), role: .cancel) {}
        } message: {
            Text(t("Confirm that \"{title}\" has been returned by {borrowerName}.", ["title": book.title, "borrowerName": book.borrower.isEmpty ? t("the borrower") : book.borrower]))
        }
        .sheet(isPresented: $extending) { MoreTime(title: book.title, due: book.due_date, asking: false) { day, note in
            try await home.act("extendLoan", ["book_id": book.id, "new_due_date": day, "note": note])
        } }
        .sheet(item: $invite) { found in
            ScrollView { SendInvite(invite: found, name: (book.borrower_name ?? "").contains("@") ? "" : book.borrower_name ?? "").padding(20) }
                .background(Color.paper).presentationDetents([.medium, .large]).presentationDragIndicator(.visible)
        }
        .problems(work)
    }

    private func getInvite() {
        work.run { invite = try await ShelfServer.call("getLoanInvite", ["book_id": book.id], session: home.session, as: Invite.self) }
    }

    private func remind() {
        struct Answer: Decodable { var sent: JSON? }
        work.run {
            let answer = try await ShelfServer.call("sendLoanReminder", ["book_id": book.id], session: home.session, as: Answer.self)
            said = Reminder.words(answer.sent, name: book.borrower)
        }
    }
}

extension Invite: Identifiable { var id: String { message } }

enum Reminder {
    static func words(_ sent: JSON?, name: String) -> String {
        switch sent ?? JSON.flag(false) {
        case .text("later"): t("Shelf doesn't send reminders on Shabbat or Jewish holidays, so {name} gets it afterwards.", ["name": name])
        case .text("already"): t("{name} already got a reminder today.", ["name": name])
        case .none, .flag(false): t("We can't reach {name} right now, so it's best to ask them yourself.", ["name": name])
        default: t("✓ Reminder sent to {name}", ["name": name])
        }
    }
}

struct BorrowedRow: View {
    let book: Borrowed
    @Environment(Home.self) private var home
    @State private var open = false
    @State private var returning = false
    @State private var asking = false
    @State private var said: String?
    @State private var work = Work()

    private var isReading: Bool { home.reading?.contains { $0.book_id == book.id } ?? false }

    var body: some View {
        OpeningRow(open: $open) {
            BookLine(title: book.title, author: book.author, cover: book.cover_image, open: open) {
                Text(t("Borrowed from {name}", ["name": book.owner]))
                DueDate(day: book.due_date)
                if let said { Text(said) }
            }
        } content: {
            Flow {
                Button(t("Mark as Returned")) { returning = true }.buttonStyle(.borderedProminent)
                Button(t("Request more time")) { asking = true }.buttonStyle(.bordered)
                if !isReading {
                    Button(t("I'm reading this")) { work.run { try await home.act("updateReading", ["action": "update", "book_id": book.id]) } }.buttonStyle(.bordered)
                }
            }
            .disabled(work.busy)
        }
        .confirmationDialog(t("Mark as returned?"), isPresented: $returning, titleVisibility: .visible) {
            Button(t("Mark as Returned")) { giveBack() }
            Button(t("Cancel"), role: .cancel) {}
        } message: { Text(t("Confirm that you've returned \"{title}\" to its owner.", ["title": book.title])) }
        .sheet(isPresented: $asking) { MoreTime(title: book.title, due: book.due_date, asking: true) { day, note in
            try await home.act("handleExtensionRequest", ["action": "request", "book_id": book.id, "book_title": book.title, "library_id": book.library_id ?? "", "requested_due_date": day, "reason": note])
            said = t("{ownerName} needs to approve it. The new due date will only update once they do — we'll notify you.", ["ownerName": book.owner])
        } }
        .problems(work)
    }

    private func giveBack() {
        struct Answer: Decodable { var awaiting_owner: Bool? }
        work.run {
            // With a deposit, the owner confirms the return before the loan closes.
            if try await home.ask("returnBook", ["book_id": book.id], as: Answer.self).awaiting_owner == true { said = t("Waiting for the owner to confirm the return") }
        }
    }
}

/// A later day to bring a book back: given by the lender, or asked for by the borrower.
struct MoreTime: View {
    let title: String
    let due: String?
    let asking: Bool
    let send: @MainActor (String, String) async throws -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var day = Date.now
    @State private var note = ""
    @State private var work = Work()

    private var first: Date { Day.adding(1, to: max(.now, Day.date(due) ?? .now)) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if due != nil { LabeledContent(t("Due Date"), value: Day.shown(due)) }
                    DatePicker(t("New due date"), selection: $day, in: first..., displayedComponents: .date)
                }
                Section { TextField(asking ? t("Reason (optional)") : t("Note to borrower (optional)"), text: $note, axis: .vertical).lineLimit(2...5) }
            }
            .scrollContentBackground(.hidden)
            .background(Color.paper)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(t("Cancel")) { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(asking ? t("Send Request") : t("Save")) { work.run { try await send(Day.text(day), note); dismiss() } }.disabled(work.busy)
                }
            }
        }
        .presentationDetents([.medium, .large])
        .onAppear { day = Day.adding(13, to: first) }
        .problems(work)
    }
}

struct PastLoans: View {
    let loans: [PastLoan]
    @State private var all = false

    var body: some View {
        if loans.isEmpty {
            Text(t("Books you lend or borrow show up here once they're returned.")).font(.subheadline).foregroundStyle(.secondary)
                .padding(16).frame(maxWidth: .infinity, alignment: .leading).onCard()
        }
        ForEach(all ? loans : Array(loans.prefix(10))) { PastRow(loan: $0) }
        if !all, loans.count > 10 { Button(t("Show all {count}", ["count": loans.count.formatted()])) { all = true } }
    }
}

private struct PastRow: View {
    let loan: PastLoan
    @Environment(Home.self) private var home
    @State private var open = false

    var body: some View {
        OpeningRow(open: $open) {
            BookLine(title: loan.title, author: loan.author, cover: loan.cover_image, open: open) {
                Text(loan.isLent ? t("Lent to {name}", ["name": loan.person]) : t("Borrowed from {name}", ["name": loan.person]))
                Text([Day.shown(loan.returned_date), (loan.days_late ?? 0) > 0 ? t("{daysOverdue}d late", ["daysOverdue": Int(loan.days_late ?? 0).formatted()]) : t("On time")].filter { !$0.isEmpty }.joined(separator: " · "))
            }
        } content: {
            VStack(alignment: .leading, spacing: 14) {
                if loan.isLent {
                    if let stars = loan.book_rating { Stars(label: t("The book"), given: stars) }
                    Stars(label: loan.borrower_rating == nil ? t("Rate Borrower") : t("The borrower"), given: loan.borrower_rating) { try await rate("borrower", $0) }
                    if let stars = loan.lender_rating { Stars(label: t("You as a lender"), given: stars) }
                } else {
                    Stars(label: loan.book_rating == nil ? t("How was the book?") : t("Your rating of the book"), given: loan.book_rating) {
                        try await home.act("rateBook", ["loan_id": loan.id, "rating": $0])
                    }
                    Stars(label: loan.lender_rating == nil ? t("Rate the lender") : t("The lender"), given: loan.lender_rating) { try await rate("lender", $0) }
                    if let stars = loan.borrower_rating { Stars(label: t("You as a borrower"), given: stars) }
                }
            }
        }
    }

    private func rate(_ whom: String, _ stars: Int) async throws {
        try await home.act("submitReview", ["lending_history_id": loan.id, "about": whom, "rating": stars])
    }
}

/// Stars someone gave, or stars to give: picked first and then sent, because the other person is told about theirs.
private struct Stars: View {
    let label: String
    let given: Double?
    var onSend: (@MainActor (Int) async throws -> Void)?
    @State private var picked = 0
    @State private var work = Work()

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.footnote).foregroundStyle(.secondary)
            if let given {
                HStack(spacing: 2) { ForEach(1...5, id: \.self) { star($0, full: Double($0) <= given.rounded()) } }
                    .font(.footnote).accessibilityElement(children: .ignore).accessibilityLabel("\(Int(given.rounded())) / 5")
            } else if let onSend {
                HStack(spacing: 2) {
                    ForEach(1...5, id: \.self) { n in
                        Button { picked = n } label: { star(n, full: n <= picked).font(.title3).frame(width: 40, height: 40) }
                            .buttonStyle(.plain).accessibilityLabel("\(n) / 5").accessibilityAddTraits(n == picked ? .isSelected : [])
                    }
                    if picked > 0 { Button(t("Save")) { work.run { try await onSend(picked) } }.buttonStyle(.borderedProminent).disabled(work.busy) }
                }
            }
        }
        .problems(work)
    }

    private func star(_ n: Int, full: Bool) -> some View {
        Image(systemName: full ? "star.fill" : "star").foregroundStyle(full ? Color.marigold : Color.secondary)
    }
}
