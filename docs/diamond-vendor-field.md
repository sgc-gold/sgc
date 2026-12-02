# ダイヤ相場データの業者フィールド

`data/diamonds_YYYY.json` の各レコードで、業者は英語フィールド名 `vendor` に記録する。

| `vendor` の値 | 画面表示 |
| --- | --- |
| `NJ` | NJ |
| `MONOBANK` | ものばんく |

新規データには必ず `vendor` を指定する。ものばんくのレコードには `"vendor":"MONOBANK"`、NJのレコードには `"vendor":"NJ"` を追加する。

過去に作成された `vendor` のないレコードは、検索画面では `NJ` として扱う。`vendor` を省略して新しいものばんくのレコードを追加すると NJ と判定される。検索対象は認証済みポータル内の `data/diamonds_YYYY.json`。

## 蛍光性

取込時は `fluorescence` に元表記を記録する。検索と診断は `diamond-fluorescence.js` の同じ分類を使う。提供元の定義で共通分類と異なる表記が確認できた場合は、根拠を記録し、同ファイルの `marketDefinitions` に業者IDと正規化した表記を登録する。色を確定できない語尾は色コードのまま記録するか、色を空欄とする。

検索画面で両端が「すべて」のときは未分類も表示する。片端以上を指定すると、指定した強度範囲に入る分類済みの行を表示する。強度ランクは検索条件に使う。

管理者はリポジトリで `node tools/audit-diamond-fluorescence.cjs` を実行すると、年・業者・元表記ごとの正規化表記、ランク、色、分類状態、件数を取得できる。別の取込データを確認する場合は、`diamonds_YYYY.json` のある作業用ディレクトリを第1引数に指定する。

## FANCYカラー

取込時は `color` に元表記、`colorType` に元データで決めた区分を記録する。`UNDER N` と `UNDER S` は元データで `ALPHA` に設定する。検索は記録された区分に従う。検索と診断は `diamond-fancy-color.js` の同じ分類を使う。出品元の略号と追加表記は、根拠を確認してから市場別辞書に登録する。

Gradeの検索順は FAINT、VERY LIGHT、LIGHT、FANCY LIGHT、FANCY、FANCY INTENSE、FANCY VIVID、FANCY DARK、FANCY DEEP。初期表示とクリア後は「個別」で、選択がない場合はGrade保留も対象にする。色相の初期値は「主色のみ」。スペース区切りの複合色は末尾の基本色を主色とし、「複合色も含む」では修飾色やハイフン直結の基本色ペアも検索できる。色相が未選択なら色相で絞り込まない。TREATEDチェック時は元表記に処理色の明記がある行を対象にする。記載なしの色の起源は不明。

`node tools/audit-diamond-fancy-color.cjs` で年・業者・元表記ごとの分類案と件数を取得できる。`alpha-boundary` はFANCY区分に残っている `UNDER N/S` を表す。別の取込データを調べる場合は年別JSONのあるディレクトリを第1引数に指定する。
