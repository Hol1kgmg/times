package main

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/Hol1kgmg/times/backend/internal/api"
	"github.com/Hol1kgmg/times/backend/internal/apperr"
	"github.com/Hol1kgmg/times/backend/internal/auth"
	"github.com/Hol1kgmg/times/backend/internal/db"
	"github.com/Hol1kgmg/times/backend/internal/handler"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
)

// stub は DB を触る操作を差し替えて、配線と handler が返した error の変換経路を確認する
type stub struct {
	*handler.Server
	err error
}

func (s stub) GetLatestDigest(context.Context, api.GetLatestDigestRequestObject) (api.GetLatestDigestResponseObject, error) {
	if s.err == nil {
		panic("boom")
	}
	return nil, s.err
}

func (s stub) ListRecentDigests(context.Context, api.ListRecentDigestsRequestObject) (api.ListRecentDigestsResponseObject, error) {
	return api.ListRecentDigests200JSONResponse{Digests: []api.Digest{}}, nil
}

func (s stub) ListDigestIndex(context.Context, api.ListDigestIndexRequestObject) (api.ListDigestIndexResponseObject, error) {
	return api.ListDigestIndex200JSONResponse{Digests: []api.DigestIndexEntry{}}, nil
}

// DeleteCurrentSession は DB を触るので差し替える。Principal が載っていることだけ確認する
func (s stub) DeleteCurrentSession(ctx context.Context, _ api.DeleteCurrentSessionRequestObject) (api.DeleteCurrentSessionResponseObject, error) {
	if _, ok := auth.PrincipalFrom(ctx); !ok {
		return nil, errors.New("no principal")
	}
	return api.DeleteCurrentSession204Response{}, nil
}

// フィードは DB を触るので差し替える。配線 (Content-Type とパスの検証) だけ確認する
func (s stub) GetFeed(context.Context, api.GetFeedRequestObject) (api.GetFeedResponseObject, error) {
	return api.GetFeed200ApplicationrssXmlResponse{Body: strings.NewReader("<rss/>")}, nil
}

func (s stub) GetFeedImage(context.Context, api.GetFeedImageRequestObject) (api.GetFeedImageResponseObject, error) {
	return api.GetFeedImage200ImagepngResponse{Body: strings.NewReader("")}, nil
}

func newStub(err error) stub {
	return stub{Server: handler.New(nil, auth.Client{}, ""), err: err}
}

// lookup が呼ばれたらテスト失敗にする。security の無い操作で照合しないことの確認用
func noLookup(t *testing.T) sessionLookup {
	return func(context.Context, []byte) (db.GetSessionByTokenHashRow, error) {
		t.Error("lookup must not be called")
		return db.GetSessionByTokenHashRow{}, pgx.ErrNoRows
	}
}

// AI の session はどれも無効として扱う
func noAgents(context.Context, []byte) (db.AiAgent, error) { return db.AiAgent{}, pgx.ErrNoRows }

// DB なしで到達できる経路だけ確認する: ルーティング、リクエスト検証、エラー変換の配線
func TestRouter(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r, err := newRouter(newStub(apperr.NotFound("gone")), "", noLookup(t), noAgents)
	if err != nil {
		t.Fatal(err)
	}
	tests := []struct {
		method, path, body string
		want               int
		wantType           api.ProblemType
	}{
		{"GET", "/health", "", http.StatusOK, ""},
		{"GET", "/no-such-path", "", http.StatusNotFound, api.ProblemsnotFound},
		{"POST", "/auth/sessions", `not json`, http.StatusBadRequest, api.ProblemsvalidationFailed},
		{"POST", "/auth/sessions", `{"code":"` + strings.Repeat("a", maxBodyBytes) + `","redirectUri":"https://app/cb"}`, http.StatusBadRequest, api.ProblemsvalidationFailed},
		{"GET", "/digests/latest", "", http.StatusNotFound, api.ProblemsnotFound}, // /digests/{entryDate} より静的な経路が先
		// 未ログインに見せるのは latest と、タイムラインの 31 日分 (specs/016 FR-001)
		{"GET", "/digests/recent", "", http.StatusOK, ""},
		{"GET", "/digests/index", "", http.StatusOK, ""}, // 索引も未ログインに見せる (specs/016 FR-008)
		{"GET", "/digests", "", http.StatusUnauthorized, api.Problemsunauthorized},
		{"GET", "/articles/domains", "", http.StatusUnauthorized, api.Problemsunauthorized},
		{"GET", "/articles/domains/all", "", http.StatusUnauthorized, api.Problemsunauthorized},
		{"GET", "/articles/search?q=go", "", http.StatusUnauthorized, api.Problemsunauthorized},
		{"GET", "/articles/repost-candidates?q=go", "", http.StatusUnauthorized, api.Problemsunauthorized},
		{"GET", "/digests/published", "", http.StatusUnauthorized, api.Problemsunauthorized},
		{"GET", "/digests/2026-10-17", "", http.StatusUnauthorized, api.Problemsunauthorized},
		{"GET", "/digests/not-a-date", "", http.StatusUnauthorized, api.Problemsunauthorized}, // 認証が検証より先
		{"PUT", "/digests/2026-10-17", `{"entryDate":"2026-10-17","articles":[]}`, http.StatusUnauthorized, api.Problemsunauthorized},
		{"POST", "/digests", `{"entryDate":"2026-10-17","articles":[]}`, http.StatusUnauthorized, api.Problemsunauthorized}, // 認証が検証より先
		{"POST", "/auth/sessions", `{"code":"","redirectUri":"https://app/cb"}`, http.StatusBadRequest, api.ProblemsvalidationFailed},
		{"POST", "/auth/sessions", `{"code":"x"}`, http.StatusBadRequest, api.ProblemsvalidationFailed},
		{"POST", "/auth/sessions", `{"code":"x","redirectUri":"https://app/cb"}`, http.StatusForbidden, api.Problemsforbidden}, // 未設定
	}
	for _, tt := range tests {
		w := do(r, tt.method, tt.path, tt.body)
		if w.Code != tt.want {
			t.Errorf("%s %s %q: got %d, want %d (%s)", tt.method, tt.path, tt.body, w.Code, tt.want, w.Body)
		}
		if tt.wantType == "" {
			continue
		}
		p := problem(t, w)
		if p.Type != tt.wantType || p.Status != tt.want || p.Title != http.StatusText(tt.want) {
			t.Errorf("%s %s: got %+v, want type=%s status=%d", tt.method, tt.path, p, tt.wantType, tt.want)
		}
	}

	if p := problem(t, do(r, "GET", "/digests/latest", "")); p.Detail == nil || *p.Detail != "gone" {
		t.Errorf("404 detail: got %v, want gone", p.Detail)
	}
}

// フィードはログインなしで RSS として取れ、画像は日付でないパスを 400 で断る (specs/010 FR-005/010)
func TestFeedRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r, _ := newRouter(newStub(nil), "", noLookup(t), noAgents)
	if w := do(r, "GET", "/feed", ""); w.Code != 200 || w.Header().Get("Content-Type") != "application/rss+xml" {
		t.Errorf("feed: got %d %q", w.Code, w.Header().Get("Content-Type"))
	}
	if w := do(r, "GET", "/feed/images/not-a-date", ""); w.Code != 400 || problem(t, w).Type != api.ProblemsvalidationFailed {
		t.Errorf("image: got %d %s", w.Code, w.Body)
	}
}

// 想定外の error と panic は 500 にし、文言を漏らさない
func TestUnexpectedError(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for name, err := range map[string]error{"error": errors.New("boom"), "panic": nil} {
		r, _ := newRouter(newStub(err), "", noLookup(t), noAgents)
		w := do(r, "GET", "/digests/latest", "")
		p := problem(t, w)
		if w.Code != 500 || p.Type != api.AboutBlank || p.Detail != nil || strings.Contains(w.Body.String(), "boom") {
			t.Errorf("%s: got %d %s", name, w.Code, w.Body)
		}
	}
}

// token を渡すと X-Backend-Token が一致しない要求は session 切れと別の type の 401 になる。/health も例外にしない
func TestBackendToken(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r, _ := newRouter(newStub(nil), "s3cret", noLookup(t), noAgents)
	for header, want := range map[string]int{"": 401, "wrong": 401, "s3cret": 200} {
		req := httptest.NewRequest("GET", "/health", nil)
		req.Header.Set("X-Backend-Token", header)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != want {
			t.Errorf("token %q: got %d, want %d (%s)", header, w.Code, want, w.Body)
		}
		if want == 401 && problem(t, w).Type != api.ProblemsinvalidBackendToken {
			t.Errorf("token %q: type %s", header, w.Body)
		}
	}
}

// Cloud Run では BACKEND_TOKEN が空なら起動しない。手元 (K_SERVICE なし) は空でも起動する
func TestRequireBackendToken(t *testing.T) {
	for _, tt := range []struct {
		token, service string
		wantErr        bool
	}{
		{"", "times-api", true},
		{"", "", false},
		{"s3cret", "times-api", false},
	} {
		if err := requireBackendToken(tt.token, tt.service); (err != nil) != tt.wantErr {
			t.Errorf("token %q service %q: got %v, want error %v", tt.token, tt.service, err, tt.wantErr)
		}
	}
}

// Cloud Logging が重大度を読めるよう、slog の level を LogSeverity の名前の severity にする。利用者の attr の level は触らない
func TestCloudLoggingAttr(t *testing.T) {
	for _, tt := range []struct {
		in   slog.Attr
		want string
	}{
		{slog.Any(slog.LevelKey, slog.LevelWarn), `severity="WARNING"`},
		{slog.Any(slog.LevelKey, slog.LevelError+4), `severity="ERROR"`},
		{slog.Any(slog.LevelKey, slog.LevelDebug), `severity="DEBUG"`},
		{slog.String(slog.MessageKey, "m"), `message="m"`},
		{slog.String(slog.LevelKey, "high"), `level="high"`},
	} {
		if a := cloudLoggingAttr(nil, tt.in); fmt.Sprintf("%s=%q", a.Key, a.Value.String()) != tt.want {
			t.Errorf("%v: got %v, want %s", tt.in, a, tt.want)
		}
	}
}

// security: [bearerAuth] の操作は Authorization: Bearer を sha256 → lookup で照合し、失敗は 401。
// security の無い /health では lookup が呼ばれない
func TestBearerAuth(t *testing.T) {
	gin.SetMode(gin.TestMode)
	expires := time.Now().Add(time.Hour).Truncate(time.Second)
	var calls int
	lookup := func(_ context.Context, hash []byte) (db.GetSessionByTokenHashRow, error) {
		calls++
		if string(hash) == string(auth.Hash("db-down")) {
			return db.GetSessionByTokenHashRow{}, errors.New("connection refused")
		}
		if string(hash) != string(auth.Hash("valid")) {
			return db.GetSessionByTokenHashRow{}, pgx.ErrNoRows
		}
		return db.GetSessionByTokenHashRow{UserID: 1, Login: "octocat", ExpiresAt: expires}, nil
	}
	r, _ := newRouter(newStub(nil), "", lookup, noAgents)

	tests := []struct {
		method, path, authz string
		want                int
		wantLookup          bool
	}{
		{"GET", "/auth/sessions/current", "", 401, false},
		{"GET", "/auth/sessions/current", "Basic x", 401, false},
		{"GET", "/auth/sessions/current", "Bearer garbage", 401, true},
		{"GET", "/auth/sessions/current", "Bearer valid", 200, true},
		{"GET", "/auth/sessions/current", "Bearer db-down", 500, true}, // 照合の DB 失敗は 401 にしない
		{"DELETE", "/auth/sessions/current", "", 401, false},
		{"DELETE", "/auth/sessions/current", "Bearer valid", 204, true},
		{"POST", "/digests", "Bearer valid", 400, true},                  // 認証後に body 検証 (空 body)
		{"GET", "/articles/domains?limit=51", "Bearer valid", 400, true}, // 認証後に query 検証
		{"GET", "/articles/search?q=%20", "Bearer valid", 400, true},
		{"GET", "/articles/repost-candidates?q=%20", "Bearer valid", 400, true},
		{"DELETE", "/ai-agents/not-a-uuid/token", "Bearer valid", 400, true},
		{"GET", "/health", "Bearer valid", 200, false},
	}
	for _, tt := range tests {
		calls = 0
		req := httptest.NewRequest(tt.method, tt.path, nil)
		if tt.authz != "" {
			req.Header.Set("Authorization", tt.authz)
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != tt.want || (calls > 0) != tt.wantLookup {
			t.Errorf("%s %s %q: got %d (lookup %d), want %d (%s)", tt.method, tt.path, tt.authz, w.Code, calls, tt.want, w.Body)
			continue
		}
		if tt.want == 401 && problem(t, w).Type != api.Problemsunauthorized {
			t.Errorf("%s %s %q: %s", tt.method, tt.path, tt.authz, w.Body)
		}
		if tt.want == 500 && (problem(t, w).Type != api.AboutBlank || strings.Contains(w.Body.String(), "connection refused")) {
			t.Errorf("%s %s %q: %s", tt.method, tt.path, tt.authz, w.Body)
		}
		if tt.want == 200 && tt.path != "/health" {
			var s api.Session
			if err := json.Unmarshal(w.Body.Bytes(), &s); err != nil || s.User.Id != 1 || s.User.Login != "octocat" || !s.ExpiresAt.Equal(expires) {
				t.Errorf("session body: %s (%v)", w.Body, err)
			}
		}
	}
}

// ログイン中でも、spec のスキーマに合わない body は 400 validation-failed
func TestDigestBodyRejectedBySchema(t *testing.T) {
	gin.SetMode(gin.TestMode)
	lookup := func(context.Context, []byte) (db.GetSessionByTokenHashRow, error) {
		return db.GetSessionByTokenHashRow{UserID: 1, Login: "octocat", ExpiresAt: time.Now().Add(time.Hour)}, nil
	}
	r, _ := newRouter(newStub(nil), "", lookup, noAgents)
	tests := []struct {
		name, method, path, body string
	}{
		// href にそのまま出るので javascript: 等は pattern で断る
		{"url is not http(s)", "POST", "/digests", `{"entryDate":"2026-10-17","articles":[{"category":"その他","title":"t","url":"javascript:alert(1)"}]}`},
		// 新規 (url・title) か再掲載 (repostOf) のどちらか一方の形 (specs/018 contracts)
		{"article in both shapes", "POST", "/digests", `{"entryDate":"2026-10-17","articles":[{"category":"その他","title":"t","url":"https://example.com","repostOf":"https://example.com"}]}`},
		// 再掲載の親も載せるかは真偽値だけ (specs/018 Revision 4)
		{"listed is not boolean", "POST", "/digests", `{"entryDate":"2026-10-17","articles":[{"category":"その他","repostOf":"https://example.com","listed":"yes"}]}`},
		// 下書きへ戻せない (specs/006 SC-004)
		{"update to draft", "PUT", "/digests/2026-10-17", `{"entryDate":"2026-10-17","status":"draft","articles":[{"category":"その他","title":"t","url":"https://example.com"}]}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(tt.method, tt.path, strings.NewReader(tt.body))
			req.Header.Set("Authorization", "Bearer valid")
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != http.StatusBadRequest || problem(t, w).Type != api.ProblemsvalidationFailed {
				t.Errorf("got %d: %s", w.Code, w.Body)
			}
		})
	}
}

// 登録済み URL の 400 は、画面が印を付けられるよう該当 URL をすべて duplicateUrls で、再掲載にできる親を repostable で返す
func TestURLAlreadyRegisteredProblem(t *testing.T) {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("POST", "/digests", nil)
	repostable := []apperr.Repostable{{URL: "https://a.example", Title: "a", Category: "開発技術", FirstPublishedOn: time.Date(2026, 10, 3, 0, 0, 0, 0, time.UTC)}}
	writeProblem(c, apperr.URLAlreadyRegistered([]string{"https://a.example", "https://b.example"}, repostable))
	p := problem(t, w)
	if w.Code != 400 || p.Type != api.ProblemsurlAlreadyRegistered || p.DuplicateUrls == nil || len(*p.DuplicateUrls) != 2 ||
		p.Repostable == nil || len(*p.Repostable) != 1 || (*p.Repostable)[0].FirstPublishedOn.String() != "2026-10-03" {
		t.Errorf("got %d: %s", w.Code, w.Body)
	}
}

// 外せない親の 400 は、画面が隠した行として戻せるよう親の URL・タイトル・カテゴリを hideable で返す
func TestParentHasChildrenProblem(t *testing.T) {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("PUT", "/digests/2026-10-17", nil)
	writeProblem(c, apperr.ParentHasChildren([]apperr.Hideable{{URL: "https://p.example", Title: "p", Category: "開発技術"}}))
	p := problem(t, w)
	if w.Code != 400 || p.Type != api.ProblemsparentHasChildren || p.Hideable == nil || len(*p.Hideable) != 1 || (*p.Hideable)[0].Category != api.CategoryDev {
		t.Errorf("got %d: %s", w.Code, w.Body)
	}
}

// role の名前をトークンにした AI の session だけが有効
func agentsByRole(_ context.Context, hash []byte) (db.AiAgent, error) {
	expires := time.Now().Add(time.Hour)
	for _, role := range agentRoles {
		if string(hash) == string(auth.Hash(string(role))) {
			return db.AiAgent{Name: "調査", Role: string(role), SessionExpiresAt: &expires}, nil
		}
	}
	if string(hash) == string(auth.Hash("db-down")) {
		return db.AiAgent{}, errors.New("connection refused")
	}
	return db.AiAgent{}, pgx.ErrNoRows
}

func noSession(context.Context, []byte) (db.GetSessionByTokenHashRow, error) {
	return db.GetSessionByTokenHashRow{}, pgx.ErrNoRows
}

func doAs(r http.Handler, token, method, path string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, nil)
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

// ロールを並べた操作はどのロールの AI でも通り、管理者や無効なトークンは 401、照合の DB 失敗は 500
func TestAiSessionAuth(t *testing.T) {
	gin.SetMode(gin.TestMode)
	admin := func(context.Context, []byte) (db.GetSessionByTokenHashRow, error) {
		return db.GetSessionByTokenHashRow{UserID: 1, Login: "octocat"}, nil
	}
	r, _ := newRouter(newStub(nil), "", admin, agentsByRole)
	for token, want := range map[string]int{"operator": 200, "collector": 200, "analyst": 200, "editor": 200, "admin": 401, "db-down": 500} {
		w := doAs(r, token, "GET", "/auth/ai-sessions/current")
		if w.Code != want {
			t.Errorf("%s: got %d, want %d (%s)", token, w.Code, want, w.Body)
			continue
		}
		if want != 200 {
			problem(t, w)
			continue
		}
		var got api.AiSession
		if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil || string(got.Role) != token || got.Name != "調査" {
			t.Errorf("%s: body %s (%v)", token, w.Body, err)
		}
	}
}

// 期間の読み出しは期間の両端を必須にし、管理者の session では読めない
func TestDigestsInRangeRequiresAnalyst(t *testing.T) {
	gin.SetMode(gin.TestMode)
	admin := func(context.Context, []byte) (db.GetSessionByTokenHashRow, error) {
		return db.GetSessionByTokenHashRow{UserID: 1, Login: "octocat"}, nil
	}
	r, _ := newRouter(newStub(nil), "", admin, agentsByRole)
	if w := doAs(r, "analyst", "GET", "/digests/range?after=2026-01-01"); w.Code != http.StatusBadRequest {
		t.Errorf("missing before: got %d (%s)", w.Code, w.Body)
	} else {
		problem(t, w)
	}
	if w := doAs(r, "admin", "GET", "/digests/range?after=2026-01-01&before=2026-01-10"); w.Code != http.StatusUnauthorized {
		t.Errorf("admin: got %d (%s)", w.Code, w.Body)
	}
}

// 候補の読み取りと保存は編集のロールだけ、一覧と決定は管理者だけができ、形の合わない入力は 400 になる
func TestCategoryProposalRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	session := func(_ context.Context, hash []byte) (db.GetSessionByTokenHashRow, error) {
		if string(hash) != string(auth.Hash("admin")) {
			return db.GetSessionByTokenHashRow{}, pgx.ErrNoRows
		}
		return db.GetSessionByTokenHashRow{UserID: 1, Login: "octocat"}, nil
	}
	r, _ := newRouter(newStub(nil), "", session, agentsByRole)
	const id = "00000000-0000-0000-0000-000000000000"
	everyone := []string{"", "admin", "operator", "collector", "analyst", "editor"}
	for _, tt := range []struct{ allowed, method, path, invalid string }{
		{"editor", "GET", "/articles/category-review?after=2026-01-10&before=2026-01-10", ""},
		{"editor", "POST", "/category-proposals", `{"items":[{"articleId":"` + id + `","category":"AI","reason":"` + strings.Repeat("あ", 201) + `"}]}`},
		{"editor", "GET", "/category-proposals/lookup?id=not-a-uuid", ""},
		{"admin", "GET", "/articles/category-check?after=2026-01-10&before=2026-01-10", ""},
		{"admin", "POST", "/articles/recategorize", `{"items":[{"articleId":"` + id + `","category":"AI"}]}`},
		{"admin", "GET", "/category-proposals?state=pending", ""},
		{"admin", "POST", "/category-proposals/apply", `{"items":[{"articleId":"` + id + `","category":"AI"}]}`},
		{"admin", "POST", "/category-proposals/dismiss", `{"items":[]}`},
		{"admin", "POST", "/category-proposals/not-a-uuid/reopen", ""},
	} {
		for _, token := range everyone {
			req := httptest.NewRequest(tt.method, tt.path, strings.NewReader(tt.invalid))
			req.Header.Set("Content-Type", "application/json")
			if token != "" {
				req.Header.Set("Authorization", "Bearer "+token)
			}
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			want, wantType := http.StatusUnauthorized, api.Problemsunauthorized
			if token == tt.allowed {
				want, wantType = http.StatusBadRequest, api.ProblemsvalidationFailed
			}
			if w.Code != want || problem(t, w).Type != wantType {
				t.Errorf("%s %s as %q: got %d, want %d (%s)", tt.method, tt.path, token, w.Code, want, w.Body)
			}
		}
	}
}

// 管理者の操作は、どのロールの AI の session でも 401 になる。openapi.yaml に操作を足しても漏れない
func TestAgentCannotUseAdminOperations(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r, _ := newRouter(newStub(nil), "", noSession, agentsByRole)
	spec, err := api.GetSwagger()
	if err != nil {
		t.Fatal(err)
	}
	fill := strings.NewReplacer("{entryDate}", "2026-01-01", "{id}", "00000000-0000-0000-0000-000000000000")
	checked := 0
	for path, item := range spec.Paths.Map() {
		for method, op := range item.Operations() {
			if op.Security == nil {
				continue
			}
			admin, agent := false, false
			for _, requirement := range *op.Security {
				for scheme := range requirement {
					admin = admin || scheme == "bearerAuth"
					agent = agent || agentRoles[scheme] != ""
				}
			}
			if !admin || agent {
				continue
			}
			checked++
			for _, role := range agentRoles {
				if w := doAs(r, string(role), method, fill.Replace(path)); w.Code != http.StatusUnauthorized {
					t.Errorf("%s %s as %s: got %d", method, path, role, w.Code)
				}
			}
		}
	}
	if checked == 0 {
		t.Error("no admin operations checked")
	}
}

// 1 つのロールだけに許した操作は、別のロールの AI を断る
func TestAgentRoleMismatch(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for scheme, allowed := range agentRoles {
		for _, role := range agentRoles {
			c, _ := gin.CreateTestContext(httptest.NewRecorder())
			c.Request = httptest.NewRequest("GET", "/", nil)
			c.Request.Header.Set("Authorization", "Bearer "+string(role))
			if err := authenticate(c, scheme, noSession, agentsByRole); (err == nil) != (role == allowed) {
				t.Errorf("%s as %s: %v", scheme, role, err)
			}
		}
	}
}

// 有効時間は決めた選択肢だけを受け、名前は空白だけにできない。登録の id は uuid だけを受ける。ログインに Bearer は要らない
func TestAiAgentBodyRejectedBySchema(t *testing.T) {
	gin.SetMode(gin.TestMode)
	admin := func(context.Context, []byte) (db.GetSessionByTokenHashRow, error) {
		return db.GetSessionByTokenHashRow{UserID: 1, Login: "octocat"}, nil
	}
	r, _ := newRouter(newStub(nil), "", admin, noAgents)
	for _, tt := range []struct{ method, path, body string }{
		{"", "/ai-agents", `{"name":" ","role":"operator","sessionHours":1}`},
		{"", "/ai-agents", `{"name":"調査","role":"admin","sessionHours":1}`},
		{"", "/ai-agents/00000000-0000-0000-0000-000000000000/token", `{"sessionHours":720}`},
		{"DELETE", "/ai-agents/not-a-uuid", ""},
		{"", "/auth/ai-sessions", `{"token":""}`},
	} {
		req := httptest.NewRequest(cmp.Or(tt.method, "POST"), tt.path, strings.NewReader(tt.body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer admin")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Errorf("%s %s: got %d (%s)", tt.path, tt.body, w.Code, w.Body)
		}
	}
}

// openapi.yaml の Problem.type enum と apperr.Types が一致する
func TestProblemTypesMatchSpec(t *testing.T) {
	spec, err := api.GetSwagger()
	if err != nil {
		t.Fatal(err)
	}
	inSpec := map[string]bool{}
	for _, v := range spec.Components.Schemas["Problem"].Value.Properties["type"].Value.Enum {
		inSpec[v.(string)] = true
	}
	delete(inSpec, string(api.AboutBlank)) // 想定外用。apperr には無い
	for typ := range apperr.Types {
		if !inSpec[typ] {
			t.Errorf("apperr.Types has %s but openapi.yaml does not", typ)
		}
		delete(inSpec, typ)
	}
	for typ := range inSpec {
		t.Errorf("openapi.yaml has %s but apperr.Types does not", typ)
	}
}

func do(r http.Handler, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func problem(t *testing.T, w *httptest.ResponseRecorder) api.Problem {
	t.Helper()
	if ct := w.Header().Get("Content-Type"); ct != "application/problem+json" {
		t.Errorf("Content-Type: got %q", ct)
	}
	var p api.Problem
	if err := json.Unmarshal(w.Body.Bytes(), &p); err != nil {
		t.Fatalf("body %s: %v", w.Body, err)
	}
	return p
}
