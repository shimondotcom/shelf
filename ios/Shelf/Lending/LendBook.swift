import SwiftUI

/// Lending one of their books: to a friend, or to anyone by phone number or email.
struct LendBook: View {
    let book: OwnBook
    @Environment(Home.self) private var home
    @Environment(\.dismiss) private var dismiss
    @State private var friend: Friend?
    @State private var someoneElse = false
    @State private var byPhone = true
    @State private var name = ""
    @State private var phone = ""
    @State private var email = ""
    @State private var due = Day.nextMonth()
    @State private var invite: Invite?
    @State private var work = Work()

    private var friends: [Friend] { home.friends ?? [] }
    private var typing: Bool { someoneElse || friends.isEmpty }
    private var ready: Bool { typing ? !(byPhone ? phone : email).trimmingCharacters(in: .whitespaces).isEmpty : friend != nil }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    BookLine(title: book.title, author: book.author, cover: book.cover_image) { Text(book.author ?? "") }
                    if let invite { SendInvite(invite: invite, name: name) } else { form }
                }
                .padding(20)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Color.paper)
            .navigationTitle(t("Lend Book"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(invite == nil ? t("Cancel") : t("Done")) { dismiss() } } }
        }
        .problems(work)
    }

    @ViewBuilder
    private var form: some View {
        if !friends.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Text(t("Select a Friend")).font(.subheadline).foregroundStyle(.secondary)
                VStack(spacing: 0) {
                    ForEach(friends) { one in
                        choice(one.name, chosen: !someoneElse && friend == one) { friend = one; someoneElse = false }
                        Divider()
                    }
                    choice(t("Lend to someone else"), chosen: someoneElse) { someoneElse = true }
                }
                .onCard()
            }
        }
        if typing {
            VStack(alignment: .leading, spacing: 10) {
                TextField(t("Borrower's Name"), text: $name).textContentType(.name).field()
                Picker(t("How to reach them"), selection: $byPhone) {
                    Text(t("Phone number")).tag(true)
                    Text(t("Email")).tag(false)
                }
                .pickerStyle(.segmented)
                if byPhone {
                    TextField(t("Borrower's phone number"), text: $phone).keyboardType(.phonePad).field()
                    Text(t("Next, you send them a message on WhatsApp. When they confirm, the book is on their Shelf too and you're friends. It works whether or not they already use Shelf."))
                        .font(.footnote).foregroundStyle(.secondary)
                } else {
                    TextField(t("Borrower's Email"), text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().field()
                    Text(t("Not on Shelf yet? They'll get the book details and a link to confirm they received it, plus an invite to create an account."))
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
        }
        DatePicker(t("Expected Return Date"), selection: $due, in: Date.now..., displayedComponents: .date)
        Button(action: lend) { Text(t("Lend Book")).wide() }.buttonStyle(.borderedProminent).disabled(!ready || work.busy)
    }

    private func choice(_ words: String, chosen: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack { Text(words); Spacer(); if chosen { Image(systemName: "checkmark").foregroundStyle(Color.libraryGreen) } }
                .padding(14).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(chosen ? .isSelected : [])
    }

    private func lend() {
        struct Answer: Decodable { var invite: Invite? }
        var body: [String: Any] = ["book_id": book.id, "due_date": Day.text(due)]
        if typing {
            body["borrower_name"] = name.trimmingCharacters(in: .whitespaces)
            body[byPhone ? "borrower_phone" : "borrower_email"] = (byPhone ? phone : email).trimmingCharacters(in: .whitespaces)
        } else if let friend {
            body["borrower_name"] = friend.name
            body["borrower_email"] = friend.email
        }
        work.run {
            let answer = try await home.ask("lendBook", body, as: Answer.self)
            if let found = answer.invite { invite = found } else { dismiss() }
        }
    }
}

/// The message whoever has the book gets from the lender's own WhatsApp; Shelf never writes to the number.
struct SendInvite: View {
    let invite: Invite
    let name: String

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(t("One more step: send them this")).font(.shelfHeadline)
            Text(name.isEmpty ? t("The book is marked as lent. When they tap the link and press send, it's on their Shelf too and you're friends.")
                : t("The book is marked as lent. When {name} taps the link and presses send, it's on their Shelf too and you're friends.", ["name": name]))
                .font(.subheadline).foregroundStyle(.secondary)
            Text(invite.message).font(.subheadline).textSelection(.enabled).padding(14).frame(maxWidth: .infinity, alignment: .leading).onCard()
            Link(destination: invite.url) { Text(t("Send on WhatsApp")).wide() }.buttonStyle(.borderedProminent)
            ShareLink(item: invite.message) { Text(t("Share another way")).wide() }.buttonStyle(.bordered)
        }
    }
}
