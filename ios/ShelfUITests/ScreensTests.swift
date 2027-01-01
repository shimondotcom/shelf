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
            app.launchEnvironment["SHELF_STUBS"] = try String(contentsOf: stubs, encoding: .utf8)
        }
        if hebrew { app.launchArguments += ["-AppleLanguages", "(he)", "-AppleLocale", "he_IL"] }
        if dark { app.launchEnvironment["SHELF_DARK"] = "1" }
        app.launch()
    }

    private func keep(_ name: String, after seconds: TimeInterval = 2) {
        Thread.sleep(forTimeInterval: seconds)
        let picture = XCTAttachment(screenshot: app.screenshot())
        picture.name = name
        picture.lifetime = .keepAlways
        add(picture)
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
