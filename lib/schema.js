// Maps entity names to Postgres tables and their columns.
// hidden: columns the database refuses to browsers, because they can hold someone else's address
// (0021_private_addresses.sql). A new column on such a table needs a grant there too.
export const SCHEMA = {
 "Book": {
  "table": "books",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "library_id",
   "isbn",
   "title",
   "author",
   "description",
   "cover_image",
   "published_year",
   "publisher",
   "pages",
   "language",
   "subjects",
   "edition",
   "binding",
   "status",
   "status_updated_at",
   "personal_rating",
   "personal_last_checkin",
   "owner_email",
   "borrower_email",
   "borrower_name",
   "due_date",
   "checked_out_date",
   "shared_group_ids",
   "qr_code_id",
   "requires_approval",
   "lent_by_email",
   "read_by_email"
  ],
  "jsonb": [
   "subjects",
   "shared_group_ids"
  ]
 },
 "BookSticker": {
  "table": "book_stickers",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "code",
   "batch",
   "title",
   "author",
   "isbn",
   "cover_image",
   "scans",
   "last_scanned_at",
   "kind",
   "book_id"
  ],
  "jsonb": []
 },
 "StickerFind": {
  "table": "sticker_finds",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "sticker_id",
   "owner_email",
   "place",
   "message",
   "contact",
   "status"
  ],
  "jsonb": []
 },
 "StickerEvent": {
  "table": "sticker_events",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "sticker_id",
   "kind",
   "bookcase_id"
  ],
  "jsonb": []
 },
 "Connection": {
  "table": "connections",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "requester_email",
   "requester_name",
   "recipient_email",
   "recipient_name",
   "status"
  ],
  "hidden": [
   "created_by",
   "created_by_id"
  ],
  "jsonb": []
 },
 "EmailPreference": {
  "table": "email_preferences",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "email",
   "marketing_unsubscribed",
   "all_unsubscribed",
   "unsubscribed_at"
  ],
  "jsonb": []
 },
 "EmailTemplate": {
  "table": "email_templates",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "key",
   "name",
   "subject",
   "html_body",
   "description",
   "variables"
  ],
  "jsonb": [
   "variables"
  ]
 },
 "ExtensionRequest": {
  "table": "extension_requests",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "book_id",
   "book_title",
   "library_id",
   "borrower_email",
   "borrower_name",
   "owner_email",
   "original_due_date",
   "requested_due_date",
   "reason",
   "status",
   "requested_date",
   "approval_token"
  ],
  "jsonb": []
 },
 "GroupInvitation": {
  "table": "group_invitations",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "group_id",
   "group_name",
   "invited_email",
   "invited_name",
   "invited_by_email",
   "invited_by_name",
   "token",
   "status",
   "accepted_at"
  ],
  "jsonb": []
 },
 "GroupJoinRequest": {
  "table": "group_join_requests",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "group_id",
   "group_name",
   "requester_email",
   "requester_name",
   "message",
   "status",
   "decided_by_email",
   "decided_at"
  ],
  "jsonb": []
 },
 "GroupMembership": {
  "table": "group_memberships",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "group_id",
   "group_name",
   "user_email",
   "user_name",
   "role",
   "status",
   "join_method",
   "invited_by_email",
   "joined_at"
  ],
  "jsonb": []
 },
 "GuestLoan": {
  "table": "guest_loans",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "book_id",
   "book_title",
   "book_author",
   "library_id",
   "owner_email",
   "owner_name",
   "guest_name",
   "guest_email",
   "due_date",
   "status",
   "confirm_token",
   "invited_at",
   "recipient_confirmed_at",
   "handed_over_at",
   "returned_at"
  ],
  "hidden": [
   "created_by",
   "created_by_id"
  ],
  "jsonb": []
 },
 "LendingGroup": {
  "table": "lending_groups",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "name",
   "description",
   "owner_email",
   "owner_name",
   "join_token",
   "join_link_active",
   "join_token_created_at"
  ],
  "jsonb": []
 },
 "LendingHistory": {
  "table": "lending_history",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "book_id",
   "book_title",
   "library_id",
   "borrower_name",
   "borrower_email",
   "checked_out_date",
   "returned_date",
   "due_date",
   "days_overdue",
   "status"
  ],
  "hidden": [
   "created_by",
   "created_by_id"
  ],
  "jsonb": []
 },
 "LendingRequest": {
  "table": "lending_requests",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "book_id",
   "book_title",
   "library_id",
   "requester_email",
   "requester_name",
   "requester_phone",
   "requester_phone_type",
   "owner_email",
   "owner_name",
   "status",
   "requested_date",
   "due_date",
   "notes"
  ],
  "hidden": [
   "created_by",
   "created_by_id"
  ],
  "jsonb": []
 },
 "Library": {
  "table": "libraries",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "name",
   "slug",
   "description",
   "address",
   "lat",
   "lng",
   "owner_email",
   "owner_name",
   "owner_username",
   "is_public",
   "visibility",
   "cover_image",
   "category"
  ],
  "jsonb": []
 },
 "Notification": {
  "table": "notifications",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "recipient_email",
   "type",
   "title",
   "message",
   "book_id",
   "book_title",
   "borrower_email",
   "borrower_name",
   "reviewer_email",
   "reviewer_name",
   "rating",
   "rated",
   "read"
  ],
  "hidden": [
   "created_by",
   "created_by_id",
   "reviewer_email"
  ],
  "jsonb": []
 },
 "NotificationQueue": {
  "table": "notification_queue",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "recipient_email",
   "category",
   "event_type",
   "payload",
   "status",
   "processed_at"
  ],
  "jsonb": [
   "payload"
  ]
 },
 "Review": {
  "table": "reviews",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "lending_history_id",
   "book_id",
   "book_title",
   "reviewer_email",
   "reviewer_name",
   "reviewee_email",
   "reviewee_name",
   "rating",
   "condition_score",
   "communication_score",
   "returned_on_time",
   "comment"
  ],
  "hidden": [
   "created_by",
   "created_by_id"
  ],
  "jsonb": []
 },
 "User": {
  "table": "users",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "email",
   "full_name",
   "role",
   "username",
   "bio",
   "avatar_url",
   "locale",
   "friends_nudge_last_sent_at",
   "friends_reminder_sent_at",
   "auth_user_id",
   "disabled",
   "phone_number",
   "phone_type",
   "share_books_with_groups"
  ],
  "jsonb": []
 },
 "Waitlist": {
  "table": "waitlist",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "book_id",
   "book_title",
   "library_id",
   "name",
   "email",
   "notified"
  ],
  "hidden": [
   "created_by",
   "created_by_id"
  ],
  "jsonb": []
 },
 "Subscription": {
  "table": "subscriptions",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "user_email",
   "plan",
   "status",
   "stripe_customer_id",
   "stripe_subscription_id",
   "price_interval",
   "current_period_end",
   "cancel_at_period_end"
  ],
  "jsonb": []
 },
 "UsageEvent": {
  "table": "usage_events",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "user_email",
   "kind"
  ],
  "jsonb": []
 },
 "WhatsappLink": {
  "table": "whatsapp_links",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "phone",
   "user_id"
  ],
  "jsonb": []
 },
 "WhatsappLinkCode": {
  "table": "whatsapp_link_codes",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "code",
   "user_id",
   "phone",
   "expires_at"
  ],
  "jsonb": []
 },
 "SavedCard": {
  "table": "saved_cards",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "user_email",
   "stripe_customer_id",
   "stripe_payment_method_id",
   "card_brand",
   "card_last4",
   "exp_month",
   "exp_year",
   "auto",
   "covers_damage"
  ],
  "jsonb": []
 },
 "KnownPerson": {
  "table": "known_people",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "lender_email",
   "borrower_email",
   "knows"
  ],
  "jsonb": []
 },
 "ShelfPartner": {
  "table": "shelf_partners",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "inviter_email",
   "invitee_email",
   "status",
   "accepted_at"
  ],
  "jsonb": []
 },
 "AssistantLink": {
  "table": "assistant_links",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "user_email",
   "assistant",
   "redirect_uri",
   "code_challenge",
   "code_hash",
   "token_hash",
   "expires_at"
  ],
  "jsonb": []
 },
 "Bookcase": {
  "table": "bookcases",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "name",
   "name_he",
   "address",
   "address_he",
   "area",
   "area_he",
   "city",
   "city_he",
   "lat",
   "lng",
   "about",
   "hours",
   "website",
   "photo",
   "photo_credit",
   "photo_page",
   "source",
   "gone"
  ],
  "jsonb": []
 },
 "BookcaseReport": {
  "table": "bookcase_reports",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "bookcase_id",
   "kind",
   "reporter_email",
   "reason",
   "place",
   "photo_path",
   "photo",
   "before",
   "verdict",
   "status",
   "decided_by",
   "decided_at",
   "asked_at"
  ],
  "jsonb": [
   "place",
   "before",
   "verdict"
  ]
 },
 "AreaOutline": {
  "table": "area_outlines",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "area",
   "lat",
   "lng",
   "osm_id",
   "line",
   "tries",
   "looked_at"
  ],
  "jsonb": [
   "line"
  ]
 },
 "BookWish": {
  "table": "book_wishes",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "user_email",
   "title",
   "author",
   "book_id",
   "found_at"
  ],
  "jsonb": []
 },
 "WhatsappAlert": {
  "table": "whatsapp_alerts",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "user_email",
   "kind",
   "message_sid"
  ],
  "jsonb": []
 },
 "WhatsappContact": {
  "table": "whatsapp_contacts",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "address",
   "sender",
   "user_email",
   "lang",
   "last_inbound_at",
   "stopped_at"
  ],
  "jsonb": []
 },
 "Deposit": {
  "table": "deposits",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "lending_request_id",
   "book_id",
   "book_title",
   "lender_email",
   "lender_name",
   "borrower_email",
   "borrower_name",
   "amount",
   "currency",
   "status",
   "due_date",
   "stripe_customer_id",
   "stripe_payment_method_id",
   "card_brand",
   "card_last4",
   "borrower_returned_at",
   "claimed_at",
   "charged_at",
   "stripe_payment_intent_id"
  ],
  "jsonb": []
 },
 "DeweyTurn": {
  "table": "dewey_turns",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "user_email",
   "text"
  ],
  "jsonb": []
 },
 "DeweyEvent": {
  "table": "dewey_events",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "user_email",
   "kind",
   "lang",
   "said",
   "reply",
   "wanted"
  ],
  "jsonb": []
 },
 "Reading": {
  "table": "reading",
  "columns": [
   "id",
   "created_date",
   "updated_date",
   "created_by",
   "created_by_id",
   "user_email",
   "book_id",
   "title",
   "author",
   "cover_image",
   "page",
   "pages",
   "status",
   "held",
   "log",
   "read_at",
   "finished_at"
  ],
  "jsonb": [
   "log"
  ]
 }
};
