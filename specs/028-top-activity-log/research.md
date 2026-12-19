# Research: トップの公開 Digest 活動ログ

## R1. マス目のキーボード操作を React Aria Components で賄えるか

- **Decision**: `GridList` に `layout="grid"` と `orientation="horizontal"` を付け、マスを日付順 (列 = 週、上から日曜) に並べる。マスは `onAction` を持たせず、`disabledKeys` にも入れない
- **Rationale**: `react-aria` 3.54 の `ListKeyboardDelegate` は `layout: 'grid'` かつ `orientation: 'horizontal'` のとき、上下を前後のキー (同じ列の前後の日)、左右を「同じ y で x の違うキーまで送る」(`findKey` + `isSameColumn`) で決める。位置は DOM の矩形で見るので、CSS グリッドを `grid-auto-flow: column` にすれば左右が前後の週の同じ曜日になる。Tab で止まるのは 1 つで、中は矢印キー (adr/frontend/0008)。`disabledKeys` に入れると矢印キーで飛ばされるので、マスは「動作を持たない項目」にして止まれるようにする (FR-008)。範囲外は項目の読み上げの文に入れる (FR-007)。`Calendar` と違い、項目のラベルを自分で付けられるので、adr/frontend/0008 の「理由を読み上げに足せない」問題は起きない。動作のない項目では `GridListItem` がホバーを止めるので、ホバーは中の要素の `useHovered` で取る
- **Alternatives considered**:
  - `Calendar` / `RangeCalendar`: 月ごとの表で、列 = 週・1 年 1 枚の形にできない
  - `ListBox` (`layout="grid"`): 選択の部品で、選ばないマス目と意味が合わない
  - 自前の roving tabindex: RAC で賄えるので書かない (constitution IV)

## R2. 「今日」をどこで決めるか

- **Decision**: ブラウザで、日本時間の今日を `Temporal.Now.plainDateISO("Asia/Tokyo")` (`temporal-polyfill/implementation`、`shared/lib/month-days.ts` と同じ入口) で決める。活動ログはハイドレーション後に描き、SSR では同じ高さの空の枠だけを出す
- **Rationale**: 狭い画面で減らす週の数 (FR-010) は面の幅で決まり、どのみちブラウザで測るまで描けない。今日もブラウザで決めれば、日付の変わり目にサーバーとブラウザで食い違うハイドレーションのずれも起きない。e2e では Playwright の `page.clock` で今日を e2e の DB の日付に合わせられる (R5)。高さを取っておくので、描いた後に下の面がずれない (UI ルール: 押す対象を動かさない)
- **Alternatives considered**:
  - サーバーで今日を決めて loader で返す: 幅はどのみちブラウザでしか分からず、e2e で今日を動かせない
  - CSS (container query) で古い週を隠す: 隠れたマスにも矢印キーで入れてしまう

## R3. 索引をどう読むか

- **Decision**: `shared/api` に `getDigestIndex` (サーバー関数) を足し、`loadDigestIndex` (キャッシュ済み) を呼ぶ。読めないときは `null` を返す。`/` の loader で `getLatestDigest` と並べて呼ぶ
- **Rationale**: 索引は全件で日付を受けないので、キャッシュのキーは 1 つ (#135)。1 年分への絞り込みは今日が決まるブラウザで行う (FR-003)。索引の失敗でトップごと落とさない (FR-012) のは「任意の表示の取得失敗」で、無視してよいエラーのルールに当たる。理由を 1 行コメントに残す
- **Alternatives considered**:
  - サーバーで 1 年分に絞って返す: 今日をブラウザで決めるので、e2e で今日を動かすと絞り込みと食い違う。件数が増えたら絞る (`ponytail:` で上限を残す)
  - `GET /digests/index` に期間の引数を足す: #135 の方針に反する

## R4. マスを押せるようにするか

- **Decision**: 押せない。範囲は枠で見せる (FR-006, FR-007)
- **Rationale**: 2026-12-18 のデザインレビューで決めた。押せるマスと押せないマスが混ざると、押せるかどうかを示す印 (矢印のアイコンなど) が要り、表示が増えて分かりにくい。過去の日への入口は timeline と日付ページがある
- **Alternatives considered**: 押せるマスだけ日付ページの振り分け (`digestDestination`) で移す (当初の案。印が分かりにくかった)

## R5. e2e で確かめるつながり

- **Decision**: e2e (`frontend/e2e/top-activity-log.spec.ts`) は、1300 年代の日付 (ほかの spec が使わない範囲) で記事 1 件の Digest を公開し、`page.clock.setFixedTime` でブラウザの今日をその日にしてトップを開き、そのマス (`data-key`) の読み上げに「1 件」が入っていることを確かめる
- **Rationale**: e2e の DB はほかの spec と共有で、空のこともある (既存のデータに頼ると落ちた)。今日をブラウザで決める (R2) ので、時計を公開した日に合わせれば右端の列に入る。最新の公開日がほかの spec の日付でも、そのマスは表示範囲にあり記事数は変わらない
- **Alternatives considered**: 既存の公開 Digest を読むだけにする (DB が空だと落ちる)

## R6. ホバーで日付と記事数を出す形

- **Decision**: ホバー中・キーボードのフォーカス中のマスの真上に、左右中央で小さなパネル (日付と記事数) を出す。マス目の下の欄は常に 1 年分の合計と凡例にする。ホバーできない環境ではパネルを出さない (FR-009)
- **Rationale**: 2026-12-18 のレビューで、下の欄を入れ替える形 (当初の案) から変えた。マスの真上なら視線を下ろさずに済む。パネルは読み上げず、ポインター操作も受けない (マスの読み上げで足りるため)
- **Alternatives considered**: 下の 1 行の欄を入れ替える (当初の案)、RAC の `Tooltip` (位置の計算と重なりの扱いが増える)

## R7. 濃淡の色

- **Decision**: `global.css` に `--color-activity-0`〜`--color-activity-4` と `--color-activity-range` を足す。0 は `--color-fill-faint`、4 は `--color-brand`。1〜3 はライトでは `oklch(from var(--color-brand) L c h)` で明るさだけ変え (0.95 / 0.86 / 0.78)、ダークでは `--color-bg` と 25 / 50 / 75% で混ぜる。範囲の地はライト `--color-brand-faint`、ダーク `--color-fill-subtle` で、枠線は `--color-activity-1`
- **Rationale**: 新しい有彩色を足さず、ロゴ色の濃淡だけで段を作る (FR-005)。`--color-bg` と混ぜるので、ダークモードは地の差し替えに自動で追従する。0 件を地と同じ色にすると空のマスが見えず「途切れた期間を見せる」が果たせないので、帯の色 (`--color-fill-faint`) にする。CSS Modules に生の値を書かない (constitution)
- **Alternatives considered**: `opacity` で段を付ける (マスの上の焦点の枠まで薄くなる)
