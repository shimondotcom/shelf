import test from "node:test";
import assert from "node:assert/strict";
import { besidesOpen, isUnread, openRequests } from "../src/lib/openRequests.js";

const request = (id, more = {}) => ({ id, book_id: `book-${id}`, status: "approved", owner_email: "Maya@example.com", requester_email: "noam@example.com", created_date: "2026-12-20T10:00:00Z", ...more });
const ids = (rows) => rows.map((r) => r.id);

test("requests without an answer and approved ones not handed over are open", () => {
  const rows = [request("a", { status: "pending" }), request("b"), request("c", { status: "rejected" }), request("d", { status: "fulfilled" })];
  assert.deepEqual(ids(openRequests(rows, [], "maya@example.com")), ["a", "b"]);
});

test("an approved request is dealt with once that person has had the book", () => {
  const loan = { book_id: "book-a", borrower_email: "NOAM@example.com", created_date: "2026-12-21T10:00:00Z" };
  assert.deepEqual(openRequests([request("a")], [loan], "maya@example.com"), []);
  // An earlier loan, or someone else's, doesn't count.
  assert.equal(openRequests([request("a")], [{ ...loan, created_date: "2026-12-01T10:00:00Z" }], "maya@example.com").length, 1);
  assert.equal(openRequests([request("a")], [{ ...loan, borrower_email: "lea@example.com" }], "maya@example.com").length, 1);
});

test("on a shared shelf both see a new request, and only whoever said yes sees the handover", () => {
  const rows = [request("a", { status: "pending" }), request("b")];
  assert.deepEqual(ids(openRequests(rows, [], "partner@example.com")), ["a"]);
});

test("a borrow request isn't counted twice under the bell", () => {
  const asked = { type: "borrow_requested", book_id: "book-a", read: false };
  const other = { type: "group_joined", read: false };
  assert.deepEqual([asked, other].filter(isUnread), [other]);
  assert.deepEqual(besidesOpen([asked, other], [request("a")]), [other]);
  assert.deepEqual(besidesOpen([asked, other], []), [asked, other]);
});
