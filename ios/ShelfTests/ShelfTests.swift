import XCTest
@testable import Shelf

final class ShelfTests: XCTestCase {
    /// The server works the code out from the secret the same way (server/signIn.js).
    func testWhatsAppCodeIsTheOneTheServerExpects() {
        let request = WhatsAppRequest(secret: String(repeating: "ab", count: 32))
        XCTAssertEqual(request.code, "LOGIN-J5D745NWED")
        XCTAssertEqual(request.url.absoluteString, "https://wa.me/12165009420?text=Sign%20in%20to%20Shelf:%20LOGIN-J5D745NWED")
        XCTAssertEqual(WhatsAppRequest().secret.count, 64)
        XCTAssertNotEqual(WhatsAppRequest().secret, WhatsAppRequest().secret)
    }

    func testReadsASession() throws {
        let now = Date(timeIntervalSince1970: 1000)
        let tokens = try Session.read(Data(#"{"access_token":"a","refresh_token":"r","expires_in":3600,"user":{}}"#.utf8), now: now)
        XCTAssertEqual(tokens.access, "a")
        XCTAssertEqual(tokens.refresh, "r")
        XCTAssertEqual(tokens.expires, Date(timeIntervalSince1970: 4600))
    }

    func testFindsTheAccountInAToken() {
        let id = "1b4e28ba-2fa1-41d2-883f-0016d3cca427"
        let middle = Data(#"{"sub":"\#(id)","role":"authenticated"}"#.utf8).base64EncodedString().replacingOccurrences(of: "=", with: "")
        XCTAssertEqual(ShelfServer.userID(in: "x.\(middle).y"), id)
        XCTAssertNil(ShelfServer.userID(in: "x.y.z"))
        XCTAssertNil(ShelfServer.userID(in: "nothing"))
    }

    func testBookcaseNames() throws {
        let found = try JSONDecoder().decode(Bookcase.self, from: Data(#"{"id":"n1","address":"Meron","address_he":"מירון","city":"Haifa","city_he":"חיפה","lat":32,"lng":35,"website":"javascript:alert(1)"}"#.utf8))
        XCTAssertEqual(found.title, "Meron")
        XCTAssertEqual(found.place, "Haifa")
        XCTAssertNil(found.webPage)
        XCTAssertTrue(found.searched.contains("מירון"))
    }

    func testSearchingIgnoresAccentsAndPunctuation() {
        XCTAssertEqual("Be’er-Sheva".plain, "be er sheva")
        XCTAssertEqual("Café  Brontë".plain, "cafe bronte")
        XCTAssertEqual("תל־אָבִיב".plain, "תל אביב")
    }

    /// The middle of a horseshoe is outside it, so the number has to go in one of its arms.
    func testTheNumberIsInsideTheNeighborhood() throws {
        let horseshoe = [[0.0, 0.0], [3, 0], [3, 3], [2, 3], [2, 1], [1, 1], [1, 3], [0, 3]]
        let at = try XCTUnwrap(Neighborhood.roomiest(horseshoe))
        XCTAssertFalse((1...2).contains(at.longitude) && at.latitude > 1)
    }
}
