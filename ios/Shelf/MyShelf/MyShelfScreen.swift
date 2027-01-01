import SwiftUI

/// The person's books on wooden shelves, and what they're reading above them.
struct MyShelfScreen: View {
    @Environment(Session.self) private var session
    @Environment(Home.self) private var home
    @State private var query = ""
    @State private var picked: OwnBook?
    @State private var adding = false

    private var found: [OwnBook] {
        let words = query.plain.split(separator: " ")
        return (home.books ?? []).filter { book in words.allSatisfy { "\(book.title) \(book.author ?? "")".plain.contains($0) } }
    }

    var body: some View {
        NavigationStack {
            Group {
                if session.isSignedIn { shelf } else if session.ready {
                    SignInFirst(title: t("My shelf"), icon: "books.vertical", text: t("Sign in to see your books."))
                } else { Color.clear }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.paper)
            .navigationTitle(t("My shelf"))
        }
        .sheet(item: $picked) { OwnBookDetails(id: $0.id) }
        .sheet(isPresented: $adding) { AddBooks() }
    }

    @ViewBuilder
    private var shelf: some View {
        if let books = home.books {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    ReadingNow()
                    if books.isEmpty { empty } else {
                        VStack(alignment: .leading, spacing: 12) {
                            count(books).padding(.horizontal, 18)
                            search.padding(.horizontal, 18)
                            if found.isEmpty { Text(t("No books match your filters.")).foregroundStyle(.secondary).frame(maxWidth: .infinity).padding(40) }
                            planks
                        }
                    }
                }
                .padding(.top, 6).padding(.bottom, 28)
            }
            .scrollDismissesKeyboard(.immediately)
            .refreshable { await home.load() }
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button { adding = true } label: { Image(systemName: "plus") }.accessibilityLabel(t("Add books"))
                }
            }
        } else if home.failed {
            VStack(spacing: 14) {
                Text(t("The books didn't load.")).foregroundStyle(.secondary)
                Button(t("Try again")) { Task { await home.load() } }.buttonStyle(.bordered)
            }
        } else { ProgressView() }
    }

    private func count(_ books: [OwnBook]) -> some View {
        let out = home.lent.count
        return Text(dotted([tn(books.count, "{count} book", "{count} books"), out > 0 ? t("{count} lent out", ["count": out.formatted()]) : nil]))
            .font(.subheadline).foregroundStyle(.secondary)
    }

    private var search: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
            TextField(t("Title or author"), text: $query).autocorrectionDisabled()
            if !query.isEmpty {
                Button { query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(.tertiary) }.accessibilityLabel(t("Clear"))
            }
        }
        .padding(.horizontal, 14).frame(height: 42).background(Color.card, in: .capsule).overlay { Capsule().stroke(.quaternary) }
    }

    private var planks: some View {
        let rows = stride(from: 0, to: found.count, by: 3).map { Array(found[$0..<min($0 + 3, found.count)]) }
        return LazyVStack(spacing: 0) {
            ForEach(rows, id: \.first?.id) { row in
                HStack(alignment: .bottom, spacing: 14) {
                    ForEach(row) { book in
                        Button { picked = book } label: { OwnOnShelf(book: book) }.buttonStyle(.plain)
                    }
                    ForEach(0..<(3 - row.count), id: \.self) { _ in Color.clear.aspectRatio(2 / 3, contentMode: .fit) }
                }
                .padding(.horizontal, 20).padding(.top, 22)
                Color.clear.frame(height: 16).onWood()
            }
        }
        .padding(.bottom, 20)
        .background(Color.wall)
    }

    private var empty: some View {
        VStack(spacing: 14) {
            Image(systemName: "books.vertical").font(.system(size: 44)).foregroundStyle(Color.libraryGreen)
            Text(t("Add your books")).font(.shelfTitle)
            Text(t("Add your books and share them with friends. It only takes a minute.")).foregroundStyle(.secondary).multilineTextAlignment(.center)
            Button { adding = true } label: { Text(t("Add books")).padding(.horizontal, 20).frame(minHeight: 32) }.buttonStyle(.borderedProminent)
        }
        .frame(maxWidth: .infinity).padding(36)
    }
}

private struct OwnOnShelf: View {
    let book: OwnBook

    /// What a book you can't lend right now says.
    private var note: String? {
        if book.isLent { return book.borrower.isEmpty ? t("Out on Loan") : t("With {name}", ["name": book.borrower]) }
        return book.isBeingRead ? t("Reading now") : nil
    }

    var body: some View {
        Color.clear.aspectRatio(2 / 3, contentMode: .fit)
            .overlay { Cover(title: book.title, author: book.author, url: book.cover_image) }
            .saturation(book.isLent ? 0.4 : 1)
            .overlay { if book.isLent { Color.wall.opacity(0.35) } }
            .overlay(alignment: .leading) {
                LinearGradient(colors: [.black.opacity(0.28), .clear], startPoint: .leading, endPoint: .trailing).frame(width: 7)
            }
            .overlay(alignment: .bottom) {
                if let note {
                    Text(note).font(.caption2.weight(.semibold)).lineLimit(1).foregroundStyle(.white).padding(.horizontal, 4)
                        .frame(maxWidth: .infinity, minHeight: 24).background(book.isLent ? Color.black.opacity(0.7) : Color.deepGreen)
                }
            }
            .overlay(alignment: .topTrailing) {
                if book.isNew, note == nil {
                    Text(t("New")).font(.caption2.weight(.semibold)).foregroundStyle(Color(uiColor: UIColor(hex: 0x4a3413)))
                        .padding(.horizontal, 7).padding(.vertical, 3).background(Color.marigold, in: .capsule).padding(5)
                }
            }
            .clipShape(.rect(cornerRadius: 4))
            .shadow(color: .black.opacity(0.35), radius: 4, x: 2, y: 2)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel([book.title, book.author, note].compactMap { $0 }.joined(separator: ", "))
    }
}
