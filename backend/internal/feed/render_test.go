package feed

import (
	"bytes"
	"image"
	"image/png"
	"strings"
	"testing"

	"golang.org/x/image/font"
	"golang.org/x/image/font/opentype"
	"golang.org/x/image/math/fixed"
)

func changed(t *testing.T, img, base image.Image, r image.Rectangle) bool {
	t.Helper()
	for x := r.Min.X; x < r.Max.X; x++ {
		for y := r.Min.Y; y < r.Max.Y; y++ {
			r1, g1, b1, _ := img.At(x, y).RGBA()
			r2, g2, b2, _ := base.At(x, y).RGBA()
			if r1 != r2 || g1 != g2 || b1 != b2 {
				return true
			}
		}
	}
	return false
}

// 画像は OG と同じ 1200×630 で、上下中央の左に日付、左下にタイトルと残りの件数が描かれる (specs/010 FR-009、#294)
func TestRenderDrawsDateAndTitles(t *testing.T) {
	out, err := Render("2026.11.27(金)", []string{"記事のタイトル"}, 3)
	if err != nil {
		t.Fatal(err)
	}
	img, err := png.Decode(bytes.NewReader(out))
	if err != nil {
		t.Fatal(err)
	}
	a, err := load()
	if err != nil {
		t.Fatal(err)
	}
	base := a.base
	if b := img.Bounds(); b.Dx() != 1200 || b.Dy() != 630 {
		t.Fatalf("size: got %v", b)
	}
	if !changed(t, img, base, image.Rect(60, 280, 400, 350)) {
		t.Error("no date around the vertical center")
	}
	if !changed(t, img, base, image.Rect(60, 480, 400, 567)) {
		t.Error("no title near the bottom left")
	}
}

// 幅に収まらないタイトルは、収まるところまで削って「…」で終わる
func TestEllipsis(t *testing.T) {
	a, err := load()
	if err != nil {
		t.Fatal(err)
	}
	face, err := opentype.NewFace(a.font, &opentype.FaceOptions{Size: titleSize, DPI: 72})
	if err != nil {
		t.Fatal(err)
	}
	max := fixed.I(boxWidth)
	if got := ellipsis(face, "短い", max); got != "短い" {
		t.Errorf("short: got %q", got)
	}
	got := ellipsis(face, strings.Repeat("長", 100), max)
	if !strings.HasSuffix(got, "…") || font.MeasureString(face, got) > max {
		t.Errorf("long: got %q", got)
	}
	if font.MeasureString(face, strings.Repeat("長", len([]rune(got)))+"…") <= max {
		t.Errorf("long: cut more than needed: %q", got)
	}
}
