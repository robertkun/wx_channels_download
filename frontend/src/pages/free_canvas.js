const Timeless = window.Timeless;

function FreeCanvasPageView() {
  return View(
    {
      class: "content-page free-canvas-page page",
      attributes: { n: "free-canvas-page" },
    },
    [
      Timeless.Webview({
        class: "free-canvas-frame",
        href: "/console/free-canvas",
        attributes: {
          n: "free-canvas-frame",
          title: "画布",
          referrerpolicy: "no-referrer",
        },
      }),
    ],
  );
}

export default FreeCanvasPageView;
