const Timeless = window.Timeless;

function FacesPageView() {
  return View(
    {
      class: "content-page faces-page page",
      attributes: { n: "faces-page" },
    },
    [
      Timeless.Webview({
        class: "faces-frame",
        href: "/console/faces",
        attributes: {
          n: "faces-frame",
          title: "人像库",
          referrerpolicy: "no-referrer",
        },
      }),
    ],
  );
}

export default FacesPageView;
