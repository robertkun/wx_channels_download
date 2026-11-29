import {
  DownloadV2CanvasPanel,
  DownloadV2RemakeModelPickerDialog,
  DownloadV2ReverseDialog,
  DownloadV2WhiteModelDialog,
} from "./downloadv2.components.js";
import { DownloadV2Model } from "./downloadv2.model.js";

function canvas_query_from_props(props) {
  const from_view = (props && props.view && props.view.query) || {};
  let params = null;
  try {
    params = new URLSearchParams(window.location.search || "");
  } catch (_error) {
    params = new URLSearchParams();
  }
  return {
    id: String(from_view.id || params.get("id") || "").trim(),
    path: String(from_view.path || params.get("path") || "").trim(),
    title: String(from_view.title || params.get("title") || "").trim(),
    pageLabel: "无限画布",
    showCuts: true,
    showReverse: true,
    showShots: true,
    showStoryboard: false,
  };
}

function CanvasPageView(props) {
  const page_props = props || {};
  const vm$ = DownloadV2Model({
    ...page_props,
    downloader: window.dl$,
  });

  return View(
    {
      class: "content-page dl-page-canvas-page page",
      attributes: { n: "canvas-page" },
      onMounted() {
        const query = canvas_query_from_props(page_props);
        Promise.resolve(vm$.methods.ready())
          .then(() => vm$.methods.bootRemakeFromQuery(query))
          .finally(() => {
            if (typeof vm$.methods.syncCanvasVideoNode === "function") {
              vm$.methods.syncCanvasVideoNode();
            }
          });
      },
      onUnmounted() {
        vm$.methods.clean();
      },
    },
    [
      DownloadV2CanvasPanel({
        store: vm$,
        class: "dl-page-canvas-page-panel",
        name: "canvas-page-panel",
      }),
      DownloadV2WhiteModelDialog({ store: vm$ }),
      DownloadV2ReverseDialog({ store: vm$ }),
      DownloadV2RemakeModelPickerDialog({ store: vm$ }),
    ],
  );
}

export default CanvasPageView;
