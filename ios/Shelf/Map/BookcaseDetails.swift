import MapKit
import SwiftUI

struct BookcaseDetails: View {
    let bookcase: Bookcase
    let distance: String?
    @Environment(\.openURL) private var openURL

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(bookcase.title).font(.shelfTitle)
                    let place = [bookcase.place, distance ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
                    if !place.isEmpty { Text(place).foregroundStyle(.secondary) }
                }
                HStack(spacing: 10) {
                    Button(action: directions) {
                        Label(t("Directions"), systemImage: "figure.walk").frame(maxWidth: .infinity, minHeight: 32)
                    }
                    .buttonStyle(.borderedProminent)
                    if let link = URL(string: "\(Settings.site)/bookcases/\(bookcase.id)") {
                        ShareLink(item: link) { Image(systemName: "square.and.arrow.up").frame(minWidth: 28, minHeight: 32) }.buttonStyle(.bordered)
                    }
                }
                .buttonBorderShape(.roundedRectangle(radius: 14))
                if let photo = bookcase.photo.flatMap(URL.init(string:)) { picture(photo) }
                Label(t("Take a book, leave a book. Free for everyone."), systemImage: "book")
                if let hours = bookcase.hours { Label(hours, systemImage: "clock") }
                if let about = bookcase.about { Text(about) }
                if let page = bookcase.webPage { Link(destination: page) { Label(t("Website"), systemImage: "safari") } }
            }
            .font(.callout)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(20)
            .padding(.top, 8)
        }
        .background(Color.paper)
        .presentationDragIndicator(.visible)
    }

    private func picture(_ url: URL) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Color.secondary.opacity(0.12).frame(height: 210)
                .overlay { AsyncImage(url: url) { $0.resizable().scaledToFill() } placeholder: { ProgressView() } }
                .clipShape(.rect(cornerRadius: 16))
            // The photos' licenses ask for this.
            if let credit = bookcase.photo_credit {
                Button(t("Photo: {credit}", ["credit": credit])) {
                    if let page = bookcase.photo_page.flatMap(URL.init(string:)) { openURL(page) }
                }
                .font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    private func directions() {
        let item = MKMapItem(placemark: MKPlacemark(coordinate: bookcase.coordinate))
        item.name = bookcase.title
        item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey: MKLaunchOptionsDirectionsModeWalking])
    }
}
