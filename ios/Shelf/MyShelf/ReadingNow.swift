import SwiftUI

/// What they're reading and their page in it: the same list Dewey keeps. Only they see the page.
struct ReadingNow: View {
    @Environment(Home.self) private var home
    @State private var open: Reading.ID?
    @State private var adding = false
    @State private var title = ""
    @State private var work = Work()
    @FocusState private var typing: Bool

    var body: some View {
        if let reading = home.reading {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(t("Reading now")).font(.shelfTitle)
                    if home.streak > 1 { Text("🔥 " + t("{count} days in a row", ["count": home.streak.formatted()])).font(.footnote).foregroundStyle(.secondary) }
                    Spacer()
                    if !reading.isEmpty, !adding {
                        Button { adding = true; typing = true } label: { Image(systemName: "plus").frame(width: 36, height: 36) }.accessibilityLabel(t("Add a book"))
                    }
                }
                if adding || reading.isEmpty { form }
                ForEach(reading) { item in
                    ReadingRow(item: item, open: Binding { open == item.id } set: { open = $0 ? item.id : nil })
                }
            }
            .padding(.horizontal, 18)
            .problems(work)
        }
    }

    private var form: some View {
        HStack {
            TextField(t("What are you reading?"), text: $title).focused($typing).onSubmit(start).field()
            if !title.trimmingCharacters(in: .whitespaces).isEmpty {
                Button(t("Add"), action: start).buttonStyle(.borderedProminent).disabled(work.busy)
            } else if adding {
                Button(t("Cancel")) { adding = false }
            }
        }
    }

    private func start() {
        let title = title.trimmingCharacters(in: .whitespaces)
        guard !title.isEmpty else { return }
        var body: [String: Any] = ["action": "update", "title": title]
        // Their own copy, when they have one, so nobody asks for it meanwhile.
        if let own = home.books?.first(where: { !$0.isLent && $0.title.plain == title.plain }) { body["book_id"] = own.id }
        work.run {
            try await home.act("updateReading", body)
            self.title = ""
            adding = false
            typing = false
        }
    }
}

private struct ReadingRow: View {
    let item: Reading
    @Binding var open: Bool
    @Environment(Home.self) private var home
    @State private var page = ""
    @State private var pages = ""
    @State private var stopping = false
    @State private var work = Work()

    private var progress: String {
        if let percent = item.percent { return (Double(percent) / 100).formatted(.percent) }
        return item.page.map { t("Page {page}", ["page": $0.formatted(.number.grouping(.never))]) } ?? t("Set your page")
    }

    var body: some View {
        OpeningRow(open: $open) {
            BookLine(title: item.title, author: item.author, cover: item.cover_image, open: open) {
                Text(progress)
                if let percent = item.percent { ProgressView(value: Double(percent), total: 100).tint(Color.libraryGreen) }
            }
        } content: {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .bottom, spacing: 10) {
                    number(t("Page you're on"), $page)
                    number(t("Pages in the book"), $pages)
                    Button(t("Save")) { save() }
                        .buttonStyle(.borderedProminent).controlSize(.large).disabled((Int(page) ?? 0) < 1 || work.busy)
                }
                Flow {
                    Button(t("I finished it")) { change(["action": "finish"]) }.buttonStyle(.bordered)
                    Button(t("Stop keeping track")) { stopping = true }.buttonStyle(.borderless).foregroundStyle(.secondary).padding(.vertical, 7)
                }
                .disabled(work.busy)
                Text(t("Only you see your page. You can also text it to Dewey, like \"page 150\".")).font(.caption).foregroundStyle(.secondary)
            }
        }
        .onChange(of: open, initial: true) {
            page = item.page.map(String.init) ?? ""
            pages = item.pages.map(String.init) ?? ""
        }
        .confirmationDialog(t("Stop keeping track of this book?"), isPresented: $stopping, titleVisibility: .visible) {
            Button(t("Stop keeping track"), role: .destructive) { change(["action": "stop"]) }
            Button(t("Cancel"), role: .cancel) {}
        }
        .problems(work)
    }

    private func number(_ label: String, _ text: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundStyle(.secondary)
            TextField("", text: text).keyboardType(.numberPad).field().accessibilityLabel(label)
        }
    }

    private func save() {
        var body: [String: Any] = ["action": "update", "page": Int(page) ?? 0]
        if let pages = Int(pages) { body["pages"] = pages }
        change(body)
    }

    private func change(_ what: [String: Any]) {
        let body = what.merging(["id": item.row ?? "", "book_id": item.book_id ?? ""]) { old, _ in old }
        work.run {
            try await home.act("updateReading", body)
            open = false
        }
    }
}
