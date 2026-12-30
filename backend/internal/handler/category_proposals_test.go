package handler

import (
	"slices"
	"testing"

	"github.com/Hol1kgmg/times/backend/internal/api"
	"github.com/Hol1kgmg/times/backend/internal/db"
	"github.com/google/uuid"
)

// 対象外の記事・今のカテゴリと同じ候補・見送った変更と同じ候補だけを残さない
func TestSkipReason(t *testing.T) {
	row := func(status, from, to string) db.ListReviewableArticlesRow {
		r := db.ListReviewableArticlesRow{Category: "AI"}
		if status != "" {
			r.Status, r.FromCategory, r.ToCategory = &status, &from, &to
		}
		return r
	}
	for _, tc := range []struct {
		name       string
		row        db.ListReviewableArticlesRow
		reviewable bool
		want       api.SkippedCategoryProposalReason
	}{
		{"対象外の記事", db.ListReviewableArticlesRow{}, false, api.SkipNotReviewable},
		{"初めての候補", row("", "", ""), true, ""},
		{"見送った変更と同じ", row("dismissed", "AI", "その他"), true, api.SkipDismissed},
		{"見送った変更と変更後が違う", row("dismissed", "AI", "開発技術"), true, ""},
		{"見送った後に記事のカテゴリが変わった", row("dismissed", "開発技術", "その他"), true, ""},
		{"未決の候補と同じ", row("pending", "AI", "その他"), true, ""},
	} {
		if got := skipReason(tc.row, tc.reviewable, "その他"); got != tc.want {
			t.Errorf("%s: got %q, want %q", tc.name, got, tc.want)
		}
	}
	if got := skipReason(row("", "", ""), true, "AI"); got != api.SkipSameCategory {
		t.Errorf("今のカテゴリと同じ: got %q", got)
	}
}

// 反映できないのは、親のカテゴリに従う子と、ほかでカテゴリが変わった記事だけ。両方なら親を理由にする
func TestBlockReason(t *testing.T) {
	for _, tc := range []struct {
		name    string
		follows bool
		current string
		want    api.CategoryProposalBlockReason
	}{
		{"候補が出たときのまま", false, "AI", ""},
		{"ほかでカテゴリが変わった", false, "その他", api.BlockCategoryChanged},
		{"親に従う子になり、カテゴリも変わった", true, "その他", api.BlockFollowsParent},
	} {
		if got := blockReason(tc.follows, "AI", tc.current); got != tc.want {
			t.Errorf("%s: got %q, want %q", tc.name, got, tc.want)
		}
	}
}

// 1 回の入力に同じ記事が 2 回以上あれば、最後のものだけを使う
func TestLastPerArticle(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	got := lastPerArticle([]api.CategoryProposalDecision{
		{ArticleId: a, Category: "AI"}, {ArticleId: b, Category: "AI"}, {ArticleId: a, Category: "その他"},
	}, decisionArticleID)
	want := []api.CategoryProposalDecision{{ArticleId: b, Category: "AI"}, {ArticleId: a, Category: "その他"}}
	if !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}
