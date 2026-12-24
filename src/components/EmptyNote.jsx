// One line saying a list is empty, so an empty section doesn't take up the page.
export default function EmptyNote({ icon: Icon, title, children }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
      {Icon && <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />}
      <p>
        {title && <span className="font-medium text-foreground">{title}. </span>}
        {children}
      </p>
    </div>
  );
}
