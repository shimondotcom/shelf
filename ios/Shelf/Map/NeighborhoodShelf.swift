import SwiftUI

/// Everyone's books in one neighborhood, on wooden planks: one plank a person, however many books, because a
/// second one with the same name looks like a second shelf.
struct NeighborhoodShelf: View {
    private struct Answer: Decodable { var books: [Book] }

    let area: Neighborhood
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @State private var books: [Book]?
    @State private var failed = false
    @State private var query = ""
    @State private var picked: Book?

    private var planks: [[Book]] {
        let words = query.plain.split(separator: " ")
        let found = (books ?? []).filter { book in words.allSatisfy { "\(book.title) \(book.author ?? "")".plain.contains($0) } }
        return Dictionary(grouping: found) { $0.shelf ?? 0 }.sorted { $0.key < $1.key }.map(\.value)
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            ScrollView {
                if books != nil, planks.isEmpty {
                    Text(query.isEmpty ? t("No books here right now.") : t("No books match your filters.")).foregroundStyle(.secondary).padding(48)
                }
                LazyVStack(spacing: 6) {
                    ForEach(planks, id: \.first?.id) { Plank(books: $0, picked: picked) { picked = $0 } }
                }
                .padding(.bottom, 24)
            }
            .overlay {
                if failed {
                    VStack(spacing: 14) {
                        Text(t("The books didn't load.")).foregroundStyle(.secondary)
                        Button(t("Try again")) { Task { await load() } }.buttonStyle(.bordered)
                    }
                } else if books == nil { ProgressView() }
            }
        }
        .background(Color.wall)
        .task { await load() }
        .sheet(item: $picked) { book in
            BookDetails(book: book).presentationDetents([.fraction(0.42), .large]).presentationDragIndicator(.visible)
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(area.title).font(.system(.title, design: .serif).weight(.medium))
                    Text([area.place, tn(area.shelves.count, "{count} shelf", "{count} shelves"), tn(area.books, "{count} book", "{count} books")].filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.subheadline).opacity(0.85)
                }
                Spacer()
                Button { dismiss() } label: { Image(systemName: "xmark").font(.headline).frame(width: 44, height: 44) }
                    .accessibilityLabel(t("Back to the map"))
            }
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").opacity(0.7)
                TextField("", text: $query, prompt: Text(t("Title or author")).foregroundStyle(Color.cream.opacity(0.7)))
                    .autocorrectionDisabled()
                    .accessibilityLabel(t("Title or author"))
            }
            .padding(.horizontal, 14).frame(height: 42).background(.white.opacity(0.15), in: .capsule)
        }
        .foregroundStyle(Color.cream)
        .tint(Color.cream)
        .padding(.horizontal, 18).padding(.top, 8).padding(.bottom, 14)
        .background(Color.deepGreen.ignoresSafeArea(edges: .top))
    }

    private func load() async {
        failed = false
        do {
            let found: Answer = try await ShelfServer.call("nearbyShelves", ["action": "books", "id": area.id], session: session)
            books = found.books
        } catch { failed = true }
    }
}

private struct Plank: View {
    let books: [Book]
    let picked: Book?
    let onPick: (Book) -> Void

    var body: some View {
        VStack(spacing: 0) {
            ScrollView(.horizontal) {
                LazyHStack(alignment: .bottom, spacing: 10) {
                    ForEach(books) { book in
                        Button { onPick(book) } label: { OnShelf(book: book) }
                            .buttonStyle(.plain)
                            .offset(y: picked?.id == book.id ? -10 : 0)
                            .animation(.snappy, value: picked?.id)
                            .accessibilityLabel([book.title, book.author, book.isFree ? nil : t("Borrowed")].compactMap { $0 }.joined(separator: ", "))
                    }
                }
                .scrollTargetLayout()
                .padding(.horizontal, 18)
                .padding(.top, 18)
            }
            .scrollIndicators(.hidden)
            .frame(height: 166)
            HStack {
                Text("\(books[0].sign) · \(books.count.formatted())")
                    .font(.caption.weight(.semibold)).foregroundStyle(Color(uiColor: UIColor(hex: 0x4a3413)))
                    .padding(.horizontal, 8).padding(.vertical, 3)
                    .background(Color(uiColor: UIColor(hex: 0xefd9a4)), in: .rect(cornerRadius: 4))
                Spacer()
            }
            .padding(.horizontal, 18)
            .frame(height: 30)
            .onWood()
        }
    }
}

private struct OnShelf: View {
    let book: Book

    var body: some View {
        Cover(book: book)
            .frame(width: 98, height: 148)
            .saturation(book.isFree ? 1 : 0.4)
            .opacity(book.isFree ? 1 : 0.6)
            .overlay(alignment: .leading) {
                LinearGradient(colors: [.black.opacity(0.28), .clear], startPoint: .leading, endPoint: .trailing).frame(width: 7)
            }
            .overlay(alignment: .bottom) {
                if !book.isFree {
                    Text(t("Borrowed")).font(.caption2.weight(.medium)).foregroundStyle(.white).frame(maxWidth: .infinity).padding(.vertical, 3)
                        .background(.black.opacity(0.65), in: .rect(cornerRadius: 4)).padding(5)
                }
            }
            .clipShape(.rect(cornerRadius: 4))
            .shadow(color: .black.opacity(0.35), radius: 4, x: 2, y: 2)
    }
}

/// The cover, or without one a plain cloth binding with the title on it.
struct Cover: View {
    let title: String
    let author: String?
    let url: String?
    var small = false // too small for words
    private static let cloth: [UInt32] = [0x1f4c38, 0xa4492d, 0x2f4a6b, 0x7a5a1e, 0x5b3a57, 0x3d6664]

    var body: some View {
        if let url = url.flatMap(URL.init(string:)) {
            AsyncImage(url: url) { phase in
                if let image = phase.image { Color.clear.overlay { image.resizable().scaledToFill() }.clipped() } else { binding }
            }
        } else { binding }
    }

    private var binding: some View {
        let color = Self.cloth[title.unicodeScalars.reduce(0) { $0 + Int($1.value) } % Self.cloth.count]
        return VStack(alignment: .leading) {
            if !small {
                Text(title).font(.system(.footnote, design: .serif).weight(.medium)).lineLimit(5)
                Spacer(minLength: 4)
                Text(author ?? "").font(.caption2).opacity(0.8).lineLimit(2)
            }
        }
        .multilineTextAlignment(.leading)
        .foregroundStyle(Color.cream)
        .padding(small ? 0 : 10)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Color(uiColor: UIColor(hex: color)))
    }
}

extension Cover {
    init(book: Book) { self.init(title: book.title, author: book.author, url: book.cover_image) }
}

struct BookDetails: View {
    let book: Book
    @Environment(Home.self) private var home
    @State private var asking = false

    private var asked: Bool { home.onTheWay.contains { $0.book_id == book.id } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .top, spacing: 16) {
                    Cover(book: book).frame(width: 92, height: 138).clipShape(.rect(cornerRadius: 5)).shadow(radius: 4, y: 2)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(book.title).font(.shelfTitle)
                        if let author = book.author { Text(author).foregroundStyle(.secondary) }
                        Text(book.ownerLine).font(.subheadline)
                        if !book.isFree { Text(t("Borrowed")).font(.subheadline).foregroundStyle(.secondary) }
                        if let deposit = book.deposit, !deposit.isEmpty, !book.isMine, book.isFree {
                            Label(t("Usually with a {amount} deposit", ["amount": deposit]), systemImage: "checkmark.shield").font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                    Spacer(minLength: 0)
                }
                if asked {
                    Label(t("Request sent"), systemImage: "checkmark.circle.fill").font(.subheadline.weight(.medium)).foregroundStyle(Color.libraryGreen)
                } else if book.isFree, !book.isMine {
                    Button { asking = true } label: { Text(t("Ask to borrow")).wide() }.buttonStyle(.borderedProminent)
                }
                if let about = book.description, !about.isEmpty { Text(about).font(.callout) }
            }
            .padding(20).padding(.top, 10)
        }
        .background(Color.paper)
        .sheet(isPresented: $asking) { AskToBorrow(book: book) }
    }
}

extension View {
    /// The front of a wooden shelf.
    func onWood() -> some View {
        background(LinearGradient(colors: [0xc08a55, 0xa06c3c, 0x7d5029].map { Color(uiColor: UIColor(hex: $0)) }, startPoint: .top, endPoint: .bottom))
            .shadow(color: .black.opacity(0.28), radius: 6, y: 6)
    }
}
