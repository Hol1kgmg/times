package handler

import (
	"context"
	"log/slog"
	"slices"
	"time"

	"github.com/Hol1kgmg/times/backend/internal/api"
	"github.com/Hol1kgmg/times/backend/internal/db"
	"github.com/google/uuid"
)

func (s *Server) ListArticlesForCategoryCheck(ctx context.Context, req api.ListArticlesForCategoryCheckRequestObject) (api.ListArticlesForCategoryCheckResponseObject, error) {
	rows, next, err := s.categoryReviewPage(ctx, req.Params.After.Time, req.Params.Before.Time, req.Params.Cursor)
	if err != nil {
		return nil, err
	}
	out := api.ListArticlesForCategoryCheck200JSONResponse{Items: make([]api.CategoryCheckArticle, len(rows)), Next: next}
	for i, r := range rows {
		out.Items[i] = api.CategoryCheckArticle{Id: r.ID, Title: r.Title, Url: r.Url, Category: api.Category(r.Category)}
	}
	return out, nil
}

func (s *Server) RecategorizeArticles(ctx context.Context, req api.RecategorizeArticlesRequestObject) (api.RecategorizeArticlesResponseObject, error) {
	var dates []time.Time
	failed := []api.FailedCategoryChange{}
	for _, item := range lastPerArticle(req.Body.Items, func(item api.CategoryChange) uuid.UUID { return item.ArticleId }) {
		changed, reason, err := s.recategorizeArticle(ctx, item)
		if err != nil {
			// 500 で返すと、先に変えた記事の日付が届かず、公開画面のキャッシュを消せない
			slog.Error("recategorize article", "err", err, "article_id", item.ArticleId)
			reason = api.ChangeUnexpected
		}
		if reason != "" {
			failed = append(failed, api.FailedCategoryChange{ArticleId: item.ArticleId, Reason: reason})
			continue
		}
		dates = append(dates, changed...)
	}
	slices.SortFunc(dates, time.Time.Compare)
	return api.RecategorizeArticles200JSONResponse{EntryDates: toDates(slices.CompactFunc(dates, time.Time.Equal)), Failed: failed}, nil
}

func (s *Server) recategorizeArticle(ctx context.Context, item api.CategoryChange) ([]time.Time, api.FailedCategoryChangeReason, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := s.q.WithTx(tx)
	// 親子と掲載は Digest の保存で変わり、記事の行のロックでは守れない (specs/036 research R2)
	if err := q.LockDigestDates(ctx); err != nil {
		return nil, "", err
	}
	rows, err := q.ListReviewableArticles(ctx, db.ListReviewableArticlesParams{Ids: []uuid.UUID{item.ArticleId}, AdminLogin: s.adminLogin})
	if err != nil {
		return nil, "", err
	}
	if len(rows) == 0 {
		return nil, api.ChangeNotReviewable, nil
	}
	if reason := changeFailure(rows[0].Category, item); reason != "" {
		return nil, reason, nil
	}
	dates, err := changeCategory(ctx, q, item.ArticleId, item.Category)
	if err != nil {
		return nil, "", err
	}
	return dates, "", tx.Commit(ctx)
}

func changeFailure(current string, item api.CategoryChange) api.FailedCategoryChangeReason {
	switch {
	// 応答だけ失われた反映のやり直しを断ると、日付が届かず公開画面のキャッシュを消せない
	case current != string(item.From) && current != string(item.Category):
		return api.ChangeCategoryChanged
	case item.From == item.Category:
		return api.ChangeSameCategory
	}
	return ""
}
