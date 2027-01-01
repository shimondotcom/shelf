import SwiftUI

/// Signing in with WhatsApp or with a code by email. Someone who uses Google on the website gets a code at the
/// same address, and that is the same account.
struct SignInView: View {
    private enum Step: Hashable { case email, whatsApp }

    @Environment(\.dismiss) private var dismiss
    @Environment(Session.self) private var session
    @State private var path: [Step] = []
    @State private var email = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack(path: $path) {
            SignInPage(icon: nil, title: t("Welcome to Shelf"), subtitle: t("Sign in or create your account. No password needed."), error: error) {
                Button { path.append(.whatsApp) } label: { Label(t("Continue with WhatsApp"), systemImage: "message.fill").wide() }
                    .buttonStyle(.borderedProminent)
                HStack { line; Text(t("or")).font(.footnote).foregroundStyle(.secondary); line }
                TextField("", text: $email, prompt: Text(verbatim: "you@example.com"))
                    .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .accessibilityLabel(t("Email address"))
                    .environment(\.layoutDirection, .leftToRight)
                    .field()
                    .onSubmit(send)
                Button(action: send) { Group { if busy { ProgressView() } else { Text(t("Email me a code")) } }.wide() }
                    .buttonStyle(.bordered)
                    .disabled(busy || !email.contains("@"))
                Text(agreement).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center).tint(.libraryGreen)
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t("Close")) { dismiss() } } }
            .navigationDestination(for: Step.self) { step in
                switch step {
                case .email: EmailCode(email: address)
                case .whatsApp: WhatsAppCode { path = [] }
                }
            }
        }
        .onChange(of: session.isSignedIn) { if session.isSignedIn { dismiss() } }
    }

    private var line: some View { Rectangle().fill(.quaternary).frame(height: 1) }
    private var address: String { email.trimmingCharacters(in: .whitespaces).lowercased() }

    private var agreement: AttributedString {
        let text = t("By continuing, you confirm that you're 18 or over and agree to the <0>Terms of Service</0> and <1>Privacy Policy</1>.")
            .replacingOccurrences(of: "<0>", with: "[").replacingOccurrences(of: "</0>", with: "](\(Settings.site)/terms)")
            .replacingOccurrences(of: "<1>", with: "[").replacingOccurrences(of: "</1>", with: "](\(Settings.site)/privacy)")
        return (try? AttributedString(markdown: text)) ?? AttributedString(text)
    }

    private func send() {
        guard !busy, address.contains("@") else { return }
        busy = true
        error = nil
        Task {
            do { try await session.sendCode(to: address); path.append(.email) } catch { self.error = words(error) }
            busy = false
        }
    }
}

private func words(_ error: Error) -> String { (error as? SignInError ?? .other).errorDescription ?? "" }

private struct EmailCode: View {
    let email: String
    @Environment(Session.self) private var session
    @State private var code = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        SignInPage(icon: "envelope.open", title: t("Check your email"),
                   subtitle: t("We sent a sign-in code to <0>{email}</0>. Enter it below.", ["email": email]).replacingOccurrences(of: "</?0>", with: "", options: .regularExpression), error: error) {
            CodeField(label: t("Sign-in code"), code: $code)
            Button(action: signIn) { Group { if busy { ProgressView() } else { Text(t("Sign in")) } }.wide() }
                .buttonStyle(.borderedProminent)
                .disabled(busy || code.count < 6)
        }
    }

    private func signIn() {
        busy = true
        error = nil
        Task {
            do { try await session.signIn(email: email, code: code) } catch { self.error = words(error); code = "" }
            busy = false
        }
    }
}

private struct WhatsAppCode: View {
    private struct Answer: Decodable { var status: String; var token_hash: String?; var is_new: Bool? }

    let onHaveAccount: () -> Void
    @Environment(Session.self) private var session
    @Environment(\.openURL) private var openURL
    @State private var request = WhatsAppRequest()
    @State private var code = ""
    @State private var busy = false
    @State private var error: String?
    @State private var newShelf: String? // the token, while we ask if they're new

    var body: some View {
        if let newShelf {
            SignInPage(icon: "sparkles", title: t("Is this your first time on Shelf?"), subtitle: t("This number is new here, so we made it a new shelf. If you already use Shelf with Google or email, sign in that way and your number joins that shelf."), error: error) {
                Button { Task { await signIn(newShelf) } } label: { Text(t("Start my new shelf")).wide() }.buttonStyle(.borderedProminent)
                Button(action: onHaveAccount) { Text(t("I already have a shelf")).wide() }.buttonStyle(.bordered)
            }
            .disabled(busy)
        } else {
            SignInPage(icon: "message", title: t("Sign in with WhatsApp"), subtitle: t("Send Dewey, Shelf's librarian, the message we've written for you. He texts back a 6-digit code to type here."), error: error) {
                Button { openURL(request.url) } label: { Label(t("Open WhatsApp and send"), systemImage: "message.fill").wide() }
                    .buttonStyle(.borderedProminent)
                CodeField(label: t("Code from Dewey"), code: $code)
                Button(action: check) { Group { if busy { ProgressView() } else { Text(t("Sign in")) } }.wide() }
                    .buttonStyle(.bordered)
                    .disabled(busy || code.count != 6)
            }
        }
    }

    private func check() {
        busy = true
        error = nil
        Task {
            defer { busy = false }
            do {
                let answer: Answer = try await ShelfServer.call("finishWhatsAppSignIn", ["secret": request.secret, "digits": code])
                switch (answer.status, answer.token_hash) {
                case ("ok", let token?) where answer.is_new == true: newShelf = token
                case ("ok", let token?): await signIn(token)
                case ("wrong", _): fail(t("That code isn't right. Check Dewey's last message."))
                default: fail(t("That code has expired. Send Dewey the message again to get a new one."))
                }
            } catch { self.error = words(error) }
        }
    }

    private func fail(_ text: String) { code = ""; error = text }

    private func signIn(_ token: String) async {
        busy = true
        do { try await session.signIn(token: token) } catch {
            // That code is used up, so the next message needs a new one.
            newShelf = nil
            request = WhatsAppRequest()
            fail(words(error))
        }
        busy = false
    }
}

private struct SignInPage<Content: View>: View {
    let icon: String?
    let title: String
    let subtitle: String
    let error: String?
    @ViewBuilder var content: Content

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                if let icon { Image(systemName: icon).font(.system(size: 40)).foregroundStyle(Color.libraryGreen) } else { Mark().frame(width: 72, height: 72) }
                Text(title).font(.system(.title, design: .serif).weight(.medium))
                Text(subtitle).foregroundStyle(.secondary).padding(.bottom, 8)
                // Above the fields, because the keyboard covers what's under them.
                if let error { Text(error).font(.callout).foregroundStyle(.red) }
                content
            }
            .multilineTextAlignment(.center)
            .buttonBorderShape(.roundedRectangle(radius: 14))
            .frame(maxWidth: 420)
            .padding(.horizontal, 24).padding(.top, 24)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color.paper)
    }
}

private struct CodeField: View {
    let label: String
    @Binding var code: String

    var body: some View {
        TextField("", text: $code, prompt: Text(verbatim: "••••••"))
            .keyboardType(.numberPad).textContentType(.oneTimeCode)
            .font(.title2.weight(.semibold).monospacedDigit()).multilineTextAlignment(.center)
            .environment(\.layoutDirection, .leftToRight)
            .accessibilityLabel(label)
            .field()
            .onChange(of: code) { code = String(code.filter { ("0"..."9").contains($0) }.prefix(8)) }
    }
}

/// The logo: book spines leaning on a shelf (src/components/brand/Logo.jsx).
struct Mark: View {
    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 32, y: size.height / 32)
            func bar(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ color: Color, _ r: Double = 1) {
                context.fill(Path(roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerRadius: r), with: .color(color))
            }
            let paper = Color(uiColor: UIColor(hex: 0xfcfaf3))
            bar(0, 0, 32, 32, .deepGreen, 8)
            bar(7, 8, 4, 15, .marigold)
            bar(12, 6, 4, 17, paper)
            bar(17, 9, 4, 14, Color(uiColor: UIColor(hex: 0xd15d38)))
            bar(5.5, 23, 21, 2.2, paper, 1.1)
            context.translateBy(x: 23.2, y: 23)
            context.rotate(by: .degrees(14))
            bar(-2, -14.6, 4, 15, paper.opacity(0.75))
        }
        .accessibilityHidden(true)
        .environment(\.layoutDirection, .leftToRight)
    }
}

private extension View {
    func wide() -> some View { frame(maxWidth: .infinity, minHeight: 36) }
    func field() -> some View { padding(.horizontal, 16).frame(height: 52).background(Color.card, in: .rect(cornerRadius: 14)).overlay { RoundedRectangle(cornerRadius: 14).stroke(.quaternary) } }
}
