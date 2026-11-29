// Package feed はフィードの通知に添える、日付と記事のタイトル入りの画像を作る。
// 下地 (og-base.png) は just fe-og-image、フォント (klee-one-600.ttf) は just be-og-font で作る。
// 配置は frontend の shared/ui/og-image.stories.tsx で決めた値を写している。
package feed

import (
	"bytes"
	_ "embed"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"

	"golang.org/x/image/font"
	"golang.org/x/image/font/opentype"
	"golang.org/x/image/math/fixed"
)

var (
	//go:embed og-base.png
	basePNG []byte
	//go:embed klee-one-600.ttf
	fontTTF []byte
)

const (
	width  = 1200
	height = 630
	// 文字を置く箱は横 90%・縦 80% を中央に置いたもの
	boxLeft   = width * 5 / 100
	boxWidth  = width * 90 / 100
	boxBottom = height * 90 / 100

	dateSize   = 70
	titleSize  = 30
	othersSize = 24
	lineHeight = 1.4
	lineGap    = 16
)

// MaxTitles は画像に載せるタイトルの数。残りは「ほか n 個の記事」にまとめる
const MaxTitles = 2

type line struct {
	text string
	face font.Face
	size float64
}

// Render は下地の上下中央に date を、箱の左下に titles と「ほか others 個の記事」を描いた PNG を返す。
// フォントにない字 (JIS 第 2 水準の外) は豆腐になる
func Render(date string, titles []string, others int) ([]byte, error) {
	base, err := png.Decode(bytes.NewReader(basePNG))
	if err != nil {
		return nil, err
	}
	f, err := opentype.Parse(fontTTF)
	if err != nil {
		return nil, err
	}
	face := func(size float64) (font.Face, error) {
		return opentype.NewFace(f, &opentype.FaceOptions{Size: size, DPI: 72})
	}
	dateFace, err := face(dateSize)
	if err != nil {
		return nil, err
	}
	defer dateFace.Close()
	titleFace, err := face(titleSize)
	if err != nil {
		return nil, err
	}
	defer titleFace.Close()
	othersFace, err := face(othersSize)
	if err != nil {
		return nil, err
	}
	defer othersFace.Close()

	img := image.NewRGBA(base.Bounds())
	draw.Draw(img, img.Bounds(), base, image.Point{}, draw.Src)
	d := font.Drawer{Dst: img, Src: image.NewUniform(color.White)}

	d.Face = dateFace
	m := dateFace.Metrics()
	d.Dot = fixed.Point26_6{X: fixed.I(boxLeft), Y: (fixed.I(height) + m.Ascent - m.Descent) / 2}
	d.DrawString(date)

	var lines []line
	for _, t := range titles {
		lines = append(lines, line{ellipsis(titleFace, t, fixed.I(boxWidth)), titleFace, titleSize})
	}
	if others > 0 {
		lines = append(lines, line{fmt.Sprintf("ほか%d個の記事", others), othersFace, othersSize})
	}
	top := float64(boxBottom)
	for i, l := range lines {
		top -= l.size * lineHeight
		if i > 0 {
			top -= lineGap
		}
	}
	for _, l := range lines {
		m := l.face.Metrics()
		h := l.size * lineHeight
		// CSS の line-height と同じく、字の高さの余りを上下に等しく振る
		half := (fixed.Int26_6(h*64) - m.Ascent - m.Descent) / 2
		d.Face = l.face
		d.Dot = fixed.Point26_6{X: fixed.I(boxLeft), Y: fixed.Int26_6(top*64) + half + m.Ascent}
		d.DrawString(l.text)
		top += h + lineGap
	}

	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// ellipsis は s が max に収まらなければ、末尾を削って「…」を付け、1 行に収める
func ellipsis(face font.Face, s string, max fixed.Int26_6) string {
	if font.MeasureString(face, s) <= max {
		return s
	}
	r := []rune(s)
	for len(r) > 0 && font.MeasureString(face, string(r)+"…") > max {
		r = r[:len(r)-1]
	}
	return string(r) + "…"
}
