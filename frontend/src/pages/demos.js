const Timeless = window.Timeless;

function DemosPageView() {
  return View(
    {
      class: "content-page demos-page page",
      attributes: { n: "demos-page" },
    },
    [
      Timeless.Webview({
        class: "demos-frame",
        href: "/console/demos",
        attributes: {
          n: "demos-frame",
          title: "3D空间",
          referrerpolicy: "no-referrer",
        },
      }),
    ],
  );
}

export default DemosPageView;
