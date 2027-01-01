import MapKit
import SwiftUI

/// The first thing people see. It works without an account: then it has only the street bookcases.
struct MapScreen: View {
    @Environment(Session.self) private var session
    @State private var model = MapModel()
    @State private var bookcase: Bookcase?
    @State private var home: Neighborhood?
    @State private var searching = false
    @State private var found: Spot? // in the search, and opened once its window has closed
    @State private var account = false
    @State private var signingIn = false

    var body: some View {
        ZStack {
            ShelfMap(
                bookcases: model.bookcases, neighborhoods: model.neighborhoods, picked: bookcase.map(Spot.street), move: model.move,
                showsMe: model.me != nil, cover: UIEdgeInsets(top: 64, left: 0, bottom: 132, right: 0),
                onPick: open, onLook: model.looked
            )
            .ignoresSafeArea()

            VStack(spacing: 10) {
                top
                if model.noLocation { note(t("We couldn't get your location. Search for your city or street instead.")) }
                if model.failed {
                    Button { Task { await model.load() } } label: { note("\(t("The bookcases didn't load.")) \(t("Try again"))") }
                }
                Spacer()
                bottom
            }
        }
        .task { await model.load() }
        .task(id: session.isSignedIn) { if session.ready || session.isSignedIn { await model.loadNeighborhoods(session) } }
        .sheet(item: $bookcase) { found in
            BookcaseDetails(bookcase: found, distance: model.distance(to: .street(found)))
                .presentationDetents([.medium, .large])
                .presentationBackgroundInteraction(.enabled(upThrough: .medium))
        }
        .fullScreenCover(item: $home) { NeighborhoodShelf(area: $0) }
        .sheet(isPresented: $searching, onDismiss: openFound) { SearchScreen(model: model) { found = $0 } }
        .sheet(isPresented: $account) { AccountScreen() }
        .sheet(isPresented: $signingIn) { SignInView() }
    }

    private func openFound() {
        guard let spot = found else { return }
        found = nil
        model.go(to: spot)
        open(spot)
    }

    private func open(_ spot: Spot) {
        switch spot {
        case .street(let found): bookcase = found
        case .home(let area): bookcase = nil; home = area
        }
    }

    private var top: some View {
        HStack(spacing: 10) {
            Button { searching = true } label: {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass")
                    Text(t("City or street"))
                    Spacer(minLength: 0)
                }
                .foregroundStyle(.secondary)
                .padding(.horizontal, 16)
                .frame(height: 46)
                .background(Color.card, in: .capsule)
            }
            .accessibilityIdentifier("search")
            round("location", t("Near me")) { Task { await model.goToMe() } }
            round(session.isSignedIn ? "person.crop.circle.fill" : "person.crop.circle", t("Account")) {
                if session.isSignedIn { account = true } else { signingIn = true }
            }
        }
        .shadow(color: .black.opacity(0.14), radius: 8, y: 3)
        .padding(.horizontal, 14)
        .padding(.top, 6)
    }

    private func round(_ icon: String, _ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 18, weight: .medium)).frame(width: 46, height: 46).background(Color.card, in: .circle)
        }
        .accessibilityLabel(label)
    }

    private func note(_ text: String) -> some View {
        Text(text).font(.subheadline).foregroundStyle(.primary).padding(.horizontal, 14).padding(.vertical, 10)
            .background(Color.card, in: .rect(cornerRadius: 14)).padding(.horizontal, 14)
    }

    private var bottom: some View {
        ScrollView(.horizontal) {
            LazyHStack(spacing: 10) {
                if session.ready, !session.isSignedIn {
                    Button { signingIn = true } label: {
                        SpotCard(icon: "house.fill", color: .homeGreen, title: t("At people's homes"), detail: t("Sign in to see who lends near you."), side: nil, lines: 2)
                    }
                }
                ForEach(model.cards) { spot in
                    Button { model.go(to: spot); open(spot) } label: { card(spot) }
                }
            }
            .padding(.horizontal, 14)
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.viewAligned)
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
        .frame(height: 84)
        .padding(.bottom, 12)
        .buttonStyle(.plain)
    }

    @ViewBuilder
    private func card(_ spot: Spot) -> some View {
        switch spot {
        case .home(let area):
            SpotCard(icon: "house.fill", color: .homeGreen, title: area.title,
                     detail: "\(area.label) · \(tn(area.books, "{count} book", "{count} books"))", side: nil)
        case .street(let found):
            SpotCard(icon: "book.fill", color: .marigold, title: found.title, detail: found.place, side: model.distance(to: spot))
        }
    }
}

struct SpotCard: View {
    let icon: String
    let color: Color
    let title: String
    let detail: String
    let side: String?
    var lines = 1

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: icon).font(.system(size: 16, weight: .semibold)).foregroundStyle(.white)
                .frame(width: 42, height: 42).background(color, in: .circle)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.shelfHeadline).lineLimit(1)
                Text([detail, side].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")).font(.subheadline).foregroundStyle(.secondary).lineLimit(lines)
            }
            Spacer(minLength: 0)
        }
        .padding(14)
        .frame(width: 270, height: 78)
        .background(Color.card, in: .rect(cornerRadius: 18))
        .shadow(color: .black.opacity(0.14), radius: 8, y: 3)
        .contentShape(.rect)
    }
}
