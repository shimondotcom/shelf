import SwiftUI

@main
struct ShelfApp: App {
    @State private var session = Session()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .tint(.libraryGreen)
                .preferredColorScheme(Stubs.dark ? .dark : nil)
                .task { await session.restore() }
        }
    }
}

enum ShelfTab: String, Hashable { case map, shelf, dewey, lending, people }

struct RootView: View {
    @State private var tab = ShelfTab.map

    var body: some View {
        TabView(selection: $tab) {
            MapScreen()
                .tabItem { Label(t("Map"), systemImage: "map") }
                .tag(ShelfTab.map)
            NextScreen(title: t("My shelf"), icon: "books.vertical")
                .tabItem { Label(t("My shelf"), systemImage: "books.vertical") }
                .tag(ShelfTab.shelf)
            NextScreen(title: t("Dewey"), icon: "bubble.left.and.text.bubble.right")
                .tabItem { Label(t("Dewey"), systemImage: "bubble.left.and.text.bubble.right") }
                .tag(ShelfTab.dewey)
            NextScreen(title: t("Lending"), icon: "arrow.left.arrow.right")
                .tabItem { Label(t("Lending"), systemImage: "arrow.left.arrow.right") }
                .tag(ShelfTab.lending)
            NextScreen(title: t("People"), icon: "person.2")
                .tabItem { Label(t("People"), systemImage: "person.2") }
                .tag(ShelfTab.people)
        }
    }
}

/// Stands in for the tabs that aren't built yet. Nothing like it may go to the App Store.
struct NextScreen: View {
    let title: String
    let icon: String
    @Environment(Session.self) private var session
    @State private var signingIn = false

    var body: some View {
        NavigationStack {
            ContentUnavailableView {
                Label(title, systemImage: icon).font(.shelfTitle)
            } description: {
                Text(t("This part of the app is coming next."))
            } actions: {
                if !session.isSignedIn {
                    Button(t("Sign in")) { signingIn = true }.buttonStyle(.borderedProminent)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.paper)
        }
        .sheet(isPresented: $signingIn) { SignInView() }
    }
}
