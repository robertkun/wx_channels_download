const Timeless = window.Timeless;

function PosePageView() {
  return View(
    {
      class: "content-page pose-page page",
      attributes: { n: "pose-page" },
    },
    [
      Timeless.Webview({
        class: "pose-frame",
        href: "/console/pose",
        attributes: {
          n: "pose-frame",
          title: "姿态库",
          referrerpolicy: "no-referrer",
        },
      }),
    ],
  );
}

export default PosePageView;
