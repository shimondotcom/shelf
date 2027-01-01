import PhotosUI
import SwiftUI

/// A book about to go on the shelf. What the catalogue knows goes along as it came.
struct FoundBook: Identifiable, Equatable {
    private static let kept = ["title", "author", "description", "cover_image", "published_year", "publisher", "pages", "language", "subjects", "edition", "binding"]

    let id = UUID()
    var facts: [String: JSON]
    var isbn: String
    var isSure: Bool
    var isOwned: Bool
    var wanted: Bool
    var others: [[String: JSON]]

    var title: String { get { facts["title"]?.string ?? "" } set { facts["title"] = .text(newValue) } }
    var author: String { get { facts["author"]?.string ?? "" } set { facts["author"] = .text(newValue) } }
    var cover: String? { facts["cover_image"].flatMap { $0.isEmpty ? nil : $0.string } }

    /// One result of api/agent/scan.js or lookupBook.
    init(_ result: [String: JSON], isbn typed: String = "") {
        var guess: [String: JSON] = [:]
        if case .object(let asked)? = result["query"] { guess = asked }
        isSure = result["found"] == .flag(true)
        isOwned = result["owned"] == .flag(true)
        wanted = !isOwned
        facts = result.filter { Self.kept.contains($0.key) }
        for key in ["title", "author"] where facts[key]?.isEmpty ?? true { facts[key] = guess[key] }
        others = []
        if case .list(let list)? = result["matches"] {
            for case .object(let other) in list { others.append(other) }
        }
        isbn = [Self.number(result), guess["isbn"]?.string ?? "", typed].first { !$0.isEmpty } ?? ""
    }

    private static func number(_ facts: [String: JSON]) -> String { [facts["isbn13"], facts["isbn10"]].compactMap { $0?.string }.first { !$0.isEmpty } ?? "" }

    mutating func take(_ other: [String: JSON]) {
        facts = other.filter { Self.kept.contains($0.key) }
        isbn = Self.number(other)
        isSure = true
    }

    /// What createBook wants.
    var bookData: [String: Any] {
        var data = facts.filter { !$0.value.isEmpty }.mapValues(\.any)
        data["title"] = title.trimmingCharacters(in: .whitespacesAndNewlines)
        if !isbn.isEmpty { data["isbn"] = isbn }
        data["status"] = "available"
        data["qr_code_id"] = "shelf-\(id.uuidString.lowercased())"
        return data
    }
}

/// Adding books: one photo of several, the barcode of one, or its ISBN. Nothing is added before they've seen the list.
/// Without a location it goes on their shelf at home, which their first book makes.
struct AddBooks: View {
    var onAdded: () -> Void = {}
    @Environment(Home.self) private var home
    @Environment(\.dismiss) private var dismiss

    private enum Step: Equatable { case choose, working(String), review, done(Int, Int) }
    @State private var step = Step.choose
    @State private var books: [FoundBook] = []
    @State private var unread = 0
    @State private var problem: String?
    @State private var picked: PhotosPickerItem?
    @State private var photographing = false
    @State private var scanning = false
    @State private var isbn = ""
    @State private var task: Task<Void, Never>?

    private var wanted: [FoundBook] { books.filter { $0.wanted && !$0.title.trimmingCharacters(in: .whitespaces).isEmpty } }
    private var isDone: Bool { if case .done = step { true } else { false } }

    var body: some View {
        NavigationStack {
            Group {
                switch step {
                case .choose: choose
                case .working(let words):
                    VStack(spacing: 18) { ProgressView().controlSize(.large); Text(words).foregroundStyle(.secondary).multilineTextAlignment(.center) }.padding(40)
                case .review: review
                case .done(let added, let failed): done(added, failed)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.paper)
            .navigationTitle(t("Add books"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if !isDone {
                    ToolbarItem(placement: .cancellationAction) { Button(t("Cancel")) { task?.cancel(); dismiss() } }
                }
            }
        }
        .interactiveDismissDisabled(step != .choose)
        .onChange(of: picked) { _, item in
            guard let item else { return }
            picked = nil
            work { try await read((try? await item.loadTransferable(type: Data.self)).flatMap { Photo.jpeg($0, longest: 5000) }) }
        }
        .fullScreenCover(isPresented: $photographing) {
            Camera { image in
                photographing = false
                if let image { work { try await read(Photo.jpeg(image, longest: 5000)) } }
            }
            .ignoresSafeArea()
        }
        .fullScreenCover(isPresented: $scanning) {
            BarcodeScreen { code in
                scanning = false
                work { try await look(up: code) }
            }
        }
    }

    // MARK: How

    private var choose: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let problem {
                    Label(problem, systemImage: "exclamationmark.circle").font(.subheadline).padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.marigold.opacity(0.2), in: .rect(cornerRadius: 14))
                }
                VStack(alignment: .leading, spacing: 12) {
                    Label(t("A whole shelf"), systemImage: "books.vertical").font(.shelfHeadline)
                    Text(t("Lay up to 10 books flat, showing the covers or the barcodes on the backs. Or photograph one shelf of your bookcase (up to about 30 books), close enough to read the spines."))
                        .font(.subheadline).foregroundStyle(.secondary)
                    if Camera.exists {
                        Button { photographing = true } label: { Label(t("Take a photo"), systemImage: "camera").wide() }.buttonStyle(.borderedProminent)
                    }
                    PhotosPicker(selection: $picked, matching: .images) { Label(t("Choose a photo"), systemImage: "photo.on.rectangle").wide() }.buttonStyle(.bordered)
                }
                .padding(16).onCard()
                VStack(alignment: .leading, spacing: 12) {
                    Label(t("One book"), systemImage: "book").font(.shelfHeadline)
                    if BarcodeReader.exists {
                        Button { scanning = true } label: { Label(t("Scan Barcode"), systemImage: "barcode.viewfinder").wide() }.buttonStyle(.borderedProminent)
                    }
                    HStack {
                        TextField(t("Enter ISBN"), text: $isbn).keyboardType(.numbersAndPunctuation).autocorrectionDisabled().onSubmit(typed).field()
                        Button(t("Search"), action: typed).buttonStyle(.bordered).controlSize(.large).disabled(isbn.isEmpty)
                    }
                }
                .padding(16).onCard()
            }
            .padding(18)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private func typed() {
        guard let code = ISBN.read(isbn) else { problem = t("That isn't an ISBN. It's the number under the barcode, and has 10 or 13 digits."); return }
        work { try await look(up: code) }
    }

    /// Back to the start when it doesn't work out, with the reason.
    private func work(_ work: @escaping @MainActor () async throws -> Void) {
        problem = nil
        step = .working("")
        task = Task {
            do { try await work() } catch {
                guard !Task.isCancelled else { return }
                problem = error.localizedDescription
                step = .choose
            }
        }
    }

    private func read(_ jpeg: Data?) async throws {
        struct Scan: Decodable { var results: [[String: JSON]]?; var total: Int?; var unreadable_count: Int?; var shelf: Bool? }
        guard let jpeg else { throw ServerError.said(t("That photo couldn't be opened. Please try another.")) }
        step = .working(t("Uploading your photo…"))
        let path = try await ShelfServer.upload(jpeg, session: home.session)
        step = .working(t("Reading your books… this takes about half a minute."))
        let scan = try await ShelfServer.call("scan", ["image_path": path], at: "agent", session: home.session, as: Scan.self)
        try Task.checkCancellation()
        // Books lying flat get too small to read when there are more, as on the website.
        if scan.shelf != true, let total = scan.total, total > 20 {
            throw ServerError.said(t("We spotted around {count} books, which is a lot to read accurately. Please take a photo of 20 or fewer.", ["count": total.formatted()]))
        }
        let found = (scan.results ?? []).map { FoundBook($0) }
        if found.isEmpty { throw ServerError.said(t("We couldn't read any books in that photo. Try again closer, in good light, with the titles or the barcodes showing.")) }
        books = found
        unread = scan.shelf == true ? scan.unreadable_count ?? 0 : 0
        step = .review
    }

    private func look(up code: String) async throws {
        step = .working(t("Looking up book…"))
        let result = try await ShelfServer.call("lookupBook", ["isbn": code], session: home.session, as: [String: JSON].self)
        try Task.checkCancellation()
        var book = FoundBook(result, isbn: code)
        // They may be holding a second copy, so it's only pointed out.
        book.isOwned = (home.books ?? []).contains { $0.isbn == code || (!book.isbn.isEmpty && $0.isbn == book.isbn) }
        book.wanted = true
        books = [book]
        unread = 0
        step = .review
    }

    // MARK: What was found

    private var review: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(t("Take out what doesn't belong and fix what's wrong, then add them.")).font(.subheadline).foregroundStyle(.secondary)
                if unread > 0 {
                    Text(tn(unread, "We couldn't read {count} more book. Add it by title, or with a closer photo.", "We couldn't read {count} more books. Add them by title, or with a closer photo."))
                        .font(.footnote).foregroundStyle(.secondary)
                }
                ForEach($books) { FoundRow(book: $0) }
            }
            .padding(18)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom) {
            Button { work(add) } label: { Text(tn(wanted.count, "Add {count} book", "Add {count} books")).wide() }
                .buttonStyle(.borderedProminent).controlSize(.large).disabled(wanted.isEmpty).padding(14).background(.bar)
        }
    }

    private func add() async throws {
        let all = wanted
        var added = 0
        for (i, book) in all.enumerated() {
            step = .working(t("Adding book {current} of {total}…", ["current": (i + 1).formatted(), "total": all.count.formatted()]))
            if Task.isCancelled { break }
            do {
                try await ShelfServer.run("createBook", ["bookData": book.bookData, "allowDuplicate": true], session: home.session)
                added += 1
            } catch {} // counted as not added
        }
        await home.load()
        step = .done(added, all.count - added)
    }

    private func done(_ added: Int, _ failed: Int) -> some View {
        VStack(spacing: 14) {
            Image(systemName: added > 0 ? "checkmark.circle.fill" : "exclamationmark.circle").font(.system(size: 54)).foregroundStyle(Color.libraryGreen)
            Text(tn(added, "Added {count} book!", "Added {count} books!")).font(.shelfTitle)
            if failed > 0 { Text(t("{skipped} couldn't be added.", ["skipped": failed.formatted()])).foregroundStyle(.secondary) }
            Button { dismiss(); if added > 0 { onAdded() } } label: { Text(t("Done")).padding(.horizontal, 28).frame(minHeight: 32) }.buttonStyle(.borderedProminent)
        }
    }
}

private struct FoundRow: View {
    @Binding var book: FoundBook
    @State private var editing = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 12) {
                Cover(title: book.title, author: book.author, url: book.cover, small: true).frame(width: 46, height: 68).clipShape(.rect(cornerRadius: 4))
                VStack(alignment: .leading, spacing: 4) {
                    if editing || book.title.isEmpty {
                        TextField(t("Title"), text: $book.title).textFieldStyle(.roundedBorder)
                        TextField(t("Author"), text: $book.author).textFieldStyle(.roundedBorder)
                    } else {
                        Text(book.title).font(.subheadline.weight(.semibold))
                        if !book.author.isEmpty { Text(book.author).font(.footnote).foregroundStyle(.secondary) }
                    }
                    if book.isOwned { Label(t("Already on your shelf"), systemImage: "checkmark").font(.caption).foregroundStyle(.secondary) }
                    else if !book.isSure { Label(t("Needs review"), systemImage: "exclamationmark.circle").font(.caption.weight(.medium)).foregroundStyle(Color(uiColor: .clay)) }
                    if !editing, !book.title.isEmpty, book.wanted {
                        Button(t("Edit")) { editing = true }.font(.caption).buttonStyle(.borderless)
                    }
                }
                Spacer(minLength: 0)
                Toggle(book.title, isOn: $book.wanted).labelsHidden().tint(Color.libraryGreen)
            }
            .opacity(book.wanted ? 1 : 0.5)
            if !book.isSure, book.wanted, !book.others.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text(t("Did you mean…")).font(.caption).foregroundStyle(.secondary)
                    ForEach(Array(book.others.prefix(3).enumerated()), id: \.offset) { _, other in
                        Button { book.take(other) } label: {
                            Text([other["title"]?.string, other["author"]?.string].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                                .font(.footnote).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .buttonStyle(.bordered)
                    }
                }
            }
        }
        .padding(12).onCard()
    }
}
