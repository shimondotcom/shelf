import PhotosUI
import SwiftUI

/// One of their own books: lend it, read it, take it back, or take it off the shelf.
struct OwnBookDetails: View {
    let id: String
    @Environment(Home.self) private var home
    @Environment(\.dismiss) private var dismiss
    @State private var lending = false
    @State private var waiting: Waiting?
    @State private var photo: PhotosPickerItem?
    @State private var work = Work()

    private struct Waiting: Decodable {
        struct Who: Decodable { var id: String; var name: String }
        var deleted: Bool
        var waiting: [Who]?

        var names: String { Array(Set((waiting ?? []).map { $0.name == "A member" ? t("A member") : $0.name })).sorted().joined(separator: ", ") }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                if let book = home.book(id) {
                    VStack(alignment: .leading, spacing: 20) {
                        head(book)
                        actions(book)
                        if let about = book.description, !about.isEmpty { Text(about).font(.callout) }
                        facts(book)
                        Button(t("Delete"), role: .destructive) { askToDelete() }.frame(maxWidth: .infinity).padding(.top, 8).disabled(work.busy)
                    }
                    .padding(20)
                }
            }
            .background(Color.paper)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button(t("Done")) { dismiss() } } }
        }
        .presentationDragIndicator(.visible)
        .sheet(isPresented: $lending) { if let book = home.book(id) { LendBook(book: book) } }
        .alert(t("Delete book?"), isPresented: Binding { waiting != nil } set: { if !$0 { waiting = nil } }, presenting: waiting) { shown in
            Button(t("Delete"), role: .destructive) { delete(shown) }
            Button(t("Cancel"), role: .cancel) {}
        } message: { shown in
            Text([t("\"{title}\" will be permanently removed from your library.", ["title": home.book(id)?.title ?? ""]),
                  shown.names.isEmpty ? nil : t("Waiting to borrow it: {names}. If you delete it, we'll let them know they can't.", ["names": shown.names])]
                .compactMap { $0 }.joined(separator: " "))
        }
        .onChange(of: photo) { _, picked in if let picked { addCover(picked) } }
        .problems(work)
    }

    private func head(_ book: OwnBook) -> some View {
        HStack(alignment: .top, spacing: 16) {
            Cover(title: book.title, author: book.author, url: book.cover_image).frame(width: 104, height: 156).clipShape(.rect(cornerRadius: 5)).shadow(radius: 4, y: 2)
            VStack(alignment: .leading, spacing: 6) {
                Text(book.title).font(.shelfTitle)
                if let author = book.author { Text(author).foregroundStyle(.secondary) }
                if book.isBeingRead { Label(t("Reading now"), systemImage: "book").font(.subheadline).foregroundStyle(Color.libraryGreen) }
                if book.cover_image == nil {
                    PhotosPicker(selection: $photo, matching: .images) { Label(t("Add cover"), systemImage: "camera") }.buttonStyle(.bordered).disabled(work.busy)
                }
            }
            Spacer(minLength: 0)
        }
    }

    @ViewBuilder
    private func actions(_ book: OwnBook) -> some View {
        if book.isLent {
            VStack(alignment: .leading, spacing: 10) {
                Text(book.borrower.isEmpty ? t("Out on Loan") : t("With {name}", ["name": book.borrower])).font(.headline)
                DueDate(day: book.due_date)
                LoanActions(book: book)
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading).onCard()
        } else {
            VStack(spacing: 10) {
                Button { lending = true } label: { Text(t("Lend Book")).wide() }.buttonStyle(.borderedProminent)
                // On a shared shelf, only whoever reads it says they're done. Hidden books are changed on the website.
                if !book.isHidden, !book.isBeingRead || home.isMine(book.readBy) {
                    Button { read(book) } label: { Text(book.isBeingRead ? t("Done reading") : t("Mark as Reading")).wide() }.buttonStyle(.bordered)
                }
            }
            .disabled(work.busy)
        }
    }

    @ViewBuilder
    private func facts(_ book: OwnBook) -> some View {
        let known: [(String, String?)] = [
            (t("Published"), book.published_year), (t("Publisher"), book.publisher), (t("Pages"), book.pages.map { Int($0).formatted(.number.grouping(.never)) }),
            (t("Language"), book.language.map { language($0) }), (t("Edition"), book.edition), (t("Binding"), book.binding), ("ISBN", book.isbn),
        ]
        let shown = known.filter { !($0.1 ?? "").isEmpty }
        if !shown.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Text(t("Details")).font(.shelfHeadline)
                ForEach(shown, id: \.0) { fact in
                    HStack(alignment: .firstTextBaseline) {
                        Text(fact.0).foregroundStyle(.secondary)
                        Spacer()
                        Text(fact.1 ?? "").multilineTextAlignment(.trailing).textSelection(.enabled)
                    }
                    .font(.subheadline)
                }
                if book.isGuess { Text(t("The edition is our best guess, so this copy may differ a little.")).font(.caption).foregroundStyle(.secondary) }
            }
        }
    }

    /// The catalogue has "eng", "en" or "English".
    private func language(_ code: String) -> String {
        code.count > 3 ? code : Locale(identifier: Strings.language).localizedString(forLanguageCode: code) ?? code
    }

    private func read(_ book: OwnBook) {
        work.run { try await home.act("updateReading", ["action": book.isBeingRead ? "finish" : "update", "book_id": book.id]) }
    }

    /// Whoever waits for it is named first.
    private func askToDelete() {
        work.run { waiting = try await ShelfServer.call("deleteBook", ["book_id": id, "check": true], session: home.session, as: Waiting.self) }
    }

    private func delete(_ shown: Waiting) {
        work.run {
            let answer = try await home.ask("deleteBook", ["book_id": id, "requests": (shown.waiting ?? []).map(\.id)], as: Waiting.self)
            // Someone asked for it just now, so ask again with their name.
            if answer.deleted { dismiss() } else { waiting = answer }
        }
    }

    /// The server cuts the front cover out of the photo and keeps only that (api/agent/cover.js).
    private func addCover(_ picked: PhotosPickerItem) {
        struct Answer: Decodable { var cover_image: String? }
        work.run {
            defer { photo = nil }
            guard let data = try await picked.loadTransferable(type: Data.self), let jpeg = Photo.jpeg(data, longest: 1600) else {
                work.problem = t("That photo couldn't be opened. Please try another.")
                return
            }
            do {
                _ = try await ShelfServer.call("cover", ["book_id": id, "photo": jpeg.base64EncodedString()], at: "agent", session: home.session, as: Answer.self)
                await home.load()
            } catch let error as ServerError where error.status == 422 {
                work.problem = t("We couldn't see the cover well enough. Take the photo from straight above, with the whole front cover showing and no glare.")
            }
        }
    }
}
