package wxchannelsadapter

import (
	"encoding/json"
	"encoding/xml"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"wx_channel/internal/adapter"
	result "wx_channel/internal/apiresult"
	"wx_channel/internal/config"
	"wx_channel/pkg/cookies"
	"wx_channel/pkg/scraper/wxchannels"
)

const (
	ChannelsWebsocketPath = "/ws/channels"
	ChannelsStatusPath    = "/api/channels/status"
	PlayPath              = "/play"
)

// WebsocketRoutes owns the HTTP routes backed by the Channels scraper client.
type WebsocketRoutes struct {
	client *wxchannels.Client
	config *config.Config
}

func NewWebsocketRoutes(refresh_interval int, cookie_reader *cookies.Reader, sph_cookie string, app_config *config.Config) *WebsocketRoutes {
	options := wxchannels.ClientOptions{
		RefreshInterval: refresh_interval,
		CookieReader:    cookie_reader,
		SphCookie:       sph_cookie,
	}
	client := wxchannels.NewClient(options)
	return &WebsocketRoutes{client: client, config: app_config}
}

// RegisterRoutes installs routes owned by this adapter.
func (r *WebsocketRoutes) RegisterRoutes(registrar adapter.RouteRegistrar) {
	if r == nil || r.client == nil || registrar == nil {
		return
	}
	registrar.RegisterGET(ChannelsWebsocketPath, r.handle_websocket)
	registrar.RegisterGET(ChannelsStatusPath, r.HandleStatus)
	registrar.RegisterGET(PlayPath, r.HandlePlay)
	registrar.RegisterGET("/api/channels/parse_sph", r.HandleParseSph)
	registrar.RegisterGET("/api/channels/sph_cookie", r.HandleGetSphCookie)
	registrar.RegisterPOST("/api/channels/sph_cookie", r.HandleSetSphCookie)
	registrar.RegisterPOST("/api/channels/decrypt", r.HandleDecryptVideo)
	registrar.RegisterGET("/api/channels/contact/search", r.HandleSearchChannelsContact)
	registrar.RegisterGET("/api/channels/contact/feed/list", r.HandleFetchFeedListOfContact)
	registrar.RegisterGET("/api/channels/feed/profile", r.HandleFetchFeedProfile)
	registrar.RegisterGET("/api/channels/live/profile", r.HandleFetchLiveProfile)
	registrar.RegisterGET("/api/channels/live/replay/list", r.HandleFetchLiveReplayList)
	registrar.RegisterGET("/api/channels/interactioned/list", r.HandleFetchInteractionedFeedList)
	registrar.RegisterGET("/api/channels/follow/list", r.HandleFetchFollowList)
	registrar.RegisterGET("/api/channels/play/history", r.HandleFetchPlayHistory)
	registrar.RegisterGET("/api/channels/postprocess/flows", r.HandleFetchPostprocessFlows)
	registrar.RegisterGET("/api/channels/feed/share_url", r.HandleFetchFeedShareUrl)
	registrar.RegisterGET("/api/channels/shared_feed/profile", r.HandleFetchSharedFeedProfile)
	registrar.RegisterGET("/api/channels/feed/comment/list", r.HandleFetchFeedCommentList)
	registrar.RegisterGET("/rss/channels", r.HandleFetchFeedListOfContactRSS)
}

func (r *WebsocketRoutes) handle_websocket(ctx *gin.Context) {
	r.client.ServeWebsocket(ctx.Writer, ctx.Request)
}

// HandleStatus reports whether a Channels page is connected and can receive
// frontend API requests through channels.ws.js.
func (r *WebsocketRoutes) HandleStatus(ctx *gin.Context) {
	available := r != nil && r.client != nil && r.client.Available()
	result.Ok(ctx, gin.H{"available": available})
}

// HandlePlay proxies or decrypts a remote Channels video stream.
func (r *WebsocketRoutes) HandlePlay(ctx *gin.Context) {
	target_url := ctx.Query("url")
	if target_url == "" {
		result.Err(ctx, 400, "missing targetURL")
		return
	}
	if !strings.HasPrefix(target_url, "http") {
		target_url = "https://" + target_url
	}
	if _, err := url.Parse(target_url); err != nil {
		result.Err(ctx, 400, "Invalid URL")
		return
	}

	decrypt_key_str := ctx.Query("key")
	decryptor := wxchannels.NewChannelsVideoDecryptor()
	if decrypt_key_str != "" {
		decrypt_key, err := strconv.ParseUint(decrypt_key_str, 0, 64)
		if err != nil {
			result.Err(ctx, 400, "invalid decryptKey")
			return
		}
		decryptor.DecryptOnlyInline(ctx.Writer, ctx.Request, target_url, decrypt_key, 131072)
		return
	}
	decryptor.SimpleProxy(target_url, ctx.Writer, ctx.Request)
}

// HandleFetchPostprocessFlows returns wxchannels postprocess flow configs for read-only visualization.
func (r *WebsocketRoutes) HandleFetchPostprocessFlows(ctx *gin.Context) {
	flow_id := ctx.Query("flow_id")
	payload, err := GetWXChannelsPostprocessFlowVisualization(flow_id)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}

	result.Ok(ctx, payload)
}

// HandleParseSph parses an SPH share link to retrieve video information.
func (r *WebsocketRoutes) HandleParseSph(ctx *gin.Context) {
	share_url := ctx.Query("url")
	if share_url == "" {
		result.Err(ctx, 400, "url parameter is required")
		return
	}

	raw_result, err := r.client.Fetch(wxchannels.FetchParams{URL: share_url})
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	raw_resp, ok := raw_result.(json.RawMessage)
	if !ok {
		result.Err(ctx, 500, "unexpected shared profile response")
		return
	}

	// Parse feedInfo, add originVideoUrl, pass through other fields as-is
	var data map[string]interface{}
	if err := json.Unmarshal(raw_resp, &data); err == nil {
		// if data_wrap, ok := data["data"].(map[string]interface{}); ok {
		// if feed_info, ok := data_wrap["feedInfo"].(map[string]interface{}); ok {
		// 	if video_url, ok := feed_info["videoUrl"].(string); ok && video_url != "" {
		// 		feed_info["originVideoUrl"] = wxchannels.CleanVideoURL(video_url)
		// 	}
		// 	// Pre-store a copy of videoUrl for later use
		// 	if _, ok := feed_info["originVideoUrl"]; !ok {
		// 		feed_info["originVideoUrl"] = ""
		// 	}
		// }
		// }
		result.Ok(ctx, data)
		return
	}

	// If parsing fails, pass through the raw response directly
	result.Ok(ctx, json.RawMessage(raw_resp))
}

// HandleGetSphCookie 报告元宝 cookie 的现状。只回长度和可用性，绝不回显内容。
func (r *WebsocketRoutes) HandleGetSphCookie(ctx *gin.Context) {
	available := false
	length := 0
	if r.client != nil {
		available = r.client.CheckSphCookie() == nil
		length = r.client.SphCookieBudget()
	}
	result.Ok(ctx, gin.H{
		"present":       available,
		"cookie_length": length,
		"cookie_domain": "yuanbao.tencent.com",
		"how_to_update": "登录 https://yuanbao.tencent.com ，F12 → Network 复制 Cookie，粘到本页保存即可",
	})
}

// HandleSetSphCookie 接收页面上粘贴的元宝 cookie：落盘 + 立刻生效（不用重启）。
func (r *WebsocketRoutes) HandleSetSphCookie(ctx *gin.Context) {
	var body struct {
		Cookie string `json:"cookie"`
	}
	if err := ctx.ShouldBindJSON(&body); err != nil {
		result.Err(ctx, 400, `请求体必须是 {"cookie": "..."}`)
		return
	}
	cookie := normalize_sph_cookie(body.Cookie)
	if cookie == "" {
		result.Err(ctx, 400, "cookie 不能为空")
		return
	}
	if !strings.Contains(cookie, "=") {
		result.Err(ctx, 400, "这不像一段 Cookie：至少要有一个 k=v，例如 SESSIONID=xxx; hy_user=yyy")
		return
	}
	if r.config == nil {
		result.Err(ctx, 500, "配置不可用，无法保存 cookie")
		return
	}
	if err := r.persist_sph_cookie(cookie); err != nil {
		result.Err(ctx, 500, "写入配置文件失败："+err.Error())
		return
	}
	// viper 的内存值也要改：不然不重启的话 GetString 还是旧的。
	r.config.Update("cloudflare.sphCookie", cookie)
	if r.client != nil {
		r.client.SetSphCookie(cookie)
	}
	result.Ok(ctx, gin.H{"saved": true, "cookie_length": len(cookie)})
}

// persist_sph_cookie 只替换配置文件里 sphCookie 那一行。
//
// 不能用 config.UpdateAndSave：viper 会把整份文件重排——键名全部小写
// （sphCookie → sphcookie）、注释全部丢掉、缩进统一改成 4 空格。
// config.yaml 是用户手写的，为了存一个 cookie 把它整篇洗一遍不可接受。
func (r *WebsocketRoutes) persist_sph_cookie(cookie string) error {
	path := ""
	if r.config != nil {
		path = strings.TrimSpace(r.config.FullPath)
	}
	if path == "" {
		return fmt.Errorf("找不到配置文件路径")
	}
	original, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	// YAML 单引号标量：里面的反斜杠不转义，Cookie 里的 % ; = 都是原样，
	// 只需要把单引号自己翻倍。
	quoted := "'" + strings.ReplaceAll(cookie, "'", "''") + "'"

	lines := strings.Split(string(original), "\n")
	replaced := false
	in_cloudflare := false
	for i, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		if !strings.HasPrefix(line, " ") && !strings.HasPrefix(line, "\t") {
			in_cloudflare = strings.EqualFold(trimmed, "cloudflare:")
			continue
		}
		if !in_cloudflare {
			continue
		}
		key := trimmed
		if idx := strings.Index(key, ":"); idx > 0 {
			key = key[:idx]
		}
		if strings.EqualFold(strings.TrimSpace(key), "sphCookie") {
			indent := line[:len(line)-len(strings.TrimLeft(line, " \t"))]
			lines[i] = indent + "sphCookie: " + quoted
			replaced = true
			break
		}
	}
	if !replaced {
		// 文件里还没有这一行：紧插在 cloudflare: 那行下面。
		insert_at := -1
		for i, line := range lines {
			if strings.EqualFold(strings.TrimSpace(line), "cloudflare:") {
				insert_at = i + 1
				break
			}
		}
		if insert_at >= 0 {
			next := append([]string{}, lines[:insert_at]...)
			next = append(next, "  sphCookie: "+quoted)
			next = append(next, lines[insert_at:]...)
			lines = next
			replaced = true
		}
	}
	if !replaced {
		if len(lines) > 0 && strings.TrimSpace(lines[len(lines)-1]) != "" {
			lines = append(lines, "")
		}
		lines = append(lines, "cloudflare:", "  sphCookie: "+quoted)
	}

	return write_file_atomic(path, strings.Join(lines, "\n"))
}

// write_file_atomic 同目录写临时文件再 rename，避免写一半断电留下半份配置。
func write_file_atomic(path string, content string) error {
	dir := filepath.Dir(path)
	info, stat_err := os.Stat(path)
	temp, err := os.CreateTemp(dir, ".config-*.tmp")
	if err != nil {
		return err
	}
	temp_path := temp.Name()
	defer os.Remove(temp_path)
	if _, err := temp.WriteString(content); err != nil {
		temp.Close()
		return err
	}
	if err := temp.Close(); err != nil {
		return err
	}
	if stat_err == nil {
		if err := os.Chmod(temp_path, info.Mode().Perm()); err != nil {
			return err
		}
	}
	return os.Rename(temp_path, path)
}

// normalize_sph_cookie 吃掉复制粘贴带来的噪音：
// "cookie:" 前缀、Copy as cURL 的包裹引号、换行与首尾空白。
func normalize_sph_cookie(raw string) string {
	value := strings.TrimSpace(raw)
	if value == "" {
		return ""
	}
	lower := strings.ToLower(value)
	for _, prefix := range []string{"cookie:", "-h 'cookie:", "-h \"cookie:"} {
		if strings.HasPrefix(lower, prefix) {
			value = strings.TrimSpace(value[len(prefix):])
			value = strings.Trim(value, `'"`)
			break
		}
	}
	value = strings.ReplaceAll(value, "\r", "")
	value = strings.ReplaceAll(value, "\n", "")
	return strings.TrimSpace(value)
}

// HandleSearchChannelsContact searches for Channels authors.
func (r *WebsocketRoutes) HandleSearchChannelsContact(ctx *gin.Context) {
	keyword := ctx.Query("keyword")
	next_marker := ctx.Query("next_marker")

	resp, err := r.client.SearchChannelsContact(keyword, next_marker)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	result.Ok(ctx, resp)
}

// HandleFetchFeedListOfContact fetches the video list for a given user.
func (r *WebsocketRoutes) HandleFetchFeedListOfContact(ctx *gin.Context) {
	username := ctx.Query("username")
	next_marker := ctx.Query("next_marker")

	resp, err := r.client.FetchChannelsFeedListOfContact(username, next_marker)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	result.Ok(ctx, resp)
}

// HandleFetchLiveReplayList fetches the live replay list for a given user.
func (r *WebsocketRoutes) HandleFetchLiveReplayList(ctx *gin.Context) {
	username := ctx.Query("username")
	next_marker := ctx.Query("next_marker")

	resp, err := r.client.FetchChannelsLiveReplayList(username, next_marker)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	result.Ok(ctx, resp)
}

// HandleFetchLiveProfile fetches a live profile through the frontend joinLive API.
func (r *WebsocketRoutes) HandleFetchLiveProfile(ctx *gin.Context) {
	oid := ctx.Query("oid")
	nid := ctx.Query("nid")
	live_id := ctx.Query("id")

	resp, err := r.client.FetchLiveProfile(oid, nid, live_id)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	result.Ok(ctx, resp)
}

// HandleFetchInteractionedFeedList fetches the user's favorited or liked video list.
func (r *WebsocketRoutes) HandleFetchInteractionedFeedList(ctx *gin.Context) {
	flag := ctx.Query("flag")
	next_marker := ctx.Query("next_marker")

	resp, err := r.client.FetchChannelsInteractionedFeedList(flag, next_marker)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	result.Ok(ctx, resp)
}

// HandleFetchFollowList fetches the user's following list.
func (r *WebsocketRoutes) HandleFetchFollowList(ctx *gin.Context) {
	next_marker := ctx.Query("next_marker")

	resp, err := r.client.FetchChannelsFollowList(next_marker)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	result.Ok(ctx, resp)
}

// HandleFetchPlayHistory fetches the user's watch history.
func (r *WebsocketRoutes) HandleFetchPlayHistory(ctx *gin.Context) {
	next_marker := ctx.Query("next_marker")

	resp, err := r.client.FetchChannelsPlayHistory(next_marker)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	result.Ok(ctx, resp)
}

// HandleFetchFeedCommentList fetches the video comment list.
func (r *WebsocketRoutes) HandleFetchFeedCommentList(ctx *gin.Context) {
	oid := ctx.Query("oid")
	nid := ctx.Query("nid")
	comment_id := ctx.Query("comment_id")
	next_marker := ctx.Query("next_marker")

	resp, err := r.client.FetchChannelsFeedCommentList(oid, nid, comment_id, next_marker)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	result.Ok(ctx, resp)
}

// HandleFetchFeedShareUrl fetches the video share link.
func (r *WebsocketRoutes) HandleFetchFeedShareUrl(ctx *gin.Context) {
	oid := ctx.Query("oid")
	if oid == "" {
		result.Err(ctx, 400, "missing oid")
		return
	}
	resp, err := r.client.FetchChannelsFeedShareUrl(oid)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	result.Ok(ctx, resp)
}

// HandleFetchFeedProfile fetches details for a given video.
func (r *WebsocketRoutes) HandleFetchFeedProfile(ctx *gin.Context) {
	oid := ctx.Query("oid")
	nid := ctx.Query("nid")
	req_url := ctx.Query("url")
	eid := ctx.Query("eid")
	oid, nid, req_url, eid = normalize_feed_profile_args(oid, nid, req_url, eid)

	resp, err := r.client.FetchChannelsFeedProfile(oid, nid, req_url, eid)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	result.Ok(ctx, resp)
}

func normalize_feed_profile_args(oid string, nid string, req_url string, eid string) (string, string, string, string) {
	if eid == "" && req_url != "" {
		if parsed_url, err := url.Parse(req_url); err == nil {
			if parsed_eid := parsed_url.Query().Get("eid"); parsed_eid != "" {
				eid = parsed_eid
				req_url = ""
			}
		}
	}
	// When oid/nid are provided directly, clear req_url to avoid a browser-side
	// timeout while parsing a relative URL.
	if oid != "" && nid != "" {
		req_url = ""
	}
	return oid, nid, req_url, eid
}

// HandleFetchSharedFeedProfile fetches shared video details.
func (r *WebsocketRoutes) HandleFetchSharedFeedProfile(ctx *gin.Context) {
	req_url := ctx.Query("url")
	if req_url == "" {
		result.Err(ctx, 400, "missing url")
		return
	}
	result.Err(ctx, 400, "need to process")
}

// RSS types
type atom_author struct {
	Name string `xml:"name"`
}

type atom_link struct {
	Rel  string `xml:"rel,attr"`
	Href string `xml:"href,attr"`
}

type atom_content struct {
	Type string `xml:"type,attr"`
	Body string `xml:",chardata"`
}

type atom_entry struct {
	Title     string       `xml:"title"`
	ID        string       `xml:"id"`
	Updated   string       `xml:"updated"`
	Published string       `xml:"published"`
	Link      []atom_link  `xml:"link"`
	Content   atom_content `xml:"content"`
	Author    atom_author  `xml:"author"`
}

type atom_feed struct {
	XMLName   xml.Name     `xml:"http://www.w3.org/2005/Atom feed"`
	Title     string       `xml:"title"`
	ID        string       `xml:"id"`
	Updated   string       `xml:"updated"`
	Generator string       `xml:"generator"`
	Link      []atom_link  `xml:"link"`
	Author    atom_author  `xml:"author"`
	Entry     []atom_entry `xml:"entry"`
}

// HandleFetchFeedListOfContactRSS returns an RSS feed for Channels videos.
func (r *WebsocketRoutes) HandleFetchFeedListOfContactRSS(ctx *gin.Context) {
	username := ctx.Query("username")
	next_marker := ctx.Query("next_marker")

	raw_response, err := r.client.FetchChannelsFeedListOfContact(username, next_marker)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}

	scheme := "http"
	if ctx.Request.TLS != nil {
		scheme = "https"
	}
	self_url := scheme + "://" + ctx.Request.Host + ctx.Request.URL.RequestURI()
	atom, err := build_channels_atom_feed(raw_response, username, self_url)
	if err != nil {
		result.Err(ctx, 400, err.Error())
		return
	}
	ctx.Header("Content-Type", "application/atom+xml; charset=utf-8")
	ctx.XML(http.StatusOK, atom)
}

// HandleDecryptVideo decrypts a local encrypted video in place.
func (r *WebsocketRoutes) HandleDecryptVideo(ctx *gin.Context) {
	filepath := ctx.Query("filepath")
	if filepath == "" {
		result.Err(ctx, 400, "filepath parameter is required")
		return
	}
	key, err := strconv.ParseUint(ctx.Query("key"), 10, 64)
	if err != nil || key == 0 {
		result.Err(ctx, 400, "key parameter is required and must be a non-zero integer")
		return
	}

	data, err := os.ReadFile(filepath)
	if err != nil {
		result.Err(ctx, 400, "failed to read file: "+err.Error())
		return
	}

	wxchannels.DecryptData(data, 131072, key)

	if err := os.WriteFile(filepath, data, 0644); err != nil {
		result.Err(ctx, 400, "failed to write file: "+err.Error())
		return
	}

	result.Ok(ctx, gin.H{"filepath": filepath})
}

func (r *WebsocketRoutes) Stop() {
	if r != nil && r.client != nil {
		r.client.Stop()
	}
}
