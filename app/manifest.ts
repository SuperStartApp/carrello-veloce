export default function manifest() {
  return {
    name: "SuPeR Business Orders",
    short_name: "SBO",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f6fa",
    theme_color: "#173833",
    icons: [{ src: "/sbo.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
