import SwiftUI

struct AccountScreen: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @State private var asking = false

    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 4) {
                        if let name = session.profile?.full_name { Text(name).font(.shelfHeadline) }
                        // Accounts from WhatsApp have a made-up address, which means nothing to anyone.
                        if let email = session.profile?.email, !email.hasSuffix("@phone.shelf.is") { Text(email).foregroundStyle(.secondary) }
                    }
                }
                Section {
                    page(t("Profile"), "profile")
                    page(t("Terms of Service"), "terms")
                    page(t("Privacy Policy"), "privacy")
                }
                Section { Button(t("Sign out"), role: .destructive) { asking = true } }
            }
            .scrollContentBackground(.hidden)
            .background(Color.paper)
            .navigationTitle(t("Account"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button(t("Done")) { dismiss() } } }
            .confirmationDialog(t("Sign out of Shelf on this phone?"), isPresented: $asking, titleVisibility: .visible) {
                Button(t("Sign out"), role: .destructive) { Task { await session.signOut(); dismiss() } }
                Button(t("Cancel"), role: .cancel) {}
            }
        }
    }

    private func page(_ title: String, _ path: String) -> some View {
        Link(title, destination: URL(string: "\(Settings.site)/\(path)")!)
    }
}
