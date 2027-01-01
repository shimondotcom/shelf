import SwiftUI

/// Requests, and every book that is with someone. The circles here add up to the number on the tab.
struct LendingScreen: View {
    @Environment(Session.self) private var session
    @Environment(Home.self) private var home

    var body: some View {
        NavigationStack {
            Group {
                if session.isSignedIn { page } else if session.ready {
                    SignInFirst(title: t("Lending"), icon: "arrow.left.arrow.right", text: t("Sign in to see your loans."))
                } else { Color.clear }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.paper)
            .navigationTitle(t("Lending"))
        }
    }

    @ViewBuilder
    private var page: some View {
        if let requests = home.requests, let borrowed = home.borrowed, let past = home.past {
            ScrollView {
                VStack(alignment: .leading, spacing: 30) {
                    section(t("Borrow requests"), needsYou: requests.count) {
                        if requests.isEmpty { note(t("When a friend requests to borrow a book, it'll appear here for you to approve.")) }
                        ForEach(requests) { RequestRow(request: $0) }
                    }
                    section(t("Books you've lent"), total: home.lent.count, needsYou: home.lateLent) {
                        if home.lent.isEmpty { note(t("None of your books are out on loan right now.")) }
                        ForEach(home.lent) { LentRow(book: $0) }
                    }
                    section(t("Books you've borrowed"), total: borrowed.count, needsYou: home.lateBorrowed) {
                        ForEach(home.onTheWay) { OnTheWayRow(request: $0) }
                        if borrowed.isEmpty, home.onTheWay.isEmpty { note(t("Books you borrow from friends' shelves will appear here.")) }
                        ForEach(borrowed) { BorrowedRow(book: $0) }
                    }
                    section(t("Past loans")) { PastLoans(loans: past) }
                }
                .padding(18)
            }
            .refreshable { await home.load() }
        } else if home.failed {
            VStack(spacing: 14) {
                Text(t("Something went wrong. Please try again.")).foregroundStyle(.secondary)
                Button(t("Try again")) { Task { await home.load() } }.buttonStyle(.bordered)
            }
        } else { ProgressView() }
    }

    private func section<Content: View>(_ title: String, total: Int = 0, needsYou: Int = 0, @ViewBuilder _ content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Text(title).font(.shelfTitle)
                if total > 0 { Text(total.formatted()).foregroundStyle(.secondary) }
                if needsYou > 0 {
                    Text(needsYou.formatted()).font(.caption.bold()).foregroundStyle(.white).padding(.horizontal, 6)
                        .frame(minWidth: 22, minHeight: 22).background(Color(uiColor: .clay), in: .capsule)
                }
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            content()
        }
    }

    private func note(_ text: String) -> some View {
        Text(text).font(.subheadline).foregroundStyle(.secondary).padding(16).frame(maxWidth: .infinity, alignment: .leading).onCard()
    }
}

/// When a book is due, red once it's late.
struct DueDate: View {
    let day: String?

    var body: some View {
        let left = Day.left(day)
        let color: Color = left.map { $0 < 0 ? Color(uiColor: .clay) : $0 <= 3 ? .orange : .secondary } ?? .secondary
        Text([Day.shown(day), Day.status(day)].filter { !$0.isEmpty }.joined(separator: " · "))
            .font(.footnote.weight((left ?? 9) <= 3 ? .semibold : .regular)).foregroundStyle(color)
    }
}
