import { useState } from "react";
import { Camera, ExternalLink, MapPin, MoreHorizontal, Settings, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import AddBooksMenu from "@/components/AddBooksMenu";
import BookFilterBar, { applyBookFilters, getGenres } from "@/components/BookFilterBar";
import BookGrid from "@/components/BookGrid";
import EmptyNote from "@/components/EmptyNote";
import MyBookCard from "@/components/MyBookCard";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { ShareShelfDialog, SharedWith } from "@/components/SharedShelf";
import { useToast } from "@/components/ui/use-toast";
import { deleteBook } from "@/lib/deleteBook";
import { t, tn } from "@/i18n";

// The dashboard's "My shelf". Most people have one location, so its actions sit beside the
// page title; with more, each location gets its own heading. `sections` are the locations
// (src/lib/sharedShelf.js), a partner's too; `sharing` and `act` come from useSharing.
export default function MyShelf({ sections, sharing, act, username, onAddBook, onScanShelf, onSetup, onLend, onBookUpdated, onBookDeleted }) {
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("all");
  const [sort, setSort] = useState("recent");

  const [showSharing, setShowSharing] = useState(false);
  const confirm = useConfirm();
  const { toast } = useToast();

  const single = sections.length === 1;
  const own = sections.filter((s) => s.mine).map((s) => s.lib);
  const allBooks = sections.flatMap((s) => s.books);

  const removeCopy = async (book) => {
    try {
      if (!(await deleteBook(book, confirm))) return false;
      onBookDeleted(book.id, sections.flatMap((s) => s.books).find((b) => b.id === book.id)?.library_id);
      return true;
    } catch {
      toast({ title: t("Couldn't delete the book. Try again in a minute."), variant: "destructive" });
      return false;
    }
  };
  const dialog = showSharing && <ShareShelfDialog sharing={sharing} act={act} onRemoveBook={removeCopy} onClose={() => setShowSharing(false)} />;
  const sharedWith = sharing.partner && <SharedWith name={sharing.partner.name} onOpen={() => setShowSharing(true)} />;

  // Nobody has to make a shelf first: without one, the first book goes on their shelf at home.
  if (allBooks.length === 0 && sections.length <= 1) {
    const id = own[0]?.id;
    return (
      <div className="text-center px-4 py-10 border border-dashed border-border rounded-2xl">
        <div className="text-5xl mb-4">📚</div>
        <h2 className="font-fraunces text-2xl mb-2">{t("Add your books")}</h2>
        <p className="text-muted-foreground text-sm mb-6 max-w-sm mx-auto">
          {t("Add your books and share them with friends. It only takes a minute.")}
        </p>
        <AddBooksMenu size="default" align="center" onAddBook={() => onAddBook(id)} onScanShelf={() => onScanShelf(id)} />
        <div className="mt-4">
          {sharedWith || (
            <Button variant="link" size="sm" className="text-muted-foreground" onClick={() => setShowSharing(true)}>
              <Users className="w-4 h-4 me-2" /> {t("Share with someone at home")}
            </Button>
          )}
        </div>
        {dialog}
      </div>
    );
  }

  const counts = (books) => {
    const lent = books.filter((b) => b.status === "checked_out").length;
    return (
      <p className="text-sm text-muted-foreground">
        {tn(books.length, "{count} book", "{count} books")}
        {lent > 0 && <> · {t("{count} lent out", { count: lent })}</>}
      </p>
    );
  };

  const actions = (lib) => (
    <div className="flex items-center gap-2 shrink-0">
      <AddBooksMenu onAddBook={() => onAddBook(lib.id)} onScanShelf={() => onScanShelf(lib.id)} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="w-8 h-8 text-muted-foreground" aria-label={t("Options for {title}", { title: lib.name })}>
            <MoreHorizontal className="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuItem onClick={() => onSetup(lib)}>
            <Settings className="w-4 h-4 me-2" /> {t("Shelf settings")}
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={own.length === 1 || !lib.slug ? `/shelf/${username}` : `/shelf/${username}/${lib.slug}`} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="w-4 h-4 me-2" /> {t("Public View")}
            </a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => onSetup(null)}>
            <MapPin className="w-4 h-4 me-2" /> {t("Add another location")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setShowSharing(true)}>
            <Users className="w-4 h-4 me-2" /> {sharing.partner ? t("Shared with {name}", { name: sharing.partner.name }) : t("Share with someone at home")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="font-fraunces text-2xl font-medium">{t("My shelf")}</h2>
          {counts(allBooks)}
          {sharedWith}
        </div>
        {single && own[0] && actions(own[0])}
      </div>

      {allBooks.length > 0 && (
        <BookFilterBar
          query={query}
          onQueryChange={setQuery}
          genre={genre}
          onGenreChange={setGenre}
          sort={sort}
          onSortChange={setSort}
          genres={getGenres(allBooks)}
        />
      )}

      <div className="mt-5 space-y-10">
        {sections.map(({ lib, books, mine }) => {
          const visible = applyBookFilters(books, { query, genre, sort });
          return (
            <section key={lib.id}>
              {!single && (
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="min-w-0">
                    <h3 className="font-fraunces text-lg font-medium truncate"><bdi>{lib.name}</bdi>{!mine && sharing.partner && <span className="text-muted-foreground"> · <bdi>{sharing.partner.name}</bdi></span>}</h3>
                    {counts(books)}
                  </div>
                  {mine && actions(lib)}
                </div>
              )}
              {books.length === 0 ? (
                <EmptyNote icon={Camera}>{t("No books yet at this location")}</EmptyNote>
              ) : visible.length === 0 ? (
                <EmptyNote>{t("No books match your filters at this location.")}</EmptyNote>
              ) : (
                <BookGrid books={visible} className="gap-x-4 gap-y-6 md:gap-x-5">
                  {(book) => (
                    <MyBookCard
                      key={book.id}
                      book={book}
                      onLend={() => onLend(book)}
                      onUpdated={onBookUpdated}
                      onDeleted={(id) => onBookDeleted(id, book.library_id)}
                    />
                  )}
                </BookGrid>
              )}
            </section>
          );
        })}
      </div>
      {dialog}
    </div>
  );
}
