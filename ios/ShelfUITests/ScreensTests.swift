import XCTest

/// Goes through the app like a person would and keeps a picture of each screen. The people are made up
/// (stubs.json); the street bookcases are the real ones from shelf.is.
final class ScreensTests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() { continueAfterFailure = false }

    private func open(signedIn: Bool = true, hebrew: Bool = false, dark: Bool = false) throws {
        app = XCUIApplication()
        if signedIn {
            let stubs = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "stubs", withExtension: "json"))
            app.launchEnvironment["SHELF_STUBS"] = Self.withDays(try String(contentsOf: stubs, encoding: .utf8))
        }
        if hebrew { app.launchArguments += ["-AppleLanguages", "(he)", "-AppleLocale", "he_IL"] }
        if dark { app.launchEnvironment["SHELF_DARK"] = "1" }
        app.launch()
    }

    /// "@day-2@" is the day before yesterday, so nothing made up ever gets old.
    private static func withDays(_ text: String) -> String {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = "yyyy-MM-dd"
        return (-60...60).reduce(text) { $0.replacingOccurrences(of: "@day\($1)@", with: format.string(from: Calendar.current.date(byAdding: .day, value: $1, to: .now)!)) }
    }

    private func tab(_ name: String) { app.tabBars.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch.tap() }

    private func keep(_ name: String, after seconds: TimeInterval = 2) {
        Thread.sleep(forTimeInterval: seconds)
        let picture = XCTAttachment(screenshot: app.screenshot())
        picture.name = name
        picture.lifetime = .keepAlways
        add(picture)
    }

    /// The button on top, when the window underneath has one with the same name.
    private func front(_ name: String) throws -> XCUIElement {
        try XCTUnwrap(app.buttons.matching(identifier: name).allElementsBoundByIndex.last { $0.isHittable })
    }

    private func element(_ words: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", words)).firstMatch
    }

    func testMapAndShelves() throws {
        try open()
        XCTAssertTrue(element("Neve Tzedek").waitForExistence(timeout: 30))
        keep("1-map", after: 12)

        element("Florentin, 3 shelves").tap()
        let dune = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Dune'")).firstMatch
        XCTAssertTrue(dune.waitForExistence(timeout: 10))
        keep("2-neighborhood", after: 8)
        dune.tap()
        XCTAssertTrue(app.staticTexts["D.L.'s shelf"].waitForExistence(timeout: 5))
        keep("3-book")

        app.buttons["Ask to borrow"].tap()
        XCTAssertTrue(app.buttons["Send Request"].waitForExistence(timeout: 5))
        keep("3b-ask")
        app.buttons["Send Request"].tap()
        XCTAssertTrue(app.staticTexts["Request sent!"].waitForExistence(timeout: 5))
        app.buttons["Done"].tap()
        XCTAssertTrue(element("Request sent").waitForExistence(timeout: 5))
    }

    func testMyShelf() throws {
        try open()
        tab("My shelf")
        XCTAssertTrue(element("Dune, Frank Herbert").waitForExistence(timeout: 10))
        keep("12-my-shelf", after: 8)

        // A page.
        element("The Overstory").tap()
        XCTAssertTrue(app.buttons["I finished it"].waitForExistence(timeout: 5))
        keep("13-reading")
        app.buttons["Save"].tap()
        XCTAssertTrue(element("50").waitForExistence(timeout: 5))

        // Lending a book by phone number.
        element("Dune, Frank Herbert").tap()
        XCTAssertTrue(app.buttons["Lend Book"].waitForExistence(timeout: 5))
        keep("14-own-book")
        app.buttons["Lend Book"].tap()
        XCTAssertTrue(app.buttons["Dana Katz"].waitForExistence(timeout: 5))
        app.buttons["Lend to someone else"].tap()
        let phone = app.textFields["Borrower's phone number"]
        XCTAssertTrue(phone.waitForExistence(timeout: 5))
        phone.tap()
        phone.typeText("+972540000000")
        keep("15-lend")
        app.swipeUp()
        try front("Lend Book").tap()
        XCTAssertTrue(element("Send on WhatsApp").waitForExistence(timeout: 5))
        keep("16-send-this")
        try front("Done").tap()
        XCTAssertTrue(element("Send on WhatsApp").waitForNonExistence(timeout: 10))

        // Deleting asks first, and says who waits for it.
        let delete = app.buttons["Delete"].firstMatch
        for _ in 0..<3 where !delete.isHittable { app.swipeUp() }
        keep("16b-after")
        delete.tap()
        XCTAssertTrue(app.alerts["Delete book?"].waitForExistence(timeout: 5))
        XCTAssertTrue(element("Waiting to borrow it").exists)
        keep("17-delete")
        app.alerts.buttons["Cancel"].tap()
    }

    func testAddingBooks() throws {
        try open()
        tab("My shelf")
        XCTAssertTrue(app.buttons["Add books"].waitForExistence(timeout: 10))
        app.buttons["Add books"].tap()
        let isbn = app.textFields["Enter ISBN"]
        XCTAssertTrue(isbn.waitForExistence(timeout: 5))
        keep("18-add")
        isbn.tap()
        isbn.typeText("123\n")
        XCTAssertTrue(element("That isn't an ISBN").waitForExistence(timeout: 5))
        isbn.tap()
        isbn.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 3) + "978-0-441-17271-9\n")
        XCTAssertTrue(element("Already on your shelf").waitForExistence(timeout: 5))
        app.buttons["Add 1 book"].tap()
        XCTAssertTrue(app.staticTexts["Added 1 book!"].waitForExistence(timeout: 5))
        app.buttons["Done"].tap()

        // A photo of a shelf: one of the pictures every simulated iPhone comes with.
        XCTAssertTrue(app.buttons["Add books"].waitForExistence(timeout: 5))
        app.buttons["Add books"].tap()
        app.buttons["Choose a photo"].tap()
        let photo = app.images.matching(NSPredicate(format: "label BEGINSWITH 'Photo'")).firstMatch
        XCTAssertTrue(photo.waitForExistence(timeout: 30))
        sleep(2)
        photo.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() // Apple's own window says it can't be tapped
        XCTAssertTrue(element("Needs review").waitForExistence(timeout: 20))
        keep("19-found", after: 5)
        element("The Secret History").tap()
        XCTAssertFalse(element("Needs review").exists)
        app.buttons["Add 2 books"].tap()
        XCTAssertTrue(app.staticTexts["Added 2 books!"].waitForExistence(timeout: 5))
    }

    func testLending() throws {
        try open()
        XCTAssertTrue(app.tabBars.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Lending'")).firstMatch.waitForExistence(timeout: 10))
        tab("Lending")
        XCTAssertTrue(app.buttons["Approve without a deposit"].waitForExistence(timeout: 10))
        keep("20-lending", after: 5)
        app.buttons["Decline"].tap()
        XCTAssertTrue(app.buttons["Decline Request"].waitForExistence(timeout: 5))
        keep("21-decline")
        app.buttons["Keep Request"].tap()
        XCTAssertTrue(app.buttons["Approve without a deposit"].waitForExistence(timeout: 5))
        app.buttons["Approve without a deposit"].tap()
        let pickup = app.buttons["Leave it for pickup"].firstMatch
        XCTAssertTrue(pickup.waitForExistence(timeout: 5))
        pickup.tap()
        XCTAssertTrue(app.buttons["Send to Yoav Mizrahi"].waitForExistence(timeout: 5))
        keep("22-plan")
        app.buttons["Cancel"].firstMatch.tap()
        app.swipeUp()
        keep("23-lent")
        element("Normal People").tap()
        XCTAssertTrue(app.buttons["Request more time"].waitForExistence(timeout: 5))
        app.swipeUp()
        keep("24-borrowed")
    }

    func testMyShelfInHebrewAndDark() throws {
        try open(hebrew: true, dark: true)
        tab("המדף שלי")
        XCTAssertTrue(element("Dune").waitForExistence(timeout: 10))
        keep("25-hebrew-shelf", after: 8)
        tab("בהשאלה")
        XCTAssertTrue(element("Piranesi").waitForExistence(timeout: 10))
        keep("26-hebrew-lending")
    }

    func testSearchAndBookcase() throws {
        try open()
        app.buttons["search"].tap()
        let field = app.searchFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        field.tap()
        field.typeText("Jerusalem")
        keep("4-search")
        let found = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Jerusalem' AND NOT label BEGINSWITH 'Show'")).firstMatch
        XCTAssertTrue(found.waitForExistence(timeout: 20))
        found.tap()
        XCTAssertTrue(app.buttons["Directions"].waitForExistence(timeout: 10))
        keep("5-bookcase", after: 6)
    }

    func testSigningIn() throws {
        try open(signedIn: false)
        XCTAssertTrue(element("At people's homes").waitForExistence(timeout: 30))
        keep("6-signed-out", after: 10)
        app.buttons["Account"].tap()
        XCTAssertTrue(app.buttons["Continue with WhatsApp"].waitForExistence(timeout: 10))
        keep("7-sign-in")
        app.buttons["Continue with WhatsApp"].tap()
        XCTAssertTrue(app.buttons["Open WhatsApp and send"].waitForExistence(timeout: 10))
        // The real server, with a code nobody was sent.
        app.textFields["Code from Dewey"].tap()
        app.textFields["Code from Dewey"].typeText("000000")
        app.buttons["Sign in"].firstMatch.tap()
        XCTAssertTrue(element("That code has expired").waitForExistence(timeout: 20))
        keep("8-whatsapp")
    }

    func testHebrew() throws {
        try open(hebrew: true)
        XCTAssertTrue(element("Neve Tzedek").waitForExistence(timeout: 30))
        keep("9-hebrew", after: 10)
    }

    func testDark() throws {
        try open(dark: true)
        XCTAssertTrue(element("Neve Tzedek").waitForExistence(timeout: 30))
        keep("10-dark", after: 10)
    }

    func testIconOnTheHomeScreen() throws {
        try open()
        XCUIDevice.shared.press(.home)
        app = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let icon = app.icons["Shelf"].firstMatch
        XCTAssertTrue(icon.waitForExistence(timeout: 10))
        if !icon.isHittable { app.swipeLeft() }
        keep("11-home-screen")
    }
}
