import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-600.css";
import "./globals.css";
export const metadata = {
  title: "SuPeR Business Orders",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
