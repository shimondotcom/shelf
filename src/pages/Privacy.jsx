import React from "react";
import { Link } from "react-router-dom";
import SiteFooter from "@/components/SiteFooter";
import { rich, t } from "@/i18n";
import { useDamageCover } from "@/lib/damageCover";

const Section = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

export default function Privacy() {
  const damage = useDamageCover();
  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <Link to="/" className="font-semibold text-foreground">Shelf</Link>
        </div>
      </nav>
      <main className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">{t("Privacy Policy")}</h1>
          <p className="text-sm text-muted-foreground">{t("Last updated December 29, 2026")}</p>
        </header>

        <Section title={t("What Shelf is")}>
          <p>{t("Shelf helps friends lend and borrow physical books. The hosted service at shelf.is is run by Ageless Industries, LLC (\"we\"). This policy explains what we store to make that work and who helps us run it.")}</p>
        </Section>

        <Section title={t("What we collect")}>
          <p>{rich("<0>Account details:</0> your email address and name. If you sign in with Google, we receive your name, email address and profile picture from Google. We do not receive your Google password.", {}, [<strong />])}</p>
          <p>{rich("<0>Things you add:</0> your books (including photos you upload or take of your shelf), your shelves and the neighborhood or town they're in if you tell us, your friends and groups, loans, waitlists, books you star or ask Dewey to look out for (only you see them), reviews, the books you're reading and your page in them, and an optional profile photo, phone number and bio.", {}, [<strong />])}</p>
          <p>{rich("<0>Photos of books:</0> we read them to find your books. If a book has no cover picture in the catalogue, we may cut its front cover out of your photo and use that as its cover. Anyone who can see the book sees its cover too. If you send Dewey a photo, the pictures he makes from it to answer you, with your books numbered or cut out, stay in our storage until you delete your account. Twilio, which carries the messages, also keeps the photos and voice messages you send.", {}, [<strong />])}</p>
          <p>{rich("<0>Book details:</0> when a book on Shelf is missing its description, ISBN or other details, we look them up in book catalogues and, through Anthropic's Claude, on the web. We use its title, author and cover for that, and never say whose book it is.", {}, [<strong />])}</p>
          <p>{rich("<0>Messages to Dewey:</0> if you text Dewey, we keep the conversation: what you write or say, what he answers (which can include names and book titles), and what it was about. We take out phone numbers, email addresses, links and codes first, and we don't keep your photos or recordings with it. We read these conversations, with the help of Anthropic's Claude, to fix mistakes and improve Shelf. Dewey also uses your earlier conversations with him, through Claude, to remember what you talked about and help you better. We keep them with no time limit, and delete them when you delete your account, tell Dewey to forget your chats, or ask us to.", {}, [<strong />])}</p>
          <p>{rich("<0>Email preferences:</0> which emails you have unsubscribed from.", {}, [<strong />])}</p>
        </Section>

        <Section title={t("How we use it")}>
          <p>{t("Only to run and improve Shelf: showing your books to the people you choose, tracking loans, and sending loan reminders, friend invitations and digests. You can unsubscribe from non-essential emails using the link in any email.")}</p>
          <p>{t("We do not sell your data and we do not show ads.")}</p>
        </Section>

        <Section title={t("Who sees your information")}>
          <p>{t("Your shelf is private to the friends and groups you connect with unless you make it public. People you lend to or borrow from see the details needed for that loan, such as your name and the book.")}{" "}{t("When at least two people have borrowed a book, Dewey can tell anyone on Shelf that it's one of the most borrowed: its title, its author and how many people borrowed it. He never says whose it is or who borrowed it.")}</p>
          <p>{t("If you choose to share with readers near you, everyone on Shelf who is signed in can see the outline of your neighborhood on the map, or a small circle in the middle of your neighborhood or town, never around your home, with your initials and your books, except the ones you hide. They don't see your name, your address, your email address or your phone number. Whoever you say yes to gets your name. You can turn this off at any time on your Profile page or by telling Dewey.")}</p>
          <p>{t("If you share one shelf with someone, which only happens after you both agree, they see all your books except the ones you hide, who has them and who asks for them, and they can lend, change and remove them. Friends and groups of either of you see the books of both, with your names and the neighborhood or town. They don't see the page you're on, the books you borrow or your chats with Dewey. When either of you stops sharing, each keeps the books they added.")}</p>
          <p>{t("Your friends, and anyone you send a friend request to, can see your email address. When you ask for a book, its owner sees your email address, and your phone number if you added one. The owner of a book you join the waitlist for, and the admins of a group you ask to join, see your email address too. Other people in your groups see your name, never your email address or phone number.")}</p>
          <p>{t("An admin of a lending group can add their friends on Shelf to it. We tell you when that happens, and you can leave at any time.")}{" "}{t("Members of a group can share its invite link, and whoever uses it is in the group right away. An admin can limit that to admins.")}{" "}{t("The people who run Shelf can share the link too, unless a group's admin has turned it off.")}{" "}{t("If you ask to join a group through its web link, its admins see your name, your email address and what you write about yourself, on the website and in a WhatsApp message from Dewey, and say yes or no. We delete what you wrote once they've answered.")}</p>
          <p>{t("If someone joins with your invite link and later asks to borrow a book, we may ask whether you know them. We keep your answer, and only you see it.")}{" "}{t("When you lend a book to someone by their phone number, we keep the number until they confirm the loan or the book is back. We never write to it ourselves: you send them the message.")}</p>
          <p>{t("If you tell us your neighborhood or town, your friends see it. People you only share a group with see just whether you're near them. If you answer with an address or share your location with Dewey, we look up the area with Google and keep only that. Twilio, which carries the messages, keeps what you sent. You can change or remove the area at any time.")}{" "}{t("While you type a place on the website, Google also gets what you've typed and very roughly where you are, to suggest places nearby.")}{" "}{t("If you use a friend's invite link and you two are too far apart to swap books, we tell both of you, but not where the other one is.")}</p>
          <p>{t("When a book changes hands, you can tell the other person where to pick it up, with a door code if there is one, or suggest a time and place to meet. Only the two of you see it. We keep it out of emails and of the Dewey conversations we save, and delete it when the book is handed over or the request is cancelled, or after 30 days if neither happens. It stays in your own WhatsApp chats, and Twilio, which carries the messages, keeps what was sent there.")}{" "}{t("You can add a photo of where the book is. The same goes for the photo, and it can only be opened through links that stop working after an hour.")}</p>
          {damage && <p>{t("When a deposit covers damage, the lender can add a photo of the book before the loan and, if it comes back damaged, a photo of the damage and a few words, and the borrower can answer. On Shelf only the two of you see them. We delete them within about 30 days after the matter is settled, or 180 days after a charge.")}</p>}
          <p>{t("If you save a card for deposits, Stripe keeps it. We keep only its brand, its last four digits, when it expires and Stripe's reference to it, until you remove it or delete your account. A lender never sees any of it.")}</p>
          <p>{t("So you don't have to type it again, we remember the last pickup address you gave, with its door code, until you replace or delete it. Only you see it, and it goes to someone borrowing a book only when you send it to them. You can delete it on your Profile page or by asking Dewey.")}</p>
          <p>{t("If you send a photo of a street bookcase, add a new one or report a problem with one, Claude checks it, and our administrators look at what it can't decide. Faces in the photo are blurred before we save it, and where it was taken is removed from it. To confirm the place we use the location in the photo or, if you allow it, your phone's, and keep only how far that was from the bookcase. What goes on the map is public but never says who sent it: only our administrators can see that. We delete photos we don't use after 30 days, and when you delete your account, everything you sent except what's on the map.")}</p>
          <p>{t("If one of your friends, or someone in your groups, connects an AI assistant such as Meta's Muse to their Shelf, the company behind it gets what they look up: the titles and authors of books they can borrow, your name if you have one of them, and whether it's free. It never gets your email address, your phone number or where you are. We keep which assistants you connected until you disconnect them.")}{" "}{t("If you share with readers near you, the same goes for people nearby who connect one, with your initials instead of your name.")}</p>
          <p>{t("Some books at street bookcases have a sticker with a QR code. Its page is open to anyone and shows where the book has been and on which days, never who had it, and we don't record who scanned it. If you ask for the nearest bookcase, that's worked out on your phone.")} {t("If you text Dewey about a sticker, that chat is kept like any other chat with him, and he remembers which book it was for 60 days, so you can tell him when you leave it somewhere. The book's page still never says it was you. A location you share to find a bookcase isn't kept.")}</p>
          <p>{t("Stickers that say \"This book belongs to\" are for your own books. Whoever scans one sees the book's title and cover and your first name, and can ask to borrow it or say they found it. They never see your phone number, your email or who has the book, and a book you hide shows no title. What someone who found your book writes goes only to you, and to whoever you share a shelf with, and is deleted after 30 days. If you give the book away, the sticker keeps its title but not your name.")}</p>
          <p>{t("The page you're on is only for you. If you join a group's reading board, the others on it see your name, how many pages and days you read in the last 7 days, and how many 👏 you got. They see the books you're reading only if you turn that on. You can leave the board at any time.")}</p>
        </Section>

        <Section title={t("Services we use")}>
          <p>{t("Shelf relies on these providers, who process data on our behalf: Supabase (database, sign-in and file storage), Vercel (hosting), Resend (email delivery), Google (Google sign-in and finding your neighborhood or town), ISBNdb (book details), Anthropic's Claude via Vercel (reading book titles from shelf photos you choose to scan, understanding and answering what you write to Dewey, sometimes with a web search, and, when someone asks Dewey for a suggestion or for a book they only half remember, choosing from the titles and authors their friends and groups can lend, without names), OpenAI via Vercel (turning voice messages you send Dewey into text), Twilio and WhatsApp (messages with Dewey, if you text him), and Stripe (payments for Shelf Plus and cards saved for deposits; we never see or store your card number).")}{" "}{t("When you add books through Dewey, Claude may also get the titles and authors of the books on your shelf, except hidden ones, and of books you want to read or have borrowed and rated, to choose one that you could borrow from those your friends and groups can lend.")}{" "}{t("Mapbox draws the map of street bookcases, so it receives the internet address of whoever opens that map and which part of it they look at. If you tap “Near me” there, your location stays in your browser and we don't receive it.")}{" "}{t("Mapbox also gets a place you look up there when the list doesn't have it.")}</p>
        </Section>

        <Section title={t("Children")}>
          <p>{t("Shelf is for people 18 and over, and we don't knowingly collect information from children. If someone tells Dewey they're under 18, he stops the conversation and doesn't keep what they write after that. If you think a child has an account, email us and we will delete it.")}</p>
        </Section>

        <Section title={t("Deleting your account")}>
          <p>{t("You can delete your account from your profile page. You can also email us and we will delete your account and the information tied to it.")}</p>
        </Section>

        <Section title={t("Contact")}>
          <p>{rich("Questions or requests: <0>hello@shelf.is</0>", {}, [<a className="text-primary hover:underline" href="mailto:hello@shelf.is" />])}</p>
        </Section>
      </main>
      <SiteFooter />
    </div>
  );
}
