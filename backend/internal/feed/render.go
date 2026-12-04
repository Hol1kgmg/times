// Package feed の配置は Go で試せないので、frontend の shared/ui/og-image.stories.tsx で決めた値を写す
package feed

import (
	"bytes"
	_ "embed"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"sort"
	"strings"
	"sync"

	"golang.org/x/image/font"
	"golang.org/x/image/font/opentype"
	"golang.org/x/image/math/fixed"
)

var (
	//go:embed og-base.png
	basePNG []byte
	//go:embed klee-one-600.ttf
	fontTTF []byte

	// 下地のデコードとフォントの解析は重いので 1 回だけにする。Face は並行に使えないのでリクエストごとに作る
	load = sync.OnceValues(func() (assets, error) {
		base, err := png.Decode(bytes.NewReader(basePNG))
		if err != nil {
			return assets{}, err
		}
		f, err := opentype.Parse(fontTTF)
		return assets{base, f}, err
	})
)

type assets struct {
	base image.Image
	font *opentype.Font
}

const (
	width  = 1200
	height = 630
	// 文字を置く箱は横 90%・縦 80% を中央に置いたもの
	boxLeft   = width * 5 / 100
	boxWidth  = width * 90 / 100
	boxBottom = height * 90 / 100

	dateSize   = 91
	titleSize  = 30
	othersSize = 24
	lineHeight = 1.4
	lineGap    = 16
	// 日付は line-height 1 で、タイトルの行の上下の余りがないぶん広めに空ける
	dateGap = lineGap + 28
)

const MaxTitles = 2

type line struct {
	text       string
	face       font.Face
	size       float64
	lineHeight float64
	gap        float64
	bold       bool
}

// Klee One は 600 より太い字を持たないので、Storybook の 1px の縁と同じく半 px ずらして重ねて太らせる
var boldOffsets = []fixed.Point26_6{{}, {X: 32}, {X: -32}, {Y: 32}, {Y: -32}}

func Render(date string, titles []string, more bool) ([]byte, error) {
	a, err := load()
	if err != nil {
		return nil, err
	}
	face := func(size float64) (font.Face, error) {
		return opentype.NewFace(a.font, &opentype.FaceOptions{Size: size, DPI: 72})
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

	img := image.NewRGBA(a.base.Bounds())
	draw.Draw(img, img.Bounds(), a.base, image.Point{}, draw.Src)
	d := font.Drawer{Dst: img, Src: image.NewUniform(color.White)}

	lines := []line{{text: date, face: dateFace, size: dateSize, lineHeight: 1}}
	for _, t := range titles {
		lines = append(lines, line{ellipsis(titleFace, drawable(titleFace, t), fixed.I(boxWidth)), titleFace, titleSize, lineHeight, lineGap, true})
	}
	if more {
		lines = append(lines, line{text: "など", face: othersFace, size: othersSize, lineHeight: lineHeight, gap: lineGap})
	}
	if len(lines) > 1 {
		lines[1].gap = dateGap
	}
	top := float64(boxBottom)
	for _, l := range lines {
		top -= l.size*l.lineHeight + l.gap
	}
	for _, l := range lines {
		m := l.face.Metrics()
		h := l.size * l.lineHeight
		top += l.gap
		// CSS の line-height と同じく、字の高さの余りを上下に等しく振る
		half := (fixed.Int26_6(h*64) - m.Ascent - m.Descent) / 2
		d.Face = l.face
		dot := fixed.Point26_6{X: fixed.I(boxLeft), Y: fixed.Int26_6(top*64) + half + m.Ascent}
		offsets := boldOffsets[:1]
		if l.bold {
			offsets = boldOffsets
		}
		for _, o := range offsets {
			d.Dot = dot.Add(o)
			d.DrawString(l.text)
		}
		top += h
	}

	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// 絵文字などフォントにない字は豆腐になるので、描かずに落とす
func drawable(face font.Face, s string) string {
	return strings.Map(func(r rune) rune {
		if _, ok := face.GlyphAdvance(r); !ok {
			return -1
		}
		return r
	}, s)
}

func ellipsis(face font.Face, s string, max fixed.Int26_6) string {
	if font.MeasureString(face, s) <= max {
		return s
	}
	r := []rune(s)
	n := sort.Search(len(r), func(i int) bool { return font.MeasureString(face, string(r[:i+1])+"…") > max })
	return string(r[:n]) + "…"
}
