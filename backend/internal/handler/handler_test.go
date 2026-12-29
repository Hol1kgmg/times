package handler

import (
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"testing"
	"time"

	"github.com/Hol1kgmg/times/backend/internal/api"
	"github.com/Hol1kgmg/times/backend/internal/apperr"
	"github.com/Hol1kgmg/times/backend/internal/db"
	"github.com/google/uuid"
	"github.com/jackc/pgerrcode"
	"github.com/jackc/pgx/v5/pgconn"
)

// unique / check 違反は 400、それ以外の DB エラーはそのまま (500 になる)
func TestConstraintViolation(t *testing.T) {
	unique := &pgconn.PgError{Code: pgerrcode.UniqueViolation, ConstraintName: "articles_created_by_url_key"}
	var e *apperr.Error
	if err := constraintViolation(fmt.Errorf("wrap: %w", unique)); !errors.As(err, &e) || e.Status != 400 {
		t.Errorf("unique: got %v", err)
	}
	// 作成からの同じ日付への追記は、画面が日付欄を示せるよう専用の type にする
	date := &pgconn.PgError{Code: pgerrcode.UniqueViolation, ConstraintName: "digests_created_by_entry_date_key"}
	if err := constraintViolation(date); !errors.As(err, &e) || e.Type != "/problems/digest-already-exists" {
		t.Errorf("date: got %v", err)
	}
	// 孫を作る・親に親を付けるは親子の FK で落ちる
	parent := &pgconn.PgError{Code: pgerrcode.ForeignKeyViolation, ConstraintName: "articles_parent_id_parent_is_child_fkey"}
	if err := constraintViolation(parent); !errors.As(err, &e) || e.Status != 400 {
		t.Errorf("parent: got %v", err)
	}
	check := &pgconn.PgError{Code: pgerrcode.CheckViolation, ConstraintName: "articles_url_scheme_check"}
	if err := constraintViolation(check); !errors.As(err, &e) || e.Status != 400 {
		t.Errorf("check: got %v", err)
	}
	other := &pgconn.PgError{Code: pgerrcode.ConnectionFailure}
	if err := constraintViolation(other); errors.As(err, &e) || err != other {
		t.Errorf("other: got %v", err)
	}
}

// 登録済みの照合は関連記事の URL も対象にする。漏れると印が付かず DB の unique で汎用エラーになる
func TestURLsOfIncludesChildren(t *testing.T) {
	entries := []entry{
		{url: "https://a.example", children: []child{{title: "a-child", url: "https://a.example/child"}}},
		{url: "https://b.example"},
	}
	got := urlsOf(entries)
	want := []string{"https://a.example", "https://a.example/child", "https://b.example"}
	if !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

// 再掲載は親も子も repostOf で見分け、タイトルを持たない参照として扱う
func TestEntriesOfTellsRepostFromNewArticle(t *testing.T) {
	var items []api.DigestEntry
	body := `[{"category":"その他","title":"t","url":"https://a.example","hot":true,"hidden":true},{"category":"開発技術","repostOf":"https://b.example","listed":true,"children":[{"repostOf":"https://b.example/c","hot":true},{"title":"n","url":"https://b.example/n"}]}]`
	if err := json.Unmarshal([]byte(body), &items); err != nil {
		t.Fatal(err)
	}
	got, err := entriesOf(items)
	if err != nil {
		t.Fatal(err)
	}
	if got[0].repost || got[0].title != "t" || !got[0].hot || !got[0].hidden || !got[1].repost || !got[1].listed || got[1].url != "https://b.example" || got[1].category != api.CategoryDev {
		t.Errorf("got %+v", got)
	}
	if cs := got[1].children; !cs[0].repost || !cs[0].hot || cs[0].url != "https://b.example/c" || cs[1].repost || cs[1].title != "n" {
		t.Errorf("children: got %+v", cs)
	}
}

// 再掲載の親は、子付きでも親も載せる指定があれば掲載を持つ。子がなければ指定によらず載せる (specs/018 Revision 4)
func TestEntryPlacedOnlySkipsLinkedRepostParent(t *testing.T) {
	kid := []child{{url: "https://a.example/c"}}
	tests := []struct {
		name string
		e    entry
		want bool
	}{
		{"new article", entry{children: kid}, true},
		{"repost without children", entry{repost: true}, true},
		{"linked repost parent", entry{repost: true, children: kid}, false},
		{"listed repost parent", entry{repost: true, listed: true, children: kid}, true},
	}
	for _, tt := range tests {
		if got := tt.e.placed(); got != tt.want {
			t.Errorf("%s: got %v, want %v", tt.name, got, tt.want)
		}
	}
}

// placed は公開済みの Digest に元の掲載として載っている行
func placed(r db.ListArticlesByDigestsRow) db.ListArticlesByDigestsRow {
	published := "published"
	r.Placed, r.OriginalStatus = true, &published
	return r
}

// DB 行 → API 応答の変換: 日付は date 形式、description は NULL なら省略、順序は行 (position) 順のまま。
// parent_id を持つ行は親の children に行順で入り、子のない親も children は [] になる。hot は子も自分の値を出す
func TestToDigest(t *testing.T) {
	desc := "summary"
	d := db.Digest{ID: uuid.New(), EntryDate: time.Date(2026, 9, 22, 0, 0, 0, 0, time.UTC)}
	a, c := uuid.New(), uuid.New()
	rows := []db.ListArticlesByDigestsRow{
		placed(db.ListArticlesByDigestsRow{ID: a, Category: "セキュリティ", Title: "a", Url: "https://a.example", Description: &desc}),
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "セキュリティ", Title: "a-child-1", Url: "https://a.example/1", ParentID: &a}),
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "その他", Title: "b", Url: "https://b.example"}),
		// 子は親の直後とは限らず、別の枠の後ろに来ても親の下に入る
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "UIデザイン", Title: "a-child-2", Url: "https://a.example/2", ParentID: &a}),
		placed(db.ListArticlesByDigestsRow{ID: c, Category: "開発技術", Title: "c", Url: "https://c.example", IsHot: true}),
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "開発技術", Title: "c-child", Url: "https://c.example/child", ParentID: &c, IsHot: true}),
	}
	body, err := json.Marshal(toDigest(d, rows, false))
	if err != nil {
		t.Fatal(err)
	}
	var got struct {
		EntryDate string `json:"entryDate"`
		Articles  []struct {
			Title       string
			Category    string
			Hot         bool
			Description any
			Children    []map[string]any
		}
	}
	if err := json.Unmarshal(body, &got); err != nil {
		t.Fatal(err)
	}
	if got.EntryDate != "2026-09-22" {
		t.Errorf("entryDate: got %q", got.EntryDate)
	}
	if len(got.Articles) != 3 || got.Articles[0].Title != "a" || got.Articles[1].Title != "b" || got.Articles[2].Title != "c" {
		t.Errorf("articles order: got %v", got.Articles)
	}
	if got.Articles[0].Description != "summary" {
		t.Errorf("description: got %v", got.Articles[0].Description)
	}
	if len(got.Articles[0].Children) != 2 || got.Articles[0].Children[0]["title"] != "a-child-1" || got.Articles[0].Children[1]["title"] != "a-child-2" {
		t.Errorf("children: got %v", got.Articles[0].Children)
	}
	// 親の元の掲載は、子のカテゴリが違っても親のカテゴリで出す
	if got.Articles[0].Category != "セキュリティ" || got.Articles[0].Children[1]["category"] != "UIデザイン" {
		t.Errorf("category: got %s", body)
	}
	if got.Articles[0].Hot || !got.Articles[2].Hot {
		t.Errorf("hot: got %s", body)
	}
	if got.Articles[2].Children[0]["hot"] != true || got.Articles[0].Children[0]["hot"] != false {
		t.Errorf("child hot: got %s", body)
	}
	if got.Articles[1].Children == nil || len(got.Articles[1].Children) != 0 {
		t.Errorf("children of childless parent should be []: got %s", body)
	}
	if got.Articles[1].Description != nil {
		t.Errorf("nil description must be omitted: %v", got.Articles[1])
	}
}

// 呼び出した親と再掲載の投稿は、子があれば最初の子のカテゴリで出し、初掲載日は親にだけ出す (specs/018 FR-010・FR-014)
func TestToDigestRepost(t *testing.T) {
	first := time.Date(2026, 10, 3, 0, 0, 0, 0, time.UTC)
	p, q, h := uuid.New(), uuid.New(), uuid.New()
	summoned := placed(db.ListArticlesByDigestsRow{ID: p, Category: "セキュリティ", Title: "p", Url: "https://p.example", IsRepost: true, FirstPublishedOn: &first})
	summoned.Placed = false
	rows := []db.ListArticlesByDigestsRow{
		summoned,
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "開発技術", Title: "c", Url: "https://p.example/c", ParentID: &p, IsRepost: true}),
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "開発技術", Title: "d", Url: "https://p.example/d", ParentID: &p}),
		placed(db.ListArticlesByDigestsRow{ID: q, Category: "セキュリティ", Title: "q", Url: "https://q.example", IsRepost: true, IsHot: true}),
		placed(db.ListArticlesByDigestsRow{ID: h, Category: "UIデザイン", Title: "h", Url: "https://h.example", IsRepost: true, IsHot: true}),
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "UIデザイン", Title: "h1", Url: "https://h.example/1", ParentID: &h, IsHot: true}),
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "UIデザイン", Title: "h2", Url: "https://h.example/2", ParentID: &h}),
	}
	body, err := json.Marshal(toDigest(db.Digest{ID: uuid.New()}, rows, false))
	if err != nil {
		t.Fatal(err)
	}
	var got struct {
		Articles []struct {
			Category         string
			OriginalCategory string
			Repost           bool
			Listed           bool
			Hot              bool
			FirstPublishedOn string
			Children         []map[string]any
		}
	}
	if err := json.Unmarshal(body, &got); err != nil {
		t.Fatal(err)
	}
	if got.Articles[0].Category != "開発技術" || !got.Articles[0].Repost || got.Articles[0].FirstPublishedOn != "2026-10-03" || got.Articles[0].OriginalCategory != "セキュリティ" {
		t.Errorf("summoned parent: got %s", body)
	}
	// 編集画面が、呼び出した親を細い親の行で、載せた再掲載を通常の箱で開くため
	if got.Articles[0].Listed || !got.Articles[1].Listed {
		t.Errorf("listed: got %s", body)
	}
	if got.Articles[0].Children[0]["repost"] != true || got.Articles[0].Children[1]["repost"] != false {
		t.Errorf("repost child: got %s", body)
	}
	if got.Articles[1].Category != "セキュリティ" {
		t.Errorf("repost without children keeps the article category: got %s", body)
	}
	if got.Articles[1].Hot {
		t.Errorf("a placement that became a repost by a date change must not show its old HOT: got %s", body)
	}
	// 子の HOT は親と別に付けるので、親の HOT が落ちても子の HOT は残る
	if got.Articles[2].Hot || got.Articles[2].Children[0]["hot"] != true || got.Articles[2].Children[1]["hot"] != false {
		t.Errorf("a HOT parent that became a repost drops only its own HOT: got %s", body)
	}
	if _, ok := got.Articles[0].Children[0]["firstPublishedOn"]; ok {
		t.Errorf("child should not carry firstPublishedOn: got %s", body)
	}
}

// 再掲載の親の子は自分のカテゴリの組に分かれ、親の掲載は、そのカテゴリの子がいなくても親のカテゴリの組だけが持つ (specs/018 Revision 7)
func TestToDigestSplitsRepostChildrenByCategory(t *testing.T) {
	p := uuid.New()
	rows := []db.ListArticlesByDigestsRow{
		placed(db.ListArticlesByDigestsRow{ID: p, Category: "セキュリティ", Title: "p", Position: 0, IsRepost: true}),
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "UIデザイン", Title: "y", ParentID: &p, Position: 1, IsRepost: true}),
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "開発技術", Title: "q", Position: 2}),
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "開発技術", Title: "x", ParentID: &p, Position: 3}),
	}
	var got []string
	for _, a := range toDigest(db.Digest{ID: uuid.New()}, rows, false).Articles {
		line := fmt.Sprintf("%s %s %t", a.Category, *a.Title, a.Listed)
		for _, c := range a.Children {
			line += " " + c.Title
		}
		got = append(got, line)
	}
	want := []string{"セキュリティ p true", "UIデザイン p false y", "開発技術 q true", "開発技術 p false x"}
	if !slices.Equal(got, want) {
		t.Errorf("got %q, want %q", got, want)
	}
}

// 公開ページでは、子のために呼び出しただけの親を、見せる子がいなければ出さない (specs/018 FR-021)
func TestToDigestOmitsRecalledParentWithoutVisibleChildren(t *testing.T) {
	private := "private"
	p := uuid.New()
	recalled := placed(db.ListArticlesByDigestsRow{ID: p, Category: "セキュリティ", Title: "p", IsRepost: true})
	recalled.Placed = false
	child := placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "UIデザイン", Title: "y", ParentID: &p, IsRepost: true})
	child.OriginalStatus = &private
	if got := toDigest(db.Digest{ID: uuid.New()}, []db.ListArticlesByDigestsRow{recalled, child}, true).Articles; len(got) != 0 {
		t.Errorf("got %+v", got)
	}
}

// 公開ページでは表示しない記事の子を外し、親や子のない再掲載は「非公開記事」として中身を隠す。行き場のない元の掲載は出さない
func TestToDigestConcealsInvisibleArticles(t *testing.T) {
	private := "private"
	hiddenParent, privateParent, shown := uuid.New(), uuid.New(), uuid.New()
	hidden := placed(db.ListArticlesByDigestsRow{ID: hiddenParent, Category: "開発技術", Title: "hidden", Url: "https://h.example", Hidden: true})
	lonely := placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "開発技術", Title: "lonely", Url: "https://l.example", Hidden: true})
	summoned := placed(db.ListArticlesByDigestsRow{ID: privateParent, Category: "開発技術", Title: "secret", Url: "https://s.example", IsRepost: true})
	summoned.Placed, summoned.OriginalStatus = false, &private
	repost := placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "その他", Title: "secret-repost", Url: "https://r.example", IsRepost: true})
	repost.OriginalStatus = &private
	privateChild := placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "開発技術", Title: "secret-child", Url: "https://v.example/x", ParentID: &shown, IsRepost: true})
	privateChild.OriginalStatus = &private
	rows := []db.ListArticlesByDigestsRow{
		hidden,
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "開発技術", Title: "h-child", Url: "https://h.example/c", ParentID: &hiddenParent}),
		lonely,
		summoned,
		placed(db.ListArticlesByDigestsRow{ID: uuid.New(), Category: "開発技術", Title: "s-child", Url: "https://s.example/c", ParentID: &privateParent}),
		repost,
		placed(db.ListArticlesByDigestsRow{ID: shown, Category: "開発技術", Title: "shown", Url: "https://v.example"}),
		privateChild,
	}
	body, err := json.Marshal(toDigest(db.Digest{ID: uuid.New()}, rows, true))
	if err != nil {
		t.Fatal(err)
	}
	var got struct {
		Articles []struct {
			Title     *string
			Url       *string
			Concealed bool
			Children  []map[string]any
		}
	}
	if err := json.Unmarshal(body, &got); err != nil {
		t.Fatal(err)
	}
	a := got.Articles
	if len(a) != 4 {
		t.Fatalf("a hidden original without children must be left out: got %s", body)
	}
	for i := range 3 {
		if !a[i].Concealed || a[i].Title != nil || a[i].Url != nil {
			t.Errorf("article %d should be concealed: got %s", i, body)
		}
	}
	if len(a[0].Children) != 1 || len(a[1].Children) != 1 || len(a[2].Children) != 0 {
		t.Errorf("visible children stay under the concealed parent: got %s", body)
	}
	if a[3].Concealed || *a[3].Title != "shown" || len(a[3].Children) != 0 {
		t.Errorf("an invisible child must be left out: got %s", body)
	}
	// 編集画面には全部を中身ごと返す
	all := toDigest(db.Digest{ID: uuid.New()}, rows, false)
	if len(all.Articles) != 5 || all.Articles[0].Concealed != nil || len(all.Articles[4].Children) != 1 {
		t.Errorf("editor: got %+v", all.Articles)
	}
}

// 保存の振り分けは data-model.md の業務ルールの表の行ごと (specs/018 FR-005・FR-006・FR-008)
func TestCheckEntries(t *testing.T) {
	first := time.Date(2026, 10, 3, 0, 0, 0, 0, time.UTC)
	oldParent := "https://old.example"
	privateParent := "https://private-parent.example"
	registered := map[string]db.ListRegisteredArticlesRow{
		"https://old.example":            {Url: "https://old.example", Title: "old", Category: "セキュリティ", FirstPublishedOn: &first},
		"https://old.example/child":      {Url: "https://old.example/child", Category: "開発技術", FirstPublishedOn: &first, ParentUrl: &oldParent},
		"https://draft.example":          {Url: "https://draft.example", Category: "その他"},
		"https://here.example":           {Url: "https://here.example", Category: "その他", Placed: true},
		"https://kept.example":           {Url: "https://kept.example", Category: "その他", Placed: true, HasEarlier: true},
		"https://private-parent.example": {Url: "https://private-parent.example", HasPlacedChild: true},
		"https://private-child.example":  {Url: "https://private-child.example", Placed: true, ParentUrl: &privateParent},
		"https://hidden.example":         {Url: "https://hidden.example", Category: "その他", FirstPublishedOn: &first, Hidden: true},
	}
	newChild := []child{{title: "new", url: "https://new.example"}}
	repostChild := []child{{url: "https://old.example/child", repost: true}}
	tests := []struct {
		name     string
		entries  []entry
		wantType string
	}{
		{"registered url as a child", []entry{{url: "https://new.example", children: []child{{url: "https://old.example"}}}}, "/problems/url-already-registered"},
		{"registered parent without an earlier published placement", []entry{{url: "https://draft.example"}}, "/problems/url-already-registered"},
		{"repost of an unknown article", []entry{{url: "https://none.example", repost: true, category: api.CategoryOther}}, "/problems/repost-unavailable"},
		// 候補に出ない隠した記事は、保存でも再掲載にできない (公開ページに子のない「非公開記事」が残るため)
		{"repost of a hidden article", []entry{{url: "https://hidden.example", repost: true, category: api.CategoryOther}}, "/problems/repost-unavailable"},
		{"repost of an article only on drafts", []entry{{url: "https://draft.example", repost: true, category: api.CategoryOther}}, "/problems/repost-unavailable"},
		// 子のない再掲載は記事のカテゴリで出すので、別のタブで元のカテゴリが変わっても断らない
		{"repost without children sent in another category", []entry{{url: "https://old.example", repost: true, category: api.CategoryDev}}, ""},
		{"repost with a child in another category", []entry{{url: "https://old.example", repost: true, category: api.CategoryDev, children: newChild}}, ""},
		{"repost without children", []entry{{url: "https://old.example", repost: true, category: api.CategorySecurity}}, ""},
		{"article already in this digest", []entry{{url: "https://here.example", title: "edited"}}, ""},
		{"repost already in this digest whose original was made private", []entry{{url: "https://kept.example", repost: true, category: api.CategoryOther}}, ""},
		{"recalled parent whose original was made private", []entry{{url: "https://private-parent.example", repost: true, children: []child{{url: "https://private-child.example", repost: true}}}}, ""},
		{"recalled parent with a new child", []entry{{url: "https://private-parent.example", repost: true, children: newChild}}, ""},
		{"recalled parent whose original was made private listed on this date", []entry{{url: "https://private-parent.example", repost: true, listed: true, children: newChild}}, "/problems/repost-unavailable"},
		{"new private parent with a new child", []entry{{url: "https://draft.example", repost: true, children: newChild}}, "/problems/repost-unavailable"},
		{"original in this digest sent as a repost stays the original", []entry{{url: "https://here.example", repost: true, category: api.CategoryOther}}, ""},
		{"article in this digest with an earlier placement sent as an ordinary parent", []entry{{url: "https://kept.example", title: "again"}}, "/problems/url-already-registered"},
		{"repost in this digest sent as a child", []entry{{url: "https://new.example", children: []child{{url: "https://kept.example"}}}}, "/problems/url-already-registered"},
		{"repost child under its own parent", []entry{{url: "https://old.example", repost: true, category: api.CategoryDev, children: repostChild}}, ""},
		{"repost child under another parent", []entry{{url: "https://new.example", children: repostChild}}, "/problems/validation-failed"},
		{"repost child that never had a parent", []entry{{url: "https://new.example", children: []child{{url: "https://kept.example", repost: true}}}}, "/problems/validation-failed"},
		// 単独で載せても、読むときに記事の親を呼び出して下に入れる
		{"repost of a child on its own", []entry{{url: "https://old.example/child", repost: true, category: api.CategoryDev}}, ""},
		{"repost child of an article only on drafts", []entry{{url: "https://new.example", children: []child{{url: "https://draft.example", repost: true}}}}, "/problems/repost-unavailable"},
	}
	for _, tt := range tests {
		err := checkEntries(tt.entries, registered)
		var e *apperr.Error
		got := ""
		if errors.As(err, &e) {
			got = e.Type
		}
		if got != tt.wantType {
			t.Errorf("%s: got %v, want %q", tt.name, err, tt.wantType)
		}
	}
}

// 再掲載にできる親は、画面が行を切り替えられるよう元の記事ごと返す
func TestCheckEntriesReturnsRepostable(t *testing.T) {
	first := time.Date(2026, 10, 3, 0, 0, 0, 0, time.UTC)
	registered := map[string]db.ListRegisteredArticlesRow{
		"https://old.example":   {Url: "https://old.example", Title: "old", Category: "セキュリティ", FirstPublishedOn: &first},
		"https://draft.example": {Url: "https://draft.example", Category: "その他"},
	}
	err := checkEntries([]entry{{url: "https://old.example", title: "typed"}, {url: "https://draft.example"}}, registered)
	var e *apperr.Error
	if !errors.As(err, &e) || len(e.DuplicateURLs) != 2 || len(e.Repostable) != 1 || e.Repostable[0].Title != "old" || !e.Repostable[0].FirstPublishedOn.Equal(first) {
		t.Errorf("got %+v", err)
	}
}

// 今日 (JST) より後の日付だけ公開できない。境目は JST の 0 時で、下書きは日付を問わない (specs/010 FR-006)
func TestPublishable(t *testing.T) {
	date := func(day int) time.Time { return time.Date(2026, 11, day, 0, 0, 0, 0, time.UTC) }
	beforeMidnight := time.Date(2026, 11, 3, 14, 59, 0, 0, time.UTC) // JST 11-03 23:59
	midnight := time.Date(2026, 11, 3, 15, 0, 0, 0, time.UTC)        // JST 11-04 00:00
	tests := []struct {
		name   string
		status string
		date   time.Time
		now    time.Time
		want   bool
	}{
		{"today before midnight", "published", date(3), beforeMidnight, true},
		{"tomorrow before midnight", "published", date(4), beforeMidnight, false},
		{"tomorrow after midnight", "published", date(4), midnight, true},
		{"draft dated tomorrow", "draft", date(4), beforeMidnight, true},
	}
	for _, tt := range tests {
		if got := publishable(db.Digest{Status: tt.status, EntryDate: tt.date}, tt.now); got != tt.want {
			t.Errorf("%s: got %v, want %v", tt.name, got, tt.want)
		}
	}
}

// 最新が 11/20 なら範囲は 10/21 から。30 日前ちょうどが範囲の最初の日になる (specs/016 FR-002)
func TestRecentSinceIncludes30DaysBefore(t *testing.T) {
	got := recentSince(time.Date(2026, 11, 20, 0, 0, 0, 0, time.UTC))
	if want := time.Date(2026, 10, 21, 0, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("got %s, want %s", got, want)
	}
}

// 索引の記事数は親と子の合計で、中身を隠した親は数えず、カテゴリごとに分かれた親は 1 件に数える (specs/016 FR-008)
func TestCountArticlesSumsParentsAndChildren(t *testing.T) {
	split := uuid.New()
	concealed := true
	articles := []api.Article{
		{Id: uuid.New(), Children: []api.ChildArticle{{}, {}}},
		{Id: uuid.New(), Children: []api.ChildArticle{}},
		{Id: split, Children: []api.ChildArticle{{}}},
		{Id: split, Children: []api.ChildArticle{{}}},
		{Concealed: &concealed, Children: []api.ChildArticle{{}}},
	}
	if got := countArticles(articles); got != 8 {
		t.Errorf("got %d, want 8", got)
	}
}

// まとめて引いた記事は自分の Digest にだけ入り、記事のない Digest も並びに残る
func TestToDigestsKeepsArticlesWithTheirDigest(t *testing.T) {
	a, b, empty := db.Digest{ID: uuid.New()}, db.Digest{ID: uuid.New()}, db.Digest{ID: uuid.New()}
	rows := []db.ListArticlesByDigestsRow{
		placed(db.ListArticlesByDigestsRow{DigestID: b.ID, ID: uuid.New(), Title: "b", Url: "https://b.example"}),
		placed(db.ListArticlesByDigestsRow{DigestID: a.ID, ID: uuid.New(), Title: "a", Url: "https://a.example"}),
	}
	got := toDigests([]db.Digest{a, b, empty}, rows, true)
	if len(got) != 3 || len(got[0].Articles) != 1 || *got[0].Articles[0].Title != "a" ||
		len(got[1].Articles) != 1 || *got[1].Articles[0].Title != "b" || len(got[2].Articles) != 0 {
		t.Errorf("got %+v", got)
	}
}

// 初掲載は最も古い 1 件だけで、残りは古い順に再掲載になる
func TestSplitPublishedOnSeparatesFirstFromReposts(t *testing.T) {
	day := func(d int) time.Time { return time.Date(2026, 1, d, 0, 0, 0, 0, time.UTC) }
	first, reposted := splitPublishedOn([]time.Time{day(1), day(5), day(9)})
	if !first.Time.Equal(day(1)) || len(reposted) != 2 || !reposted[0].Time.Equal(day(5)) || !reposted[1].Time.Equal(day(9)) {
		t.Errorf("got %v, %v", first, reposted)
	}
	if _, reposted := splitPublishedOn([]time.Time{day(1)}); len(reposted) != 0 {
		t.Errorf("single: got %v", reposted)
	}
}

// アドレス欄から貼った日本語の URL も、保存したエンコード済みの URL に当たる
func TestEncodedQueryMatchesStoredPercentEncoding(t *testing.T) {
	if got := encodedQuery("https://ja.wikipedia.org/wiki/日本"); got != "https://ja.wikipedia.org/wiki/%E6%97%A5%E6%9C%AC" {
		t.Errorf("got %q", got)
	}
	if got := encodedQuery("%zz"); got != "%zz" {
		t.Errorf("unparsable: got %q", got)
	}
}

// limit を省いたときの件数は openapi.yaml の default と同じにする。oapi-codegen は default を埋めない
func TestLimitDefaultsMatchSpec(t *testing.T) {
	spec, err := api.GetSwagger()
	if err != nil {
		t.Fatal(err)
	}
	op := spec.Paths.Find("/digests/published")
	domain := spec.Components.Parameters["DomainLimit"]
	if op == nil || op.Get == nil || op.Get.Parameters.GetByInAndName("query", "limit") == nil || domain == nil {
		t.Fatal("limit parameters moved in openapi.yaml; update this test")
	}
	published := op.Get.Parameters.GetByInAndName("query", "limit")
	for name, tt := range map[string]struct {
		spec any
		code int
	}{
		"published digests": {published.Schema.Value.Default, publishedDigestsLimit},
		"domains":           {domain.Value.Schema.Value.Default, domainLimit},
	} {
		if fmt.Sprint(tt.spec) != fmt.Sprint(tt.code) {
			t.Errorf("%s: openapi.yaml default %v, handler %d", name, tt.spec, tt.code)
		}
	}
}
