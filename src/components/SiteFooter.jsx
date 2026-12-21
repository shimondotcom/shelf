import Logo from "@/components/brand/Logo";

// `width` should match the page's content container so the footer lines up with it.
export default function SiteFooter({ width = "max-w-6xl" }) {
  return (
    <footer className="border-t border-border mt-8 safe-bottom">
      <div className={`${width} mx-auto safe-x py-10 flex flex-col md:flex-row items-center md:items-start justify-between gap-6 text-center md:text-left`}>
        <div>
          <Logo markClassName="w-7 h-7" textClassName="text-lg" />
          <p className="mt-2 text-sm text-muted-foreground max-w-xs">
            A lending library for you and your friends.
          </p>
        </div>
        <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <a href="/#how" className="hover:text-foreground">How it works</a>
          <a href="/#faq" className="hover:text-foreground">FAQ</a>
          <a href="/plan" className="hover:text-foreground">Pricing</a>
          <a href="/privacy" className="hover:text-foreground">Privacy</a>
          <a href="/terms" className="hover:text-foreground">Terms</a>
          <a href="https://github.com/shimondotcom/shelf" target="_blank" rel="noopener noreferrer" className="hover:text-foreground">Open source</a>
          <a href="mailto:hello@shelf.is" className="hover:text-foreground">Contact</a>
        </nav>
      </div>
      <div className={`${width} mx-auto safe-x pb-8 text-center md:text-left`}>
        <p className="text-xs text-muted-foreground">
          Made with love for books by{" "}
          <a href="https://www.shimon.com" target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
            Shimon
          </a>
          . Shelf is{" "}
          <a href="https://github.com/shimondotcom/shelf" target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
            open source
          </a>
          .
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          © {new Date().getFullYear()} Ageless Industries, LLC. shelf.is is run by Ageless Industries, LLC.
        </p>
      </div>
    </footer>
  );
}
