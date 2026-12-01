const Timeless = window.Timeless;

function StyleFilmPageView() {
  return View(
    {
      class: "content-page style-film-page page",
      attributes: { n: "style-film-page" },
    },
    [
      Timeless.Webview({
        class: "style-film-frame",
        href: "/console/codefilm",
        attributes: {
          n: "style-film-frame",
          title: "Vibe知识",
          referrerpolicy: "no-referrer",
        },
      }),
    ],
  );
}

export default StyleFilmPageView;
