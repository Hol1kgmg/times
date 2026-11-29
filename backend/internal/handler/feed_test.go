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
	body, err := toRSS(rows)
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
	if first.Media.URL != "https://z-times.dev/feed/images/2026-10-20.png?v=2" {
		t.Errorf("image: got %q", first.Media.URL)
	}
}

// 画像には HOT を並び順に 2 件まで (子の HOT も含む) 載せ、HOT がない日は先頭の記事を載せる。残りは HOT 以外も含めて数える (#294)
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
		others   int
	}{
		{"HOT は子も含めて並び順に 2 件まで", []api.Article{
			article("a", false, child("a1", true)),
			article("b", true),
			article("c", true),
		}, []string{"a1", "b"}, 2},
		{"HOT がない日は先頭の記事", []api.Article{
			article("a", false, child("a1", false)),
			article("b", false),
		}, []string{"a"}, 2},
		{"中身を隠した親は数えない", []api.Article{
			{Children: []api.ChildArticle{child("x1", false)}},
		}, []string{"x1"}, 0},
		{"記事がない日は何も載せない", nil, nil, 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			titles, others := imageTitles(api.Digest{Articles: tt.articles})
			if !slices.Equal(titles, tt.titles) || others != tt.others {
				t.Errorf("got %v, %d; want %v, %d", titles, others, tt.titles, tt.others)
			}
		})
	}
}
