package main

import (
	"strings"
	"testing"
)

// 「N日目」で日を、字下げのない行でカテゴリを、字下げで子記事を、🔥 でホットトピックを分ける。タイトルの [] はそのまま残す
func TestParse(t *testing.T) {
	src := `１日目
開発技術

- [a](https://a.example)
  - [a1](https://a.example/1)
  - [a2](https://a.example/2)
UIデザイン
- 🔥 [b](https://b.example)

2日目
その他
- [c [x]](https://c.example)
`
	days, err := parse(strings.NewReader(src))
	if err != nil {
		t.Fatal(err)
	}
	if len(days) != 2 || days[0].n != 1 || days[1].n != 2 {
		t.Fatalf("days = %+v", days)
	}
	d1 := days[0]
	if len(d1.categories) != 2 || d1.categories[0].name != "開発技術" || d1.categories[1].name != "UIデザイン" {
		t.Fatalf("categories = %+v", d1.categories)
	}
	a := d1.categories[0].items
	if len(a) != 1 || a[0].url != "https://a.example" || len(a[0].children) != 2 || a[0].children[1].title != "a2" {
		t.Fatalf("items = %+v", a)
	}
	if b := d1.categories[1].items[0]; a[0].hot || !b.hot || b.title != "b" {
		t.Fatalf("hot: a = %+v, b = %+v", a[0], b)
	}
	if got := days[1].categories[0].items[0].title; got != "c [x]" {
		t.Fatalf("title = %q", got)
	}
}

// 日付より前のカテゴリ・カテゴリのない記事・親のない子記事は、黙って捨てずに失敗にする
func TestParseErrors(t *testing.T) {
	for _, src := range []string{
		"",
		"開発技術\n- [a](https://a)\n",
		"1日目\n- [a](https://a)\n",
		"1日目\n開発技術\n  - [a](https://a)\n",
	} {
		if _, err := parse(strings.NewReader(src)); err == nil {
			t.Errorf("expected error for %q", src)
		}
	}
}
