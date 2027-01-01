import SwiftUI

/// Someone who asked for one of their books: say yes or no, then hand it over.
struct RequestRow: View {
    let request: AskedFor
    @Environment(Home.self) private var home
    @State private var open: Bool
    @State private var askForDeposit = false
    @State private var amount = ""
    @State private var changing = false // "Do you know them?", again
    @State private var declining = false
    @State private var note = ""
    @State private var work = Work()

    init(request: AskedFor) {
        self.request = request
        _open = State(initialValue: request.isPending)
    }

    private var name: String { request.name }
    private var known: String? { home.deposits?.known?[request.id] }
    private var deposit: Deposit? { home.deposits?.deposits.first { $0.role == "lender" && $0.lending_request_id == request.id && $0.status != "cancelled" } }
    private var waitsForCard: Bool { deposit?.status == "requested" }

    var body: some View {
        OpeningRow(open: $open) {
            VStack(alignment: .leading, spacing: 3) {
                Text(request.title).font(.subheadline.weight(.semibold)).lineLimit(open ? nil : 1)
                HStack(spacing: 0) {
                    Text(name).foregroundStyle(.secondary).lineLimit(1)
                    Text(verbatim: "·").foregroundStyle(.secondary).padding(.horizontal, 4)
                    Text(request.isPending ? t("Waiting for your answer") : t("Approved, not lent yet"))
                        .foregroundStyle(request.isPending ? Color(uiColor: .clay) : .secondary).fontWeight(request.isPending ? .semibold : .regular)
                }
                .font(.footnote)
            }
            .multilineTextAlignment(.leading)
        } content: {
            VStack(alignment: .leading, spacing: 12) {
                if let day = Day.date(request.due_date) {
                    Text(t("Requested until {dueDate}", ["dueDate": Day.shown(day)])).font(.footnote).foregroundStyle(.secondary)
                }
                if request.isPending, request.extra?.in_hand == true { Text(t("They scanned the sticker in the book, so they already have it.")).font(.subheadline) }
                if let words = request.notes, !words.isEmpty { Text("“\(words)”").font(.subheadline).italic().foregroundStyle(.secondary) }
                if request.isPending { answer } else { handOver }
                contact
            }
        }
        .problems(work)
        .sheet(isPresented: $declining) { decline }
    }

    // MARK: Yes or no

    @ViewBuilder
    private var answer: some View {
        if known == "unsure" || changing {
            VStack(alignment: .leading, spacing: 10) {
                Text(t("Do you know {name}? They joined Shelf with your invite link. If not, you can ask for a deposit. Only you see your answer.", ["name": name])).font(.subheadline)
                Flow {
                    Button(t("Yes, I know them")) { know(true) }.buttonStyle(.borderedProminent)
                    Button(t("No, I don't")) { know(false) }.buttonStyle(.bordered)
                }
            }
            .disabled(work.busy)
            Button(t("Decline"), role: .destructive) { declining = true }.font(.subheadline)
        } else {
            if known == "unknown" {
                HStack {
                    Text(t("You said you don't know {name}. Only you see this.", ["name": name]))
                    Button(t("Change answer")) { changing = true }.buttonStyle(.borderless)
                }
                .font(.footnote).foregroundStyle(.secondary)
            }
            // A reader nearby whom they don't know: with a deposit, unless they take it off (functions/shared/nearby.ts).
            let canAsk = known == "stranger" || known == "unknown"
            let usual = canAsk && request.extra?.nearby == true
            if let terms = home.deposits?.terms, canAsk, usual || askForDeposit {
                VStack(alignment: .leading, spacing: 10) {
                    Text([t("{name} saves a card before you hand the book over, and it's charged only if the book never comes back.", ["name": name]),
                          terms.damage == true ? t("If it comes back badly damaged, you can ask the borrower to pay for another copy. Their card is charged for that only if they agree.") : ""].filter { !$0.isEmpty }.joined(separator: " "))
                        .font(.footnote).foregroundStyle(.secondary)
                    HStack {
                        Text(terms.symbol)
                        TextField("", text: $amount).keyboardType(.numberPad).field().frame(width: 96).accessibilityLabel(t("Deposit amount"))
                        Button(t("Approve with a deposit")) { respond("approve", ["deposit_amount": Int(amount) ?? 0]) }
                            .buttonStyle(.borderedProminent).disabled(!(terms.min...terms.max).contains(Double(amount) ?? 0))
                    }
                }
                .onAppear { if amount.isEmpty { amount = "\(Int(terms.suggested))" } }
                .disabled(work.busy)
            }
            Flow {
                if usual { Button(t("Approve without a deposit")) { respond("approve") }.buttonStyle(.bordered) }
                else { Button(t("Approve Request")) { respond("approve") }.buttonStyle(.borderedProminent) }
                if canAsk, !usual, !askForDeposit, home.deposits?.terms != nil { Button(t("Ask for a deposit")) { askForDeposit = true }.buttonStyle(.bordered) }
                Button(t("Decline")) { declining = true }.buttonStyle(.bordered).tint(.secondary)
            }
            .disabled(work.busy)
        }
    }

    private func know(_ knows: Bool) {
        work.run {
            try await home.act("respondLendingRequest", ["request_id": request.id, "action": "know", "knows": knows])
            changing = false
        }
    }

    private func respond(_ action: String, _ more: [String: Any] = [:]) {
        work.run { try await home.act("respondLendingRequest", more.merging(["request_id": request.id, "action": action]) { $1 }) }
    }

    private var decline: some View {
        NavigationStack {
            Form {
                Section {
                    TextField(t("e.g. I've promised this book to someone else right now — try again next month!"), text: $note, axis: .vertical).lineLimit(3...6)
                } header: {
                    Text(t("{requesterName} will be notified about \"{title}\". You can add a short note to let them know why (optional).", ["requesterName": name, "title": request.title]))
                        .textCase(nil).font(.subheadline)
                }
                Section {
                    Button(request.isPending ? t("Decline Request") : t("Cancel Loan"), role: .destructive) {
                        declining = false
                        respond("reject", ["note": String(note.trimmingCharacters(in: .whitespacesAndNewlines).prefix(300))])
                    }
                    Button(t("Keep Request")) { declining = false }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Color.paper)
            .navigationTitle(request.isPending ? t("Decline this request?") : t("Cancel this loan?"))
            .navigationBarTitleDisplayMode(.inline)
        }
        .presentationDetents([.medium, .large])
    }

    // MARK: After a yes

    @ViewBuilder
    private var handOver: some View {
        if let deposit, let amount = deposit.amount_text {
            Link(waitsForCard ? t("{amount} deposit: waiting for a card", ["amount": amount]) : t("{amount} deposit ready: you can hand it over", ["amount": amount]), destination: deposit.page).font(.footnote.weight(.medium))
        }
        if !waitsForCard {
            PlanView(request: request.id, plan: request.extra?.handover, isLender: true, name: name, known: request.extra?.nearby == true ? "unknown" : known,
                     isStranger: home.friends.map { all in !all.contains { same($0.email, request.requester_email) } } ?? false)
        }
        Flow {
            Button(t("Mark as Lent")) { respond("handover") }.buttonStyle(.borderedProminent).disabled(waitsForCard)
            Button(t("Cancel")) { declining = true }.buttonStyle(.bordered).tint(.secondary)
        }
        .disabled(work.busy)
    }

    @ViewBuilder
    private var contact: some View {
        let email = Person.shown(request.requester_email)
        let digits = (request.requester_phone ?? "").filter(\.isNumber)
        if !email.isEmpty || !digits.isEmpty {
            HStack(spacing: 18) {
                if !digits.isEmpty {
                    if request.requester_phone_type == "whatsapp" {
                        Link(destination: URL(string: "https://wa.me/\(digits)")!) { Label("WhatsApp", systemImage: "message") }
                    } else {
                        Link(destination: URL(string: "tel:+\(digits)")!) { Label(t("Call"), systemImage: "phone") }
                    }
                }
                if let mail = URL(string: "mailto:\(ShelfServer.escaped(email))"), !email.isEmpty { Link(destination: mail) { Label(t("Message"), systemImage: "envelope") } }
            }
            .font(.footnote.weight(.medium))
        }
    }
}

/// A book they asked for: no answer yet, or a yes and how to get it.
struct OnTheWayRow: View {
    let request: OnTheWay
    @Environment(Home.self) private var home
    @State private var open = true
    @State private var cancelling = false
    @State private var work = Work()

    var body: some View {
        OpeningRow(open: $open) {
            VStack(alignment: .leading, spacing: 3) {
                Text(request.title).font(.subheadline.weight(.semibold)).lineLimit(open ? nil : 1)
                Text(request.status == "pending" ? t("Waiting for {name} to answer", ["name": request.owner]) : t("{name} said yes", ["name": request.owner]))
                    .font(.footnote).foregroundStyle(.secondary)
            }
            .multilineTextAlignment(.leading)
        } content: {
            VStack(alignment: .leading, spacing: 12) {
                if request.status != "pending" {
                    PlanView(request: request.id, plan: request.handover, isLender: false, name: request.owner,
                             wasAsked: !(request.handover_checks?["borrower"] ?? JSON.none).isEmpty)
                }
                Button(t("Cancel request")) { cancelling = true }.buttonStyle(.borderless).font(.subheadline).foregroundStyle(.secondary).disabled(work.busy)
            }
        }
        .confirmationDialog(t("Cancel your request?"), isPresented: $cancelling, titleVisibility: .visible) {
            Button(t("Cancel request"), role: .destructive) { work.run { try await home.act("cancelBorrowRequest", ["request_id": request.id]) } }
            Button(t("Keep Request"), role: .cancel) {}
        } message: { Text(t("{name} will hear that you no longer need \"{title}\".", ["name": request.owner, "title": request.title])) }
        .problems(work)
    }
}
