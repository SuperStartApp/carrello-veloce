export default function manifest() {
  return {
    name: "SuPeR Business Orders",
    short_name: "SBO",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f6fa",
    theme_color: "#173833",
    icons: [192, 512].map((size) => ({
      src: "/sbo-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
    })),
  };
}
