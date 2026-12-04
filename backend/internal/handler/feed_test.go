package handler

import (
	"encoding/xml"
	"slices"
	"testing"
	"time"

	"github.com/Hol1kgmg/times/backend/internal/api"
	"github.com/Hol1kgmg/times/backend/internal/db"
	"github.com/google/uuid"
)

// 通知は公開時刻の新しい順のまま並び、題名はサイトの日付の形、guid は Digest ごとに固定、画像 URL は版付き (specs/010 FR-003/004/009)
func TestToRSS(t *testing.T) {
	rows := []db.ListFeedDigestsRow{
		{ID: uuid.New(), EntryDate: time.Date(2026, 10, 20, 0, 0, 0, 0, time.UTC), PublishedAt: time.Date(2026, 11, 3, 12, 4, 5, 0, time.UTC)},
		{ID: uuid.New(), EntryDate: time.Date(2026, 10, 30, 0, 0, 0, 0, time.UTC), PublishedAt: time.Date(2026, 11, 2, 12, 0, 0, 0, time.UTC)},
	}
	body, err := toRSS(rows, nil)
	if err != nil {
		t.Fatal(err)
	}
	var got struct {
		Items []struct {
			Title   string `xml:"title"`
			Link    string `xml:"link"`
			GUID    string `xml:"guid"`
			PubDate string `xml:"pubDate"`
			Media   struct {
				URL string `xml:"url,attr"`
			} `xml:"http://search.yahoo.com/mrss/ content"`
		} `xml:"channel>item"`
	}
	if err := xml.Unmarshal(body, &got); err != nil {
		t.Fatalf("%v: %s", err, body)
	}
	if len(got.Items) != 2 || got.Items[1].Link != "https://z-times.dev/digest/2026-10-30" {
		t.Fatalf("items: %s", body)
	}
	first := got.Items[0]
	if first.Title != "10月20日(火)の times 投稿が公開されました" {
		t.Errorf("title: got %q", first.Title)
	}
	if first.Link != "https://z-times.dev/digest/2026-10-20" {
		t.Errorf("link: got %q", first.Link)
	}
	if first.GUID != "urn:uuid:"+rows[0].ID.String() {
		t.Errorf("guid: got %q", first.GUID)
	}
	if first.PubDate != "Tue, 03 Nov 2026 21:04:05 +0900" {
		t.Errorf("pubDate: got %q", first.PubDate)
	}
	if first.Media.URL != "https://z-times.dev/feed/images/2026-10-20.png?v=3" {
		t.Errorf("image: got %q", first.Media.URL)
	}
}

// 画像には HOT を並び順に 2 件まで (子の HOT も含む) 載せ、HOT がない日は先頭の記事を載せる。載せきれない記事があれば「など」を付ける (#294)
func TestImageTitles(t *testing.T) {
	title := func(s string) *string { return &s }
	article := func(s string, hot bool, children ...api.ChildArticle) api.Article {
		return api.Article{Title: title(s), Hot: hot, Children: children}
	}
	child := func(s string, hot bool) api.ChildArticle { return api.ChildArticle{Title: s, Hot: hot} }
	tests := []struct {
		name     string
		articles []api.Article
		titles   []string
		more     bool
	}{
		{"HOT は子も含めて並び順に 2 件まで", []api.Article{
			article("a", false, child("a1", true)),
			article("b", true),
			article("c", true),
		}, []string{"a1", "b"}, true},
		{"HOT がない日は先頭の記事", []api.Article{
			article("a", false, child("a1", false)),
			article("b", false),
		}, []string{"a"}, true},
		{"中身を隠した親は数えない", []api.Article{
			{Children: []api.ChildArticle{child("x1", false)}},
		}, []string{"x1"}, false},
		{"HOT がない日の先頭はページで先に見えるカテゴリの記事", []api.Article{
			{Title: title("other"), Category: api.CategoryOther},
			{Title: title("security"), Category: api.CategorySecurity},
		}, []string{"security"}, true},
		{"記事がない日は何も載せない", nil, nil, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			titles, more := imageTitles(api.Digest{Articles: tt.articles})
			if !slices.Equal(titles, tt.titles) || more != tt.more {
				t.Errorf("got %v, %t; want %v, %t", titles, more, tt.titles, tt.more)
			}
		})
	}
}

// 画像の alt は画像に描いた日付・タイトル・「など」を読み上げる。記事がなければ日付だけ (#294)
func TestImageAlt(t *testing.T) {
	if got := imageAlt("10月20日(火)", []string{"A", "B"}, true); got != "10月20日(火)。「A」「B」など" {
		t.Errorf("with titles: got %q", got)
	}
	if got := imageAlt("10月20日(火)", nil, false); got != "10月20日(火)" {
		t.Errorf("empty: got %q", got)
	}
}

// 画像のタイトルを選ぶカテゴリの順は、openapi.yaml の Category の enum 順と同じにする
func TestCategoryOrderMatchesSpec(t *testing.T) {
	spec, err := api.GetSwagger()
	if err != nil {
		t.Fatal(err)
	}
	var want []api.Category
	for _, v := range spec.Components.Schemas["Category"].Value.Enum {
		want = append(want, api.Category(v.(string)))
	}
	if !slices.Equal(categoryOrder, want) {
		t.Errorf("got %v, want %v", categoryOrder, want)
	}
}
