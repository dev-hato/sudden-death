# Sudden Death

文字列から「突然の死」の吹き出しを作るPythonライブラリです。

## 吹き出しを作る

リポジトリのルートで[uv](https://docs.astral.sh/uv/)を使って実行します。
Python 3.14.10とuvの要件は[pyproject.toml](pyproject.toml)で管理しています。

```sh
uv run --no-dev python -c 'from sudden_death import generator; print(generator("突然の死"))'
```

```text
＿人人人人人人＿
＞  突然の死  ＜
￣^Y^Y^Y^Y^Y^Y￣
```

[`generator`](sudden_death/__init__.py)は吹き出しを文字列で返します。
複数行の入力は、改行で分けてもっとも長い行に合わせます。
文字幅はUnicodeの東アジア幅を使って見積もるため、フォントによっては枠がずれます。

## クリップボードにもコピーする

```sh
uv run --no-dev python sudden_death/__init__.py "突然の死"
```

このコマンドは`pyperclip`でコピーしてから結果を表示します。
クリップボードのないサーバーやCIでは、上の`generator`を使ってください。

## 開発とCIの同期

```sh
uv sync --dev
uv tool run pre-commit install
npm ci
npm run lint:markdown
npm run lint:text
```

コミット時は[Gitleaks](.pre-commit-config.yaml)で認証情報の混入を検査します。

- 共通のワークフロー、スクリプト、lint設定は[hato-bot](https://github.com/dev-hato/hato-bot)から[同期](.github/workflows/pr-copy-ci-sudden-death.yml)します。
  ローカルの変更が次回の同期で消えないよう、[コピー対象](scripts/pr_copy_ci_sudden_death/pr_copy_ci/copy_ci.sh)を確認してから配布元で変更します。
- このリポジトリ固有のワークフローには`-sudden-death.yml`、スクリプトのパスには`sudden_death`を使います。
- `master`でライブラリや対象の依存ファイルが変わると、[通知ワークフロー](.github/workflows/dispatch-pr-format-sudden-death.yml)がhato-botの`develop`で整形処理を起動します。
  そこで`uv.lock`の参照先を更新します。

作者は[koluku](https://github.com/koluku)です。[MITライセンス](LICENSE)で配布しています。
