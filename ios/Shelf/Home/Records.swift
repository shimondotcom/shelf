import Foundation

// What a signed-in person sees of their own books and loans: rows they may read in the database, and the answers
// of the website's functions.

enum Person {
    /// People who signed up by texting Dewey have a made-up address that means nothing to anyone (src/lib/personName.js).
    static func shown(_ email: String?) -> String {
        let email = email ?? ""
        return email.lowercased().hasSuffix("@phone.shelf.is") ? "" : email
    }

    static func name(_ name: String?, _ email: String? = nil) -> String {
        let known = [shown(name), shown(email)].first { !$0.isEmpty }
        return known ?? ((name ?? "").isEmpty && (email ?? "").isEmpty ? "" : t("Someone from WhatsApp"))
    }
}

func same(_ a: String?, _ b: String?) -> Bool { (a ?? "").lowercased() == (b ?? "").lowercased() }

/// A book on the person's own shelf, or on the shelf of whoever they share it with.
struct OwnBook: Decodable, Identifiable, Hashable {
    static let columns = "id,created_date,library_id,isbn,title,author,description,cover_image,published_year,publisher,pages,language,edition,binding,status,owner_email,borrower_email,borrower_name,due_date,read_by_email,extra"

    var id: String
    var created_date: String?
    var library_id: String?
    var isbn: String?
    var title: String
    var author: String?
    var description: String?
    var cover_image: String?
    var published_year: String?
    var publisher: String?
    var pages: Double?
    var language: String?
    var edition: String?
    var binding: String?
    var status: String?
    var owner_email: String?
    var borrower_email: String?
    var borrower_name: String?
    var due_date: String?
    var read_by_email: String?
    var extra: [String: JSON]?

    var isLent: Bool { status == "checked_out" }
    var isHidden: Bool { extra?["only_me"] == .flag(true) }
    var isBeingRead: Bool { status == "personal" && !isHidden }
    var readBy: String? { read_by_email ?? owner_email }
    var borrower: String { Person.name(borrower_name, borrower_email) }
    /// Nobody has seen its ISBN, so the edition is a guess (server/agent/bookDetails.js).
    var isGuess: Bool { extra?["needs_isbn"] == .flag(true) && !(isbn ?? publisher ?? published_year ?? "").isEmpty }

    var isNew: Bool { (created_date ?? "") > Day.text(Day.adding(-7)) }
}

/// A request for one of their books that still needs them.
struct AskedFor: Decodable, Identifiable {
    static let columns = "id,created_date,book_id,book_title,status,due_date,notes,requester_email,requester_name,requester_phone,requester_phone_type,owner_email,extra"

    var id: String
    var created_date: String?
    var book_id: String?
    var book_title: String?
    var status: String?
    var due_date: String?
    var notes: String?
    var requester_email: String?
    var requester_name: String?
    var requester_phone: String?
    var requester_phone_type: String?
    var owner_email: String?
    var extra: Extra?

    struct Extra: Decodable { var handover: Plan?; var nearby: Bool?; var in_hand: Bool? }

    var isPending: Bool { status == "pending" }
    var name: String { Person.name(requester_name, requester_email) }
    var title: String { book_title ?? t("Untitled book") }
}

struct Loan: Decodable { var book_id: String?; var borrower_email: String?; var created_date: String? }

/// How a book changes hands (functions/shared/handover.ts). The text can hold an address and a door code: it is
/// shown in the plan and never logged or kept on the phone.
struct Plan: Decodable, Equatable {
    var how: String? // "pickup" or "meet"
    var by: String? // "lender" or "borrower"
    var text: String?
    var agreed: Bool?
    var photo: String?
}

/// A book they asked for and don't have yet.
struct OnTheWay: Decodable, Identifiable {
    var id: String
    var updated_date: String?
    var book_id: String?
    var book_title: String?
    var status: String?
    var handover: Plan?
    var handover_checks: [String: JSON]?
    var owner_name: String?

    var owner: String { owner_name.flatMap { $0.isEmpty || $0 == "A member" ? nil : $0 } ?? t("A member") }
    var title: String { book_title ?? t("Untitled book") }
    /// An old yes that led nowhere isn't worth showing.
    var isWorthShowing: Bool { status == "pending" || handover != nil || (updated_date ?? "") > Day.text(Day.adding(-60)) }
}

struct Borrowed: Decodable, Identifiable {
    var id: String
    var title: String
    var author: String?
    var cover_image: String?
    var due_date: String?
    var owner_name: String?
    var library_id: String?

    var owner: String { owner_name.flatMap { $0.isEmpty ? nil : $0 } ?? t("The owner") }
}

struct PastLoan: Decodable, Identifiable {
    var id: String
    var role: String
    var book_title: String?
    var author: String?
    var cover_image: String?
    var person_name: String?
    var returned_date: String?
    var days_late: Double?
    var book_rating: Double?
    var borrower_rating: Double?
    var lender_rating: Double?

    var isLent: Bool { role == "lender" }
    var title: String { book_title.flatMap { $0.isEmpty ? nil : $0 } ?? t("Untitled book") }
    var person: String { person_name.flatMap { $0.isEmpty ? nil : $0 } ?? t("Unknown") }
}

struct Reading: Decodable, Identifiable {
    var row: String?
    var book_id: String?
    var title: String
    var author: String?
    var cover_image: String?
    var page: Int?
    var pages: Int?
    var percent: Int?

    /// A book only marked as being read has no row of its own yet.
    var id: String { [row, book_id].compactMap { $0 }.first { !$0.isEmpty } ?? title }

    private enum CodingKeys: String, CodingKey { case row = "id", book_id, title, author, cover_image, page, pages, percent }
}

struct Deposit: Decodable, Identifiable {
    var id: String
    var role: String?
    var status: String?
    var lending_request_id: String?
    var book_id: String?
    var amount_text: String?
    var damage: Bool?

    var page: URL { URL(string: "\(Settings.site)/deposit/\(id)")! }
    /// Still about a book that is out.
    var isOpen: Bool { damage != true && ["active", "claimed", "disputed", "charging", "charge_failed"].contains(status ?? "") }
}

struct Deposits: Decodable {
    struct Terms: Decodable { var symbol: String; var min: Double; var max: Double; var suggested: Double; var damage: Bool? }
    var enabled: Bool
    var deposits: [Deposit]
    var terms: Terms?
    var known: [String: String]? // how well they know whoever is asking, by request: friend, unsure, stranger, unknown
}

/// A book lent to a phone number or an email that isn't an account yet (functions/shared/loanLinks.ts).
struct GuestLoan: Decodable {
    var book_id: String?
    var guest_email: String?
    var status: String?
    var extra: [String: JSON]?

    var isOver: Bool { status == "returned" || status == "cancelled" }
    var isClaimed: Bool { !(extra?["claimed_at"] ?? JSON.none).isEmpty }
}

struct Friend: Hashable, Identifiable { var name: String; var email: String; var id: String { email } }

struct Invite: Decodable, Hashable {
    var message: String
    var phone: String?

    /// Opens WhatsApp with the message typed in, in the chat with that number when there is one.
    var url: URL {
        let to = phone.map { "phone=\($0.filter(\.isNumber))&" } ?? ""
        return URL(string: "https://api.whatsapp.com/send?\(to)text=\(ShelfServer.escaped(message))")!
    }
}
