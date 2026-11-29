/** 本站无限画布：节点 + 端口连线工作流。 */

export const CANVAS_PORT_TYPES = {
  video: "video",
  text: "text",
  image: "image",
  videoOut: "videoOut",
  any: "*",
};

export const CANVAS_NODE_TYPES = {
  video: {
    label: "参考视频",
    w: 380,
    h: 300,
    inputs: [],
    outputs: [CANVAS_PORT_TYPES.video],
    action: "",
  },
  reverse: {
    label: "视频反推",
    w: 340,
    h: 400,
    inputs: [CANVAS_PORT_TYPES.video],
    outputs: [CANVAS_PORT_TYPES.text],
    action: "运行反推",
  },
  script: {
    label: "剧本",
    w: 340,
    h: 400,
    inputs: [CANVAS_PORT_TYPES.text, CANVAS_PORT_TYPES.video],
    outputs: [CANVAS_PORT_TYPES.text],
    action: "生成剧本",
  },
  frame: {
    label: "关键帧",
    w: 360,
    h: 320,
    inputs: [CANVAS_PORT_TYPES.video],
    outputs: [CANVAS_PORT_TYPES.image],
    action: "拉片",
  },
  image: {
    label: "生图",
    w: 320,
    h: 360,
    inputs: [CANVAS_PORT_TYPES.image, CANVAS_PORT_TYPES.text],
    outputs: [CANVAS_PORT_TYPES.image],
    action: "生成图片",
  },
  videoGen: {
    label: "生视频",
    w: 320,
    h: 300,
    inputs: [CANVAS_PORT_TYPES.image, CANVAS_PORT_TYPES.text, CANVAS_PORT_TYPES.video],
    outputs: [CANVAS_PORT_TYPES.videoOut],
    action: "生成视频",
  },
  note: {
    label: "备注",
    w: 280,
    h: 180,
    inputs: [CANVAS_PORT_TYPES.any],
    outputs: [CANVAS_PORT_TYPES.text],
    action: "",
  },
};

export const CANVAS_ADDABLE_TYPES = [
  "reverse",
  "script",
  "frame",
  "image",
  "videoGen",
  "note",
];

function ports_compatible(sourceType, targetType) {
  if (!sourceType || !targetType) return false;
  if (sourceType === "*" || targetType === "*") return true;
  if (sourceType === targetType) return true;
  if (sourceType === "videoOut" && targetType === "video") return true;
  if (sourceType === "video" && targetType === "videoOut") return true;
  return false;
}

export function create_canvas_edge(partial = {}) {
  const source = String(partial.source || "").trim();
  const target = String(partial.target || "").trim();
  if (!source || !target || source === target) return null;
  const id =
    String(partial.id || "").trim() ||
    `e-${source}-${target}-${String(partial.sourcePort || "out")}-${String(partial.targetPort || "in")}`;
  return {
    id,
    source,
    target,
    sourcePort: String(partial.sourcePort || "out"),
    targetPort: String(partial.targetPort || "in"),
  };
}

export function create_canvas_node(partial = {}) {
  const type = String(partial.type || "note");
  const meta = CANVAS_NODE_TYPES[type] || CANVAS_NODE_TYPES.note;
  const id =
    String(partial.id || "").trim() ||
    `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    type,
    title: String(partial.title || meta.label),
    x: Number.isFinite(Number(partial.x)) ? Number(partial.x) : 80,
    y: Number.isFinite(Number(partial.y)) ? Number(partial.y) : 80,
    w: Number.isFinite(Number(partial.w)) ? Number(partial.w) : meta.w,
    h: Number.isFinite(Number(partial.h)) ? Number(partial.h) : meta.h,
    body: String(partial.body || ""),
    path: String(partial.path || ""),
    url: String(partial.url || ""),
    status: String(partial.status || "idle"),
    statusText: String(partial.statusText || ""),
    thumbs: Array.isArray(partial.thumbs) ? partial.thumbs : [],
    selected: Boolean(partial.selected),
  };
}

export function upsert_canvas_node(nodes, next) {
  const list = Array.isArray(nodes) ? nodes.slice() : [];
  const id = String((next && next.id) || "").trim();
  if (!id) return list;
  const index = list.findIndex((item) => item && item.id === id);
  const node = create_canvas_node({ ...(index >= 0 ? list[index] : {}), ...next, id });
  if (index >= 0) list[index] = node;
  else list.push(node);
  return list;
}

export function upsert_canvas_edge(edges, next) {
  const edge = create_canvas_edge(next);
  if (!edge) return Array.isArray(edges) ? edges.slice() : [];
  const list = Array.isArray(edges) ? edges.slice() : [];
  const exists = list.findIndex(
    (item) =>
      item &&
      item.source === edge.source &&
      item.target === edge.target &&
      item.sourcePort === edge.sourcePort &&
      item.targetPort === edge.targetPort,
  );
  if (exists >= 0) {
    list[exists] = { ...list[exists], ...edge };
    return list;
  }
  list.push(edge);
  return list;
}

export function ensure_video_node(nodes, { url, path, title }) {
  const list = Array.isArray(nodes) ? nodes.slice() : [];
  const existing = list.find((item) => item && item.type === "video");
  if (existing) {
    return list.map((item) =>
      item.id === existing.id
        ? {
            ...item,
            url: url || item.url,
            path: path || item.path,
            title: title || item.title || "参考视频",
          }
        : item,
    );
  }
  return upsert_canvas_node(list, {
    id: "video-main",
    type: "video",
    title: title || "参考视频",
    x: 64,
    y: 120,
    url,
    path,
  });
}

/** 打开任务时的默认工作流链。 */
export function build_default_canvas_graph({ url, path, title } = {}) {
  const nodes = [
    create_canvas_node({
      id: "video-main",
      type: "video",
      title: title || "参考视频",
      x: 48,
      y: 140,
      url: url || "",
      path: path || "",
    }),
    create_canvas_node({
      id: "reverse-main",
      type: "reverse",
      title: "视频反推",
      x: 500,
      y: 40,
      body: "",
    }),
    create_canvas_node({
      id: "script-main",
      type: "script",
      title: "剧本",
      x: 500,
      y: 480,
      body: "",
    }),
    create_canvas_node({
      id: "frame-main",
      type: "frame",
      title: "关键帧",
      x: 940,
      y: 40,
      thumbs: [],
    }),
    create_canvas_node({
      id: "image-main",
      type: "image",
      title: "生图",
      x: 940,
      y: 420,
      thumbs: [],
    }),
    create_canvas_node({
      id: "videogen-main",
      type: "videoGen",
      title: "生视频",
      x: 1360,
      y: 420,
    }),
  ];
  const edges = [
    create_canvas_edge({ id: "e-v-r", source: "video-main", target: "reverse-main" }),
    create_canvas_edge({ id: "e-r-s", source: "reverse-main", target: "script-main" }),
    create_canvas_edge({ id: "e-v-f", source: "video-main", target: "frame-main" }),
    create_canvas_edge({ id: "e-f-i", source: "frame-main", target: "image-main" }),
    create_canvas_edge({ id: "e-s-i", source: "script-main", target: "image-main" }),
    create_canvas_edge({ id: "e-i-vg", source: "image-main", target: "videogen-main" }),
  ].filter(Boolean);
  return { nodes, edges };
}

export function layout_frame_nodes(frames, originX = 560, originY = 96) {
  const items = Array.isArray(frames) ? frames : [];
  return items.slice(0, 24).map((frame, index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    return create_canvas_node({
      id: `frame-${frame.id || index + 1}`,
      type: "frame",
      title: frame.caption || `关键帧 ${frame.id || index + 1}`,
      x: originX + col * 200,
      y: originY + row * 240,
      url: frame.url,
      path: frame.path,
      thumbs: frame.url ? [{ url: frame.url, path: frame.path, id: frame.id }] : [],
    });
  });
}

export function get_upstream_nodes(nodes, edges, nodeId) {
  const list = Array.isArray(nodes) ? nodes : [];
  const links = Array.isArray(edges) ? edges : [];
  const byId = new Map(list.map((item) => [item.id, item]));
  return links
    .filter((edge) => edge && edge.target === nodeId)
    .map((edge) => byId.get(edge.source))
    .filter(Boolean);
}

export function collect_node_text(node) {
  return String((node && node.body) || "").trim();
}

export function collect_node_images(node) {
  if (!node) return [];
  const out = [];
  if (Array.isArray(node.thumbs)) {
    node.thumbs.forEach((item) => {
      if (!item) return;
      out.push({
        id: String(item.id || "").trim(),
        url: String(item.url || "").trim(),
        path: String(item.path || "").trim(),
      });
    });
  }
  if (node.url || node.path) {
    out.push({
      id: String(node.id || "").trim(),
      url: String(node.url || "").trim(),
      path: String(node.path || "").trim(),
    });
  }
  return out.filter((item) => item.url || item.path);
}

function port_y(node, index, count, side) {
  const top = 42;
  const bottom = Math.max(node.h || 200, 160) - 18;
  if (count <= 1) return (top + bottom) / 2;
  return top + ((bottom - top) * index) / (count - 1);
}

function edge_path(x1, y1, x2, y2) {
  const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export function mount_canvas_world(root, options = {}) {
  const get_nodes = options.getNodes || (() => []);
  const set_nodes = options.setNodes || (() => {});
  const get_edges = options.getEdges || (() => []);
  const set_edges = options.setEdges || (() => {});
  const get_view = options.getView || (() => ({ x: 0, y: 0, zoom: 1 }));
  const set_view = options.setView || (() => {});
  const on_select = options.onSelect || (() => {});
  const on_action = options.onAction || (() => {});

  const doc = root.ownerDocument;
  const world = doc.createElement("div");
  world.className = "vf-canvas-world";
  const layer = doc.createElement("div");
  layer.className = "vf-canvas-layer";
  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "vf-canvas-edges");
  const nodes_layer = doc.createElement("div");
  nodes_layer.className = "vf-canvas-nodes";
  layer.appendChild(svg);
  layer.appendChild(nodes_layer);
  world.appendChild(layer);
  root.replaceChildren(world);

  let view = { ...get_view() };
  let panning = false;
  let dragging = null;
  let linking = null;
  let lastX = 0;
  let lastY = 0;
  let selected = "";
  const node_els = new Map();

  function apply_view() {
    layer.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`;
    set_view({ ...view });
  }

  function world_point(clientX, clientY) {
    const rect = world.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.x) / view.zoom,
      y: (clientY - rect.top - view.y) / view.zoom,
    };
  }

  function node_port_pos(node, side, index, count) {
    const y = node.y + port_y(node, index, count, side);
    const x = side === "out" ? node.x + node.w : node.x;
    return { x, y };
  }

  function draw_edges(temp) {
    const nodes = get_nodes();
    const edges = get_edges();
    const byId = new Map(nodes.map((item) => [item.id, item]));
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    let maxX = 2400;
    let maxY = 1600;
    nodes.forEach((node) => {
      if (!node) return;
      maxX = Math.max(maxX, node.x + node.w + 200);
      maxY = Math.max(maxY, node.y + node.h + 200);
    });
    svg.setAttribute("width", String(maxX));
    svg.setAttribute("height", String(maxY));
    svg.style.width = `${maxX}px`;
    svg.style.height = `${maxY}px`;

    edges.forEach((edge) => {
      const source = byId.get(edge.source);
      const target = byId.get(edge.target);
      if (!source || !target) return;
      const sMeta = CANVAS_NODE_TYPES[source.type] || CANVAS_NODE_TYPES.note;
      const tMeta = CANVAS_NODE_TYPES[target.type] || CANVAS_NODE_TYPES.note;
      const sIndex = Math.max(0, (sMeta.outputs || []).indexOf(
        // prefer matching type if edge stored loosely
        (sMeta.outputs || [])[0],
      ));
      const tIndex = 0;
      const p1 = node_port_pos(source, "out", sIndex, Math.max(1, (sMeta.outputs || []).length));
      const p2 = node_port_pos(target, "in", tIndex, Math.max(1, (tMeta.inputs || []).length || 1));
      const path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", edge_path(p1.x, p1.y, p2.x, p2.y));
      path.setAttribute("class", "vf-canvas-edge");
      path.dataset.edgeId = edge.id;
      svg.appendChild(path);
    });

    if (temp) {
      const path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", edge_path(temp.x1, temp.y1, temp.x2, temp.y2));
      path.setAttribute("class", "vf-canvas-edge is-temp");
      svg.appendChild(path);
    }
  }

  function area_like(target) {
    return (
      target &&
      (target.tagName === "TEXTAREA" ||
        target.tagName === "INPUT" ||
        target.tagName === "VIDEO" ||
        target.tagName === "BUTTON" ||
        target.closest?.("button"))
    );
  }

  function patch_node(nodeId, patch) {
    const next = get_nodes().map((item) =>
      item.id === nodeId ? { ...item, ...patch } : item,
    );
    set_nodes(next);
  }

  function render() {
    const nodes = get_nodes();
    nodes_layer.replaceChildren();
    node_els.clear();

    nodes.forEach((node) => {
      if (!node) return;
      const meta = CANVAS_NODE_TYPES[node.type] || CANVAS_NODE_TYPES.note;
      const el = doc.createElement("div");
      el.className = [
        "vf-canvas-node",
        `is-${node.type}`,
        `is-status-${node.status || "idle"}`,
        node.id === selected || node.selected ? "is-selected" : "",
      ]
        .filter(Boolean)
        .join(" ");
      el.style.left = `${node.x}px`;
      el.style.top = `${node.y}px`;
      el.style.width = `${node.w}px`;
      el.style.minHeight = `${Math.max(140, node.h * 0.45)}px`;
      el.dataset.nodeId = node.id;

      const head = doc.createElement("div");
      head.className = "vf-canvas-node-head";
      const title = doc.createElement("span");
      title.className = "vf-canvas-node-title";
      title.textContent = node.title || meta.label || "节点";
      head.appendChild(title);
      if (node.status && node.status !== "idle") {
        const badge = doc.createElement("span");
        badge.className = "vf-canvas-node-status";
        badge.textContent =
          node.status === "running"
            ? "运行中"
            : node.status === "error"
              ? "失败"
              : node.statusText || node.status;
        head.appendChild(badge);
      }
      el.appendChild(head);

      const body = doc.createElement("div");
      body.className = "vf-canvas-node-body";

      if (node.type === "video" && node.url) {
        const video = doc.createElement("video");
        video.src = node.url;
        video.controls = true;
        video.playsInline = true;
        video.preload = "metadata";
        body.appendChild(video);
      } else if (node.type === "frame") {
        const grid = doc.createElement("div");
        grid.className = "vf-canvas-thumbs";
        const thumbs = Array.isArray(node.thumbs) ? node.thumbs : [];
        if (!thumbs.length) {
          const empty = doc.createElement("div");
          empty.className = "vf-canvas-empty";
          empty.textContent = "点下方「拉片」提取关键帧";
          grid.appendChild(empty);
        } else {
          thumbs.slice(0, 9).forEach((item) => {
            const img = doc.createElement("img");
            img.src = item.url || "";
            img.alt = item.id || "关键帧";
            grid.appendChild(img);
          });
        }
        body.appendChild(grid);
      } else if (node.type === "image") {
        if (node.url) {
          const img = doc.createElement("img");
          img.src = node.url;
          img.alt = node.title || "生图";
          body.appendChild(img);
        } else if (Array.isArray(node.thumbs) && node.thumbs[0]?.url) {
          const img = doc.createElement("img");
          img.src = node.thumbs[0].url;
          img.alt = node.title || "生图";
          body.appendChild(img);
        } else {
          const empty = doc.createElement("div");
          empty.className = "vf-canvas-empty";
          empty.textContent = "连接关键帧/剧本后点「生成图片」";
          body.appendChild(empty);
        }
      } else if (node.type === "videoGen") {
        if (node.url) {
          const video = doc.createElement("video");
          video.src = node.url;
          video.controls = true;
          video.playsInline = true;
          body.appendChild(video);
        } else {
          const empty = doc.createElement("div");
          empty.className = "vf-canvas-empty";
          empty.textContent = "连接生图结果后点「生成视频」";
          body.appendChild(empty);
        }
      } else if (
        node.type === "reverse" ||
        node.type === "script" ||
        node.type === "note"
      ) {
        const area = doc.createElement("textarea");
        area.value = node.body || "";
        area.placeholder =
          node.type === "script"
            ? "剧本正文，可编辑"
            : node.type === "reverse"
              ? "反推结果，可编辑"
              : "备注";
        area.addEventListener("pointerdown", (ev) => ev.stopPropagation());
        area.addEventListener("input", () => {
          patch_node(node.id, { body: area.value });
        });
        body.appendChild(area);
      } else {
        body.textContent = node.body || "";
      }
      el.appendChild(body);

      if (meta.action) {
        const foot = doc.createElement("div");
        foot.className = "vf-canvas-node-actions";
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.className = "vf-canvas-node-action";
        btn.textContent = meta.action;
        btn.disabled = node.status === "running";
        btn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          on_action(node.id, node.type);
        });
        foot.appendChild(btn);
        el.appendChild(foot);
      }

      const inputs = meta.inputs || [];
      const outputs = meta.outputs || [];
      inputs.forEach((portType, index) => {
        const port = doc.createElement("button");
        port.type = "button";
        port.className = "vf-canvas-port is-in";
        port.style.top = `${port_y(node, index, Math.max(1, inputs.length), "in")}px`;
        port.dataset.portSide = "in";
        port.dataset.portType = portType;
        port.dataset.nodeId = node.id;
        port.title = `输入 ${portType}`;
        port.addEventListener("pointerdown", (ev) => ev.stopPropagation());
        el.appendChild(port);
      });
      outputs.forEach((portType, index) => {
        const port = doc.createElement("button");
        port.type = "button";
        port.className = "vf-canvas-port is-out";
        port.style.top = `${port_y(node, index, Math.max(1, outputs.length), "out")}px`;
        port.dataset.portSide = "out";
        port.dataset.portType = portType;
        port.dataset.nodeId = node.id;
        port.title = `输出 ${portType}（拖到下游输入口）`;
        port.addEventListener("pointerdown", (ev) => {
          if (ev.button !== 0) return;
          ev.preventDefault();
          ev.stopPropagation();
          const pos = node_port_pos(node, "out", index, Math.max(1, outputs.length));
          linking = {
            source: node.id,
            sourcePort: "out",
            sourceType: portType,
            x1: pos.x,
            y1: pos.y,
            x2: pos.x,
            y2: pos.y,
          };
          draw_edges(linking);
        });
        el.appendChild(port);
      });

      head.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        ev.stopPropagation();
        ev.preventDefault();
        selected = node.id;
        on_select(selected);
        dragging = {
          id: node.id,
          ox: ev.clientX,
          oy: ev.clientY,
          x: node.x,
          y: node.y,
        };
        try {
          el.setPointerCapture(ev.pointerId);
        } catch (_error) {
          /* ignore */
        }
        render();
      });

      el.addEventListener("pointerdown", (ev) => {
        if (area_like(ev.target)) {
          selected = node.id;
          on_select(selected);
        }
      });

      nodes_layer.appendChild(el);
      node_els.set(node.id, el);
    });

    draw_edges();
  }

  function find_input_port_at(clientX, clientY) {
    const el = doc.elementFromPoint(clientX, clientY);
    if (!el) return null;
    const port = el.closest?.(".vf-canvas-port.is-in");
    if (!port) return null;
    return {
      nodeId: port.dataset.nodeId,
      portType: port.dataset.portType,
    };
  }

  function on_wheel(ev) {
    ev.preventDefault();
    const delta = ev.deltaY > 0 ? 0.92 : 1.08;
    const next = Math.max(0.35, Math.min(2.8, view.zoom * delta));
    const rect = world.getBoundingClientRect();
    const cx = ev.clientX - rect.left;
    const cy = ev.clientY - rect.top;
    const wx = (cx - view.x) / view.zoom;
    const wy = (cy - view.y) / view.zoom;
    view.zoom = next;
    view.x = cx - wx * view.zoom;
    view.y = cy - wy * view.zoom;
    apply_view();
  }

  function on_pointer_down(ev) {
    if (ev.button !== 0 && ev.button !== 1) return;
    if (ev.target !== world && ev.target !== layer && ev.target !== svg && ev.target !== nodes_layer) {
      return;
    }
    panning = true;
    lastX = ev.clientX;
    lastY = ev.clientY;
    world.classList.add("is-panning");
    selected = "";
    on_select("");
    render();
  }

  function on_pointer_move(ev) {
    if (linking) {
      const pt = world_point(ev.clientX, ev.clientY);
      linking.x2 = pt.x;
      linking.y2 = pt.y;
      draw_edges(linking);
      return;
    }
    if (dragging) {
      const dx = (ev.clientX - dragging.ox) / view.zoom;
      const dy = (ev.clientY - dragging.oy) / view.zoom;
      const next = get_nodes().map((item) =>
        item.id === dragging.id
          ? { ...item, x: dragging.x + dx, y: dragging.y + dy }
          : item,
      );
      set_nodes(next);
      render();
      return;
    }
    if (!panning) return;
    view.x += ev.clientX - lastX;
    view.y += ev.clientY - lastY;
    lastX = ev.clientX;
    lastY = ev.clientY;
    apply_view();
  }

  function on_pointer_up(ev) {
    if (linking) {
      const hit = find_input_port_at(ev.clientX, ev.clientY);
      if (hit && hit.nodeId && hit.nodeId !== linking.source) {
        if (ports_compatible(linking.sourceType, hit.portType)) {
          set_edges(
            upsert_canvas_edge(get_edges(), {
              source: linking.source,
              target: hit.nodeId,
              sourcePort: linking.sourcePort,
              targetPort: "in",
            }),
          );
        }
      }
      linking = null;
      render();
    }
    panning = false;
    dragging = null;
    world.classList.remove("is-panning");
  }

  world.addEventListener("wheel", on_wheel, { passive: false });
  world.addEventListener("pointerdown", on_pointer_down);
  window.addEventListener("pointermove", on_pointer_move);
  window.addEventListener("pointerup", on_pointer_up);
  apply_view();
  render();

  return {
    refresh: render,
    destroy() {
      world.removeEventListener("wheel", on_wheel);
      world.removeEventListener("pointerdown", on_pointer_down);
      window.removeEventListener("pointermove", on_pointer_move);
      window.removeEventListener("pointerup", on_pointer_up);
    },
  };
}
