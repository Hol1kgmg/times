package handler

import (
	"testing"

	"github.com/Hol1kgmg/times/backend/internal/api"
)

// 判定の後に人が直した記事は上書きしない
func TestChangeFailure(t *testing.T) {
	for _, tc := range []struct {
		name    string
		current string
		to      api.Category
		want    api.FailedCategoryChangeReason
	}{
		{"判定したときのまま", "AI", "その他", ""},
		{"判定の後に変わった", "開発技術", "その他", api.ChangeCategoryChanged},
		{"すでに変更後のカテゴリになっている", "その他", "その他", ""},
		{"変更前後が同じ", "AI", "AI", api.ChangeSameCategory},
	} {
		if got := changeFailure(tc.current, api.CategoryChange{From: "AI", Category: tc.to}); got != tc.want {
			t.Errorf("%s: got %q, want %q", tc.name, got, tc.want)
		}
	}
}
