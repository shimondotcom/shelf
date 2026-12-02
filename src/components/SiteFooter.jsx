export default function SiteFooter() {
  return (
    <footer className="border-t border-border mt-8">
      <div className="max-w-5xl mx-auto px-4 py-6 text-center">
        <p className="text-sm text-muted-foreground">
          Created by{" "}
          <a
            href="https://www.shimon.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary hover:underline"
          >
            Shimon
          </a>
          {" · "}
          <a href="/privacy" className="hover:underline">Privacy</a>
        </p>
      </div>
    </footer>
  );
}