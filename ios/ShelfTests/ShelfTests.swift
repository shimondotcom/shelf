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

    /// The website's rule (tests for src/lib/openRequests.js), so the number on Lending is the same.
    func testWhichRequestsStillNeedThem() throws {
        let asked = try JSONDecoder().decode([AskedFor].self, from: Data(#"""
        [{"id":"1","status":"pending","book_id":"a","requester_email":"x@e.com","owner_email":"partner@e.com"},
         {"id":"2","status":"approved","book_id":"b","requester_email":"X@e.com","owner_email":"Me@e.com","created_date":"2026-12-01T10:00:00+00:00"},
         {"id":"3","status":"approved","book_id":"c","requester_email":"y@e.com","owner_email":"me@e.com","created_date":"2026-12-01T10:00:00.5+00:00"},
         {"id":"4","status":"approved","book_id":"d","requester_email":"y@e.com","owner_email":"partner@e.com"}]
        """#.utf8))
        let loans = [Loan(book_id: "b", borrower_email: "x@e.com", created_date: "2026-12-02T10:00:00+00:00"),
                     Loan(book_id: "c", borrower_email: "y@e.com", created_date: "2026-12-01T10:00:00+00:00")] // an earlier one
        XCTAssertEqual(Home.open(asked, loans: loans, me: "me@e.com").map(\.id), ["1", "3"])
    }

    func testDays() {
        XCTAssertEqual(Day.text(Day.date("2026-07-28")!), "2026-07-28")
        XCTAssertNil(Day.date(nil))
        XCTAssertEqual(Day.left(Day.text(Day.adding(3))), 3)
        XCTAssertEqual(Day.status(Day.text(Day.adding(-1))), "Overdue by 1 day")
        XCTAssertTrue(Day.isLate("2026-01-01"))
        XCTAssertFalse(Day.isLate(nil))
    }

    func testReadsOnlyBookBarcodes() {
        XCTAssertEqual(ISBN.read("978-0-441-17271-9"), "9780441172719")
        XCTAssertEqual(ISBN.read("0-8044-2957-X"), "080442957X")
        XCTAssertNil(ISBN.read("9780441172718"))
        XCTAssertNil(ISBN.read("7290000000008")) // groceries
        XCTAssertNil(ISBN.read(""))
    }

    func testABookFromAPhotoOnItsWayToTheShelf() throws {
        let result = try JSONDecoder().decode([String: JSON].self, from: Data(#"""
        {"found":false,"owned":false,"title":null,"query":{"title":"The Secret","author":"","isbn":""},
         "matches":[{"title":"The Secret History","author":"Donna Tartt","isbn13":"9781400031702","pages":559,"subjects":["Fiction"],"edition":""}]}
        """#.utf8))
        var book = FoundBook(result)
        XCTAssertEqual(book.title, "The Secret")
        XCTAssertFalse(book.isSure)
        book.take(book.others[0])
        let data = book.bookData
        XCTAssertEqual(data["title"] as? String, "The Secret History")
        XCTAssertEqual(data["isbn"] as? String, "9781400031702")
        XCTAssertEqual(data["pages"] as? Int, 559)
        XCTAssertEqual(data["subjects"] as? [String], ["Fiction"])
        XCTAssertNil(data["edition"])
        XCTAssertTrue(JSONSerialization.isValidJSONObject(data))
    }

    func testAddressesInAQuestionToTheDatabase() {
        XCTAssertEqual(ShelfServer.escaped("in.(\"a+b@e.com\")"), "in.%28%22a%2Bb%40e.com%22%29")
        XCTAssertEqual(ShelfServer.anyOf(["a", "b"]), #"in.("a","b")"#)
        XCTAssertEqual(Person.name("guest-1@phone.shelf.is"), "Someone from WhatsApp")
        XCTAssertEqual(Person.name("Tal", "tal@example.com"), "Tal")
    }
}
