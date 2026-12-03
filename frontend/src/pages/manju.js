const Timeless = window.Timeless;

function ManjuPageView() {
  return View(
    {
      class: "content-page manju-page page",
      attributes: { n: "manju-page" },
    },
    [
      Timeless.Webview({
        class: "manju-frame",
        href: "/console/manju",
        attributes: {
          n: "manju-frame",
          title: "导演台",
          referrerpolicy: "no-referrer",
        },
      }),
    ],
  );
}

export default ManjuPageView;
