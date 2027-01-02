package handler

import (
	"context"
	"log/slog"
	"slices"
	"time"

	"github.com/Hol1kgmg/times/backend/internal/api"
	"github.com/Hol1kgmg/times/backend/internal/apperr"
	"github.com/Hol1kgmg/times/backend/internal/auth"
	"github.com/Hol1kgmg/times/backend/internal/db"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

const (
	categoryReviewLimit     = 50
	decidedProposalsLimit   = 100
	proposalStatusPending   = "pending"
	proposalStatusApplied   = "applied"
	proposalStatusDismissed = "dismissed"
)

func (s *Server) ListArticlesForCategoryReview(ctx context.Context, req api.ListArticlesForCategoryReviewRequestObject) (api.ListArticlesForCategoryReviewResponseObject, error) {
	rows, next, err := s.categoryReviewPage(ctx, req.Params.After.Time, req.Params.Before.Time, req.Params.Cursor)
	if err != nil {
		return nil, err
	}
	out := api.ListArticlesForCategoryReview200JSONResponse{Items: make([]api.CategoryReviewArticle, len(rows)), Next: next}
	for i, r := range rows {
		out.Items[i] = api.CategoryReviewArticle{Id: r.ID, Title: r.Title, Url: r.Url}
	}
	return out, nil
}

func (s *Server) categoryReviewPage(ctx context.Context, after, before time.Time, cursor *uuid.UUID) ([]db.ListArticlesForCategoryReviewRow, *uuid.UUID, error) {
	if err := checkRange(after, before); err != nil {
		return nil, nil, err
	}
	rows, err := s.q.ListArticlesForCategoryReview(ctx, db.ListArticlesForCategoryReviewParams{
		AdminLogin: s.adminLogin, AfterID: cursor, After: after, Before: before, Lim: categoryReviewLimit + 1,
	})
	if err != nil {
		return nil, nil, err
	}
	if len(rows) <= categoryReviewLimit {
		return rows, nil, nil
	}
	rows = rows[:categoryReviewLimit]
	return rows, &rows[len(rows)-1].ID, nil
}

func (s *Server) SaveCategoryProposals(ctx context.Context, req api.SaveCategoryProposalsRequestObject) (api.SaveCategoryProposalsResponseObject, error) {
	p, ok := auth.AgentPrincipalFrom(ctx)
	if !ok {
		return nil, apperr.Unauthorized("no ai session in context")
	}
	items := lastPerArticle(req.Body.Items, func(item api.NewCategoryProposal) uuid.UUID { return item.ArticleId })
	ids := make([]uuid.UUID, len(items))
	for i, item := range items {
		ids[i] = item.ArticleId
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := s.q.WithTx(tx)
	// 親子と掲載は Digest の保存で変わり、記事の行のロックでは守れない (specs/036 research R2)
	if err := q.LockDigestDates(ctx); err != nil {
		return nil, err
	}
	rows, err := q.ListReviewableArticles(ctx, db.ListReviewableArticlesParams{Ids: ids, AdminLogin: s.adminLogin})
	if err != nil {
		return nil, err
	}
	reviewable := make(map[uuid.UUID]db.ListReviewableArticlesRow, len(rows))
	for _, r := range rows {
		reviewable[r.ID] = r
	}
	skipped := []api.SkippedCategoryProposal{}
	for _, item := range items {
		r, ok := reviewable[item.ArticleId]
		if reason := skipReason(r, ok, string(item.Category)); reason != "" {
			// 前の候補を残すと、AI が取り下げた判定を管理者が反映できてしまう
			if reason == api.SkipSameCategory {
				if err := q.WithdrawCategoryProposal(ctx, item.ArticleId); err != nil {
					return nil, err
				}
			}
			skipped = append(skipped, api.SkippedCategoryProposal{ArticleId: item.ArticleId, Reason: reason})
			continue
		}
		if err := q.UpsertCategoryProposal(ctx, db.UpsertCategoryProposalParams{
			ArticleID: item.ArticleId, FromCategory: r.Category, ToCategory: string(item.Category),
			Reason: item.Reason, AgentID: p.ID, AgentName: p.Name,
		}); err != nil {
			return nil, constraintViolation(err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return api.SaveCategoryProposals200JSONResponse{Skipped: skipped}, nil
}

// 候補は 1 記事 1 件なので、続けて送った場合と同じく後のものが残る
func lastPerArticle[T any](items []T, articleID func(T) uuid.UUID) []T {
	out := make([]T, 0, len(items))
	for i, item := range items {
		if !slices.ContainsFunc(items[i+1:], func(later T) bool { return articleID(later) == articleID(item) }) {
			out = append(out, item)
		}
	}
	return out
}

func decisionArticleID(item api.CategoryProposalDecision) uuid.UUID { return item.ArticleId }

func skipReason(r db.ListReviewableArticlesRow, reviewable bool, category string) api.SkippedCategoryProposalReason {
	switch {
	case !reviewable:
		return api.SkipNotReviewable
	case r.Category == category:
		return api.SkipSameCategory
	// 見送りは変更前後の組で覚える。記事のカテゴリが変わった後は別の変更なので、もう一度出してよい
	case r.Status != nil && *r.Status == proposalStatusDismissed && *r.FromCategory == r.Category && *r.ToCategory == category:
		return api.SkipDismissed
	}
	return ""
}

// 親に従う子はカテゴリも親の値で上書きされていることが多いので、直し方の分かる親のほうを先に見る
func blockReason(followsParent bool, from, current string) api.CategoryProposalBlockReason {
	switch {
	case followsParent:
		return api.BlockFollowsParent
	case from != current:
		return api.BlockCategoryChanged
	}
	return ""
}

func (s *Server) ListCategoryProposals(ctx context.Context, req api.ListCategoryProposalsRequestObject) (api.ListCategoryProposalsResponseObject, error) {
	p, ok := auth.PrincipalFrom(ctx)
	if !ok {
		return nil, apperr.Unauthorized("no session in context")
	}
	// 別々の時点で読むと、その間の保存で候補と掲載や件数が食い違う
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := s.q.WithTx(tx)
	decided, err := q.CountDecidedProposals(ctx, p.UserID)
	if err != nil {
		return nil, err
	}
	pending, err := q.ListCategoryProposals(ctx, db.ListCategoryProposalsParams{CreatedBy: p.UserID, Status: proposalStatusPending})
	if err != nil {
		return nil, err
	}
	var ready, blocked []api.CategoryProposal
	for _, r := range pending {
		reason := blockReason(r.ParentTitle != nil, r.FromCategory, r.CurrentCategory)
		if reason == "" {
			item := toCategoryProposal(r, api.ProposalReady)
			item.Followers = &r.FollowerTitles
			ready = append(ready, item)
			continue
		}
		item := toCategoryProposal(r, api.ProposalBlocked)
		item.Blocked = toProposalBlock(reason, r)
		blocked = append(blocked, item)
	}
	out := api.ListCategoryProposals200JSONResponse{Items: []api.CategoryProposal{}}
	out.Counts.Ready, out.Counts.Blocked = len(ready), len(blocked)
	out.Counts.Applied, out.Counts.Dismissed = int(decided.Applied), int(decided.Dismissed)
	if slices.Contains(req.Params.State, api.ProposalReady) {
		if err := addPlacements(ctx, q, ready); err != nil {
			return nil, err
		}
		out.Items = append(out.Items, ready...)
	}
	if slices.Contains(req.Params.State, api.ProposalBlocked) {
		out.Items = append(out.Items, blocked...)
	}
	for _, state := range []api.CategoryProposalState{api.ProposalDismissed, api.ProposalApplied} {
		if !slices.Contains(req.Params.State, state) {
			continue
		}
		rows, err := q.ListCategoryProposals(ctx, db.ListCategoryProposalsParams{
			CreatedBy: p.UserID, Status: string(state), Lim: pgtype.Int4{Int32: decidedProposalsLimit, Valid: true},
		})
		if err != nil {
			return nil, err
		}
		for _, r := range rows {
			out.Items = append(out.Items, toCategoryProposal(r, state))
		}
	}
	return out, nil
}

func (s *Server) LookupCategoryProposals(ctx context.Context, req api.LookupCategoryProposalsRequestObject) (api.LookupCategoryProposalsResponseObject, error) {
	rows, err := s.q.LookupCategoryProposals(ctx, db.LookupCategoryProposalsParams{Ids: req.Params.Id, AdminLogin: s.adminLogin})
	if err != nil {
		return nil, err
	}
	return api.LookupCategoryProposals200JSONResponse(toLookup(req.Params.Id, rows)), nil
}

func toLookup(ids []uuid.UUID, rows []db.LookupCategoryProposalsRow) api.CategoryProposalLookup {
	out := api.CategoryProposalLookup{Items: []api.LookedUpCategoryProposal{}, Missing: []uuid.UUID{}}
	for i, id := range ids {
		if slices.Contains(ids[:i], id) {
			continue
		}
		at := slices.IndexFunc(rows, func(r db.LookupCategoryProposalsRow) bool { return r.ArticleID == id })
		if at < 0 {
			out.Missing = append(out.Missing, id)
			continue
		}
		r := rows[at]
		item := api.LookedUpCategoryProposal{
			ArticleId: id, Title: r.Title, Url: r.Url, State: api.CategoryProposalState(r.Status), Reason: r.Reason,
			From: api.Category(r.FromCategory), To: api.Category(r.ToCategory), CurrentCategory: api.Category(r.CurrentCategory),
		}
		if r.Status == proposalStatusPending {
			item.State = api.ProposalReady
			if reason := blockReason(r.FollowsParent, r.FromCategory, r.CurrentCategory); reason != "" {
				item.State, item.BlockReason = api.ProposalBlocked, &reason
			}
		}
		out.Items = append(out.Items, item)
	}
	return out
}

func toCategoryProposal(r db.ListCategoryProposalsRow, state api.CategoryProposalState) api.CategoryProposal {
	return api.CategoryProposal{
		ArticleId: r.ArticleID, Title: r.Title, Url: r.Url, State: state,
		From: api.Category(r.FromCategory), To: api.Category(r.ToCategory), CurrentCategory: api.Category(r.CurrentCategory),
		Reason: r.Reason, AgentName: r.AgentName, ProposedAt: r.ProposedAt, DecidedAt: r.DecidedAt,
	}
}

func toProposalBlock(reason api.CategoryProposalBlockReason, r db.ListCategoryProposalsRow) *api.CategoryProposalBlock {
	block := &api.CategoryProposalBlock{Reason: reason}
	if r.ParentTitle != nil && r.ParentEntryDate != nil {
		block.Parent = &struct {
			EntryDate openapi_types.Date `json:"entryDate"`
			Title     string             `json:"title"`
		}{EntryDate: openapi_types.Date{Time: *r.ParentEntryDate}, Title: *r.ParentTitle}
	}
	return block
}

func addPlacements(ctx context.Context, q *db.Queries, items []api.CategoryProposal) error {
	ids := make([]uuid.UUID, len(items))
	for i, item := range items {
		ids[i] = item.ArticleId
	}
	rows, err := q.ListCategoryPlacements(ctx, ids)
	if err != nil {
		return err
	}
	placements := make(map[uuid.UUID][]api.CategoryProposalPlacement, len(items))
	for _, r := range rows {
		// 古い順に来て、いちばん古い日が元の掲載になる
		placements[r.ArticleID] = append(placements[r.ArticleID], api.CategoryProposalPlacement{
			EntryDate: openapi_types.Date{Time: r.EntryDate}, Repost: len(placements[r.ArticleID]) > 0,
		})
	}
	for i := range items {
		ps := placements[items[i].ArticleId]
		if ps == nil {
			// nil は JSON で null になり、必須の配列として読む frontend が一覧ごと失敗する
			ps = []api.CategoryProposalPlacement{}
		}
		items[i].Placements = &ps
	}
	return nil
}

func (s *Server) ApplyCategoryProposals(ctx context.Context, req api.ApplyCategoryProposalsRequestObject) (api.ApplyCategoryProposalsResponseObject, error) {
	p, ok := auth.PrincipalFrom(ctx)
	if !ok {
		return nil, apperr.Unauthorized("no session in context")
	}
	var dates []time.Time
	failed := []api.FailedCategoryProposal{}
	for _, item := range lastPerArticle(req.Body.Items, decisionArticleID) {
		changed, reason, err := s.applyCategoryProposal(ctx, p.UserID, item)
		if err != nil {
			// 500 で返すと、先に反映した記事の日付が届かず、公開画面のキャッシュを消せない
			slog.Error("apply category proposal", "err", err, "article_id", item.ArticleId)
			reason = api.FailUnexpected
		}
		if reason != "" {
			failed = append(failed, api.FailedCategoryProposal{ArticleId: item.ArticleId, Reason: reason})
			continue
		}
		dates = append(dates, changed...)
	}
	slices.SortFunc(dates, time.Time.Compare)
	return api.ApplyCategoryProposals200JSONResponse{EntryDates: toDates(slices.CompactFunc(dates, time.Time.Equal)), Failed: failed}, nil
}

func (s *Server) applyCategoryProposal(ctx context.Context, userID int64, item api.CategoryProposalDecision) ([]time.Time, api.FailedCategoryProposalReason, error) {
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
	decided, err := q.DecideCategoryProposals(ctx, decideParams(proposalStatusApplied, userID, []api.CategoryProposalDecision{item}))
	if err != nil {
		return nil, "", err
	}
	if len(decided) == 0 {
		return nil, api.FailProposalChanged, nil
	}
	if reason := blockReason(decided[0].FollowsParent, decided[0].FromCategory, decided[0].CurrentCategory); reason != "" {
		return nil, api.FailedCategoryProposalReason(reason), nil
	}
	dates, err := changeCategory(ctx, q, item.ArticleId, item.Category)
	if err != nil {
		return nil, "", err
	}
	return dates, "", tx.Commit(ctx)
}

func changeCategory(ctx context.Context, q *db.Queries, id uuid.UUID, category api.Category) ([]time.Time, error) {
	if err := q.SetCategoryWithFollowers(ctx, db.SetCategoryWithFollowersParams{ID: id, Category: string(category)}); err != nil {
		return nil, err
	}
	rows, err := q.ListCategoryPlacements(ctx, []uuid.UUID{id})
	if err != nil {
		return nil, err
	}
	dates := make([]time.Time, len(rows))
	for i, r := range rows {
		dates[i] = r.EntryDate
	}
	return dates, nil
}

func decideParams(status string, userID int64, items []api.CategoryProposalDecision) db.DecideCategoryProposalsParams {
	out := db.DecideCategoryProposalsParams{Status: status, CreatedBy: userID}
	for _, item := range items {
		out.Ids = append(out.Ids, item.ArticleId)
		out.FromCategories = append(out.FromCategories, string(item.From))
		out.ToCategories = append(out.ToCategories, string(item.Category))
	}
	return out
}

func (s *Server) DismissCategoryProposals(ctx context.Context, req api.DismissCategoryProposalsRequestObject) (api.DismissCategoryProposalsResponseObject, error) {
	p, ok := auth.PrincipalFrom(ctx)
	if !ok {
		return nil, apperr.Unauthorized("no session in context")
	}
	items := lastPerArticle(req.Body.Items, decisionArticleID)
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := s.q.WithTx(tx)
	// 候補の保存と並ぶと、見送りが未決に戻るかデッドロックになる (specs/036 research R2)
	if err := q.LockDigestDates(ctx); err != nil {
		return nil, err
	}
	decided, err := q.DecideCategoryProposals(ctx, decideParams(proposalStatusDismissed, p.UserID, items))
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	failed := []api.FailedCategoryProposal{}
	for _, item := range items {
		if !slices.ContainsFunc(decided, func(r db.DecideCategoryProposalsRow) bool { return r.ArticleID == item.ArticleId }) {
			failed = append(failed, api.FailedCategoryProposal{ArticleId: item.ArticleId, Reason: api.FailProposalChanged})
		}
	}
	return api.DismissCategoryProposals200JSONResponse{Failed: failed}, nil
}

func (s *Server) ReopenCategoryProposal(ctx context.Context, req api.ReopenCategoryProposalRequestObject) (api.ReopenCategoryProposalResponseObject, error) {
	p, ok := auth.PrincipalFrom(ctx)
	if !ok {
		return nil, apperr.Unauthorized("no session in context")
	}
	n, err := s.q.ReopenCategoryProposal(ctx, db.ReopenCategoryProposalParams{ArticleID: req.Id, CreatedBy: p.UserID})
	if err != nil {
		return nil, err
	}
	if n == 0 {
		return nil, apperr.NotFound("no dismissed proposal for the article")
	}
	return api.ReopenCategoryProposal204Response{}, nil
}
