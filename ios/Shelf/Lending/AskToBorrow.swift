import SwiftUI

/// Asking for someone else's book. The rules, like sharing some of your own first, are the server's (requestBook).
struct AskToBorrow: View {
    let book: Book
    @Environment(Home.self) private var home
    @Environment(\.dismiss) private var dismiss
    @State private var due = Day.nextMonth()
    @State private var sent = false
    @State private var shareFirst = false
    @State private var adding = false
    @State private var work = Work()

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    BookLine(title: book.title, author: book.author, cover: book.cover_image) { Text(book.ownerLine) }
                    if sent {
                        words("paperplane.fill", t("Request sent!"), t("{ownerName} will be notified and can approve your request. You'll hear back once they respond.", ["ownerName": book.owner]))
                        Button { dismiss() } label: { Text(t("Done")).wide() }.buttonStyle(.borderedProminent)
                    } else if shareFirst {
                        words("books.vertical.fill", t("Your turn to share"), t("Take one photo of your shelf. As soon as your books are in, we'll send your request for this one."))
                        Button { adding = true } label: { Text(t("Add my books")).wide() }.buttonStyle(.borderedProminent)
                        Button { send(noBooks: true) } label: { Text(t("I have no books to lend")).wide() }.buttonStyle(.borderless).foregroundStyle(.secondary)
                    } else {
                        DatePicker(t("Expected Return Date"), selection: $due, in: Date.now..., displayedComponents: .date)
                        if let deposit = book.deposit, !deposit.isEmpty {
                            Label(t("Someone who doesn't know you will usually ask for a deposit, about {amount}. You save a card after they say yes, and it's charged only if the book never comes back.", ["amount": deposit]), systemImage: "checkmark.shield")
                                .font(.footnote).foregroundStyle(.secondary).padding(14).onCard()
                        }
                        Button { send() } label: { Text(t("Send Request")).wide() }.buttonStyle(.borderedProminent)
                    }
                }
                .disabled(work.busy)
                .padding(20)
            }
            .background(Color.paper)
            .navigationTitle(t("Ask to borrow"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { if !sent { ToolbarItem(placement: .cancellationAction) { Button(t("Cancel")) { dismiss() } } } }
        }
        .presentationDetents([.medium, .large])
        .sheet(isPresented: $adding) { AddBooks { send() } }
        .problems(work)
    }

    private func words(_ icon: String, _ title: String, _ text: String) -> some View {
        VStack(spacing: 10) {
            Image(systemName: icon).font(.system(size: 36)).foregroundStyle(Color.libraryGreen)
            Text(title).font(.shelfTitle)
            Text(text).foregroundStyle(.secondary).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
    }

    private func send(noBooks: Bool = false) {
        var body: [String: Any] = ["book_id": book.id, "due_date": Day.text(due)]
        if let name = home.session.profile?.full_name { body["borrower_name"] = name }
        if noBooks { body["no_books"] = true }
        work.run {
            do {
                try await home.act("requestBook", body)
                sent = true
            } catch let error as ServerError where error.code == "share_first" { shareFirst = true }
        }
    }
}
