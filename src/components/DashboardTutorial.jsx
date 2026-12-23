import { useState } from "react";
import { X, ChevronRight, Sparkles, Plus, Settings, BookOpen, Users, UsersRound, Bell, Inbox, Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/brand/Logo";
import { rich, t } from "@/i18n";

const SAMPLE_BOOKS = [
  { title: t("Atomic Habits"), color: "bg-primary text-primary-foreground" },
  { title: t("Dune"), color: "bg-marigold" },
  { title: t("The Alchemist"), color: "bg-accent" },
  { title: "1984", color: "bg-clay text-white" },
  { title: t("Sapiens"), color: "bg-[#2E3A4B] text-white" },
  { title: t("Deep Work"), color: "bg-[#E9DCC4]" },
];

const WelcomeIllustration = () => (
  <div className="w-full rounded-xl bg-secondary border border-border overflow-hidden mb-4">
    <div className="bg-card border-b border-border px-3 py-2 flex items-center gap-2">
      <LogoMark className="w-4 h-4" />
      <span className="text-xs font-semibold text-foreground font-fraunces">Shelf</span>
      <div className="ms-auto flex gap-1.5">
        <div className="h-5 px-2 whitespace-nowrap rounded bg-muted text-[9px] flex items-center justify-center text-muted-foreground">{t("Friends")}</div>
        <div className="h-5 px-2 whitespace-nowrap rounded bg-primary text-[9px] flex items-center justify-center text-primary-foreground font-medium">{t("Dashboard")}</div>
      </div>
    </div>
    <div className="px-3 py-3">
      <div className="h-3 w-32 bg-foreground/10 rounded mb-1.5" />
      <div className="h-2 w-48 bg-foreground/[0.06] rounded mb-3" />
      <div className="grid grid-cols-6 gap-1.5">
        {SAMPLE_BOOKS.map((book, i) => (
          <div key={i} className={`aspect-[2/3] rounded-md ${book.color} shadow-sm flex flex-col items-center justify-center p-1`}>
            <div className="text-[7px] font-semibold text-center leading-tight opacity-80 line-clamp-3 font-fraunces"><bdi>{book.title}</bdi></div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

const LibrariesIllustration = () => (
  <div className="w-full rounded-xl bg-secondary border border-border overflow-hidden mb-4">
    <div className="px-3 py-2 border-b border-border flex gap-1.5 overflow-hidden">
      {[t("Shared With Me"), t("What I'm Sharing"), t("Lending")].map((tab, i) => (
        <div key={tab} className={`text-[9px] px-2 py-1 rounded font-medium whitespace-nowrap ${i === 1 ? "bg-primary/10 text-primary border-b-2 border-primary" : "text-muted-foreground"}`}>{tab}</div>
      ))}
    </div>
    <div className="px-3 py-2 space-y-2">
      <div className="bg-card rounded-lg border border-border p-2">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs">🏡</span>
            <div className="h-2.5 w-20 bg-muted rounded" />
          </div>
          <div className="flex gap-1">
            <div className="h-5 px-2 whitespace-nowrap rounded bg-muted text-[8px] flex items-center justify-center text-muted-foreground">{t("Edit")}</div>
            <div className="h-5 px-2 whitespace-nowrap rounded bg-primary text-[8px] flex items-center justify-center text-primary-foreground">{t("+ Add Book")}</div>
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="aspect-[2/3] rounded bg-accent border border-border" />
          ))}
        </div>
      </div>
    </div>
  </div>
);

const AddBookIllustration = () => (
  <div className="w-full rounded-xl bg-secondary border border-border overflow-hidden mb-4">
    <div className="bg-card/90 rounded-xl border border-border mx-3 my-2 p-3 shadow-md">
      <div className="flex items-center justify-between mb-2">
        <div className="h-3 w-20 bg-foreground/20 rounded" />
        <div className="h-4 w-4 rounded bg-muted" />
      </div>
      <div className="h-10 w-full rounded-lg bg-primary flex items-center justify-center gap-1.5 mb-2">
        <span className="text-[10px] text-primary-foreground font-medium">{t("📷 Scan Barcode")}</span>
      </div>
      <div className="text-center text-[8px] text-muted-foreground mb-2">{t("— or —")}</div>
      <div className="flex gap-1 mb-2">
        <div className="flex-1 h-7 rounded bg-background border border-border" />
        <div className="h-7 w-7 rounded bg-primary/10 border border-border flex items-center justify-center text-[10px]">🔍</div>
      </div>
      <div className="flex gap-2 items-center p-2 bg-accent rounded-lg">
        <div className="w-8 h-11 rounded bg-primary/20 border border-primary/30 shrink-0" />
        <div className="space-y-1 flex-1">
          <div className="h-2 w-24 bg-muted rounded" />
          <div className="h-1.5 w-16 bg-muted/60 rounded" />
        </div>
      </div>
    </div>
  </div>
);

const ScanShelfIllustration = () => (
  <div className="w-full rounded-xl bg-secondary border border-border overflow-hidden mb-4">
    <div className="grid grid-cols-2 gap-2 p-3">
      {/* Scan Shelf side */}
      <div className="bg-card rounded-lg border border-primary/40 p-2 flex flex-col items-center text-center">
        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center mb-1.5">
          <Camera className="w-4 h-4 text-primary" />
        </div>
        <div className="text-[9px] font-semibold text-foreground mb-0.5">{t("Scan Shelf")}</div>
        <div className="text-[7px] text-muted-foreground leading-tight">{t("One photo → many books at once")}</div>
        <div className="grid grid-cols-4 gap-0.5 mt-2">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="w-2 h-5 rounded-sm bg-accent border border-border" />
          ))}
        </div>
      </div>
      {/* Add Book side */}
      <div className="bg-card rounded-lg border border-border p-2 flex flex-col items-center text-center">
        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center mb-1.5">
          <Plus className="w-4 h-4 text-primary" />
        </div>
        <div className="text-[9px] font-semibold text-foreground mb-0.5">{t("Add Book")}</div>
        <div className="text-[7px] text-muted-foreground leading-tight">{t("One book at a time, precisely")}</div>
        <div className="flex items-center gap-1.5 mt-2 p-1 bg-accent rounded">
          <div className="w-3 h-4 rounded-sm bg-primary/20 border border-primary/30" />
          <div className="space-y-0.5">
            <div className="h-1 w-8 bg-muted rounded" />
            <div className="h-1 w-5 bg-muted/60 rounded" />
          </div>
        </div>
      </div>
    </div>
  </div>
);

const BrowseIllustration = () => (
  <div className="w-full rounded-xl bg-secondary border border-border overflow-hidden mb-4">
    <div className="px-3 py-2 border-b border-border flex gap-1.5 overflow-hidden">
      {[t("Shared With Me"), t("What I'm Sharing"), t("Lending")].map((tab, i) => (
        <div key={tab} className={`text-[9px] px-2 py-1 rounded font-medium whitespace-nowrap ${i === 0 ? "bg-primary/10 text-primary border-b-2 border-primary" : "text-muted-foreground"}`}>{tab}</div>
      ))}
    </div>
    <div className="px-3 py-2">
      <div className="text-[9px] text-muted-foreground mb-2">{t("12 books from 3 friends")}</div>
      <div className="grid grid-cols-6 gap-1.5">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="space-y-1">
            <div className="aspect-[2/3] rounded-md shadow-sm relative overflow-hidden">
              <div className={`absolute inset-0 ${["bg-primary","bg-marigold","bg-clay","bg-accent","bg-[#2E3A4B]","bg-[#E9DCC4]"][i]}`} />
              <div className={`absolute top-1 end-1 w-1.5 h-1.5 rounded-full ring-1 ring-white ${i < 4 ? "bg-green-400" : "bg-amber-400"}`} />
            </div>
            <div className="h-1 w-full bg-foreground/10 rounded" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

const GroupsIllustration = () => (
  <div className="w-full rounded-xl bg-secondary border border-border overflow-hidden mb-4">
    <div className="px-3 py-2 border-b border-border flex gap-1.5 overflow-hidden">
      {[t("Shared With Me"), t("What I'm Sharing"), t("Groups")].map((tab, i) => (
        <div key={tab} className={`text-[9px] px-2 py-1 rounded font-medium whitespace-nowrap ${i === 2 ? "bg-primary/10 text-primary border-b-2 border-primary" : "text-muted-foreground"}`}>{tab}</div>
      ))}
    </div>
    <div className="px-3 py-2">
      <div className="bg-card rounded-lg border border-border p-2">
        <div className="flex items-center gap-1.5 mb-1.5">
          <UsersRound className="w-3 h-3 text-primary" />
          <span className="text-[9px] font-semibold text-foreground">{t("Book Club")}</span>
          <span className="text-[7px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full ms-auto">{t("Admin")}</span>
        </div>
        <div className="flex items-center gap-1 mb-2">
          {["A", "J", "S"].map((l, i) => (
            <div key={i} className="w-4 h-4 rounded-full bg-primary/15 text-primary text-[7px] font-medium flex items-center justify-center border border-card -ms-0.5 first:ms-0">{l}</div>
          ))}
          <span className="text-[7px] text-muted-foreground ms-1">{t("6 members · 4 books shared")}</span>
        </div>
        <div className="grid grid-cols-6 gap-1">
          {["bg-primary", "bg-marigold", "bg-clay", "bg-accent", "bg-[#2E3A4B]", "bg-[#E9DCC4]"].map((c, i) => (
            <div key={i} className="aspect-[2/3] rounded shadow-sm relative overflow-hidden">
              <div className={`absolute inset-0 ${c}`} />
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-center gap-1 mt-2 py-1 rounded bg-primary text-[8px] text-primary-foreground font-medium">
        {t("Your whole shelf is shared here")}
      </div>
    </div>
  </div>
);

const RequestsIllustration = () => (
  <div className="w-full rounded-xl bg-secondary border border-border overflow-hidden mb-4">
    <div className="px-3 py-2 border-b border-border flex gap-1.5 overflow-hidden">
      {[t("Shared With Me"), t("What I'm Sharing"), t("Lending")].map((tab, i) => (
        <div key={tab} className={`text-[9px] px-2 py-1 rounded font-medium whitespace-nowrap flex items-center gap-1 ${i === 2 ? "bg-primary/10 text-primary border-b-2 border-primary" : "text-muted-foreground"}`}>
          {tab}
          {i === 2 && <span className="text-[7px] bg-primary/10 text-primary px-1 rounded-full">2</span>}
        </div>
      ))}
    </div>
    <div className="px-3 py-2 space-y-1.5">
      {[
        { name: t("Alex"), book: t("Atomic Habits") },
        { name: t("Jordan"), book: t("Dune") },
      ].map((r, i) => (
        <div key={i} className="bg-card rounded-lg border border-border p-2">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-5 h-5 rounded-full bg-primary/15 flex items-center justify-center text-[8px] text-primary font-medium">{r.name[0]}</div>
            <div className="text-[8px] text-foreground">
              {rich("<0>{name}</0> wants <1>\"{book}\"</1>", { name: r.name, book: r.book }, [<span className="font-medium" />, <span className="text-primary" />])}
            </div>
          </div>
          <div className="flex gap-1">
            <div className="flex-1 h-5 rounded bg-primary text-[8px] flex items-center justify-center text-primary-foreground font-medium">{t("Approve")}</div>
            <div className="flex-1 h-5 rounded bg-muted text-[8px] flex items-center justify-center text-muted-foreground">{t("Decline")}</div>
          </div>
        </div>
      ))}
    </div>
  </div>
);

const NotificationsIllustration = () => (
  <div className="w-full rounded-xl bg-secondary border border-border overflow-hidden mb-4">
    <div className="px-3 py-2 border-b border-border">
      <div className="text-[10px] font-semibold font-fraunces text-foreground">{t("Notifications")}</div>
      <div className="text-[8px] text-muted-foreground">{t("Your borrowing and lending activity")}</div>
    </div>
    <div className="px-3 py-2 space-y-1.5">
      {[
        { name: t("Alex borrowed"), book: t("Atomic Habits"), time: t("2 days ago"), dot: "bg-amber-400" },
        { name: t("Sam returned"), book: t("The Alchemist"), time: t("5 days ago"), dot: "bg-green-400" },
        { name: t("Jordan borrowed"), book: t("Dune"), time: t("1 week ago"), dot: "bg-amber-400" },
      ].map((n, i) => (
        <div key={i} className="bg-card rounded-lg border border-border p-2 flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full shrink-0 ${n.dot}`} />
          <div className="flex-1 min-w-0">
            <div className="text-[8px] text-foreground font-medium truncate">{n.name} <span className="text-primary">"{n.book}"</span></div>
            <div className="text-[7px] text-muted-foreground">{n.time}</div>
          </div>
        </div>
      ))}
    </div>
  </div>
);

const TUTORIAL_STEPS = [
  {
    id: "welcome",
    title: t("Welcome to Shelf! 👋"),
    description: t("Let's take a quick tour of your dashboard to help you get started."),
    icon: Sparkles,
    illustration: WelcomeIllustration,
    highlight: null,
  },
  {
    id: "libraries",
    title: t("Your Libraries"),
    description: t("This is where you'll see all your library locations. Add books, track lending, and manage your collection."),
    icon: BookOpen,
    illustration: LibrariesIllustration,
    highlight: { selector: "[data-tutorial='my-library']", position: "below" },
  },
  {
    id: "scan-vs-add",
    title: t("Two Ways to Add Books"),
    description: t("Use 'Scan Shelf' to snap one photo of your bookshelf and import many books at once — we read the spines for you. Use 'Add Book' to add a single book precisely, by scanning its barcode, searching ISBN, or entering it manually."),
    icon: Camera,
    illustration: ScanShelfIllustration,
    highlight: { selector: "[data-tutorial='add-book-btn']", position: "below" },
  },
  {
    id: "add-book",
    title: t("Add a Single Book"),
    description: t("Click 'Add Book' to add one book at a time. Scan its barcode or search by ISBN to auto-fill the details."),
    icon: Plus,
    illustration: AddBookIllustration,
    highlight: { selector: "[data-tutorial='add-book-btn']", position: "below" },
  },
  {
    id: "edit-library",
    title: t("Edit Settings"),
    description: t("Use the Edit button to update your library name, address, or visibility settings."),
    icon: Settings,
    illustration: LibrariesIllustration,
    highlight: { selector: "[data-tutorial='edit-lib-btn']", position: "below" },
  },
  {
    id: "browse",
    title: t("Browse Shared Books"),
    description: t("Switch to 'Shared With Me' to see books from your friends' shelves and your lending groups."),
    icon: Users,
    illustration: BrowseIllustration,
    highlight: { selector: "[data-tutorial='browse-tab']", position: "below" },
  },
  {
    id: "groups",
    title: t("Share Within a Group"),
    description: t("Beyond friends, you can lend within a private group — a book club, your family, your building. Everything on your shelf is shared with the group automatically, so members can request it without being your friend. Find them under 'Groups' (in the top bar on a computer, or the bottom bar on your phone)."),
    icon: UsersRound,
    illustration: GroupsIllustration,
    highlight: null,
  },
  {
    id: "requests",
    title: t("Approve Borrow Requests"),
    description: t("When a friend asks to borrow one of your books, it shows up under 'Lending' — the same tab where you track books you've lent out and books you've borrowed. Approve to lend it out, or decline."),
    icon: Inbox,
    illustration: RequestsIllustration,
    highlight: null,
  },
  {
    id: "notifications",
    title: t("Notifications"),
    description: t("Get notified when friends borrow or return your books. You'll also receive weekly updates about new additions."),
    icon: Bell,
    illustration: NotificationsIllustration,
    highlight: { selector: "[data-tutorial='notifications-tab']", position: "below" },
  },
  {
    id: "complete",
    title: t("You're All Set! 🎉"),
    description: t("You now know the basics. Start by adding your first book or connecting with friends!"),
    icon: Sparkles,
    illustration: WelcomeIllustration,
    highlight: null,
  },
];

export default function DashboardTutorial({ onComplete, onDismiss, hasLibraries }) {
  const [currentStep, setCurrentStep] = useState(0);

  const dismiss = onDismiss || onComplete;

  const steps = hasLibraries
    ? TUTORIAL_STEPS
    : TUTORIAL_STEPS.filter(s => s.id !== "edit-library");

  const currentVisibleStep = steps[currentStep];
  const CurrentIcon = currentVisibleStep.icon;

  const nextStep = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onComplete();
    }
  };

  const prevStep = () => {
    if (currentStep > 0) setCurrentStep(currentStep - 1);
  };

  const skipTutorial = () => dismiss();

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      {/* Highlight overlay */}
      {currentVisibleStep.highlight && (
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-black/50" />
        </div>
      )}

      {/* Tutorial card */}
      <div 
        className={`relative bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto px-6 pb-6 pt-12 z-10 ${
          currentVisibleStep.highlight ? "pointer-events-auto" : ""
        }`}
        data-tutorial="tutorial-card"
      >
        {/* Close button */}
        <button
          onClick={skipTutorial}
          aria-label={t("Close tour")}
          className="absolute top-2 end-2 w-10 h-10 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Illustration */}
        {currentVisibleStep.illustration && <currentVisibleStep.illustration />}

        {/* Icon + Title */}
        <div className="flex items-center gap-3 mb-2">
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
            <CurrentIcon className="w-4 h-4 text-primary" />
          </div>
          <h2 className="font-fraunces text-xl font-semibold leading-snug">
            {currentVisibleStep.title}
          </h2>
        </div>

        {/* Description */}
        <p className="text-muted-foreground text-sm mb-6 leading-relaxed">
          {currentVisibleStep.description}
        </p>

        {/* Progress dots */}
        <div className="flex items-center gap-2 mb-6">
          {steps.map((_, index) => (
            <div
              key={index}
              className={`h-2 rounded-full transition-all ${
                index === currentStep
                  ? "w-8 bg-primary"
                  : "w-2 bg-muted"
              }`}
            />
          ))}
        </div>

        {/* Navigation */}
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            onClick={skipTutorial}
            className="text-muted-foreground"
          >
            {t("Skip")}
          </Button>
          
          <div className="flex items-center gap-2">
            {currentStep > 0 && (
              <Button variant="outline" onClick={prevStep}>
                {t("Back")}
              </Button>
            )}
            <Button 
              onClick={nextStep}
              className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
            >
              {currentStep === steps.length - 1 ? t("Get Started") : t("Next")}
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}