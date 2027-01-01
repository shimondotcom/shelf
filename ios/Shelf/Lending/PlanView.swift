import PhotosUI
import SwiftUI

/// How an approved book gets from its owner to whoever borrows it: left somewhere to pick up, or a time and place to
/// meet (src/components/HandoverPlan.jsx). The text can be an address, so it's shown here and nowhere else.
struct PlanView: View {
    let request: String
    let plan: Plan?
    let isLender: Bool
    let name: String
    /// How well the lender knows them. Only for the lender: the borrower must never see a difference.
    var known: String?
    var isStranger = false
    var wasAsked = false // Dewey asked the borrower whether they have it

    @Environment(Home.self) private var home
    @State private var writing: Writing?
    @State private var spot: Spot?
    @State private var said: String?
    @State private var still = false
    @State private var work = Work()

    private struct Writing: Identifiable { var id: String } // "pickup" or "meet"
    private struct Spot: Decodable { var photo_url: String?; var until: String? }

    private var isMine: Bool { plan?.by == (isLender ? "lender" : "borrower") }
    private var isPickup: Bool { plan?.how == "pickup" }

    private var heading: String {
        guard let plan else { return isLender ? t("How will {name} get the book?", ["name": name]) : t("{name} said yes. You'll hear here how to get the book.", ["name": name]) }
        if plan.agreed == true { return t("You're meeting:") }
        if isPickup { return isMine ? t("You told {name} where to pick it up:", ["name": name]) : t("{name} left it for you here:", ["name": name]) }
        return isMine ? t("You suggested this. Waiting for {name} to answer:", ["name": name]) : t("{name} suggests meeting:", ["name": name])
    }

    /// A book left for pickup is kept for them only so long (functions/shared/pickupLimit.ts).
    private var until: String? {
        guard isPickup, let day = Day.date(spot?.until) else { return nil }
        return day.formatted(Date.FormatStyle(locale: Locale(identifier: Strings.language)).weekday(.wide).month(.wide).day())
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(heading).font(.subheadline.weight(.medium))
            if let text = plan?.text { Text(text).font(.subheadline).textSelection(.enabled) }
            if plan?.photo != nil, let url = spot?.photo_url.flatMap(URL.init(string:)) {
                AsyncImage(url: url) { image in image.resizable().scaledToFit() } placeholder: { ProgressView() }
                    .frame(maxHeight: 180).clipShape(.rect(cornerRadius: 10)).accessibilityLabel(t("Where the book is"))
            }
            if let until {
                Text(isLender ? t("Reserved for {name} until {day}. If they don't pick it up or answer, we cancel the request and tell you both.", ["name": name, "day": until])
                    : t("It's reserved for you until {day}. After that the request is cancelled, unless you say you still want it.", ["day": until]))
                    .font(.footnote).foregroundStyle(.secondary)
            }
            Flow { buttons }.disabled(work.busy)
            if let said { Text(said).font(.footnote).foregroundStyle(.secondary) }
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.libraryGreen.opacity(0.08), in: .rect(cornerRadius: 12))
        .task(id: [plan?.text, plan?.photo, still ? "still" : nil]) { await look() }
        .sheet(item: $writing) { how in
            WritePlan(request: request, isPickup: how.id == "pickup", name: name, known: known, isStranger: isStranger,
                      before: isMine && plan?.how == how.id ? plan?.text : nil, keepsPhoto: plan?.photo != nil)
        }
        .problems(work)
    }

    @ViewBuilder
    private var buttons: some View {
        if !isLender, isPickup || plan?.agreed == true || wasAsked {
            Button(isPickup ? t("I picked it up") : t("I have the book")) {
                work.run { try await home.act("respondLendingRequest", ["request_id": request, "action": "handover"]) }
            }
            .buttonStyle(.borderedProminent)
        }
        if !isLender, isPickup, until != nil, !still {
            Button(t("I still want it")) { work.run { try await home.act("arrangeHandover", ["request_id": request, "action": "not_yet"]); still = true } }.buttonStyle(.bordered)
        }
        if plan?.how == "meet", !isMine, plan?.agreed != true {
            Button(t("That works")) { work.run { try await home.act("arrangeHandover", ["request_id": request, "action": "agree"]) } }.buttonStyle(.borderedProminent)
        }
        // Someone they don't know: meeting comes first.
        if isLender, known != "unknown" { pickup }
        if isLender, isPickup, said == nil { Button(t("Remind {name}", ["name": name])) { remind() }.buttonStyle(.bordered) }
        if isLender || !isPickup {
            Button(plan?.how == "meet" ? t("Suggest another time") : t("Suggest a time to meet")) { writing = Writing(id: "meet") }.buttonStyle(.bordered)
        }
        if isLender, known == "unknown" { pickup }
    }

    private var pickup: some View {
        Button(isPickup ? t("Change it") : t("Leave it for pickup")) { writing = Writing(id: "pickup") }.buttonStyle(.bordered)
    }

    /// The photo's link works for an hour and only for these two.
    private func look() async {
        guard isPickup else { spot = nil; return }
        spot = try? await ShelfServer.call("arrangeHandover", ["request_id": request, "action": "view"], session: home.session, as: Spot.self)
    }

    private func remind() {
        struct Answer: Decodable { var sent: JSON? }
        work.run {
            let answer = try await ShelfServer.call("arrangeHandover", ["request_id": request, "action": "remind"], session: home.session, as: Answer.self)
            said = Reminder.words(answer.sent, name: name)
        }
    }
}

private struct WritePlan: View {
    let request: String
    let isPickup: Bool
    let name: String
    let known: String?
    let isStranger: Bool
    let before: String?
    let keepsPhoto: Bool
    @Environment(Home.self) private var home
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var remember = true // the pickup place, for their next book
    @State private var photo: Data?
    @State private var dropsPhoto = false
    @State private var picked: PhotosPickerItem?
    @State private var photographing = false
    @State private var work = Work()

    private var hint: String {
        var words: [String] = []
        if isPickup {
            if known == "friend" { words.append(t("If {name} doesn't know where you live, add your address. You can also say where you'll leave the book or add a door code.", ["name": name])) }
            else if known == "unknown" { words.append(t("You don't know {name}, so you may prefer to meet instead of giving your address.", ["name": name])) }
            else if isStranger { words.append(t("You aren't friends with {name}, you only share a group. If you'd rather not give your address, you can meet instead.", ["name": name])) }
        }
        words.append(isPickup && !remember ? t("Only {name} sees this. We delete it once they have the book.", ["name": name]) : t("Only {name} sees this.", ["name": name]))
        return words.joined(separator: " ")
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField(isPickup ? t("The address, where you'll leave the book, and the door code if there is one") : t("For example: Sunday at 6, at the café on the corner"), text: $text, axis: .vertical)
                        .lineLimit(4...8)
                } header: {
                    Text(isPickup ? t("Where can {name} pick it up?", ["name": name]) : t("When and where do you want to meet?")).textCase(nil).font(.subheadline)
                } footer: { Text(hint) }
                if isPickup {
                    Section {
                        if let photo, let image = UIImage(data: photo) {
                            Image(uiImage: image).resizable().scaledToFit().frame(maxHeight: 180).clipShape(.rect(cornerRadius: 10)).accessibilityLabel(t("Where the book is"))
                            Button(t("Remove photo"), role: .destructive) { self.photo = nil }
                        } else if keepsPhoto, !dropsPhoto {
                            Button(t("Remove photo"), role: .destructive) { dropsPhoto = true }
                        } else {
                            if Camera.exists { Button { photographing = true } label: { Label(t("Add a photo of where it is"), systemImage: "camera") } }
                            PhotosPicker(selection: $picked, matching: .images) { Label(t("Choose a photo"), systemImage: "photo.on.rectangle") }
                        }
                        Toggle(t("Remember this for my next book"), isOn: $remember).tint(Color.libraryGreen)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Color.paper)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(t("Cancel")) { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(t("Send to {name}", ["name": name]), action: send).disabled(work.busy || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .onAppear(perform: start)
        .onChange(of: picked) { _, item in
            guard let item else { return }
            picked = nil
            work.run { set(photo: try await item.loadTransferable(type: Data.self).flatMap { Photo.jpeg($0, longest: 1600) }) }
        }
        .fullScreenCover(isPresented: $photographing) {
            Camera { image in
                photographing = false
                if let image { set(photo: Photo.jpeg(image, longest: 1600)) }
            }
            .ignoresSafeArea()
        }
        .problems(work)
    }

    private func set(photo new: Data?) {
        if let new { photo = new } else { work.problem = t("That photo couldn't be opened. Please try another.") }
    }

    /// What they wrote before, else where they last left a book, else "at my place" for a friend.
    private func start() {
        guard text.isEmpty else { return }
        let saved = isPickup ? home.session.profile?.pickup_place?.text : nil
        let usual = isPickup && known == "friend" && saved == nil
        text = before ?? saved ?? (usual ? t("At my place.") : "")
        remember = !usual
    }

    private func send() {
        var body: [String: Any] = ["request_id": request, "action": isPickup ? "pickup" : "meet", "text": String(text.prefix(500)), "remember": isPickup && remember]
        if isPickup {
            if let photo { body["photo"] = ["data": photo.base64EncodedString()] } else if keepsPhoto, !dropsPhoto { body["photo"] = "keep" }
        }
        work.run {
            try await home.act("arrangeHandover", body)
            if isPickup, remember { await home.session.loadProfile() }
            dismiss()
        }
    }
}
