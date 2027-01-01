import Observation
import SwiftUI

/// One thing at a time: a button's work while it runs, and what went wrong.
@MainActor @Observable
final class Work {
    private(set) var busy = false
    var problem: String?

    func run(_ work: @escaping @MainActor () async throws -> Void) {
        guard !busy else { return }
        busy = true
        Task {
            do { try await work() } catch is CancellationError {} catch { problem = error.localizedDescription }
            busy = false
        }
    }
}

extension View {
    /// Says what went wrong, and keeps its buttons from being pressed twice.
    func problems(_ work: Work) -> some View {
        alert(work.problem ?? "", isPresented: Binding { work.problem != nil } set: { if !$0 { work.problem = nil } }) {
            Button(t("Got it"), role: .cancel) {}
        }
    }

    /// The plain card that rows on My shelf and Lending are drawn on.
    func onCard() -> some View {
        background(Color.card, in: .rect(cornerRadius: 16)).overlay { RoundedRectangle(cornerRadius: 16).stroke(.quaternary) }
    }
}

/// For a tab that needs an account.
struct SignInFirst: View {
    let title: String
    let icon: String
    let text: String
    @State private var signingIn = false

    var body: some View {
        ContentUnavailableView {
            Label(title, systemImage: icon).font(.shelfTitle)
        } description: {
            Text(text)
        } actions: {
            Button(t("Sign in")) { signingIn = true }.buttonStyle(.borderedProminent)
        }
        .sheet(isPresented: $signingIn) { SignInView() }
    }
}

/// A book in a list: cover, title, and whatever goes under it.
struct BookLine<Under: View>: View {
    let title: String
    let author: String?
    let cover: String?
    var open = true
    @ViewBuilder var under: Under

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Cover(title: title, author: author, url: cover, small: true).frame(width: 42, height: 62).clipShape(.rect(cornerRadius: 4))
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.subheadline.weight(.semibold)).lineLimit(open ? nil : 2)
                under.font(.footnote).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
        }
        .multilineTextAlignment(.leading)
    }
}

/// One slim row that opens when it's tapped, so only the open one has buttons.
struct OpeningRow<Head: View, Content: View>: View {
    @Binding var open: Bool
    @ViewBuilder var head: Head
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button { withAnimation(.snappy) { open.toggle() } } label: {
                HStack(spacing: 10) {
                    head.frame(maxWidth: .infinity, alignment: .leading)
                    Image(systemName: "chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary).rotationEffect(.degrees(open ? 180 : 0))
                }
                .padding(14).contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityValue(open ? t("Open") : t("Closed"))
            if open { content.padding([.horizontal, .bottom], 14) }
        }
        .onCard()
    }
}

/// Buttons side by side, and below each other when they don't fit.
struct Flow: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = places(in: proposal.width ?? .infinity, subviews)
        return CGSize(width: proposal.width ?? rows.map(\.maxX).max() ?? 0, height: rows.map(\.maxY).max() ?? 0)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (view, place) in zip(subviews, places(in: bounds.width, subviews)) {
            view.place(at: CGPoint(x: bounds.minX + place.minX, y: bounds.minY + place.minY), proposal: ProposedViewSize(place.size))
        }
    }

    private func places(in width: CGFloat, _ subviews: Subviews) -> [CGRect] {
        var (x, y, tallest) = (CGFloat(0), CGFloat(0), CGFloat(0))
        return subviews.map { view in
            var size = view.sizeThatFits(.unspecified)
            size.width = min(size.width, width)
            if x > 0, x + size.width > width { (x, y, tallest) = (0, y + tallest + spacing, 0) }
            defer { x += size.width + spacing; tallest = max(tallest, size.height) }
            return CGRect(origin: CGPoint(x: x, y: y), size: size)
        }
    }
}
