const Timeless = window.Timeless;

function ClothesPageView() {
  return View(
    {
      class: "content-page clothes-page page",
      attributes: { n: "clothes-page" },
    },
    [
      Timeless.Webview({
        class: "clothes-frame",
        href: "/console/clothes",
        attributes: {
          n: "clothes-frame",
          title: "服装库",
          referrerpolicy: "no-referrer",
        },
      }),
    ],
  );
}

export default ClothesPageView;
