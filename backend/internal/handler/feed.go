package handler

import (
	"bytes"
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"html"
	"slices"
	"strings"
	"time"

	"github.com/Hol1kgmg/times/backend/internal/api"
	"github.com/Hol1kgmg/times/backend/internal/apperr"
	"github.com/Hol1kgmg/times/backend/internal/db"
	"github.com/Hol1kgmg/times/backend/internal/feed"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// frontend の shared/config/site.ts と同じ値。リクエストの host から組み立てない
const siteURL = "https://z-times.dev"

// 画像のデザインを変えたら上げる。リーダーや SNS に残った古い画像の URL を切り替えるため
const imageVersion = 2

func (s *Server) GetFeed(ctx context.Context, _ api.GetFeedRequestObject) (api.GetFeedResponseObject, error) {
	rows, err := s.q.ListFeedDigests(ctx, s.adminLogin)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, len(rows))
	for i, r := range rows {
		ids[i] = r.ID
	}
	articles, err := s.q.ListArticlesByDigests(ctx, ids)
	if err != nil {
		return nil, err
	}
	body, err := toRSS(rows, articles)
	if err != nil {
		return nil, err
	}
	return api.GetFeed200ApplicationrssXmlResponse{Body: bytes.NewReader(body), ContentLength: int64(len(body))}, nil
}

func (s *Server) GetFeedImage(ctx context.Context, req api.GetFeedImageRequestObject) (api.GetFeedImageResponseObject, error) {
	id, err := s.q.GetFeedDigestByDate(ctx, db.GetFeedDigestByDateParams{AdminLogin: s.adminLogin, EntryDate: req.EntryDate.Time})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, apperr.NotFound("no feed entry for the entry date")
	}
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListArticlesByDigests(ctx, []uuid.UUID{id})
	if err != nil {
		return nil, err
	}
	titles, others := imageTitles(toDigest(db.Digest{ID: id, Status: string(api.DigestStatusPublished)}, rows, true))
	img, err := feed.Render(formatImageDate(req.EntryDate.Time), titles, others)
	if err != nil {
		return nil, err
	}
	return api.GetFeedImage200ImagepngResponse{Body: bytes.NewReader(img), ContentLength: int64(len(img))}, nil
}

// サイトの日付の形 (shared/lib/entry-date の formatEntryDateWithoutYear) と揃える。date 型は UTC の 0 時で届く
func formatEntryDate(t time.Time) string {
	t = t.UTC()
	return fmt.Sprintf("%d月%d日(%c)", t.Month(), t.Day(), weekday(t))
}

// 画像は年をまたいで見返されるので、題名と違い年を付ける
func formatImageDate(t time.Time) string {
	return fmt.Sprintf("%s(%c)", t.UTC().Format("2006.01.02"), weekday(t))
}

func weekday(t time.Time) rune {
	return []rune("日月火水木金土")[t.UTC().Weekday()]
}

// openapi.yaml の Category の enum 順。生成コードは順を持たないので写す (TestCategoryOrderMatchesSpec)
var categoryOrder = []api.Category{api.CategorySecurity, api.CategoryIT, api.CategoryUI, api.CategoryAI, api.CategoryTools, api.CategoryOther}

// 公開ページと同じ toDigest(public) の Digest から取り、非公開の記事を載せない
func imageTitles(d api.Digest) ([]string, int) {
	var all, hot []string
	add := func(isHot bool, title *string) {
		if title == nil {
			return
		}
		all = append(all, *title)
		if isHot && len(hot) < feed.MaxTitles {
			hot = append(hot, *title)
		}
	}
	// 「先頭」や「HOT の 2 件」をページで先に見える記事にするため、カテゴリの固定順 (specs/001 FR-007) に並べ直す
	articles := slices.Clone(d.Articles)
	slices.SortStableFunc(articles, func(a, b api.Article) int {
		return slices.Index(categoryOrder, a.Category) - slices.Index(categoryOrder, b.Category)
	})
	for _, a := range articles {
		add(a.Hot, a.Title)
		for _, c := range a.Children {
			add(c.Hot, &c.Title)
		}
	}
	shown := hot
	if len(hot) == 0 && len(all) > 0 {
		shown = all[:1]
	}
	return shown, len(all) - len(shown)
}

func imageAlt(label string, titles []string, others int) string {
	var b strings.Builder
	for _, t := range titles {
		b.WriteString("「" + t + "」")
	}
	if others > 0 {
		fmt.Fprintf(&b, "ほか%d個の記事", others)
	}
	if b.Len() == 0 {
		return label
	}
	return label + "。" + b.String()
}

// encoding/xml は名前空間の接頭辞を出せないので、atom: / media: は名前に直接書く
type rss struct {
	XMLName xml.Name   `xml:"rss"`
	Version string     `xml:"version,attr"`
	Atom    string     `xml:"xmlns:atom,attr"`
	Media   string     `xml:"xmlns:media,attr"`
	Channel rssChannel `xml:"channel"`
}

type rssChannel struct {
	Title       string    `xml:"title"`
	Link        string    `xml:"link"`
	Description string    `xml:"description"`
	Language    string    `xml:"language"`
	Self        atomLink  `xml:"atom:link"`
	Items       []rssItem `xml:"item"`
}

type atomLink struct {
	Href string `xml:"href,attr"`
	Rel  string `xml:"rel,attr"`
	Type string `xml:"type,attr"`
}

type rssItem struct {
	Title       string       `xml:"title"`
	Link        string       `xml:"link"`
	GUID        rssGUID      `xml:"guid"`
	PubDate     string       `xml:"pubDate"`
	Description cdata        `xml:"description"`
	Media       mediaContent `xml:"media:content"`
}

type rssGUID struct {
	IsPermaLink bool   `xml:"isPermaLink,attr"`
	Value       string `xml:",chardata"`
}

type cdata struct {
	Value string `xml:",cdata"`
}

type mediaContent struct {
	URL    string `xml:"url,attr"`
	Type   string `xml:"type,attr"`
	Medium string `xml:"medium,attr"`
	Width  int    `xml:"width,attr"`
	Height int    `xml:"height,attr"`
}

func toRSS(rows []db.ListFeedDigestsRow, articles []db.ListArticlesByDigestsRow) ([]byte, error) {
	ds := make([]db.Digest, len(rows))
	for i, r := range rows {
		ds[i] = db.Digest{ID: r.ID, Status: string(api.DigestStatusPublished)}
	}
	digests := toDigests(ds, articles)
	items := make([]rssItem, 0, len(rows))
	for i, r := range rows {
		date := r.EntryDate.UTC().Format(time.DateOnly)
		label := formatEntryDate(r.EntryDate)
		img := fmt.Sprintf("%s/feed/images/%s.png?v=%d", siteURL, date, imageVersion)
		titles, others := imageTitles(digests[i])
		alt := imageAlt(label, titles, others)
		items = append(items, rssItem{
			Title: label + "の times 投稿が公開されました",
			Link:  siteURL + "/digest/" + date,
			// 日付は変えられるので、Digest の ID で同じ通知を指す
			GUID:        rssGUID{Value: "urn:uuid:" + r.ID.String()},
			PubDate:     r.PublishedAt.In(jst).Format(time.RFC1123Z),
			Description: cdata{fmt.Sprintf(`<img src="%s" alt="%s" width="1200" height="630">`, img, html.EscapeString(alt))},
			Media:       mediaContent{URL: img, Type: "image/png", Medium: "image", Width: 1200, Height: 630},
		})
	}
	body, err := xml.Marshal(rss{
		Version: "2.0",
		Atom:    "http://www.w3.org/2005/Atom",
		Media:   "http://search.yahoo.com/mrss/",
		Channel: rssChannel{
			Title:       "z_times.dev",
			Link:        siteURL + "/",
			Description: "Web アプリ開発者が見かけて気になった技術や趣味の記事を、日ごとにゆるくまとめてます。",
			Language:    "ja",
			Self:        atomLink{Href: siteURL + "/feed.xml", Rel: "self", Type: "application/rss+xml"},
			Items:       items,
		},
	})
	if err != nil {
		return nil, err
	}
	return append([]byte(xml.Header), body...), nil
}
