package handler

import (
	"errors"
	"testing"
	"time"

	"github.com/Hol1kgmg/times/backend/internal/apperr"
)

// 期間は前後が正しく、間に入る日付が 366 日以内のときだけ通り、断るときは直すべき点ごとに別の文言を返す
func TestCheckRange(t *testing.T) {
	day := func(s string) time.Time {
		d, err := time.Parse(time.DateOnly, s)
		if err != nil {
			t.Fatal(err)
		}
		return d
	}
	const (
		order  = "after must be earlier than before"
		length = "the range between after and before must be at most 366 days"
	)
	for _, tc := range []struct {
		name, after, before, detail string
	}{
		{"rejects the same day", "2026-01-10", "2026-01-10", order},
		{"rejects a reversed range", "2026-01-11", "2026-01-10", order},
		{"accepts 366 days in between across a leap year", "2027-12-31", "2029-01-01", ""},
		{"rejects 367 days in between", "2027-12-31", "2029-01-02", length},
	} {
		t.Run(tc.name, func(t *testing.T) {
			err := checkRange(day(tc.after), day(tc.before))
			var e *apperr.Error
			if tc.detail == "" {
				if err != nil {
					t.Fatalf("err = %v", err)
				}
				return
			}
			if !errors.As(err, &e) || e.Status != 400 || e.Detail != tc.detail {
				t.Fatalf("err = %v, want detail %q", err, tc.detail)
			}
		})
	}
}
