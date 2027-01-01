import SwiftUI

struct SearchScreen: View {
    let model: MapModel
    let onPick: (Spot) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var looking = false
    @State private var unknown = ""

    private var typed: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            List {
                if !typed.isEmpty {
                    Button(action: lookUp) {
                        Label(unknown == typed ? t("We couldn't find that place.") : t("Show {place} on the map", ["place": typed]), systemImage: "mappin.and.ellipse")
                    }
                    .disabled(looking || unknown == typed)
                }
                let homes = model.neighborhoods(matching: typed)
                if !homes.isEmpty {
                    Section(t("At people's homes")) {
                        ForEach(homes) { area in
                            row(.home(area), area.title, [area.place, area.label, tn(area.books, "{count} book", "{count} books")], "house.fill", .homeGreen)
                        }
                    }
                }
                let street = model.bookcases(matching: typed)
                Section {
                    ForEach(street) { found in
                        row(.street(found), found.title, [found.place, model.distance(to: .street(found)) ?? ""], "book.fill", .marigold)
                    }
                } header: {
                    Text(t("On the street"))
                } footer: {
                    if street.isEmpty { Text(t("No street bookcase found there.")) }
                }
                Section {
                    Link(t("Part of the list comes from OpenStreetMap contributors, a free map anyone can edit."), destination: URL(string: "https://www.openstreetmap.org/copyright")!)
                        .font(.footnote)
                }
            }
            .scrollContentBackground(.hidden)
            .background(Color.paper)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: t("City or street"))
            .onSubmit(of: .search, lookUp)
            .navigationTitle(t("Shelves near you"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t("Close")) { dismiss() } } }
        }
    }

    private func row(_ spot: Spot, _ title: String, _ details: [String], _ icon: String, _ color: Color) -> some View {
        Button {
            dismiss()
            // One window closes before the next one opens.
            Task { try? await Task.sleep(for: .milliseconds(450)); onPick(spot) }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: icon).font(.caption).foregroundStyle(.white).frame(width: 30, height: 30).background(color, in: .circle)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).foregroundStyle(.primary)
                    Text(details.filter { !$0.isEmpty }.joined(separator: " · ")).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                }
            }
        }
        .tint(.primary)
    }

    private func lookUp() {
        guard !typed.isEmpty, !looking else { return }
        let asked = typed
        looking = true
        Task {
            if await model.find(asked) { dismiss() } else { unknown = asked }
            looking = false
        }
    }
}
