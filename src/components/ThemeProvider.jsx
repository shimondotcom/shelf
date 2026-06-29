import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * Wraps the app with system-aware theming.
 * defaultTheme="system" + enableSystem makes dark mode follow the OS / iOS
 * preferred color scheme automatically, while still allowing manual override.
 */
export default function ThemeProvider({ children }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}