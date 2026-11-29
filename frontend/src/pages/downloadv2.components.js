import { Checkbox, Tag, Textarea, createCheckboxStore } from "../dmui.js";
import {
  format_download_percent,
  format_download_size,
  format_download_speed,
  is_download_waiting_status,
  normalize_download_status,
} from "./downloadv2.model.js";

const OVERWRITE_ACTION_ITEMS = [
  {
    value: "overwrite",
    label: "覆盖",
    description: "删除已有任务和文件后重新创建",
    icon: "refresh-cw",
  },
  {
    value: "skip",
    label: "跳过",
    description: "保留已有任务，不创建当前任务",
    icon: "corner-down-right",
  },
  {
    value: "duplicate",
    label: "重复",
    description: "保留已有任务，再创建一份",
    icon: "copy",
  },
];

function task_value(task_) {
  return task_ && task_.value !== undefined ? task_.value : task_;
}

function task_files(raw) {
  if (!raw || typeof raw !== "object") return [];
  if (Array.isArray(raw.files)) return raw.files;
  return Array.isArray(raw.resources) ? raw.resources : [];
}

function format_progress_text(percent) {
  const value = Number(percent);
  if (!Number.isFinite(value)) return "0";
  return String(Math.round(Math.max(0, Math.min(100, value))));
}

function is_live_stream_task(raw) {
  return task_files(raw).some((file) => {
    if (!file) return false;
    return [file.type, file.resource_type].some((type) => {
      return String(type || "").toUpperCase() === "STREAM";
    });
  });
}

function task_has_content(raw) {
  if (!raw || typeof raw !== "object") return false;
  const content_id = raw.content_id ?? raw.contentId ?? raw.ContentID;
  if (content_id === undefined || content_id === null) return false;
  return String(content_id).trim() !== "";
}

function DownloadV2ActionButton(props) {
  const {
    attributes,
    icon,
    iconSize: icon_size,
    label,
    store,
    title,
  } = props;
  const semantic_name = props.name || "download-action";
  return Button(
    {
      store,
      class: "dm-button--toolbar",
      attributes: {
        n: semantic_name,
        type: "button",
        title: title || "",
        ...(attributes || {}),
      },
      prefix: icon
        ? Timeless.Icon({
            name: icon,
            size: icon_size || 16,
            attributes: { n: `${semantic_name}-icon` },
          })
        : null,
    },
    typeof label !== "undefined" ? [label] : [],
  );
}

function DownloadV2Number(props = {}) {
  const {
    attributes,
    characterWidth: character_width = "0.65em",
    class: extra_class,
    decimalWidth: decimal_width = "0.3em",
    number,
    separatorWidth: separator_width = "0.4em",
    spaceWidth: space_width = "0.25em",
    value: provided_value,
  } = props;
  const value = provided_value === undefined ? number : provided_value;
  const to_characters = (current_value) =>
    Array.from(current_value == null ? "" : String(current_value)).map(
      (character, index) => ({ key: `${index}:${character}`, character }),
    );
  const characters =
    value && value.__is_ref
      ? computed(value, to_characters)
      : to_characters(value);

  return View(
    {
      class: ["number-view", extra_class].filter(Boolean).join(" "),
      attributes: attributes || {},
    },
    [
      For({
        key: "key",
        each: characters,
        render(item) {
          let width = character_width;
          if (item.character === ".") width = decimal_width;
          else if (/\s/.test(item.character)) width = space_width;
          else if (item.character === "/") width = separator_width;
          return View(
            {
              class: "number-view-character",
              style: {
                width,
                "min-width": width,
                "flex-basis": width,
              },
            },
            [item.character],
          );
        },
      }),
    ],
  );
}

function DownloadV2InfinityIcon(props = {}) {
  const { size = 14 } = props;
  return SVG.SVG(
    {
      class: "number-view-infinity",
      attributes: {
        width: String(size),
        height: String(size),
        xmlns: "http://www.w3.org/2000/svg",
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
      },
    },
    [
      SVG.Path({
        attributes: {
          d: "M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8",
        },
      }),
    ],
  );
}

function DownloadV2Skeleton(props = {}) {
  const { attributes, class: extra_class } = props;
  return View({
    class: ["download-skeleton", extra_class].filter(Boolean).join(" "),
    attributes: attributes || {},
  });
}

function DownloadV2TaskState(task$) {
  return combine(
    {
      status: task$.state.status,
      progress: task$.state.progress,
      error: task$.state.error,
      raw: task$.state.raw,
    },
    (source) => {
      const raw = source.raw || {};
      const progress = source.progress || {};
      const percent = format_download_percent({ progress });
      const is_live_stream = is_live_stream_task(raw);
      const status = normalize_download_status(source.status);
      const is_paused = status === "pause";
      const is_running = status === "running";
      const is_failed = status === "error";
      const is_pending = is_download_waiting_status(status);
      const is_completed =
        status === "done" ||
        (percent >= 100 && !is_live_stream && !is_failed && !is_paused) ||
        (percent === 100 &&
          !is_running &&
          !is_failed &&
          !is_paused &&
          !is_pending);
      const files = task_files(raw);
      const deleted_file_count = files.filter((file) => {
        return String((file && file.status) || "").toLowerCase() === "deleted";
      }).length;
      const has_deleted_files = deleted_file_count > 0;
      const all_files_deleted =
        files.length > 0 && deleted_file_count === files.length;
      const files_downloaded_size = files.reduce(
        (sum, file) => sum + (Number(file && file.downloaded) || 0),
        0,
      );
      const files_total_size = files.reduce(
        (sum, file) => sum + (Number(file && file.size) || 0),
        0,
      );
      const downloaded_size = Math.max(
        files_downloaded_size,
        Number(progress.downloaded) || 0,
      );
      const total_size = Math.max(
        files_total_size,
        Number(progress.total) || 0,
      );
      let status_text = source.status || "";
      let status_color = "var(--dm-color-text-secondary)";
      let error_text = "";
      let progress_text = "";
      let speed_text = "";

      if (is_completed) {
        status_text = has_deleted_files
          ? all_files_deleted
            ? "文件已删除"
            : "部分文件已删除"
          : "已完成";
        status_color = has_deleted_files
          ? "var(--dm-color-danger)"
          : "var(--dm-color-success)";
      } else if (is_running) {
        speed_text = format_download_speed(progress.speed);
        status_text = "下载中";
        progress_text = is_live_stream ? "" : format_progress_text(percent);
        status_color = "var(--dm-color-primary)";
      } else if (is_failed) {
        status_text = "失败";
        error_text =
          (source.error && (source.error.message || String(source.error))) ||
          raw.error ||
          raw.error_message ||
          raw._errMsg ||
          "下载失败";
        status_color = "var(--dm-color-danger)";
      } else if (is_pending) {
        status_text = "等待中...";
      } else if (is_paused) {
        status_text = is_live_stream ? "录制已中断" : "已暂停";
        status_color = "var(--dm-color-warning)";
        progress_text = is_live_stream ? "" : format_progress_text(percent);
      }

      return {
        percent,
        is_live_stream,
        is_completed,
        is_paused,
        is_running,
        is_failed,
        is_pending,
        status_text,
        status_color,
        error_text,
        progress_text,
        speed_text,
        downloaded_size_text: format_download_size(downloaded_size),
        total_size_text: format_download_size(total_size),
      };
    },
  );
}

function DownloadV2TaskCover(props) {
  const { state: state_, store: vm$, task: task$ } = props;
  const raw_ = task$.state.raw;
  const progress = Show({
    when: computed(
      state_,
      (state) => !state.is_live_stream && (state.is_running || state.is_paused),
    ),
    ok() {
      return View({
        class: "dl-page-task-cover-progress",
        attributes: { n: "download-task-cover-progress" },
      }, [
        DownloadV2Number({
          value: computed(state_, (state) => state.progress_text),
        }),
      ]);
    },
  });
  const fallback = () =>
    View({
      class: "dl-page-task-cover dl-page-task-cover-fallback",
      attributes: {
        n: "download-task-cover-fallback",
        "aria-hidden": "true",
      },
    });

  return Show({
    when: computed(raw_, (raw) => Boolean(vm$.methods.taskCoverURL(raw))),
    ok() {
      return View({
        class: "dl-page-task-cover-wrap",
        attributes: { n: "download-task-cover-wrap" },
      }, [
        fallback(),
        LazyImg({
          class: "dl-page-task-cover",
          src: computed(raw_, vm$.methods.taskCoverURL),
          alt: task$.state.name,
          attributes: {
            n: "download-task-cover-image",
            loading: "lazy",
            referrerpolicy: "no-referrer",
          },
        }),
        progress,
      ]);
    },
  });
}

function DownloadV2TaskActionButton(props) {
  const { danger, icon, iconSize: icon_size, onClick: on_click, title } = props;
  return View(
    {
      type: "button",
      class: [
        "dl-page-task-action",
        danger ? "dl-page-task-action-danger" : "",
      ]
        .filter(Boolean)
        .join(" "),
      attributes: {
        type: "button",
        title: title || "",
        "aria-label": title || "",
      },
      onClick: on_click,
    },
    [Timeless.Icon({ name: icon, size: icon_size || 18 })],
  );
}

export function DownloadV2TaskActions(props) {
  const { store: vm$, task: task$ } = props;
  const state_ = DownloadV2TaskState(task$);

  return [
    Match({
      when: computed(state_, (state) => {
        if (state.is_completed) return 1;
        if (state.is_running) return 2;
        if (state.is_paused) return 3;
        if (state.is_failed) return 4;
        return 0;
      }),
      cases: {
        0() {
          return DownloadV2TaskActionButton({
            icon: "play",
            title: "开始",
            onClick() {
              vm$.methods.startTask(task$);
            },
          });
        },
        1() {
          return DownloadV2TaskActionButton({
            icon: "folder",
            title: "源站下载地址",
            onClick(event) {
              if (event && typeof event.stopPropagation === "function") {
                event.stopPropagation();
              }
              vm$.methods.showTaskFileURL(task$);
            },
          });
        },
        2() {
          return View(
            {
              type: "button",
              class: "dl-page-task-action",
              attributes: {
                type: "button",
                title: computed(state_, (state) =>
                  state.is_live_stream ? "停止录制" : "暂停",
                ),
                "aria-label": computed(state_, (state) =>
                  state.is_live_stream ? "停止录制" : "暂停",
                ),
              },
              onClick() {
                vm$.methods.pauseTask(task$, {
                  liveStream: state_.value.is_live_stream,
                });
              },
            },
            [
              Show({
                when: computed(state_, (state) => state.is_live_stream),
                ok() {
                  return Timeless.Icon({ name: "square", size: 18 });
                },
                else() {
                  return Timeless.Icon({ name: "pause", size: 18 });
                },
              }),
            ],
          );
        },
        3() {
          return DownloadV2TaskActionButton({
            icon: "play",
            title: state_.value.is_live_stream ? "恢复录制" : "继续",
            onClick() {
              vm$.methods.resumeTask(task$);
            },
          });
        },
        4() {
          return DownloadV2TaskActionButton({
            icon: "refresh-ccw",
            title: "重试",
            onClick() {
              vm$.methods.retryTask(task$);
            },
          });
        },
      },
    }),
    DownloadV2SaveAction({ store: vm$, task: task$ }),
    DownloadV2TranscriptAction({ store: vm$, task: task$ }),
    DownloadV2AudioAction({ store: vm$, task: task$ }),
    DownloadV2RemakeAction({ store: vm$, task: task$ }),
    DownloadV2AnalyzeAction({ store: vm$, task: task$ }),
    DownloadV2CanvasAction({ store: vm$, task: task$ }),
    DownloadV2TaskActionButton({
      icon: "trash2",
      title: "删除",
      danger: true,
      onClick() {
        vm$.methods.requestDeleteTask(task$);
      },
    }),
  ];
}

function DownloadV2SaveAction(props) {
  const { store: vm$, task: task$ } = props;
  const state_ = DownloadV2TaskState(task$);
  const ready_ = computed(state_, (state) => state.is_completed);
  return View(
    {
      type: "button",
      class: computed(ready_, (ready) =>
        ["dl-page-task-action", ready ? "" : "is-disabled"].filter(Boolean).join(" "),
      ),
      attributes: {
        type: "button",
        title: computed(ready_, (ready) =>
          ready ? "下载到本机" : "视频还没下载完成",
        ),
        "aria-label": "下载到本机",
        "aria-disabled": computed(ready_, (ready) => (ready ? "false" : "true")),
      },
      onClick(event) {
        if (event && typeof event.stopPropagation === "function") {
          event.stopPropagation();
        }
        if (!ready_.value) return;
        vm$.methods.downloadTaskFile(task$);
      },
    },
    [Timeless.Icon({ name: "download", size: 18 })],
  );
}

function DownloadV2TranscriptAction(props) {
  const { store: vm$, task: task$ } = props;
  const job_ = computed(vm$.state.transcript_jobs, (jobs) => {
    const raw = task$.state.raw && task$.state.raw.value;
    const id = String((raw && raw.id) || "");
    return (jobs && jobs[id]) || "";
  });
  return View(
    {
      type: "button",
      class: computed(job_, (job) =>
        ["dl-page-task-action", job === "loading" ? "is-loading" : ""]
          .filter(Boolean)
          .join(" "),
      ),
      attributes: {
        type: "button",
        title: computed(job_, (job) =>
          job === "loading" ? "提取中" : job === "ready" ? "查看文案" : "文案提取",
        ),
        "aria-label": computed(job_, (job) =>
          job === "loading" ? "提取中" : job === "ready" ? "查看文案" : "文案提取",
        ),
      },
      onClick(event) {
        if (event && typeof event.stopPropagation === "function") {
          event.stopPropagation();
        }
        if (job_.value === "loading") return;
        vm$.methods.openTranscript(task$);
      },
    },
    [Timeless.Icon({ name: "scroll-text", size: 18 })],
  );
}

function DownloadV2AudioAction(props) {
  const { store: vm$, task: task$ } = props;
  const state_ = DownloadV2TaskState(task$);
  const job_ = computed(vm$.state.audio_jobs, (jobs) => {
    const raw = task$.state.raw && task$.state.raw.value;
    const id = String((raw && raw.id) || "");
    return (jobs && jobs[id]) || "";
  });
  const ready_ = computed(state_, (state) => state.is_completed);
  const label_ = computed(job_, (job) => {
    if (!ready_.value) return "视频还没下载完成";
    if (job === "loading") return "分离中";
    if (job === "ready") return "音频已就绪";
    return "音频提取";
  });
  return View(
    {
      type: "button",
      class: computed(job_, (job) =>
        [
          "dl-page-task-action",
          job === "loading" ? "is-loading" : "",
          !ready_.value && job !== "loading" ? "is-disabled" : "",
        ]
          .filter(Boolean)
          .join(" "),
      ),
      attributes: {
        type: "button",
        title: label_,
        "aria-label": label_,
        "aria-disabled": computed(ready_, (ready) => (ready ? "false" : "true")),
      },
      onClick(event) {
        if (event && typeof event.stopPropagation === "function") {
          event.stopPropagation();
        }
        if (!ready_.value || job_.value === "loading") return;
        vm$.methods.extractAudio(task$);
      },
    },
    [Timeless.Icon({ name: "music", size: 18 })],
  );
}

export function DownloadV2TaskMain(props) {
  const { store: vm$ } = props;
  const task$ = task_value(props.task);
  const state_ = DownloadV2TaskState(task$);

  return [
    DownloadV2TaskCover({ task: task$, state: state_, store: vm$ }),
    View(
      {
        class: "dl-page-task-info",
        attributes: { n: "download-task-info" },
      },
      [
        View(
          {
            class: "dl-page-task-title-line",
            attributes: { n: "download-task-title-line" },
          },
          [
            View(
              {
                as: "button",
                class: "dl-page-task-title",
                attributes: {
                  n: "download-task-preview-trigger",
                  type: "button",
                  title: task$.state.name,
                },
                onClick() {
                  vm$.methods.requestTaskPreview(task$);
                },
              },
              [
                computed(task$.state.name, (name) => name || "未命名任务"),
              ],
            ),
            Show({
              when: computed(state_, (state) => state.is_live_stream),
              ok() {
                return Tag(
                  {
                    class: "dl-page-task-live",
                    attributes: { n: "download-task-live-badge" },
                  },
                  ["流媒体"],
                );
              },
            }),
            Show({
              when: computed(task$.state.raw, (raw) => !task_has_content(raw)),
              ok() {
                return Tag(
                  {
                    class: "dl-page-task-missing-detail",
                    variant: "warning",
                    attributes: {
                      n: "download-task-missing-detail-badge",
                      title: "该下载任务没有关联内容详情",
                    },
                  },
                  ["缺少详情"],
                );
              },
            }),
          ],
        ),
        View(
          {
            class: "dl-page-task-desc",
            attributes: { n: "download-task-description" },
          },
          [
            View(
              {
                class: "dl-page-task-status",
                style: computed(state_, (state) => ({
                  color: state.status_color,
                })),
                attributes: { n: "download-task-status" },
              },
              [computed(state_, (state) => state.status_text)],
            ),
            "·",
            Show({
              when: computed(state_, (state) => state.is_completed),
              ok() {
                return DownloadV2Number({
                  value: computed(state_, (state) => state.total_size_text),
                });
              },
              else() {
                return [
                  DownloadV2Number({
                    value: computed(
                      state_,
                      (state) => `${state.downloaded_size_text} /`,
                    ),
                  }),
                  Show({
                    when: computed(state_, (state) => state.is_live_stream),
                    ok() {
                      return DownloadV2InfinityIcon({ size: 14 });
                    },
                    else() {
                      return DownloadV2Number({
                        value: computed(
                          state_,
                          (state) => state.total_size_text,
                        ),
                      });
                    },
                  }),
                ];
              },
            }),
            Show({
              when: computed(
                state_,
                (state) => state.is_running && Boolean(state.speed_text),
              ),
              ok() {
                return [
                  "·",
                  DownloadV2Number({
                    value: computed(state_, (state) => state.speed_text),
                  }),
                ];
              },
            }),
          ],
        ),
        Show({
          when: computed(
            state_,
            (state) => state.is_failed && Boolean(state.error_text),
          ),
          ok() {
            return View(
              {
                class: "dl-page-task-error",
                attributes: {
                  n: "download-task-error",
                  title: computed(state_, (state) => state.error_text),
                },
              },
              [computed(state_, (state) => state.error_text)],
            );
          },
        }),
      ],
    ),
  ];
}

export function DownloadV2TaskSkeletonRow() {
  return View(
    {
      class:
        "dm-table-row dm-grid dm-items-center dl-page-task-row dl-page-task-skeleton",
      attributes: { n: "download-task-skeleton-row", role: "row" },
    },
    [
      View(
        {
          class:
            "dm-table-selection-cell dm-flex dm-items-center dm-justify-center dm-min-w-0",
          attributes: { n: "download-task-skeleton-selection", role: "cell" },
        },
        [
          DownloadV2Skeleton({
            class: "dl-skeleton-checkbox",
            attributes: { n: "download-task-skeleton-checkbox" },
          }),
        ],
      ),
      View(
        {
          class: "dm-table-cell dl-page-task-main-cell",
          attributes: { n: "download-task-skeleton-main", role: "cell" },
        },
        [
          DownloadV2Skeleton({
            class: "dl-skeleton-cover",
            attributes: { n: "download-task-skeleton-cover" },
          }),
          View(
            {
              class: "dl-page-task-info",
              attributes: { n: "download-task-skeleton-info" },
            },
            [
              DownloadV2Skeleton({
                class: "dl-skeleton-line dl-skeleton-title",
                attributes: { n: "download-task-skeleton-title" },
              }),
              DownloadV2Skeleton({
                class: "dl-skeleton-line dl-skeleton-status",
                attributes: { n: "download-task-skeleton-status" },
              }),
            ],
          ),
        ],
      ),
      View(
        {
          class: "dm-table-cell",
          attributes: {
            n: "download-task-skeleton-created-at",
            role: "cell",
          },
        },
        [
          DownloadV2Skeleton({
            class: "dl-skeleton-created-at",
            attributes: { n: "download-task-skeleton-created-at-value" },
          }),
        ],
      ),
      View(
        {
          class: "dm-table-cell dl-page-task-actions-cell",
          attributes: { n: "download-task-skeleton-actions", role: "cell" },
        },
        [
          DownloadV2Skeleton({
            class: "dl-skeleton-action",
            attributes: { n: "download-task-skeleton-primary-action" },
          }),
          DownloadV2Skeleton({
            class: "dl-skeleton-action",
            attributes: { n: "download-task-skeleton-save-action" },
          }),
          DownloadV2Skeleton({
            class: "dl-skeleton-action",
            attributes: { n: "download-task-skeleton-transcript-action" },
          }),
          DownloadV2Skeleton({
            class: "dl-skeleton-action",
            attributes: { n: "download-task-skeleton-delete-action" },
          }),
        ],
      ),
    ],
  );
}

function DownloadV2StatusTab(vm$, status, label) {
  const active_status_ = vm$.state.active_status;
  const status_counts_ = vm$.state.status_counts;

  return View(
    {
      type: "button",
      attributes: {
        n: `download-status-${status}-tab`,
        type: "button",
        "aria-pressed": computed(active_status_, (active_status) =>
          active_status === status ? "true" : "false",
        ),
      },
      class: computed(active_status_, (active_status) =>
        [
          "dl-v2-tab dm-focus-ring",
          active_status === status ? "dl-v2-tab-active" : "",
          status === "error" ? "dl-v2-tab-error" : "",
        ]
          .filter(Boolean)
          .join(" "),
      ),
      onClick() {
        vm$.methods.setStatusFilter(status);
      },
    },
    [
      View(
        {
          class: "dl-v2-tab-label",
          attributes: { n: `download-status-${status}-label` },
        },
        [label],
      ),
      Tag(
        {
          class: "dl-v2-tab-count",
          attributes: { n: `download-status-${status}-count` },
        },
        [
          computed(status_counts_, (counts) => {
            return String(Number(counts[status]) || 0);
          }),
        ],
      ),
    ],
  );
}

function DownloadV2StatusCounts(props) {
  const { store: vm$ } = props;

  return View(
    {
      class: "dl-page-counts dl-v2-page-counts",
      attributes: {
        n: "download-status-tabs",
        role: "group",
        "aria-label": "Download status filters",
      },
    },
    [
      DownloadV2StatusTab(vm$, "total", "全部"),
      DownloadV2StatusTab(vm$, "running", "下载中"),
      DownloadV2StatusTab(vm$, "pause", "暂停"),
      DownloadV2StatusTab(vm$, "wait", "等待中"),
      DownloadV2StatusTab(vm$, "done", "已完成"),
      DownloadV2StatusTab(vm$, "error", "失败"),
    ],
  );
}

function DownloadV2StatusActions(props) {
  const { store: vm$ } = props;

  return View(
    { class: "dl-page-status-actions dl-v2-page-status-actions" },
    [
      DownloadV2ActionButton({
        name: "download-refresh-action",
        store: vm$.ui.btn_refresh_tasks$,
        icon: "refresh-cw",
        label: "刷新",
      }),
      DownloadV2ActionButton({
        name: "download-start-all-action",
        store: vm$.ui.btn_start_all_tasks$,
        icon: "play",
        label: "全部开始",
      }),
      DownloadV2ActionButton({
        name: "download-pause-all-action",
        store: vm$.ui.btn_pause_all_tasks$,
        icon: "pause",
        label: "全部暂停",
      }),
      DownloadV2ActionButton({
        name: "download-clear-action",
        store: vm$.ui.btn_clear_tasks$,
        icon: "trash2",
        label: "清空记录",
      }),
    ],
  );
}

export function DownloadV2StatusBar(props) {
  const { store: vm$ } = props;
  return View({ class: "content-toolbar-wrap dl-v2-toolbar-wrap" }, [
    View({ class: "content-toolbar dl-v2-toolbar" }, [
      DownloadV2StatusCounts({ store: vm$ }),
      DownloadV2StatusActions({ store: vm$ }),
    ]),
  ]);
}

export function DownloadV2SelectionBar(props) {
  const { store: vm$ } = props;
  const selected_task_count_ = vm$.state.selected_task_count;

  return Show({
    when: computed(selected_task_count_, (count) => count > 0),
    ok() {
      return View(
        {
          class: "dl-page-selection-bar",
          attributes: {
            role: "toolbar",
            "aria-label": "选中任务操作",
          },
        },
        [
          View({ class: "dl-page-selection-summary" }, [
            computed(selected_task_count_, (count) => `已选中 ${count} 个任务`),
          ]),
          DownloadV2ActionButton({
            name: "download-delete-selected-action",
            store: vm$.ui.btn_delete_selected_tasks$,
            icon: "trash2",
            label: computed(
              selected_task_count_,
              (count) => `删除选中 ${count}`,
            ),
          }),
        ],
      );
    },
  });
}

function DownloadV2Field(props) {
  const { control, hint, label } = props;
  return View(
    { class: "dl-dialog-field" },
    [
      View({ type: "label", class: "dl-dialog-field-label" }, [label]),
      control,
      hint
        ? View(
            {
              class: "dl-dialog-field-hint",
            },
            [hint],
          )
        : null,
    ].filter(Boolean),
  );
}

function DownloadV2DialogHeading(props) {
  const { description, title } = props;
  return DialogHeader(
    {},
    [
      DialogTitle({}, [title]),
      Show({
        when: description,
        ok() {
          return DialogDescription({}, [description]);
        },
      }),
    ].filter(Boolean),
  );
}

function boolean_toggle(props) {
  const { checked: checked_, label, name, onToggle: on_toggle } = props;
  const checkbox_store = createCheckboxStore({
    checked: checked_,
    onChange: on_toggle,
  });
  return View(
    {
      class: "dl-checkbox-control",
      attributes: { n: `${name}-control` },
      onClick() {
        checkbox_store.toggle();
      },
    },
    [
      Checkbox({
        store: checkbox_store,
        attributes: {
          n: `${name}-checkbox`,
          "aria-label": label,
        },
        onClick(event) {
          event.stopPropagation();
        },
      }),
      View(
        {
          as: "span",
          attributes: { n: `${name}-label` },
        },
        [label],
      ),
    ],
  );
}

export function CreateTaskDialog(props) {
  const { store: vm$ } = props;
  return Dialog(
    {
      store: vm$.ui.createTaskDialog$,
      zIndex: 10000,
      class: "dm-dialog--form",
      okText: "下一步",
    },
    [
      DownloadV2DialogHeading({
        title: "创建下载任务",
        description: "输入可直接访问的资源地址，确认信息后创建任务。",
      }),
      DialogBody(
        {
          class: "dl-dialog-fields",
        },
        [
          DownloadV2Field({
            label: "下载地址",
            control: Input({
              store: vm$.ui.input_create_task_url$,
              attributes: {
                type: "url",
                inputmode: "url",
                autocomplete: "off",
                "aria-label": "下载地址",
              },
            }),
          }),
          DownloadV2Field({
            label: "文件名",
            hint: "留空时由服务端根据下载地址自动识别。",
            control: Input({
              store: vm$.ui.input_create_task_filename$,
              attributes: {
                type: "text",
                autocomplete: "off",
                "aria-label": "文件名",
              },
            }),
          }),
        ],
      ),
    ],
  );
}

export function CreatePlatformTaskDialog(props) {
  const { store: vm$ } = props;
  return Dialog(
    {
      store: vm$.ui.createPlatformTaskDialog$,
      zIndex: 10000,
      class: "dm-dialog--form",
      okText: "下一步",
    },
    [
      DownloadV2DialogHeading({
        title: "创建平台任务",
        description: "使用平台解析器准备资源，并在预览后创建下载任务。",
      }),
      DialogBody(
        {
          class: "dl-dialog-fields dm-dialog-body--scrollable",
        },
        [
          DownloadV2Field({
            label: "平台名称",
            control: Input({
              store: vm$.ui.input_create_platform$,
              attributes: {
                type: "text",
                autocomplete: "off",
                "aria-label": "平台名称",
              },
            }),
          }),
          DownloadV2Field({
            label: "内容 JSON",
            control: Textarea({
              store: vm$.ui.input_create_platform_json$,
              class: "dm-textarea--tall",
              attributes: {
                rows: "5",
                spellcheck: "false",
                "aria-label": "平台内容 JSON",
              },
            }),
          }),
          DownloadV2Field({
            label: "下载目录（可选）",
            control: Input({
              store: vm$.ui.input_create_platform_download_dir$,
              attributes: { type: "text", "aria-label": "下载目录" },
            }),
          }),
          DownloadV2Field({
            label: "文件名（可选）",
            control: Input({
              store: vm$.ui.input_create_platform_filename$,
              attributes: { type: "text", "aria-label": "文件名" },
            }),
          }),
          boolean_toggle({
            checked: vm$.state.create_platform_download_cover,
            label: "同时下载封面",
            name: "create-platform-download-cover",
            onToggle(checked) {
              vm$.state.create_platform_download_cover.as(checked);
            },
          }),
        ],
      ),
    ],
  );
}

function preview_value(value, fallback = "-") {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function resource_file_icon(name) {
  const extension = String(name || "")
    .split(".")
    .pop()
    .toLowerCase();
  if (/^(jpe?g|png|gif|webp|svg|bmp|ico)$/.test(extension)) {
    return "file-image";
  }
  if (/^(mp4|avi|mkv|mov|webm|flv|wmv|m4v)$/.test(extension)) {
    return "file-play";
  }
  if (/^(mp3|wav|aac|flac|ogg|wma|m4a)$/.test(extension)) {
    return "file-volume";
  }
  if (/^(html?|css|js|json|xml)$/.test(extension)) return "file-code";
  return "file";
}

function build_preview_tree(preview) {
  if (preview && preview.tree && typeof preview.tree === "object") {
    return preview.tree;
  }
  const resources =
    preview && Array.isArray(preview.resources) ? preview.resources : [];
  const root = { type: "directory", name: "", children: [] };

  resources.forEach((resource, index) => {
    const name = preview_value(
      resource &&
        (resource.name ||
          resource.filename ||
          resource.file_name ||
          resource.title),
      `资源 ${index + 1}`,
    );
    const parts = name.split("/").filter(Boolean);
    const file_name = parts.pop() || name;
    let parent = root;

    parts.forEach((part) => {
      let directory = parent.children.find((node) => {
        return node.type === "directory" && node.name === part;
      });
      if (!directory) {
        directory = { type: "directory", name: part, children: [] };
        parent.children.push(directory);
      }
      parent = directory;
    });
    parent.children.push({
      type: "file",
      name: file_name,
      kind: resource && resource.kind,
      endpoints: resource && resource.endpoints,
    });
  });
  return root;
}

function count_preview_tree_files(node) {
  if (!node || node.type !== "directory") return node ? 1 : 0;
  return (node.children || []).reduce((count, child) => {
    return count + count_preview_tree_files(child);
  }, 0);
}

function PreviewResourceNode(props) {
  const { level, node } = props;
  const indent = `${Math.min((Number(level) || 0) * 18, 90)}px`;
  const is_directory = node && node.type === "directory";

  if (is_directory) {
    return View({
      class: "dl-preview-tree-item",
      style: { "margin-left": indent },
    }, [
      View(
        {
          class: "dl-preview-tree-row is-directory",
        },
        [
          View(
            {
              class: "dl-preview-tree-icon",
              attributes: { n: "preview-directory-icon" },
            },
            [Timeless.Icon({ name: "folder", size: 16 })],
          ),
          View(
            {
              class: "dm-truncate",
            },
            [node.name || "根目录"],
          ),
        ],
      ),
      View({ class: "dl-preview-tree-children" }, [
        For({
          each: node.children || [],
          render(child) {
            return PreviewResourceNode({ node: child, level: level + 1 });
          },
        }),
      ]),
    ]);
  }

  return View({
    class: "dl-preview-tree-item",
    style: { "margin-left": indent },
  }, [
    View(
      {
        class: "dl-preview-tree-row",
      },
      [
        View(
          {
            class: "dl-preview-tree-icon",
            attributes: { n: "preview-resource-icon" },
          },
          [
            Timeless.Icon({
              name: resource_file_icon(node && node.name),
              size: 16,
            }),
          ],
        ),
        View(
          {
            class: "dm-truncate",
            attributes: { title: (node && node.name) || "文件" },
          },
          [(node && node.name) || "文件"],
        ),
      ],
    ),
  ]);
}

function PreviewDetailRow(props) {
  const { label, value } = props;
  return View(
    {
      class: "dl-preview-detail-row",
    },
    [
      View({ class: "dl-dialog-field-label" }, [label]),
      View(
        {
          class: "dl-preview-detail-value",
        },
        [value],
      ),
    ],
  );
}

function PreviewResourceList(props) {
  const { preview: preview_ } = props;
  const tree_ = computed(preview_, (preview) => build_preview_tree(preview));
  const tree_nodes_ = computed(tree_, (tree) => {
    return tree && Array.isArray(tree.children) ? tree.children : [];
  });
  const resource_count_ = computed(tree_, (tree) => {
    return count_preview_tree_files(tree);
  });

  return Show({
    when: computed(tree_nodes_, (nodes) => nodes.length > 0),
    ok() {
      return View(
        {
          class: "dl-preview-resource-list",
        },
        [
          View({ class: "dl-dialog-field-label" }, [
            "资源列表（",
            computed(resource_count_, (count) => String(count)),
            " 项）",
          ]),
          For({
            each: tree_nodes_,
            render(node) {
              return PreviewResourceNode({ node, level: 0 });
            },
          }),
        ],
      );
    },
  });
}

function PreviewDialogContent(props) {
  const { platform, preview: preview_ } = props;
  return DialogBody(
    {
      class: "dm-grid dm-gap-3 dm-dialog-body--scrollable",
    },
    [
      View({}, [
        platform
          ? PreviewDetailRow({
              label: "平台",
              value: computed(preview_, (preview) =>
                preview_value(preview && preview.platform),
              ),
            })
          : PreviewDetailRow({
              label: "协议",
              value: computed(preview_, (preview) =>
                preview_value(preview && preview.protocol),
              ),
            }),
        PreviewDetailRow({
          label: "任务名称",
          value: computed(preview_, (preview) =>
            preview_value(preview && (preview.task_name || preview.name)),
          ),
        }),
        PreviewDetailRow({
          label: "资源类型",
          value: computed(preview_, (preview) =>
            preview_value(preview && preview.resource_type),
          ),
        }),
        PreviewDetailRow({
          label: "下载目录",
          value: computed(preview_, (preview) =>
            preview_value(preview && preview.download_dir),
          ),
        }),
      ]),
      PreviewResourceList({ preview: preview_ }),
    ],
  );
}

export function CreateTaskPreviewDialog(props) {
  const { store: vm$ } = props;
  return Dialog(
    {
      store: vm$.ui.createTaskPreviewDialog$,
      zIndex: 10001,
      class: "dm-dialog--form",
      okText: "创建任务",
    },
    [
      DownloadV2DialogHeading({
        title: "下载任务预览",
        description: "请确认解析后的资源信息。",
      }),
      PreviewDialogContent({ preview: vm$.state.create_task_preview }),
    ],
  );
}

export function CreatePlatformTaskPreviewDialog(props) {
  const { store: vm$ } = props;
  return Dialog(
    {
      store: vm$.ui.createPlatformTaskPreviewDialog$,
      zIndex: 10001,
      class: "dm-dialog--form",
      okText: "创建任务",
    },
    [
      DownloadV2DialogHeading({
        title: "平台任务预览",
        description: "请确认平台解析后的资源信息。",
      }),
      PreviewDialogContent({
        platform: true,
        preview: vm$.state.create_platform_preview,
      }),
    ],
  );
}

function DeleteFilesControl(props) {
  const { store: vm$ } = props;
  return boolean_toggle({
    checked: vm$.state.delete_delete_files,
    label: "同时删除已下载的文件",
    name: "delete-downloaded-files",
    onToggle() {
      vm$.methods.handleClickCheckboxConfirmDeleteFiles();
    },
  });
}

export function DownloadV2FileURLDialog(props) {
  const vm$ = props.store;
  return Dialog(
    {
      store: vm$.ui.fileUrlDialog$,
      class: "dl-page-file-url-dialog",
      attributes: { n: "download-file-url-dialog" },
    },
    () => [
      DownloadV2DialogHeading({
        title: "源站下载地址",
        description: vm$.state.file_url_title,
      }),
      DialogBody(
        {
          class: "dl-page-file-url-body",
          attributes: { n: "download-file-url-body" },
        },
        [
          View(
            {
              class: "dl-page-file-url",
              attributes: { n: "download-file-url" },
            },
            [
              computed(vm$.state.file_url, (url) =>
                url ? url : "没有保存源站下载地址。",
              ),
            ],
          ),
          View(
            {
              class: "dl-page-transcript-actions",
              attributes: { n: "download-file-url-actions" },
            },
            [
              Button(
                {
                  store: vm$.ui.btn_file_url_copy$,
                  attributes: { n: "download-file-url-copy" },
                },
                ["复制地址"],
              ),
            ],
          ),
        ],
      ),
    ],
  );
}

export function ReverseFrameChoice(props) {
  const frames_ = props.frames;
  const name = props.name || "reverse-frames";
  function option(value, label) {
    return View(
      {
        type: "button",
        class: computed(frames_, (current) =>
          ["reverse-frame-option", current === value ? "is-active" : ""].filter(Boolean).join(" "),
        ),
        attributes: {
          type: "button",
          n: `${name}-${value}`,
          "aria-pressed": computed(frames_, (current) => (current === value ? "true" : "false")),
        },
        onClick() {
          frames_.as(value);
        },
      },
      [label],
    );
  }
  return View(
    {
      class: "reverse-frame-choice",
      attributes: { n: name },
    },
    [option("3", "约 3 镜"), option("all", "全部")],
  );
}

export function DownloadV2ReverseDialog(props) {
  const vm$ = props.store;
  return Dialog(
    {
      store: vm$.ui.reverseDialog$,
      class: "dl-page-transcript-dialog",
      attributes: { n: "download-reverse-dialog" },
    },
    () => [
      DownloadV2DialogHeading({
        title: vm$.state.reverse_title,
        description: vm$.state.reverse_message,
      }),
      DialogBody(
        {
          class: "dl-page-transcript-body",
          attributes: { n: "download-reverse-body" },
        },
        [
          View(
            {
              class: "dl-page-transcript-text",
              attributes: { n: "download-reverse-text" },
            },
            [
              computed(vm$.state.reverse_text, (text) =>
                text ? text : "反推结果会显示在这里。",
              ),
            ],
          ),
          View(
            {
              class: "dl-dialog-field-hint",
              attributes: { n: "download-reverse-vlm-hint" },
            },
            ["参考视频整段理解反推；按 video-analysis skill 输出专业简报。"],
          ),
          View(
            {
              class: "dl-page-transcript-actions",
              attributes: { n: "download-reverse-actions" },
            },
            [
              Button(
                {
                  store: vm$.ui.btn_reverse_copy$,
                  attributes: { n: "download-reverse-copy" },
                },
                ["复制结论"],
              ),
              Button(
                {
                  store: vm$.ui.btn_reverse_open$,
                  attributes: { n: "download-reverse-open" },
                },
                ["打开报告"],
              ),
              Button(
                {
                  store: vm$.ui.btn_reverse_rerun$,
                  attributes: { n: "download-reverse-rerun" },
                },
                [
                  computed(vm$.state.reverse_action_label, (label) =>
                    label || "开始反推",
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    ],
  );
}

export function DownloadV2TranscriptDialog(props) {
  const vm$ = props.store;
  return Dialog(
    {
      store: vm$.ui.transcriptDialog$,
      class: "dl-page-transcript-dialog",
      attributes: { n: "download-transcript-dialog" },
    },
    () => [
      DownloadV2DialogHeading({
        title: vm$.state.transcript_title,
        description: vm$.state.transcript_message,
      }),
      DialogBody(
        {
          class: "dl-page-transcript-body",
          attributes: { n: "download-transcript-body" },
        },
        [
          View(
            {
              class: "dl-page-transcript-text",
              attributes: { n: "download-transcript-text" },
            },
            [
              computed(vm$.state.transcript_text, (text) =>
                text ? text : "文案会显示在这里。",
              ),
            ],
          ),
          View(
            {
              class: "dl-page-transcript-actions",
              attributes: { n: "download-transcript-actions" },
            },
            [
              Button(
                {
                  store: vm$.ui.btn_transcript_copy$,
                  attributes: { n: "download-transcript-copy" },
                },
                ["复制文案"],
              ),
              Button(
                {
                  store: vm$.ui.btn_transcript_rerun$,
                  attributes: { n: "download-transcript-rerun" },
                },
                [
                  computed(vm$.state.transcript_action_label, (label) =>
                    label || "开始提取",
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    ],
  );
}

function AudioStemRow(props) {
  const { store: vm$, kind, label, hint, button } = props;
  const ready_ = computed(vm$.state.audio_stems, (stems) =>
    Boolean(stems && String(stems[kind] || "").trim()),
  );
  return View(
    {
      class: computed(ready_, (ready) =>
        ["dl-page-audio-stem-row", ready ? "is-ready" : ""].filter(Boolean).join(" "),
      ),
      attributes: { n: `download-audio-stem-${kind}` },
    },
    [
      View({ class: "dl-page-audio-stem-copy" }, [
        View({ class: "dl-page-audio-stem-label" }, [label]),
        View({ class: "dl-page-audio-stem-hint" }, [hint]),
      ]),
      Button(
        {
          store: button,
          attributes: { n: `download-audio-stem-${kind}-btn` },
        },
        ["下载"],
      ),
    ],
  );
}

export function DownloadV2AudioDialog(props) {
  const vm$ = props.store;
  return Dialog(
    {
      store: vm$.ui.audioDialog$,
      class: "dl-page-audio-dialog",
      attributes: { n: "download-audio-dialog" },
    },
    () => [
      DownloadV2DialogHeading({
        title: vm$.state.audio_title,
        description: vm$.state.audio_message,
      }),
      DialogBody(
        {
          class: "dl-page-audio-body",
          attributes: { n: "download-audio-body" },
        },
        [
          View(
            {
              class: "dl-page-audio-stem-list",
              attributes: { n: "download-audio-stem-list" },
            },
            [
              AudioStemRow({
                store: vm$,
                kind: "original",
                label: "原音",
                hint: "完整混音（人声 + 配乐）",
                button: vm$.ui.btn_audio_original$,
              }),
              AudioStemRow({
                store: vm$,
                kind: "vocals",
                label: "人声",
                hint: "干声 / 口播",
                button: vm$.ui.btn_audio_vocals$,
              }),
              AudioStemRow({
                store: vm$,
                kind: "music",
                label: "配乐 + 环境声",
                hint: "BGM、音效、环境音",
                button: vm$.ui.btn_audio_music$,
              }),
            ],
          ),
          View(
            {
              class: "dl-page-transcript-actions",
              attributes: { n: "download-audio-actions" },
            },
            [
              Button(
                {
                  store: vm$.ui.btn_audio_rerun$,
                  attributes: { n: "download-audio-rerun" },
                },
                [
                  computed(vm$.state.audio_action_label, (label) =>
                    label || "开始分离",
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    ],
  );
}

function WhiteModelSlider(props) {
  const value_ = props.value;
  let unlisten = null;
  return View(
    {
      class: "white-model-control",
      attributes: { n: props.name },
    },
    [
      View({ class: "white-model-control-label" }, [props.label]),
      View({ class: "white-model-control-range" }, [
        View({
          class: "white-model-control-slot",
          onMounted(event) {
            const root = event.target.get$elm();
            const input = root.ownerDocument.createElement("input");
            input.type = "range";
            input.min = "0";
            input.max = "100";
            input.step = "1";
            input.value = String(value_.value ?? props.fallback);
            input.setAttribute("aria-label", props.label);
            input.addEventListener("input", () => {
              value_.as(Number(input.value));
            });
            unlisten = value_.subscribe({
              onChange(value) {
                const next = String(value);
                if (input.value !== next && root.ownerDocument.activeElement !== input) {
                  input.value = next;
                }
              },
            });
            root.replaceChildren(input);
          },
          onUnmounted() {
            if (typeof unlisten === "function") unlisten();
            unlisten = null;
          },
        }),
        View({ class: "white-model-control-value" }, [
          computed(value_, (value) => String(value ?? props.fallback)),
        ]),
      ]),
    ],
  );
}

function WhiteModelDetailOptions(props) {
  const options = [
    { value: 480, label: "更快" },
    { value: 640, label: "标准" },
    { value: 960, label: "更清晰" },
  ];
  return View({ class: "white-model-control" }, [
    View({ class: "white-model-control-label" }, ["清晰度"]),
    View(
      { class: "white-model-detail" },
      options.map((option) =>
        View(
          {
            type: "button",
            class: computed(props.value, (current) =>
              Number(current) === option.value
                ? "white-model-detail-option is-active"
                : "white-model-detail-option",
            ),
            attributes: { type: "button", "aria-label": `清晰度 ${option.label}` },
            onClick() {
              props.value.as(option.value);
            },
          },
          [option.label],
        ),
      ),
    ),
  ]);
}

export function WhiteModelControls(props) {
  const vm$ = props.store;
  const running_ = computed(vm$.state.white_model_progress, (value) => Number(value) >= 0);
  return View(
    {
      class: computed(running_, (running) =>
        running ? "white-model-controls is-disabled" : "white-model-controls",
      ),
      attributes: { n: "white-model-controls" },
    },
    [
      WhiteModelSlider({
        name: "white-model-contrast",
        label: "对比",
        value: vm$.state.white_model_contrast,
        fallback: 50,
      }),
      WhiteModelSlider({
        name: "white-model-relief",
        label: "体积",
        value: vm$.state.white_model_relief,
        fallback: 30,
      }),
      WhiteModelDetailOptions({ value: vm$.state.white_model_detail }),
      View({ class: "white-model-controls-hint" }, [
        "对比拉开远近的黑白，体积加强表面明暗。改完后点「重新转换」。已有深度时不会重新估计。",
      ]),
    ],
  );
}

function DownloadV2RemakeIcon() {
  return SVG.SVG(
    {
      attributes: {
        width: "18",
        height: "18",
        xmlns: "http://www.w3.org/2000/svg",
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
      },
    },
    [
      SVG.Path({
        attributes: {
          d: "M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z",
        },
      }),
      SVG.Path({ attributes: { d: "m6.2 5.3 3.1 3.9" } }),
      SVG.Path({ attributes: { d: "m12.4 3.4 3.1 4" } }),
      SVG.Path({
        attributes: { d: "M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" },
      }),
    ],
  );
}

function DownloadV2RemakeAction(props) {
  const { store: vm$, task: task$ } = props;
  const job_ = computed(vm$.state.remake_jobs, (jobs) => {
    const raw = task$.state.raw && task$.state.raw.value;
    const id = String((raw && raw.id) || "");
    return (jobs && jobs[id]) || "";
  });
  return View(
    {
      type: "button",
      class: computed(job_, (job) =>
        ["dl-page-task-action", job === "loading" ? "is-loading" : ""]
          .filter(Boolean)
          .join(" "),
      ),
      attributes: {
        type: "button",
        title: computed(job_, (job) =>
          job === "loading" ? "复刻中" : job === "ready" ? "查看复刻" : "视频复刻",
        ),
        "aria-label": computed(job_, (job) =>
          job === "loading" ? "复刻中" : job === "ready" ? "查看复刻" : "视频复刻",
        ),
      },
      onClick(event) {
        if (event && typeof event.stopPropagation === "function") {
          event.stopPropagation();
        }
        vm$.methods.openRemake(task$);
      },
    },
    [DownloadV2RemakeIcon()],
  );
}

function DownloadV2AnalyzeIcon() {
  return SVG.SVG(
    {
      attributes: {
        width: "18",
        height: "18",
        xmlns: "http://www.w3.org/2000/svg",
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
      },
    },
    [
      SVG.Path({
        attributes: {
          d: "M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z",
        },
      }),
      SVG.Path({ attributes: { d: "m15 5 4 4" } }),
    ],
  );
}

function DownloadV2AnalyzeAction(props) {
  const { store: vm$, task: task$ } = props;
  return View(
    {
      type: "button",
      class: "dl-page-task-action",
      attributes: {
        type: "button",
        title: "视频拆解",
        "aria-label": "视频拆解",
      },
      onClick(event) {
        if (event && typeof event.stopPropagation === "function") {
          event.stopPropagation();
        }
        vm$.methods.openAnalyze(task$);
      },
    },
    [DownloadV2AnalyzeIcon()],
  );
}

function DownloadV2CanvasIcon() {
  return SVG.SVG(
    {
      attributes: {
        width: "18",
        height: "18",
        xmlns: "http://www.w3.org/2000/svg",
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
      },
    },
    [
      SVG.Rect({
        attributes: { width: "18", height: "18", x: "3", y: "3", rx: "2" },
      }),
      SVG.Path({ attributes: { d: "M3 9h18" } }),
      SVG.Path({ attributes: { d: "M9 21V9" } }),
      SVG.Path({ attributes: { d: "m14 14 3 3 4-5" } }),
    ],
  );
}

function DownloadV2CanvasAction(props) {
  const { store: vm$, task: task$ } = props;
  return View(
    {
      type: "button",
      class: "dl-page-task-action",
      attributes: {
        type: "button",
        title: "无限画布",
        "aria-label": "无限画布",
        n: "download-task-canvas",
      },
      onClick(event) {
        if (event && typeof event.stopPropagation === "function") {
          event.stopPropagation();
        }
        vm$.methods.openCanvas(task$);
      },
    },
    [DownloadV2CanvasIcon()],
  );
}

function RemakeChoice(props) {
  function choice_state(value) {
    const dynamic = typeof props.locked === "function";
    const locked = dynamic ? Boolean(props.locked(value)) : Boolean(props.locked);
    const picked =
      typeof props.equals === "function"
        ? Boolean(props.equals(value))
        : value && typeof value === "object"
          ? Boolean(value[props.value])
          : value === props.value;
    const selected = dynamic ? !locked && picked : locked || picked;
    return { locked, selected };
  }
  return View(
    {
      type: "button",
      class: computed(props.current, (value) => {
        const state = choice_state(value);
        return [
          "white-model-detail-option",
          state.selected ? "is-active" : "",
          state.locked ? "is-locked" : "",
        ]
          .filter(Boolean)
          .join(" ");
      }),
      attributes: {
        type: "button",
        disabled: computed(props.current, (value) =>
          choice_state(value).locked ? "disabled" : undefined,
        ),
        "aria-disabled": computed(props.current, (value) =>
          choice_state(value).locked ? "true" : "false",
        ),
        "aria-pressed": computed(props.current, (value) =>
          choice_state(value).selected ? "true" : "false",
        ),
      },
      onClick() {
        const value = props.current && props.current.value;
        if (choice_state(value).locked || typeof props.onPick !== "function") return;
        props.onPick(props.value);
      },
    },
    [props.label],
  );
}

function RemakeShotStrip(props) {
  const vm$ = props.store;
  return View({ class: "remake-shots-block" }, [
    View({ class: "remake-form-label" }, ["拉片"]),
    View({ class: "white-model-detail" }, [
      View(
        {
          type: "button",
          class: combine(
            {
              busy: vm$.state.remake_shot_busy,
              phase: vm$.state.remake_shot_phase,
            },
            (state) =>
              state.busy && state.phase === "shots"
                ? "white-model-detail-option is-busy"
                : "white-model-detail-option",
          ),
          attributes: {
            type: "button",
            n: "download-remake-shots",
            disabled: combine(
              {
                shotBusy: vm$.state.remake_shot_busy,
                cutBusy: vm$.state.remake_cut_busy,
                busyMap: vm$.state.remake_story_busy_map,
              },
              (state) =>
                state.shotBusy ||
                state.cutBusy ||
                Object.keys(state.busyMap || {}).length > 0
                  ? "disabled"
                  : undefined,
            ),
          },
          onClick() {
            vm$.methods.runRemakeShots();
          },
        },
        ["开始拉片"],
      ),
    ]),
    View({ class: "white-model-controls-hint" }, [vm$.state.remake_shot_message]),
    View({ class: "remake-shots" }, [
      For({
        each: vm$.state.remake_shots,
        key: "id",
        render(shot) {
          return View(
            {
              type: "button",
              class: computed(vm$.state.remake_shots, (shots) => {
                const current = Array.isArray(shots)
                  ? shots.find((item) => item.id === shot.id)
                  : null;
                return current && current.selected ? "remake-shot is-selected" : "remake-shot";
              }),
              attributes: { type: "button", title: shot.caption || "关键帧" },
              onClick() {
                vm$.methods.openRemakeBoard(shot);
              },
            },
            [
              Img({
                class: "remake-shot-image",
                src: shot.url,
                alt: shot.caption || "关键帧",
              }),
              View({ class: "remake-shot-caption" }, [shot.caption || ""]),
            ],
          );
        },
      }),
    ]),
  ]);
}

function RemakeAssetPrep(props) {
  const vm$ = props.store;
  return View({ class: "remake-assets-block" }, [
    View({ class: "remake-form-label" }, ["资产准备"]),
    View({ class: "white-model-controls-hint" }, [
      "先拉片，再点选参考图；反推提示词后可修改，再点生成。",
    ]),
    View({ class: "white-model-detail remake-assets-actions" }, [
      View(
        {
          type: "button",
          class: combine(
            {
              busy: vm$.state.remake_shot_busy,
              phase: vm$.state.remake_shot_phase,
            },
            (state) =>
              state.busy && state.phase === "shots"
                ? "white-model-detail-option is-busy"
                : "white-model-detail-option",
          ),
          attributes: {
            type: "button",
            n: "download-remake-shots",
            disabled: combine(
              {
                shotBusy: vm$.state.remake_shot_busy,
                cutBusy: vm$.state.remake_cut_busy,
                assetBusy: vm$.state.remake_asset_busy,
                busyMap: vm$.state.remake_story_busy_map,
              },
              (state) =>
                state.shotBusy ||
                state.cutBusy ||
                state.assetBusy ||
                Object.keys(state.busyMap || {}).length > 0
                  ? "disabled"
                  : undefined,
            ),
          },
          onClick() {
            vm$.methods.runRemakeShots();
          },
        },
        ["开始拉片"],
      ),
      View(
        {
          type: "button",
          class: combine(
            {
              busy: vm$.state.remake_asset_busy,
              phase: vm$.state.remake_asset_phase,
            },
            (state) =>
              state.busy && state.phase === "prompt"
                ? "white-model-detail-option is-busy"
                : "white-model-detail-option",
          ),
          attributes: {
            type: "button",
            n: "download-remake-asset-prompt",
            disabled: computed(vm$.state.remake_asset_busy, (busy) =>
              busy ? "disabled" : undefined,
            ),
          },
          onClick() {
            vm$.methods.runRemakeAssetPrompt();
          },
        },
        ["反推提示词"],
      ),
      View(
        {
          type: "button",
          class: combine(
            {
              busy: vm$.state.remake_asset_busy,
              phase: vm$.state.remake_asset_phase,
            },
            (state) =>
              state.busy && state.phase === "generate"
                ? "white-model-detail-option is-busy"
                : "white-model-detail-option",
          ),
          attributes: {
            type: "button",
            n: "download-remake-asset-generate",
            disabled: computed(vm$.state.remake_asset_busy, (busy) =>
              busy ? "disabled" : undefined,
            ),
          },
          onClick() {
            vm$.methods.runRemakeAssetGenerate();
          },
        },
        ["生成"],
      ),
    ]),
    View({ class: "white-model-controls-hint" }, [vm$.state.remake_shot_message]),
    View({ class: "remake-assets-shots" }, [
      For({
        each: vm$.state.remake_shots,
        key: "id",
        render(shot) {
          return View(
            {
              type: "button",
              class: computed(vm$.state.remake_asset_selected_map, (map) =>
                map && map[String(shot.id || "")]
                  ? "remake-asset-shot is-selected"
                  : "remake-asset-shot",
              ),
              attributes: {
                type: "button",
                title: "点选作为资产参考图",
                n: `download-remake-asset-shot-${shot.id}`,
              },
              onClick() {
                vm$.methods.toggleRemakeAssetShot(shot.id);
              },
            },
            [
              Img({
                class: "remake-asset-shot-image",
                src: shot.url,
                alt: shot.caption || "参考图",
              }),
              Show({
                when: computed(
                  vm$.state.remake_asset_selected_map,
                  (map) => Boolean(map && map[String(shot.id || "")]),
                ),
                ok() {
                  return View(
                    {
                      class: "remake-asset-shot-check",
                      attributes: { "aria-hidden": "true" },
                    },
                    ["✓"],
                  );
                },
              }),
              View({ class: "remake-asset-shot-caption" }, [shot.caption || ""]),
            ],
          );
        },
      }),
    ]),
    Show({
      when: computed(
        vm$.state.remake_shots,
        (shots) => !(Array.isArray(shots) && shots.length),
      ),
      ok() {
        return View({ class: "white-model-controls-hint" }, [
          "还没有关键帧，点「开始拉片」后会出现在这里。",
        ]);
      },
    }),
    View({
      class: "remake-assets-prompt-slot",
      onMounted(event) {
        const root = event.target.get$elm();
        const area = root.ownerDocument.createElement("textarea");
        area.className = "remake-assets-prompt";
        area.rows = 6;
        area.value = String(vm$.state.remake_asset_prompt.value || "");
        area.placeholder = "反推后的资产提示词会出现在这里，可直接修改";
        area.setAttribute("aria-label", "资产提示词");
        area.setAttribute("n", "download-remake-asset-prompt-text");
        area.addEventListener("input", () => {
          vm$.methods.updateRemakeAssetPrompt(area.value);
        });
        root.replaceChildren(area);
        const sync = () => {
          const next = String(vm$.state.remake_asset_prompt.value || "");
          if (document.activeElement === area) return;
          if (area.value !== next) area.value = next;
        };
        const timer = setInterval(sync, 400);
        root.addEventListener(
          "remove",
          () => clearInterval(timer),
          { once: true },
        );
      },
    }),
    View({ class: "white-model-controls-hint" }, [vm$.state.remake_asset_message]),
    Show({
      when: computed(
        vm$.state.remake_asset_results,
        (items) => Array.isArray(items) && items.length > 0,
      ),
      ok() {
        return View({ class: "remake-assets-results" }, [
          For({
            each: vm$.state.remake_asset_results,
            key: "path",
            render(item) {
              return View(
                {
                  type: "button",
                  class: "remake-asset-result",
                  attributes: {
                    type: "button",
                    title: "预览资产图",
                    n: "download-remake-asset-result",
                  },
                  onClick() {
                    vm$.methods.openRemakeBoard({
                      url: item.url,
                      path: item.path,
                      caption: "资产图",
                    });
                  },
                },
                [
                  Img({
                    class: "remake-asset-result-image",
                    src: item.url,
                    alt: "资产图",
                  }),
                ],
              );
            },
          }),
        ]);
      },
    }),
  ]);
}

function RemakeCutStrip(props) {
  const vm$ = props.store;
  return View({ class: "remake-cuts-block" }, [
    View({ class: "remake-form-label" }, ["视频切割"]),
    View({ class: "white-model-detail" }, [
      View(
        {
          type: "button",
          class: computed(vm$.state.remake_cut_step, (step) =>
            Number(step) === 5
              ? "white-model-detail-option is-active"
              : "white-model-detail-option",
          ),
          attributes: {
            type: "button",
            disabled: computed(vm$.state.remake_cut_busy, (busy) =>
              busy ? "disabled" : undefined,
            ),
          },
          onClick() {
            vm$.methods.pickRemakeCutStep(5);
          },
        },
        ["5秒"],
      ),
      View(
        {
          type: "button",
          class: computed(vm$.state.remake_cut_step, (step) =>
            Number(step) === 10
              ? "white-model-detail-option is-active"
              : "white-model-detail-option",
          ),
          attributes: {
            type: "button",
            disabled: computed(vm$.state.remake_cut_busy, (busy) =>
              busy ? "disabled" : undefined,
            ),
          },
          onClick() {
            vm$.methods.pickRemakeCutStep(10);
          },
        },
        ["10秒"],
      ),
      View(
        {
          type: "button",
          class: computed(vm$.state.remake_cut_step, (step) =>
            Number(step) === 15
              ? "white-model-detail-option is-active"
              : "white-model-detail-option",
          ),
          attributes: {
            type: "button",
            disabled: computed(vm$.state.remake_cut_busy, (busy) =>
              busy ? "disabled" : undefined,
            ),
          },
          onClick() {
            vm$.methods.pickRemakeCutStep(15);
          },
        },
        ["15秒"],
      ),
      View(
        {
          type: "button",
          class: combine(
            {
              busy: vm$.state.remake_cut_busy,
              phase: vm$.state.remake_shot_phase,
            },
            (state) =>
              state.busy && state.phase === "cut"
                ? "white-model-detail-option is-busy"
                : "white-model-detail-option",
          ),
          attributes: {
            type: "button",
            n: "download-remake-cut",
            disabled: combine(
              {
                shotBusy: vm$.state.remake_shot_busy,
                cutBusy: vm$.state.remake_cut_busy,
                busyMap: vm$.state.remake_story_busy_map,
              },
              (state) =>
                state.shotBusy ||
                state.cutBusy ||
                Object.keys(state.busyMap || {}).length > 0
                  ? "disabled"
                  : undefined,
            ),
          },
          onClick() {
            vm$.methods.runRemakeCut();
          },
        },
        ["视频切割"],
      ),
    ]),
    View({ class: "white-model-controls-hint" }, [vm$.state.remake_cut_message]),
    Show({
      when: computed(vm$.state.remake_cuts, (clips) => Array.isArray(clips) && clips.length > 0),
      ok() {
        return View({ class: "remake-cut-list" }, [
          View({ class: "remake-cut-list-titles" }, [
            View({ class: "remake-cut-title remake-cut-title-clip" }, ["片段"]),
            View({ class: "remake-cut-title remake-cut-title-white" }, ["白模"]),
            View({ class: "remake-cut-title remake-cut-title-prompt" }, ["提示词"]),
            View({ class: "remake-cut-title remake-cut-title-action" }, ["提示词生成"]),
            View({ class: "remake-cut-title remake-cut-title-action" }, ["参考视频反推"]),
            View({ class: "remake-cut-title remake-cut-title-action" }, ["复刻"]),
            View({ class: "remake-cut-title remake-cut-title-status" }, ["状态"]),
            View({ class: "remake-cut-title remake-cut-title-result" }, ["复刻视频"]),
          ]),
          For({
            each: vm$.state.remake_cuts,
            key: "rowKey",
            render(clip) {
              return View({ class: "remake-cut-row" }, [
                View({ class: "remake-cut-clip" }, [
                  Timeless.Video({
                    class: "remake-cut-video",
                    src: computed(vm$.state.remake_cuts, (clips) => {
                      const current = Array.isArray(clips)
                        ? clips.find((item) => item.id === clip.id)
                        : null;
                      return (current && current.url) || clip.url || "";
                    }),
                    controls: true,
                    playsInline: true,
                    preload: "metadata",
                    attributes: { n: `download-remake-cut-${clip.id}` },
                    onClick(event) {
                      const el = event.currentTarget;
                      if (!el || typeof el.play !== "function" || !el.paused) return;
                      const rect = el.getBoundingClientRect();
                      const y = event.clientY - rect.top;
                      if (y > rect.height - 40) return;
                      el.play();
                    },
                  }),
                  View({ class: "remake-cut-caption-row" }, [
                    View({ class: "remake-cut-caption" }, [clip.label || ""]),
                    View(
                      {
                        type: "button",
                        class: "remake-cut-preview",
                        attributes: {
                          type: "button",
                          title: "预览片段",
                          n: `download-remake-cut-preview-${clip.id}`,
                        },
                        onClick() {
                          const current = (vm$.state.remake_cuts.value || []).find(
                            (item) => item.id === clip.id,
                          );
                          const url =
                            (current && current.url) || clip.url || "";
                          if (!url) return;
                          vm$.methods.openRemakeBoard({
                            kind: "video",
                            url,
                            path: (current && current.path) || clip.path || "",
                            caption: (current && current.label) || clip.label || "片段",
                          });
                        },
                      },
                      ["预览"],
                    ),
                  ]),
                ]),
                View({ class: "remake-cut-white" }, [
                  Show({
                    when: computed(vm$.state.remake_cuts, (clips) => {
                      const current = Array.isArray(clips)
                        ? clips.find((item) => item.id === clip.id)
                        : null;
                      return Boolean(current && current.whiteUrl);
                    }),
                    ok() {
                      return View({ class: "remake-cut-white-body" }, [
                        Timeless.Video({
                          class: "remake-cut-video",
                          src: computed(vm$.state.remake_cuts, (clips) => {
                            const current = Array.isArray(clips)
                              ? clips.find((item) => item.id === clip.id)
                              : null;
                            return (current && current.whiteUrl) || "";
                          }),
                          controls: true,
                          playsInline: true,
                          preload: "metadata",
                        }),
                        View({ class: "remake-cut-white-actions" }, [
                          View(
                            {
                              type: "button",
                              class: computed(vm$.state.remake_cuts, (clips) => {
                                const current = Array.isArray(clips)
                                  ? clips.find((item) => item.id === clip.id)
                                  : null;
                                const on = Boolean(
                                  current && current.whiteSelected !== false,
                                );
                                return on
                                  ? "white-model-detail-option is-active"
                                  : "white-model-detail-option";
                              }),
                              attributes: {
                                type: "button",
                                title: "点选是否把白模作为参考视频",
                                n: `download-remake-cut-white-${clip.id}`,
                              },
                              onClick() {
                                vm$.methods.toggleCutWhite(clip.id);
                              },
                            },
                            [
                              computed(vm$.state.remake_cuts, (clips) => {
                                const current = Array.isArray(clips)
                                  ? clips.find((item) => item.id === clip.id)
                                  : null;
                                return current && current.whiteSelected !== false
                                  ? "已选参考"
                                  : "未选参考";
                              }),
                            ],
                          ),
                          View(
                            {
                              type: "button",
                              class: "remake-cut-preview",
                              attributes: {
                                type: "button",
                                title: "预览白模",
                                n: `download-remake-cut-white-preview-${clip.id}`,
                              },
                              onClick() {
                                const current = (
                                  vm$.state.remake_cuts.value || []
                                ).find((item) => item.id === clip.id);
                                if (!current || !current.whiteUrl) return;
                                vm$.methods.openRemakeBoard({
                                  kind: "video",
                                  url: current.whiteUrl,
                                  path: current.whitePath || "",
                                  caption: current.label
                                    ? `${current.label} 白模`
                                    : "白模视频",
                                });
                              },
                            },
                            ["预览"],
                          ),
                        ]),
                      ]);
                    },
                  }),
                ]),
                View({
                  class: "remake-cut-prompt-slot",
                  onMounted(event) {
                    const root = event.target.get$elm();
                    const current = (vm$.state.remake_cuts.value || []).find(
                      (item) => item.id === clip.id,
                    );
                    const area = root.ownerDocument.createElement("textarea");
                    area.className = "remake-cut-prompt";
                    area.rows = 4;
                    area.value = String((current && current.prompt) || "");
                    area.placeholder = "填写复刻提示词，或点「提示词生成」";
                    area.setAttribute("aria-label", `${clip.label || "片段"} 复刻提示词`);
                    area.setAttribute("data-cut-prompt", clip.id);
                    area.addEventListener("input", () => {
                      vm$.methods.updateCutPrompt(clip.id, area.value);
                    });
                    root.replaceChildren(area);
                  },
                }),
                View({ class: "remake-cut-action" }, [
                  View(
                    {
                      type: "button",
                      class: "white-model-detail-option",
                      attributes: { type: "button", n: `download-remake-cut-prompt-${clip.id}` },
                      onClick() {
                        vm$.methods.previewCutPrompt(clip);
                      },
                    },
                    ["提示词生成"],
                  ),
                ]),
                View({ class: "remake-cut-action" }, [
                  View(
                    {
                      type: "button",
                      class: "white-model-detail-option",
                      attributes: { type: "button" },
                      onClick() {
                        vm$.methods.openCutReverse(clip);
                      },
                    },
                    ["参考视频反推"],
                  ),
                ]),
                View({ class: "remake-cut-action" }, [
                  View(
                    {
                      type: "button",
                      class: "white-model-detail-option",
                      attributes: { type: "button", n: `download-remake-cut-remake-${clip.id}` },
                      onClick() {
                        vm$.methods.runCutRemake(clip);
                      },
                    },
                    ["复刻"],
                  ),
                ]),
                View({ class: "remake-cut-status" }, [
                  computed(vm$.state.remake_cuts, (clips) => {
                    const current = Array.isArray(clips)
                      ? clips.find((item) => item.id === clip.id)
                      : null;
                    return (current && current.status) || "";
                  }),
                ]),
                View({ class: "remake-cut-result" }, [
                  Show({
                    when: computed(vm$.state.remake_cuts, (clips) => {
                      const current = Array.isArray(clips)
                        ? clips.find((item) => item.id === clip.id)
                        : null;
                      return Boolean(current && current.resultUrl);
                    }),
                    ok() {
                      return View({ class: "remake-cut-result-body" }, [
                        View(
                          {
                            type: "button",
                            class: "remake-cut-result-open",
                            attributes: {
                              type: "button",
                              title: "查看复刻历史",
                              n: `download-remake-cut-result-${clip.id}`,
                            },
                            onClick() {
                              vm$.methods.openCutResults(clip.id);
                            },
                          },
                          [
                            Timeless.Video({
                              class: "remake-cut-result-video",
                              src: computed(vm$.state.remake_cuts, (clips) => {
                                const current = Array.isArray(clips)
                                  ? clips.find((item) => item.id === clip.id)
                                  : null;
                                return (current && current.resultUrl) || "";
                              }),
                              muted: true,
                              playsInline: true,
                              preload: "metadata",
                            }),
                          ],
                        ),
                        View(
                          {
                            type: "button",
                            class: "remake-cut-result-history",
                            attributes: {
                              type: "button",
                              n: `download-remake-cut-history-${clip.id}`,
                            },
                            onClick() {
                              vm$.methods.openCutResults(clip.id);
                            },
                          },
                          [
                            computed(vm$.state.remake_cuts, (clips) => {
                              const current = Array.isArray(clips)
                                ? clips.find((item) => item.id === clip.id)
                                : null;
                              const count =
                                current && Array.isArray(current.resultItems)
                                  ? current.resultItems.length
                                  : current && current.resultUrl
                                    ? 1
                                    : 0;
                              return count > 1 ? `历史(${count})` : "查看";
                            }),
                          ],
                        ),
                      ]);
                    },
                  }),
                ]),
              ]);
            },
          }),
        ]);
      },
    }),
  ]);
}

function RemakeModelSummaryRow(props) {
  const vm$ = props.store;
  const { kind, label, summary } = props;
  const picker_kinds = props.pickerKinds || ["video", "llm", "image"];
  return View({ class: "remake-story-model-row remake-model-summary-row" }, [
    View({ class: "remake-story-model-row-label" }, [label]),
    View(
      {
        type: "button",
        class: "remake-model-summary-card remake-model-summary-button",
        attributes: {
          type: "button",
          title: "点击更换模型",
          n: `download-remake-model-pick-${kind || "all"}`,
        },
        onClick() {
          vm$.methods.openRemakeModelPicker(picker_kinds);
        },
      },
      [View({ class: "remake-model-summary-text" }, [summary])],
    ),
  ]);
}

function RemakeVendorBar(props) {
  const vm$ = props.store;
  const models_only = Boolean(props.modelsOnly);
  // 与视频拆解页一致：视频 / 推理 / 生图三类都可切换。
  const picker_kinds = ["video", "llm", "image"];
  const rows = [
    RemakeModelSummaryRow({
      store: vm$,
      kind: "video",
      label: "视频模型",
      summary: vm$.state.remake_video_model_summary,
      pickerKinds: picker_kinds,
    }),
    RemakeModelSummaryRow({
      store: vm$,
      kind: "llm",
      label: "推理模型",
      summary: vm$.state.remake_llm_model_summary,
      pickerKinds: picker_kinds,
    }),
    RemakeModelSummaryRow({
      store: vm$,
      kind: "image",
      label: "生图模型",
      summary: vm$.state.remake_image_model_summary,
      pickerKinds: picker_kinds,
    }),
  ];
  const children = [
    View({ class: "remake-form-label remake-model-select-head" }, [
      View({ class: "remake-model-select-title" }, ["模型选择"]),
    ]),
    View({ class: "remake-story-model-rows" }, rows),
  ];
  if (!models_only) {
    children.push(
      View({ class: "remake-form-label" }, ["参考视频"]),
      View({ class: "white-model-detail" }, [
        RemakeChoice({
          current: vm$.state.remake_reference,
          value: "source",
          label: "原始视频",
          locked(value) {
            const model = value && value.model;
            return !model || model === "mu-video" || model === "hailuo-2-3";
          },
          onPick: vm$.methods.pickRemakeReference,
        }),
        RemakeChoice({
          current: vm$.state.remake_reference,
          value: "white",
          label: "白模视频",
          locked(value) {
            const model = value && value.model;
            if (!model || model === "mu-video" || model === "hailuo-2-3") return true;
            return !(value && value.whiteReady);
          },
          onPick: vm$.methods.pickRemakeReference,
        }),
      ]),
      View({ class: "white-model-controls-hint" }, [
        computed(vm$.state.remake_reference, (value) => {
          const selected = value && typeof value === "object" ? value : {};
          if (selected.model === "wan-3-0") {
            return "分镜视频可勾选结果图（最多 10 张）。Wan 3.0 约 5 秒、720p；一张图作首帧，多张图走参考生。整段复刻也可以带参考视频。";
          }
          if (selected.model === "buming-h3") {
            return "分镜视频可勾选结果图与参考图（多张）。皮皮虾AI Hailuo H3 约 5 秒，也可配合上方参考视频。";
          }
          if (selected.model === "hailuo-2-3") {
            return "分镜视频可勾选结果图与参考图；Hailuo 2.3 仅支持 1 张图，约 6 秒。";
          }
          if (selected.model !== "hailuo") {
            return "分镜视频可勾选结果图与参考图（多张）；MU Video 约 5 秒，参考模式最多 4 张。";
          }
          return "分镜视频可勾选结果图作首帧。RunningHub Hailuo H3 约 5 秒。";
        }),
      ]),
    );
  }
  return View({ class: "remake-story-vendor" }, children);
}

const REMAKE_REF_KIND_ROWS = [
  { id: "person", label: "人物" },
  { id: "scene", label: "场景" },
  { id: "prop", label: "道具" },
];

function remake_ref_kind_of(item) {
  const kind = String((item && item.kind) || "").trim().toLowerCase();
  if (kind === "scene" || kind === "prop") return kind;
  return "person";
}

function RemakeRefSlot(props) {
  const { store: vm$, kind, label, index } = props;
  const item_ = computed(vm$.state.remake_story_refs, (items) => {
    const list = (Array.isArray(items) ? items : []).filter(
      (row) => remake_ref_kind_of(row) === kind,
    );
    return list[index] || null;
  });
  return View(
    {
      class: "remake-story-ref-card remake-story-ref-slot",
      attributes: { n: `download-remake-story-ref-${kind}-${index + 1}` },
    },
    [
      Show({
        when: computed(item_, (item) => Boolean(item && item.url)),
        ok() {
          return View({ class: "remake-story-ref-slot-filled" }, [
            View(
              {
                type: "button",
                class: computed(item_, (current) =>
                  current && current.selected !== false
                    ? "remake-story-ref-frame is-selected"
                    : "remake-story-ref-frame",
                ),
                attributes: {
                  type: "button",
                  title: "点选是否用作生图参考图",
                  n: `download-remake-story-ref-toggle-${kind}-${index + 1}`,
                },
                onClick() {
                  const current = item_.value;
                  if (current && current.id) {
                    vm$.methods.toggleRemakeStoryRef(current.id);
                  }
                },
              },
              [
                Img({
                  class: "remake-story-ref-image",
                  src: computed(item_, (current) => (current && current.url) || ""),
                  alt: `${label}替换图`,
                }),
                Show({
                  when: computed(
                    item_,
                    (current) => Boolean(current) && current.selected !== false,
                  ),
                  ok() {
                    return View(
                      {
                        class: "remake-story-ref-check",
                        attributes: { "aria-hidden": "true" },
                      },
                      ["✓"],
                    );
                  },
                }),
              ],
            ),
            View({ class: "remake-story-ref-card-actions" }, [
              View({ class: "remake-story-ref-caption" }, [
                computed(item_, (current) => {
                  if (!current) return "";
                  const list = Array.isArray(vm$.state.remake_story_refs.value)
                    ? vm$.state.remake_story_refs.value
                    : [];
                  let order = 0;
                  for (const row of list) {
                    if (!row || row.selected === false) continue;
                    order += 1;
                    if (row.id === current.id) return `@参考${order}`;
                  }
                  return "未选用";
                }),
              ]),
              View(
                {
                  type: "button",
                  class: "remake-story-ref-caption",
                  attributes: {
                    type: "button",
                    title: "预览",
                    n: `download-remake-story-ref-preview-${kind}-${index + 1}`,
                  },
                  onClick() {
                    const current = item_.value;
                    if (!current) return;
                    vm$.methods.openRemakeBoard({
                      url: current.url,
                      path: current.path,
                      caption: `${label}替换图`,
                    });
                  },
                },
                ["预览"],
              ),
              View(
                {
                  type: "button",
                  class: "remake-story-ref-caption remake-story-ref-remove",
                  attributes: {
                    type: "button",
                    title: "删除这张参考图",
                    n: `download-remake-story-ref-remove-${kind}-${index + 1}`,
                  },
                  onClick() {
                    const current = item_.value;
                    if (current && current.id) {
                      vm$.methods.removeRemakeStoryRef(current.id);
                    }
                  },
                },
                ["删除"],
              ),
            ]),
          ]);
        },
        else() {
          return View(
            {
              type: "button",
              class: "remake-story-ref-frame remake-story-ref-empty",
              attributes: {
                type: "button",
                title: `上传${label}图`,
                n: `download-remake-story-ref-upload-${kind}-${index + 1}`,
              },
              onClick() {
                const input = document.createElement("input");
                input.type = "file";
                input.accept = "image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp";
                input.addEventListener("change", () => {
                  vm$.methods.uploadRemakeStoryRefs(input.files, kind);
                });
                input.click();
              },
            },
            [
              View({ class: "remake-story-ref-empty-plus" }, ["+"]),
              View({ class: "remake-story-ref-empty-label" }, [`上传${label}`]),
            ],
          );
        },
      }),
    ],
  );
}

function RemakeRefKindRow(props) {
  const { store: vm$, kind, label } = props;
  const count_ = computed(vm$.state.remake_story_refs, (items) =>
    (Array.isArray(items) ? items : []).filter((row) => remake_ref_kind_of(row) === kind)
      .length,
  );
  return View(
    {
      class: "remake-story-ref-kind-row",
      attributes: { n: `download-remake-story-ref-kind-${kind}` },
    },
    [
      View({ class: "remake-story-ref-kind-head" }, [
        View({ class: "remake-story-ref-kind-label" }, [label]),
        View({ class: "remake-story-ref-kind-count" }, [
          computed(count_, (count) => `${count}/1`),
        ]),
        View(
          {
            type: "button",
            class: "white-model-detail-option remake-story-refs-upload",
            attributes: {
              type: "button",
              n: `download-remake-story-refs-upload-${kind}`,
              disabled: computed(count_, (count) =>
                count >= 1 ? "disabled" : undefined,
              ),
            },
            onClick() {
              if (count_.value >= 1) return;
              const input = document.createElement("input");
              input.type = "file";
              input.accept = "image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp";
              input.addEventListener("change", () => {
                vm$.methods.uploadRemakeStoryRefs(input.files, kind);
              });
              input.click();
            },
          },
          [
            computed(count_, (count) =>
              count >= 1 ? `${label}已满` : `上传${label}`,
            ),
          ],
        ),
      ]),
      View({ class: "remake-story-refs" }, [
        RemakeRefSlot({ store: vm$, kind, label, index: 0 }),
      ]),
    ],
  );
}

function RemakeRefsBlock(props) {
  const vm$ = props.store;
  return View({ class: "remake-story-refs-block" }, [
    View({ class: "remake-story-refs-head" }, [
      View({ class: "remake-form-label" }, ["替换图"]),
    ]),
    View({ class: "white-model-controls-hint" }, [
      "人物、场景、道具各可上传 1 张。点预览框上传或点选绿勾；片段复刻用勾选图，生图用替换图加关键帧，视频用本行结果图和替换图。",
    ]),
    View(
      { class: "remake-story-ref-kinds" },
      REMAKE_REF_KIND_ROWS.map((row) =>
        RemakeRefKindRow({ store: vm$, kind: row.id, label: row.label }),
      ),
    ),
  ]);
}

function RemakeReverseBlock(props) {
  const vm$ = props.store;
  return View({ class: "remake-prompt" }, [
    View({ class: "remake-form-label" }, ["参考视频反推"]),
    View(
      {
        class: "remake-reverse-toolbar",
        attributes: { n: "analyze-reverse-toolbar" },
      },
      [
        View({ class: "remake-reverse-toolbar-actions" }, [
          Button(
            {
              store: vm$.ui.btn_remake_prompt$,
              attributes: { n: "download-remake-prompt" },
            },
            [
              computed(vm$.state.remake_reverse_label, (label) =>
                label || "参考视频反推",
              ),
            ],
          ),
          Button(
            {
              store: vm$.ui.btn_remake_reverse_report$,
              attributes: { n: "download-remake-reverse-report" },
            },
            ["反推结果"],
          ),
        ]),
      ],
    ),
    View(
      {
        class: "dl-dialog-field-hint",
        attributes: { n: "analyze-reverse-vlm-hint" },
      },
      ["用当前推理模型看整段参考视频，按 video-analysis skill 写专业反推；结果点「反推结果」查看。"],
    ),
  ]);
}

function RemakeStoryboardList(props) {
  const vm$ = props.store;
  const show_reverse = props.showReverse === true;
  const block_children = [
    View({ class: "remake-story-list-head" }, [
      View({ class: "remake-form-label" }, ["分镜图 / 分镜视频"]),
      View({ class: "remake-story-list-tools" }, [
        View(
          {
            type: "button",
            class: combine(
              {
                shotBusy: vm$.state.remake_shot_busy,
                busyMap: vm$.state.remake_story_busy_map,
              },
              (state) =>
                !state.shotBusy &&
                String((state.busyMap || {})[""] || "") === "story-prompt"
                  ? "white-model-detail-option remake-story-write-all is-busy"
                  : "white-model-detail-option remake-story-write-all",
            ),
            attributes: {
              type: "button",
              n: "download-remake-story-write-all",
              disabled: combine(
                {
                  shotBusy: vm$.state.remake_shot_busy,
                  busyMap: vm$.state.remake_story_busy_map,
                },
                (state) =>
                  state.shotBusy || String((state.busyMap || {})[""] || "")
                    ? "disabled"
                    : undefined,
              ),
            },
            onClick() {
              vm$.methods.runRemakeStoryPrompts("");
            },
          },
          ["全部写提示词"],
        ),
        View(
          {
            type: "button",
            class: combine(
              {
                shotBusy: vm$.state.remake_shot_busy,
                busyMap: vm$.state.remake_story_busy_map,
              },
              (state) =>
                !state.shotBusy &&
                String((state.busyMap || {})[""] || "") === "story-script"
                  ? "white-model-detail-option remake-story-script-run is-busy"
                  : "white-model-detail-option remake-story-script-run",
            ),
            attributes: {
              type: "button",
              n: "download-remake-story-script",
              disabled: combine(
                {
                  shotBusy: vm$.state.remake_shot_busy,
                  busyMap: vm$.state.remake_story_busy_map,
                },
                (state) =>
                  state.shotBusy || String((state.busyMap || {})[""] || "")
                    ? "disabled"
                    : undefined,
              ),
            },
            onClick() {
              vm$.methods.runRemakeStoryScript("");
            },
          },
          ["批量生成脚本"],
        ),
      ]),
    ]),
  ];
  if (show_reverse) {
    block_children.push(RemakeReverseBlock({ store: vm$ }));
  }
  block_children.push(
    View({ class: "white-model-controls-hint" }, [
      "可先参考视频反推；分镜列表请自行拉片或按镜操作。生图/视频参考可上传、点选关键帧或结果图（绿勾）。",
    ]),
  );
  block_children.push(
    Show({
      when: computed(vm$.state.remake_story_rows, (rows) =>
        Array.isArray(rows) && rows.length > 0,
      ),
      ok() {
        return View({ class: "remake-story-list" }, [
          View({ class: "remake-story-list-titles" }, [
            View({ class: "remake-story-title remake-story-title-ref" }, ["关键帧/参考"]),
            View({ class: "remake-story-title remake-story-title-prompt" }, ["生图提示词"]),
            View({ class: "remake-story-title remake-story-title-result" }, ["结果图/参考"]),
            View({ class: "remake-story-title remake-story-title-actions" }, ["生图"]),
            View({ class: "remake-story-title remake-story-title-script" }, ["分镜脚本"]),
            View({ class: "remake-story-title remake-story-title-video-actions" }, [
              "生成视频",
            ]),
            View({ class: "remake-story-title remake-story-title-status" }, ["状态"]),
            View({ class: "remake-story-title remake-story-title-video" }, ["视频"]),
          ]),
          For({
            each: vm$.state.remake_story_rows,
            key: "rowKey",
            render(row) {
              return View({ class: "remake-story-row" }, [
                View({ class: "remake-story-ref remake-story-shot-frame" }, [
                  View(
                    {
                      type: "button",
                      class: computed(vm$.state.remake_story_rows, (rows) => {
                        const current = Array.isArray(rows)
                          ? rows.find((item) => item.id === row.id)
                          : null;
                        const on = Boolean(current && current.refSelected);
                        return on
                          ? "remake-story-ref-frame is-selected"
                          : "remake-story-ref-frame";
                      }),
                      attributes: {
                        type: "button",
                        title: "点选是否用作生图参考图",
                        n: "download-remake-story-frame-ref-toggle",
                      },
                      onClick() {
                        vm$.methods.toggleRemakeStoryFrameRef(row.id);
                      },
                    },
                    [
                      Img({
                        class: "remake-story-ref-image",
                        src: row.url,
                        alt: row.caption || "关键帧",
                      }),
                      Show({
                        when: computed(vm$.state.remake_story_rows, (rows) => {
                          const current = Array.isArray(rows)
                            ? rows.find((item) => item.id === row.id)
                            : null;
                          return Boolean(current && current.refSelected);
                        }),
                        ok() {
                          return View(
                            {
                              class: "remake-story-ref-check",
                              attributes: { "aria-hidden": "true" },
                            },
                            ["✓"],
                          );
                        },
                      }),
                    ],
                  ),
                  View({ class: "remake-story-ref-card-actions" }, [
                    View(
                      {
                        type: "button",
                        class: "remake-story-ref-caption",
                        attributes: {
                          type: "button",
                          title: "预览关键帧",
                          n: "download-remake-story-frame-preview",
                        },
                        onClick() {
                          vm$.methods.openRemakeBoard({
                            url: row.url,
                            path: row.path,
                            caption: row.caption || "关键帧",
                          });
                        },
                      },
                      [
                        `第 ${row.id} 镜`,
                        row.caption ? ` · ${row.caption}` : "",
                        " · 预览",
                      ],
                    ),
                  ]),
                ]),
                View({
                  class: "remake-story-prompt-slot",
                  onMounted(event) {
                    const root = event.target.get$elm();
                    const area = root.ownerDocument.createElement("textarea");
                    area.className = "remake-story-prompt";
                    area.rows = 4;
                    // 挂载时读最新缓存，避免 For 闭包里的旧 row.prompt。
                    area.value = String(
                      vm$.methods.storyPromptCached(row.id) || row.prompt || "",
                    );
                    area.placeholder =
                      "点「写提示词」全方位分析画面，生成中文生图提示词";
                    area.setAttribute("aria-label", `分镜 ${row.id} 生图提示词`);
                    area.setAttribute("data-story-prompt", row.id);
                    area.addEventListener("input", () => {
                      vm$.methods.updateRemakeStoryPrompt(row.id, area.value);
                    });
                    root.replaceChildren(area);
                    vm$.methods.scheduleStoryBoxFill();
                  },
                }),
                Show({
                  when: computed(vm$.state.remake_story_rows, (rows) => {
                    const current = Array.isArray(rows)
                      ? rows.find((item) => item.id === row.id)
                      : null;
                    return Boolean(current && current.generatedUrl);
                  }),
                  ok() {
                    return View({ class: "remake-story-result-wrap" }, [
                      View(
                        {
                          type: "button",
                          class: computed(vm$.state.remake_story_rows, (rows) => {
                            const current = Array.isArray(rows)
                              ? rows.find((item) => item.id === row.id)
                              : null;
                            const on = Boolean(
                              current && current.resultRefSelected,
                            );
                            return on
                              ? "remake-story-ref-frame remake-story-result is-selected"
                              : "remake-story-ref-frame remake-story-result";
                          }),
                          attributes: {
                            type: "button",
                            title: "点选是否用作生成视频参考图",
                            n: "download-remake-story-result-ref-toggle",
                          },
                          onClick() {
                            vm$.methods.toggleRemakeStoryResultRef(row.id);
                          },
                        },
                        [
                          Img({
                            class: "remake-story-result-image",
                            src: computed(vm$.state.remake_story_rows, (rows) => {
                              const current = Array.isArray(rows)
                                ? rows.find((item) => item.id === row.id)
                                : null;
                              return current && current.generatedUrl
                                ? current.generatedUrl
                                : "";
                            }),
                            alt: "分镜结果",
                          }),
                          Show({
                            when: computed(vm$.state.remake_story_rows, (rows) => {
                              const current = Array.isArray(rows)
                                ? rows.find((item) => item.id === row.id)
                                : null;
                              return Boolean(
                                current && current.resultRefSelected,
                              );
                            }),
                            ok() {
                              return View(
                                {
                                  class: "remake-story-ref-check",
                                  attributes: { "aria-hidden": "true" },
                                },
                                ["✓"],
                              );
                            },
                          }),
                        ],
                      ),
                      View({ class: "remake-story-ref-card-actions" }, [
                        View(
                          {
                            type: "button",
                            class: "remake-story-result-action",
                            attributes: {
                              type: "button",
                              title: "查看并选择历史结果图",
                              n: "download-remake-story-result-pick",
                            },
                            onClick() {
                              vm$.methods.openRemakeStoryResultPicker(row.id);
                            },
                          },
                          [
                            computed(vm$.state.remake_story_rows, (rows) => {
                              const current = Array.isArray(rows)
                                ? rows.find((item) => item.id === row.id)
                                : null;
                              const count =
                                current && Array.isArray(current.generatedItems)
                                  ? current.generatedItems.length
                                  : current && current.generatedUrl
                                    ? 1
                                    : 0;
                              return count > 1
                                ? `换结果图(${count})`
                                : "换结果图";
                            }),
                          ],
                        ),
                      ]),
                    ]);
                  },
                }),
                View({ class: "remake-story-actions" }, [
                  View(
                    {
                      type: "button",
                      class: combine(
                        {
                          shotBusy: vm$.state.remake_shot_busy,
                          busyMap: vm$.state.remake_story_busy_map,
                        },
                    (state) => {
                          const map = state.busyMap || {};
                          const phase =
                            String(map[row.id] || "") || String(map[""] || "");
                          return !state.shotBusy && phase === "story-prompt"
                            ? "white-model-detail-option remake-story-write is-busy"
                            : "white-model-detail-option remake-story-write";
                        },
                      ),
                      attributes: {
                        type: "button",
                        n: "download-remake-story-write",
                        disabled: combine(
                          {
                            shotBusy: vm$.state.remake_shot_busy,
                            busyMap: vm$.state.remake_story_busy_map,
                          },
                          (state) => {
                            const map = state.busyMap || {};
                            return state.shotBusy ||
                              map[row.id] ||
                              map[""]
                              ? "disabled"
                              : undefined;
                          },
                        ),
                      },
                      onClick() {
                        vm$.methods.runRemakeStoryPrompts(row.id);
                      },
                    },
                    ["写提示词"],
                  ),
                  View(
                    {
                      type: "button",
                      class: combine(
                        {
                          shotBusy: vm$.state.remake_shot_busy,
                          busyMap: vm$.state.remake_story_busy_map,
                        },
                        (state) => {
                          const map = state.busyMap || {};
                          return !state.shotBusy &&
                            String(map[row.id] || "") === "story"
                            ? "white-model-detail-option remake-story-run is-busy"
                            : "white-model-detail-option remake-story-run";
                        },
                      ),
                      attributes: {
                        type: "button",
                        n: "download-remake-story-run",
                        disabled: combine(
                          {
                            shotBusy: vm$.state.remake_shot_busy,
                            busyMap: vm$.state.remake_story_busy_map,
                          },
                          (state) => {
                            const map = state.busyMap || {};
                            return state.shotBusy || map[row.id]
                              ? "disabled"
                              : undefined;
                          },
                        ),
                      },
                      onClick() {
                        vm$.methods.runRemakeStoryboard(row.id);
                      },
                    },
                    ["生成图片"],
                  ),
                  View(
                    {
                      type: "button",
                      class: combine(
                        {
                          shotBusy: vm$.state.remake_shot_busy,
                          busyMap: vm$.state.remake_story_busy_map,
                        },
                        (state) => {
                          const map = state.busyMap || {};
                          const phase =
                            String(map[row.id] || "") || String(map[""] || "");
                          return !state.shotBusy && phase === "story-script"
                            ? "white-model-detail-option remake-story-script is-busy"
                            : "white-model-detail-option remake-story-script";
                        },
                      ),
                      attributes: {
                        type: "button",
                        n: "download-remake-story-script-row",
                        disabled: combine(
                          {
                            shotBusy: vm$.state.remake_shot_busy,
                            busyMap: vm$.state.remake_story_busy_map,
                          },
                          (state) => {
                            const map = state.busyMap || {};
                            return state.shotBusy ||
                              map[row.id] ||
                              map[""]
                              ? "disabled"
                              : undefined;
                          },
                        ),
                      },
                      onClick() {
                        vm$.methods.runRemakeStoryScript(row.id);
                      },
                    },
                    ["生成脚本"],
                  ),
                ]),
                View({
                  class: "remake-story-script-slot",
                  onMounted(event) {
                    const root = event.target.get$elm();
                    const area = root.ownerDocument.createElement("textarea");
                    area.className = "remake-story-prompt remake-story-script-area";
                    area.rows = 4;
                    area.value = String(
                      vm$.methods.storyScriptCached(row.id) || row.script || "",
                    );
                    area.placeholder =
                      "点「生成脚本」根据本镜画面和视频情节生成；可手改";
                    area.setAttribute("aria-label", `分镜 ${row.id} 分镜脚本`);
                    area.setAttribute("data-story-script", row.id);
                    area.addEventListener("input", () => {
                      vm$.methods.updateRemakeStoryScript(row.id, area.value);
                    });
                    root.replaceChildren(area);
                    vm$.methods.scheduleStoryBoxFill();
                  },
                }),
                View({ class: "remake-story-video-actions" }, [
                  View(
                    {
                      type: "button",
                      class: combine(
                        {
                          shotBusy: vm$.state.remake_shot_busy,
                          busyMap: vm$.state.remake_story_busy_map,
                        },
                        (state) => {
                          const map = state.busyMap || {};
                          return !state.shotBusy &&
                            String(map[row.id] || "") === "story-video"
                            ? "white-model-detail-option remake-story-video-run is-busy"
                            : "white-model-detail-option remake-story-video-run";
                        },
                      ),
                      attributes: {
                        type: "button",
                        n: "download-remake-story-video-run",
                        disabled: combine(
                          {
                            shotBusy: vm$.state.remake_shot_busy,
                            busyMap: vm$.state.remake_story_busy_map,
                          },
                          (state) => {
                            const map = state.busyMap || {};
                            return state.shotBusy || map[row.id]
                              ? "disabled"
                              : undefined;
                          },
                        ),
                      },
                      onClick() {
                        vm$.methods.runRemakeStoryVideo(row.id);
                      },
                    },
                    ["生成视频"],
                  ),
                ]),
                View({ class: "remake-story-status" }, [
                  combine(
                    {
                      map: vm$.state.remake_story_status_map,
                      rows: vm$.state.remake_story_rows,
                    },
                    (state) => {
                      const mapped = String(
                        (state.map && state.map[row.id]) || "",
                      ).trim();
                      if (mapped) return mapped;
                      const current = Array.isArray(state.rows)
                        ? state.rows.find((item) => item.id === row.id)
                        : null;
                      return (current && current.status) || "—";
                    },
                  ),
                ]),
                Show({
                  when: computed(vm$.state.remake_story_rows, (rows) => {
                    const current = Array.isArray(rows)
                      ? rows.find((item) => item.id === row.id)
                      : null;
                    return Boolean(current && current.videoUrl);
                  }),
                  ok() {
                    return View(
                      {
                        type: "button",
                        class: "remake-story-video",
                        attributes: {
                          type: "button",
                          title: "分镜视频",
                          n: "download-remake-story-video",
                        },
                        onClick() {
                          const current = (
                            vm$.state.remake_story_rows.value || []
                          ).find((item) => item.id === row.id);
                          if (!current || !current.videoUrl) return;
                          vm$.methods.openRemakeBoard({
                            url: current.videoUrl,
                            path: current.video,
                            caption: current.caption || "分镜视频",
                            kind: "video",
                          });
                        },
                      },
                      [
                        Timeless.Video({
                          class: "remake-story-video-player",
                          src: computed(vm$.state.remake_story_rows, (rows) => {
                            const current = Array.isArray(rows)
                              ? rows.find((item) => item.id === row.id)
                              : null;
                            return current && current.videoUrl
                              ? current.videoUrl
                              : "";
                          }),
                          muted: true,
                          playsInline: true,
                          preload: "metadata",
                          attributes: { n: "download-remake-story-video-el" },
                        }),
                      ],
                    );
                  },
                }),
              ]);
            },
          }),
        ]);
      },
      else() {
        return View({ class: "white-model-controls-hint" }, [
          "先拉片或自行拆镜后，这里会列出每镜的生图与视频。",
        ]);
      },
    }),
  );
  return View({ class: "remake-story-list-block" }, block_children);
}

function RemakeBoardLightbox(props) {
  const vm$ = props.store;
  return Show({
    when: computed(vm$.state.remake_board_preview, (value) =>
      Boolean(value && value.url),
    ),
    ok() {
      return View(
        {
          class: "remake-board-lightbox",
          attributes: { n: "download-remake-board-lightbox" },
          onClick() {
            vm$.methods.closeRemakeBoard();
          },
        },
        [
          View(
            {
              class: "remake-board-lightbox-card",
              onClick(event) {
                if (event && typeof event.stopPropagation === "function") {
                  event.stopPropagation();
                }
              },
            },
            [
              Show({
                when: computed(vm$.state.remake_board_preview, (value) =>
                  Boolean(value && value.kind === "video"),
                ),
                ok() {
                  return For({
                    each: computed(vm$.state.remake_board_preview, (value) => {
                      const url = value && value.url ? value.url : "";
                      return url ? [{ url, videoKey: url }] : [];
                    }),
                    key: "videoKey",
                    render(item) {
                      return Timeless.Video({
                        class: "remake-board-lightbox-video",
                        src: item.url,
                        controls: true,
                        playsInline: true,
                        autoplay: true,
                        preload: "metadata",
                      });
                    },
                  });
                },
                else() {
                  return Img({
                    class: "remake-board-lightbox-image",
                    src: computed(vm$.state.remake_board_preview, (value) =>
                      value && value.url ? value.url : "",
                    ),
                    alt: computed(vm$.state.remake_board_preview, (value) =>
                      value && value.caption ? value.caption : "分镜图",
                    ),
                  });
                },
              }),
              Show({
                when: computed(vm$.state.remake_board_preview, (value) =>
                  Boolean(
                    value && Array.isArray(value.items) && value.items.length > 1,
                  ),
                ),
                ok() {
                  return View({ class: "remake-board-lightbox-thumbs" }, [
                    For({
                      each: computed(vm$.state.remake_board_preview, (value) => {
                        const items =
                          value && Array.isArray(value.items) ? value.items : [];
                        const selected = String(
                          (value && value.selectedPath) || "",
                        ).trim();
                        const kind = value && value.kind === "video" ? "video" : "image";
                        return items.map((item, index) => ({
                          path: item.path,
                          url: item.url,
                          caption: item.caption,
                          kind,
                          thumbKey: `${item.path || item.url || index}`,
                          thumbIndex: index,
                          isSelected: Boolean(
                            selected && item.path && item.path === selected,
                          ),
                        }));
                      }),
                      key: "thumbKey",
                      render(item) {
                        return View(
                          {
                            type: "button",
                            class: combine(
                              {
                                preview: vm$.state.remake_board_preview,
                              },
                              (state) => {
                                const active =
                                  Number(
                                    state.preview && state.preview.index,
                                  ) || 0;
                                const selected = Boolean(item.isSelected);
                                return [
                                  "remake-board-lightbox-thumb",
                                  active === item.thumbIndex
                                    ? "is-active"
                                    : "",
                                  selected ? "is-selected" : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ");
                              },
                            ),
                            attributes: {
                              type: "button",
                              title: item.isSelected
                                ? "当前选用"
                                : item.caption || `图 ${item.thumbIndex + 1}`,
                              n: "download-remake-board-thumb",
                            },
                            onClick(event) {
                              if (
                                event &&
                                typeof event.stopPropagation === "function"
                              ) {
                                event.stopPropagation();
                              }
                              vm$.methods.focusRemakeBoard(item.thumbIndex);
                            },
                          },
                          [
                            item.kind === "video"
                              ? Timeless.Video({
                                  class: "remake-board-lightbox-thumb-image",
                                  src: item.url,
                                  muted: true,
                                  playsInline: true,
                                  preload: "metadata",
                                })
                              : Img({
                                  class: "remake-board-lightbox-thumb-image",
                                  src: item.url,
                                  alt: item.caption || `图 ${item.thumbIndex + 1}`,
                                }),
                            item.isSelected
                              ? View(
                                  {
                                    class: "remake-board-lightbox-thumb-badge",
                                  },
                                  ["当前"],
                                )
                              : null,
                          ],
                        );
                      },
                    }),
                  ]);
                },
              }),
              View({ class: "remake-board-lightbox-footer" }, [
                View({ class: "remake-board-lightbox-caption" }, [
                  computed(vm$.state.remake_board_preview, (value) => {
                    if (!value) return "";
                    const total =
                      Array.isArray(value.items) && value.items.length
                        ? value.items.length
                        : 1;
                    const index = (Number(value.index) || 0) + 1;
                    const caption = value.caption || "";
                    return total > 1 ? `${caption} · ${index}/${total}` : caption;
                  }),
                ]),
                Show({
                  when: computed(vm$.state.remake_board_preview, (value) =>
                    Boolean(
                      value && Array.isArray(value.items) && value.items.length > 1,
                    ),
                  ),
                  ok() {
                    return View({ class: "remake-board-lightbox-nav" }, [
                      View(
                        {
                          type: "button",
                          class: "remake-board-lightbox-save",
                          attributes: {
                            type: "button",
                            n: "download-remake-board-prev",
                          },
                          onClick() {
                            vm$.methods.stepRemakeBoard(-1);
                          },
                        },
                        [
                          computed(vm$.state.remake_board_preview, (value) =>
                            value && value.kind === "video" ? "上一条" : "上一张",
                          ),
                        ],
                      ),
                      View(
                        {
                          type: "button",
                          class: "remake-board-lightbox-save",
                          attributes: {
                            type: "button",
                            n: "download-remake-board-next",
                          },
                          onClick() {
                            vm$.methods.stepRemakeBoard(1);
                          },
                        },
                        [
                          computed(vm$.state.remake_board_preview, (value) =>
                            value && value.kind === "video" ? "下一条" : "下一张",
                          ),
                        ],
                      ),
                    ]);
                  },
                }),
                Show({
                  when: computed(vm$.state.remake_board_preview, (value) =>
                    Boolean(
                      value &&
                        value.kind !== "video" &&
                        value.shotId &&
                        value.path,
                    ),
                  ),
                  ok() {
                    return View(
                      {
                        type: "button",
                        class: "remake-board-lightbox-save",
                        attributes: {
                          type: "button",
                          n: "download-remake-board-pick",
                        },
                        onClick() {
                          vm$.methods.pickRemakeBoardGenerated();
                        },
                      },
                        [
                          computed(vm$.state.remake_board_preview, (value) =>
                            value && value.picker ? "确认选用" : "选用此图",
                          ),
                        ],
                      );
                    },
                  }),
                  Show({
                    when: computed(vm$.state.remake_board_preview, (value) =>
                      Boolean(value && (value.path || value.url)),
                    ),
                    ok() {
                      return View(
                        {
                          type: "button",
                          class: "remake-board-lightbox-save",
                          attributes: {
                            type: "button",
                            n: "download-remake-board-save",
                          },
                          onClick() {
                            vm$.methods.saveRemakeBoard();
                          },
                        },
                        [
                          computed(vm$.state.remake_board_preview, (value) =>
                            value && (value.picker || value.kind === "video")
                              ? "下载"
                              : "保存",
                          ),
                        ],
                      );
                    },
                  }),
                ]),
            ],
          ),
        ],
      );
    },
  });
}

export function DownloadV2CanvasPanel(props) {
  const vm$ = props.store;
  const add_types = [
    { type: "reverse", label: "反推" },
    { type: "script", label: "剧本" },
    { type: "frame", label: "关键帧" },
    { type: "image", label: "生图" },
    { type: "videoGen", label: "生视频" },
    { type: "note", label: "备注" },
  ];
  return View(
    {
      class: ["dl-page-canvas-panel", props.class].filter(Boolean).join(" "),
      attributes: { n: props.name || "download-canvas-panel" },
    },
    [
      View({ class: "dl-page-canvas-topbar" }, [
        View({ class: "dl-page-canvas-heading" }, [
          View({ as: "h1", class: "dl-page-remake-title dm-font-display" }, [
            "无限画布",
          ]),
          Show({
            when: computed(vm$.state.remake_title, (title) =>
              Boolean(String(title || "").trim()),
            ),
            ok() {
              return View({ class: "dl-page-remake-subtitle" }, [
                vm$.state.remake_title,
              ]);
            },
          }),
          View({ class: "dl-page-remake-description" }, [
            "工作流画布：节点内运行，端口连线传递参考。模型用下方已配置项。",
          ]),
        ]),
        View({ class: "dl-page-canvas-topbar-models" }, [
          RemakeVendorBar({ store: vm$, modelsOnly: true }),
        ]),
      ]),
      View({ class: "dl-page-canvas-toolbar" }, [
        View({ class: "dl-page-canvas-add-label" }, ["添加节点"]),
        View({ class: "white-model-detail dl-page-canvas-actions" }, [
          ...add_types.map((item) =>
            View(
              {
                type: "button",
                class: "white-model-detail-option",
                attributes: {
                  type: "button",
                  n: `download-canvas-add-${item.type}`,
                },
                onClick() {
                  vm$.methods.addCanvasNode(item.type);
                },
              },
              [item.label],
            ),
          ),
        ]),
        View({ class: "white-model-controls-hint" }, [
          vm$.state.canvas_message,
        ]),
      ]),
      View({
        class: "dl-page-canvas-stage vf-canvas-stage",
        attributes: { n: "download-canvas-stage" },
        onMounted(event) {
          vm$.methods.mountCanvasStage(event.target.get$elm());
        },
        onUnmounted() {
          vm$.methods.unmountCanvasStage();
        },
      }),
      RemakeBoardLightbox({ store: vm$ }),
    ],
  );
}

export function DownloadV2RemakePanel(props) {
  const vm$ = props.store;
  const show_cuts = props.showCuts !== false;
  const show_reverse = props.showReverse !== false;
  const show_storyboard = props.showStoryboard !== false;
  // 拉片可独立于分镜表：默认跟 showStoryboard，也可单独打开。
  const show_shots =
    props.showShots !== undefined ? Boolean(props.showShots) : show_storyboard;
  const form_children = [];
  // 复刻页有资产准备时，拉片入口并进资产准备，避免两套关键帧列表。
  if (show_shots && !show_cuts) {
    form_children.push(RemakeShotStrip({ store: vm$ }));
  }
  form_children.push(
    RemakeVendorBar({ store: vm$, showStoryboard: show_storyboard }),
  );
  form_children.push(RemakeRefsBlock({ store: vm$ }));
  if (show_cuts) {
    form_children.push(
      View({ class: "remake-cuts-assets-row" }, [
        RemakeAssetPrep({ store: vm$ }),
        RemakeCutStrip({ store: vm$ }),
      ]),
    );
  }
  const body_children = [
    Show({
      when: computed(vm$.state.remake_progress, (value) => Number(value) >= 0),
      ok() {
        return View({ class: "dl-page-white-model-progress" }, [
          View({
            class: "dl-page-white-model-progress-bar",
            style: computed(vm$.state.remake_progress, (value) => ({
              width: `${Math.max(0, Math.min(100, Number(value) || 0))}%`,
            })),
          }),
        ]);
      },
    }),
    View({ class: "remake-form" }, form_children),
  ];
  if (show_storyboard) {
    body_children.push(
      RemakeStoryboardList({ store: vm$, showReverse: show_reverse }),
    );
  } else if (show_reverse) {
    body_children.push(RemakeReverseBlock({ store: vm$ }));
  }
  return View(
    {
      class: ["dl-page-remake-panel", props.class].filter(Boolean).join(" "),
      attributes: { n: props.name || "download-remake-panel" },
    },
    [
      View({ class: "dl-page-remake-heading" }, [
        View(
          { as: "h1", class: "dl-page-remake-title dm-font-display" },
          [
            computed(vm$.state.remake_page_label, (label) =>
              String(props.pageLabel || label || "视频复刻").trim() || "视频复刻",
            ),
          ],
        ),
        Show({
          when: combine(
            {
              page: vm$.state.remake_page_label,
              title: vm$.state.remake_title,
            },
            (state) => {
              const page =
                String(props.pageLabel || state.page || "视频复刻").trim() ||
                "视频复刻";
              const title = String(state.title || "").trim();
              return Boolean(title) && title !== page;
            },
          ),
          ok() {
            return View({ class: "dl-page-remake-subtitle" }, [
              vm$.state.remake_title,
            ]);
          },
        }),
        View({ class: "dl-page-remake-description" }, [vm$.state.remake_message]),
      ]),
      View(
        {
          class: "dl-page-white-model-body dl-page-remake-body",
          attributes: { n: "download-remake-body" },
        },
        body_children,
      ),
      RemakeBoardLightbox({ store: vm$ }),
    ],
  );
}

export function DownloadV2RemakeDialog(props) {
  const vm$ = props.store;
  return Dialog(
    {
      store: vm$.ui.remakeDialog$,
      class: "dl-page-white-model-dialog dl-page-remake-dialog",
      attributes: { n: "download-remake-dialog" },
    },
    () => [DownloadV2RemakePanel({ store: vm$ })],
  );
}

export function DownloadV2RemakeModelPickerDialog(props) {
  const vm$ = props.store;
  return Dialog(
    {
      store: vm$.ui.remakeModelPickerDialog$,
      class: "dl-page-remake-model-picker-dialog",
      attributes: { n: "download-remake-model-picker-dialog" },
    },
    () => [
      DownloadV2DialogHeading({
        title: vm$.state.remake_model_picker_title,
        description: "按模型类型与厂商选择；可连选多种，关闭弹框后生效展示。",
      }),
      DialogBody(
        {
          class: "remake-model-picker-body",
          attributes: { n: "download-remake-model-picker-body" },
        },
        [
          View(
            { class: "remake-model-picker-sections" },
            [
              For({
                each: vm$.state.remake_model_picker_sections,
                key: "kind",
                render(section) {
                  const vendors = Array.isArray(section.vendors)
                    ? section.vendors
                    : [];
                  return View(
                    {
                      class: "remake-model-picker-section",
                      attributes: {
                        n: `download-remake-model-section-${section.kind}`,
                      },
                    },
                    [
                      View({ class: "remake-model-picker-section-title" }, [
                        String(section.label || ""),
                      ]),
                      View(
                        { class: "remake-model-picker-vendors" },
                        [
                          For({
                            each: vendors,
                            key: "vendorKey",
                            render(group) {
                              const models = Array.isArray(group.models)
                                ? group.models
                                : [];
                              return View(
                                {
                                  class: "remake-model-picker-vendor",
                                  attributes: {
                                    n: `download-remake-model-vendor-${section.kind}-${group.vendor}`,
                                  },
                                },
                                [
                                  View(
                                    { class: "remake-model-picker-vendor-name" },
                                    [String(group.vendor || "")],
                                  ),
                                  View(
                                    {
                                      class:
                                        "white-model-detail remake-model-picker-list",
                                    },
                                    [
                                      For({
                                        each: models,
                                        key: "id",
                                        render(item) {
                                          return View(
                                            {
                                              type: "button",
                                              class: computed(
                                                vm$.state
                                                  .remake_model_picker_selected_map,
                                                (selected) => {
                                                  const map =
                                                    selected &&
                                                    typeof selected === "object"
                                                      ? selected
                                                      : {};
                                                  return map[section.kind] ===
                                                    item.id
                                                    ? "white-model-detail-option is-active"
                                                    : "white-model-detail-option";
                                                },
                                              ),
                                              attributes: {
                                                type: "button",
                                                n: `download-remake-model-option-${section.kind}-${item.id}`,
                                              },
                                              onClick() {
                                                vm$.methods.pickRemakeModelFromPicker(
                                                  section.kind,
                                                  item.id,
                                                );
                                              },
                                            },
                                            [
                                              String(
                                                item.label || item.id || "",
                                              ),
                                            ],
                                          );
                                        },
                                      }),
                                    ],
                                  ),
                                ],
                              );
                            },
                          }),
                        ],
                      ),
                    ],
                  );
                },
              }),
            ],
          ),
        ],
      ),
    ],
  );
}

export function DownloadV2WhiteModelDialog(props) {
  const vm$ = props.store;
  return Dialog(
    {
      store: vm$.ui.whiteModelDialog$,
      class: "dl-page-white-model-dialog",
      attributes: { n: "download-white-model-dialog" },
    },
    () => [
      DownloadV2DialogHeading({
        title: vm$.state.white_model_title,
        description: vm$.state.white_model_message,
      }),
      DialogBody(
        {
          class: "dl-page-white-model-body",
          attributes: { n: "download-white-model-body" },
        },
        [
          Show({
            when: computed(vm$.state.white_model_progress, (value) => Number(value) >= 0),
            ok() {
              return View(
                {
                  class: "dl-page-white-model-progress",
                  attributes: { n: "download-white-model-progress" },
                },
                [
                  View({
                    class: "dl-page-white-model-progress-bar",
                    style: computed(vm$.state.white_model_progress, (value) => ({
                      width: `${Math.max(0, Math.min(100, Number(value) || 0))}%`,
                    })),
                  }),
                ],
              );
            },
          }),
          Show({
            when: computed(vm$.state.white_model_url, (url) => Boolean(url)),
            ok() {
              return Timeless.Video({
                class: "dl-page-white-model-video",
                src: vm$.state.white_model_url,
                controls: true,
                playsInline: true,
                preload: "metadata",
                attributes: { n: "download-white-model-video" },
              });
            },
            else() {
              return Show({
                when: computed(vm$.state.white_model_error, (value) =>
                  Boolean(String(value || "").trim()),
                ),
                ok() {
                  return View(
                    {
                      class: "dl-page-white-model-raw",
                      attributes: { n: "download-white-model-raw" },
                    },
                    [
                      View(
                        { class: "dl-page-white-model-raw-label" },
                        ["原始报错"],
                      ),
                      View(
                        {
                          as: "pre",
                          class: "dl-page-white-model-raw-text",
                        },
                        [vm$.state.white_model_error],
                      ),
                    ],
                  );
                },
                else() {
                  return View(
                    {
                      class: "dl-page-white-model-empty",
                      attributes: { n: "download-white-model-empty" },
                    },
                    ["白模视频会显示在这里。"],
                  );
                },
              });
            },
          }),
          WhiteModelControls({ store: vm$ }),
          View(
            {
              class: "dl-page-transcript-actions",
              attributes: { n: "download-white-model-actions" },
            },
            [
              Button(
                {
                  store: vm$.ui.btn_white_model_download$,
                  attributes: { n: "download-white-model-download" },
                },
                ["下载白模"],
              ),
              Button(
                {
                  store: vm$.ui.btn_white_model_run$,
                  attributes: { n: "download-white-model-run" },
                },
                [
                  computed(vm$.state.white_model_url, (url) =>
                    url ? "重新转换" : "转白模",
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    ],
  );
}

export function TaskDeleteConfirmDialog(props) {
  const { store: vm$ } = props;
  return Dialog(
    {
      store: vm$.ui.deleteConfirmDialog$,
      zIndex: 10000,
      class: "dm-dialog--form",
      okText: "删除",
    },
    [
      DownloadV2DialogHeading({
        title: "删除下载任务",
        description: computed(vm$.state.pending_delete_task_count, (count) => {
          const total = Number(count) || 1;
          return `确定删除 ${total} 个下载任务记录？此操作不可恢复。`;
        }),
      }),
      DialogBody({}, [
        DeleteFilesControl({ store: vm$ }),
        Show({
          when: vm$.state.deleting_task,
          ok() {
            return View(
              {
                class: "dm-text-xs dm-text-muted",
              },
              ["正在删除任务..."],
            );
          },
        }),
      ]),
    ],
  );
}

export function ClearTasksConfirmDialog(props) {
  const { store: vm$ } = props;
  return Dialog(
    {
      store: vm$.ui.clearConfirmDialog$,
      zIndex: 10000,
      class: "dm-dialog--form",
      okText: "清空",
    },
    [
      DownloadV2DialogHeading({
        title: "清空下载记录",
        description: computed(vm$.state.task_count, (count) => {
          return `确定清空当前的 ${Number(count) || 0} 个下载任务记录？`;
        }),
      }),
      DialogBody({}, [
        DeleteFilesControl({ store: vm$ }),
        Show({
          when: vm$.state.clearing_tasks,
          ok() {
            return View(
              {
                class: "dm-text-xs dm-text-muted",
              },
              ["正在清空任务..."],
            );
          },
        }),
      ]),
    ],
  );
}

function OverwriteActionList(props) {
  const { store: vm$ } = props;
  const processing_ = vm$.state.overwrite_processing;
  const selected_action_ = vm$.state.overwrite;

  function select(action) {
    if (!processing_.value) vm$.methods.setOverwriteAction(action);
  }

  return View(
    {
      role: "radiogroup",
      class: "dm-choice-list",
    },
    [
      For({
        each: OVERWRITE_ACTION_ITEMS,
        render(item) {
          const row_state_ = combine(
            { processing: processing_, selected: selected_action_ },
            (state) => ({
              checked: state.selected && state.selected.value === item.value,
              processing: Boolean(state.processing),
            }),
          );
          return View(
            {
              role: "radio",
              tabIndex: "0",
              attributes: {
                "aria-checked": computed(row_state_, (state) =>
                  state.checked ? "true" : "false",
                ),
                "aria-disabled": computed(row_state_, (state) =>
                  state.processing ? "true" : undefined,
                ),
              },
              class: computed(row_state_, (state) =>
                [
                  "dm-choice-row",
                  state.checked ? "is-selected" : "",
                  state.processing ? "is-processing" : "",
                ]
                  .filter(Boolean)
                  .join(" "),
              ),
              onClick() {
                select(item.value);
              },
              onKeyDown(event) {
                if (event.key === " " || event.key === "Enter") {
                  event.preventDefault();
                  select(item.value);
                }
              },
            },
            [
              View(
                {
                  class: "dm-choice-row__icon",
                },
                [Timeless.Icon({ name: item.icon, size: 16 })],
              ),
              View({ class: "dm-min-w-0 dm-flex-1" }, [
                View(
                  {
                    class: "dm-choice-row__title",
                  },
                  [item.label],
                ),
                View(
                  {
                    class: "dm-choice-row__description",
                  },
                  [item.description],
                ),
              ]),
              Show({
                when: computed(row_state_, (state) => state.checked),
                ok() {
                  return Timeless.Icon({ name: "check", size: 18 });
                },
              }),
            ],
          );
        },
      }),
    ],
  );
}

function OverwriteConflictCard(props) {
  const { store: vm$ } = props;
  const conflict_ = vm$.state.overwrite_conflict;

  return Show({
    when: computed(conflict_, (conflict) => Boolean(conflict && conflict.name)),
    ok() {
      return View(
        {
          class: "dm-notice-row",
        },
        [
          Timeless.Icon({ name: "circle-alert", size: 18 }),
          View(
            {
              class: "dm-truncate dm-flex-1 dm-text-sm dm-font-semibold",
              attributes: {
                title: computed(conflict_, (conflict) => conflict.name || ""),
              },
            },
            [computed(conflict_, (conflict) => conflict.name || "")],
          ),
          Show({
            when: computed(conflict_, (conflict) => Number(conflict.total) > 1),
            ok() {
              return View(
                {
                  class: "dm-text-xs dm-text-muted",
                },
                [
                  computed(conflict_, (conflict) => {
                    return `${conflict.index || 1}/${conflict.total || 1}`;
                  }),
                ],
              );
            },
          }),
        ],
      );
    },
  });
}

function OverwriteApplyAllControl(props) {
  const { store: vm$ } = props;
  return boolean_toggle({
    checked: vm$.state.overwrite_apply_all,
    label: "将此选择应用给本批次的所有冲突任务",
    name: "overwrite-apply-all",
    onToggle() {
      if (!vm$.state.overwrite_processing.value) {
        vm$.methods.toggleOverwriteApplyAll();
      }
    },
  });
}

function OverwriteDialogBody(props) {
  const { batch, store: vm$ } = props;
  return DialogBody(
    { class: "dm-grid dm-gap-3" },
    [
      OverwriteConflictCard({ store: vm$ }),
      OverwriteActionList({ store: vm$ }),
      batch ? OverwriteApplyAllControl({ store: vm$ }) : null,
      Show({
        when: vm$.state.overwrite_processing,
        ok() {
          return View(
            {
              role: "status",
              class: "dm-status-inline",
            },
            [
              View({
                class: "dm-spinner",
                attributes: { "aria-hidden": "true" },
              }),
              "正在处理冲突...",
            ],
          );
        },
      }),
    ].filter(Boolean),
  );
}

export function OverwriteConfirmDialog(props) {
  const { store: vm$ } = props;
  return Dialog(
    {
      store: vm$.ui.overwriteConfirmDialog$,
      zIndex: 10000,
      class: "dm-dialog--form",
      okText: "继续",
    },
    [
      DownloadV2DialogHeading({
        title: "文件已存在",
        description: "已存在相同下载内容，请选择本次创建方式。",
      }),
      OverwriteDialogBody({ store: vm$, batch: false }),
    ],
  );
}

export function SingleOverwriteConfirmDialog(props) {
  const { store: vm$ } = props;
  return Dialog(
    {
      store: vm$.ui.singleOverwriteConfirmDialog$,
      zIndex: 10000,
      class: "dm-dialog--form",
      okText: "继续",
    },
    [
      DownloadV2DialogHeading({
        title: "已存在确认",
        description: "请选择如何处理当前冲突任务。",
      }),
      OverwriteDialogBody({ store: vm$, batch: false }),
    ],
  );
}

export function BatchOverwriteConfirmDialog(props) {
  const { store: vm$ } = props;
  return Dialog(
    {
      store: vm$.ui.batchOverwriteConfirmDialog$,
      zIndex: 10001,
      class: "dm-dialog--form",
      okText: "继续",
    },
    [
      DownloadV2DialogHeading({
        title: "批量任务冲突",
        description: "当前批次中存在相同下载内容，请选择处理方式。",
      }),
      OverwriteDialogBody({ store: vm$, batch: true }),
    ],
  );
}
