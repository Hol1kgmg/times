package handler

import (
	"time"

	"github.com/Hol1kgmg/times/backend/internal/apperr"
)

const maxRangeDays = 366

func checkRange(after, before time.Time) error {
	if !after.Before(before) {
		return apperr.ValidationFailed("after must be earlier than before")
	}
	if days := int(before.Sub(after).Hours()/24) - 1; days > maxRangeDays {
		return apperr.ValidationFailed("the range between after and before must be at most 366 days")
	}
	return nil
}
